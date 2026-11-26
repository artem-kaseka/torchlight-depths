// TORCHLIGHT DEPTHS — Procedural Web Audio Synthesizer & Offline Renderer
// Synthesizes stone-dungeon reverb, crackling torch fire, ominous dungeon drone,
// distant echoing water drips, footsteps, 3-hit combo sword swings, punchy hits,
// monster rattles/squeals/squelches, Crypt Warden ground-slam & shatter, chests,
// coins, potions, key chimes, door unlock bolts, traps, and stairs descent.
// Also exports renderOfflineAudio(events, durationSec, options) using native
// OfflineAudioContext so demo video soundtracks match live Web Audio bit-for-bit.

function createLocalRng(seed = 0x544c4155) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createNoiseBuffer(ctx, rand) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * 2));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = rand() * 2 - 1;
  }
  return buf;
}

// Short stereo vaulted-stone dungeon impulse response (~1.05s) with early reflections
function createDungeonReverbBuffer(ctx, rand) {
  const sr = ctx.sampleRate;
  const duration = 1.05;
  const len = Math.max(1, Math.floor(sr * duration));
  const buf = ctx.createBuffer(2, len, sr);
  const earlyTaps = [
    { ms: 13, gL: 0.42, gR: 0.24 },
    { ms: 27, gL: 0.22, gR: 0.38 },
    { ms: 46, gL: 0.28, gR: 0.19 },
    { ms: 69, gL: 0.16, gR: 0.25 },
    { ms: 96, gL: 0.14, gR: 0.12 },
  ];

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      // Exponential tail with progressive high-frequency damping (stone absorbs highs)
      const env = Math.exp(-t * 4.4);
      const raw = (rand() * 2 - 1) * env;
      const alpha = Math.max(0.08, 0.36 * Math.exp(-t * 1.4));
      lp = lp + alpha * (raw - lp);
      out[i] = lp * 0.55;
    }
    for (const tap of earlyTaps) {
      const idx = Math.floor((tap.ms / 1000) * sr);
      if (idx < len) {
        out[idx] += (ch === 0 ? tap.gL : tap.gR) * (0.85 + rand() * 0.3);
      }
    }
  }
  return buf;
}

