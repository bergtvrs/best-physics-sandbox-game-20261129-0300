// TUMBLEYARD — main.js
// Boot, the requestAnimationFrame loop with a fixed-timestep accumulator,
// input wiring, shot mode (deterministic, frozen) and live play mode.
'use strict';

(function bootTumbleyard() {
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = parseInt(params.get('seed') || '1', 10) || 1;
  const isShot = shotName === 'tower' || shotName === 'bridge' || shotName === 'launch' || shotName === 'build';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const toolsEl = document.getElementById('toolbar');
  const quickEl = document.getElementById('quickbar');
  const panelEl = document.getElementById('challenge-panel');
  const msgEl = document.getElementById('toast');

  const state = createToolState();
  const fx = { dust: [], flashes: [], ring: null };
  let world;
  let challenges = createChallengeState();
  let paused = false;
  let frozen = false;
  let fpsShown = 60;
  let targetZone = null;

  function loadScene(kind) {
    world = createWorld();
    challenges = createChallengeState();
    targetZone = null;
    fx.dust = [];
    fx.flashes = [];
    fx.ring = null;
    if (kind === 'tower') {
      buildTowerScene(world, mulberry32(seed));
    } else if (kind === 'bridge') {
      buildBridgeScene(world, mulberry32(seed));
      targetZone = null;
    } else if (kind === 'launch') {
      buildLaunchScene(world, mulberry32(seed));
      targetZone = world.meta.targetZone;
    } else if (kind === 'build') {
      buildBuildScene(world, mulberry32(seed));
    } else {
      buildTowerScene(world, mulberry32(seed));
    }
    if (world.meta && world.meta.targetZone) targetZone = world.meta.targetZone;
    buildChallengePanel(panelEl, challenges, playChallenge);
    refreshChallengePanel(panelEl, challenges);
    hud.challenges = challenges;
  }

  function playChallenge(id) {
    loadScene(id);
    paused = false;
    frozen = false;
    setHudMessage(msgEl, 'Challenge: ' + id + ' — good luck, builder!');
    setTimeout(function () { if (msgEl) msgEl.classList.remove('show'); }, 2600);
  }

  function onTool(id) {
    state.current = id;
    state.ropeFirst = null;
    state.plankPreview = null;
    refreshToolbar(toolsEl, state);
    playClick();
  }

  function onQuick(id) {
    if (!world) return;
    if (id === 'tower') quickBuildTower(world, 640);
    if (id === 'bridge') {
      quickBuildBridge(world, 520, 780);
      // Drop a motorized cart on the left bank so it can try the crossing.
      const veh = makeVehicle(world, 440, TY_GROUND_Y - 46);
      world.meta = world.meta || {};
      world.meta.vehicle = veh;
      world.meta.gapEnd = 780;
    }
    if (id === 'catapult') quickBuildCatapult(world, 300);
    playPop();
    setHudMessage(msgEl, 'Quick-build: ' + id + ' dropped in!');
    setTimeout(function () { if (msgEl) msgEl.classList.remove('show'); }, 2000);
  }

  function canvasPos(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / rect.width) * TY_WIDTH;
    const y = ((evt.clientY - rect.top) / rect.height) * TY_HEIGHT;
    return { x, y };
  }

  function wireInput() {
    canvas.addEventListener('mousedown', function (evt) {
      ensureAudio();
      const p = canvasPos(evt);
      handleCanvasDown(state, world, fx, p.x, p.y);
    });
    canvas.addEventListener('mousemove', function (evt) {
      const p = canvasPos(evt);
      handleCanvasMove(state, world, p.x, p.y);
    });
    window.addEventListener('mouseup', function (evt) {
      const p = canvasPos(evt);
      handleCanvasUp(state, world, fx, p.x, p.y);
    });
    canvas.addEventListener('contextmenu', function (evt) { evt.preventDefault(); });
    window.addEventListener('keydown', function (evt) {
      const k = evt.key.toLowerCase();
      const found = TY_TOOLS.find(function (t) { return t.key.toLowerCase() === k; });
      if (found) onTool(found.id);
      if (k === ' ') {
        evt.preventDefault();
        paused = !paused;
        updateHud(hud, world, fpsShown, paused);
      }
      if (k === 'c') clearWorld();
      if (k === 'l') fireCatapultIfAny();
    });
  }

  function fireCatapultIfAny() {
    for (const body of world.bodies) {
      if (body.kind === 'plank') {
        // The catapult arm is the plank whose first particle is pinned.
        const p0 = world.particles[body.pts[0]];
        if (p0 && p0.pinned) {
          fireCatapult(world, body.id, fx);
          playBoom();
          return;
        }
      }
    }
  }

  function clearWorld() {
    const keepSegments = world.segments.slice();
    const keepMeta = world.meta;
    const fresh = createWorld();
    fresh.segments = keepSegments;
    fresh.meta = keepMeta;
    world = fresh;
    challenges = createChallengeState();
    buildChallengePanel(panelEl, challenges, playChallenge);
    playSnap();
  }

  function wireButtons() {
    const pauseBtn = document.getElementById('pause-btn');
    const clearBtn = document.getElementById('clear-btn');
    const muteBtn = document.getElementById('mute-btn');
    const grav = document.getElementById('gravity');
    const gravVal = document.getElementById('gravity-val');
    const launchBtn = document.getElementById('launch-btn');
    if (pauseBtn) pauseBtn.addEventListener('click', function () {
      paused = !paused;
      updateHud(hud, world, fpsShown, paused);
      playClick();
    });
    if (clearBtn) clearBtn.addEventListener('click', clearWorld);
    if (muteBtn) muteBtn.addEventListener('click', function () {
      const m = toggleMute();
      muteBtn.textContent = m ? '🔇 Muted' : '🔊 Sound';
    });
    if (grav) grav.addEventListener('input', function () {
      world.gravity = parseInt(grav.value, 10);
      if (gravVal) gravVal.textContent = grav.value;
    });
    if (launchBtn) launchBtn.addEventListener('click', fireCatapultIfAny);
  }

  const hud = {
    parts: document.getElementById('hud-parts'),
    fps: document.getElementById('hud-fps'),
    score: document.getElementById('hud-score'),
    pauseBtn: document.getElementById('pause-btn'),
    challenges: challenges,
  };

  function drawFrame() {
    drawScene(ctx, world, fx, targetZone, seed);
    // Plank drag preview.
    if (state.plankPreview) {
      const pv = state.plankPreview;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pv.x1, pv.y1);
      ctx.lineTo(pv.x2, pv.y2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(Math.round(Math.hypot(pv.x2 - pv.x1, pv.y2 - pv.y1)) + ' px', (pv.x1 + pv.x2) / 2 + 10, (pv.y1 + pv.y2) / 2 - 10);
    }
    // Rope first-point marker.
    if (state.ropeFirst) {
      ctx.fillStyle = TY_COLORS.pin;
      ctx.beginPath();
      ctx.arc(state.ropeFirst.x, state.ropeFirst.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('Rope: click the second point', state.ropeFirst.x + 14, state.ropeFirst.y - 10);
    }
    // Tool hint at the top of the canvas, below the top bar (never over the HUD).
    const tool = TY_TOOLS.find(function (t) { return t.id === state.current; });
    if (tool) {
      ctx.fillStyle = 'rgba(20,28,38,0.75)';
      const label = 'Tool: ' + tool.label + ' — ' + tool.hint;
      ctx.font = 'bold 15px sans-serif';
      const w = ctx.measureText(label).width + 24;
      ctx.fillRect((TY_WIDTH - w) / 2, 66, w, 28);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, (TY_WIDTH - w) / 2 + 12, 85);
    }
  }

  function stepOnce() {
    applyVehicleMotor(world);
    stepWorld(world, TY_DT);
    updateTrailsAndWheels(world);
    updateFxFromImpacts(world, fx);
    stepFx(fx);
    updateChallenges(world, challenges, fx);
  }

  if (isShot) {
    // Deterministic shot: build the scene, run a FIXED number of steps
    // synchronously, then freeze — the first paint is already the final frame.
    const shot = buildShotScene(shotName, seed);
    world = shot.world;
    challenges = createChallengeState();
    if (world.meta && world.meta.targetZone) targetZone = world.meta.targetZone;
    for (let i = 0; i < shot.steps; i++) {
      applyVehicleMotor(world);
      stepWorld(world, TY_DT);
      updateTrailsAndWheels(world);
      stepFx(fx);
      updateChallenges(world, challenges, fx);
    }
    // Restore the launch crate's baked motion trail for the frozen frame.
    if (shotName === 'launch' && world.meta && world.meta.crate !== undefined && world.meta.launchTrail) {
      const crate = world.bodies[world.meta.crate];
      if (crate) crate.trail = world.meta.launchTrail.slice();
    }
    // Freeze dust/flashes at a readable mid-state for the screenshot.
    for (const d of fx.dust) d.life = Math.max(d.life, 12);
    frozen = true;
    paused = true;
    buildToolbar(toolsEl, state, onTool);
    buildQuickBar(quickEl, onQuick);
    buildChallengePanel(panelEl, challenges, playChallenge);
    drawFrame();
    hud.challenges = challenges;
    updateHud(hud, world, 60, true);
    return;
  }

  // Live play.
  loadScene('tower');
  buildToolbar(toolsEl, state, onTool);
  buildQuickBar(quickEl, onQuick);
  wireInput();
  wireButtons();
  hud.challenges = challenges;

  let last = 0;
  let acc = 0;
  let frames = 0;
  let fpsTime = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (last === 0) last = ts;
    const delta = Math.min(100, ts - last);
    last = ts;
    frames++;
    fpsTime += delta;
    if (fpsTime >= 500) {
      fpsShown = Math.round((frames * 1000) / fpsTime);
      frames = 0;
      fpsTime = 0;
    }
    if (!paused && !frozen) {
      acc += delta / 1000;
      let guard = 0;
      while (acc >= TY_DT && guard < 5) {
        stepOnce();
        acc -= TY_DT;
        guard++;
      }
      if (guard >= 5) acc = 0;
    }
    drawFrame();
    updateHud(hud, world, fpsShown, paused);
    refreshChallengePanel(panelEl, challenges);
  }
  requestAnimationFrame(loop);
})();
