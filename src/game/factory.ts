import type { Ball, World } from "./types";

export type FactoryColor = "red" | "yellow" | "blue";

export const FACTORY_COLORS: readonly FactoryColor[] = ["red", "yellow", "blue"];

export const FACTORY_BPM = 108;
export const FACTORY_BEAT_SEC = 60 / FACTORY_BPM;
export const FACTORY_BUTTON_CRUSH_POINTS = 3;
export const FACTORY_STUN_CRUSH_POINTS = 8;

export type FactoryButtonRect = {
  color: FactoryColor;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
};

export type FactoryLayout = {
  beltY: number;
  beltH: number;
  anvilX: number;
  anvilY: number;
  anvilW: number;
  pressIdleY: number;
  pressCrushY: number;
  crushZone: { x: number; y: number; w: number; h: number };
  launchers: { left: { x: number; y: number }; right: { x: number; y: number } };
  buttonPanel: { x: number; y: number; w: number; h: number };
  buttons: FactoryButtonRect[];
};

export type MechPhase =
  | "conveyor"
  | "diverting"
  | "crushing"
  | "loading"
  | "active"
  | "stunned";

export type BlueLobe = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
};

export type MechBall = {
  id: number;
  color: FactoryColor;
  phase: MechPhase;
  /** Conveyor travel direction: +1 left->right, -1 right->left. */
  dir: -1 | 1;
  /** Normalized progress along conveyor 0..1. */
  progress: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  spin: number;
  omega: number;
  /** Seconds remaining in current sub-phase (loading, active, stunned, crushing). */
  timer: number;
  maxTimer: number;
  /** Origin of crush so rewards distinguish button intercept vs stun-push. */
  crushSource: "button" | "stun";
  /** Red ball mine cooldown. */
  mineCd: number;
  /** Blue ball split lobes & laser arming. */
  split: boolean;
  laserWarmup: number;
  lobes: [BlueLobe, BlueLobe] | null;
  lobeAngle: number;
  lobeSep: number;
  /** Flattening ratio 1 -> 0.16 during hydraulic press crush. */
  squashY: number;
  /** Brief hit immunity after stun impact so player ball doesn't double-trigger. */
  hitLock: number;
};

export type FactoryMine = {
  id: number;
  x: number;
  y: number;
  baseY: number;
  r: number;
  life: number;
  maxLife: number;
  arm: number;
  bobPhase: number;
};

export type FactorySpark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
};

export type FactoryEvent =
  | { type: "beat" }
  | { type: "button"; color: FactoryColor; ok: boolean }
  | { type: "crush"; color: FactoryColor; points: number; source: "button" | "stun"; x: number; y: number }
  | { type: "launch"; color: FactoryColor; side: -1 | 1 }
  | { type: "stun"; color: FactoryColor; x: number; y: number }
  | { type: "mineBlast"; x: number; y: number }
  | { type: "vaporize"; x: number; y: number };

export type FactoryState = {
  clock: number;
  beatClock: number;
  beatCount: number;
  /** 0..1 decaying pulse on every drum beat. */
  beatPulse: number;
  /** Conveyor belt visual scroll offset (in px-equivalent units). */
  beltOffset: number;
  beltStepTarget: number;
  /** 0 = idle high, 1 = fully down on anvil. */
  pressDrop: number;
  pressState: "idle" | "down" | "hold" | "up";
  pressTimer: number;
  /** 0..1 impact shockwave flash when press slams shut. */
  pressImpact: number;
  /** 0..1 launcher flame burst (ONLY > 0 when firing a mech ball!). */
  launcherFlame: { left: number; right: number };
  /** 0..1 launcher charge-up warning while mech ball is loaded offscreen. */
  launcherCharge: { left: number; right: number };
  /** Button depression 0..1 and wrong-press flash timer. */
  buttonPress: Record<FactoryColor, number>;
  buttonWrong: Record<FactoryColor, number>;
  buttonLock: number;
  /** Single active/conveyor mechanical basketball (at most one at a time). */
  mech: MechBall | null;
  /** Cooldown before next mechanical basketball enters the conveyor. */
  spawnCd: number;
  nextId: number;
  /** Suspended mines dropped by red mech balls. */
  mines: FactoryMine[];
  /** Sparks / debris particles from crush, blasts, vaporization. */
  sparks: FactorySpark[];
  /** Vaporized player ball respawn timer (seconds > 0 means player ball is vaporized). */
  vaporizeLeft: number;
  /** Post-vaporize / post-blast grace immunity timer. */
  safeLeft: number;
  /** Counter of destroyed mech balls in this run. */
  crushedCount: number;
  /** Pending events for engine to consume (audio, score, callouts, combo break). */
  events: FactoryEvent[];
};