function buildSynthGraph(ctx, { rand, masterVolume = 0.78 }) {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -13;
  compressor.knee.value = 16;
  compressor.ratio.value = 4.5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.14;

  const masterGain = ctx.createGain();
  masterGain.gain.value = masterVolume;

  const dryBus = ctx.createGain();
  dryBus.gain.value = 0.88;

  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 0.30;

  const convolver = ctx.createConvolver();
  convolver.buffer = createDungeonReverbBuffer(ctx, rand);

  const reverbFilter = ctx.createBiquadFilter();
  reverbFilter.type = 'lowpass';
  reverbFilter.frequency.value = 2600;

  dryBus.connect(masterGain);
  reverbSend.connect(convolver);
  convolver.connect(reverbFilter);
  reverbFilter.connect(masterGain);

  masterGain.connect(compressor);
  compressor.connect(ctx.destination);

  const noiseBuffer = createNoiseBuffer(ctx, rand);

  function routeVoice(node, { pan = 0, reverb = 0.5 } = {}) {
    let tail = node;
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(panner);
      tail = panner;
    }
    tail.connect(dryBus);
    if (reverb > 0.01) {
      if (reverb >= 0.99) {
        tail.connect(reverbSend);
      } else {
        const sendG = ctx.createGain();
        sendG.gain.value = reverb;
        tail.connect(sendG);
        sendG.connect(reverbSend);
      }
    }
  }

  function playNoiseBurst({
    time = ctx.currentTime,
    duration = 0.08,
    filterType = 'bandpass',
    freq = 800,
    freqEnd = null,
    q = 1.2,
    gain = 0.12,
    attack = 0.004,
    pan = 0,
    reverb = 0.45,
  }) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const offset = rand() * 1.4;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(20, freq), time);
    if (freqEnd !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), time + duration);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gain, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    src.connect(filter);
    filter.connect(g);
    routeVoice(g, { pan, reverb });

    src.start(time, offset, duration + 0.02);
    src.stop(time + duration + 0.03);
  }

  function playTone({
    time = ctx.currentTime,
    duration = 0.12,
    type = 'sine',
    freq = 440,
    freqEnd = null,
    gain = 0.12,
    attack = 0.004,
    filterFreq = null,
    pan = 0,
    reverb = 0.45,
  }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(18, freq), time);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(18, freqEnd), time + duration);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gain, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    if (filterFreq !== null) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    routeVoice(g, { pan, reverb });

    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  function scheduleTorchCrackle(atTime, intensity = 1.0) {
    const freq = 2400 + rand() * 3200;
    const dur = 0.009 + rand() * 0.020;
    const vol = (0.016 + rand() * 0.028) * Math.max(0.5, intensity);
    const pan = (rand() - 0.5) * 0.42;
    playNoiseBurst({
      time: atTime,
      duration: dur,
      filterType: 'highpass',
      freq,
      q: 1.6,
      gain: vol,
      attack: 0.001,
      pan,
      reverb: 0.25,
    });
  }

  function scheduleWaterDrip(atTime) {
    const base = 780 + rand() * 520;
    const pan = (rand() - 0.5) * 1.1;
    playTone({
      time: atTime,
      duration: 0.055,
      type: 'sine',
      freq: base,
      freqEnd: base * 1.55,
      gain: 0.022 + rand() * 0.016,
      attack: 0.002,
      pan,
      reverb: 0.95,
    });
  }

  function startAmbienceAt(startTime, stopTime = null) {
    const nodes = [];

    // 1. Warm crackling torch fire bed (filtered noise + gentle flicker LFO)
    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = noiseBuffer;
    fireSrc.loop = true;

    const torchFilter = ctx.createBiquadFilter();
    torchFilter.type = 'bandpass';
    torchFilter.frequency.value = 270;
    torchFilter.Q.value = 0.82;

    const fireLfo = ctx.createOscillator();
    fireLfo.type = 'sine';
    fireLfo.frequency.value = 2.9;
    const fireLfoGain = ctx.createGain();
    fireLfoGain.gain.value = 62;
    fireLfo.connect(fireLfoGain);
    fireLfoGain.connect(torchFilter.frequency);

    const torchGain = ctx.createGain();
    torchGain.gain.setValueAtTime(0.0001, startTime);
    torchGain.gain.linearRampToValueAtTime(0.058, startTime + 0.55);

    fireSrc.connect(torchFilter);
    torchFilter.connect(torchGain);
    routeVoice(torchGain, { pan: -0.06, reverb: 0.22 });

    fireSrc.start(startTime);
    fireLfo.start(startTime);
    if (stopTime !== null) {
      fireSrc.stop(stopTime);
      fireLfo.stop(stopTime);
    }

    // 2. Ominous vaulted dungeon drone (detuned A1 + E2 fifth + sub harmonic + hollow stone draft)
    const droneLowpass = ctx.createBiquadFilter();
    droneLowpass.type = 'lowpass';
    droneLowpass.frequency.value = 148;
    droneLowpass.Q.value = 1.5;

    const droneLfo = ctx.createOscillator();
    droneLfo.type = 'sine';
    droneLfo.frequency.value = 0.09;
    const droneLfoGain = ctx.createGain();
    droneLfoGain.gain.value = 42;
    droneLfo.connect(droneLfoGain);
    droneLfoGain.connect(droneLowpass.frequency);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = 55.0; // A1

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 82.41; // E2

    const oscC = ctx.createOscillator();
    oscC.type = 'sine';
    oscC.frequency.value = 54.68; // slow dark beat

    const oscD = ctx.createOscillator();
    oscD.type = 'sine';
    oscD.frequency.value = 110.18; // subtle A2 shimmer

    const oscDGain = ctx.createGain();
    oscDGain.gain.value = 0.22;

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, startTime);
    droneGain.gain.linearRampToValueAtTime(0.052, startTime + 0.9);

    oscA.connect(droneLowpass);
    oscB.connect(droneLowpass);
    oscC.connect(droneLowpass);
    oscD.connect(oscDGain);
    oscDGain.connect(droneLowpass);
    droneLowpass.connect(droneGain);
    routeVoice(droneGain, { pan: 0, reverb: 0.55 });

    // Subtle cold draft wind resonance
    const draftSrc = ctx.createBufferSource();
    draftSrc.buffer = noiseBuffer;
    draftSrc.loop = true;
    const draftFilter = ctx.createBiquadFilter();
    draftFilter.type = 'bandpass';
    draftFilter.frequency.value = 340;
    draftFilter.Q.value = 4.2;
    const draftLfo = ctx.createOscillator();
    draftLfo.type = 'sine';
    draftLfo.frequency.value = 0.14;
    const draftLfoGain = ctx.createGain();
    draftLfoGain.gain.value = 95;
    draftLfo.connect(draftLfoGain);
    draftLfoGain.connect(draftFilter.frequency);
    const draftGain = ctx.createGain();
    draftGain.gain.setValueAtTime(0.0001, startTime);
    draftGain.gain.linearRampToValueAtTime(0.016, startTime + 0.8);
    draftSrc.connect(draftFilter);
    draftFilter.connect(draftGain);
    routeVoice(draftGain, { pan: 0.12, reverb: 0.85 });

    oscA.start(startTime);
    oscB.start(startTime);
    oscC.start(startTime);
    oscD.start(startTime);
    droneLfo.start(startTime);
    draftSrc.start(startTime);
    draftLfo.start(startTime);

    if (stopTime !== null) {
      oscA.stop(stopTime);
      oscB.stop(stopTime);
      oscC.stop(stopTime);
      oscD.stop(stopTime);
      droneLfo.stop(stopTime);
      draftSrc.stop(stopTime);
      draftLfo.stop(stopTime);
    }

    nodes.push(fireSrc, fireLfo, oscA, oscB, oscC, oscD, droneLfo, draftSrc, draftLfo);
    return { nodes, torchGain, droneGain };
  }

  function scheduleSound(name, opts = {}, atTime = ctx.currentTime) {
    const now = atTime;
    const jitter = 0.92 + rand() * 0.16;
    const pan = typeof opts.pan === 'number' ? opts.pan : (rand() - 0.5) * 0.24;

    switch (name) {
      case 'footstep': {
        const heavy = !!(opts && opts.heavy);
        if (heavy) {
          // Heavy Crypt Warden iron-boot stone stomp
          playTone({
            time: now,
            duration: 0.13,
            type: 'sine',
            freq: 82 * jitter,
            freqEnd: 32,
            gain: 0.15,
            attack: 0.003,
            pan,
            reverb: 0.65,
          });
          playNoiseBurst({
            time: now,
            duration: 0.09,
            filterType: 'lowpass',
            freq: 380,
            freqEnd: 110,
            q: 1.4,
            gain: 0.11,
            attack: 0.004,
            pan,
            reverb: 0.6,
          });
        } else {
          playNoiseBurst({
            time: now,
            duration: 0.044,
            filterType: 'bandpass',
            freq: 520 + rand() * 340,
            freqEnd: 240,
            q: 2.1,
            gain: 0.048,
            attack: 0.003,
            pan,
            reverb: 0.55,
          });
          playTone({
            time: now,
            duration: 0.05,
            type: 'sine',
            freq: 115 * jitter,
            freqEnd: 50,
            gain: 0.048,
            attack: 0.002,
            pan,
            reverb: 0.45,
          });
        }
        break;
      }

      case 'swordSwing': {
        const heavy = !!(opts && (opts.heavy || opts.comboStep === 2 || opts.isBoss));
        const isBoss = !!(opts && opts.isBoss);
        playNoiseBurst({
          time: now,
          duration: heavy ? 0.18 : 0.13,
          filterType: 'bandpass',
          freq: (isBoss ? 920 : heavy ? 1240 : 1520) * jitter,
          freqEnd: isBoss ? 170 : 280,
          q: heavy ? 1.5 : 1.9,
          gain: heavy ? 0.21 : 0.16,
          attack: 0.012,
          pan,
          reverb: 0.5,
        });
        playTone({
          time: now + 0.01,
          duration: heavy ? 0.13 : 0.09,
          type: 'triangle',
          freq: (isBoss ? 340 : heavy ? 460 : 560) * jitter,
          freqEnd: isBoss ? 110 : 195,
          gain: heavy ? 0.085 : 0.058,
          attack: 0.006,
          pan,
          reverb: 0.45,
        });
        if (heavy) {
          // Faint steel harmonic glint on heavy overhead cleave / boss cleave
          playTone({
            time: now + 0.018,
            duration: 0.11,
            type: 'sine',
            freq: 1420 * jitter,
            freqEnd: 740,
            gain: 0.036,
            attack: 0.004,
            pan,
            reverb: 0.65,
          });
        }
        break;
      }

      case 'hit': {
        const isBoss = !!(opts && opts.isBoss);
        const heavy = !!(opts && opts.heavy);
        const boost = (isBoss ? 1.15 : 1.0) * (heavy ? 1.18 : 1.0);
        playTone({
          time: now,
          duration: heavy ? 0.125 : 0.095,
          type: 'sine',
          freq: (isBoss ? 148 : 178) * jitter,
          freqEnd: 42,
          gain: Math.min(0.32, 0.24 * boost),
          attack: 0.002,
          pan,
          reverb: 0.5,
        });
        playNoiseBurst({
          time: now,
          duration: heavy ? 0.095 : 0.075,
          filterType: 'bandpass',
          freq: 950 * jitter,
          freqEnd: 310,
          q: 1.1,
          gain: Math.min(0.25, 0.19 * boost),
          attack: 0.002,
          pan,
          reverb: 0.55,
        });
        playTone({
          time: now,
          duration: 0.038,
          type: 'triangle',
          freq: (isBoss ? 1680 : 2180) * jitter,
          freqEnd: 720,
          gain: Math.min(0.11, 0.08 * boost),
          attack: 0.001,
          pan,
          reverb: 0.6,
        });
        break;
      }

      case 'bossSlam': {
        // Thunderous Crypt Warden ground-slam shockwave
        playTone({
          time: now,
          duration: 0.44,
          type: 'sine',
          freq: 118 * jitter,
          freqEnd: 26,
          gain: 0.34,
          attack: 0.003,
          pan: 0,
          reverb: 0.7,
        });
        playTone({
          time: now,
          duration: 0.28,
          type: 'sawtooth',
          freq: 92 * jitter,
          freqEnd: 30,
          gain: 0.18,
          attack: 0.004,
          filterFreq: 240,
          pan: 0,
          reverb: 0.65,
        });
        playNoiseBurst({
          time: now,
          duration: 0.36,
          filterType: 'lowpass',
          freq: 1250,
          freqEnd: 130,
          q: 0.9,
          gain: 0.28,
          attack: 0.004,
          pan: 0,
          reverb: 0.85,
        });
        // Crumbling stone & iron clang resonance
        playTone({
          time: now + 0.015,
          duration: 0.22,
          type: 'triangle',
          freq: 640 * jitter,
          freqEnd: 210,
          gain: 0.085,
          attack: 0.002,
          pan: 0.15,
          reverb: 0.85,
        });
        break;
      }

      case 'playerHit': {
        playTone({
          time: now,
          duration: 0.16,
          type: 'sawtooth',
          freq: 135 * jitter,
          freqEnd: 38,
          gain: 0.22,
          attack: 0.003,
          filterFreq: 380,
          pan: 0,
          reverb: 0.45,
        });
        playNoiseBurst({
          time: now,
          duration: 0.11,
          filterType: 'lowpass',
          freq: 620,
          freqEnd: 160,
          q: 1.0,
          gain: 0.17,
          attack: 0.003,
          pan: 0,
          reverb: 0.45,
        });
        playTone({
          time: now + 0.01,
          duration: 0.085,
          type: 'square',
          freq: 310,
          freqEnd: 185,
          gain: 0.065,
          attack: 0.002,
          filterFreq: 850,
          pan: 0,
          reverb: 0.5,
        });
        break;
      }

      case 'monsterDie': {
        const kind = ((opts && (opts.type || opts.kind || opts.enemyType)) || 'skeleton').toLowerCase();
        if (kind.includes('rat')) {
          playTone({
            time: now,
            duration: 0.13,
            type: 'triangle',
            freq: 1760 * jitter,
            freqEnd: 560,
            gain: 0.14,
            attack: 0.005,
            pan,
            reverb: 0.6,
          });
          playNoiseBurst({
            time: now + 0.01,
            duration: 0.075,
            filterType: 'bandpass',
            freq: 2250,
            freqEnd: 920,
            q: 3.0,
            gain: 0.065,
            pan,
            reverb: 0.55,
          });
        } else if (kind.includes('slime')) {
          playNoiseBurst({
            time: now,
            duration: 0.20,
            filterType: 'bandpass',
            freq: 640,
            freqEnd: 210,
            q: 3.5,
            gain: 0.17,
            attack: 0.006,
            pan,
            reverb: 0.55,
          });
          playTone({
            time: now,
            duration: 0.16,
            type: 'sine',
            freq: 265,
            freqEnd: 88,
            gain: 0.16,
            attack: 0.005,
            pan,
            reverb: 0.5,
          });
          playTone({
            time: now + 0.06,
            duration: 0.095,
            type: 'sine',
            freq: 140,
            freqEnd: 320,
            gain: 0.095,
            attack: 0.005,
            pan,
            reverb: 0.5,
          });
        } else if (kind.includes('boss') || kind.includes('warden') || kind.includes('knight') || kind.includes('lich')) {
          // Epic Crypt Warden collapse & resonant bone/iron shatter
          playTone({
            time: now,
            duration: 0.72,
            type: 'sawtooth',
            freq: 98,
            freqEnd: 22,
            gain: 0.30,
            attack: 0.006,
            filterFreq: 260,
            pan: 0,
            reverb: 0.85,
          });
          playNoiseBurst({
            time: now,
            duration: 0.52,
            filterType: 'lowpass',
            freq: 1500,
            freqEnd: 130,
            q: 0.8,
            gain: 0.26,
            attack: 0.005,
            pan: 0,
            reverb: 0.85,
          });
          for (let i = 0; i < 7; i++) {
            const t = now + 0.04 + i * 0.055;
            playTone({
              time: t,
              duration: 0.18,
              type: 'triangle',
              freq: (1650 - i * 165) * (0.9 + rand() * 0.2),
              freqEnd: 380,
              gain: 0.095,
              attack: 0.002,
              pan: (i % 2 === 0 ? -0.35 : 0.35),
              reverb: 0.8,
            });
          }
          // Triumphant dark resolution chord
          [110, 164.81, 220, 329.63].forEach((f, idx) => {
            playTone({
              time: now + 0.14 + idx * 0.04,
              duration: 0.78,
              type: 'triangle',
              freq: f,
              gain: 0.055,
              attack: 0.03,
              filterFreq: 950,
              pan: (idx - 1.5) * 0.22,
              reverb: 0.9,
            });
          });
        } else {
          // Skeleton bone clatter across flagstones
          for (let i = 0; i < 5; i++) {
            const t = now + i * (0.032 + rand() * 0.02);
            const bp = pan + (rand() - 0.5) * 0.3;
            playNoiseBurst({
              time: t,
              duration: 0.038,
              filterType: 'bandpass',
              freq: 1350 + rand() * 1450,
              freqEnd: 760,
              q: 5.5,
              gain: 0.145 - i * 0.018,
              attack: 0.002,
              pan: bp,
              reverb: 0.65,
            });
            playTone({
              time: t,
              duration: 0.042,
              type: 'triangle',
              freq: 960 + rand() * 750,
              freqEnd: 410,
              gain: 0.068 - i * 0.008,
              attack: 0.001,
              pan: bp,
              reverb: 0.65,
            });
          }
        }
        break;
      }

      case 'coin': {
        playTone({
          time: now,
          duration: 0.12,
          type: 'sine',
          freq: 1318.5,
          gain: 0.11,
          attack: 0.003,
          pan,
          reverb: 0.65,
        });
        playTone({
          time: now + 0.055,
          duration: 0.18,
          type: 'sine',
          freq: 1760.0,
          gain: 0.12,
          attack: 0.003,
          pan: -pan,
          reverb: 0.7,
        });
        playTone({
          time: now + 0.055,
          duration: 0.14,
          type: 'triangle',
          freq: 3520.0,
          gain: 0.032,
          attack: 0.002,
          pan: -pan,
          reverb: 0.7,
        });
        break;
      }

      case 'chest': {
        playNoiseBurst({
          time: now,
          duration: 0.12,
          filterType: 'bandpass',
          freq: 360,
          freqEnd: 185,
          q: 3.5,
          gain: 0.15,
          attack: 0.005,
          pan,
          reverb: 0.6,
        });
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          playTone({
            time: now + 0.07 + i * 0.055,
            duration: 0.26,
            type: 'triangle',
            freq,
            gain: 0.095,
            attack: 0.004,
            pan: (i - 1.5) * 0.18,
            reverb: 0.75,
          });
        });
        break;
      }

      case 'potion': {
        const pops = [410, 590, 820];
        pops.forEach((f, i) => {
          playTone({
            time: now + i * 0.05,
            duration: 0.075,
            type: 'sine',
            freq: f,
            freqEnd: f * 1.35,
            gain: 0.115,
            attack: 0.004,
            pan: 0,
            reverb: 0.6,
          });
        });
        playTone({
          time: now + 0.14,
          duration: 0.30,
          type: 'triangle',
          freq: 659.25,
          freqEnd: 880,
          gain: 0.09,
          attack: 0.02,
          pan: 0,
          reverb: 0.75,
        });
        break;
      }

      case 'key': {
        const bells = [659.25, 987.77, 1318.5, 1975.5];
        bells.forEach((f, i) => {
          playTone({
            time: now + i * 0.048,
            duration: 0.36,
            type: i % 2 === 0 ? 'sine' : 'triangle',
            freq: f,
            gain: 0.115 - i * 0.015,
            attack: 0.003,
            pan: (i - 1.5) * 0.22,
            reverb: 0.85,
          });
        });
        break;
      }

      case 'doorUnlock': {
        playTone({
          time: now,
          duration: 0.11,
          type: 'square',
          freq: 210,
          freqEnd: 112,
          gain: 0.145,
          attack: 0.002,
          filterFreq: 680,
          pan,
          reverb: 0.65,
        });
        playTone({
          time: now + 0.06,
          duration: 0.14,
          type: 'triangle',
          freq: 340,
          freqEnd: 138,
          gain: 0.145,
          attack: 0.003,
          pan,
          reverb: 0.7,
        });
        playNoiseBurst({
          time: now + 0.08,
          duration: 0.30,
          filterType: 'bandpass',
          freq: 420,
          freqEnd: 175,
          q: 1.5,
          gain: 0.15,
          attack: 0.015,
          pan,
          reverb: 0.75,
        });
        break;
      }

      case 'trap': {
        playTone({
          time: now,
          duration: 0.09,
          type: 'sawtooth',
          freq: 1750,
          freqEnd: 310,
          gain: 0.14,
          attack: 0.002,
          filterFreq: 2400,
          pan,
          reverb: 0.6,
        });
        playNoiseBurst({
          time: now,
          duration: 0.095,
          filterType: 'highpass',
          freq: 1100,
          freqEnd: 420,
          q: 1.2,
          gain: 0.16,
          attack: 0.002,
          pan,
          reverb: 0.6,
        });
        break;
      }

      case 'stairs': {
        for (let i = 0; i < 3; i++) {
          playNoiseBurst({
            time: now + i * 0.11,
            duration: 0.065,
            filterType: 'bandpass',
            freq: 460 - i * 65,
            freqEnd: 185,
            q: 1.8,
            gain: 0.10,
            attack: 0.004,
            pan: (i - 1) * 0.15,
            reverb: 0.85,
          });
        }
        [110, 220, 261.63, 329.63].forEach((f, idx) => {
          playTone({
            time: now + 0.07 + idx * 0.055,
            duration: 0.82,
            type: 'triangle',
            freq: f,
            freqEnd: f * 0.985,
            gain: idx === 0 ? 0.085 : 0.068,
            attack: 0.06,
            filterFreq: 740,
            pan: (idx - 1.5) * 0.2,
            reverb: 0.9,
          });
        });
        break;
      }

      default:
        break;
    }
  }

  return {
    masterGain,
    compressor,
    startAmbienceAt,
    scheduleSound,
    scheduleTorchCrackle,
    scheduleWaterDrip,
  };
}

