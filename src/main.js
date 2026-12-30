/**
 * BIOME — Main Application Controller
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('world-canvas');
  const ctx = canvas.getContext('2d');
  const graphCanvas = $('graph-canvas');
  const brainCanvas = $('brain-canvas');

  let W = window.innerWidth;
  let H = window.innerHeight;
  let world = new window.BIOME.World.EcosystemWorld(W, H);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    world.resize(W, H);
  }
  resize();
  window.addEventListener('resize', resize);

  let simSpeed = 1;
  let paused = false;
  let activeTool = 'inspect';
  let dragging = false;
  let lastPaintTime = 0;
  let toastTimer = null;

  function showToast(msg) {
    const el = $('event-toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }
  world.onEvent = showToast;

  function applyToolAt(x, y, isClick) {
    if (activeTool === 'inspect') {
      if (!isClick) return;
      const found = world.findOrganismAt(x, y);
      world.selectedId = found ? found.id : null;
      updateInspector();
    } else if (activeTool === 'food') {
      world.triggerBloom(x, y);
    } else if (activeTool === 'grazer') {
      if (!isClick && performance.now() - lastPaintTime < 140) return;
      lastPaintTime = performance.now();
      world.spawnOrganism('grazer', x, y);
    } else if (activeTool === 'hunter') {
      if (!isClick && performance.now() - lastPaintTime < 220) return;
      lastPaintTime = performance.now();
      world.spawnOrganism('hunter', x, y);
    } else if (activeTool === 'rock') {
      if (!isClick && performance.now() - lastPaintTime < 150) return;
      lastPaintTime = performance.now();
      world.spawnRock(x, y);
    } else if (activeTool === 'plague') {
      world.triggerPlagueAt(x, y);
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    applyToolAt(e.clientX, e.clientY, true);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging && activeTool !== 'inspect') {
      applyToolAt(e.clientX, e.clientY, false);
    }
  });
  window.addEventListener('pointerup', () => { dragging = false; });

  // Tool Buttons
  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTool = btn.dataset.tool;
      document.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  // World Events
  $('ev-meteor').addEventListener('click', () => world.triggerMeteor());
  $('ev-bloom').addEventListener('click', () => world.triggerSpringSurge());
  $('ev-drought').addEventListener('click', () => world.triggerDrought());
  $('ev-iceage').addEventListener('click', () => world.triggerIceAge());

  // Sliders
  $('ctrl-sun').addEventListener('input', (e) => {
    world.sunlight = parseFloat(e.target.value);
    $('val-sun').textContent = `${world.sunlight.toFixed(2)}×`;
  });
  $('ctrl-temp').addEventListener('input', (e) => {
    world.baseTemp = parseFloat(e.target.value);
    $('val-temp').textContent = `${Math.round(world.baseTemp)}°C`;
  });
  $('ctrl-mut').addEventListener('input', (e) => {
    world.mutationRate = parseFloat(e.target.value);
    $('val-mut').textContent = world.mutationRate.toFixed(2);
  });
  $('ctrl-seasons').addEventListener('change', (e) => {
    world.cycleSeasons = e.target.checked;
  });

  // Speed & Actions
  document.querySelectorAll('.spd-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      simSpeed = parseInt(btn.dataset.speed, 10);
      document.querySelectorAll('.spd-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  $('btn-pause').addEventListener('click', () => {
    paused = !paused;
    $('btn-pause').classList.toggle('active', paused);
    $('btn-pause').textContent = paused ? '▶' : '⏸';
  });

  $('btn-reset').addEventListener('click', () => {
    world.seedInitialWorld();
    showToast('New pond ecosystem seeded');
  });

  $('btn-toggle-panel').addEventListener('click', () => {
    const p = $('control-panel');
    p.classList.toggle('collapsed');
    $('btn-toggle-panel').classList.toggle('active', !p.classList.contains('collapsed'));
  });

  $('btn-close-insp').addEventListener('click', () => {
    world.selectedId = null;
    $('inspector').classList.add('hidden');
  });

  $('btn-feed-org').addEventListener('click', () => {
    const o = world.getSelected();
    if (o) o.energy = Math.min(o.maxEnergy, o.energy + 45);
  });
  $('btn-mutate-org').addEventListener('click', () => {
    const o = world.getSelected();
    if (o) {
      o.genome = window.BIOME.Genome.mutateGenome(o.genome, 0.55);
      showToast(`Organism #${o.id} mutated!`);
    }
  });
  $('btn-infect-org').addEventListener('click', () => {
    const o = world.getSelected();
    if (o) {
      o.infected = 14;
      showToast(`Organism #${o.id} infected`);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.key === ' ') {
      e.preventDefault();
      $('btn-pause').click();
    } else if (e.key.toLowerCase() === 'r') {
      $('btn-reset').click();
    }
  });

  function updateInspector() {
    const o = world.getSelected();
    const el = $('inspector');
    if (!o) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    const g = o.genome;
    const isHunter = g.diet === 'hunter';

    $('insp-species').textContent = isHunter ? 'HUNTER' : 'GRAZER';
    $('insp-species').classList.toggle('hunter', isHunter);
    $('insp-title').textContent = `Organism #${o.id}`;
    $('insp-state').textContent = o.infected > 0 ? `Infected · ${o.state}` : o.state;

    const pct = Math.max(0, Math.min(100, (o.energy / o.maxEnergy) * 100));
    $('insp-energy-val').textContent = `${Math.round(pct)}%`;
    $('insp-energy-bar').style.width = `${pct}%`;

    $('insp-gen').textContent = String(o.gen);
    $('insp-age').textContent = `${Math.floor(o.age)}s`;
    $('insp-kids').textContent = String(o.kids);
    $('insp-kills').textContent = String(o.kills);
    $('insp-speed').textContent = Math.round(g.speed);
    $('insp-size').textContent = g.size.toFixed(1);
    $('insp-vision').textContent = Math.round(g.vision);
    $('insp-armor').textContent = `${Math.round(g.armor * 100)}%`;
    $('insp-aggr').textContent = `${Math.round(g.aggression * 100)}%`;
    $('insp-immune').textContent = `${Math.round(g.immunity * 100)}%`;

    window.BIOME.Render.drawBrain(brainCanvas, o);
  }

  let uiAccum = 0;
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) * 0.001));
    last = now;

    if (!paused) {
      for (let s = 0; s < simSpeed; s++) {
        world.step(dt);
      }
    }

    window.BIOME.Render.drawWorld(ctx, world);

    uiAccum += dt;
    if (uiAccum >= 0.16) {
      uiAccum = 0;
      const st = world.getStats();
      $('stat-plants').textContent = st.plants;
      $('stat-herbs').textContent = st.herbs;
      $('stat-preds').textContent = st.preds;
      $('stat-gen').textContent = st.maxGen;
      $('stat-sick').textContent = st.sick;
      $('season-label').textContent = `${world.getSeasonName()} · Year ${world.year} · ${Math.round(world.currentTemp)}°C`;

      $('tr-speed').textContent = st.avgSpeed.toFixed(0);
      $('tr-size').textContent = st.avgSize.toFixed(1);
      $('tr-armor').textContent = `${Math.round(st.avgArmor * 100)}%`;
      $('tr-immune').textContent = `${Math.round(st.avgImmune * 100)}%`;

      window.BIOME.Render.drawGraph(graphCanvas, world.history);
      if (world.selectedId) updateInspector();
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
