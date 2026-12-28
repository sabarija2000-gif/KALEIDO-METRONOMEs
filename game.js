// ---------------------------------------------------------------------------
// Canvas & UI References
// ---------------------------------------------------------------------------
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const timerEl = document.getElementById("timer");
const highScoreEl = document.getElementById("highScore");
const livesEl = document.getElementById("lives");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const restartBtn = document.getElementById("restartBtn");

const rhythmMarker = document.getElementById("rhythmMarker");
const bpmLabel = document.getElementById("bpmLabel");
const beatDots = Array.from(document.querySelectorAll("#beatDots .beat-dot"));

// ---------------------------------------------------------------------------
// Game Configuration & State
// ---------------------------------------------------------------------------
const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;
const HIGH_SCORE_KEY = "star_collector_high_score";

const state = {
  mode: "menu", // "menu" | "playing" | "paused" | "gameover"
  level: 1,
  score: 0,
  highScore: Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0,
  lives: 3,
  elapsedTime: 0,
  lastTime: 0,
  hazardSpawnTimer: 0,
  guideStep: 0,      // 0: move, 1: jump, 2: feel beat, 3: collect star, 4: done
  guideBeatCount: 0,
  guideStartX: 0,
};

const GROUND_Y = GAME_HEIGHT - 44;
const GRAVITY = 1280;
const JUMP_VELOCITY = -540;

// ---------------------------------------------------------------------------
// Symmetry-Shard Metronome (Changing Tempos & Polyrhythms)
// ---------------------------------------------------------------------------
const TEMPO_PHASES = [
  { name: "AND", fullName: "ANDANTE", bpm: 64 },   // calm, steady
  { name: "MOD", fullName: "MODERATO", bpm: 84 },  // standard
  { name: "ALL", fullName: "ALLEGRO", bpm: 108 },  // lively, fast
  { name: "ADA", fullName: "ADAGIO", bpm: 52 },    // slow, dramatic
];

const metronome = {
  bpm: TEMPO_PHASES[1].bpm,
  tempoName: TEMPO_PHASES[1].name,
  tempoIndex: 1,
  phase: 0,        // continuous beat progress
  swing: 0,        // -1..1 primary pendulum angle factor
  beatPulse: 0,    // 1 on tick, decays to 0
  lastBeat: -1,
  beatsInTempo: 0,
  bannerText: "",
  bannerTimer: 0,
  rings: [],       // expanding pulse rings
};

const LEVEL2_TEMPO_PHASES = [
  { name: "VIV", fullName: "VIVACE", bpm: 96 },     // brisk
  { name: "PRS", fullName: "PRESTO", bpm: 118 },    // fast
  { name: "FRZ", fullName: "FURIOUS", bpm: 132 },   // intense
  { name: "SNC", fullName: "SYNCOPATED", bpm: 84 }, // tricky offset
];

function getActiveTempos() {
  return state.level === 2 ? LEVEL2_TEMPO_PHASES : TEMPO_PHASES;
}

// Level 2: split left/right lanes, faster asymmetric rhythms, more unstable floors
const LEVEL2_PLATFORMS = [
  // Split lane bottom entry (both unstable!)
  { baseX: 70, baseY: 374, x: 70, y: 374, prevX: 70, prevY: 374, w: 135, h: 16, color: "#f77f00", moveType: "mirrorX", amp: 45, dir: 1, freq: 1.5, offset: 0, pulse: 0, unstable: true, crumbleTimer: 0, triggered: false, broken: false, respawnTimer: 0 },
  { baseX: 595, baseY: 374, x: 595, y: 374, prevX: 595, prevY: 374, w: 135, h: 16, color: "#f77f00", moveType: "mirrorX", amp: 45, dir: -1, freq: 1.25, offset: Math.PI / 2, pulse: 0, unstable: true, crumbleTimer: 0, triggered: false, broken: false, respawnTimer: 0 },
  // Split lane mid risers (vertical polyrhythm)
  { baseX: 115, baseY: 286, x: 115, y: 286, prevX: 115, prevY: 286, w: 120, h: 16, color: "#2a9d8f", moveType: "mirrorY", amp: 32, dir: 1, freq: 1.5, offset: 0, pulse: 0, unstable: false },
  { baseX: 565, baseY: 286, x: 565, y: 286, prevX: 565, prevY: 286, w: 120, h: 16, color: "#00b4d8", moveType: "mirrorY", amp: 36, dir: -1, freq: 1.75, offset: Math.PI / 3, pulse: 0, unstable: false },
  // Split lane upper target ledges (unstable!)
  { baseX: 85, baseY: 196, x: 85, y: 196, prevX: 85, prevY: 196, w: 125, h: 16, color: "#ef476f", moveType: "mirrorX", amp: 35, dir: 1, freq: 1, offset: 0, pulse: 0, unstable: true, crumbleTimer: 0, triggered: false, broken: false, respawnTimer: 0 },
  { baseX: 590, baseY: 196, x: 590, y: 196, prevX: 590, prevY: 196, w: 125, h: 16, color: "#ef476f", moveType: "mirrorX", amp: 35, dir: -1, freq: 1.5, offset: Math.PI / 4, pulse: 0, unstable: true, crumbleTimer: 0, triggered: false, broken: false, respawnTimer: 0 },
  // Center bridge & crown
  { baseX: 330, baseY: 294, x: 330, y: 294, prevX: 330, prevY: 294, w: 140, h: 16, color: "#8338ec", moveType: "mirrorY", amp: 24, dir: 1, freq: 1, offset: 0, pulse: 0, unstable: true, crumbleTimer: 0, triggered: false, broken: false, respawnTimer: 0 },
  { baseX: 325, baseY: 112, x: 325, y: 112, prevX: 325, prevY: 112, w: 150, h: 16, color: "#e63946", moveType: "mirrorX", amp: 60, dir: -1, freq: 0.75, offset: 0, pulse: 0, unstable: false },
];

