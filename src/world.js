/**
 * BIOME — Ecosystem Simulation World
 * Manages plants, decomposing nutrients, rock habitats, seasons, weather events,
 * contagious disease/immunity, natural selection, predation, and reproduction.
 */
window.BIOME = window.BIOME || {};

window.BIOME.World = (function () {
  'use strict';

  const G = window.BIOME.Genome;
  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  class EcosystemWorld {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.nextId = 1;

      this.plants = [];
      this.organisms = [];
      this.nutrients = [];
      this.rocks = [];
      this.effects = []; // Shockwaves, ripples, birth rings

      // Environment parameters
      this.sunlight = 1.0;
      this.baseTemp = 20;      // °C
      this.currentTemp = 20;
      this.mutationRate = 0.18;
      this.cycleSeasons = true;

      this.time = 0;
      this.seasonIdx = 0;
      this.year = 1;
      this.droughtTimer = 0;
      this.iceAgeTimer = 0;
      this.surgeTimer = 0;

      // Population history for live graph
      this.history = [];
      this.histAccum = 0;

      this.selectedId = null;
      this.onEvent = null;

      this.seedInitialWorld();
    }

    resize(w, h) {
      this.width = Math.max(300, w);
      this.height = Math.max(240, h);
    }

    notify(msg) {
      if (this.onEvent) this.onEvent(msg);
    }

    seedInitialWorld() {
      this.nextId = 1;
      this.plants = [];
      this.organisms = [];
      this.nutrients = [];
      this.rocks = [];
      this.effects = [];
      this.history = [];
      this.time = 0;
      this.seasonIdx = 0;
      this.year = 1;
      this.droughtTimer = 0;
      this.iceAgeTimer = 0;
      this.surgeTimer = 0;
      this.selectedId = null;

      // A few organic submerged reef rocks to create interesting micro-habitats
      for (let i = 0; i < 6; i++) {
        this.rocks.push({
          x: 110 + Math.random() * (this.width - 220),
          y: 110 + Math.random() * (this.height - 220),
          r: 22 + Math.random() * 24,
        });
      }

      // Lush starting plant patches
      for (let i = 0; i < 110; i++) {
        this.spawnPlant(Math.random() * this.width, Math.random() * this.height);
      }

      // Starting grazers & hunters
      for (let i = 0; i < 28; i++) {
        this.spawnOrganism('grazer', Math.random() * this.width, Math.random() * this.height);
      }
      for (let i = 0; i < 7; i++) {
        this.spawnOrganism('hunter', Math.random() * this.width, Math.random() * this.height);
      }
    }

    _inRock(x, y, pad) {
      for (let i = 0; i < this.rocks.length; i++) {
        const rk = this.rocks[i];
        const d = Math.hypot(x - rk.x, y - rk.y);
        if (d < rk.r + (pad || 0)) return rk;
      }
      return null;
    }

    spawnPlant(x, y, energy) {
      if (this.plants.length >= 260) return;
      if (this._inRock(x, y, 6)) return;
      this.plants.push({
        x: Math.max(18, Math.min(this.width - 18, x)),
        y: Math.max(24, Math.min(this.height - 24, y)),
        energy: energy || 14 + Math.random() * 14,
        r: 3 + Math.random() * 3.5,
        phase: Math.random() * Math.PI * 2,
      });
    }

    spawnOrganism(diet, x, y, parentGenome, generation) {
      if (this.organisms.length >= 165) return null;
      const genome = parentGenome ? G.mutateGenome(parentGenome, this.mutationRate) : G.createGenome(diet);
      const energy = genome.diet === 'hunter' ? 88 : 56;
      const org = {
        id: this.nextId++,
        genome,
        x: Math.max(20, Math.min(this.width - 20, x)),
        y: Math.max(24, Math.min(this.height - 24, y)),
        angle: Math.random() * Math.PI * 2,
        speed: 0,
        energy,
        maxEnergy: genome.diet === 'hunter' ? 195 : 145,
        age: 0,
        gen: generation || 1,
        kids: 0,
        kills: 0,
        infected: 0, // >0 remaining infection timer
        state: 'Foraging',
        tailPhase: Math.random() * Math.PI * 2,
        lastInputs: [0, 0, 0, 0, 0.5, 0],
        lastHidden: new Float32Array(G.HIDDEN),
        lastOut: [0, 0],
        targetPos: null,
        biteFlash: 0,
      };
      this.organisms.push(org);
      this.effects.push({ kind: 'ripple', x: org.x, y: org.y, r: genome.size * 0.6, maxR: genome.size * 2.6, life: 0.45, color: org.genome.diet === 'hunter' ? '#ff6e7a' : '#57d8ff' });
      return org;
    }

    spawnRock(x, y) {
      if (this.rocks.length >= 38) this.rocks.shift();
      this.rocks.push({ x, y, r: 22 + Math.random() * 14 });
      this.effects.push({ kind: 'ripple', x, y, r: 10, maxR: 48, life: 0.4, color: '#9eb8b8' });
    }

    triggerBloom(x, y) {
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * 68;
        this.spawnPlant(x + Math.cos(a) * d, y + Math.sin(a) * d, 22);
      }
      this.effects.push({ kind: 'ripple', x, y, r: 12, maxR: 92, life: 0.6, color: '#5ee69a' });
    }

    triggerPlagueAt(x, y) {
      let count = 0;
      for (let i = 0; i < this.organisms.length; i++) {
        const o = this.organisms[i];
        if (Math.hypot(o.x - x, o.y - y) < 110) {
          o.infected = 14 * (1 - o.genome.immunity * 0.65);
          count++;
        }
      }
      this.effects.push({ kind: 'ripple', x, y, r: 10, maxR: 120, life: 0.7, color: '#c084fc' });
      if (count > 0) this.notify(`Plague outbreak (${count} infected)`);
    }

    triggerMeteor() {
      const mx = 140 + Math.random() * (this.width - 280);
      const my = 120 + Math.random() * (this.height - 240);
      const blastR = 170;

      for (let i = this.organisms.length - 1; i >= 0; i--) {
        const o = this.organisms[i];
        const d = Math.hypot(o.x - mx, o.y - my);
        if (d < blastR * 0.62) {
          this.nutrients.push({ x: o.x, y: o.y, amount: 26, life: 12 });
          this.organisms.splice(i, 1);
        } else if (d < blastR * 1.35) {
          const push = (1 - d / (blastR * 1.35)) * 120;
          const a = Math.atan2(o.y - my, o.x - mx);
          o.x += Math.cos(a) * push;
          o.y += Math.sin(a) * push;
          o.energy -= 22;
        }
      }
      for (let i = this.plants.length - 1; i >= 0; i--) {
        if (Math.hypot(this.plants[i].x - mx, this.plants[i].y - my) < blastR * 0.75) {
          this.plants.splice(i, 1);
        }
      }
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * 110;
        this.nutrients.push({ x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d, amount: 24, life: 14 });
      }
      this.effects.push({ kind: 'shock', x: mx, y: my, r: 10, maxR: blastR * 1.5, life: 0.9, color: '#ff9e4a' });
      this.notify('Meteor impact! Fertile crater left behind');
    }

    triggerSpringSurge() {
      this.surgeTimer = 10;
      for (let i = 0; i < 36; i++) {
        this.spawnPlant(Math.random() * this.width, Math.random() * this.height, 24);
      }
      this.notify('Spring surge — rapid plant bloom!');
    }

    triggerDrought() {
      this.droughtTimer = 10;
      this.notify('Drought — plant growth plummets');
    }

    triggerIceAge() {
      this.iceAgeTimer = 11;
      this.notify('Ice Age — cold favours larger, armored bodies');
    }

    getSeasonName() {
      return SEASONS[this.seasonIdx];
    }

    findOrganismAt(x, y) {
      let best = null;
      let bestD = 26;
      for (let i = 0; i < this.organisms.length; i++) {
        const o = this.organisms[i];
        const d = Math.hypot(o.x - x, o.y - y);
        if (d < Math.max(bestD, o.genome.size + 10)) {
          best = o;
          bestD = d;
        }
      }
      return best;
    }

    getSelected() {
      if (!this.selectedId) return null;
      return this.organisms.find((o) => o.id === this.selectedId) || null;
    }

    step(dt) {
      this.time += dt;

      // Season cycle (every 26s = 1 season)
      if (this.cycleSeasons) {
        const seasonTime = this.time / 26;
        const newIdx = Math.floor(seasonTime) % 4;
        if (newIdx !== this.seasonIdx) {
          this.seasonIdx = newIdx;
          if (newIdx === 0) this.year++;
          this.notify(`${SEASONS[newIdx]} has arrived`);
        }
      }

      if (this.droughtTimer > 0) this.droughtTimer -= dt;
      if (this.iceAgeTimer > 0) this.iceAgeTimer -= dt;
      if (this.surgeTimer > 0) this.surgeTimer -= dt;

      // Effective temperature & growth multiplier
      const seasonOffsets = [0, 7, -2, -13];
      const seasonTemp = this.cycleSeasons ? seasonOffsets[this.seasonIdx] : 0;
      const eventTemp = (this.droughtTimer > 0 ? 11 : 0) + (this.iceAgeTimer > 0 ? -18 : 0);
      this.currentTemp = this.baseTemp + seasonTemp + eventTemp;

      const seasonGrowth = [1.28, 1.05, 0.72, 0.34][this.cycleSeasons ? this.seasonIdx : 0];
      const eventGrowth = (this.droughtTimer > 0 ? 0.25 : 1) * (this.iceAgeTimer > 0 ? 0.32 : 1) * (this.surgeTimer > 0 ? 2.2 : 1);
      const plantRate = Math.max(0.12, this.sunlight * seasonGrowth * eventGrowth);

      // Ambient plant growth
      if (this.plants.length < 220 && Math.random() < dt * 7.5 * plantRate) {
        if (this.plants.length > 0 && Math.random() < 0.72) {
          const p = this.plants[Math.floor(Math.random() * this.plants.length)];
          const a = Math.random() * Math.PI * 2;
          const d = 14 + Math.random() * 44;
          this.spawnPlant(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
        } else {
          this.spawnPlant(Math.random() * this.width, Math.random() * this.height);
        }
      }

      // Nutrients decompose into blooming plants
      for (let i = this.nutrients.length - 1; i >= 0; i--) {
        const n = this.nutrients[i];
        n.life -= dt;
        if (Math.random() < dt * 0.55 * plantRate) {
          this.spawnPlant(n.x + (Math.random() - 0.5) * 32, n.y + (Math.random() - 0.5) * 32, 20);
        }
        if (n.life <= 0) this.nutrients.splice(i, 1);
      }

      // Cold/Heat stress penalty
      const tempStress = this.currentTemp < 4 ? (4 - this.currentTemp) * 0.045 : this.currentTemp > 31 ? (this.currentTemp - 31) * 0.05 : 0;

      // Update organisms
      for (let i = this.organisms.length - 1; i >= 0; i--) {
        const o = this.organisms[i];
        const g = o.genome;
        o.age += dt;
        if (o.biteFlash > 0) o.biteFlash -= dt;

        // 1. Sensory scan
        let foodTarget = null;
        let foodDist = g.vision;
        let threatTarget = null;
        let threatDist = g.vision;
        let flockX = 0, flockY = 0, flockCount = 0;

        if (g.diet === 'grazer') {
          for (let j = 0; j < this.plants.length; j++) {
            const p = this.plants[j];
            const d = Math.hypot(p.x - o.x, p.y - o.y);
            if (d < foodDist) {
              foodDist = d;
              foodTarget = p;
            }
          }
          for (let j = 0; j < this.organisms.length; j++) {
            const other = this.organisms[j];
            if (other === o) continue;
            const d = Math.hypot(other.x - o.x, other.y - o.y);
            if (d > g.vision) continue;
            if (other.genome.diet === 'hunter') {
              if (d < threatDist) {
                threatDist = d;
                threatTarget = other;
              }
            } else if (g.social > 0.15 && d < 75) {
              flockX += other.x;
              flockY += other.y;
              flockCount++;
            }
          }
        } else {
          // Hunter seeks grazers (or weaker smaller hunters if starving!)
          for (let j = 0; j < this.organisms.length; j++) {
            const other = this.organisms[j];
            if (other === o) continue;
            const d = Math.hypot(other.x - o.x, other.y - o.y);
            if (d > g.vision) continue;
            if (other.genome.diet === 'grazer' || (o.energy < 42 && other.genome.size < g.size * 0.85)) {
              if (d < foodDist) {
                foodDist = d;
                foodTarget = other;
              }
            }
          }
        }

        // Contagious disease transmission on close contact
        if (o.infected > 0) {
          o.infected -= dt;
          for (let j = 0; j < this.organisms.length; j++) {
            const other = this.organisms[j];
            if (other === o || other.infected > 0) continue;
            if (Math.hypot(other.x - o.x, other.y - o.y) < g.size + other.genome.size + 14) {
              if (Math.random() < dt * (1.2 - other.genome.immunity * 0.95)) {
                other.infected = 12 * (1 - other.genome.immunity * 0.6);
              }
            }
          }
        }

        // Wall / edge lookahead
        const lookX = o.x + Math.cos(o.angle) * 38;
        const lookY = o.y + Math.sin(o.angle) * 38;
        const nearEdge = lookX < 28 || lookX > this.width - 28 || lookY < 32 || lookY > this.height - 32 || Boolean(this._inRock(lookX, lookY, g.size + 8));

        const foodAngle = foodTarget ? wrapAngle(Math.atan2(foodTarget.y - o.y, foodTarget.x - o.x) - o.angle) / Math.PI : 0;
        const foodProx = foodTarget ? Math.max(0, 1 - foodDist / g.vision) : 0;
        const threatAngle = threatTarget ? wrapAngle(Math.atan2(threatTarget.y - o.y, threatTarget.x - o.x) - o.angle) / Math.PI : 0;
        const threatProx = threatTarget ? Math.max(0, 1 - threatDist / g.vision) : 0;

        const inputs = [
          foodAngle,
          foodProx,
          threatAngle,
          threatProx,
          Math.min(1, o.energy / o.maxEnergy),
          nearEdge ? 1 : 0,
        ];
        const brainRes = G.think(g.brain, inputs);
        o.lastInputs = inputs;
        o.lastHidden = brainRes.hidden;
        o.lastOut = brainRes.out;

        // Current behavior label
        if (threatTarget && threatDist < g.vision * 0.85) o.state = 'Fleeing';
        else if (foodTarget && g.diet === 'hunter') o.state = 'Hunting';
        else if (foodTarget) o.state = 'Foraging';
        else if (o.energy > g.reproThreshold * 0.92) o.state = 'Ready to Split';
        else o.state = 'Wandering';
        o.targetPos = threatTarget ? { x: threatTarget.x, y: threatTarget.y } : foodTarget ? { x: foodTarget.x, y: foodTarget.y } : null;

        // Steering + gentle schooling cohesion for social grazers
        let turn = brainRes.out[0] * 3.8;
        if (flockCount > 0 && !threatTarget) {
          const fx = flockX / flockCount - o.x;
          const fy = flockY / flockCount - o.y;
          const fAng = wrapAngle(Math.atan2(fy, fx) - o.angle);
          turn += fAng * g.social * 0.55;
        }
        if (nearEdge) {
          // Gentle steering away from border/rocks
          const centerA = wrapAngle(Math.atan2(this.height * 0.5 - o.y, this.width * 0.5 - o.x) - o.angle);
          turn += Math.sign(centerA || 1) * 3.6;
        }

        o.angle = wrapAngle(o.angle + turn * dt);
        const thrust = Math.max(0.22, (brainRes.out[1] * 0.5 + 0.58));
        o.speed = g.speed * thrust * (o.infected > 0 ? 0.72 : 1.0);
        o.x += Math.cos(o.angle) * o.speed * dt;
        o.y += Math.sin(o.angle) * o.speed * dt;
        o.tailPhase += dt * (4 + o.speed * 0.14);

        // Clamp bounds & push smoothly outside rocks
        o.x = Math.max(16, Math.min(this.width - 16, o.x));
        o.y = Math.max(20, Math.min(this.height - 20, o.y));
        const hitRock = this._inRock(o.x, o.y, g.size);
        if (hitRock) {
          const a = Math.atan2(o.y - hitRock.y, o.x - hitRock.x);
          o.x = hitRock.x + Math.cos(a) * (hitRock.r + g.size + 1);
          o.y = hitRock.y + Math.sin(a) * (hitRock.r + g.size + 1);
          o.angle = a;
        }

        // 2. Feeding
        if (g.diet === 'grazer') {
          for (let j = this.plants.length - 1; j >= 0; j--) {
            const p = this.plants[j];
            if (Math.hypot(p.x - o.x, p.y - o.y) < g.size + p.r + 3) {
              o.energy = Math.min(o.maxEnergy, o.energy + p.energy * 1.35);
              this.plants.splice(j, 1);
              o.biteFlash = 0.22;
              break;
            }
          }
        } else {
          for (let j = this.organisms.length - 1; j >= 0; j--) {
            const prey = this.organisms[j];
            if (prey === o) continue;
            if (prey.genome.diet === 'hunter' && prey.genome.size >= g.size * 0.85) continue;
            if (Math.hypot(prey.x - o.x, prey.y - o.y) < g.size + prey.genome.size) {
              // Armor reduces predation success!
              const killChance = Math.max(0.28, 1 - prey.genome.armor * 0.65);
              if (Math.random() < killChance) {
                o.energy = Math.min(o.maxEnergy, o.energy + 68 + prey.energy * 0.35);
                o.kills++;
                o.biteFlash = 0.28;
                this.nutrients.push({ x: prey.x, y: prey.y, amount: 18, life: 9 });
                this.effects.push({ kind: 'ripple', x: prey.x, y: prey.y, r: 4, maxR: 28, life: 0.35, color: '#ff6e7a' });
                if (this.selectedId === prey.id) this.selectedId = null;
                this.organisms.splice(j, 1);
                if (j < i) i--;
              } else {
                // Armored bounce!
                const pushA = Math.atan2(prey.y - o.y, prey.x - o.x);
                prey.x += Math.cos(pushA) * 14;
                prey.y += Math.sin(pushA) * 14;
              }
              break;
            }
          }
        }

        // 3. Metabolism cost (larger, faster, armored, smarter bodies cost more energy)
        const baseCost = g.diet === 'hunter' ? 2.45 : 1.75;
        const speedCost = Math.pow(o.speed / 80, 1.35) * 1.15;
        const sizeCost = (g.size / 10) * 0.7;
        const armorCost = g.armor * 0.8;
        const sickCost = o.infected > 0 ? 3.2 * (1 - g.immunity * 0.65) : 0;
        const coldMitigation = this.currentTemp < 4 ? Math.max(0.35, 1 - (g.size / 22) - g.armor * 0.3) : 1;

        o.energy -= (baseCost + speedCost + sizeCost + armorCost + sickCost + tempStress * coldMitigation) * dt;

        // 4. Reproduction
        if (o.energy >= g.reproThreshold && this.organisms.length < 160 && o.age > 5) {
          o.energy *= 0.48;
          o.kids++;
          const offA = o.angle + Math.PI + (Math.random() - 0.5) * 0.8;
          const child = this.spawnOrganism(
            g.diet,
            o.x + Math.cos(offA) * (g.size + 10),
            o.y + Math.sin(offA) * (g.size + 10),
            g,
            o.gen + 1
          );
          if (child) {
            child.energy = Math.max(36, o.energy * 0.92);
          }
        }

        // 5. Death & nutrient recycling
        const maxAge = g.diet === 'hunter' ? 145 : 115;
        if (o.energy <= 0 || o.age > maxAge) {
          this.nutrients.push({ x: o.x, y: o.y, amount: 20, life: 10 });
          if (this.selectedId === o.id) this.selectedId = null;
          this.organisms.splice(i, 1);
        }
      }

      // Effects update
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const ef = this.effects[i];
        ef.life -= dt;
        ef.r += (ef.maxR - ef.r) * Math.min(1, dt * 6);
        if (ef.life <= 0) this.effects.splice(i, 1);
      }

      // Record population graph every 0.8s
      this.histAccum += dt;
      if (this.histAccum >= 0.8) {
        this.histAccum = 0;
        const stats = this.getStats();
        this.history.push(stats);
        if (this.history.length > 140) this.history.shift();
      }
    }

    getStats() {
      let herbs = 0, preds = 0, maxGen = 1, sick = 0;
      let sumSpeed = 0, sumSize = 0, sumArmor = 0, sumImmune = 0;
      for (let i = 0; i < this.organisms.length; i++) {
        const o = this.organisms[i];
        if (o.genome.diet === 'hunter') preds++;
        else herbs++;
        if (o.gen > maxGen) maxGen = o.gen;
        if (o.infected > 0) sick++;
        sumSpeed += o.genome.speed;
        sumSize += o.genome.size;
        sumArmor += o.genome.armor;
        sumImmune += o.genome.immunity;
      }
      const n = Math.max(1, this.organisms.length);
      return {
        plants: this.plants.length,
        herbs,
        preds,
        maxGen,
        sick,
        avgSpeed: this.organisms.length ? sumSpeed / n : 0,
        avgSize: this.organisms.length ? sumSize / n : 0,
        avgArmor: this.organisms.length ? sumArmor / n : 0,
        avgImmune: this.organisms.length ? sumImmune / n : 0,
      };
    }
  }

  return { EcosystemWorld };
})();
