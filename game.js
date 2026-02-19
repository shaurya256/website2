// Flappy Bird — Canvas Edition
// No external assets required. Vector-drawn bird with wing animation and smooth physics.

// CONFIG
const CONFIG = {
  width: 480,
  height: 640,
  gravity: 1200, // px/s^2
  flapImpulse: -360, // px/s
  pipeSpeed: 140, // px/s
  pipeGap: 150, // gap height
  pipeWidth: 78,
  pipeInterval: 1.6, // seconds between pipe spawns
  groundHeight: 100,
  maxTiltDeg: 75,
  flapFramesPerSecond: 12,
  birdRadius: 18,
  cloudSpeed: 30
};

// GLOBALS
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.width;
canvas.height = CONFIG.height;

let lastTime = 0;
let accumulator = 0;
let state = 'menu'; // 'menu' | 'playing' | 'dead'
let pipes = [];
let clouds = [];
let particles = [];
let spawnTimer = 0;
let score = 0;
let highScore = 0;
let muted = false;

// SOUND: small synth using WebAudio
const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioCtx();

function playSound(type='flap'){
  if (muted) return;
  const t = audioCtx.currentTime;
  if (type === 'flap'){
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(600, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + 0.18);
  } else if (type === 'score'){
    const now = t;
    for (let i=0;i<3;i++){
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(600 + i*80, now + i*0.03);
      g.gain.setValueAtTime(0.06, now + i*0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + i*0.18 + i*0.03);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(now + i*0.03); o.stop(now + 0.18 + i*0.03);
    }
  } else if (type === 'hit'){
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.4);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + 0.45);
  }
}

// BIRD
const bird = {
  x: CONFIG.width * 0.28,
  y: CONFIG.height/2,
  vy: 0,
  rotation: 0, // radians
  flapTimer:0,
  frame:0
};

function resetGame(){
  pipes = [];
  clouds = [];
  particles = [];
  spawnTimer = 0;
  score = 0;
  state = 'menu';
  bird.y = CONFIG.height/2;
  bird.vy = 0;
  bird.rotation = 0;
  bird.flapTimer = 0;
  bird.frame = 0;
  // create some clouds
  for (let i=0;i<5;i++){
    clouds.push({
      x: Math.random()*CONFIG.width,
      y: Math.random()*CONFIG.height*0.45,
      size: 40 + Math.random()*80,
      speed: CONFIG.cloudSpeed * (0.5 + Math.random()*0.8),
      alpha: 0.35 + Math.random()*0.4
    });
  }
}

// PIPE
function spawnPipe(){
  const gap = CONFIG.pipeGap * (0.85 + Math.random()*0.35);
  const minTop = 60;
  const maxTop = CONFIG.height - CONFIG.groundHeight - gap - 80;
  const top = minTop + Math.random() * Math.max(0, maxTop - minTop);
  pipes.push({
    x: CONFIG.width + 20,
    top: top,
    bottom: top + gap,
    width: CONFIG.pipeWidth,
    scored: false
  });
}

// PARTICLES for death effect
function spawnParticles(x,y,color='orange',n=18){
  for (let i=0;i<n;i++){
    const angle = Math.random() * Math.PI*2;
    const speed = 120 + Math.random()*260;
    particles.push({
      x, y,
      vx: Math.cos(angle)*speed,
      vy: Math.sin(angle)*speed,
      life: 0.6 + Math.random()*0.8,
      maxLife: 0.6 + Math.random()*0.8,
      color
    });
  }
}

// INPUT
function flap(){
  if (state === 'menu') { state = 'playing'; playSound('flap'); }
  if (state === 'dead') { resetGame(); return; }
  bird.vy = CONFIG.flapImpulse;
  bird.flapTimer = 0;
  playSound('flap');
}

