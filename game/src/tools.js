// TUMBLEYARD — tools.js
// Toolbar tools: spawning parts, dragging, pinning, roping, bombing,
// erasing and the quick-build buttons. Mouse input lives here.
'use strict';

function createToolState() {
  return {
    current: 'hand',
    dragStart: null,
    dragParticle: -1,
    ropeFirst: null,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    plankPreview: null,
  };
}

function toolLabel(id) {
  const t = TY_TOOLS.find((x) => x.id === id);
  return t ? t.label : id;
}

function spawnForTool(world, toolId, x, y, fx, rng) {
  if (world.particles.length > TY_MAX_PARTICLES) return null;
  if (toolId === 'box') {
    return makeBox(world, x, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  }
  if (toolId === 'ball') {
    return makeBall(world, x, y, 24, { color: TY_COLORS.ball, dark: '#a83a1c' });
  }
  if (toolId === 'wheel') {
    return makeWheel(world, x, y, 26, { color: TY_COLORS.wheel, dark: '#22252c' });
  }
  return null;
}

function makeVehicle(world, x, y) {
  // A little cart: two wheels joined by a plank chassis and a crate on top.
  const w1 = makeWheel(world, x - 34, y, 22, { color: TY_COLORS.wheel, dark: '#22252c' });
  const w2 = makeWheel(world, x + 34, y, 22, { color: TY_COLORS.wheel, dark: '#22252c' });
  const b1 = world.bodies[w1];
  const b2 = world.bodies[w2];
  const pA = b1.pts[0];
  const pB = b2.pts[0];
  addConstraint(world, pA, pB, 1);
  const chassis = makePlank(world, x - 44, y - 30, x + 44, y - 30, { color: TY_COLORS.metal, dark: TY_COLORS.metalDark, thickness: 10 });
  const cb = world.bodies[chassis];
  const chassisEnd = cb.pts[cb.pts.length - 1];
  addConstraint(world, pA, cb.pts[0], 1);
  addConstraint(world, pB, chassisEnd, 1);
  const crate = makeBox(world, x, y - 66, 44, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  const crateBody = world.bodies[crate];
  addConstraint(world, cb.pts[0], crateBody.pts[3], 1);
  addConstraint(world, chassisEnd, crateBody.pts[2], 1);
  // Tie the crate's top corners to the chassis middle so it cannot slide off.
  const chassisMid = cb.pts[Math.floor(cb.pts.length / 2)];
  addConstraint(world, chassisMid, crateBody.pts[0], 1);
  addConstraint(world, chassisMid, crateBody.pts[1], 1);
  return { wheels: [w1, w2], chassis, crate, x, y };
}

function quickBuildTower(world, cx) {
  const baseY = TY_GROUND_Y - 27;
  // Two-wide stack with a 2 px settling gap, same as buildTowerStack.
  for (let row = 0; row < 5; row++) {
    const y = baseY - row * 70;
    makeBox(world, cx - 35, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
    makeBox(world, cx + 35, y, 54, { color: TY_COLORS.crate, dark: TY_COLORS.crateDark });
  }
  makeBox(world, cx, baseY - 5 * 70, 54, { color: TY_COLORS.ball, dark: '#a83a1c' });
}

function quickBuildBridge(world, gapX1, gapX2) {
  const y = TY_GROUND_Y - 24;
  addSegment(world, gapX1 - 20, y, gapX2 + 20, y, 0.5, { deck: true });
}

function quickBuildCatapult(world, x) {
  const baseY = TY_GROUND_Y;
  // Base frame: a ground plank plus an arm whose lower end IS the pivot.
  makePlank(world, x - 60, baseY, x + 60, baseY - 8, { color: TY_COLORS.woodDark, dark: '#5f3d1c', thickness: 14 });
  const arm = makePlank(world, x - 10, baseY - 96, x + 110, baseY - 150, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark, thickness: 14 });
  const armBody = world.bodies[arm];
  pinParticle(world, armBody.pts[0]);
  makeBall(world, x + 118, baseY - 168, 20, { color: TY_COLORS.ball, dark: '#a83a1c' });
  return arm;
}

function fireCatapult(world, armId, fx) {
  const arm = world.bodies[armId];
  if (!arm) return;
  const tip = world.particles[arm.pts[arm.pts.length - 1]];
  if (!tip) return;
  tip.x += 30;
  tip.y -= 46;
  if (fx) fx.flashes.push({ x: tip.x, y: tip.y, life: 14, maxLife: 14 });
}

function handleCanvasDown(state, world, fx, x, y) {
  state.mouseDown = true;
  state.mouseX = x;
  state.mouseY = y;
  const tool = state.current;
  if (tool === 'hand') {
    state.dragParticle = nearestParticle(world, x, y, 90);
    return;
  }
  if (tool === 'plank') {
    state.dragStart = { x, y };
    state.plankPreview = { x1: x, y1: y, x2: x, y2: y };
    return;
  }
  if (tool === 'pin') {
    const idx = nearestParticle(world, x, y, 60);
    if (idx >= 0) {
      pinParticle(world, idx);
      playClick();
    }
    return;
  }
  if (tool === 'rope') {
    if (!state.ropeFirst) {
      state.ropeFirst = { x, y };
    } else {
      makeRope(world, state.ropeFirst.x, state.ropeFirst.y, x, y, 8, { color: TY_COLORS.rope });
      state.ropeFirst = null;
      playPop();
    }
    return;
  }
  if (tool === 'bomb') {
    applyRadialImpulse(world, x, y, 240, 34);
    fx.ring = { x, y, r: 240, life: 18, maxLife: 18 };
    fx.flashes.push({ x, y, life: 14, maxLife: 14 });
    for (let i = 0; i < 14; i++) {
      fx.dust.push({ x: x + (i - 7) * 8, y: y + (i % 3) * 6 - 6, life: 26, maxLife: 26, size: 5 + (i % 4) });
    }
    playBoom();
    return;
  }
  if (tool === 'eraser') {
    const idx = nearestParticle(world, x, y, 70);
    if (idx >= 0) {
      const bodyId = world.particles[idx].body;
      if (bodyId >= 0) {
        removeBodyAt(world, bodyId);
        playSnap();
      }
    }
    return;
  }
  const spawned = spawnForTool(world, tool, x, y, fx, null);
  if (spawned !== null && spawned !== undefined) playPop();
}

function handleCanvasMove(state, world, x, y) {
  state.mouseX = x;
  state.mouseY = y;
  if (state.dragParticle >= 0 && state.mouseDown) {
    const p = world.particles[state.dragParticle];
    if (p) {
      p.x = x;
      p.y = y;
      p.ox = x;
      p.oy = y;
    }
  }
  if (state.plankPreview && state.dragStart) {
    state.plankPreview.x2 = x;
    state.plankPreview.y2 = y;
  }
}

function handleCanvasUp(state, world, fx, x, y) {
  state.mouseDown = false;
  if (state.dragParticle >= 0) {
    state.dragParticle = -1;
    return;
  }
  if (state.plankPreview && state.dragStart) {
    const dx = x - state.dragStart.x;
    const dy = y - state.dragStart.y;
    const len = Math.hypot(dx, dy);
    if (len > 30) {
      makePlank(world, state.dragStart.x, state.dragStart.y, x, y, { color: TY_COLORS.wood, dark: TY_COLORS.woodDark, thickness: 12 });
      playPop();
    }
    state.plankPreview = null;
    state.dragStart = null;
  }
}