export function createFactory(): FactoryState {
  return {
    clock: 0,
    beatClock: 0,
    beatCount: 0,
    beatPulse: 0,
    beltOffset: 0,
    beltStepTarget: 0,
    pressDrop: 0,
    pressState: "idle",
    pressTimer: 0,
    pressImpact: 0,
    launcherFlame: { left: 0, right: 0 },
    launcherCharge: { left: 0, right: 0 },
    buttonPress: { red: 0, yellow: 0, blue: 0 },
    buttonWrong: { red: 0, yellow: 0, blue: 0 },
    buttonLock: 0,
    mech: null,
    spawnCd: 1.4,
    nextId: 1,
    mines: [],
    sparks: [],
    vaporizeLeft: 0,
    safeLeft: 0,
    crushedCount: 0,
    events: [],
  };
}

export function factoryLayout(world: World): FactoryLayout {
  const { w, h, floorY, ballR } = world;
  const beltY = floorY * 0.81;
  const beltH = Math.max(18, h * 0.026);
  const anvilW = Math.max(ballR * 4.4, w * 0.24);
  const anvilX = w * 0.5;
  const anvilY = beltY - 2;
  const pressIdleY = h * 0.14;
  const pressCrushY = anvilY - ballR * 0.45;
  const crushW = anvilW * 1.18;
  const crushH = ballR * 5.2;
  const crushZone = {
    x: anvilX - crushW * 0.5,
    y: anvilY - crushH + ballR * 0.8,
    w: crushW,
    h: crushH,
  };
  const launchers = {
    left: { x: w * 0.25, y: h * 0.235 },
    right: { x: w * 0.75, y: h * 0.235 },
  };
  const panelW = Math.min(w * 0.72, 290);
  const panelH = Math.max(46, Math.min(58, (h - floorY) * 0.32));
  const panelX = (w - panelW) * 0.5;
  const panelY = Math.min(h - panelH - 42, floorY + (h - floorY) * 0.11);
  const gap = Math.max(8, panelW * 0.045);
  const btnW = (panelW - gap * 4) / 3;
  const btnH = panelH - 12;
  const buttons: FactoryButtonRect[] = FACTORY_COLORS.map((color, i) => {
    const x = panelX + gap + i * (btnW + gap);
    const y = panelY + 6;
    return { color, x, y, w: btnW, h: btnH, cx: x + btnW * 0.5, cy: y + btnH * 0.5 };
  });
  return {
    beltY,
    beltH,
    anvilX,
    anvilY,
    anvilW,
    pressIdleY,
    pressCrushY,
    crushZone,
    launchers,
    buttonPanel: { x: panelX, y: panelY, w: panelW, h: panelH },
    buttons,
  };
}

export function hitTestFactoryButton(world: World, px: number, py: number): FactoryColor | null {
  const lay = factoryLayout(world);
  const pad = 8;
  for (const b of lay.buttons) {
    if (px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad) {
      return b.color;
    }
  }
  return null;
}

export function drainFactoryEvents(state: FactoryState): FactoryEvent[] {
  if (state.events.length === 0) return [];
  const out = state.events;
  state.events = [];
  return out;
}

function addSparks(state: FactoryState, x: number, y: number, count: number, color: string, speed = 260) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const sp = speed * (0.45 + Math.random() * 0.85);
    const maxLife = 0.28 + Math.random() * 0.34;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      life: maxLife,
      maxLife,
      size: 2.2 + Math.random() * 3.2,
      color,
    });
  }
  if (state.sparks.length > 90) state.sparks.splice(0, state.sparks.length - 90);
}

export function colorHex(color: FactoryColor): string {
  if (color === "red") return "#ef4444";
  if (color === "yellow") return "#facc15";
  return "#3b82f6";
}

function conveyorX(world: World, dir: -1 | 1, progress: number): number {
  const margin = world.ballR * 1.4;
  const start = dir > 0 ? -margin : world.w + margin;
  const end = dir > 0 ? world.w + margin : -margin;
  return start + (end - start) * progress;
}