window.addEventListener('keydown', e=>{
  if (e.code === 'Space') { e.preventDefault(); flap(); }
});
canvas.addEventListener('mousedown', ()=>flap());
canvas.addEventListener('touchstart', (e)=>{ e.preventDefault(); flap(); }, {passive:false});
document.getElementById('startBtn').addEventListener('click', ()=>{ if (state==='menu') state='playing'; else if (state==='dead') resetGame(); });

document.getElementById('muteBtn').addEventListener('click', ()=>{
  muted = !muted;
  document.getElementById('muteBtn').innerText = muted ? 'Unmute' : 'Mute';
});

// COLLISIONS
function rectCircleCollide(cx, cy, r, rx, ry, rw, rh){
  const nearestX = Math.max(rx, Math.min(cx, rx + rw));
  const nearestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return (dx*dx + dy*dy) < (r*r);
}

// DRAW BIRD as vector with wing animation
function drawBird(ctx, b, dt){
  // wing flap animation: we use a sin to smoothly animate wings
  const flapFreq = CONFIG.flapFramesPerSecond;
  const flapPhase = (audioCtx ? audioCtx.currentTime : performance.now()/1000) * flapFreq * 2*Math.PI;
  const wingOffset = Math.sin(flapPhase + (b.frame*0.5)) * 10; // -10..10

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.rotation);

  // body
  ctx.beginPath();
  ctx.fillStyle = '#ffcc00';
  ctx.strokeStyle = '#c68600';
  ctx.lineWidth = 2;
  ctx.ellipse(0, 0, CONFIG.birdRadius*1.1, CONFIG.birdRadius*0.85, 0, 0, Math.PI*2);
  ctx.fill(); ctx.stroke();

  // tail
  ctx.beginPath();
  ctx.fillStyle = '#ffb300';
  ctx.moveTo(-CONFIG.birdRadius*1.1, 0);
  ctx.lineTo(-CONFIG.birdRadius*1.6, -8);
  ctx.lineTo(-CONFIG.birdRadius*1.6, 8);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // wing (top)
  ctx.save();
  ctx.translate(6, 0);
  ctx.rotate((-0.6 + wingOffset*0.01));
  ctx.beginPath();
  ctx.fillStyle = '#ffb840';
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(20, -24 - wingOffset*0.6, 34, -6);
  ctx.quadraticCurveTo(18, -2, 0, 0);
  ctx.fill(); ctx.stroke();
  ctx.restore();

  // wing (bottom subtle)
  ctx.save();
  ctx.translate(6, 6);
  ctx.rotate((0.6 - wingOffset*0.01)/2);
  ctx.beginPath();
  ctx.fillStyle = '#f2a400';
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(14, 12 + wingOffset*0.4, 28, 8);
  ctx.quadraticCurveTo(12, 6, 0, 0);
  ctx.fill();
  ctx.restore();

  // eye
  ctx.beginPath();
  ctx.fillStyle = '#222';
  ctx.ellipse(6, -4, 3.2, 3.2, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.ellipse(7, -6, 1.2, 1.2, 0, 0, Math.PI*2);
  ctx.fill();

  // beak
  ctx.beginPath();
  ctx.fillStyle = '#ff7a00';
  ctx.moveTo(14, 1);
  ctx.lineTo(24, -3);
  ctx.lineTo(24, 6);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.restore();
}

