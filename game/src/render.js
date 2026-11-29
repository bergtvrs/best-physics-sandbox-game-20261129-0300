// TUMBLEYARD — render.js
// Canvas drawing: gradient sky, textured ground, materials with weight,
// dust particles, motion trails, impact flashes and soft shadows.
// Pure drawing from world state — no simulation logic lives here.
'use strict';

function drawSky(ctx, rngSeed) {
  const grad = ctx.createLinearGradient(0, 0, 0, TY_HEIGHT);
  grad.addColorStop(0, TY_COLORS.skyTop);
  grad.addColorStop(0.55, TY_COLORS.skyMid);
  grad.addColorStop(1, TY_COLORS.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, TY_WIDTH, TY_HEIGHT);
  // Sun with soft halo.
  const sunX = 1090;
  const sunY = 92;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 90);
  halo.addColorStop(0, 'rgba(255,217,77,0.9)');
  halo.addColorStop(1, 'rgba(255,217,77,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 95, sunY - 95, 190, 190);
  ctx.fillStyle = TY_COLORS.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  // Deterministic clouds from the seed.
  const rng = mulberry32(rngSeed || 7);
  ctx.fillStyle = TY_COLORS.cloud;
  for (let i = 0; i < 6; i++) {
    const cx = 60 + rng() * 1100;
    const cy = 50 + rng() * 150;
    const s = 34 + rng() * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s, s * 0.38, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + s * 0.55, cy + 6, s * 0.6, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = 'rgba(93,162,74,0.45)';
  ctx.beginPath();
  ctx.moveTo(0, TY_GROUND_Y);
  ctx.quadraticCurveTo(320, TY_GROUND_Y - 120, 640, TY_GROUND_Y - 30);
  ctx.quadraticCurveTo(980, TY_GROUND_Y - 110, TY_WIDTH, TY_GROUND_Y - 40);
  ctx.lineTo(TY_WIDTH, TY_GROUND_Y);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, world) {
  // Ground is drawn from the world's static segments so gaps show correctly.
  for (const seg of world.segments) {
    if (seg.deck) {
      // A wooden bridge deck: static, so the cart always has a road.
      ctx.strokeStyle = TY_COLORS.wood;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
      ctx.strokeStyle = TY_COLORS.woodDark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
      continue;
    }
    const horizontal = Math.abs(seg.y1 - seg.y2) < 2 && seg.y1 >= TY_GROUND_Y - 4;
    if (horizontal) {
      ctx.fillStyle = TY_COLORS.groundFill;
      ctx.fillRect(seg.x1, seg.y1, seg.x2 - seg.x1, TY_HEIGHT - seg.y1);
      ctx.fillStyle = TY_COLORS.grass;
      ctx.fillRect(seg.x1, seg.y1 - 6, seg.x2 - seg.x1, 10);
      ctx.fillStyle = TY_COLORS.groundTop;
      ctx.fillRect(seg.x1, seg.y1 + 4, seg.x2 - seg.x1, 4);
      // Dirt speckles, deterministic by segment position.
      const rng = mulberry32(Math.floor(seg.x1) * 31 + 11);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 0; i < 26; i++) {
        const sx = seg.x1 + rng() * (seg.x2 - seg.x1);
        const sy = seg.y1 + 14 + rng() * 36;
        ctx.fillRect(sx, sy, 3, 2);
      }
    } else {
      ctx.strokeStyle = TY_COLORS.woodDark;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
  }
}

function drawTargetZone(ctx, zone) {
  if (!zone) return;
  ctx.save();
  ctx.fillStyle = 'rgba(55,178,77,0.25)';
  ctx.strokeStyle = TY_COLORS.target;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
  ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
  ctx.setLineDash([]);
  ctx.fillStyle = TY_COLORS.targetStar;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ TARGET ★', zone.x + zone.w / 2, zone.y + zone.h / 2);
  ctx.restore();
}

function drawBody(ctx, world, body) {
  const pts = body.pts.map((i) => world.particles[i]);
  if (pts.length === 0 || pts.some((p) => !p)) return;
  const c = bodyCentroid(world, body);
  // Soft shadow on the ground.
  if (c.y < TY_GROUND_Y - 10) {
    const h = Math.max(0, TY_GROUND_Y - c.y);
    const alpha = Math.max(0.05, 0.22 - h / 2200);
    ctx.fillStyle = 'rgba(0,0,0,' + alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(c.x, TY_GROUND_Y + 4, 34, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (body.kind === 'box') {
    // Draw the box slightly expanded past its corner particles so stacked
    // crates look flush even though their corners rest a few px apart.
    const ex = pts.map(function (p) {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      return { x: p.x + (dx / len) * 8, y: p.y + (dy / len) * 8 };
    });
    ctx.beginPath();
    ctx.moveTo(ex[0].x, ex[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(ex[i].x, ex[i].y);
    ctx.closePath();
    ctx.fillStyle = body.color;
    ctx.fill();
    ctx.strokeStyle = body.dark;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Crate cross planks.
    ctx.strokeStyle = body.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ex[0].x, ex[0].y);
    ctx.lineTo(ex[2].x, ex[2].y);
    ctx.moveTo(ex[1].x, ex[1].y);
    ctx.lineTo(ex[3].x, ex[3].y);
    ctx.stroke();
  } else if (body.kind === 'plank') {
    const a = pts[0];
    const b = pts[pts.length - 1];
    ctx.strokeStyle = body.color;
    ctx.lineWidth = body.thickness;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = body.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Wood grain ticks.
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.floor(len / 46));
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const gx = a.x + (b.x - a.x) * t;
      const gy = a.y + (b.y - a.y) * t;
      ctx.beginPath();
      ctx.moveTo(gx - 4, gy - 4);
      ctx.lineTo(gx + 4, gy + 4);
      ctx.stroke();
    }
  } else if (body.kind === 'ball') {
    const p = pts[0];
    const grad = ctx.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.15, p.x, p.y, p.r);
    grad.addColorStop(0, '#ff8a5c');
    grad.addColorStop(1, body.color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = body.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(p.x - p.r * 0.32, p.y - p.r * 0.36, p.r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.kind === 'wheel') {
    const p = pts[0];
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = body.dark;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes rotate with the wheel angle.
    ctx.strokeStyle = TY_COLORS.wheelHub;
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const ang = body.angle + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(ang) * (p.r - 3), p.y + Math.sin(ang) * (p.r - 3));
      ctx.stroke();
    }
    ctx.fillStyle = TY_COLORS.wheelHub;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.kind === 'rope') {
    ctx.strokeStyle = TY_COLORS.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
  // Pinned marker.
  for (const p of pts) {
    if (p.pinned) {
      ctx.fillStyle = TY_COLORS.pin;
      ctx.strokeStyle = '#7a5c00';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7a5c00';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTrails(ctx, world) {
  for (const body of world.bodies) {
    if (body.kind !== 'ball' && body.kind !== 'wheel' && body.kind !== 'box') continue;
    if (body.trail.length < 2) continue;
    ctx.save();
    for (let i = 1; i < body.trail.length; i++) {
      const a = body.trail[i - 1];
      const b = body.trail[i];
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.05 + 0.3 * (i / body.trail.length)).toFixed(3) + ')';
      ctx.lineWidth = 3 + 5 * (i / body.trail.length);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawEffects(ctx, fx) {
  // Dust puffs.
  for (const d of fx.dust) {
    const life = d.life / d.maxLife;
    ctx.fillStyle = 'rgba(190,160,120,' + (0.55 * life).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.size * (1.6 - life * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  // Impact flashes.
  for (const f of fx.flashes) {
    const life = f.life / f.maxLife;
    ctx.strokeStyle = 'rgba(255,220,120,' + (0.8 * life).toFixed(3) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 6 + (1 - life) * 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,170,' + (0.5 * life).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 4 + (1 - life) * 10, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bomb ring.
  if (fx.ring) {
    const life = fx.ring.life / fx.ring.maxLife;
    ctx.strokeStyle = 'rgba(255,120,60,' + (0.9 * life).toFixed(3) + ')';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(fx.ring.x, fx.ring.y, fx.ring.r * (1 - life * 0.7), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScene(ctx, world, fx, targetZone, rngSeed) {
  drawSky(ctx, rngSeed);
  drawGround(ctx, world);
  drawTargetZone(ctx, targetZone);
  drawTrails(ctx, world);
  for (const body of world.bodies) drawBody(ctx, world, body);
  drawEffects(ctx, fx);
}