function audioBufferToWavBase64(buffer) {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataBytes = numFrames * blockAlign;
  const arrayBuf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(arrayBuf);

  function writeStr(offset, str) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  const chData = [];
  for (let c = 0; c < numChannels; c++) {
    chData.push(buffer.getChannelData(c));
  }

  let off = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, chData[c][i]));
      view.setInt16(off, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      off += 2;
    }
  }

  const bytes = new Uint8Array(arrayBuf);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/**
 * Deterministically renders a full stereo 48kHz WAV soundtrack (returned as base64)
 * using the exact Web Audio synthesizer, stone-dungeon reverb, torch ambience,
 * water drips, and timestamped gameplay sound events.
 */
export async function renderOfflineAudio(events, durationSec, options = {}) {
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext is not supported in this browser.');
  }
  const sampleRate = options.sampleRate || 48000;
  const totalSamples = Math.max(1, Math.round(sampleRate * durationSec));
  const offlineCtx = new OfflineCtx(2, totalSamples, sampleRate);
  const rand = createLocalRng(options.seed ?? 0x544c4155);

  const graph = buildSynthGraph(offlineCtx, { rand, masterVolume: options.masterVolume ?? 0.85 });

  // Smooth fade-in and fade-out on master gain
  const fadeIn = options.fadeIn ?? 0.15;
  const fadeOut = options.fadeOut ?? 0.25;
  const targetVol = options.masterVolume ?? 0.85;
  if (fadeIn > 0) {
    graph.masterGain.gain.setValueAtTime(0.0001, 0);
    graph.masterGain.gain.linearRampToValueAtTime(targetVol, Math.min(fadeIn, durationSec * 0.4));
  }
  if (fadeOut > 0 && durationSec > fadeOut) {
    graph.masterGain.gain.setValueAtTime(targetVol, Math.max(0, durationSec - fadeOut));
    graph.masterGain.gain.linearRampToValueAtTime(0.0001, durationSec);
  }

  // Start continuous dungeon drone + torch roar for the full act
  graph.startAmbienceAt(0, durationSec + 0.05);

  // Schedule deterministic torch ember crackles & distant echoing water drips
  let ct = 0.06;
  while (ct < durationSec - 0.05) {
    graph.scheduleTorchCrackle(ct, 1.0 + (rand() - 0.5) * 0.35);
    ct += 0.075 + rand() * 0.22;
  }
  let dtDrip = 1.4 + rand() * 2.2;
  while (dtDrip < durationSec - 0.8) {
    graph.scheduleWaterDrip(dtDrip);
    dtDrip += 2.6 + rand() * 3.1;
  }

  // Schedule every gameplay sound event at its exact frame timestamp
  for (const ev of events || []) {
    if (!ev || !ev.name) continue;
    const t = Math.max(0, Number(ev.t) || 0);
    if (t >= durationSec - 0.01) continue;
    graph.scheduleSound(ev.name, ev.opts || {}, t);
  }

  const rendered = await offlineCtx.startRendering();
  return audioBufferToWavBase64(rendered);
}