// UPDATE / GAME LOOP
function update(dt){
  if (state === 'playing'){
    // bird physics
    bird.vy += CONFIG.gravity * dt;
    bird.y += bird.vy * dt;

    // rotation: tilt upward briefly after flap, then fall
    const tilt = Math.max(-CONFIG.maxTiltDeg, Math.min(CONFIG.maxTiltDeg, (bird.vy / 600) * CONFIG.maxTiltDeg));
    bird.rotation = tilt * Math.PI/180;

    // spawn pipes
    spawnTimer += dt;
    if (spawnTimer >= CONFIG.pipeInterval){
      spawnTimer = 0;
      spawnPipe();
    }

    // move pipes
    for (let p of pipes){
      p.x -= CONFIG.pipeSpeed * dt;
      // scoring
      if (!p.scored && p.x + p.width < bird.x){
        score++;
        p.scored = true;
        playSound('score');
        spawnParticles(bird.x, bird.y - 10, '#ffd700', 8);
      }
    }
    // remove off-screen pipes
    pipes = pipes.filter(p => p.x + p.width > -40);

    // clouds
    for (let c of clouds){
      c.x -= c.speed * dt;
      if (c.x < -200) c.x = CONFIG.width + Math.random()*120;
    }

    // collisions with pipes or ground/ceiling
    // ground
    const groundY = CONFIG.height - CONFIG.groundHeight;
    if (bird.y + CONFIG.birdRadius > groundY){
      bird.y = groundY - CONFIG.birdRadius;
      die();
    }
    if (bird.y - CONFIG.birdRadius < 0){
      bird.y = CONFIG.birdRadius;
      bird.vy = 0;
    }

    for (let p of pipes){
      if (rectCircleCollide(bird.x, bird.y, CONFIG.birdRadius,
          p.x, 0, p.width, p.top) ||
          rectCircleCollide(bird.x, bird.y, CONFIG.birdRadius,
          p.x, p.bottom, p.width, CONFIG.height - p.bottom - CONFIG.groundHeight + 10)
        ){
        die();
      }
    }
  } else if (state === 'dead'){
    // slow ground and particles until reset
    // bird physics continues falling for effect
    bird.vy += CONFIG.gravity * dt;
    bird.y += bird.vy * dt;
    bird.rotation = Math.min(Math.PI/2, bird.rotation + dt*2);
  } else if (state === 'menu'){
    // idle bobbing
    bird.flapTimer += dt;
    bird.y = CONFIG.height/2 + Math.sin(bird.flapTimer*2) * 8;
  }

  // particles update
  for (let i = particles.length-1; i>=0; i--){
    const p = particles[i];
    p.vy += CONFIG.gravity * 0.8 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i,1);
  }

  // update bird frame (for subtle variance)
  bird.frame = (bird.frame + dt*CONFIG.flapFramesPerSecond) % 3;
}

function die(){
  if (state === 'dead') return;
  state = 'dead';
  spawnParticles(bird.x, bird.y, 'orange', 28);
  playSound('hit');
  if (score > highScore) highScore = score;
  document.getElementById('startBtn').innerText = 'Restart';
}

