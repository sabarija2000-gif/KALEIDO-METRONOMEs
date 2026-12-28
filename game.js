// ---------------------------------------------------------------------------
// Canvas & UI References
// ---------------------------------------------------------------------------
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("highScore");
const livesEl = document.getElementById("lives");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const startBtn = document.getElementById("startBtn");

// ---------------------------------------------------------------------------
// Game Configuration & State
// ---------------------------------------------------------------------------
const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;
const HIGH_SCORE_KEY = "star_collector_high_score";

const state = {
  mode: "menu", // "menu" | "playing" | "paused" | "gameover"
  score: 0,
  highScore: Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0,
  lives: 3,
  lastTime: 0,
  hazardSpawnTimer: 0,
};

const player = {
  x: GAME_WIDTH / 2,
  y: GAME_HEIGHT / 2,
  radius: 16,
  speed: 280,
  color: "#5ce1e6",
  invulnerableTimer: 0,
};

let star = null;
let hazards = [];

// ---------------------------------------------------------------------------
// Input Handling
// ---------------------------------------------------------------------------
const keys = new Set();

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();

  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    event.preventDefault();
  }

  if (key === "p" || key === "escape") {
    togglePause();
    return;
  }

  keys.add(key);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

startBtn.addEventListener("click", startGame);

// ---------------------------------------------------------------------------
// Helper Functions
// ---------------------------------------------------------------------------
function updateHUD() {
  scoreEl.textContent = state.score;
  highScoreEl.textContent = state.highScore;
  livesEl.textContent = state.lives;
}

function showOverlay(title, message, buttonText) {
  overlayTitle.textContent = title;
  overlayMessage.textContent = message;
  startBtn.textContent = buttonText;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function spawnStar() {
  const padding = 36;
  star = {
    x: randomRange(padding, GAME_WIDTH - padding),
    y: randomRange(padding, GAME_HEIGHT - padding),
    radius: 10,
    pulse: 0,
  };
}

function spawnHazard() {
  const radius = randomRange(10, 16);
  const edge = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;

  if (edge === 0) {
    x = randomRange(0, GAME_WIDTH);
    y = -radius;
  } else if (edge === 1) {
    x = GAME_WIDTH + radius;
    y = randomRange(0, GAME_HEIGHT);
  } else if (edge === 2) {
    x = randomRange(0, GAME_WIDTH);
    y = GAME_HEIGHT + radius;
  } else {
    x = -radius;
    y = randomRange(0, GAME_HEIGHT);
  }

  const angle = Math.atan2(player.y - y, player.x - x);
  const speed = randomRange(100, 180) + Math.min(state.score * 4, 120);

  hazards.push({
    x,
    y,
    radius,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  });
}

// ---------------------------------------------------------------------------
// Game Lifecycle
// ---------------------------------------------------------------------------
function resetGame() {
  state.score = 0;
  state.lives = 3;
  state.hazardSpawnTimer = 0;

  player.x = GAME_WIDTH / 2;
  player.y = GAME_HEIGHT / 2;
  player.invulnerableTimer = 0;

  hazards = [];
  spawnStar();
  updateHUD();
}

function startGame() {
  resetGame();
  state.mode = "playing";
  state.lastTime = performance.now();
  hideOverlay();
}

function togglePause() {
  if (state.mode === "playing") {
    state.mode = "paused";
    showOverlay("Paused", "Take a breather. Click Resume or press P to continue.", "Resume");
    startBtn.onclick = resumeGame;
  } else if (state.mode === "paused") {
    resumeGame();
  }
}

function resumeGame() {
  if (state.mode !== "paused") return;
  state.mode = "playing";
  state.lastTime = performance.now();
  startBtn.onclick = startGame;
  hideOverlay();
}

function gameOver() {
  state.mode = "gameover";
  if (state.score > state.highScore) {
    state.highScore = state.score;
    localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore));
  }
  updateHUD();
  startBtn.onclick = startGame;
  showOverlay(
    "Game Over",
    `Final Score: ${state.score} | Best: ${state.highScore}`,
    "Play Again"
  );
}