export function createAudioEngine() {
  let ctx = null;
  let graph = null;
  let unlocked = false;
  let muted = false;
  let ambientStarted = false;

  // Ambient nodes
  let torchGain = null;
  let ambientNodes = [];
  let crackleTimer = 0.08;
  let dripTimer = 2.8;
  let torchIntensity = 1.0;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    graph = buildSynthGraph(ctx, {
      rand: Math.random,
      masterVolume: muted ? 0.0 : 0.78,
    });
    return ctx;
  }

  function startAmbience() {
    if (!ctx || !graph || ambientStarted) return;
    ambientStarted = true;
    const amb = graph.startAmbienceAt(ctx.currentTime, null);
    ambientNodes = amb.nodes;
    torchGain = amb.torchGain;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return false;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    unlocked = true;
    startAmbience();
    return true;
  }

  function setMuted(nextMuted) {
    muted = !!nextMuted;
    if (graph && graph.masterGain && ctx) {
      const now = ctx.currentTime;
      graph.masterGain.gain.cancelScheduledValues(now);
      graph.masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.78, now, 0.03);
    }
    return muted;
  }

  function toggleMute() {
    if (!unlocked) {
      unlock();
      setMuted(false);
      return false;
    }
    return setMuted(!muted);
  }

  function isActive() {
    return !!(unlocked && !muted && ctx && graph && ctx.state === 'running');
  }

  function play(name, opts = {}) {
    if (!isActive()) return;
    graph.scheduleSound(name, opts, ctx.currentTime);
  }

  function setTorchLevel(intensity) {
    torchIntensity = Math.max(0.2, Math.min(2.0, intensity));
    if (torchGain && ctx && isActive()) {
      const target = 0.056 * (0.75 + 0.25 * torchIntensity);
      torchGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    }
  }

  function update(dt) {
    if (!isActive()) return;
    crackleTimer -= dt;
    if (crackleTimer <= 0) {
      graph.scheduleTorchCrackle(ctx.currentTime, torchIntensity);
      crackleTimer = 0.07 + Math.random() * 0.24;
    }
    dripTimer -= dt;
    if (dripTimer <= 0) {
      graph.scheduleWaterDrip(ctx.currentTime);
      dripTimer = 2.8 + Math.random() * 3.4;
    }
  }

  function dispose() {
    for (const node of ambientNodes) {
      try { node.stop(); } catch (_) {}
      try { node.disconnect(); } catch (_) {}
    }
    ambientNodes = [];
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
      graph = null;
    }
  }

  return {
    unlock,
    toggleMute,
    setMuted,
    isUnlocked: () => unlocked,
    isMuted: () => muted,
    play,
    setTorchLevel,
    update,
    dispose,
  };
}