// Dual targets for Level 2 (both must be collected to unlock the Sanctuary Arch)
let dualTargets = [];

function createLevel2Targets() {
  dualTargets = [
    { platIndex: 4, x: 0, y: 0, radius: 13, collected: false, color: "#5ce1e6" },
    { platIndex: 5, x: 0, y: 0, radius: 13, collected: false, color: "#ff758f" },
  ];
}

// Active platform array (Level 1 by default)
let platforms = [
  // Tier 1: left moves in 1:1 fundamental sway, right moves faster in counter-rhythm (1.5x) & is unstable
  { baseX: 120, baseY: 368, x: 120, y: 368, prevX: 120, prevY: 368, w: 160, h: 16, color: "#3a86ff", moveType: "mirrorX", amp: 65, dir: 1, freq: 1, offset: 0, pulse: 0, unstable: false },
  { baseX: 520, baseY: 368, x: 520, y: 368, prevX: 520, prevY: 368, w: 160, h: 16, color: "#f77f00", moveType: "mirrorX", amp: 55, dir: -1, freq: 1.5, offset: Math.PI / 3, pulse: 0, unstable: true, crumbleTimer: 0, triggered: false, broken: false, respawnTimer: 0 },
  // Tier 2: center hub crossing the symmetry line with slow drift
  { baseX: 310, baseY: 280, x: 310, y: 280, prevX: 310, prevY: 280, w: 180, h: 16, color: "#f4a261", moveType: "mirrorX", amp: 38, dir: 1, freq: 0.5, offset: Math.PI / 2, pulse: 0, unstable: false },
  // Tier 3: left rises/falls at 1.5x & is unstable, right rises/falls at 1x offset
  { baseX: 145, baseY: 192, x: 145, y: 192, prevX: 145, prevY: 192, w: 150, h: 16, color: "#ef476f", moveType: "mirrorY", amp: 36, dir: 1, freq: 1.5, offset: 0, pulse: 0, unstable: true, crumbleTimer: 0, triggered: false, broken: false, respawnTimer: 0 },
  { baseX: 505, baseY: 192, x: 505, y: 192, prevX: 505, prevY: 192, w: 150, h: 16, color: "#00b4d8", moveType: "mirrorY", amp: 40, dir: -1, freq: 1, offset: Math.PI / 4, pulse: 0, unstable: false },
  // Tier 4: top crown slow horizontal sweep across the axis
  { baseX: 325, baseY: 112, x: 325, y: 112, prevX: 325, prevY: 112, w: 150, h: 16, color: "#e63946", moveType: "mirrorX", amp: 52, dir: -1, freq: 0.5, offset: 0, pulse: 0, unstable: false },
];
const LEVEL1_PLATFORMS = platforms.map((p) => ({ ...p }));

const player = {
  x: GAME_WIDTH / 2,
  y: GROUND_Y - 22,
  vx: 0,
  vy: 0,
  radius: 22,
  maxSpeed: 310,
  accel: 1900,
  friction: 1500,
  facing: 1,
  onGround: false,
  coyoteTimer: 0,
  scaleX: 1,
  scaleY: 1,
  runCycle: 0,
  color: "#5ce1e6",
  invulnerableTimer: 0,
  trail: [],
};

// Finish point perched on the top crown platform (Tier 4)
const finishPoint = {
  x: GAME_WIDTH / 2,
  y: 74,
  radius: 22,
  pulse: 0,
};

let dustParticles = [];
let scorePopups = [];
let star = null;
let hazards = [];

function addScore(points, x, y, label = "") {
  state.score += points;
  if (state.score > state.highScore) {
    state.highScore = state.score;
    localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore));
  }
  updateHUD();
  scorePopups.push({
    x,
    y,
    text: label ? `${label} +${points}` : `+${points}`,
    life: 1,
    vy: -48,
  });
}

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

  if (state.mode === "gameover" && (key === "r" || key === "enter")) {
    startBtn.click();
    return;
  }

  keys.add(key);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

startBtn.onclick = () => startGame(1);
if (pauseBtn) pauseBtn.addEventListener("click", togglePause);
if (restartBtn) restartBtn.addEventListener("click", () => startGame(state.level));

// ---------------------------------------------------------------------------
// Helper Functions
// ---------------------------------------------------------------------------
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateHUD() {
  if (scoreEl) scoreEl.textContent = state.score;
  if (levelEl) levelEl.textContent = state.level;
  if (timerEl) timerEl.textContent = formatTime(state.elapsedTime);
  if (highScoreEl) highScoreEl.textContent = state.highScore;
  if (livesEl) livesEl.textContent = state.lives;
  if (pauseBtn) pauseBtn.textContent = state.mode === "paused" ? "Resume" : "Pause";
}

