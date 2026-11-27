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

// Procedural 256x128 dark-crypt equirectangular PBR environment map processed via THREE.PMREMGenerator.
// Gives forged iron pauldrons, steel broadsword, brass crossguard, Crypt Warden dread plate, iron cell bars,
// and wet stone puddles genuine warm-torch & cool-vault metallic reflections without washing out shadows.
function createCryptEnvMap(renderer, theme) {
  if (!renderer || !THREE || typeof THREE.PMREMGenerator !== 'function') return null;

  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const id = (theme && theme.id) || 'crypt';
  const palettes = {
    crypt: {
      zenith: '#16263f',
      upperVault: '#101b2e',
      equator: '#0b111c',
      lowerWall: '#090d16',
      nadir: '#070a10',
      skylight: 'rgba(54, 88, 140, 0.34)',
      torchHot: 'rgba(255, 178, 86, 0.94)',
      torchMid: 'rgba(201, 106, 34, 0.56)',
      torchEdge: 'rgba(201, 106, 34, 0.0)',
      arcaneHot: 'rgba(66, 134, 218, 0.72)',
      arcaneMid: 'rgba(40, 104, 184, 0.34)',
      arcaneEdge: 'rgba(40, 104, 184, 0.0)',
      torches: [
        [20, 0.48, 22, 16, 1.0],
        [56, 0.44, 18, 13, 0.88],
        [94, 0.50, 24, 17, 1.0],
        [134, 0.45, 17, 13, 0.84],
        [170, 0.49, 25, 18, 1.0],
        [208, 0.43, 19, 14, 0.92],
        [240, 0.51, 21, 15, 0.95],
      ],
      arcanes: [
        [74, 0.31, 24, 16],
        [192, 0.34, 22, 15],
      ],
    },
    vault: {
      zenith: '#122d36',
      upperVault: '#0d212a',
      equator: '#09131a',
      lowerWall: '#070e14',
      nadir: '#060a0e',
      skylight: 'rgba(42, 106, 124, 0.36)',
      torchHot: 'rgba(255, 180, 90, 0.92)',
      torchMid: 'rgba(204, 110, 36, 0.54)',
      torchEdge: 'rgba(204, 110, 36, 0.0)',
      arcaneHot: 'rgba(58, 150, 184, 0.76)',
      arcaneMid: 'rgba(36, 114, 150, 0.38)',
      arcaneEdge: 'rgba(36, 114, 150, 0.0)',
      torches: [
        [18, 0.49, 21, 15, 0.95],
        [58, 0.45, 18, 13, 0.86],
        [98, 0.50, 24, 17, 1.0],
        [138, 0.46, 17, 13, 0.85],
        [176, 0.48, 23, 16, 0.96],
        [214, 0.44, 19, 14, 0.9],
        [244, 0.51, 20, 15, 0.92],
      ],
      arcanes: [
        [76, 0.30, 26, 17],
        [196, 0.33, 25, 16],
      ],
    },
    ossuary: {
      zenith: '#1b1a30',
      upperVault: '#141326',
      equator: '#0d0b17',
      lowerWall: '#0a0812',
      nadir: '#07060b',
      skylight: 'rgba(72, 64, 126, 0.34)',
      torchHot: 'rgba(255, 166, 70, 0.96)',
      torchMid: 'rgba(204, 92, 28, 0.58)',
      torchEdge: 'rgba(204, 92, 28, 0.0)',
      arcaneHot: 'rgba(78, 112, 210, 0.66)',
      arcaneMid: 'rgba(40, 84, 184, 0.30)',
      arcaneEdge: 'rgba(40, 84, 184, 0.0)',
      torches: [
        [14, 0.49, 22, 16, 1.0],
        [46, 0.44, 18, 13, 0.9],
        [80, 0.51, 24, 17, 1.0],
        [114, 0.46, 19, 14, 0.88],
        [148, 0.50, 25, 18, 1.0],
        [182, 0.44, 18, 13, 0.9],
        [212, 0.49, 23, 16, 0.96],
        [242, 0.46, 19, 14, 0.92],
      ],
      arcanes: [
        [96, 0.30, 22, 15],
        [200, 0.33, 20, 14],
      ],
    },
  };
  const pal = palettes[id] || palettes.crypt;

  // 1. Vertical vault-ceiling -> dark dungeon wall equator -> damp stone floor nadir gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.0, pal.zenith);
  baseGrad.addColorStop(0.26, pal.upperVault);
  baseGrad.addColorStop(0.49, pal.equator);
  baseGrad.addColorStop(0.64, pal.lowerWall);
  baseGrad.addColorStop(1.0, pal.nadir);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle vaulted skylight band near zenith so top helmet & pauldron bevels catch cold moonlight sheen
  const skyBand = ctx.createLinearGradient(0, 0, 0, H * 0.36);
  skyBand.addColorStop(0.0, pal.skylight);
  skyBand.addColorStop(0.45, 'rgba(22, 38, 63, 0.14)');
  skyBand.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = skyBand;
  ctx.fillRect(0, 0, W, H * 0.36);

  // Helper that wraps soft elliptical radial glows cleanly across the 0/360° equirectangular seam
  function drawWrappedGlow(cx, cy, rx, ry, stops, alpha = 1.0) {
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let dx = -W; dx <= W; dx += W) {
      const x = cx + dx;
      if (x + rx < 0 || x - rx > W) continue;
      ctx.save();
      ctx.translate(x, cy);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      for (let i = 0; i < stops.length; i++) {
        grad.addColorStop(stops[i][0], stops[i][1]);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 2. Cold arcane blue accents for cinematic warm-vs-cool metallic specular split
  for (let i = 0; i < pal.arcanes.length; i++) {
    const [ax, ayNorm, rx, ry] = pal.arcanes[i];
    drawWrappedGlow(
      ax,
      ayNorm * H,
      rx,
      ry,
      [
        [0.0, pal.arcaneHot],
        [0.42, pal.arcaneMid],
        [1.0, pal.arcaneEdge],
      ],
      0.85
    );
  }

  // 3. Soft warm flickering-style amber-orange torch reflection pools along the dungeon horizon
  for (let i = 0; i < pal.torches.length; i++) {
    const [tx, tyNorm, rx, ry, strength] = pal.torches[i];
    const ty = tyNorm * H;
    // Wide warm amber reflection aura
    drawWrappedGlow(
      tx,
      ty,
      rx * 1.35,
      ry * 1.25,
      [
        [0.0, pal.torchMid],
        [0.5, 'rgba(182, 86, 24, 0.22)'],
        [1.0, pal.torchEdge],
      ],
      strength * 0.85
    );
    // Bright warm amber-gold core highlight for crisp specular glints on steel blades & pauldrons
    drawWrappedGlow(
      tx,
      ty,
      rx * 0.58,
      ry * 0.56,
      [
        [0.0, '#ffaa48'],
        [0.35, pal.torchHot],
        [0.75, pal.torchMid],
        [1.0, pal.torchEdge],
      ],
      strength
    );
    // Faint warm damp-floor bounce below each torch pool
    drawWrappedGlow(
      tx,
      H * 0.72,
      rx * 0.95,
      ry * 0.45,
      [
        [0.0, 'rgba(201, 106, 34, 0.18)'],
        [1.0, 'rgba(201, 106, 34, 0.0)'],
      ],
      strength * 0.7
    );
  }

  ctx.restore();

  const envTex = new THREE.CanvasTexture(canvas);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  if ('SRGBColorSpace' in THREE) {
    envTex.colorSpace = THREE.SRGBColorSpace;
  } else if ('sRGBEncoding' in THREE) {
    envTex.encoding = THREE.sRGBEncoding;
  }
  envTex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const prevAutoClear = renderer.autoClear;
  let pmremRT = null;
  try {
    renderer.autoClear = true;
    pmremRT = pmrem.fromEquirectangular(envTex);
  } finally {
    renderer.autoClear = prevAutoClear;
    envTex.dispose();
    pmrem.dispose();
  }
  return pmremRT;
}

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
  renderer.physicallyCorrectLights = false;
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
  scene.background = new THREE.Color(0x04070e);
  scene.fog = new THREE.FogExp2(0x04070e, 0.015);

  // True Isometric Long-Lens Perspective Camera (sharp linear depth gradient for tilt-shift)
  const camera = new THREE.PerspectiveCamera(23, width / height, 10, 75);
  camera.position.copy(CAM_OFFSET);
  camera.lookAt(0, 0.45, 0);

  // Lighting Rig: LIGHT IS THE STAR (deep cold shadows vs. rich warm torchlight)
  const hemiLight = new THREE.HemisphereLight(0x2c4268, 0x0d1422, 0.38);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0x46638f, 0.18);
  rimLight.position.copy(RIM_OFFSET);
  scene.add(rimLight);
  scene.add(rimLight.target);

  // Primary player torch light casting razor-crisp real-time 2048x2048 shadows
  const torchLight = new THREE.PointLight(0xff8e28, 5.0, 19.5, 1.5);
  torchLight.castShadow = true;
  torchLight.shadow.mapSize.set(2048, 2048);
  torchLight.shadow.bias = -0.0008;
  torchLight.shadow.normalBias = 0.025;
  torchLight.shadow.camera.near = 0.22;
  torchLight.shadow.camera.far = 19.5;
  scene.add(torchLight);

  // Soft additive radial glow halo around the hero's moving torch flickering in sync with PointLight
  const heroTorchGlowTex = createSoftGlowTexture();
  const heroTorchGlowMat = new THREE.SpriteMaterial({
    map: heroTorchGlowTex,
    color: 0xff8a26,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const heroTorchGlow = new THREE.Sprite(heroTorchGlowMat);
  heroTorchGlow.scale.set(1.42, 1.42, 1);
  heroTorchGlow.renderOrder = 6;
  scene.add(heroTorchGlow);

  // Depth-tunable warm amber-copper torch flicker color endpoints
  const WARM_TORCH_LOW = new THREE.Color(0xff6e14);
  const WARM_TORCH_HIGH = new THREE.Color(0xffa838);
  const HERO_FILL_BASE = new THREE.Color(0xff8830);
  const torchColorLow = WARM_TORCH_LOW.clone();
  const torchColorHigh = WARM_TORCH_HIGH.clone();
  const torchColorCur = new THREE.Color(0xff8e28);

  // Restrained warm amber bounce near hero so armor and helmet never blow out white
  const heroFillLight = new THREE.PointLight(0xff8830, 0.10, 3.8, 1.6);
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
  let pointerAttackQueued = false;
  let pointerPotionQueued = false;
  let pointerAimAngle = null;
  let gameOver = false;
  let autoPlayMode = false;

  const clickRaycaster = new THREE.Raycaster();
  const clickNdc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const floorHitPoint = new THREE.Vector3();

  function unlockAudioOnGesture() {
    if (!audio.isUnlocked()) {
      audio.unlock();
      hud.setSoundState(audio.isUnlocked(), audio.isMuted());
    }
  }

  function restartRun() {
    gameOver = false;
    transitionState = null;
    fadeAmount = 0;
    damageFlash = 0;
    keys.clear();
    pointerAttackQueued = false;
    pointerPotionQueued = false;
    pointerAimAngle = null;
    hud.hideGameOver?.();
    loadLevel(1, null, true);
  }

  window.addEventListener('contextmenu', (e) => {
    if (e.target === renderer.domElement) {
      e.preventDefault();
    }
  });
  window.addEventListener('pointerdown', (e) => {
    unlockAudioOnGesture();
    if (gameOver) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (e.button === 2) {
      pointerPotionQueued = true;
      return;
    }
    if (e.button === 0) {
      pointerAttackQueued = true;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && world && world.player) {
        clickNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        clickNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        clickRaycaster.setFromCamera(clickNdc, camera);
        if (clickRaycaster.ray.intersectPlane(floorPlane, floorHitPoint)) {
          const dx = floorHitPoint.x - world.player.x;
          const dz = floorHitPoint.z - world.player.z;
          if (Math.hypot(dx, dz) > 0.15) {
            pointerAimAngle = Math.atan2(dx, dz);
          }
        }
      }
    }
  });
  window.addEventListener('keydown', (e) => {
    unlockAudioOnGesture();
    if (e.code === 'KeyM') {
      const muted = audio.toggleMute();
      hud.setSoundState(audio.isUnlocked(), muted);
      return;
    }
    if (gameOver && (e.code === 'KeyR' || e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      restartRun();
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

    let attack = keys.has('Space') || keys.has('KeyJ') || keys.has('Enter') || pointerAttackQueued;
    let potion = keys.has('KeyQ') || keys.has('KeyE') || keys.has('KeyH') || pointerPotionQueued;
    const aimAngle = pointerAttackQueued ? pointerAimAngle : null;
    pointerAttackQueued = false;
    pointerPotionQueued = false;
    pointerAimAngle = null;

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
      aimAngle,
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
      controlMode: base.controlMode ?? p?.controlMode ?? 'manual',
      boss,
    };
  }

  // Cached procedural PMREM environment maps keyed by theme.id (instant transitions, zero GPU leak)
  const envMapCache = new Map();
  let activeEnvThemeId = null;

  function applyCryptEnvMap(theme) {
    const themeId = (theme && theme.id) || 'crypt';
    if (themeId === activeEnvThemeId && envMapCache.has(themeId)) {
      const cached = envMapCache.get(themeId);
      if (cached && scene.environment !== cached.texture) {
        scene.environment = cached.texture;
      }
      return;
    }

    let pmremRT = envMapCache.get(themeId);
    if (!pmremRT) {
      pmremRT = createCryptEnvMap(renderer, theme);
      if (pmremRT) {
        // Safety eviction cap so arbitrary dynamic theme keys never leak GPU memory
        if (envMapCache.size >= 6) {
          for (const [oldKey, oldRT] of envMapCache.entries()) {
            if (oldKey !== themeId && oldKey !== activeEnvThemeId) {
              if (oldRT && typeof oldRT.dispose === 'function') oldRT.dispose();
              envMapCache.delete(oldKey);
              break;
            }
          }
        }
        envMapCache.set(themeId, pmremRT);
      }
    }

    scene.environment = pmremRT ? pmremRT.texture : null;
    activeEnvThemeId = themeId;
  }

  function disposeCryptEnvMaps() {
    scene.environment = null;
    activeEnvThemeId = null;
    for (const rt of envMapCache.values()) {
      if (rt && typeof rt.dispose === 'function') rt.dispose();
    }
    envMapCache.clear();
  }
  window.addEventListener('beforeunload', disposeCryptEnvMaps);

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
    hemiLight.intensity = theme.hemiIntensity * 0.97;

    rimLight.color.setHex(theme.rimColor);
    rimLight.intensity = theme.rimIntensity * 1.12;

    // Keep rich warm amber-copper torch endpoints while preserving per-depth atmosphere variation
    if (theme.id === 'crypt') {
      torchColorLow.copy(WARM_TORCH_LOW);
      torchColorHigh.copy(WARM_TORCH_HIGH);
    } else {
      torchColorLow.setHex(theme.torchLow).lerp(WARM_TORCH_LOW, 0.42);
      torchColorHigh.setHex(theme.torchHigh).lerp(WARM_TORCH_HIGH, 0.42);
    }
    heroFillLight.color.copy(HERO_FILL_BASE).lerp(torchColorLow, 0.25);

    applyCryptEnvMap(theme);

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
    onFloatingText(x, y, z, text, kind) {
      hud.spawnFloatingText?.(x, y, z, text, kind);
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
    onPlayerDeath(stats) {
      gameOver = true;
      hud.showGameOver?.(buildHudStats(stats), restartRun);
    },
  };

  function loadLevel(depth, carryStats = null, showBanner = true) {
    gameOver = false;
    hud.hideGameOver?.();
    hud.clearFloatingTexts?.();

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
    if (autoPlayMode && typeof world.setAutoPlay === 'function') {
      world.setAutoPlay(true);
    }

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

    torchLight.intensity = (4.6 + flicker01 * 0.9) * intensityScale;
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
    heroTorchGlowMat.opacity = (0.24 + flicker01 * 0.08) * Math.min(1.18, intensityScale);

    // Restrained warm amber hero bounce so metallic armor & helmet stay richly shaded
    heroFillLight.position.set(px + 0.55, py + 2.1, pz + 0.55);
    heroFillLight.intensity = 0.095 + 0.015 * flicker01;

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

    // Update 3D-to-2D projected floating combat text using the freshly updated camera
    hud.updateFloatingTexts?.(camera, dt);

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

    // Render 3D scene -> reduced-res RT -> SSAO + selective bloom + highlight-weighted tilt-shift + Bayer dither
    postProcess.render(scene, camera, simTime, {
      fade: fadeAmount,
      damageFlash,
      cameraNear: camera.near,
      cameraFar: camera.far,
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
              controlMode: p.controlMode || 'manual',
              dead: !!p.dead,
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
    setAutoPlay(enabled) {
      autoPlayMode = !!enabled;
      if (world && typeof world.setAutoPlay === 'function') {
        world.setAutoPlay(autoPlayMode);
      }
      return autoPlayMode;
    },
    restartRun() {
      restartRun();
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
