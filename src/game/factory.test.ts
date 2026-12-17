import assert from "node:assert/strict";
import test from "node:test";
import {
  FACTORY_BEAT_SEC,
  FACTORY_BUTTON_CRUSH_POINTS,
  FACTORY_STUN_CRUSH_POINTS,
  collideFactory,
  createFactory,
  drainFactoryEvents,
  factoryLayout,
  hitTestFactoryButton,
  pressFactoryButton,
  spawnMechBall,
  stepFactory,
} from "./factory.ts";
import { SCENE_LABELS } from "./scenes.ts";
import type { Ball, World } from "./types.ts";

function makeWorld(): World {
  return {
    w: 390,
    h: 844,
    ox: 0,
    oy: 0,
    cssW: 390,
    cssH: 844,
    floorY: 844 * 0.765,
    ballR: 19.5,
    hoopInner: 27.69,
    tube: 4.29,
  };
}

function makePlayerBall(world: World, x = world.w * 0.3, y = world.floorY - world.ballR): Ball {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    r: world.ballR,
    spin: 0,
    omega: 0,
    squash: 1,
    scored: false,
    hitRim: false,
    hitBoard: false,
  };
}

test("factory scene is registered in SCENE_LABELS", () => {
  assert.ok(SCENE_LABELS.some((s) => s.id === "factory" && s.name === "工厂"));
});

test("conveyor advances on drum beats and enforces max one mechanical basketball", () => {
  const world = makeWorld();
  const state = createFactory();
  const first = spawnMechBall(state, world, () => 0, "red");
  assert.ok(first);
  assert.equal(spawnMechBall(state, world, () => 0, "blue"), null);

  const p0 = first.progress;
  stepFactory(state, world, FACTORY_BEAT_SEC + 0.01, true, true);
  assert.ok(state.beatCount >= 1);
  assert.ok(first.progress > p0);
  const events = drainFactoryEvents(state);
  assert.ok(events.some((e) => e.type === "beat"));
});

test("pressing the matching color button diverts and crushes mech ball for bonus points", () => {
  const world = makeWorld();
  const state = createFactory();
  const mech = spawnMechBall(state, world, () => 0, "yellow")!;
  const lay = factoryLayout(world);
  const yellowBtn = lay.buttons.find((b) => b.color === "yellow")!;
  assert.equal(hitTestFactoryButton(world, yellowBtn.cx, yellowBtn.cy), "yellow");

  assert.equal(pressFactoryButton(state, world, "yellow"), true);
  assert.equal(mech.phase, "diverting");

  for (let i = 0; i < 60; i++) {
    stepFactory(state, world, 1 / 60, true, false);
  }
  const events = drainFactoryEvents(state);
  const crush = events.find((e) => e.type === "crush");
  assert.ok(crush && crush.type === "crush");
  assert.equal(crush.points, FACTORY_BUTTON_CRUSH_POINTS);
  assert.equal(crush.source, "button");
  assert.equal(state.mech, null);
  assert.equal(state.crushedCount, 1);
});

test("pressing wrong color button accelerates conveyor and emits wrong button event", () => {
  const world = makeWorld();
  const state = createFactory();
  const mech = spawnMechBall(state, world, () => 0, "blue")!;
  const before = mech.progress;
  pressFactoryButton(state, world, "red");
  assert.ok(mech.progress > before);
  const events = drainFactoryEvents(state);
  assert.ok(events.some((e) => e.type === "button" && !e.ok));
});

test("missing the button window loads and launches mech ball into active play", () => {
  const world = makeWorld();
  const state = createFactory();
  spawnMechBall(state, world, () => 0.1, "yellow");

  let launched = false;
  for (let i = 0; i < 600; i++) {
    stepFactory(state, world, 1 / 60, true, false, () => 0.25);
    const evs = drainFactoryEvents(state);
    if (evs.some((e) => e.type === "launch")) {
      launched = true;
      break;
    }
  }
  assert.equal(launched, true);
  assert.equal(state.mech?.phase, "active");
});