function showOverlay(title, message, buttonText, variant = "") {
  overlayTitle.textContent = title;
  overlayMessage.textContent = message;
  startBtn.textContent = buttonText;
  overlay.classList.remove("hidden", "victory", "failure");
  if (variant) overlay.classList.add(variant);
}

function hideOverlay() {
  overlay.classList.remove("victory", "failure");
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
  // Pick a random platform or the ground so the star is always reachable
  const useGround = Math.random() < 0.2;
  if (useGround) {
    star = {
      x: randomRange(60, GAME_WIDTH - 60),
      y: GROUND_Y - 26,
      radius: 10,
      pulse: 0,
    };
    return;
  }

  const plat = platforms[Math.floor(Math.random() * platforms.length)];
  star = {
    x: randomRange(plat.x + 22, plat.x + plat.w - 22),
    y: plat.y - 26,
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
function resetGame(level = 1) {
  state.level = level;
  if (level === 1) {
    state.score = 0;
    state.elapsedTime = 0;
  }
  state.lives = 3;
  state.hazardSpawnTimer = 0;

  platforms = (level === 2 ? LEVEL2_PLATFORMS : LEVEL1_PLATFORMS).map((p) => ({ ...p }));
  if (level === 2) createLevel2Targets();
  else dualTargets = [];

  player.x = GAME_WIDTH / 2;
  player.y = GROUND_Y - player.radius;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.onGround = true;
  player.coyoteTimer = 0;
  player.scaleX = 1;
  player.scaleY = 1;
  player.runCycle = 0;
  player.invulnerableTimer = 0;
  player.trail = [];
  player.currentPlatform = null;
  player.lastScoredPlatform = null;

  const tempos = getActiveTempos();
  metronome.tempoIndex = 0;
  metronome.bpm = tempos[0].bpm;
  metronome.tempoName = tempos[0].name;
  metronome.phase = 0;
  metronome.swing = 0;
  metronome.beatPulse = 0;
  metronome.lastBeat = -1;
  metronome.beatsInTempo = 0;
  metronome.bannerText = level === 2
    ? `LEVEL 2 · SPLIT LANES (${tempos[0].bpm} BPM)`
    : `LEVEL 1 · ${tempos[0].fullName} (${tempos[0].bpm} BPM)`;
  metronome.bannerTimer = 2.2;
  metronome.rings = [];

  state.guideStep = level === 1 ? 0 : 4;
  state.guideBeatCount = 0;
  state.guideStartX = GAME_WIDTH / 2;

  for (const plat of platforms) {
    plat.x = plat.baseX;
    plat.y = plat.baseY;
    plat.prevX = plat.baseX;
    plat.prevY = plat.baseY;
    plat.pulse = 0;
    if (plat.unstable) {
      plat.triggered = false;
      plat.broken = false;
      plat.crumbleTimer = 0;
      plat.respawnTimer = 0;
    }
  }

  dustParticles = [];
  scorePopups = [];
  hazards = [];
  spawnStar();
  updateHUD();
}

function startGame(level = 1) {
  resetGame(level);
  state.mode = "playing";
  state.lastTime = performance.now();
  startBtn.onclick = () => startGame(1);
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

function victory() {
  const levelBonus = state.level === 2 ? 100 : 50;
  addScore(levelBonus, player.x, player.y - 24, `LVL ${state.level} CLEAR`);
  state.mode = "gameover";
  updateHUD();

  if (state.level === 1) {
    startBtn.onclick = () => startGame(2);
    showOverlay(
      "Level 1 Complete!",
      `Time: ${formatTime(state.elapsedTime)}  |  Score: ${state.score}  |  Best: ${state.highScore}`,
      "Next Level",
      "victory"
    );
  } else {
    startBtn.onclick = () => startGame(1);
    showOverlay(
      "You Conquered the Rose Window!",
      `Time: ${formatTime(state.elapsedTime)}  |  Score: ${state.score}  |  Best: ${state.highScore}`,
      "Play Again",
      "victory"
    );
  }
}

function gameOver() {
  state.mode = "gameover";
  if (state.score > state.highScore) {
    state.highScore = state.score;
    localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore));
  }
  updateHUD();
  startBtn.onclick = () => startGame(state.level);
  showOverlay(
    "Level Failed",
    `Level ${state.level}  |  Time: ${formatTime(state.elapsedTime)}  |  Score: ${state.score}  |  Best: ${state.highScore}`,
    "Restart Instantly",
    "failure"
  );
}

// ---------------------------------------------------------------------------
// Update Loop
// ---------------------------------------------------------------------------
function spawnDust(x, y, count = 7) {
  for (let i = 0; i < count; i++) {
    const angle = Math.PI + Math.random() * Math.PI;
    const speed = randomRange(40, 130);
    dustParticles.push({
      x: x + randomRange(-10, 10),
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.45 - 20,
      size: randomRange(2.5, 5.5),
      life: 1,
      decay: randomRange(2.2, 3.6),
    });
  }
}

function updateMetronome(dt) {
  const scoreBoost = Math.min(state.score * 2, 24);
  const activeBpm = metronome.bpm + scoreBoost;
  const beatsPerSecond = activeBpm / 60;
  metronome.phase += dt * beatsPerSecond;
  metronome.swing = Math.sin(metronome.phase * Math.PI);

  if (metronome.bannerTimer > 0) {
    metronome.bannerTimer = Math.max(0, metronome.bannerTimer - dt);
  }

  const currentBeat = Math.floor(metronome.phase);
  if (currentBeat !== metronome.lastBeat) {
    metronome.lastBeat = currentBeat;
    metronome.beatPulse = 1;
    metronome.beatsInTempo += 1;
    metronome.rings.push({ radius: 18, alpha: 0.65 });

    // Cycle tempo every 8 beats for changing rhythms
    if (metronome.beatsInTempo >= 8) {
      const tempos = getActiveTempos();
      metronome.beatsInTempo = 0;
      metronome.tempoIndex = (metronome.tempoIndex + 1) % tempos.length;
      const nextPhase = tempos[metronome.tempoIndex];
      metronome.bpm = nextPhase.bpm;
      metronome.tempoName = nextPhase.name;
      metronome.bannerText = `${nextPhase.fullName} · ${nextPhase.bpm + scoreBoost} BPM`;
      metronome.bannerTimer = 1.6;

      // In Level 2, shift platform directions & phase offsets on every tempo change!
      if (state.level === 2) {
        for (const plat of platforms) {
          plat.dir = -plat.dir;
          plat.offset = (plat.offset || 0) + Math.PI / 4;
        }
      }
    }

    // Track beats during guided Step 3 (understanding the metronome)
    if (state.guideStep === 2 && player.currentPlatform) {
      state.guideBeatCount += 1;
      if (state.guideBeatCount >= 3) state.guideStep = 3;
    }

    // Update 4-beat diamond pip indicator
    const beatIndex = ((currentBeat % 4) + 4) % 4;
    beatDots.forEach((dot, idx) => {
      dot.classList.toggle("active", idx === beatIndex);
    });
  }

  // Update sliding timing marker in the HUD
  if (rhythmMarker) {
    const pct = 50 + metronome.swing * 46;
    rhythmMarker.style.left = `${pct}%`;
  }
  if (bpmLabel) {
    bpmLabel.textContent = `${activeBpm} BPM · ${metronome.tempoName}`;
  }

  metronome.beatPulse = Math.max(0, metronome.beatPulse - dt * 3.5);

  // Update pulse rings
  for (let i = metronome.rings.length - 1; i >= 0; i--) {
    const ring = metronome.rings[i];
    ring.radius += dt * 190;
    ring.alpha -= dt * 0.9;
    if (ring.alpha <= 0) metronome.rings.splice(i, 1);
  }

  // Move synchronized platforms with their own distinct rhythms
  for (const plat of platforms) {
    plat.prevX = plat.x;
    plat.prevY = plat.y;

    const wave = Math.sin(metronome.phase * Math.PI * (plat.freq || 1) + (plat.offset || 0));
    // Glow softly when reaching a turn-around peak
    plat.pulse = Math.max(0, Math.abs(wave) - 0.85) / 0.15;

    if (plat.moveType === "mirrorX") {
      plat.x = plat.baseX + wave * plat.amp * plat.dir;
    } else if (plat.moveType === "mirrorY") {
      plat.y = plat.baseY + wave * plat.amp * plat.dir;
    }

    // Update unstable platform crumble/respawn timers
    if (plat.unstable) {
      if (plat.broken) {
        plat.respawnTimer -= dt;
        if (plat.respawnTimer <= 0) {
          plat.broken = false;
          plat.triggered = false;
          plat.crumbleTimer = 0;
        }
      } else if (plat.triggered) {
        plat.crumbleTimer -= dt;
        if (Math.random() < dt * 8) {
          spawnDust(plat.x + randomRange(10, plat.w - 10), plat.y + plat.h, 1);
        }
        if (plat.crumbleTimer <= 0) {
          plat.broken = true;
          plat.respawnTimer = 3.5;
          spawnDust(plat.x + plat.w * 0.3, plat.y + plat.h * 0.5, 8);
          spawnDust(plat.x + plat.w * 0.7, plat.y + plat.h * 0.5, 8);
          if (player.currentPlatform === plat) {
            player.currentPlatform = null;
            player.onGround = false;
          }
        }
      }
    }
  }
}

function update(dt) {
  if (state.mode !== "playing") return;

  // Update game timer
  state.elapsedTime += dt;
  if (timerEl) timerEl.textContent = formatTime(state.elapsedTime);

  // Tick the Symmetry-Shard Metronome and update moving platforms
  updateMetronome(dt);

  // Carry the player along with the moving platform they're standing on
  if (player.onGround && player.currentPlatform) {
    const p = player.currentPlatform;
    const footHalfW = 10;
    const stillOver = !p.broken && (player.x + footHalfW > p.x) && (player.x - footHalfW < p.x + p.w);
    if (stillOver) {
      player.x += p.x - p.prevX;
      player.y += p.y - p.prevY;
    } else {
      player.currentPlatform = null;
      player.onGround = false;
    }
  }

  // Horizontal smooth movement (acceleration + friction)
  let moveX = 0;
  if (keys.has("arrowleft")) moveX -= 1;
  if (keys.has("arrowright")) moveX += 1;

  if (moveX !== 0) {
    player.vx += moveX * player.accel * dt;
    player.facing = moveX;
  } else {
    const drop = player.friction * dt;
    if (Math.abs(player.vx) <= drop) player.vx = 0;
    else player.vx -= Math.sign(player.vx) * drop;
  }

  player.vx = Math.max(-player.maxSpeed, Math.min(player.maxSpeed, player.vx));

  // Coyote time for responsive jumping
  if (player.onGround) {
    player.coyoteTimer = 0.1;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  // Jump input
  const jumpPressed = keys.has(" ");
  if (jumpPressed && player.coyoteTimer > 0) {
    player.vy = JUMP_VELOCITY;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.scaleX = 0.78;
    player.scaleY = 1.28;
    spawnDust(player.x, GROUND_Y, 6);
  }

  // Gravity & vertical integration
  const wasOnGround = player.onGround;
  const prevBottom = player.y + player.radius;
  player.vy += GRAVITY * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Swept one-way platform & unstable floor collisions (handles moving platforms accurately)
  let landed = false;
  let landedPlatform = null;
  if (player.vy >= 0) {
    const newBottom = player.y + player.radius;
    const footHalfW = 10;
    let bestTop = Infinity;

    for (const plat of platforms) {
      if (plat.broken) continue;
      const withinX = (player.x + footHalfW > plat.x) && (player.x - footHalfW < plat.x + plat.w);
      // Compare relative to both previous and current platform top to prevent tunneling
      const wasAbove = prevBottom <= plat.prevY + 6 || prevBottom <= plat.y + 6;
      const isAtOrBelow = newBottom >= plat.y;

      if (withinX && wasAbove && isAtOrBelow && plat.y < bestTop) {
        bestTop = plat.y;
        landedPlatform = plat;
      }
    }

    if (landedPlatform) {
      player.y = landedPlatform.y - player.radius;
      if (!wasOnGround && player.vy > 180) {
        player.scaleX = 1.26;
        player.scaleY = 0.76;
        spawnDust(player.x, landedPlatform.y, 7);
        // Award points for a successful platform jump
        if (player.lastScoredPlatform !== landedPlatform) {
          addScore(5, player.x, landedPlatform.y - 28, "JUMP");
          player.lastScoredPlatform = landedPlatform;
        }
      }
      // Trigger unstable floor crumble timer (tighter 1.5s in Level 2, 2.0s in Level 1)
      if (landedPlatform.unstable && !landedPlatform.triggered) {
        landedPlatform.triggered = true;
        landedPlatform.crumbleTimer = state.level === 2 ? 1.5 : 2.0;
      }
      player.vy = 0;
      landed = true;
    }
  }

  // Floor collision
  if (!landed && player.y + player.radius >= GROUND_Y) {
    player.y = GROUND_Y - player.radius;
    if (!wasOnGround && player.vy > 180) {
      player.scaleX = 1.28;
      player.scaleY = 0.74;
      spawnDust(player.x, GROUND_Y, 9);
    }
    player.vy = 0;
    landed = true;
  }

  player.onGround = landed;
  player.currentPlatform = landedPlatform;

  // Clamp player inside horizontal canvas bounds
  player.x = Math.max(player.radius, Math.min(GAME_WIDTH - player.radius, player.x));

  // Smoothly relax squash & stretch back to (1, 1)
  const relax = 1 - Math.exp(-14 * dt);
  player.scaleX += (1 - player.scaleX) * relax;
  player.scaleY += (1 - player.scaleY) * relax;

  // Running cycle animation
  if (player.onGround && Math.abs(player.vx) > 20) {
    player.runCycle += dt * Math.abs(player.vx) * 0.048;
  } else {
    player.runCycle += dt * 1.5;
  }

  // Update glowing scarf/trail
  player.trail.unshift({ x: player.x - player.facing * 8, y: player.y + 2 });
  if (player.trail.length > 10) player.trail.pop();

  // Update dust particles
  for (let i = dustParticles.length - 1; i >= 0; i--) {
    const p = dustParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) dustParticles.splice(i, 1);
  }

  // Update floating score popups
  for (let i = scorePopups.length - 1; i >= 0; i--) {
    const sp = scorePopups[i];
    sp.y += sp.vy * dt;
    sp.life -= dt * 1.1;
    if (sp.life <= 0) scorePopups.splice(i, 1);
  }

  if (player.invulnerableTimer > 0) {
    player.invulnerableTimer -= dt;
  }

  // Advance beginner-friendly guided steps
  if (state.guideStep === 0 && Math.abs(player.x - state.guideStartX) > 40) {
    state.guideStep = 1;
  } else if (state.guideStep === 1 && player.currentPlatform) {
    state.guideStep = 2;
    state.guideBeatCount = 0;
  }

  // Update Level 2 dual targets (both required to unlock the Sanctuary Arch)
  for (const target of dualTargets) {
    if (target.collected) continue;
    const plat = platforms[target.platIndex];
    target.x = plat.x + plat.w / 2;
    target.y = plat.y - 26;
    if (distance(player, target) < player.radius + target.radius) {
      target.collected = true;
      addScore(25, target.x, target.y - 16, "SHARD");
      spawnDust(target.x, target.y, 12);
    }
  }

  const allTargetsCollected = dualTargets.every((t) => t.collected);

  // Update finish point position to ride on top of the crown platform
  const crown = platforms[platforms.length - 1];
  finishPoint.x = crown.x + crown.w / 2;
  finishPoint.y = crown.y - 34;
  finishPoint.pulse += dt * 3;

  // Check victory collision with finish point (only when unlocked!)
  if (allTargetsCollected && distance(player, finishPoint) < player.radius + finishPoint.radius) {
    victory();
    return;
  }

  // Star animation & pickup
  if (star) {
    star.pulse += dt * 4;
    if (distance(player, star) < player.radius + star.radius) {
      addScore(10, star.x, star.y - 12, "STAR");
      if (state.guideStep < 4) {
        state.guideStep = 4;
        addScore(15, player.x, player.y - 34, "GUIDE");
      }
      spawnStar();
    }
  }

  // Spawn hazards over time (tighter pacing in Level 2)
  state.hazardSpawnTimer += dt;
  const minInterval = state.level === 2 ? 0.42 : 0.55;
  const baseInterval = state.level === 2 ? 1.1 : 1.4;
  const spawnInterval = Math.max(minInterval, baseInterval - state.score * 0.03);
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

function drawGroundAndDust() {
  // Ornate stone ledge at the bottom of the rose window
  ctx.save();
  const ledgeGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GAME_HEIGHT);
  ledgeGrad.addColorStop(0, "#3a3248");
  ledgeGrad.addColorStop(0.25, "#1f1a2b");
  ledgeGrad.addColorStop(1, "#0d0a14");
  ctx.fillStyle = ledgeGrad;
  ctx.fillRect(0, GROUND_Y, GAME_WIDTH, GAME_HEIGHT - GROUND_Y);

  // Subtle gold trim line
  ctx.strokeStyle = "rgba(255, 209, 102, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y + 1);
  ctx.lineTo(GAME_WIDTH, GROUND_Y + 1);
  ctx.stroke();

  // Dust particles
  for (const p of dustParticles) {
    ctx.globalAlpha = Math.max(0, p.life) * 0.7;
    ctx.fillStyle = "#ffe6a7";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer() {
  ctx.save();
  if (player.invulnerableTimer > 0 && Math.floor(player.invulnerableTimer * 10) % 2 === 0) {
    ctx.globalAlpha = 0.4;
  }

  // Soft ground shadow (shrinks when jumping higher)
  const heightAboveGround = Math.max(0, GROUND_Y - (player.y + player.radius));
  const shadowScale = Math.max(0.35, 1 - heightAboveGround / 260);
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(player.x, GROUND_Y + 2, 18 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Flowing glowing scarf / trail
  for (let i = player.trail.length - 1; i >= 0; i--) {
    const pt = player.trail[i];
    const t = 1 - i / player.trail.length;
    ctx.fillStyle = `rgba(92, 225, 230, ${t * 0.45})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y + Math.sin(player.runCycle + i * 0.5) * 2, 6 + t * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Character transform with lean, bob, and squash & stretch
  const speedRatio = player.vx / player.maxSpeed;
  const bob = player.onGround && Math.abs(player.vx) > 20 ? Math.abs(Math.sin(player.runCycle * 2)) * -4 : Math.sin(player.runCycle) * 1.5;
  const lean = speedRatio * 0.16;

  ctx.translate(player.x, player.y + player.radius + bob);
  ctx.rotate(lean);
  ctx.scale(player.scaleX, player.scaleY);
  ctx.translate(0, -player.radius);

  // Animated legs
  const legSwing = player.onGround && Math.abs(player.vx) > 20 ? Math.sin(player.runCycle * 2) * 8 : (player.onGround ? 0 : -4);
  ctx.fillStyle = "#162436";
  ctx.beginPath();
  ctx.roundRect(-9 + legSwing * 0.5, 10, 7, 13, 3.5);
  ctx.roundRect(2 - legSwing * 0.5, 10, 7, 13, 3.5);
  ctx.fill();

  // Glowing body / cloak
  ctx.shadowColor = player.color;
  ctx.shadowBlur = 16;
  const bodyGrad = ctx.createRadialGradient(-4, -8, 3, 0, 0, player.radius + 4);
  bodyGrad.addColorStop(0, "#c8ffff");
  bodyGrad.addColorStop(0.5, player.color);
  bodyGrad.addColorStop(1, "#1e6f9f");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, -2, player.radius - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Lead outline for stained-glass coherence
  ctx.strokeStyle = "#10121c";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Expressive eyes facing movement direction
  const eyeOffsetX = player.facing * 5;
  const eyeOffsetY = player.vy < -80 ? -5 : player.vy > 120 ? -1 : -3;
  ctx.fillStyle = "#0e1320";
  ctx.beginPath();
  ctx.ellipse(eyeOffsetX - 4, eyeOffsetY, 2.8, 3.8, 0, 0, Math.PI * 2);
  ctx.ellipse(eyeOffsetX + 4, eyeOffsetY, 2.8, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eye sparkles
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(eyeOffsetX - 4.7, eyeOffsetY - 1.2, 1.1, 0, Math.PI * 2);
  ctx.arc(eyeOffsetX + 3.3, eyeOffsetY - 1.2, 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPlatforms() {
  for (const plat of platforms) {
    ctx.save();

    if (plat.broken) {
      // Faint ghost outline while respawning
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.setLineDash([5, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      continue;
    }

    // Shake effect as an unstable platform is about to crumble
    let shakeX = 0;
    let shakeY = 0;
    if (plat.unstable && plat.triggered) {
      const urgency = 1 - Math.max(0, plat.crumbleTimer) / 2.0;
      const amp = 1.2 + urgency * 3.8;
      shakeX = (Math.random() - 0.5) * amp * 2;
      shakeY = (Math.random() - 0.5) * amp;
    }

    const px = plat.x + shakeX;
    const py = plat.y + shakeY;

    // Soft drop shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.roundRect(px + 2, py + 5, plat.w, plat.h, 6);
    ctx.fill();

    // Dark stone platform body
    const bodyGrad = ctx.createLinearGradient(0, py, 0, py + plat.h);
    bodyGrad.addColorStop(0, plat.unstable ? "#4a3338" : "#3b334a");
    bodyGrad.addColorStop(1, "#181422");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(px, py, plat.w, plat.h, 6);
    ctx.fill();

    // Glowing stained-glass top bevel (brightens at rhythm peak)
    ctx.fillStyle = plat.color;
    ctx.shadowColor = plat.color;
    ctx.shadowBlur = 10 + (plat.pulse || 0) * 14;
    ctx.beginPath();
    ctx.roundRect(px + 3, py + 1, plat.w - 6, 5, 3);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Depleting timer bar on unstable platforms after stepping on them
    if (plat.unstable && plat.triggered) {
      const ratio = Math.max(0, plat.crumbleTimer / 2.0);
      ctx.fillStyle = "#ffe082";
      ctx.beginPath();
      ctx.roundRect(px + 3, py + 1, (plat.w - 6) * ratio, 5, 3);
      ctx.fill();
    }

    // Visual cracks on unstable platforms
    if (plat.unstable) {
      ctx.strokeStyle = "rgba(18, 12, 22, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + plat.w * 0.3, py + 2);
      ctx.lineTo(px + plat.w * 0.34, py + plat.h * 0.55);
      ctx.lineTo(px + plat.w * 0.28, py + plat.h - 1);
      ctx.moveTo(px + plat.w * 0.68, py + 2);
      ctx.lineTo(px + plat.w * 0.63, py + plat.h * 0.6);
      ctx.lineTo(px + plat.w * 0.71, py + plat.h - 1);
      ctx.stroke();
    }

    // Lead outline
    ctx.strokeStyle = "#10111a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px, py, plat.w, plat.h, 6);
    ctx.stroke();

    // Gold corner rivets
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(px + 10, py + plat.h * 0.62, 2.2, 0, Math.PI * 2);
    ctx.arc(px + plat.w - 10, py + plat.h * 0.62, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawMetronome() {
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;

  ctx.save();

  // Expanding beat pulse rings from center of the rose window
  for (const ring of metronome.rings) {
    ctx.strokeStyle = `rgba(255, 224, 130, ${ring.alpha * 0.45})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Visual symmetry lines across the rose window (misaligned & tilting in Level 2)
  const lineAlpha = 0.22 + metronome.beatPulse * 0.18;
  ctx.save();
  if (state.level === 2) {
    const driftX = Math.sin(metronome.phase * 0.5) * 26;
    const driftY = Math.cos(metronome.phase * 0.4) * 14;
    const tilt = Math.sin(metronome.phase * 0.35) * 0.085;
    ctx.translate(cx + driftX, cy + driftY);
    ctx.rotate(tilt);
    ctx.translate(-cx, -cy);
    ctx.strokeStyle = `rgba(255, 130, 150, ${lineAlpha * 1.05})`;
  } else {
    ctx.strokeStyle = `rgba(255, 232, 163, ${lineAlpha})`;
  }
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 8]);

  // Primary vertical symmetry axis
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, GROUND_Y);
  ctx.stroke();

  // Primary horizontal symmetry axis
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(GAME_WIDTH, cy);
  ctx.stroke();

  // Subtle diagonal symmetry axes
  ctx.strokeStyle = `rgba(255, 232, 163, ${lineAlpha * 0.55})`;
  ctx.setLineDash([4, 10]);
  const diag = Math.min(GAME_WIDTH, GAME_HEIGHT) * 0.47;
  ctx.beginPath();
  ctx.moveTo(cx - diag, cy - diag);
  ctx.lineTo(cx + diag, cy + diag);
  ctx.moveTo(cx + diag, cy - diag);
  ctx.lineTo(cx - diag, cy + diag);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.restore();

  // Pendulum anchor at top center
  const pivotX = GAME_WIDTH / 2;
  const pivotY = 22;
  const armLength = 52;
  const angle = metronome.swing * 0.62;
  const shardX = pivotX + Math.sin(angle) * armLength;
  const shardY = pivotY + Math.cos(angle) * armLength;

  // Faint arc guide
  ctx.strokeStyle = "rgba(255, 224, 130, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, armLength, Math.PI / 2 - 0.65, Math.PI / 2 + 0.65);
  ctx.stroke();

  // Pendulum rod
  ctx.strokeStyle = "#ffe082";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(shardX, shardY);
  ctx.stroke();

  // Anchor gem
  ctx.fillStyle = "#ffe082";
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Symmetry-Shard diamond crystal
  const pulseScale = 1 + metronome.beatPulse * 0.35;
  ctx.save();
  ctx.translate(shardX, shardY);
  ctx.rotate(-angle * 0.5);
  ctx.scale(pulseScale, pulseScale);

  ctx.shadowColor = "#ffd166";
  ctx.shadowBlur = 12 + metronome.beatPulse * 14;
  ctx.fillStyle = metronome.beatPulse > 0.35 ? "#fff6cc" : "#ffd166";
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(8, 0);
  ctx.lineTo(0, 12);
  ctx.lineTo(-8, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#161221";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // On-canvas tempo shift announcement banner
  if (metronome.bannerTimer > 0 && metronome.bannerText) {
    const alpha = Math.min(1, metronome.bannerTimer * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff6d6";
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 12;
    ctx.fillText(metronome.bannerText, GAME_WIDTH / 2, 102);
    ctx.restore();
  }

  ctx.restore();
}

function drawGuideHint() {
  if (state.mode !== "playing" || state.guideStep >= 4) return;

  const messages = [
    "Step 1/4: Press ← or → to move",
    "Step 2/4: Press SPACE to jump onto a platform",
    "Step 3/4: Feel the beat — platforms move with the gold shard",
    "Step 4/4: Collect the star! Cracked floors crumble in 2s",
  ];

  const text = messages[state.guideStep];
  ctx.save();
  ctx.font = "600 14px system-ui, -apple-system, sans-serif";
  const textWidth = ctx.measureText(text).width;
  const boxW = textWidth + 28;
  const boxH = 30;
  const bx = (GAME_WIDTH - boxW) / 2;
  const by = GROUND_Y - boxH - 10;

  ctx.fillStyle = "rgba(12, 10, 22, 0.82)";
  ctx.strokeStyle = "rgba(255, 209, 102, 0.65)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fff4d2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, GAME_WIDTH / 2, by + boxH / 2 + 0.5);
  ctx.restore();

  // Gentle bouncing arrow over the first star during step 4
  if (state.guideStep === 3 && star) {
    const bob = Math.sin(performance.now() * 0.006) * 5;
    ctx.save();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.moveTo(star.x, star.y - 22 + bob);
    ctx.lineTo(star.x - 7, star.y - 34 + bob);
    ctx.lineTo(star.x + 7, star.y - 34 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawDualTargets() {
  const t = performance.now() * 0.004;
  for (const target of dualTargets) {
    if (target.collected) continue;
    const bob = Math.sin(t + target.platIndex) * 3.5;

    ctx.save();
    ctx.translate(target.x, target.y + bob);
    ctx.shadowColor = target.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = target.color;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#fff8dc";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawFinishPoint() {
  const locked = dualTargets.some((t) => !t.collected);
  const pulse = Math.sin(finishPoint.pulse) * 3;
  ctx.save();
  ctx.translate(finishPoint.x, finishPoint.y);
  if (locked) ctx.globalAlpha = 0.42;

  // Outer radiant halo
  const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, finishPoint.radius + 14 + pulse);
  halo.addColorStop(0, locked ? "rgba(180, 180, 210, 0.35)" : "rgba(255, 243, 180, 0.85)");
  halo.addColorStop(0.5, locked ? "rgba(120, 120, 150, 0.15)" : "rgba(255, 209, 102, 0.35)");
  halo.addColorStop(1, "rgba(255, 209, 102, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, finishPoint.radius + 14 + pulse, 0, Math.PI * 2);
  ctx.fill();

  // Golden gothic arch frame
  ctx.strokeStyle = locked ? "#8d99ae" : "#ffd166";
  ctx.lineWidth = 3;
  ctx.fillStyle = "rgba(20, 14, 34, 0.72)";
  ctx.beginPath();
  ctx.arc(0, -4, 15, Math.PI, 0, false);
  ctx.lineTo(15, 20);
  ctx.lineTo(-15, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rotating inner diamond crest
  ctx.rotate(finishPoint.pulse * 0.4);
  ctx.fillStyle = locked ? "#adb5bd" : "#fff6cc";
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(7, 0);
  ctx.lineTo(0, 9);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawScorePopups() {
  ctx.save();
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  for (const sp of scorePopups) {
    ctx.globalAlpha = Math.max(0, sp.life);
    ctx.fillStyle = "#ffe082";
    ctx.shadowColor = "#000000";
    ctx.shadowBlur = 4;
    ctx.fillText(sp.text, sp.x, sp.y);
  }
  ctx.restore();
}

function render() {
  drawBackground();
  drawMetronome();
  drawPlatforms();
  drawDualTargets();
  drawFinishPoint();
  drawGroundAndDust();
  drawStar();
  drawHazards();
  drawPlayer();
  drawScorePopups();
  drawGuideHint();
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
