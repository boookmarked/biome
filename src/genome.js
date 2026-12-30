/**
 * BIOME — Evolvable Genome & Tiny Feed-Forward Neural Brain
 * Inputs (6): [foodAngle, foodProx, threatAngle, threatProx, energy, wallAhead]
 * Hidden (5): tanh
 * Outputs (2): [turnTorque, thrust]
 */
window.BIOME = window.BIOME || {};

window.BIOME.Genome = (function () {
  'use strict';

  function clamp(x, min, max) {
    return x < min ? min : x > max ? max : x;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function randNormal() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  const INPUTS = 6;
  const HIDDEN = 5;
  const OUTPUTS = 2;

  function createBrain(isHunter) {
    const w1 = new Float32Array(INPUTS * HIDDEN);
    const b1 = new Float32Array(HIDDEN);
    const w2 = new Float32Array(HIDDEN * OUTPUTS);
    const b2 = new Float32Array(OUTPUTS);

    for (let i = 0; i < w1.length; i++) w1[i] = randNormal() * 0.55;
    for (let i = 0; i < b1.length; i++) b1[i] = randNormal() * 0.25;
    for (let i = 0; i < w2.length; i++) w2[i] = randNormal() * 0.55;
    for (let i = 0; i < b2.length; i++) b2[i] = randNormal() * 0.2;

    // Gentle viable starting instincts so generation 1 doesn't spin aimlessly;
    // evolution freely reshapes or overrides every weight from here!
    // Hidden 0 -> steer toward food, Hidden 1 -> steer away from threat, Hidden 2 -> wall avoid
    w1[0 * HIDDEN + 0] = 1.65;
    w1[1 * HIDDEN + 0] = 0.35;
    w2[0 * OUTPUTS + 0] = 1.45;
    w2[0 * OUTPUTS + 1] = 0.35;

    w1[2 * HIDDEN + 1] = -1.75; // Turn away from threat angle
    w1[3 * HIDDEN + 1] = isHunter ? -0.15 : 0.85;
    w2[1 * OUTPUTS + 0] = isHunter ? 0.1 : 1.55;
    w2[1 * OUTPUTS + 1] = isHunter ? 0.2 : 0.9;

    w1[5 * HIDDEN + 2] = 1.4;
    w2[2 * OUTPUTS + 0] = 1.1;
    w2[2 * OUTPUTS + 1] = -0.35;

    b2[1] = 0.58; // Baseline cruising thrust
    return { w1, b1, w2, b2 };
  }

  function createGenome(diet) {
    const isHunter = diet === 'hunter';
    return {
      diet, // 'grazer' | 'hunter'
      size: isHunter ? randRange(10.5, 14.5) : randRange(7.5, 11.8),
      speed: isHunter ? randRange(72, 108) : randRange(54, 96),
      vision: isHunter ? randRange(135, 200) : randRange(95, 155),
      armor: isHunter ? randRange(0.15, 0.45) : randRange(0.05, 0.42),
      aggression: isHunter ? randRange(0.72, 0.98) : randRange(0.02, 0.28),
      social: isHunter ? randRange(0.0, 0.45) : randRange(0.15, 0.72),
      immunity: randRange(0.12, 0.55),
      reproThreshold: isHunter ? randRange(115, 145) : randRange(76, 106),
      hue: isHunter ? randRange(342, 372) % 360 : randRange(168, 214),
      brain: createBrain(isHunter),
    };
  }

  function mutateGenome(parent, rate) {
    const m = (val, spread, min, max) => {
      if (Math.random() > rate * 1.4) return val;
      return clamp(val + randNormal() * spread, min, max);
    };

    const g = {
      diet: parent.diet,
      size: m(parent.size, 1.0, 5.5, 19.5),
      speed: m(parent.speed, 9.0, 34, 150),
      vision: m(parent.vision, 16, 55, 260),
      armor: m(parent.armor, 0.08, 0.0, 0.92),
      aggression: m(parent.aggression, 0.08, 0.0, 1.0),
      social: m(parent.social, 0.1, 0.0, 1.0),
      immunity: m(parent.immunity, 0.09, 0.02, 0.98),
      reproThreshold: m(parent.reproThreshold, 8.0, 56, 180),
      hue: (parent.hue + (Math.random() < rate * 1.6 ? randNormal() * 14 : 0) + 360) % 360,
      brain: {
        w1: new Float32Array(parent.brain.w1),
        b1: new Float32Array(parent.brain.b1),
        w2: new Float32Array(parent.brain.w2),
        b2: new Float32Array(parent.brain.b2),
      },
    };

    // Speciation twist: tiny chance a very aggressive grazer evolves into a hunter!
    if (g.diet === 'grazer' && g.aggression > 0.72 && Math.random() < 0.08) {
      g.diet = 'hunter';
      g.hue = (352 + Math.random() * 18) % 360;
    }

    const mutArr = (arr, spread) => {
      for (let i = 0; i < arr.length; i++) {
        if (Math.random() < rate) {
          arr[i] = clamp(arr[i] + randNormal() * spread, -3.2, 3.2);
        }
      }
    };
    mutArr(g.brain.w1, 0.35);
    mutArr(g.brain.b1, 0.22);
    mutArr(g.brain.w2, 0.35);
    mutArr(g.brain.b2, 0.22);

    return g;
  }

  function think(brain, inputs) {
    const hidden = new Float32Array(HIDDEN);
    for (let h = 0; h < HIDDEN; h++) {
      let sum = brain.b1[h];
      for (let i = 0; i < INPUTS; i++) {
        sum += inputs[i] * brain.w1[i * HIDDEN + h];
      }
      hidden[h] = Math.tanh(sum);
    }

    const out = [0, 0];
    for (let o = 0; o < OUTPUTS; o++) {
      let sum = brain.b2[o];
      for (let h = 0; h < HIDDEN; h++) {
        sum += hidden[h] * brain.w2[h * OUTPUTS + o];
      }
      out[o] = Math.tanh(sum);
    }

    return { hidden, out };
  }

  return {
    INPUTS,
    HIDDEN,
    OUTPUTS,
    createGenome,
    mutateGenome,
    think,
  };
})();
