import { generateDungeon, getDepthTheme } from './dungeon.js';
import { createSoftGlowTexture } from './textures.js';
import { createParticleSystem } from './particles.js';
import { createGameWorld } from './entities.js';
import { createPostProcessor } from './postprocess.js';
import { createAudioEngine, renderOfflineAudio } from './audio.js';
import { createHud } from './hud.js';

const THREE = globalThis.THREE;

// Compatibility shim so Texture.colorSpace = THREE.SRGBColorSpace works cleanly on r149 with zero warnings
function installThreeCompat() {
  if (!THREE || !THREE.Texture) return;
  if (!('SRGBColorSpace' in THREE)) THREE.SRGBColorSpace = 'srgb';
  if (!('LinearSRGBColorSpace' in THREE)) THREE.LinearSRGBColorSpace = 'srgb-linear';
  if (!('NoColorSpace' in THREE)) THREE.NoColorSpace = '';
  const proto = THREE.Texture.prototype;
  if (!Object.getOwnPropertyDescriptor(proto, 'colorSpace')) {
    Object.defineProperty(proto, 'colorSpace', {
      configurable: true,
      get() {
        return this.encoding === THREE.sRGBEncoding ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      },
      set(val) {
        this.encoding = val === THREE.SRGBColorSpace ? THREE.sRGBEncoding : THREE.LinearEncoding;
      },
    });
  }
}

const CAM_OFFSET = new THREE.Vector3(17.5, 19.5, 17.5);
const RIM_OFFSET = new THREE.Vector3(-12, 18, -8);
const INV_SQRT2 = Math.SQRT1_2;

