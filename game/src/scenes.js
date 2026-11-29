// TUMBLEYARD — scenes.js
// Deterministic scenes: the live demo, the three challenges and the four
// screenshot shots. Every scene is built from fixed coordinates so a shot
// run twice renders the same frame.
'use strict';

function createChallengeState() {
  return {
    tower: { done: false, stars: 0, doneStep: 0 },
    bridge: { done: false, stars: 0, doneStep: 0 },
    launch: { done: false, stars: 0, doneStep: 0 },
  };
}

function addGround(world, gap) {
  if (!gap) {
    addSegment(world, 0, TY_GROUND_Y, TY_WIDTH, TY_GROUND_Y, 0.5);
  } else {
    addSegment(world, 0, TY_GROUND_Y, gap.x1, TY_GROUND_Y, 0.5);
    addSegment(world, gap.x2, TY_GROUND_Y, TY_WIDTH, TY_GROUND_Y, 0.5);
  }
}

function buildTowerStack(world, cx) {
  const baseY = TY_GROUND_Y - 27;
  let topId = -1;
  // Two-wide stack at a 70 px pitch: boxes are drawn 70 px wide, so the
  // crates sit flush while their corner particles stay 3 px apart.
  for (let row = 0; row < 5; row++) {
    const y = baseY - row * 70;
    makeBox(world, cx - 35, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
    topId = makeBox(world, cx + 35, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  }
  topId = makeBox(world, cx, baseY - 5 * 70, 54, { color: TY_COLORS.ball, dark: '#a83a1c' });
  return topId;
}

function buildWreckingBall(world, anchorX, anchorY, ballX, ballY) {
  const ropeId = makeRope(world, anchorX, anchorY, ballX, ballY, 10, { color: TY_COLORS.rope });
  const rope = world.bodies[ropeId];
  pinParticle(world, rope.pts[0]);
  const ballId = makeBall(world, ballX, ballY, 34, { color: TY_COLORS.metal, dark: TY_COLORS.metalDark });
  const ball = world.bodies[ballId];
  const ropeEnd = rope.pts[rope.pts.length - 1];
  addConstraint(world, ropeEnd, ball.pts[0], 1);
  return { ropeId, ballId };
}

function buildTowerScene(world, rng) {
  addGround(world, null);
  const topId = buildTowerStack(world, 600);
  // Wrecking ball hung from a crane arm, already swinging toward the
  // tower. The rope is long enough that the ball's arc sweeps through
  // the tower's upper half (anchor 760,62; ball starts 448 away).
  addSegment(world, 700, 60, 1100, 60, 0.2);
  const wb = buildWreckingBall(world, 760, 62, 1078, 378);
  const ball = world.bodies[wb.ballId];
  const bp = world.particles[ball.pts[0]];
  bp.ox = bp.x - 10; // strong initial swing toward the tower
  bp.oy = bp.y - 4;
  // A few loose crates and a plank ramp for depth.
  makeBox(world, 420, TY_GROUND_Y - 27, 54, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark });
  makePlank(world, 150, TY_GROUND_Y, 300, TY_GROUND_Y - 90, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark, thickness: 12 });
  makeBall(world, 210, TY_GROUND_Y - 120, 22, { color: TY_COLORS.ball, dark: '#a83a1c' });
  world.meta = { towerTop: topId, towerX: 600, mode: 'tower' };
  return world.meta;
}

function buildBridgeScene(world, rng) {
  const gap = { x1: 520, x2: 780 };
  addGround(world, gap);
  // A stiff wooden deck across the gap (a static segment, so the cart
  // always has a road), with a snapped plank hanging loose in the pit.
  const y = TY_GROUND_Y - 24;
  addSegment(world, gap.x1 - 20, y, gap.x2 + 20, y, 0.5, { deck: true });
  // A snapped plank dangling in the pit below the deck, clear of the wheels.
  const brokenId = makePlank(world, 700, 732, 736, 792, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark, thickness: 12 });
  pinParticle(world, world.bodies[brokenId].pts[0]);
  // The cart, rolling in from the left bank, wheels spinning right.
  const veh = makeVehicle(world, 560, TY_GROUND_Y - 46);
  const wheels = veh.wheels.map((id) => world.bodies[id]);
  for (const w of wheels) {
    const p = world.particles[w.pts[0]];
    p.ox = p.x - 6; // rolling right
  }
  // Spare crates on both banks.
  makeBox(world, 420, TY_GROUND_Y - 27, 50, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  makePlank(world, 900, TY_GROUND_Y, 1010, TY_GROUND_Y - 70, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark, thickness: 12 });
  makeBox(world, 1060, TY_GROUND_Y - 27, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  world.meta = { vehicle: veh, gapEnd: gap.x2, mode: 'bridge' };
  return world.meta;
}