// ---------------------------------------------------------------------------
// Update Loop
// ---------------------------------------------------------------------------
function update(dt) {
  if (state.mode !== "playing") return;

  // Player movement
  let moveX = 0;
  let moveY = 0;
  if (keys.has("arrowleft") || keys.has("a")) moveX -= 1;
  if (keys.has("arrowright") || keys.has("d")) moveX += 1;
  if (keys.has("arrowup") || keys.has("w")) moveY -= 1;
  if (keys.has("arrowdown") || keys.has("s")) moveY += 1;

  if (moveX !== 0 || moveY !== 0) {
    const length = Math.hypot(moveX, moveY);
    player.x += (moveX / length) * player.speed * dt;
    player.y += (moveY / length) * player.speed * dt;
  }

  // Clamp player inside canvas bounds
  player.x = Math.max(player.radius, Math.min(GAME_WIDTH - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(GAME_HEIGHT - player.radius, player.y));

  if (player.invulnerableTimer > 0) {
    player.invulnerableTimer -= dt;
  }

  // Star animation & pickup
  if (star) {
    star.pulse += dt * 4;
    if (distance(player, star) < player.radius + star.radius) {
      state.score += 1;
      if (state.score > state.highScore) {
        state.highScore = state.score;
        localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore));
      }
      updateHUD();
      spawnStar();
    }
  }

  // Spawn hazards over time
  state.hazardSpawnTimer += dt;
  const spawnInterval = Math.max(0.55, 1.4 - state.score * 0.03);
  if (state.hazardSpawnTimer >= spawnInterval) {
    state.hazardSpawnTimer = 0;
    spawnHazard();
  }

  // Update hazards & check collisions
  for (let i = hazards.length - 1; i >= 0; i--) {
    const hazard = hazards[i];
    hazard.x += hazard.vx * dt;
    hazard.y += hazard.vy * dt;

    // Remove off-screen hazards
    if (
      hazard.x < -50 ||
      hazard.x > GAME_WIDTH + 50 ||
      hazard.y < -50 ||
      hazard.y > GAME_HEIGHT + 50
    ) {
      hazards.splice(i, 1);
      continue;
    }

    if (
      player.invulnerableTimer <= 0 &&
      distance(player, hazard) < player.radius + hazard.radius
    ) {
      hazards.splice(i, 1);
      state.lives -= 1;
      player.invulnerableTimer = 1.2;
      updateHUD();

      if (state.lives <= 0) {
        gameOver();
        return;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Stained-Glass Rose Window Environment (Offscreen Cached)
// ---------------------------------------------------------------------------
const bgCanvas = document.createElement("canvas");
bgCanvas.width = GAME_WIDTH;
bgCanvas.height = GAME_HEIGHT;
const bgCtx = bgCanvas.getContext("2d");

const GLASS_PALETTE = [
  "#e63946", // ruby
  "#f4a261", // amber
  "#e9c46a", // gold
  "#2a9d8f", // emerald
  "#3a86ff", // sapphire
  "#8338ec", // amethyst
  "#ff006e", // magenta
  "#00b4d8", // cerulean
];

function drawGlassSegment(c, rInner, rOuter, a1, a2, fillColor, strokeColor = "#12131c", lineWidth = 2.5) {
  c.beginPath();
  c.arc(0, 0, rOuter, a1, a2, false);
  c.arc(0, 0, rInner, a2, a1, true);
  c.closePath();

  const grad = c.createRadialGradient(0, 0, rInner, 0, 0, rOuter);
  grad.addColorStop(0, fillColor);
  grad.addColorStop(0.75, fillColor);
  grad.addColorStop(1, "#1e1b2e");

  c.fillStyle = grad;
  c.fill();
  c.strokeStyle = strokeColor;
  c.lineWidth = lineWidth;
  c.stroke();
}

function drawRoseWindowToCache() {
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;
  const maxR = Math.min(GAME_WIDTH, GAME_HEIGHT) * 0.47;

  // Deep cathedral stone backdrop
  const stoneGrad = bgCtx.createRadialGradient(cx, cy, maxR * 0.2, cx, cy, GAME_WIDTH * 0.7);
  stoneGrad.addColorStop(0, "#1c1728");
  stoneGrad.addColorStop(0.6, "#110f1a");
  stoneGrad.addColorStop(1, "#07060b");
  bgCtx.fillStyle = stoneGrad;
  bgCtx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Subtle corner mosaic accents
  bgCtx.save();
  bgCtx.globalAlpha = 0.22;
  for (let i = 0; i < 4; i++) {
    const cornerX = i % 2 === 0 ? 0 : GAME_WIDTH;
    const cornerY = i < 2 ? 0 : GAME_HEIGHT;
    const cornerGrad = bgCtx.createRadialGradient(cornerX, cornerY, 10, cornerX, cornerY, 180);
    cornerGrad.addColorStop(0, i % 2 === 0 ? "#3a86ff" : "#8338ec");
    cornerGrad.addColorStop(1, "transparent");
    bgCtx.fillStyle = cornerGrad;
    bgCtx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }
  bgCtx.restore();

  bgCtx.save();
  bgCtx.translate(cx, cy);

  // Outer carved stone ring
  bgCtx.beginPath();
  bgCtx.arc(0, 0, maxR + 14, 0, Math.PI * 2);
  bgCtx.fillStyle = "#181520";
  bgCtx.fill();
  bgCtx.strokeStyle = "#3a3347";
  bgCtx.lineWidth = 4;
  bgCtx.stroke();

  const petals = 12;
  const step = (Math.PI * 2) / petals;

  // Outer jewel border ring
  for (let i = 0; i < petals * 2; i++) {
    const a1 = i * (step / 2);
    const a2 = a1 + step / 2;
    const color = GLASS_PALETTE[(i * 2) % GLASS_PALETTE.length];
    drawGlassSegment(bgCtx, maxR * 0.88, maxR, a1, a2, color, "#0f1018", 2.5);
  }

  // Outer roundel medallions
  for (let i = 0; i < petals; i++) {
    const angle = i * step + step / 2;
    const mx = Math.cos(angle) * (maxR * 0.77);
    const my = Math.sin(angle) * (maxR * 0.77);
    const mr = maxR * 0.1;

    bgCtx.save();
    bgCtx.translate(mx, my);
    bgCtx.beginPath();
    bgCtx.arc(0, 0, mr, 0, Math.PI * 2);
    bgCtx.fillStyle = GLASS_PALETTE[(i + 1) % GLASS_PALETTE.length];
    bgCtx.fill();
    bgCtx.strokeStyle = "#11121a";
    bgCtx.lineWidth = 3;
    bgCtx.stroke();

    // Inner jewel dot
    bgCtx.beginPath();
    bgCtx.arc(0, 0, mr * 0.45, 0, Math.PI * 2);
    bgCtx.fillStyle = "#fff1c1";
    bgCtx.fill();
    bgCtx.stroke();
    bgCtx.restore();
  }

  // Main lancet petal ring
  for (let i = 0; i < petals; i++) {
    const a1 = i * step;
    const aMid = a1 + step / 2;
    const a2 = a1 + step;
    const color = GLASS_PALETTE[i % GLASS_PALETTE.length];

    // Background wedge
    drawGlassSegment(bgCtx, maxR * 0.42, maxR * 0.88, a1, a2, color, "#11121a", 3);

    // Pointed petal overlay
    bgCtx.save();
    bgCtx.rotate(aMid);
    bgCtx.beginPath();
    bgCtx.moveTo(maxR * 0.42, 0);
    bgCtx.quadraticCurveTo(maxR * 0.58, -maxR * 0.12, maxR * 0.84, 0);
    bgCtx.quadraticCurveTo(maxR * 0.58, maxR * 0.12, maxR * 0.42, 0);
    bgCtx.closePath();

    const petalGrad = bgCtx.createLinearGradient(maxR * 0.42, 0, maxR * 0.84, 0);
    petalGrad.addColorStop(0, GLASS_PALETTE[(i + 3) % GLASS_PALETTE.length]);
    petalGrad.addColorStop(1, "#ffe5a3");
    bgCtx.fillStyle = petalGrad;
    bgCtx.fill();
    bgCtx.strokeStyle = "#10111a";
    bgCtx.lineWidth = 2.5;
    bgCtx.stroke();
    bgCtx.restore();
  }

  // Inner diamond lattice ring
  for (let i = 0; i < petals; i++) {
    const a1 = i * step;
    const a2 = a1 + step;
    drawGlassSegment(bgCtx, maxR * 0.24, maxR * 0.42, a1, a2, GLASS_PALETTE[(i + 5) % GLASS_PALETTE.length], "#10111a", 2.5);
  }

  // Central luminous sunburst medallion
  const sunGrad = bgCtx.createRadialGradient(0, 0, 4, 0, 0, maxR * 0.24);
  sunGrad.addColorStop(0, "#fff8d6");
  sunGrad.addColorStop(0.55, "#f4a261");
  sunGrad.addColorStop(1, "#b5179e");
  bgCtx.beginPath();
  bgCtx.arc(0, 0, maxR * 0.24, 0, Math.PI * 2);
  bgCtx.fillStyle = sunGrad;
  bgCtx.fill();
  bgCtx.strokeStyle = "#10111a";
  bgCtx.lineWidth = 4;
  bgCtx.stroke();

  // Central 12-point star
  bgCtx.beginPath();
  const points = 12;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? maxR * 0.19 : maxR * 0.085;
    const angle = (i * Math.PI) / points;
    const sx = Math.cos(angle) * r;
    const sy = Math.sin(angle) * r;
    if (i === 0) bgCtx.moveTo(sx, sy);
    else bgCtx.lineTo(sx, sy);
  }
  bgCtx.closePath();
  bgCtx.fillStyle = "#ffe082";
  bgCtx.fill();
  bgCtx.strokeStyle = "#1b1426";
  bgCtx.lineWidth = 2;
  bgCtx.stroke();

  // Dark translucent wash so foreground gameplay remains crisp & readable
  bgCtx.beginPath();
  bgCtx.arc(0, 0, maxR, 0, Math.PI * 2);
  bgCtx.fillStyle = "rgba(10, 8, 18, 0.22)";
  bgCtx.fill();

  bgCtx.restore();
}

// Build the stained-glass rose window once into the offscreen canvas
drawRoseWindowToCache();

// ---------------------------------------------------------------------------
// Render Loop
// ---------------------------------------------------------------------------
function drawBackground() {
  ctx.drawImage(bgCanvas, 0, 0);

  // Subtle animated light rays rotating across the stained glass
  const time = performance.now() * 0.00018;
  ctx.save();
  ctx.translate(GAME_WIDTH / 2, GAME_HEIGHT / 2);
  ctx.rotate(time);
  ctx.globalCompositeOperation = "screen";

  const rayCount = 6;
  for (let i = 0; i < rayCount; i++) {
    ctx.rotate((Math.PI * 2) / rayCount);
    const rayGrad = ctx.createLinearGradient(0, 0, 260, 0);
    rayGrad.addColorStop(0, "rgba(255, 240, 190, 0.12)");
    rayGrad.addColorStop(1, "rgba(255, 240, 190, 0)");
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(260, -28);
    ctx.lineTo(260, 28);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawStar() {
  if (!star) return;
  const pulseRadius = star.radius + Math.sin(star.pulse) * 2.5;

  ctx.save();
  ctx.fillStyle = "#ffd166";
  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(star.x, star.y, pulseRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHazards() {
  ctx.save();
  ctx.fillStyle = "#ff5e78";
  ctx.shadowColor = "#ff5e78";
  ctx.shadowBlur = 12;

  for (const hazard of hazards) {
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPlayer() {
  ctx.save();
  if (player.invulnerableTimer > 0 && Math.floor(player.invulnerableTimer * 10) % 2 === 0) {
    ctx.globalAlpha = 0.4;
  }

  ctx.fillStyle = player.color;
  ctx.shadowColor = player.color;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function render() {
  drawBackground();
  drawStar();
  drawHazards();
  drawPlayer();
}

// ---------------------------------------------------------------------------
// Main Loop
// ---------------------------------------------------------------------------
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - state.lastTime) / 1000, 0.05);
  state.lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

// Initialize HUD and start render loop
updateHUD();
spawnStar();
requestAnimationFrame((timestamp) => {
  state.lastTime = timestamp;
  gameLoop(timestamp);
});