export function bootTorchlightDepths() {
  installThreeCompat();

  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 720;

  // WebGL Renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  if ('outputEncoding' in renderer) {
    renderer.outputEncoding = THREE.LinearEncoding;
  }
  renderer.autoClear = false;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100vw';
  renderer.domElement.style.height = '100vh';

  const rootContainer = document.getElementById('app') || document.body;
  rootContainer.appendChild(renderer.domElement);

  // Scene & Deep Midnight Atmospheric Backdrop
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050810);
  scene.fog = new THREE.FogExp2(0x050810, 0.015);

  // True Isometric Long-Lens Perspective Camera (sharp linear depth gradient for tilt-shift)
  const camera = new THREE.PerspectiveCamera(23, width / height, 10, 75);
  camera.position.copy(CAM_OFFSET);
  camera.lookAt(0, 0.45, 0);

  // Lighting Rig: LIGHT IS THE STAR (deep cold shadows vs. rich warm torchlight)
  const hemiLight = new THREE.HemisphereLight(0x2c4268, 0x0d1422, 0.39);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0x46638f, 0.16);
  rimLight.position.copy(RIM_OFFSET);
  scene.add(rimLight);
  scene.add(rimLight.target);

  // Primary player torch light casting dramatic real moving shadows
  const torchLight = new THREE.PointLight(0xff922e, 5.2, 19.5, 1.45);
  torchLight.castShadow = true;
  torchLight.shadow.mapSize.set(1024, 1024);
  torchLight.shadow.bias = -0.001;
  torchLight.shadow.normalBias = 0.035;
  torchLight.shadow.camera.near = 0.25;
  torchLight.shadow.camera.far = 21;
  scene.add(torchLight);

  // Soft additive radial glow halo around the hero's moving torch flickering in sync with PointLight
  const heroTorchGlowTex = createSoftGlowTexture();
  const heroTorchGlowMat = new THREE.SpriteMaterial({
    map: heroTorchGlowTex,
    color: 0xff922e,
    transparent: true,
    opacity: 0.30,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const heroTorchGlow = new THREE.Sprite(heroTorchGlowMat);
  heroTorchGlow.scale.set(1.42, 1.42, 1);
  heroTorchGlow.renderOrder = 6;
  scene.add(heroTorchGlow);

  // Depth-tunable warm torch flicker color endpoints
  const torchColorLow = new THREE.Color(0xff7c1c);
  const torchColorHigh = new THREE.Color(0xffa93d);
  const torchColorCur = new THREE.Color(0xff922e);

  // Gentle warm amber bounce near hero without washing out silhouette
  const heroFillLight = new THREE.PointLight(0xff9640, 0.14, 4.5, 1.6);
  heroFillLight.castShadow = false;
  scene.add(heroFillLight);

  // Post-process (half-res + selective bloom + highlight-weighted tilt-shift + Bayer dither)
  const postProcess = createPostProcessor(renderer, width, height);

  // Web Audio & Crisp Pixel HUD
  const audio = createAudioEngine();
  const hud = createHud(rootContainer, {
    onToggleSound() {
      const muted = audio.toggleMute();
      hud.setSoundState(audio.isUnlocked(), muted);
    },
  });
  hud.setSoundState(false, false);

  // Particles
  const particles = createParticleSystem(scene);

  // Game state (1-based depth: 1, 2, 3...)
  let currentDepth = 1;
  let levelData = null;
  let world = null;
  let ready = false;
  let simTime = 0;
  let deterministic = false;
  let rafId = null;
  let lastFrameMs = 0;

  // Minimap throttling state (update every ~5 frames or on significant movement)
  let minimapFrameCounter = 0;
  let lastMinimapPx = NaN;
  let lastMinimapPz = NaN;

  // Camera tracking & shake state
  const camTarget = new THREE.Vector3(0, 0.45, 0);
  const camDesired = new THREE.Vector3(0, 0.45, 0);
  const focusWorldPos = new THREE.Vector3();
  const focusProjected = new THREE.Vector3();
  const focusViewPos = new THREE.Vector3();
  const torchFallbackPos = new THREE.Vector3();
  const playerPosVec = new THREE.Vector3();
  let lastFocusY = 0.5;
  let lastFocusDepth = 31.0;

  let shakeAmount = 0;
  let damageFlash = 0;
  let prevPlayerHp = null;

  // Level transition state
  let transitionState = null; // { phase: 'out'|'in', t: number, nextLevel: number, carryStats: object }
  let fadeAmount = 0;

  // Input state
  const keys = new Set();

  function unlockAudioOnGesture() {
    if (!audio.isUnlocked()) {
      audio.unlock();
      hud.setSoundState(audio.isUnlocked(), audio.isMuted());
    }
  }

  window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
  window.addEventListener('keydown', (e) => {
    unlockAudioOnGesture();
    if (e.code === 'KeyM') {
      const muted = audio.toggleMute();
      hud.setSoundState(audio.isUnlocked(), muted);
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });

  function pollManualInput() {
    let screenX = 0;
    let screenY = 0;
    if (keys.has('KeyD') || keys.has('ArrowRight')) screenX += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) screenX -= 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) screenY += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) screenY -= 1;

    let attack = keys.has('Space') || keys.has('KeyJ') || keys.has('Enter');
    let potion = keys.has('KeyQ') || keys.has('KeyE');

    // Poll HTML5 Gamepad if connected
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad) continue;
      const ax = pad.axes[0] || 0;
      const ay = pad.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.22) {
        screenX += ax;
        screenY -= ay;
      }
      if (pad.buttons[14]?.pressed) screenX -= 1;
      if (pad.buttons[15]?.pressed) screenX += 1;
      if (pad.buttons[12]?.pressed) screenY += 1;
      if (pad.buttons[13]?.pressed) screenY -= 1;
      if (pad.buttons[0]?.pressed || pad.buttons[2]?.pressed || pad.buttons[5]?.pressed || pad.buttons[7]?.pressed) {
        attack = true;
      }
      if (pad.buttons[3]?.pressed || pad.buttons[1]?.pressed) {
        potion = true;
      }
    }

    const mag = Math.hypot(screenX, screenY);
    if (mag > 1) {
      screenX /= mag;
      screenY /= mag;
    }

    // Isometric camera sits at (+17.5, +19.5, +17.5):
    // Screen Right = (+1, -1)/sqrt(2), Screen Up = (-1, -1)/sqrt(2)
    const moveX = (screenX - screenY) * INV_SQRT2;
    const moveZ = (-screenX - screenY) * INV_SQRT2;
    const active = mag > 0.05 || attack || potion;

    return {
      moveX,
      moveZ,
      dx: moveX,
      dz: moveZ,
      attack,
      potion,
      active,
    };
  }

  function extractBossStats() {
    if (!world || !Array.isArray(world.enemies)) return null;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!e || e.dead || e.hp <= 0) continue;
      const isBoss = !!(
        e.isBoss ||
        String(e.type || e.kind || '').toLowerCase().includes('boss') ||
        String(e.name || '').toLowerCase().includes('warden')
      );
      if (isBoss) {
        return {
          name: e.name || 'CRYPT WARDEN',
          hp: e.hp,
          maxHp: e.maxHp || e.hp,
        };
      }
    }
    return null;
  }

  function buildHudStats(rawStats) {
    const p = world ? world.player : null;
    const base = rawStats || (world && world.getStats ? world.getStats() : null) || {};
    const boss = base.boss || extractBossStats();
    return {
      hp: base.hp ?? p?.hp ?? 10,
      maxHp: base.maxHp ?? p?.maxHp ?? 10,
      gold: base.gold ?? p?.gold ?? 0,
      kills: base.kills ?? p?.kills ?? 0,
      potions: base.potions ?? p?.potions ?? 0,
      hasKey: base.hasKey ?? p?.hasKey ?? false,
      depth: currentDepth,
      controlMode: base.controlMode ?? p?.controlMode ?? 'auto',
      boss,
    };
  }

  function applyDepthAtmosphere(depth, themeOverride) {
    const theme = themeOverride || getDepthTheme(depth);
    if (!theme) return;

    scene.background.setHex(theme.bgColor);
    if (scene.fog) {
      scene.fog.color.setHex(theme.fogColor);
      scene.fog.density = theme.fogDensity;
    }
    hemiLight.color.setHex(theme.hemiSky);
    hemiLight.groundColor.setHex(theme.hemiGround);
    hemiLight.intensity = theme.hemiIntensity;

    rimLight.color.setHex(theme.rimColor);
    rimLight.intensity = theme.rimIntensity;

    torchColorLow.setHex(theme.torchLow);
    torchColorHigh.setHex(theme.torchHigh);
    heroFillLight.color.setHex(theme.torchHigh);

    if (typeof postProcess.setTheme === 'function') {
      postProcess.setTheme(theme);
    }
  }

  let soundEventSink = null;

  const callbacks = {
    onSound(name, opts) {
      audio.play(name, opts);
      if (soundEventSink) {
        soundEventSink(name, opts || {});
      }
      if (name === 'playerHit') {
        damageFlash = Math.min(1.0, damageFlash + 0.85);
      }
    },
    onEvent(text, kind) {
      hud.pushEvent?.(text, kind);
    },
    onLevelComplete(stats) {
      if (transitionState && transitionState.phase === 'out') return;
      audio.play('stairs');
      if (soundEventSink) {
        soundEventSink('stairs', {});
      }
      transitionState = {
        phase: 'out',
        t: 0,
        nextLevel: currentDepth + 1,
        carryStats: stats || (world && world.getStats ? world.getStats() : null),
      };
    },
    onHudUpdate(stats) {
      hud.update(buildHudStats(stats));
    },
    onCameraShake(amount) {
      shakeAmount = Math.min(1.0, Math.max(shakeAmount, Number(amount) || 0.25));
    },
  };

  function loadLevel(depth, carryStats = null, showBanner = true) {
    if (world) {
      world.dispose();
      world = null;
    }
    if (levelData) {
      if (levelData.group && levelData.group.parent) {
        levelData.group.parent.remove(levelData.group);
      }
      if (typeof levelData.dispose === 'function') {
        levelData.dispose();
      }
      levelData = null;
    }

    currentDepth = Math.max(1, Math.floor(Number(depth) || 1));
    levelData = generateDungeon(currentDepth);
    if (levelData.group) {
      scene.add(levelData.group);
    }

    // Apply subtle depth-themed ambient, fog, rim & torch color tuning
    applyDepthAtmosphere(currentDepth, levelData.theme);

    world = createGameWorld(scene, levelData, particles, callbacks, carryStats);

    // Snap camera immediately to player spawn
    const px = world.player ? world.player.x : (levelData.spawnPos ? levelData.spawnPos.x : 0);
    const pz = world.player ? world.player.z : (levelData.spawnPos ? levelData.spawnPos.z : 0);
    camTarget.set(px, 0.45, pz);
    prevPlayerHp = world.player ? world.player.hp : null;

    // Reset minimap throttle & render initial minimap snapshot immediately
    minimapFrameCounter = 0;
    lastMinimapPx = px;
    lastMinimapPz = pz;
    if (world && typeof world.getMinimapData === 'function') {
      hud.updateMinimap?.(world.getMinimapData());
    }

    hud.update(buildHudStats());
    if (showBanner) {
      hud.showDepthBanner(currentDepth);
    }
  }

  function updateTorchAndCamera(dt, time) {
    const p = world ? world.player : null;
    const px = p ? p.x : 0;
    const py = p ? (p.y || 0) : 0;
    const pz = p ? p.z : 0;
    const angle = p ? (p.angle || 0) : 0;

    // 1. Organic torch flicker
    const flicker =
      Math.sin(time * 7.3) * 0.42 +
      Math.sin(time * 13.7 + 1.1) * 0.28 +
      Math.sin(time * 23.1 + 2.4) * 0.16 +
      Math.sin(time * 3.1 + 0.5) * 0.14;
    const flicker01 = Math.max(0, Math.min(1, 0.5 + 0.5 * flicker));
    const intensityScale = p && typeof p.torchIntensity === 'number' ? p.torchIntensity : 1.0;

    torchLight.intensity = (4.8 + flicker01 * 1.0) * intensityScale;
    torchColorCur.copy(torchColorLow).lerp(torchColorHigh, flicker01);
    torchLight.color.copy(torchColorCur);
    audio.setTorchLevel(intensityScale * (0.85 + 0.3 * flicker01));

    const torchSrc = p && p.torchWorldPos
      ? p.torchWorldPos
      : torchFallbackPos.set(px + Math.cos(angle) * 0.42, py + 1.48, pz + Math.sin(angle) * 0.42);

    // Tiny flame micro-sway so shadows breathe naturally across walls and pillars
    const swayX = Math.sin(time * 9.1) * 0.028;
    const swayY = Math.cos(time * 11.4) * 0.022;
    const swayZ = Math.cos(time * 8.3 + 1.2) * 0.028;
    torchLight.position.set(torchSrc.x + swayX, torchSrc.y + swayY, torchSrc.z + swayZ);

    // Sync soft additive radial glow halo around hero's handheld torch
    heroTorchGlow.position.set(torchSrc.x + swayX * 0.6, torchSrc.y + 0.06 + swayY * 0.6, torchSrc.z + swayZ * 0.6);
    heroTorchGlowMat.color.copy(torchColorCur);
    const haloScale = (1.28 + flicker01 * 0.24) * Math.min(1.25, intensityScale);
    heroTorchGlow.scale.set(haloScale, haloScale, 1);
    heroTorchGlowMat.opacity = (0.25 + flicker01 * 0.09) * Math.min(1.18, intensityScale);

    // Gentle warm amber hero bounce
    heroFillLight.position.set(px + 0.55, py + 2.1, pz + 0.55);
    heroFillLight.intensity = 0.13 + 0.025 * flicker01;

    // Follow rim light with player so cool sculptural shadows remain uniform across the map
    rimLight.position.set(px + RIM_OFFSET.x, RIM_OFFSET.y, pz + RIM_OFFSET.z);
    rimLight.target.position.set(px, 0, pz);
    rimLight.target.updateMatrixWorld();

    // 2. Critically-damped smooth isometric camera tracking + subtle look-ahead
    camDesired.set(
      px + Math.cos(angle) * 0.32,
      0.45,
      pz + Math.sin(angle) * 0.32
    );
    const alpha = 1 - Math.exp(-7.5 * Math.min(dt, 0.1));
    camTarget.lerp(camDesired, alpha);

    // Combat camera shake decay
    let sx = 0;
    let sy = 0;
    let sz = 0;
    if (shakeAmount > 0.001) {
      const mag = shakeAmount * 0.28;
      sx = Math.sin(time * 61.0) * mag;
      sy = Math.cos(time * 73.0 + 1.3) * mag * 0.65;
      sz = Math.sin(time * 53.0 + 2.7) * mag;
      shakeAmount *= Math.exp(-15.0 * dt);
      if (shakeAmount < 0.002) shakeAmount = 0;
    }

    camera.position.set(
      camTarget.x + CAM_OFFSET.x + sx,
      camTarget.y + CAM_OFFSET.y + sy,
      camTarget.z + CAM_OFFSET.z + sz
    );
    camera.lookAt(camTarget.x + sx * 0.35, camTarget.y + sy * 0.25, camTarget.z + sz * 0.35);
    camera.updateMatrixWorld();

    // 3. Project player world position to screen V and linear view-space depth for tilt-shift
    focusWorldPos.set(px, py + 0.85, pz);
    focusProjected.copy(focusWorldPos).project(camera);
    lastFocusY = focusProjected.y * 0.5 + 0.5;
    focusViewPos.copy(focusWorldPos).applyMatrix4(camera.matrixWorldInverse);
    lastFocusDepth = Math.max(camera.near + 0.5, -focusViewPos.z);

    postProcess.setFocus(lastFocusY, lastFocusDepth, camera.near, camera.far);

    return torchSrc;
  }

  function stepSimulation(rawDt) {
    const dt = Math.max(0.0001, Math.min(rawDt, 0.05));
    simTime += dt;

    // Handle level descent fade transition
    if (transitionState) {
      transitionState.t += dt;
      if (transitionState.phase === 'out') {
        const dur = 0.42;
        fadeAmount = Math.min(1.0, transitionState.t / dur);
        if (transitionState.t >= dur) {
          loadLevel(transitionState.nextLevel, transitionState.carryStats, true);
          transitionState = { phase: 'in', t: 0 };
        }
      } else if (transitionState.phase === 'in') {
        const dur = 0.52;
        fadeAmount = Math.max(0.0, 1.0 - transitionState.t / dur);
        if (transitionState.t >= dur) {
          fadeAmount = 0.0;
          transitionState = null;
        }
      }
    }

    // Pass manual input (keyboard + gamepad) to game world
    if (world && typeof world.setManualInput === 'function') {
      world.setManualInput(pollManualInput());
    }

    // Update entities & AI / player
    if (world && (!transitionState || transitionState.phase === 'in')) {
      world.update(dt, simTime);
    }

    // Detect player damage for edge pulse even if entity did not call onSound('playerHit')
    if (world && world.player) {
      if (prevPlayerHp !== null && world.player.hp < prevPlayerHp) {
        damageFlash = Math.min(1.0, damageFlash + 0.75);
      }
      prevPlayerHp = world.player.hp;
    }
    if (damageFlash > 0.001) {
      damageFlash = Math.max(0, damageFlash - dt * 2.8);
    }

    const p = world ? world.player : null;
    playerPosVec.set(p ? p.x : 0, p ? (p.y || 0) : 0, p ? p.z : 0);

    // Update dungeon (animated wall torches, puddles, chains, candles, moonlight dust, traps, doors)
    if (levelData && typeof levelData.update === 'function') {
      levelData.update(dt, simTime, playerPosVec);
    }

    // Update torch rig, hero torch halo, camera, and tilt-shift focus plane
    const torchPos = updateTorchAndCamera(dt, simTime);

    // Update particles (torch embers, slash arcs, sparks, death bursts)
    if (particles && typeof particles.update === 'function') {
      particles.update(dt, simTime, playerPosVec, torchPos, levelData ? levelData.torchFlames : []);
    }

    // Update procedural audio (torch crackles)
    audio.update(dt);

    // Refresh HUD & throttled minimap (every 5 frames or when player moves >= 0.4 units)
    hud.update(buildHudStats());
    if (world && typeof world.getMinimapData === 'function') {
      minimapFrameCounter++;
      const moveDx = playerPosVec.x - lastMinimapPx;
      const moveDz = playerPosVec.z - lastMinimapPz;
      if (minimapFrameCounter >= 5 || moveDx * moveDx + moveDz * moveDz >= 0.16) {
        minimapFrameCounter = 0;
        lastMinimapPx = playerPosVec.x;
        lastMinimapPz = playerPosVec.z;
        hud.updateMinimap?.(world.getMinimapData());
      }
    }

    // Render 3D scene -> low-res RT -> selective bloom + highlight-weighted tilt-shift + Bayer dither
    postProcess.render(scene, camera, simTime, {
      fade: fadeAmount,
      damageFlash,
    });
  }

  function handleResize() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postProcess.resize(w, h);
  }
  window.addEventListener('resize', handleResize);

  function frameLoop(nowMs) {
    if (deterministic) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(frameLoop);
    if (!lastFrameMs) lastFrameMs = nowMs;
    const dt = (nowMs - lastFrameMs) * 0.001;
    lastFrameMs = nowMs;
    stepSimulation(dt);
  }

  // Boot Depth 1 and render first frame immediately
  loadLevel(1, null, true);
  stepSimulation(1 / 60);
  ready = true;
  rafId = requestAnimationFrame(frameLoop);

  // Verification & deterministic 60fps capture API
  const api = {
    getStats() {
      return buildHudStats();
    },
    getState() {
      const p = world ? world.player : null;
      const enemies = world && Array.isArray(world.enemies) ? world.enemies : [];
      const aliveEnemies = enemies.filter((e) => e && !e.dead && e.hp > 0);
      return {
        ready,
        levelIndex: currentDepth - 1,
        depth: currentDepth,
        time: simTime,
        deterministic,
        player: p
          ? {
              x: p.x,
              y: p.y || 0,
              z: p.z,
              angle: p.angle || 0,
              hp: p.hp,
              maxHp: p.maxHp,
              gold: p.gold,
              kills: p.kills,
              potions: p.potions,
              hasKey: !!p.hasKey,
              controlMode: p.controlMode || 'auto',
              isSwinging: !!p.isSwinging,
            }
          : null,
        enemyCount: aliveEnemies.length,
        boss: extractBossStats(),
        cameraPos: [camera.position.x, camera.position.y, camera.position.z],
        focusY: lastFocusY,
        focusDepth: lastFocusDepth,
        lowRes: [postProcess.lowWidth, postProcess.lowHeight],
      };
    },
    stepFixed(dt = 1 / 60) {
      stepSimulation(dt);
      return api.getState();
    },
    setDeterministic(enabled) {
      deterministic = !!enabled;
      if (deterministic) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        lastFrameMs = performance.now();
        if (rafId === null) {
          rafId = requestAnimationFrame(frameLoop);
        }
      }
      return deterministic;
    },
    forceLevel(n) {
      const targetDepth = Math.max(1, Math.floor(Number(n) || 1));
      const carry = world && world.getStats ? world.getStats() : null;
      transitionState = null;
      fadeAmount = 0;
      loadLevel(targetDepth, carry, true);
      stepSimulation(1 / 60);
      return api.getState();
    },
    setSoundEventSink(fn) {
      soundEventSink = typeof fn === 'function' ? fn : null;
    },
    renderOfflineAudio(events, durationSec, options) {
      return renderOfflineAudio(events, durationSec, options);
    },
    isReady() {
      return ready;
    },
  };

  window.__TORCHLIGHT__ = api;
  return api;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootTorchlightDepths, { once: true });
  } else {
    bootTorchlightDepths();
  }
}