// DRAW
function draw(){
  // sky gradient
  const g = ctx.createLinearGradient(0,0,0,CONFIG.height);
  g.addColorStop(0, '#9be7ff');
  g.addColorStop(0.6, '#87CEEB');
  g.addColorStop(1, '#a6e6ff');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,CONFIG.width,CONFIG.height);

  // sun
  ctx.beginPath();
  ctx.fillStyle = '#fff7c2';
  ctx.shadowColor = 'rgba(255,220,0,0.18)';
  ctx.shadowBlur = 30;
  ctx.ellipse(CONFIG.width*0.85, CONFIG.height*0.12, 48, 48, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // clouds (parallax)
  for (let c of clouds){
    ctx.save();
    ctx.globalAlpha = c.alpha;
    ctx.fillStyle = '#ffffff';
    const cx = c.x, cy = c.y;
    ctx.beginPath();
    ctx.ellipse(cx, cy, c.size*0.6, c.size*0.45, 0, 0, Math.PI*2);
    ctx.ellipse(cx + c.size*0.4, cy + 6, c.size*0.5, c.size*0.36, 0, 0, Math.PI*2);
    ctx.ellipse(cx - c.size*0.3, cy + 8, c.size*0.42, c.size*0.32, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }

  // pipes
  for (let p of pipes){
    // top pipe
    ctx.fillStyle = '#1ca02c';
    ctx.strokeStyle = '#0f5b16';
    ctx.lineWidth = 3;
    // top rect
    ctx.fillRect(p.x, 0, p.width, p.top);
    ctx.strokeRect(p.x, 0, p.width, p.top);
    // cap
    ctx.fillStyle = '#0b7a1b';
    ctx.fillRect(p.x - 6, p.top - 22, p.width + 12, 22);
    // bottom pipe
    ctx.fillStyle = '#1ca02c';
    ctx.fillRect(p.x, p.bottom, p.width, CONFIG.height - p.bottom - CONFIG.groundHeight + 10);
    ctx.strokeRect(p.x, p.bottom, p.width, CONFIG.height - p.bottom - CONFIG.groundHeight + 10);
    ctx.fillStyle = '#0b7a1b';
    ctx.fillRect(p.x - 6, p.bottom, p.width + 12, 22);
  }

  // ground
  ctx.fillStyle = '#c66a2e';
  ctx.fillRect(0, CONFIG.height - CONFIG.groundHeight, CONFIG.width, CONFIG.groundHeight);
  // ground pattern
  ctx.fillStyle = '#b85f24';
  for (let i=0;i<20;i++){
    const gx = (i*60 + (performance.now()*0.03 % 60));
    ctx.fillRect((gx%CONFIG.width) - 60, CONFIG.height - CONFIG.groundHeight, 30, 12);
  }

  // bird
  drawBird(ctx, bird, 1/60);

  // particles
  for (let p of particles){
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 3.6, 3.6, 0, 0, Math.PI*2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // HUD
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.font = '20px system-ui, Inter, Arial';
  ctx.fillText(`Score: ${score}`, 12, 28);

  if (state === 'menu'){
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    roundRect(ctx, CONFIG.width*0.12, CONFIG.height*0.28, CONFIG.width*0.76, 180, 12, true, true);
    ctx.fillStyle = '#333';
    ctx.font = '26px system-ui, Inter, Arial';
    ctx.fillText('Flappy Bird', CONFIG.width*0.28, CONFIG.height*0.4);
    ctx.font = '16px system-ui, Inter, Arial';
    ctx.fillText('Tap / Click / Space to flap', CONFIG.width*0.2, CONFIG.height*0.52);
    ctx.fillStyle = '#777';
    ctx.fillText('Press Start to play', CONFIG.width*0.28, CONFIG.height*0.6);
  } else if (state === 'dead'){
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.font = '36px system-ui, Inter, Arial';
    ctx.fillText('Game Over', CONFIG.width*0.22, CONFIG.height*0.38);
    ctx.font = '18px system-ui, Inter, Arial';
    ctx.fillText(`Score: ${score}   High: ${highScore}`, CONFIG.width*0.2, CONFIG.height*0.45);
    ctx.fillText('Click Start to try again', CONFIG.width*0.22, CONFIG.height*0.52);
  }
}

// helper rounded rectangle
function roundRect(ctx, x, y, w, h, r, fill=true, stroke=false){
  if (typeof r === 'undefined') r = 5;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

// MAIN LOOP
function loop(now){
  if (!lastTime) lastTime = now;
  const dt = Math.min(0.033, (now - lastTime) / 1000); // clamp for stability
  lastTime = now;

  update(dt);
  draw();

  // update UI
  document.getElementById('scoreValue').innerText = score;

  requestAnimationFrame(loop);
}

// Start
resetGame();
requestAnimationFrame(loop);

// Resize handling: maintain canvas aspect while scaling
function resizeCanvas(){
  const wrap = document.getElementById('canvasWrap');
  const rect = wrap.getBoundingClientRect();
  const scale = Math.min(rect.width / CONFIG.width, (window.innerHeight - 40) / CONFIG.height);
  canvas.style.width = Math.round(CONFIG.width * scale) + 'px';
  canvas.style.height = Math.round(CONFIG.height * scale) + 'px';
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();