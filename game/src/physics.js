// TUMBLEYARD — physics.js
// Hand-rolled Verlet physics engine: particles, distance constraints
// (rigid and spring), static segments, circle collisions and friction.
// No libraries, no Math.random in here — determinism comes from the caller.
'use strict';

function createWorld() {
  return {
    particles: [],
    constraints: [],
    segments: [],
    bodies: [],
    gravity: TY_GRAVITY_DEFAULT,
    stepCount: 0,
    impacts: [],
  };
}

function addParticle(world, x, y, radius, invMass) {
  const p = { x, y, ox: x, oy: y, r: radius, invMass, pinned: false, body: -1 };
  world.particles.push(p);
  return world.particles.length - 1;
}

function pinParticle(world, index) {
  const p = world.particles[index];
  if (p) { p.pinned = true; p.invMass = 0; }
}

function addConstraint(world, a, b, stiff, breakAt) {
  const pa = world.particles[a];
  const pb = world.particles[b];
  if (!pa || !pb) return -1;
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const rest = Math.sqrt(dx * dx + dy * dy);
  world.constraints.push({ a, b, rest, stiff: stiff === undefined ? 1 : stiff, breakAt: breakAt || 0 });
  return world.constraints.length - 1;
}

function addSegment(world, x1, y1, x2, y2, friction, opts) {
  world.segments.push({ x1, y1, x2, y2, friction: friction === undefined ? 0.4 : friction, deck: !!(opts && opts.deck) });
  return world.segments.length - 1;
}

function registerBody(world, kind, pointIndices, opts) {
  const body = {
    kind,
    pts: pointIndices.slice(),
    color: (opts && opts.color) || TY_COLORS.wood,
    dark: (opts && opts.dark) || TY_COLORS.woodDark,
    thickness: (opts && opts.thickness) || 14,
    radius: (opts && opts.radius) || 0,
    angle: 0,
    trail: [],
    label: (opts && opts.label) || '',
    broken: false,
    id: world.bodies.length,
  };
  world.bodies.push(body);
  for (const i of pointIndices) {
    if (world.particles[i]) world.particles[i].body = body.id;
  }
  return body.id;
}

function bodyCentroid(world, body) {
  let x = 0;
  let y = 0;
  for (const i of body.pts) {
    x += world.particles[i].x;
    y += world.particles[i].y;
  }
  const n = Math.max(1, body.pts.length);
  return { x: x / n, y: y / n };
}

function verletIntegrate(world, dt) {
  const g = world.gravity;
  for (const p of world.particles) {
    if (p.pinned || p.invMass === 0) continue;
    const vx = (p.x - p.ox) * TY_DAMPING;
    const vy = (p.y - p.oy) * TY_DAMPING;
    p.ox = p.x;
    p.oy = p.y;
    p.x += vx;
    p.y += vy + g * dt * dt;
    // Cap speed so a hard hit can never tunnel a particle through a segment.
    const nvx = p.x - p.ox;
    const nvy = p.y - p.oy;
    const speed = Math.sqrt(nvx * nvx + nvy * nvy);
    if (speed > 18) {
      const s = 18 / speed;
      p.x = p.ox + nvx * s;
      p.y = p.oy + nvy * s;
    }
  }
}

function solveConstraints(world) {
  for (let iter = 0; iter < TY_ITERATIONS; iter++) {
    for (let ci = 0; ci < world.constraints.length; ci++) {
      const c = world.constraints[ci];
      const pa = world.particles[c.a];
      const pb = world.particles[c.b];
      if (!pa || !pb) continue;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
      const diff = (dist - c.rest) / dist;
      const wSum = pa.invMass + pb.invMass;
      if (wSum === 0) continue;
      const offX = dx * diff * c.stiff;
      const offY = dy * diff * c.stiff;
      pa.x += offX * (pa.invMass / wSum);
      pa.y += offY * (pa.invMass / wSum);
      pb.x -= offX * (pb.invMass / wSum);
      pb.y -= offY * (pb.invMass / wSum);
      if (c.breakAt > 0 && Math.abs(dist - c.rest) > c.breakAt) {
        world.constraints.splice(ci, 1);
        ci--;
      }
    }
  }
}

