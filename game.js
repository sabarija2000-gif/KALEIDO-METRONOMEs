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
// Render Loop
// ---------------------------------------------------------------------------
function drawBackground() {
  ctx.fillStyle = "#0d1222";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Subtle grid
  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
  ctx.lineWidth = 1;
  const gridSize = 40;

  for (let x = gridSize; x < GAME_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GAME_HEIGHT);
    ctx.stroke();
  }

  for (let y = gridSize; y < GAME_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }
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
