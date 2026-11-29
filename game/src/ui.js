// TUMBLEYARD — ui.js
// DOM toolbar, top bar and HUD: tool buttons, quick builds, gravity
// slider, pause, mute, clear, and the challenge panel with stars.
'use strict';

function buildToolbar(toolsEl, state, onTool) {
  toolsEl.innerHTML = '';
  for (const t of TY_TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn' + (state.current === t.id ? ' active' : '');
    btn.dataset.tool = t.id;
    btn.title = t.label + ' (' + t.key + ') — ' + t.hint;
    btn.textContent = t.label;
    btn.addEventListener('click', function () {
      onTool(t.id);
    });
    toolsEl.appendChild(btn);
  }
}

function refreshToolbar(toolsEl, state) {
  const btns = toolsEl.querySelectorAll('.tool-btn');
  for (const b of btns) {
    b.classList.toggle('active', b.dataset.tool === state.current);
  }
}

function buildQuickBar(quickEl, onQuick) {
  quickEl.innerHTML = '';
  for (const q of TY_QUICK_BUILDS) {
    const btn = document.createElement('button');
    btn.className = 'quick-btn';
    btn.textContent = '⚒ ' + q.label;
    btn.title = 'Quick-build a ' + q.label.toLowerCase();
    btn.addEventListener('click', function () { onQuick(q.id); });
    quickEl.appendChild(btn);
  }
}

function starString(stars) {
  let s = '';
  for (let i = 0; i < 3; i++) s += i < stars ? '★' : '☆';
  return s;
}

function buildChallengePanel(panelEl, challenges, onPlay) {
  panelEl.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'panel-title';
  title.textContent = '★ CHALLENGES ★';
  panelEl.appendChild(title);
  for (const c of TY_CHALLENGES) {
    const row = document.createElement('button');
    row.className = 'challenge-row' + (challenges[c.id].done ? ' done' : '');
    const stars = starString(challenges[c.id].stars);
    row.innerHTML = '<span class="ch-icon">' + c.icon + '</span>' +
      '<span class="ch-text"><b>' + c.name + '</b><i>' + c.desc + '</i></span>' +
      '<span class="ch-stars">' + stars + '</span>';
    row.title = 'Play this challenge: ' + c.name;
    row.addEventListener('click', function () { onPlay(c.id); });
    panelEl.appendChild(row);
  }
  const note = document.createElement('div');
  note.className = 'panel-note';
  note.textContent = 'Click a challenge to play it. Finish it to light the stars!';
  panelEl.appendChild(note);
}

function refreshChallengePanel(panelEl, challenges) {
  const rows = panelEl.querySelectorAll('.challenge-row');
  rows.forEach(function (row, i) {
    const c = TY_CHALLENGES[i];
    if (!c) return;
    row.classList.toggle('done', challenges[c.id].done);
    const starEl = row.querySelector('.ch-stars');
    if (starEl) starEl.textContent = starString(challenges[c.id].stars);
  });
}

function updateHud(hud, world, fps, paused) {
  if (hud.parts) hud.parts.textContent = 'Parts: ' + world.bodies.length;
  if (hud.fps) hud.fps.textContent = 'FPS: ' + fps;
  if (hud.score) {
    const done = ['tower', 'bridge', 'launch'].filter(function (id) { return hud.challenges[id].done; }).length;
    const stars = ['tower', 'bridge', 'launch'].reduce(function (n, id) { return n + hud.challenges[id].stars; }, 0);
    hud.score.textContent = '★ ' + stars + '/9  •  Challenges ' + done + '/3';
  }
  if (hud.pauseBtn) hud.pauseBtn.textContent = paused ? '▶ Play' : '⏸ Pause';
}

function setHudMessage(msgEl, text) {
  if (msgEl) {
    msgEl.textContent = text;
    msgEl.classList.add('show');
  }
}