test("yellow mech ball bounces relentlessly inside arena bounds", () => {
  const world = makeWorld();
  const state = createFactory();
  const mech = spawnMechBall(state, world, () => 0.2, "yellow")!;
  mech.phase = "active";
  mech.timer = 10;
  mech.x = world.w - mech.r - 2;
  mech.y = world.h * 0.4;
  mech.vx = 480;
  mech.vy = 200;

  stepFactory(state, world, 0.05, true, false);
  assert.ok(mech.vx < 0, "yellow mech ball should bounce off right wall");
  assert.ok(Math.hypot(mech.vx, mech.vy) >= 350);
});

test("red mech ball deploys floating mines that blast the player ball away", () => {
  const world = makeWorld();
  const state = createFactory();
  const mech = spawnMechBall(state, world, () => 0.2, "red")!;
  mech.phase = "active";
  mech.timer = 10;
  mech.x = world.w * 0.5;
  mech.y = world.h * 0.4;
  mech.vx = 180;
  mech.vy = 0;
  mech.mineCd = 0.01;

  stepFactory(state, world, 0.05, true, false);
  assert.equal(state.mines.length, 1);
  const mine = state.mines[0]!;
  mine.arm = 0;

  const ball = makePlayerBall(world, mine.x + 2, mine.y);
  const res = collideFactory(state, world, ball, mine.x + 20, mine.y);
  assert.equal(res.blasted, true);
  assert.equal(state.mines.length, 0);
  assert.ok(Math.hypot(ball.vx, ball.vy) > 600);
});

test("blue mech ball splits with red laser that vaporizes player ball", () => {
  const world = makeWorld();
  const state = createFactory();
  const mech = spawnMechBall(state, world, () => 0.2, "blue")!;
  mech.phase = "active";
  mech.maxTimer = 11.5;
  mech.timer = 10.5;
  mech.x = world.w * 0.5;
  mech.y = world.h * 0.42;
  mech.vx = 0;
  mech.vy = 0;

  for (let i = 0; i < 60; i++) {
    stepFactory(state, world, 1 / 60, true, false);
  }
  assert.equal(mech.split, true);
  assert.ok(mech.lobes);
  assert.equal(mech.laserWarmup, 0);

  // Place player ball right across the laser midpoint between the two lobes
  const midX = (mech.lobes[0].x + mech.lobes[1].x) * 0.5;
  const midY = (mech.lobes[0].y + mech.lobes[1].y) * 0.5;
  const ball = makePlayerBall(world, midX, midY);
  const res = collideFactory(state, world, ball, midX, midY - 30);
  assert.equal(res.vaporized, true);
  assert.ok(state.vaporizeLeft > 0);
});

test("hitting an active mech ball stuns it and pushing it into the hydraulic press awards +8", () => {
  const world = makeWorld();
  const state = createFactory();
  const mech = spawnMechBall(state, world, () => 0.2, "yellow")!;
  mech.phase = "active";
  mech.timer = 10;
  mech.hitLock = 0;
  mech.x = world.w * 0.35;
  mech.y = world.h * 0.45;

  const ball = makePlayerBall(world, mech.x - mech.r, mech.y);
  ball.vx = 380;
  ball.vy = -120;
  const res = collideFactory(state, world, ball, ball.x - 10, ball.y);
  assert.equal(res.hitMech, true);
  assert.equal(mech.phase, "stunned");

  // Knock stunned mech ball into central crush zone
  const lay = factoryLayout(world);
  mech.x = lay.anvilX;
  mech.y = lay.crushZone.y + lay.crushZone.h * 0.5;
  mech.vx = 0;
  mech.vy = 0;

  for (let i = 0; i < 60; i++) {
    stepFactory(state, world, 1 / 60, true, false);
  }
  const events = drainFactoryEvents(state);
  const crush = events.find((e) => e.type === "crush");
  assert.ok(crush && crush.type === "crush");
  assert.equal(crush.points, FACTORY_STUN_CRUSH_POINTS);
  assert.equal(crush.source, "stun");
  assert.equal(state.mech, null);
});