export function spawnMechBall(
  state: FactoryState,
  world: World,
  rng = Math.random,
  forcedColor?: FactoryColor,
): MechBall | null {
  if (state.mech) return null;
  const lay = factoryLayout(world);
  const color = forcedColor ?? FACTORY_COLORS[Math.floor(rng() * FACTORY_COLORS.length)]!;
  const dir: -1 | 1 = state.nextId % 2 === 1 ? 1 : -1;
  const r = world.ballR * 1.08;
  const mech: MechBall = {
    id: state.nextId++,
    color,
    phase: "conveyor",
    dir,
    progress: 0.04,
    x: conveyorX(world, dir, 0.04),
    y: lay.beltY - r,
    vx: 0,
    vy: 0,
    r,
    spin: 0,
    omega: 0,
    timer: 0,
    maxTimer: 0,
    crushSource: "button",
    mineCd: 1.6,
    split: false,
    laserWarmup: 0.55,
    lobes: null,
    lobeAngle: 0,
    lobeSep: 0,
    squashY: 1,
    hitLock: 0,
  };
  state.mech = mech;
  return mech;
}

function triggerHydraulicCrush(state: FactoryState, world: World, mech: MechBall, source: "button" | "stun") {
  const lay = factoryLayout(world);
  mech.phase = "crushing";
  mech.crushSource = source;
  mech.x = lay.anvilX;
  mech.y = lay.anvilY - mech.r;
  mech.vx = 0;
  mech.vy = 0;
  mech.omega = 0;
  mech.split = false;
  mech.lobes = null;
  mech.timer = 0.42;
  mech.maxTimer = 0.42;
  mech.squashY = 1;
  state.pressState = "down";
  state.pressTimer = 0;
}

/**
 * Press one of the 3 colored factory buttons (via tap, key 1/2/3, or ball stomp).
 * Returns true if the button press was accepted (not on lock).
 */
export function pressFactoryButton(
  state: FactoryState,
  world: World,
  color: FactoryColor,
): boolean {
  if (state.buttonLock > 0) return false;
  state.buttonPress[color] = 1;
  const mech = state.mech;
  if (!mech || mech.phase !== "conveyor") {
    state.buttonLock = 0.14;
    state.events.push({ type: "button", color, ok: false });
    return true;
  }
  if (mech.color === color) {
    // Correct color: divert directly into central hydraulic press and crush!
    mech.phase = "diverting";
    mech.timer = 0.22;
    mech.maxTimer = 0.22;
    mech.crushSource = "button";
    state.buttonLock = 0.25;
    state.events.push({ type: "button", color, ok: true });
    return true;
  }
  // Wrong color: flash error and advance the conveyor faster!
  state.buttonWrong[color] = 0.45;
  state.buttonLock = 0.35;
  mech.progress = Math.min(0.88, mech.progress + 0.16);
  mech.x = conveyorX(world, mech.dir, mech.progress);
  state.events.push({ type: "button", color, ok: false });
  return true;
}

function launchMechBall(state: FactoryState, world: World, mech: MechBall, rng = Math.random) {
  const lay = factoryLayout(world);
  const side: -1 | 1 = mech.dir > 0 ? 1 : -1;
  const origin = side < 0 ? lay.launchers.left : lay.launchers.right;
  mech.phase = "active";
  mech.x = origin.x;
  mech.y = origin.y;
  mech.timer = 11.5;
  mech.maxTimer = 11.5;
  mech.hitLock = 0.25;
  if (mech.color === "yellow") {
    // Fast chaotic bouncer
    const speed = Math.max(380, world.w * 1.05);
    const angle = side < 0 ? 0.25 + rng() * 0.45 : Math.PI - (0.25 + rng() * 0.45);
    mech.vx = Math.cos(angle) * speed;
    mech.vy = Math.sin(angle) * speed * 0.85;
    mech.omega = (side < 0 ? 1 : -1) * 9;
  } else if (mech.color === "red") {
    // Sweeping mine-layer
    const speed = Math.max(195, world.w * 0.52);
    mech.vx = (side < 0 ? 1 : -1) * speed;
    mech.vy = 45 + (rng() - 0.5) * 60;
    mech.mineCd = 1.1;
    mech.omega = (side < 0 ? 1 : -1) * 4;
  } else {
    // Blue laser-splitter
    const speed = Math.max(150, world.w * 0.4);
    mech.vx = (side < 0 ? 1 : -1) * speed;
    mech.vy = 55;
    mech.split = false;
    mech.laserWarmup = 0.65;
    mech.lobeAngle = side < 0 ? 0.3 : Math.PI - 0.3;
    mech.lobeSep = 0;
    mech.lobes = null;
    mech.omega = 5;
  }
  if (side < 0) {
    state.launcherFlame.left = 1;
    state.launcherCharge.left = 0;
  } else {
    state.launcherFlame.right = 1;
    state.launcherCharge.right = 0;
  }
  addSparks(state, origin.x, origin.y, 18, "#fb923c", 340);
  state.events.push({ type: "launch", color: mech.color, side });
}

