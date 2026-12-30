/**
 * BIOME — Renderer for Pond Caustics, Articulated Creatures, Population Graph & Neural Brain
 */
window.BIOME = window.BIOME || {};

window.BIOME.Render = (function () {
  'use strict';

  const SEASON_PALETTES = [
    ['#072426', '#0e3c3e'], // Spring
    ['#082930', '#124650'], // Summer
    ['#1e231c', '#363222'], // Autumn
    ['#091a2a', '#132d48'], // Winter
  ];

  function drawWorld(ctx, world) {
    const w = world.width;
    const h = world.height;
    const pal = SEASON_PALETTES[world.cycleSeasons ? world.seasonIdx : 0];

    // Water gradient shifts gently with season / drought / ice age
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, world.iceAgeTimer > 0 ? '#184266' : world.droughtTimer > 0 ? '#3d3320' : pal[1]);
    bg.addColorStop(1, world.iceAgeTimer > 0 ? '#071422' : world.droughtTimer > 0 ? '#1b160e' : pal[0]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle animated underwater sunlight caustic bands
    ctx.save();
    ctx.globalAlpha = world.iceAgeTimer > 0 ? 0.04 : 0.07;
    ctx.strokeStyle = world.droughtTimer > 0 ? '#ffd88a' : '#96ffea';
    ctx.lineWidth = 28;
    const t = world.time * 0.35;
    for (let i = 0; i < 6; i++) {
      const y = (i / 5) * h + Math.sin(t + i * 1.4) * 28;
      ctx.beginPath();
      ctx.moveTo(-40, y);
      ctx.bezierCurveTo(w * 0.33, y + Math.cos(t + i) * 44, w * 0.66, y - Math.sin(t * 0.8 + i) * 44, w + 40, y);
      ctx.stroke();
    }
    ctx.restore();

    // Nutrient clouds (decomposing organic matter)
    for (let i = 0; i < world.nutrients.length; i++) {
      const n = world.nutrients[i];
      const a = Math.min(1, n.life / 8) * 0.32;
      const g = ctx.createRadialGradient(n.x, n.y, 1, n.x, n.y, 24);
      g.addColorStop(0, `rgba(110, 235, 160, ${a})`);
      g.addColorStop(1, 'rgba(110, 235, 160, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(n.x, n.y, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Plants (glowing floating flora)
    for (let i = 0; i < world.plants.length; i++) {
      const p = world.plants[i];
      const pulse = 1 + Math.sin(world.time * 2.4 + p.phase) * 0.14;
      const r = p.r * pulse;
      ctx.fillStyle = 'rgba(94, 230, 154, 0.22)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = world.droughtTimer > 0 ? '#a8d672' : '#5ee69a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Submerged rocks (habitat walls)
    for (let i = 0; i < world.rocks.length; i++) {
      const rk = world.rocks[i];
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.arc(rk.x + 5, rk.y + 6, rk.r, 0, Math.PI * 2);
      ctx.fill();

      const rg = ctx.createRadialGradient(rk.x - rk.r * 0.3, rk.y - rk.r * 0.3, 4, rk.x, rk.y, rk.r);
      rg.addColorStop(0, '#5a6e70');
      rg.addColorStop(1, '#263438');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rk.x, rk.y, rk.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(180, 225, 220, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Selected organism vision cone & target line
    const sel = world.getSelected();
    if (sel) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 209, 102, 0.06)';
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sel.x, sel.y, sel.genome.vision, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (sel.targetPos) {
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = sel.state === 'Fleeing' ? 'rgba(255, 110, 122, 0.65)' : 'rgba(94, 230, 154, 0.65)';
        ctx.beginPath();
        ctx.moveTo(sel.x, sel.y);
        ctx.lineTo(sel.targetPos.x, sel.targetPos.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Organisms
    for (let i = 0; i < world.organisms.length; i++) {
      const o = world.organisms[i];
      const g = o.genome;
      const isSelected = o.id === world.selectedId;
      const isHunter = g.diet === 'hunter';

      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(o.angle);

      // Subtle reproduction ready halo
      if (o.energy > g.reproThreshold * 0.9) {
        ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, g.size + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Wriggling tail / flagellum
      const tailLen = g.size * (isHunter ? 1.5 : 1.25);
      const wag = Math.sin(o.tailPhase) * (g.size * 0.45);
      ctx.strokeStyle = `hsla(${g.hue}, 82%, 68%, 0.68)`;
      ctx.lineWidth = Math.max(1.5, g.size * 0.22);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-g.size * 0.75, 0);
      ctx.quadraticCurveTo(-g.size * 1.15, wag * 0.6, -g.size * 0.75 - tailLen, wag);
      ctx.stroke();

      // Body shape (sleeker if faster!)
      const stretch = 1 + (g.speed - 65) * 0.0045;
      const rx = g.size * Math.max(0.95, Math.min(1.45, stretch));
      const ry = g.size * 0.76;

      // Soft outer glow
      ctx.fillStyle = o.infected > 0
        ? 'rgba(192, 132, 252, 0.34)'
        : `hsla(${g.hue}, 85%, 60%, ${o.biteFlash > 0 ? 0.55 : 0.18})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx + 5, ry + 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Translucent main body
      ctx.fillStyle = `hsl(${g.hue}, ${isHunter ? 86 : 78}%, ${o.biteFlash > 0 ? 82 : 62}%)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Armor carapace shell ring for high-armor organisms
      if (g.armor > 0.35) {
        ctx.strokeStyle = `rgba(235, 245, 250, ${0.25 + g.armor * 0.55})`;
        ctx.lineWidth = 1.2 + g.armor * 2.0;
        ctx.stroke();
      }

      // Hunter mandibles
      if (isHunter) {
        ctx.fillStyle = '#ffd6dc';
        ctx.beginPath();
        ctx.moveTo(rx * 0.78, -ry * 0.45);
        ctx.lineTo(rx + 6, -ry * 0.18);
        ctx.lineTo(rx * 0.78, -ry * 0.1);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(rx * 0.78, ry * 0.45);
        ctx.lineTo(rx + 6, ry * 0.18);
        ctx.lineTo(rx * 0.78, ry * 0.1);
        ctx.fill();
      }

      // Cute expressive eyes looking forward
      ctx.fillStyle = '#071418';
      ctx.beginPath();
      ctx.arc(rx * 0.42, -ry * 0.34, Math.max(1.5, g.size * 0.15), 0, Math.PI * 2);
      ctx.arc(rx * 0.42, ry * 0.34, Math.max(1.5, g.size * 0.15), 0, Math.PI * 2);
      ctx.fill();

      // Selected highlight ring
      if (isSelected) {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, g.size + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // Ripples & meteor shockwaves
    for (let i = 0; i < world.effects.length; i++) {
      const ef = world.effects[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, ef.life / (ef.kind === 'shock' ? 0.9 : 0.6));
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = ef.kind === 'shock' ? 6 : 2;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawGraph(canvas, history) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (history.length < 2) return;

    const plot = (key, color, maxVal) => {
      ctx.beginPath();
      for (let i = 0; i < history.length; i++) {
        const x = (i / Math.max(1, history.length - 1)) * w;
        const y = h - 4 - Math.min(1, history[i][key] / maxVal) * (h - 10);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    };

    plot('plants', '#5ee69a', 240);
    plot('herbs', '#57d8ff', 110);
    plot('preds', '#ff6e7a', 45);
  }

  function drawBrain(canvas, org) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!org) return;

    const G = window.BIOME.Genome;
    const b = org.genome.brain;
    const xIn = 22, xHid = w * 0.5, xOut = w - 26;

    const yIn = (i) => 9 + (i / (G.INPUTS - 1)) * (h - 18);
    const yHid = (i) => 11 + (i / (G.HIDDEN - 1)) * (h - 22);
    const yOut = (i) => 24 + i * (h - 48);

    // Connections input -> hidden
    for (let i = 0; i < G.INPUTS; i++) {
      for (let j = 0; j < G.HIDDEN; j++) {
        const wt = b.w1[i * G.HIDDEN + j];
        if (Math.abs(wt) < 0.25) continue;
        ctx.strokeStyle = wt > 0 ? `rgba(94, 230, 154, ${Math.min(0.85, Math.abs(wt) * 0.35)})` : `rgba(255, 110, 122, ${Math.min(0.85, Math.abs(wt) * 0.35)})`;
        ctx.lineWidth = Math.min(2.2, Math.abs(wt) * 0.8);
        ctx.beginPath();
        ctx.moveTo(xIn, yIn(i));
        ctx.lineTo(xHid, yHid(j));
        ctx.stroke();
      }
    }

    // Connections hidden -> output
    for (let j = 0; j < G.HIDDEN; j++) {
      for (let k = 0; k < G.OUTPUTS; k++) {
        const wt = b.w2[j * G.OUTPUTS + k];
        if (Math.abs(wt) < 0.25) continue;
        ctx.strokeStyle = wt > 0 ? `rgba(94, 230, 154, ${Math.min(0.85, Math.abs(wt) * 0.35)})` : `rgba(255, 110, 122, ${Math.min(0.85, Math.abs(wt) * 0.35)})`;
        ctx.lineWidth = Math.min(2.2, Math.abs(wt) * 0.8);
        ctx.beginPath();
        ctx.moveTo(xHid, yHid(j));
        ctx.lineTo(xOut, yOut(k));
        ctx.stroke();
      }
    }

    const drawNode = (x, y, act) => {
      ctx.fillStyle = act >= 0 ? `rgba(94, 230, 154, ${0.25 + Math.min(0.75, Math.abs(act))})` : `rgba(255, 110, 122, ${0.25 + Math.min(0.75, Math.abs(act))})`;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    for (let i = 0; i < G.INPUTS; i++) drawNode(xIn, yIn(i), org.lastInputs[i] || 0);
    for (let j = 0; j < G.HIDDEN; j++) drawNode(xHid, yHid(j), org.lastHidden[j] || 0);
    for (let k = 0; k < G.OUTPUTS; k++) drawNode(xOut, yOut(k), org.lastOut[k] || 0);

    ctx.font = '500 7.5px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(210, 236, 232, 0.55)';
    ctx.fillText('turn', xOut - 4, yOut(0) + 12);
    ctx.fillText('move', xOut - 5, yOut(1) + 12);
  }

  return {
    drawWorld,
    drawGraph,
    drawBrain,
  };
})();