function buildLaunchScene(world, rng) {
  addGround(world, null);
  const zone = { x: 1040, y: TY_GROUND_Y - 108, w: 180, h: 108 };
  world.meta = { targetZone: zone, mode: 'launch' };
  // Catapult on the left, arm already released and flying up.
  const armId = quickBuildCatapult(world, 300);
  const arm = world.bodies[armId];
  const tip = world.particles[arm.pts[arm.pts.length - 1]];
  tip.x += 24;
  tip.y -= 30;
  // The crate, mid-flight toward the target, with a motion trail baked in.
  // vx ~4 px/substep, vy ~-5: it lands near x 1120, inside the zone.
  const crateId = makeBox(world, 640, 380, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  const crate = world.bodies[crateId];
  for (const p of crate.pts) {
    const pt = world.particles[p];
    pt.ox = pt.x - 4;
    pt.oy = pt.y + 5;
  }
  crate.trail = [
    { x: 450, y: 540 }, { x: 490, y: 505 }, { x: 530, y: 472 },
    { x: 570, y: 442 }, { x: 605, y: 412 }, { x: 630, y: 395 },
  ];
  // Keep the baked trail for the frozen shot frame (the sim clears it on landing).
  world.meta.launchTrail = crate.trail.slice();
  world.meta.crate = crateId;
  // A wheel rolling in below and a spare crate on the far left for depth.
  makeWheel(world, 520, TY_GROUND_Y - 26, 24, { color: TY_COLORS.wheel, dark: '#22252c' });
  makeBox(world, 150, TY_GROUND_Y - 27, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  return world.meta;
}

function buildBuildScene(world, rng) {
  addGround(world, null);
  // A half-finished structure: two stable 2x2 crate walls, a roof plank
  // resting across them, a ball rolling in and a plank dropping into place.
  // Boxes are 70px apart centre-to-centre: their corner particles (r ~6.5)
  // would overlap and repel if stacked at the visual 56px pitch.
  const wallRows = [TY_GROUND_Y - 27, TY_GROUND_Y - 97];
  for (const y of wallRows) {
    makeBox(world, 452, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
    makeBox(world, 522, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
    makeBox(world, 732, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
    makeBox(world, 802, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  }
  makePlank(world, 480, TY_GROUND_Y - 137, 780, TY_GROUND_Y - 137, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark, thickness: 12 });
  const dropId = makePlank(world, 700, 520, 830, 480, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark, thickness: 12 });
  const drop = world.bodies[dropId];
  for (const p of drop.pts) {
    const pt = world.particles[p];
    pt.oy = pt.y - 6;
  }
  const ballId = makeBall(world, 240, TY_GROUND_Y - 24, 24, { color: TY_COLORS.ball, dark: '#a83a1c' });
  const ball = world.bodies[ballId];
  const bp = world.particles[ball.pts[0]];
  bp.ox = bp.x - 9;
  ball.trail = [
    { x: 120, y: TY_GROUND_Y - 24 }, { x: 150, y: TY_GROUND_Y - 24 },
    { x: 180, y: TY_GROUND_Y - 24 }, { x: 210, y: TY_GROUND_Y - 24 },
  ];
  makeWheel(world, 980, TY_GROUND_Y - 26, 26, { color: TY_COLORS.wheel, dark: '#22252c' });
  quickBuildTower(world, 1120);
  world.meta = { mode: 'build' };
  return world.meta;
}

function buildShotScene(shot, seed) {
  const world = createWorld();
  const rng = mulberry32(seed || 1);
  let steps = 0;
  if (shot === 'tower') {
    buildTowerScene(world, rng);
    steps = 60;
  } else if (shot === 'bridge') {
    buildBridgeScene(world, rng);
    steps = 25;
  } else if (shot === 'launch') {
    buildLaunchScene(world, rng);
    steps = 150;
  } else {
    buildBuildScene(world, rng);
    steps = 45;
  }
  return { world, steps, rng };
}

function applyVehicleMotor(world) {
  // The cart is motorized: its wheels and crate get a gentle push so it
  // can roll across a bridge. The push goes to the whole cart, not just
  // the wheels, or the wheels would outrun the crate and stretch it apart.
  const meta = world.meta || {};
  if (!meta.vehicle) return;
  const push = function (p) {
    if (!p) return;
    const vx = p.x - p.ox;
    if (vx < 8) p.x += 0.7;
  };
  for (const wid of meta.vehicle.wheels) {
    const w = world.bodies[wid];
    if (w) push(world.particles[w.pts[0]]);
  }
  const crate = world.bodies[meta.vehicle.crate];
  if (crate) {
    for (const pi of crate.pts) push(world.particles[pi]);
  }
}

function updateTrailsAndWheels(world) {
  for (const body of world.bodies) {
    const c = bodyCentroid(world, body);
    const p0 = world.particles[body.pts[0]];
    if (!p0) continue;
    const vx = p0.x - p0.ox;
    const speed = Math.abs(vx) + Math.abs(p0.y - p0.oy);
    if (body.kind === 'wheel') {
      body.angle += vx / Math.max(10, body.radius || 24);
    }
    if (speed > 4 && (body.kind === 'ball' || body.kind === 'wheel' || body.kind === 'box')) {
      body.trail.push({ x: c.x, y: c.y });
      if (body.trail.length > 14) body.trail.shift();
    } else if (body.trail.length > 0 && speed < 1) {
      body.trail.shift();
    }
  }
}

function updateFxFromImpacts(world, fx) {
  for (const imp of world.impacts) {
    if (imp.strength > 0.45) {
      fx.flashes.push({ x: imp.x, y: imp.y, life: 10, maxLife: 10 });
      fx.dust.push({ x: imp.x, y: imp.y - 4, life: 24, maxLife: 24, size: 4 + imp.strength * 7 });
      if (fx.dust.length > 60) fx.dust.shift();
      playThud(imp.strength);
    }
  }
}

function stepFx(fx) {
  for (const d of fx.dust) {
    d.life--;
    d.y -= 0.4;
    d.x += 0.3;
  }
  fx.dust = fx.dust.filter((d) => d.life > 0);
  for (const f of fx.flashes) f.life--;
  fx.flashes = fx.flashes.filter((f) => f.life > 0);
  if (fx.ring) {
    fx.ring.life--;
    if (fx.ring.life <= 0) fx.ring = null;
  }
}

function starCountFor(stepDone) {
  if (stepDone <= 0) return 0;
  if (stepDone < 600) return 3;
  if (stepDone < 1500) return 2;
  return 1;
}

function updateChallenges(world, challenges, fx) {
  const meta = world.meta || {};
  if (!challenges.tower.done && meta.towerTop !== undefined) {
    const top = world.bodies[meta.towerTop];
    if (top) {
      const c = bodyCentroid(world, top);
      if (c.y > TY_GROUND_Y - 90 || Math.abs(c.x - meta.towerX) > 90) {
        challenges.tower.done = true;
        challenges.tower.doneStep = world.stepCount;
        challenges.tower.stars = starCountFor(world.stepCount);
        playChime();
      }
    }
  }
  if (!challenges.bridge.done && meta.vehicle) {
    const crateBody = world.bodies[meta.vehicle.crate];
    if (crateBody) {
      const c = bodyCentroid(world, crateBody);
      if (c.x > meta.gapEnd + 30 && c.y < TY_GROUND_Y - 10) {
        challenges.bridge.done = true;
        challenges.bridge.doneStep = world.stepCount;
        challenges.bridge.stars = starCountFor(world.stepCount);
        playChime();
      }
    }
  }
  if (!challenges.launch.done && meta.crate !== undefined && meta.targetZone) {
    const crate = world.bodies[meta.crate];
    if (crate) {
      const c = bodyCentroid(world, crate);
      const z = meta.targetZone;
      if (c.x > z.x && c.x < z.x + z.w && c.y > z.y && c.y < z.y + z.h) {
        challenges.launch.done = true;
        challenges.launch.doneStep = world.stepCount;
        challenges.launch.stars = starCountFor(world.stepCount);
        playChime();
      }
    }
  }
}