export function stepFactory(
  state: FactoryState,
  world: World,
  dt: number,
  active: boolean,
  canSpawn: boolean,
  rng = Math.random,
) {
  if (dt <= 0) return;
  const lay = factoryLayout(world);
  state.clock += dt;
  state.beatClock += dt;
  state.beatPulse = Math.max(0, state.beatPulse - dt * 3.4);
  state.buttonLock = Math.max(0, state.buttonLock - dt);
  state.pressImpact = Math.max(0, state.pressImpact - dt * 3.2);
  state.launcherFlame.left = Math.max(0, state.launcherFlame.left - dt * 2.1);
  state.launcherFlame.right = Math.max(0, state.launcherFlame.right - dt * 2.1);
  state.launcherCharge.left = Math.max(0, state.launcherCharge.left - dt * 2.0);
  state.launcherCharge.right = Math.max(0, state.launcherCharge.right - dt * 2.0);
  if (state.safeLeft > 0) state.safeLeft = Math.max(0, state.safeLeft - dt);
  if (state.vaporizeLeft > 0) state.vaporizeLeft = Math.max(0, state.vaporizeLeft - dt);
  for (const c of FACTORY_COLORS) {
    state.buttonPress[c] = Math.max(0, state.buttonPress[c] - dt * 4.5);
    state.buttonWrong[c] = Math.max(0, state.buttonWrong[c] - dt);
  }

  // Drum-beat conveyor stepping
  let beatTriggered = false;
  while (state.beatClock >= FACTORY_BEAT_SEC) {
    state.beatClock -= FACTORY_BEAT_SEC;
    state.beatCount++;
    state.beatPulse = 1;
    state.beltStepTarget += Math.max(24, world.w * 0.078);
    beatTriggered = true;
    if (active) state.events.push({ type: "beat" });
  }
  // Smooth snap toward stepped belt target (gives chunky mechanical ratchet feel)
  const beltDiff = state.beltStepTarget - state.beltOffset;
  state.beltOffset += beltDiff * Math.min(1, dt * 16);

  // Hydraulic press animation (heavy high-impact slam)
  if (state.pressState === "down") {
    state.pressDrop = Math.min(1, state.pressDrop + dt * 11.5);
    if (state.pressDrop >= 1) {
      state.pressState = "hold";
      state.pressTimer = 0.2;
      state.pressImpact = 1;
    }
  } else if (state.pressState === "hold") {
    state.pressTimer -= dt;
    if (state.pressTimer <= 0) state.pressState = "up";
  } else if (state.pressState === "up") {
    state.pressDrop = Math.max(0, state.pressDrop - dt * 3.4);
    if (state.pressDrop <= 0) state.pressState = "idle";
  }

  // Sparks
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const s = state.sparks[i]!;
    s.life -= dt;
    if (s.life <= 0) {
      state.sparks.splice(i, 1);
      continue;
    }
    s.vy += 680 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }

  if (!active) return;

  // Mines lifetime & bobbing
  for (let i = state.mines.length - 1; i >= 0; i--) {
    const m = state.mines[i]!;
    m.life -= dt;
    m.arm = Math.max(0, m.arm - dt);
    m.bobPhase += dt * 3.4;
    m.y = m.baseY + Math.sin(m.bobPhase) * 6;
    if (m.life <= 0) state.mines.splice(i, 1);
  }

  // Spawn next mechanical basketball if slot is empty (strictly max 1 at a time)
  if (!state.mech) {
    if (canSpawn) {
      state.spawnCd -= dt;
      if (state.spawnCd <= 0) {
        spawnMechBall(state, world, rng);
      }
    }
    return;
  }

  const mech = state.mech;
  if (mech.hitLock > 0) mech.hitLock = Math.max(0, mech.hitLock - dt);

  if (mech.phase === "conveyor") {
    // Advance in sync with the drum beat all the way offscreen!
    if (beatTriggered) {
      mech.progress += 0.12;
      mech.spin += mech.dir * 0.72;
    }
    const targetX = conveyorX(world, mech.dir, mech.progress);
    mech.x += (targetX - mech.x) * Math.min(1, dt * 15);
    mech.y = lay.beltY - mech.r;
    if (mech.progress >= 1.02) {
      // Exited screen via conveyor -> secretly fed into offscreen launcher breech!
      mech.phase = "loading";
      mech.timer = 0.65;
      mech.maxTimer = 0.65;
      const origin = mech.dir > 0 ? lay.launchers.right : lay.launchers.left;
      mech.x = origin.x;
      mech.y = origin.y;
    }
    return;
  }

  if (mech.phase === "diverting") {
    mech.timer -= dt;
    mech.x += (lay.anvilX - mech.x) * Math.min(1, dt * 16);
    mech.y = lay.anvilY - mech.r;
    mech.spin += mech.dir * dt * 8;
    if (mech.timer <= 0 || Math.abs(mech.x - lay.anvilX) < 3) {
      triggerHydraulicCrush(state, world, mech, "button");
    }
    return;
  }

  if (mech.phase === "crushing") {
    mech.timer -= dt;
    if (state.pressDrop > 0.55) {
      const prevSquash = mech.squashY;
      mech.squashY = Math.max(0.16, 1 - (state.pressDrop - 0.55) * 2.1);
      if (prevSquash > 0.35 && mech.squashY <= 0.35) {
        const pts = mech.crushSource === "stun" ? FACTORY_STUN_CRUSH_POINTS : FACTORY_BUTTON_CRUSH_POINTS;
        state.crushedCount++;
        addSparks(state, lay.anvilX, lay.anvilY - 6, 18, colorHex(mech.color), 310);
        addSparks(state, lay.anvilX, lay.anvilY - 6, 10, "#fde047", 240);
        state.events.push({
          type: "crush",
          color: mech.color,
          points: pts,
          source: mech.crushSource,
          x: lay.anvilX,
          y: lay.anvilY - mech.r * 1.4,
        });
      }
    }
    if (mech.timer <= 0) {
      state.mech = null;
      state.spawnCd = 1.9;
    }
    return;
  }

  if (mech.phase === "loading") {
    // Mech ball is hidden inside the cannon breech while the launcher charges to fire
    mech.timer -= dt;
    const progress = 1 - Math.max(0, mech.timer / Math.max(0.01, mech.maxTimer));
    if (mech.dir > 0) state.launcherCharge.right = progress;
    else state.launcherCharge.left = progress;
    if (mech.timer <= 0) {
      launchMechBall(state, world, mech, rng);
    }
    return;
  }

  if (mech.phase === "active") {
    mech.timer -= dt;
    mech.spin += mech.omega * dt;
    const minY = world.h * 0.14 + mech.r;
    const maxY = world.floorY - mech.r;
    const minX = mech.r;
    const maxX = world.w - mech.r;

    if (mech.color === "yellow") {
      // Relentless bouncing rammer
      mech.x += mech.vx * dt;
      mech.y += mech.vy * dt;
      if (mech.x < minX) {
        mech.x = minX;
        mech.vx = Math.abs(mech.vx) * 1.02;
        mech.omega = -mech.omega;
        addSparks(state, mech.x - mech.r, mech.y, 5, "#facc15", 160);
      } else if (mech.x > maxX) {
        mech.x = maxX;
        mech.vx = -Math.abs(mech.vx) * 1.02;
        mech.omega = -mech.omega;
        addSparks(state, mech.x + mech.r, mech.y, 5, "#facc15", 160);
      }
      if (mech.y < minY) {
        mech.y = minY;
        mech.vy = Math.abs(mech.vy) * 1.02;
        addSparks(state, mech.x, mech.y - mech.r, 5, "#facc15", 160);
      } else if (mech.y > maxY) {
        mech.y = maxY;
        mech.vy = -Math.abs(mech.vy) * 1.02;
        addSparks(state, mech.x, mech.y + mech.r, 5, "#facc15", 160);
      }
      // Keep yellow ball energetic within speed bounds
      const sp = Math.hypot(mech.vx, mech.vy);
      const maxSp = Math.max(540, world.w * 1.45);
      const minSp = Math.max(360, world.w * 0.95);
      if (sp > maxSp) {
        mech.vx = (mech.vx / sp) * maxSp;
        mech.vy = (mech.vy / sp) * maxSp;
      } else if (sp < minSp && sp > 1) {
        mech.vx = (mech.vx / sp) * minSp;
        mech.vy = (mech.vy / sp) * minSp;
      }
    } else if (mech.color === "red") {
      // Cruises smoothly through mid-court and deploys floating mines
      const cruiseMinY = world.h * 0.24;
      const cruiseMaxY = world.floorY - mech.r * 3.2;
      mech.x += mech.vx * dt;
      mech.y += mech.vy * dt + Math.sin(state.clock * 2.8) * 38 * dt;
      if (mech.x < minX + 10) {
        mech.x = minX + 10;
        mech.vx = Math.abs(mech.vx);
      } else if (mech.x > maxX - 10) {
        mech.x = maxX - 10;
        mech.vx = -Math.abs(mech.vx);
      }
      if (mech.y < cruiseMinY) {
        mech.y = cruiseMinY;
        mech.vy = Math.abs(mech.vy);
      } else if (mech.y > cruiseMaxY) {
        mech.y = cruiseMaxY;
        mech.vy = -Math.abs(mech.vy);
      }
      mech.mineCd -= dt;
      if (mech.mineCd <= 0 && state.mines.length < 3) {
        mech.mineCd = 2.3;
        state.mines.push({
          id: state.nextId++,
          x: mech.x,
          y: mech.y,
          baseY: mech.y,
          r: Math.max(11, world.ballR * 0.62),
          life: 9.5,
          maxLife: 9.5,
          arm: 0.45,
          bobPhase: rng() * Math.PI * 2,
        });
      }
    } else {
      // Blue ball: drifts in, splits into 2 lobes connected by a red vaporizing laser
      const centerMinY = world.h * 0.26;
      const centerMaxY = world.floorY - mech.r * 3.4;
      mech.x += mech.vx * dt;
      mech.y += mech.vy * dt;
      if (mech.x < world.w * 0.24) {
        mech.x = world.w * 0.24;
        mech.vx = Math.abs(mech.vx);
      } else if (mech.x > world.w * 0.76) {
        mech.x = world.w * 0.76;
        mech.vx = -Math.abs(mech.vx);
      }
      if (mech.y < centerMinY) {
        mech.y = centerMinY;
        mech.vy = Math.abs(mech.vy);
      } else if (mech.y > centerMaxY) {
        mech.y = centerMaxY;
        mech.vy = -Math.abs(mech.vy);
      }
      if (!mech.split && mech.maxTimer - mech.timer > 0.35) {
        mech.split = true;
      }
      if (mech.split) {
        const targetSep = Math.max(world.ballR * 3.4, world.w * 0.19);
        mech.lobeSep += (targetSep - mech.lobeSep) * Math.min(1, dt * 4.5);
        mech.lobeAngle += dt * 1.15;
        if (mech.laserWarmup > 0) mech.laserWarmup = Math.max(0, mech.laserWarmup - dt);
        const dx = Math.cos(mech.lobeAngle) * mech.lobeSep;
        const dy = Math.sin(mech.lobeAngle) * mech.lobeSep * 0.78;
        const lobeR = mech.r * 0.78;
        mech.lobes = [
          { x: mech.x - dx, y: mech.y - dy, vx: mech.vx, vy: mech.vy, r: lobeR },
          { x: mech.x + dx, y: mech.y + dy, vx: mech.vx, vy: mech.vy, r: lobeR },
        ];
      }
    }

    if (mech.timer <= 0) {
      state.mech = null;
      state.spawnCd = 2.0;
    }
    return;
  }

  if (mech.phase === "stunned") {
    mech.timer -= dt;
    // Stunned mech ball obeys gravity & bounces so the player can knock it into the hydraulic press!
    mech.vy += 880 * dt;
    mech.vx *= 1 - Math.min(0.5, 0.55 * dt);
    mech.x += mech.vx * dt;
    mech.y += mech.vy * dt;
    mech.spin += mech.omega * dt;
    mech.omega *= 1 - Math.min(0.5, 0.9 * dt);
    if (mech.x < mech.r) {
      mech.x = mech.r;
      mech.vx = Math.abs(mech.vx) * 0.78;
    } else if (mech.x > world.w - mech.r) {
      mech.x = world.w - mech.r;
      mech.vx = -Math.abs(mech.vx) * 0.78;
    }
    if (mech.y < world.h * 0.12 + mech.r) {
      mech.y = world.h * 0.12 + mech.r;
      mech.vy = Math.abs(mech.vy) * 0.7;
    } else if (mech.y > world.floorY - mech.r) {
      mech.y = world.floorY - mech.r;
      if (Math.abs(mech.vy) > 90) mech.vy = -Math.abs(mech.vy) * 0.62;
      else mech.vy = 0;
    }

    // Check if knocked into the central hydraulic press crush zone!
    const cz = lay.crushZone;
    if (
      mech.x >= cz.x &&
      mech.x <= cz.x + cz.w &&
      mech.y >= cz.y &&
      mech.y <= cz.y + cz.h
    ) {
      triggerHydraulicCrush(state, world, mech, "stun");
      return;
    }

    if (mech.timer <= 0) {
      // Recovers if not crushed in time
      mech.phase = "active";
      mech.timer = Math.max(4.5, mech.timer + 5.5);
      mech.hitLock = 0.25;
      if (mech.color === "yellow") {
        mech.vx = (mech.vx >= 0 ? 1 : -1) * Math.max(380, world.w * 1.0);
        mech.vy = -260;
      } else if (mech.color === "blue") {
        mech.split = true;
        mech.laserWarmup = 0.55;
      }
    }
  }
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export type FactoryCollisionResult = {
  hitMech: boolean;
  blasted: boolean;
  vaporized: boolean;
  stompedColor: FactoryColor | null;
};