function collideParticleSegment(world, p, seg) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const lenSq = dx * dx + dy * dy || 0.0001;
  const len = Math.sqrt(lenSq);
  const nx0 = -dy / len;
  const ny0 = dx / len;
  const dNow = (p.x - seg.x1) * nx0 + (p.y - seg.y1) * ny0;
  const dPrev = (p.ox - seg.x1) * nx0 + (p.oy - seg.y1) * ny0;
  let t = ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / lenSq;
  const tc = t < 0 ? 0 : t > 1 ? 1 : t;
  // Tunneling guard: a fast particle that crossed the line since last step
  // is snapped back to the side it came from.
  if (dNow * dPrev < 0 && tc > 0.02 && tc < 0.98) {
    const side = dPrev >= 0 ? 1 : -1;
    const pushBack = dNow - side * p.r;
    p.x -= nx0 * pushBack;
    p.y -= ny0 * pushBack;
    p.touch = 1;
    return Math.abs(dNow - dPrev);
  }
  const cx = seg.x1 + dx * tc;
  const cy = seg.y1 + dy * tc;
  let nx = p.x - cx;
  let ny = p.y - cy;
  let dist = Math.sqrt(nx * nx + ny * ny);
  if (dist >= p.r) return 0;
  p.touch = 1;
  if (tc > 0 && tc < 1) {
    // Interior hit: push back to the side the particle came from, never
    // across the line (a particle resting exactly on the line would
    // otherwise be shoved underneath it). When it starts on the line
    // (dPrev ~ 0, e.g. a crate spawned flush on the ground), the side
    // comes from its direction of travel instead.
    let side;
    if (Math.abs(dPrev) > 0.001) side = dPrev > 0 ? 1 : -1;
    else side = (p.y - p.oy) > 0 ? -1 : 1;
    const corr = side * p.r - dNow;
    p.x += nx0 * corr;
    p.y += ny0 * corr;
    nx = side * nx0;
    ny = side * ny0;
  } else {
    // Endpoint hit: radial push away from the endpoint.
    if (dist < 0.0001) { nx = 0; ny = -1; dist = 0.0001; }
    nx /= dist;
    ny /= dist;
    const push = p.r - dist;
    p.x += nx * push;
    p.y += ny * push;
  }
  // Inelastic contact: kill the normal velocity, keep (lightly damped)
  // tangential velocity so wheels keep rolling and crates do not bounce.
  const vx = p.x - p.ox;
  const vy = p.y - p.oy;
  const vn = vx * nx + vy * ny;
  const tx = vx - vn * nx;
  const ty = vy - vn * ny;
  const f = Math.max(0, 1 - seg.friction * 0.02 - Math.min(0.25, Math.abs(vn) * 0.02));
  p.ox = p.x - tx * f;
  p.oy = p.y - ty * f;
  return Math.abs(vn);
}

function collideParticles(world) {
  const ps = world.particles;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist || d2 === 0) continue;
      const dist = Math.sqrt(d2);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const wa = a.invMass / wSum;
      const wb = b.invMass / wSum;
      a.x -= nx * overlap * 2 * wa;
      a.y -= ny * overlap * 2 * wa;
      b.x += nx * overlap * 2 * wb;
      b.y += ny * overlap * 2 * wb;
    }
  }
}

function collideWorld(world) {
  world.impacts.length = 0;
  const touchedBodies = new Set();
  for (const p of world.particles) {
    // World bounds: side walls and ceiling are soft, floor is segments.
    if (p.x < p.r) { p.x = p.r; }
    if (p.x > TY_WIDTH - p.r) { p.x = TY_WIDTH - p.r; }
    if (p.y < p.r) { p.y = p.r; }
    for (const seg of world.segments) {
      const impact = collideParticleSegment(world, p, seg);
      if (p.touch) {
        if (p.body >= 0) touchedBodies.add(p.body);
        p.touch = 0;
      }
      if (impact > 2.2) {
        world.impacts.push({ x: p.x, y: p.y, strength: Math.min(1, impact / 9) });
      }
    }
  }
  collideParticles(world);
  // Rest damping: a body touching a segment has all its velocities
  // damped. This is what keeps a resting crate still: without it, the
  // shape constraints keep injecting upward velocity while the ground
  // holds the bottom corners, and the crate ratchets upward step by step.
  for (const bid of touchedBodies) {
    const body = world.bodies[bid];
    if (!body) continue;
    for (const pi of body.pts) {
      const p = world.particles[pi];
      if (!p) continue;
      p.ox = p.x - (p.x - p.ox) * 0.92;
      p.oy = p.y - (p.y - p.oy) * 0.92;
    }
  }
  // Safety net: nothing may end up underneath a ground segment. A hard
  // hit can shove a corner below the line in a way the crossing guard
  // cannot see (the solver drags the previous position along), so any
  // particle far below a ground-level horizontal segment is lifted back
  // onto it. The pit has no segment, so things that fall in are untouched.
  for (const p of world.particles) {
    for (const seg of world.segments) {
      if (Math.abs(seg.y1 - seg.y2) > 2) continue;
      if (seg.y1 < TY_GROUND_Y - 4) continue;
      if (p.x < seg.x1 - p.r || p.x > seg.x2 + p.r) continue;
      if (p.y - seg.y1 > p.r + 2) {
        p.y = seg.y1 - p.r;
        p.oy = p.y;
      }
    }
  }
}