/**
 * Resolve player basketball interactions with:
 * 1) Floor buttons (stomp when landing on floor above a button)
 * 2) Active / stunned mechanical basketball (collide -> stun or push into press)
 * 3) Red floating mines (explode & blast player ball away)
 * 4) Blue split laser beam (vaporize player ball)
 */
export function collideFactory(
  state: FactoryState,
  world: World,
  ball: Ball,
  prevX: number,
  prevY: number,
  opts?: { immune?: boolean },
): FactoryCollisionResult {
  const result: FactoryCollisionResult = {
    hitMech: false,
    blasted: false,
    vaporized: false,
    stompedColor: null,
  };
  if (state.vaporizeLeft > 0) return result;
  const immune = Boolean(opts?.immune) || state.safeLeft > 0;
  const lay = factoryLayout(world);

  // 1) Floor stomp on buttons: when player ball lands on the floor inside a button's X band
  if (
    ball.y + ball.r >= world.floorY - 3 &&
    prevY + ball.r < world.floorY - 1.5 &&
    ball.vy >= 0 &&
    state.mech?.phase === "conveyor"
  ) {
    for (const b of lay.buttons) {
      if (ball.x >= b.x - 4 && ball.x <= b.x + b.w + 4) {
        if (pressFactoryButton(state, world, b.color)) {
          result.stompedColor = b.color;
        }
        break;
      }
    }
  }

  // 2) Red floating mines
  for (let i = state.mines.length - 1; i >= 0; i--) {
    const m = state.mines[i]!;
    if (m.arm > 0) continue;
    const dx = ball.x - m.x;
    const dy = ball.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (dist < ball.r + m.r) {
      state.mines.splice(i, 1);
      addSparks(state, m.x, m.y, 20, "#ef4444", 360);
      addSparks(state, m.x, m.y, 12, "#fb923c", 280);
      state.events.push({ type: "mineBlast", x: m.x, y: m.y });
      if (!immune) {
        const nx = dist > 1 ? dx / dist : (ball.x < world.w * 0.5 ? 1 : -1);
        const ny = dist > 1 ? dy / dist : -0.8;
        const blastSpeed = Math.max(760, world.h * 1.05);
        ball.vx = nx * blastSpeed;
        ball.vy = Math.min(-340, ny * blastSpeed - 220);
        ball.omega = (nx >= 0 ? 1 : -1) * 18;
        ball.squash = 0.76;
        state.safeLeft = 0.75;
        result.blasted = true;
      }
      break;
    }
  }

  const mech = state.mech;
  if (!mech || (mech.phase !== "active" && mech.phase !== "stunned")) return result;

  // 3) Blue split lobes & red laser beam
  if (mech.phase === "active" && mech.color === "blue" && mech.split && mech.lobes) {
    const [a, b] = mech.lobes;
    // Check direct collision with either lobe first (hitting a lobe stuns & reunites it!)
    for (const lobe of [a, b]) {
      const dx = ball.x - lobe.x;
      const dy = ball.y - lobe.y;
      const dist = Math.hypot(dx, dy);
      const minD = ball.r + lobe.r;
      if (dist < minD) {
        const nx = dist > 1e-4 ? dx / dist : 0;
        const ny = dist > 1e-4 ? dy / dist : -1;
        ball.x = lobe.x + nx * minD;
        ball.y = lobe.y + ny * minD;
        ball.vx = nx * Math.max(260, Math.hypot(ball.vx, ball.vy) * 0.75);
        ball.vy = Math.min(-180, ny * 260);
        stunMechBall(state, world, mech, -nx * 280, -ny * 220 - 120);
        result.hitMech = true;
        return result;
      }
    }
    // Check red laser beam between the two lobes (only when warmed up!)
    if (mech.laserWarmup <= 0 && !immune) {
      const dSq = pointToSegmentDistSq(ball.x, ball.y, a.x, a.y, b.x, b.y);
      const laserHalfW = Math.max(5, ball.r * 0.25);
      if (dSq <= (ball.r + laserHalfW) * (ball.r + laserHalfW)) {
        state.vaporizeLeft = 0.58;
        state.safeLeft = 2.0;
        addSparks(state, ball.x, ball.y, 24, "#ef4444", 340);
        addSparks(state, ball.x, ball.y, 12, "#ffffff", 260);
        state.events.push({ type: "vaporize", x: ball.x, y: ball.y });
        result.vaporized = true;
        return result;
      }
    }
    return result;
  }

  // 4) Direct collision with mechanical basketball body (active or stunned)
  const dx = ball.x - mech.x;
  const dy = ball.y - mech.y;
  const dist = Math.hypot(dx, dy);
  const minD = ball.r + mech.r;
  if (dist < minD) {
    const nx = dist > 1e-4 ? dx / dist : (prevX >= mech.x ? 1 : -1);
    const ny = dist > 1e-4 ? dy / dist : -1;
    // Separate player ball & mech ball
    const overlap = minD - dist;
    ball.x += nx * overlap * 0.65;
    ball.y += ny * overlap * 0.65;
    mech.x -= nx * overlap * 0.35;
    mech.y -= ny * overlap * 0.35;

    const pSpeed = Math.hypot(ball.vx, ball.vy);
    const pushSpeed = Math.max(320, pSpeed * 0.95);
    // Aim a gentle assist toward the central press when knocking a stunned mech ball!
    const toAnvilX = lay.anvilX - mech.x;
    const assistX = mech.phase === "stunned" ? Math.sign(toAnvilX) * 90 : 0;

    if (mech.phase === "active" && mech.hitLock <= 0) {
      stunMechBall(state, world, mech, -nx * pushSpeed + assistX, -ny * pushSpeed - 140);
      ball.vx = nx * Math.max(240, pSpeed * 0.7);
      ball.vy = Math.min(-180, ny * Math.max(240, pSpeed * 0.7));
      ball.squash = 0.84;
      result.hitMech = true;
    } else if (mech.phase === "stunned" && mech.hitLock <= 0) {
      mech.vx = -nx * pushSpeed * 1.15 + assistX;
      mech.vy = Math.min(-120, -ny * pushSpeed * 0.9 - 100);
      mech.omega = -nx * 10;
      mech.hitLock = 0.14;
      ball.vx = nx * Math.max(200, pSpeed * 0.65);
      ball.vy = Math.min(-160, ny * Math.max(200, pSpeed * 0.65));
      addSparks(state, (ball.x + mech.x) * 0.5, (ball.y + mech.y) * 0.5, 8, "#fde047", 200);
      result.hitMech = true;
    }
  }

  return result;
}

function stunMechBall(state: FactoryState, _world: World, mech: MechBall, vx: number, vy: number) {
  mech.phase = "stunned";
  mech.timer = 4.6;
  mech.maxTimer = 4.6;
  mech.vx = vx;
  mech.vy = vy;
  mech.omega = (vx >= 0 ? 1 : -1) * 8;
  mech.split = false;
  mech.lobes = null;
  mech.hitLock = 0.22;
  addSparks(state, mech.x, mech.y, 12, "#fde047", 240);
  state.events.push({ type: "stun", color: mech.color, x: mech.x, y: mech.y });
}