function stepWorld(world, dt) {
  // Two half-steps: halved movement per substep keeps fast particles from
  // tunneling through thin segments, and the solver converges better.
  const half = dt / 2;
  for (let s = 0; s < 2; s++) {
    verletIntegrate(world, half);
    solveConstraints(world);
    collideWorld(world);
  }
  world.stepCount++;
}

function applyRadialImpulse(world, cx, cy, radius, power) {
  for (const p of world.particles) {
    if (p.pinned || p.invMass === 0) continue;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const push = power * falloff;
    p.x += (dx / dist) * push;
    p.y += (dy / dist) * push - push * 0.35;
  }
}

function nearestParticle(world, x, y, maxDist) {
  let best = -1;
  let bestD = maxDist * maxDist;
  for (let i = 0; i < world.particles.length; i++) {
    const p = world.particles[i];
    const dx = p.x - x;
    const dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) { bestD = d2; best = i; }
  }
  return best;
}

function removeBodyAt(world, bodyId) {
  const body = world.bodies[bodyId];
  if (!body) return false;
  const drop = new Set(body.pts);
  const remap = new Map();
  const kept = [];
  for (let i = 0; i < world.particles.length; i++) {
    if (drop.has(i)) continue;
    remap.set(i, kept.length);
    kept.push(world.particles[i]);
  }
  world.particles = kept;
  world.constraints = world.constraints
    .filter((c) => !drop.has(c.a) && !drop.has(c.b))
    .map((c) => ({ a: remap.get(c.a), b: remap.get(c.b), rest: c.rest, stiff: c.stiff, breakAt: c.breakAt }));
  world.bodies = world.bodies.filter((b) => b !== body);
  // Remap body point indices first, then re-point particle.body.
  for (const b of world.bodies) {
    b.pts = b.pts.map((pi) => remap.get(pi)).filter((v) => v !== undefined);
  }
  world.bodies.forEach((b, bi) => {
    b.id = bi;
    for (const pi of b.pts) {
      if (world.particles[pi]) world.particles[pi].body = bi;
    }
  });
  return true;
}

function makeBox(world, cx, cy, size, opts) {
  const h = size / 2;
  // Small corner particles: boxes stack flush without their corners
  // exploding apart on contact (big corner spheres overlap when boxes touch).
  const r = size * 0.12;
  const p0 = addParticle(world, cx - h, cy - h, r, 1);
  const p1 = addParticle(world, cx + h, cy - h, r, 1);
  const p2 = addParticle(world, cx + h, cy + h, r, 1);
  const p3 = addParticle(world, cx - h, cy + h, r, 1);
  addConstraint(world, p0, p1, 1);
  addConstraint(world, p1, p2, 1);
  addConstraint(world, p2, p3, 1);
  addConstraint(world, p3, p0, 1);
  addConstraint(world, p0, p2, 1);
  addConstraint(world, p1, p3, 1);
  return registerBody(world, 'box', [p0, p1, p2, p3], opts);
}

function makePlank(world, x1, y1, x2, y2, opts) {
  // Subdivided into short segments so wheels and balls cannot slip between
  // the plank's endpoint particles: the plank is a solid surface, not a wire.
  const len = Math.hypot(x2 - x1, y2 - y1);
  const segs = Math.max(1, Math.ceil(len / 24));
  const pts = [];
  let prev = -1;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const idx = addParticle(world, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 7, 1);
    pts.push(idx);
    if (prev >= 0) addConstraint(world, prev, idx, 1, (opts && opts.breakAt) || 0);
    prev = idx;
  }
  // Skip-one bracing: a plain chain of pin joints folds under load, so
  // every particle is also tied to the one after next. A plank then acts
  // as a stiff bar instead of a rope.
  for (let i = 0; i + 2 <= segs; i++) {
    addConstraint(world, pts[i], pts[i + 2], 1, (opts && opts.breakAt) || 0);
  }
  const o = Object.assign({}, opts, { thickness: (opts && opts.thickness) || 12 });
  return registerBody(world, 'plank', pts, o);
}

function makeBall(world, x, y, radius, opts) {
  const p = addParticle(world, x, y, radius, 1);
  return registerBody(world, 'ball', [p], Object.assign({}, opts, { radius }));
}

function makeWheel(world, x, y, radius, opts) {
  const p = addParticle(world, x, y, radius, 1);
  return registerBody(world, 'wheel', [p], Object.assign({}, opts, { radius }));
}

function makeRope(world, x1, y1, x2, y2, segments, opts) {
  const pts = [];
  let prev = -1;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    const idx = addParticle(world, x, y, 4, 1);
    pts.push(idx);
    if (prev >= 0) addConstraint(world, prev, idx, 0.9);
    prev = idx;
  }
  return registerBody(world, 'rope', pts, opts);
}
