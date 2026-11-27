const THREE = globalThis.THREE;

// ============================================================================
// TORCHLIGHT DEPTHS — Pooled InstancedMesh Particle & VFX System
// Warm drifting torch embers & motion ribbon, rising smoke wisps, low-lying
// atmospheric dungeon floor mist wisps, footstep stone dust puffs, slime
// landing splash droplets, 3-hit combo sword sparks, boss ground-slam
// shockwave, lingering-then-fading battle aftermath (~4.5s bones & darkened
// mossy slime splatters), chest gold sparkles, heal rings & key shimmer.
// ============================================================================

const MAX_GLOW = 960;
const MAX_SOLID = 440;
const MAX_MIST = 48;
const MAX_RINGS = 12;
const MAX_SCORCH = 10;

const EMBER_COLORS = [0xff7a20, 0xff9a30, 0xffbe4d, 0xffe07a];
const DUST_COLORS = [0xd8a862, 0xebc27c, 0xc49456, 0x8ea0b8];
const STONE_DUST_COLORS = [0x6a645d, 0x56524c, 0x7a7368, 0x4b4844];
const SMOKE_COLORS = [0x2a2426, 0x342c2a, 0x221e22];
const SLIME_COLORS = [0x0c2015, 0x122c1d, 0x1a381b, 0x26461c];
const BONE_COLORS = [0xb2a58c, 0x998c74, 0xc2b69c, 0x7e725e];
const GOLD_COLORS = [0xffcf48, 0xffe680, 0xf2a92c, 0xfff4bd];
const HEAL_EMERALD_COLORS = [0x58ee94, 0x35c976, 0x9cf8be, 0xffe07a, 0xffc652];
const KEY_COLORS = [0xffd86b, 0x7ad7ff, 0xfff2b8, 0x5ab8f5];
const MIST_COLORS = [0x4a6282, 0x3e5472, 0x546e90, 0x425a78];

function pick(arr) {
  return arr[(Math.random() * arr.length) | 0];
}

function getPosXYZ(item, out) {
  if (!item) return false;
  if (typeof item.x === 'number' && typeof item.z === 'number') {
    out.set(item.x, typeof item.y === 'number' ? item.y : 1.5, item.z);
    return true;
  }
  if (item.position && typeof item.position.x === 'number') {
    out.set(item.position.x, item.position.y ?? 1.5, item.position.z);
    return true;
  }
  if (typeof item.getWorldPosition === 'function') {
    item.getWorldPosition(out);
    return true;
  }
  if (item.mesh && typeof item.mesh.getWorldPosition === 'function') {
    item.mesh.getWorldPosition(out);
    return true;
  }
  return false;
}

/**
 * Procedural soft radial cloud wisp CanvasTexture for low-lying dungeon floor mist.
 * Layered off-center radial lobes produce organic damp haze with zero quad-edge seams.
 */
function createMistTexture() {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 0.50, y: 0.50, r: 0.44, a: 0.62 },
    { x: 0.37, y: 0.46, r: 0.32, a: 0.40 },
    { x: 0.64, y: 0.54, r: 0.30, a: 0.38 },
    { x: 0.52, y: 0.36, r: 0.28, a: 0.32 },
    { x: 0.44, y: 0.63, r: 0.27, a: 0.30 },
  ];

  for (let i = 0; i < puffs.length; i++) {
    const pf = puffs[i];
    const cx = pf.x * size;
    const cy = pf.y * size;
    const rad = pf.r * size;
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.06, cx, cy, rad);
    grad.addColorStop(0.0, `rgba(255, 255, 255, ${pf.a})`);
    grad.addColorStop(0.42, `rgba(255, 255, 255, ${(pf.a * 0.48).toFixed(3)})`);
    grad.addColorStop(0.76, `rgba(255, 255, 255, ${(pf.a * 0.12).toFixed(3)})`);
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural radial charred soot crater + glowing inner ember fissure CanvasTextures
 * for lingering Crypt Warden Ground-Slam battle scars. Deterministic LCG so textures
 * never perturb simulation Math.random() state.
 */
function createScorchTextures() {
  if (typeof document === 'undefined') return { charTex: null, emberTex: null };

  const size = 192;
  const half = size * 0.5;
  let seed = 0x51a7c93;
  function nextRand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // 1. Dark charred stone & radial soot blast texture
  const charCanvas = document.createElement('canvas');
  charCanvas.width = size;
  charCanvas.height = size;
  const cctx = charCanvas.getContext('2d');
  cctx.clearRect(0, 0, size, size);

  const baseGrad = cctx.createRadialGradient(half, half, size * 0.04, half, half, half * 0.94);
  baseGrad.addColorStop(0.0, 'rgba(6, 5, 8, 0.95)');
  baseGrad.addColorStop(0.34, 'rgba(10, 9, 13, 0.82)');
  baseGrad.addColorStop(0.64, 'rgba(16, 14, 18, 0.44)');
  baseGrad.addColorStop(0.86, 'rgba(18, 15, 19, 0.12)');
  baseGrad.addColorStop(1.0, 'rgba(18, 15, 19, 0.0)');
  cctx.fillStyle = baseGrad;
  cctx.fillRect(0, 0, size, size);

  // Irregular radial soot streaks & scorched stone lobes
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + (nextRand() - 0.5) * 0.25;
    const len = half * (0.58 + nextRand() * 0.34);
    const width = 6 + nextRand() * 14;
    cctx.save();
    cctx.translate(half, half);
    cctx.rotate(ang);
    const sGrad = cctx.createLinearGradient(0, 0, len, 0);
    sGrad.addColorStop(0.0, 'rgba(5, 4, 7, 0.72)');
    sGrad.addColorStop(0.55, 'rgba(11, 9, 13, 0.34)');
    sGrad.addColorStop(1.0, 'rgba(14, 12, 16, 0.0)');
    cctx.fillStyle = sGrad;
    cctx.beginPath();
    cctx.moveTo(0, -width * 0.45);
    cctx.lineTo(len, -width * 0.08);
    cctx.lineTo(len, width * 0.08);
    cctx.lineTo(0, width * 0.45);
    cctx.closePath();
    cctx.fill();
    cctx.restore();
  }

  // 2. Glowing inner molten ember fissure crack texture (drawn additively over char disc)
  const emberCanvas = document.createElement('canvas');
  emberCanvas.width = size;
  emberCanvas.height = size;
  const ectx = emberCanvas.getContext('2d');
  ectx.clearRect(0, 0, size, size);

  const coreGrad = ectx.createRadialGradient(half, half, 2, half, half, half * 0.62);
  coreGrad.addColorStop(0.0, 'rgba(255, 232, 156, 0.88)');
  coreGrad.addColorStop(0.24, 'rgba(255, 118, 30, 0.60)');
  coreGrad.addColorStop(0.58, 'rgba(204, 40, 12, 0.18)');
  coreGrad.addColorStop(1.0, 'rgba(180, 26, 8, 0.0)');
  ectx.fillStyle = coreGrad;
  ectx.fillRect(0, 0, size, size);

  // Branching jagged molten fissure cracks radiating from impact center
  const cracks = [];
  const crackCount = 9;
  for (let i = 0; i < crackCount; i++) {
    const baseAng = (i / crackCount) * Math.PI * 2 + (nextRand() - 0.5) * 0.34;
    const maxR = half * (0.46 + nextRand() * 0.36);
    const pts = [[half, half]];
    const segs = 5;
    let curAng = baseAng;
    for (let s = 1; s <= segs; s++) {
      curAng += (nextRand() - 0.5) * 0.36;
      const r = (s / segs) * maxR;
      pts.push([half + Math.cos(curAng) * r, half + Math.sin(curAng) * r]);
    }
    cracks.push(pts);

    // Occasional secondary fork off mid-crack
    if (i % 2 === 0 && pts.length >= 3) {
      const forkStart = pts[2];
      const forkAng = curAng + (nextRand() < 0.5 ? 0.55 : -0.55);
      const fLen = maxR * 0.34;
      cracks.push([
        forkStart,
        [
          forkStart[0] + Math.cos(forkAng) * fLen * 0.55,
          forkStart[1] + Math.sin(forkAng) * fLen * 0.55,
        ],
        [
          forkStart[0] + Math.cos(forkAng + (nextRand() - 0.5) * 0.3) * fLen,
          forkStart[1] + Math.sin(forkAng + (nextRand() - 0.5) * 0.3) * fLen,
        ],
      ]);
    }
  }

  function strokeCracks(ctx, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < cracks.length; i++) {
      const pts = cracks[i];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < pts.length; j++) {
        ctx.lineTo(pts[j][0], pts[j][1]);
      }
      ctx.stroke();
    }
  }

  // Etch dark fracture lines into the cooled char texture as well
  strokeCracks(cctx, 'rgba(3, 2, 5, 0.78)', 2.4);

  // Two-pass glowing molten fissure bloom + hot core filament
  strokeCracks(ectx, 'rgba(255, 86, 20, 0.74)', 4.4);
  strokeCracks(ectx, 'rgba(255, 240, 176, 0.94)', 1.5);

  // Scattered glowing micro-cinders inside the scorch zone
  for (let i = 0; i < 18; i++) {
    const a = nextRand() * Math.PI * 2;
    const r = half * (0.12 + nextRand() * 0.56);
    const cx = half + Math.cos(a) * r;
    const cy = half + Math.sin(a) * r;
    const cr = 1.2 + nextRand() * 2.2;
    const g = ectx.createRadialGradient(cx, cy, 0.2, cx, cy, cr * 2.1);
    g.addColorStop(0.0, 'rgba(255, 232, 152, 0.9)');
    g.addColorStop(0.5, 'rgba(255, 96, 24, 0.45)');
    g.addColorStop(1.0, 'rgba(255, 60, 12, 0.0)');
    ectx.fillStyle = g;
    ectx.beginPath();
    ectx.arc(cx, cy, cr * 2.1, 0, Math.PI * 2);
    ectx.fill();
  }

  function makeTex(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  return {
    charTex: makeTex(charCanvas),
    emberTex: makeTex(emberCanvas),
  };
}

export function createParticleSystem(scene) {
  // Pool 1: Glowing/Emissive Particles (embers, dust motes, sparks, magic shimmer)
  const glowGeo = new THREE.OctahedronGeometry(0.5, 0);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowMesh = new THREE.InstancedMesh(glowGeo, glowMat, MAX_GLOW);
  glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  glowMesh.frustumCulled = false;
  glowMesh.setColorAt(0, new THREE.Color(0xffffff));
  glowMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  glowMesh.count = 0;
  scene.add(glowMesh);

  // Pool 2: Solid/Debris Particles (lingering bone shards, slime splatters, dust puffs, smoke wisps)
  const solidGeo = new THREE.BoxGeometry(1, 1, 1);
  const solidMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.05,
  });
  const solidMesh = new THREE.InstancedMesh(solidGeo, solidMat, MAX_SOLID);
  solidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  solidMesh.frustumCulled = false;
  solidMesh.castShadow = false;
  solidMesh.receiveShadow = true;
  solidMesh.setColorAt(0, new THREE.Color(0xffffff));
  solidMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  solidMesh.count = 0;
  scene.add(solidMesh);

  // Pool 3: Low-Lying Atmospheric Dungeon Ground Mist Wisps (1 draw call InstancedMesh)
  // Soft cool mist-slate (0x4a6282) horizontal cloud wisps hugging y = 0.08..0.38
  // at very low opacity (~0.045-0.085) so flagstones remain crisp and readable.
  const mistTex = createMistTexture();
  const mistGeo = new THREE.PlaneGeometry(1, 1);
  mistGeo.rotateX(-Math.PI * 0.5);
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: mistTex,
    transparent: true,
    opacity: 0.072,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, MAX_MIST);
  mistMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mistMesh.frustumCulled = false;
  mistMesh.renderOrder = 1;
  mistMesh.setColorAt(0, new THREE.Color(0x4a6282));
  mistMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mistMesh.count = 0;
  scene.add(mistMesh);

  const mistItems = new Array(MAX_MIST);
  for (let i = 0; i < MAX_MIST; i++) {
    mistItems[i] = {
      active: false,
      x: 0, y: 0.16, z: 0,
      vx: 0, vy: 0, vz: 0,
      ry: 0, vry: 0,
      tiltX: 0, tiltZ: 0,
      sx: 2.8, sz: 2.4,
      age: 0, life: 7.0,
      curlPhase: 0,
      intensity: 1.0,
      color: new THREE.Color(0x4a6282),
    };
  }
  let mistCursor = 0;
  let mistSeeded = false;
  let mistSpawnAcc = 0;

  function spawnMistWisp(centerX, centerZ, initialAgeFrac = 0) {
    let m = null;
    for (let step = 0; step < MAX_MIST; step++) {
      const idx = (mistCursor + step) % MAX_MIST;
      if (!mistItems[idx].active) {
        mistCursor = (idx + 1) % MAX_MIST;
        m = mistItems[idx];
        break;
      }
    }
    if (!m) {
      m = mistItems[mistCursor];
      mistCursor = (mistCursor + 1) % MAX_MIST;
    }

    const ang = Math.random() * Math.PI * 2;
    const dist = 1.4 + Math.sqrt(Math.random()) * 10.6; // Spread smoothly within ~12 units of hero
    const driftAng = Math.random() * Math.PI * 2;
    const driftSpd = 0.12 + Math.random() * 0.22;

    m.active = true;
    m.x = centerX + Math.cos(ang) * dist;
    m.y = 0.08 + Math.random() * 0.30; // Hugs y = 0.08..0.38 above flagstones
    m.z = centerZ + Math.sin(ang) * dist;
    m.vx = Math.cos(driftAng) * driftSpd;
    m.vy = (Math.random() - 0.45) * 0.015;
    m.vz = Math.sin(driftAng) * driftSpd;
    m.ry = Math.random() * Math.PI * 2;
    m.vry = (Math.random() - 0.5) * 0.16;
    m.tiltX = (Math.random() - 0.5) * 0.08;
    m.tiltZ = (Math.random() - 0.5) * 0.08;
    m.sx = 2.3 + Math.random() * 2.1;
    m.sz = 2.0 + Math.random() * 1.9;
    m.life = 5.8 + Math.random() * 4.0;
    m.age = initialAgeFrac * m.life;
    m.curlPhase = Math.random() * Math.PI * 2;
    // Maps material opacity 0.072 across effective ~0.045..0.085 per wisp
    m.intensity = 0.64 + Math.random() * 0.54;
    m.color.setHex(pick(MIST_COLORS));
  }

  function createPool(maxCount) {
    const items = new Array(maxCount);
    for (let i = 0; i < maxCount; i++) {
      items[i] = {
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        sx: 0.06, sy: 0.06, sz: 0.06,
        age: 0,
        life: 1,
        fadeFrac: 0.28,
        growRate: 0,
        gravity: 0,
        drag: 0.98,
        bounce: 0,
        splat: false,
        splatted: false,
        swirl: 0,
        swirlPhase: 0,
        color: new THREE.Color(0xffffff),
      };
    }
    return { items, cursor: 0, maxCount };
  }

  const glowPool = createPool(MAX_GLOW);
  const solidPool = createPool(MAX_SOLID);

  // Pool 4: Expanding Ground Shockwave Rings (MAX_RINGS = 12 thin ring meshes at y = 0.035)
  const ringGeo = new THREE.RingGeometry(0.82, 1.0, 44);
  ringGeo.rotateX(-Math.PI * 0.5);
  const ringItems = new Array(MAX_RINGS);
  for (let i = 0; i < MAX_RINGS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc858,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.set(0, 0.035 + i * 0.0004, 0);
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    ringItems[i] = {
      active: false,
      x: 0,
      z: 0,
      yOffset: 0.035 + i * 0.0004,
      startRadius: 0.2,
      maxRadius: 1.6,
      age: 0,
      delay: 0,
      duration: 0.3,
      mesh,
      mat,
    };
  }

  // Pool 5: Lingering Charred Arena Scorch Decals (MAX_SCORCH = 10 at y = 0.016)
  const { charTex: scorchCharTex, emberTex: scorchEmberTex } = createScorchTextures();
  const scorchGeo = new THREE.PlaneGeometry(2, 2);
  scorchGeo.rotateX(-Math.PI * 0.5);
  const scorchItems = new Array(MAX_SCORCH);
  const scorchHotColor = new THREE.Color(0xff9b38);
  const scorchCoolColor = new THREE.Color(0xb8240a);
  for (let i = 0; i < MAX_SCORCH; i++) {
    const charMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: scorchCharTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const charMesh = new THREE.Mesh(scorchGeo, charMat);
    charMesh.position.set(0, 0.016 + i * 0.0003, 0);
    charMesh.renderOrder = 1;
    charMesh.frustumCulled = false;
    charMesh.visible = false;
    scene.add(charMesh);

    const emberMat = new THREE.MeshBasicMaterial({
      color: 0xff9b38,
      map: scorchEmberTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const emberMesh = new THREE.Mesh(scorchGeo, emberMat);
    emberMesh.position.set(0, 0.019 + i * 0.0003, 0);
    emberMesh.renderOrder = 2;
    emberMesh.frustumCulled = false;
    emberMesh.visible = false;
    scene.add(emberMesh);

    scorchItems[i] = {
      active: false,
      x: 0,
      z: 0,
      charY: 0.016 + i * 0.0003,
      emberY: 0.019 + i * 0.0003,
      radius: 2.3,
      rotY: 0,
      age: 0,
      hotDuration: 1.5,
      coolDuration: 9.0,
      fadeDuration: 1.6,
      totalLife: 12.1,
      charMesh,
      charMat,
      emberMesh,
      emberMat,
    };
  }
  let scorchSeq = 0;

  function alloc(pool) {
    for (let step = 0; step < pool.maxCount; step++) {
      const idx = (pool.cursor + step) % pool.maxCount;
      if (!pool.items[idx].active) {
        pool.cursor = (idx + 1) % pool.maxCount;
        return pool.items[idx];
      }
    }
    const p = pool.items[pool.cursor];
    pool.cursor = (pool.cursor + 1) % pool.maxCount;
    return p;
  }

  function spawnParticle(pool, opts) {
    const p = alloc(pool);
    p.active = true;
    p.x = opts.x ?? 0;
    p.y = opts.y ?? 0.5;
    p.z = opts.z ?? 0;
    p.vx = opts.vx ?? 0;
    p.vy = opts.vy ?? 0;
    p.vz = opts.vz ?? 0;
    p.rx = opts.rx ?? Math.random() * Math.PI * 2;
    p.ry = opts.ry ?? Math.random() * Math.PI * 2;
    p.rz = opts.rz ?? Math.random() * Math.PI * 2;
    p.vrx = opts.vrx ?? 0;
    p.vry = opts.vry ?? 0;
    p.vrz = opts.vrz ?? 0;
    const baseS = opts.size ?? 0.06;
    p.sx = opts.sx ?? baseS;
    p.sy = opts.sy ?? baseS;
    p.sz = opts.sz ?? baseS;
    p.age = 0;
    p.life = opts.life ?? 0.8;
    p.fadeFrac = opts.fadeFrac ?? 0.28;
    p.growRate = opts.growRate ?? 0;
    p.gravity = opts.gravity ?? 0;
    p.drag = opts.drag ?? 0.97;
    p.bounce = opts.bounce ?? 0;
    p.splat = !!opts.splat;
    p.splatted = false;
    p.swirl = opts.swirl ?? 0;
    p.swirlPhase = Math.random() * Math.PI * 2;
    p.color.setHex(opts.color ?? 0xffffff);
    return p;
  }

  // ---- Public Emitters ----

  function emitEmbers(pos, count = 3, spread = 0.14) {
    if (!pos) return;
    const px = pos.x ?? 0;
    const py = pos.y ?? 1.3;
    const pz = pos.z ?? 0;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      spawnParticle(glowPool, {
        x: px + Math.cos(ang) * r,
        y: py + (Math.random() - 0.3) * 0.14,
        z: pz + Math.sin(ang) * r,
        vx: (Math.random() - 0.5) * 0.52,
        vy: 0.85 + Math.random() * 1.15,
        vz: (Math.random() - 0.5) * 0.52,
        size: 0.040 + Math.random() * 0.042,
        life: 0.62 + Math.random() * 0.68,
        gravity: 0.42,
        drag: 0.965,
        swirl: 1.05 + Math.random() * 0.85,
        color: pick(EMBER_COLORS),
      });
    }
  }

  function emitFootstepDust(pos, isHeavy = false) {
    if (!pos) return;
    const px = pos.x ?? 0;
    const pz = pos.z ?? 0;
    const count = isHeavy ? 8 : 3;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = isHeavy ? (1.1 + Math.random() * 1.9) : (0.35 + Math.random() * 0.65);
      const rad = isHeavy ? 0.38 : 0.14;
      spawnParticle(solidPool, {
        x: px + Math.cos(ang) * rad,
        y: 0.06 + Math.random() * 0.05,
        z: pz + Math.sin(ang) * rad,
        vx: Math.cos(ang) * spd,
        vy: isHeavy ? (0.45 + Math.random() * 0.75) : (0.22 + Math.random() * 0.32),
        vz: Math.sin(ang) * spd,
        vrx: (Math.random() - 0.5) * 4,
        vry: (Math.random() - 0.5) * 4,
        vrz: (Math.random() - 0.5) * 4,
        size: isHeavy ? (0.14 + Math.random() * 0.11) : (0.065 + Math.random() * 0.045),
        life: isHeavy ? (0.50 + Math.random() * 0.28) : (0.28 + Math.random() * 0.18),
        fadeFrac: 0.55,
        growRate: isHeavy ? 0.85 : 0.55,
        gravity: -0.9,
        drag: 0.89,
        color: pick(STONE_DUST_COLORS),
      });
    }
    if (isHeavy) {
      for (let i = 0; i < 4; i++) {
        const ang = Math.random() * Math.PI * 2;
        spawnParticle(glowPool, {
          x: px + Math.cos(ang) * 0.35,
          y: 0.12,
          z: pz + Math.sin(ang) * 0.35,
          vx: Math.cos(ang) * 1.4,
          vy: 0.5 + Math.random() * 0.8,
          vz: Math.sin(ang) * 1.4,
          size: 0.04,
          life: 0.25 + Math.random() * 0.15,
          gravity: -2.5,
          color: 0xff8c30,
        });
      }
    }
  }

  function emitSlimeSplash(pos) {
    if (!pos) return;
    const px = pos.x ?? 0;
    const pz = pos.z ?? 0;
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.85 + Math.random() * 1.55;
      spawnParticle(solidPool, {
        x: px + Math.cos(ang) * 0.24,
        y: 0.10,
        z: pz + Math.sin(ang) * 0.24,
        vx: Math.cos(ang) * spd,
        vy: 0.95 + Math.random() * 1.25,
        vz: Math.sin(ang) * spd,
        size: 0.055 + Math.random() * 0.038,
        life: 0.55 + Math.random() * 0.35,
        fadeFrac: 0.38,
        gravity: -12.5,
        splat: true,
        drag: 0.95,
        color: pick(SLIME_COLORS),
      });
    }
    for (let i = 0; i < 3; i++) {
      const ang = Math.random() * Math.PI * 2;
      spawnParticle(glowPool, {
        x: px + Math.cos(ang) * 0.22,
        y: 0.12,
        z: pz + Math.sin(ang) * 0.22,
        vx: Math.cos(ang) * 1.1,
        vy: 0.8 + Math.random() * 0.9,
        vz: Math.sin(ang) * 1.1,
        size: 0.036 + Math.random() * 0.022,
        life: 0.24 + Math.random() * 0.18,
        gravity: -8.5,
        color: 0xbef552,
      });
    }
  }

  function emitGroundSlam(pos, radius = 2.85) {
    if (!pos) return;
    const px = pos.x ?? 0;
    const pz = pos.z ?? 0;

    // Expanding radial shockwave spark ring
    const ringCount = 34;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.1;
      const spd = radius * 2.35 + Math.random() * 1.8;
      spawnParticle(glowPool, {
        x: px + Math.cos(ang) * 0.45,
        y: 0.16,
        z: pz + Math.sin(ang) * 0.45,
        vx: Math.cos(ang) * spd,
        vy: 0.9 + Math.random() * 2.3,
        vz: Math.sin(ang) * spd,
        sx: 0.065,
        sy: 0.065,
        sz: 0.13 + Math.random() * 0.08,
        ry: ang,
        size: 0.085 + Math.random() * 0.06,
        life: 0.34 + Math.random() * 0.26,
        gravity: -9.5,
        bounce: 0.34,
        drag: 0.91,
        color: i % 3 === 0 ? 0xfff4b8 : (i % 2 === 0 ? 0xff7020 : 0xff3b18),
      });
    }

    // Flagstone dust & flying stone debris chips
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 3.8;
      const isChip = i < 8;
      spawnParticle(solidPool, {
        x: px + Math.cos(ang) * (0.3 + Math.random() * 0.5),
        y: 0.14,
        z: pz + Math.sin(ang) * (0.3 + Math.random() * 0.5),
        vx: Math.cos(ang) * spd,
        vy: isChip ? (2.8 + Math.random() * 3.2) : (0.7 + Math.random() * 1.1),
        vz: Math.sin(ang) * spd,
        vrx: (Math.random() - 0.5) * 12,
        vry: (Math.random() - 0.5) * 12,
        vrz: (Math.random() - 0.5) * 12,
        size: isChip ? (0.08 + Math.random() * 0.06) : (0.18 + Math.random() * 0.14),
        life: isChip ? (1.2 + Math.random() * 0.7) : (0.55 + Math.random() * 0.32),
        fadeFrac: isChip ? 0.25 : 0.5,
        growRate: isChip ? 0 : 0.85,
        gravity: isChip ? -16.5 : -1.2,
        bounce: isChip ? 0.42 : 0,
        drag: isChip ? 0.97 : 0.90,
        color: pick(STONE_DUST_COLORS),
      });
    }
  }

  function emitSlash(pos, angle = 0, radius = 1.45, color = 0xffd28a, opts = null) {
    if (!pos) return;
    const px = pos.x ?? 0;
    const py = (pos.y ?? 0) + 0.86;
    const pz = pos.z ?? 0;
    const isHeavy = !!(opts && opts.heavy);
    const comboStep = opts && typeof opts.comboStep === 'number' ? opts.comboStep : (isHeavy ? 2 : 0);
    const reverse = !!(opts && opts.reverse);
    const count = isHeavy ? 24 : 14;
    const span = isHeavy ? 2.24 : 1.98;
    const dirSign = reverse ? -1 : 1;

    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const sweepU = reverse ? (1 - u) : u;
      const a = angle - span * 0.5 + sweepU * span;
      const r = radius * (isHeavy ? (0.76 + Math.random() * 0.38) : (0.72 + Math.random() * 0.34));
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      const sparkSize = isHeavy ? (0.050 + Math.random() * 0.044) : (0.038 + Math.random() * 0.032);

      // Shape spark height arc to match each combo cut plane (high-to-low, low-to-high, overhead slam)
      let yOff = (Math.random() - 0.5) * 0.16;
      let vy = 0.35 + Math.random() * 0.95;
      if (comboStep === 2) {
        yOff = 0.52 - u * 0.78;
        vy = 0.25 + Math.random() * 1.45;
      } else if (comboStep === 1 || reverse) {
        yOff = -0.22 + u * 0.48;
        vy = 0.75 + Math.random() * 1.15;
      } else {
        yOff = 0.24 - u * 0.42;
        vy = 0.20 + Math.random() * 0.85;
      }

      const tanSpd = (isHeavy ? 1.55 : 1.35) * dirSign;
      spawnParticle(glowPool, {
        x: px + sx * r,
        y: py + yOff,
        z: pz + cz * r,
        vx: sx * (isHeavy ? (2.4 + Math.random() * 2.4) : (1.5 + Math.random() * 1.8)) + cz * tanSpd,
        vy,
        vz: cz * (isHeavy ? (2.4 + Math.random() * 2.4) : (1.5 + Math.random() * 1.8)) - sx * tanSpd,
        sx: sparkSize * 0.68,
        sy: sparkSize * 0.68,
        sz: sparkSize * 1.95,
        ry: a,
        life: isHeavy ? (0.25 + Math.random() * 0.22) : (0.18 + Math.random() * 0.18),
        gravity: -4.8,
        drag: 0.92,
        color: i % 3 === 0 ? 0xfff8dc : (isHeavy ? 0xffb848 : color),
      });
    }
  }

  function emitHitSparks(pos, dirX = 0, dirZ = 0, count = 14, color = 0xffcf82) {
    if (!pos) return;
    const px = pos.x ?? 0;
    const py = (pos.y ?? 0) + 0.75;
    const pz = pos.z ?? 0;
    const dLen = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / dLen;
    const nz = dirZ / dLen;

    const sparkCount = count + 3;
    for (let i = 0; i < sparkCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 4.4;
      const vx = Math.cos(ang) * spd + nx * 2.6;
      const vz = Math.sin(ang) * spd + nz * 2.6;
      const isHotCore = i < 4;
      const s = isHotCore ? (0.036 + Math.random() * 0.026) : (0.044 + Math.random() * 0.044);
      spawnParticle(glowPool, {
        x: px + (Math.random() - 0.5) * 0.16,
        y: py + (Math.random() - 0.5) * 0.22,
        z: pz + (Math.random() - 0.5) * 0.16,
        vx,
        vy: 1.6 + Math.random() * 3.5,
        vz,
        sx: s * 0.72,
        sy: s * 0.72,
        sz: s * 1.85,
        ry: Math.atan2(vx, vz),
        vrx: (Math.random() - 0.5) * 8,
        life: isHotCore ? (0.18 + Math.random() * 0.18) : (0.26 + Math.random() * 0.30),
        gravity: -14.0,
        bounce: 0.38,
        drag: 0.95,
        color: isHotCore ? 0xffffff : (i % 3 === 0 ? 0xfff2c6 : color),
      });
    }

    // Ground knockback dust puffs
    for (let i = 0; i < 4; i++) {
      const ang = Math.random() * Math.PI * 2;
      spawnParticle(solidPool, {
        x: px + Math.cos(ang) * 0.18,
        y: 0.12,
        z: pz + Math.sin(ang) * 0.18,
        vx: Math.cos(ang) * 1.1 + nx * 1.4,
        vy: 0.5 + Math.random() * 0.6,
        vz: Math.sin(ang) * 1.1 + nz * 1.4,
        vrx: 2.0, vry: 2.5, vrz: 1.8,
        size: 0.12 + Math.random() * 0.09,
        life: 0.38 + Math.random() * 0.22,
        growRate: 0.5,
        gravity: -1.4,
        drag: 0.91,
        color: 0x5c5852,
      });
    }
  }

  function emitDeathBurst(pos, type = 'skeleton') {
    if (!pos) return;
    const px = pos.x ?? 0;
    const pz = pos.z ?? 0;
    const t = String(type || 'skeleton').toLowerCase();

    if (t === 'slime' || t === 'ooze') {
      // Bursting dark-moss ooze splatter that lingers ~4.5s on flagstones then shrinks/fades gently
      for (let i = 0; i < 24; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.4 + Math.random() * 3.6;
        spawnParticle(solidPool, {
          x: px + (Math.random() - 0.5) * 0.28,
          y: 0.32 + Math.random() * 0.35,
          z: pz + (Math.random() - 0.5) * 0.28,
          vx: Math.cos(ang) * spd,
          vy: 2.0 + Math.random() * 3.5,
          vz: Math.sin(ang) * spd,
          vrx: (Math.random() - 0.5) * 8,
          vry: (Math.random() - 0.5) * 8,
          vrz: (Math.random() - 0.5) * 8,
          size: 0.08 + Math.random() * 0.06,
          life: 3.4 + Math.random() * 0.8,
          fadeFrac: 0.25,
          gravity: -16.0,
          splat: true,
          drag: 0.97,
          color: pick(SLIME_COLORS),
        });
      }
      // Central dark-emerald splatter pool on floor
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.6;
        spawnParticle(solidPool, {
          x: px + Math.cos(ang) * 0.16,
          y: 0.04,
          z: pz + Math.sin(ang) * 0.16,
          vx: Math.cos(ang) * 0.3,
          vy: -0.5,
          vz: Math.sin(ang) * 0.3,
          size: 0.13 + Math.random() * 0.05,
          life: 3.6 + Math.random() * 0.6,
          fadeFrac: 0.25,
          gravity: -12.0,
          splat: true,
          drag: 0.95,
          color: i % 2 === 0 ? 0x0b1f14 : 0x132e1e,
        });
      }
      for (let i = 0; i < 16; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.4 + Math.random() * 3.0;
        spawnParticle(glowPool, {
          x: px,
          y: 0.38,
          z: pz,
          vx: Math.cos(ang) * spd,
          vy: 1.8 + Math.random() * 2.6,
          vz: Math.sin(ang) * spd,
          size: 0.065 + Math.random() * 0.05,
          life: 0.45 + Math.random() * 0.45,
          gravity: -9.5,
          bounce: 0.25,
          color: i % 2 === 0 ? 0xbef552 : 0x62b046,
        });
      }
      return;
    }

    if (t === 'rat' || t === 'giant_rat') {
      // Dark gritty sewer-fur puffs + fiery crimson/amber sparks
      for (let i = 0; i < 14; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * 2.6;
        spawnParticle(solidPool, {
          x: px + (Math.random() - 0.5) * 0.22,
          y: 0.22 + Math.random() * 0.2,
          z: pz + (Math.random() - 0.5) * 0.22,
          vx: Math.cos(ang) * spd,
          vy: 1.1 + Math.random() * 2.2,
          vz: Math.sin(ang) * spd,
          vrx: (Math.random() - 0.5) * 9,
          vry: (Math.random() - 0.5) * 9,
          vrz: (Math.random() - 0.5) * 9,
          size: 0.13 + Math.random() * 0.10,
          life: 0.55 + Math.random() * 0.35,
          growRate: 0.4,
          gravity: -5.5,
          drag: 0.92,
          color: i % 2 === 0 ? 0x2d231d : 0x1f1814,
        });
      }
      for (let i = 0; i < 14; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.8 + Math.random() * 3.4;
        spawnParticle(glowPool, {
          x: px,
          y: 0.32,
          z: pz,
          vx: Math.cos(ang) * spd,
          vy: 1.6 + Math.random() * 2.6,
          vz: Math.sin(ang) * spd,
          size: 0.05 + Math.random() * 0.04,
          life: 0.32 + Math.random() * 0.28,
          gravity: -11.0,
          color: i % 2 === 0 ? 0xff2a18 : 0xffbe62,
        });
      }
      return;
    }

    if (t === 'boss' || t === 'crypt_warden' || t === 'bone_lord') {
      // Dramatic explosion of blackened iron shards, charred bones & horned skull + molten shockwave!
      for (let i = 0; i < 30; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.6 + Math.random() * 5.4;
        spawnParticle(solidPool, {
          x: px + (Math.random() - 0.5) * 0.5,
          y: 0.7 + Math.random() * 1.4,
          z: pz + (Math.random() - 0.5) * 0.5,
          vx: Math.cos(ang) * spd,
          vy: 3.4 + Math.random() * 5.2,
          vz: Math.sin(ang) * spd,
          vrx: (Math.random() - 0.5) * 14,
          vry: (Math.random() - 0.5) * 14,
          vrz: (Math.random() - 0.5) * 14,
          sx: 0.075, sy: 0.075, sz: 0.28 + Math.random() * 0.22,
          life: 4.4 + Math.random() * 0.9,
          fadeFrac: 0.18,
          gravity: -18.5,
          bounce: 0.48,
          drag: 0.985,
          color: i % 3 === 0 ? 0x1c202a : (i % 5 === 0 ? 0x8a6938 : pick(BONE_COLORS)),
        });
      }
      spawnParticle(solidPool, {
        x: px, y: 2.0, z: pz,
        vx: (Math.random() - 0.5) * 3.8,
        vy: 5.0,
        vz: (Math.random() - 0.5) * 3.8,
        vrx: 8.5, vry: 6.0, vrz: 7.2,
        size: 0.34,
        life: 5.0,
        fadeFrac: 0.18,
        gravity: -18.0,
        bounce: 0.52,
        drag: 0.985,
        color: 0x63594a,
      });
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2;
        const spd = 6.2 + Math.random() * 1.8;
        spawnParticle(glowPool, {
          x: px + Math.cos(ang) * 0.35,
          y: 0.25,
          z: pz + Math.sin(ang) * 0.35,
          vx: Math.cos(ang) * spd,
          vy: 0.8 + Math.random() * 1.4,
          vz: Math.sin(ang) * spd,
          size: 0.095 + Math.random() * 0.06,
          life: 0.48 + Math.random() * 0.35,
          gravity: -4.0,
          drag: 0.93,
          color: i % 2 === 0 ? 0xff6a1a : 0xffe08a,
        });
      }
      for (let i = 0; i < 28; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.8 + Math.random() * 2.8;
        spawnParticle(glowPool, {
          x: px + Math.cos(ang) * 0.4,
          y: 0.6 + Math.random() * 1.2,
          z: pz + Math.sin(ang) * 0.4,
          vx: Math.cos(ang) * spd,
          vy: 2.2 + Math.random() * 4.4,
          vz: Math.sin(ang) * spd,
          size: 0.075 + Math.random() * 0.06,
          life: 0.8 + Math.random() * 0.9,
          gravity: -2.0,
          swirl: 1.5,
          color: pick(EMBER_COLORS),
        });
      }
      return;
    }

    // Default: Skeleton — dramatic multi-piece tumbling bone scatter lingering ~4.5s on flagstones!
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.8;
      const isRib = i % 3 === 0;
      spawnParticle(solidPool, {
        x: px + (Math.random() - 0.5) * 0.28,
        y: 0.45 + Math.random() * 0.65,
        z: pz + (Math.random() - 0.5) * 0.28,
        vx: Math.cos(ang) * spd,
        vy: 2.6 + Math.random() * 4.0,
        vz: Math.sin(ang) * spd,
        vrx: (Math.random() - 0.5) * 16,
        vry: (Math.random() - 0.5) * 16,
        vrz: (Math.random() - 0.5) * 16,
        sx: isRib ? 0.04 : 0.052,
        sy: isRib ? 0.032 : 0.052,
        sz: isRib ? (0.16 + Math.random() * 0.10) : (0.22 + Math.random() * 0.15),
        life: 4.2 + Math.random() * 0.8,
        fadeFrac: 0.18,
        gravity: -18.5,
        bounce: 0.50,
        drag: 0.985,
        color: i === 0 ? 0x52392c : pick(BONE_COLORS),
      });
    }
    // Tumbling skull chunk lingering on flagstones
    spawnParticle(solidPool, {
      x: px, y: 1.15, z: pz,
      vx: (Math.random() - 0.5) * 3.0,
      vy: 4.0,
      vz: (Math.random() - 0.5) * 3.0,
      vrx: 9.5, vry: 7.8, vrz: 6.5,
      size: 0.21,
      life: 4.7,
      fadeFrac: 0.18,
      gravity: -18.0,
      bounce: 0.54,
      drag: 0.985,
      color: 0xa89b82,
    });
    // Bone-dust & fading eye-flame sparks
    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * Math.PI * 2;
      spawnParticle(glowPool, {
        x: px, y: 1.0, z: pz,
        vx: Math.cos(ang) * 1.9,
        vy: 1.4 + Math.random() * 1.8,
        vz: Math.sin(ang) * 1.9,
        size: 0.052,
        life: 0.35 + Math.random() * 0.25,
        gravity: -4.0,
        color: i % 2 === 0 ? 0xd8ff55 : 0xffe0a0,
      });
    }
  }

  function emitPickup(pos, kind = 'gold') {
    if (!pos) return;
    const px = pos.x ?? 0;
    const py = (pos.y ?? 0) + 0.65;
    const pz = pos.z ?? 0;
    const k = String(kind || 'gold').toLowerCase();

    if (k === 'potion' || k === 'heal') {
      // Swirling emerald-gold heal rings ascending around hero!
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const ringLayer = i % 2;
        const r = ringLayer === 0 ? 0.42 : 0.30;
        spawnParticle(glowPool, {
          x: px + Math.cos(ang) * r,
          y: 0.18 + ringLayer * 0.32 + Math.random() * 0.22,
          z: pz + Math.sin(ang) * r,
          vx: -Math.sin(ang) * 0.95 + Math.cos(ang) * 0.22,
          vy: 1.45 + Math.random() * 1.35,
          vz: Math.cos(ang) * 0.95 + Math.sin(ang) * 0.22,
          size: 0.055 + Math.random() * 0.042,
          life: 0.60 + Math.random() * 0.42,
          gravity: 0.35,
          swirl: 2.6,
          color: pick(HEAL_EMERALD_COLORS),
        });
      }
      return;
    }

    if (k === 'key' || k === 'unlock') {
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const spd = 1.2 + Math.random() * 2.4;
        spawnParticle(glowPool, {
          x: px + Math.cos(ang) * 0.18,
          y: py + (Math.random() - 0.3) * 0.4,
          z: pz + Math.sin(ang) * 0.18,
          vx: Math.cos(ang) * spd,
          vy: 1.5 + Math.random() * 2.4,
          vz: Math.sin(ang) * spd,
          size: 0.062 + Math.random() * 0.048,
          life: 0.6 + Math.random() * 0.55,
          gravity: -1.8,
          swirl: 1.8,
          color: pick(KEY_COLORS),
        });
      }
      return;
    }

    if (k === 'secondwind') {
      for (let i = 0; i < 28; i++) {
        const ang = (i / 28) * Math.PI * 2;
        spawnParticle(glowPool, {
          x: px + Math.cos(ang) * 0.25,
          y: 0.5,
          z: pz + Math.sin(ang) * 0.25,
          vx: Math.cos(ang) * 4.8,
          vy: 1.2 + Math.random() * 1.8,
          vz: Math.sin(ang) * 4.8,
          size: 0.08,
          life: 0.55,
          gravity: -3.0,
          drag: 0.93,
          color: i % 2 === 0 ? 0xffd970 : 0x5ef098,
        });
      }
      return;
    }

    // Default: gold / chest coin sparkles
    for (let i = 0; i < 20; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * 2.4;
      spawnParticle(glowPool, {
        x: px + (Math.random() - 0.5) * 0.3,
        y: py + Math.random() * 0.25,
        z: pz + (Math.random() - 0.5) * 0.3,
        vx: Math.cos(ang) * spd,
        vy: 2.3 + Math.random() * 2.8,
        vz: Math.sin(ang) * spd,
        size: 0.055 + Math.random() * 0.048,
        life: 0.55 + Math.random() * 0.55,
        gravity: -8.5,
        bounce: 0.45,
        drag: 0.97,
        color: pick(GOLD_COLORS),
      });
    }
  }

  function emitShockwave(pos, maxRadius = 1.6, color = 0xffc858, duration = 0.30, delay = 0) {
    if (!pos) return;
    let slot = null;
    let oldest = ringItems[0];
    let oldestFrac = -1;
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = ringItems[i];
      if (!r.active) {
        slot = r;
        break;
      }
      const frac = r.age / (r.duration || 0.3);
      if (frac > oldestFrac) {
        oldestFrac = frac;
        oldest = r;
      }
    }
    if (!slot) slot = oldest;

    const rad = Math.max(0.4, Number(maxRadius) || 1.6);
    slot.active = true;
    slot.x = pos.x ?? 0;
    slot.z = pos.z ?? 0;
    slot.maxRadius = rad;
    slot.startRadius = Math.min(0.32, rad * 0.16);
    slot.duration = Math.max(0.08, Number(duration) || 0.30);
    slot.delay = Math.max(0, Number(delay) || 0);
    slot.age = 0;
    slot.mat.color.setHex(color ?? 0xffc858);
    slot.mat.opacity = 0;
    slot.mesh.position.set(slot.x, slot.yOffset, slot.z);
    slot.mesh.scale.set(slot.startRadius, 1, slot.startRadius);
    slot.mesh.visible = slot.delay <= 0;
  }

  function emitScorchDecal(pos, radius = 2.3) {
    if (!pos) return;
    let slot = null;
    let oldest = scorchItems[0];
    let oldestAge = -1;
    for (let i = 0; i < MAX_SCORCH; i++) {
      const s = scorchItems[i];
      if (!s.active) {
        slot = s;
        break;
      }
      if (s.age > oldestAge) {
        oldestAge = s.age;
        oldest = s;
      }
    }
    if (!slot) slot = oldest;

    const rad = Math.max(0.5, Number(radius) || 2.3);
    slot.active = true;
    slot.x = pos.x ?? 0;
    slot.z = pos.z ?? 0;
    slot.radius = rad;
    slot.rotY = (scorchSeq++ * 1.6180339) % (Math.PI * 2);
    slot.age = 0;
    slot.hotDuration = 1.5;
    slot.coolDuration = 9.0;
    slot.fadeDuration = 1.6;
    slot.totalLife = slot.hotDuration + slot.coolDuration + slot.fadeDuration;

    slot.charMesh.position.set(slot.x, slot.charY, slot.z);
    slot.charMesh.rotation.y = slot.rotY;
    slot.charMesh.scale.set(rad * 0.55, 1, rad * 0.55);
    slot.charMat.opacity = 0.0;
    slot.charMesh.visible = true;

    slot.emberMesh.position.set(slot.x, slot.emberY, slot.z);
    slot.emberMesh.rotation.y = slot.rotY;
    slot.emberMesh.scale.set(rad * 0.55, 1, rad * 0.55);
    slot.emberMat.color.copy(scorchHotColor);
    slot.emberMat.opacity = 0.0;
    slot.emberMesh.visible = true;
  }

  // ---- Per-Frame Update ----
  const dummy = new THREE.Object3D();
  const tmpVec = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const prevTorchPos = new THREE.Vector3();
  let hasPrevTorch = false;

  let heroEmberAcc = 0;
  let torchRibbonAcc = 0;
  let torchSmokeAcc = 0;
  let wallEmberAcc = 0;
  let dustAcc = 0;

  function stepPool(pool, mesh, dt, time, isGlow) {
    let count = 0;
    const items = pool.items;
    for (let i = 0; i < pool.maxCount; i++) {
      const p = items[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }

      const lifeRatio = 1 - p.age / p.life;

      // Physics
      p.vy += p.gravity * dt;
      const dragPow = Math.pow(p.drag, dt * 60);
      p.vx *= dragPow;
      p.vz *= dragPow;
      if (p.gravity >= 0) p.vy *= dragPow;

      if (p.swirl > 0) {
        const s = p.swirl * dt;
        p.x += Math.cos(time * 4.5 + p.swirlPhase) * s;
        p.z += Math.sin(time * 4.5 + p.swirlPhase) * s;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      // Floor collision
      const floorY = p.splatted ? 0.014 : 0.032;
      if (p.y < floorY) {
        p.y = floorY;
        if (p.splat && !p.splatted) {
          p.splatted = true;
          p.vx *= 0.14;
          p.vy = 0;
          p.vz *= 0.14;
          p.vrx = 0; p.vry = 0; p.vrz = 0;
          p.rx = 0; p.rz = 0;
          p.sx *= 1.45;
          p.sz *= 1.45;
          p.sy *= 0.14;
          p.gravity = 0;
        } else if (p.bounce > 0 && Math.abs(p.vy) > 0.45) {
          p.vy = -p.vy * p.bounce;
          p.vx *= 0.68;
          p.vz *= 0.68;
          p.vrx *= 0.65;
          p.vry *= 0.65;
          p.vrz *= 0.65;
        } else {
          p.vy = 0;
          p.vx *= 0.55;
          p.vz *= 0.55;
          p.vrx *= 0.5;
          p.vry *= 0.5;
          p.vrz *= 0.5;
        }
      }

      // Scale & fade envelope (supports gentle late shrink/fade for lingering battle aftermath)
      const fFrac = p.fadeFrac || 0.28;
      const fade = lifeRatio < fFrac ? lifeRatio / fFrac : 1.0;
      const popIn = p.age < 0.05 ? Math.min(1, p.age / 0.05) : 1.0;
      const grow = p.growRate > 0 ? 1 + (p.age / p.life) * p.growRate : 1.0;
      const sMul = fade * popIn * grow;

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(
        Math.max(0.001, p.sx * sMul),
        Math.max(0.001, p.sy * sMul),
        Math.max(0.001, p.sz * sMul)
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix);

      if (isGlow) {
        tmpColor.copy(p.color).multiplyScalar(0.3 + 0.7 * fade);
        mesh.setColorAt(count, tmpColor);
      } else {
        mesh.setColorAt(count, p.color);
      }

      count++;
    }

    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function stepMist(dt, time, playerPos) {
    if (playerPos) {
      if (!mistSeeded) {
        mistSeeded = true;
        for (let i = 0; i < 26; i++) {
          spawnMistWisp(playerPos.x ?? 0, playerPos.z ?? 0, 0.12 + Math.random() * 0.72);
        }
      }
      mistSpawnAcc += dt * 4.4;
      while (mistSpawnAcc >= 1) {
        mistSpawnAcc -= 1;
        spawnMistWisp(playerPos.x ?? 0, playerPos.z ?? 0, 0);
      }
    }

    let count = 0;
    const px = playerPos ? (playerPos.x ?? 0) : 0;
    const pz = playerPos ? (playerPos.z ?? 0) : 0;

    for (let i = 0; i < MAX_MIST; i++) {
      const m = mistItems[i];
      if (!m.active) continue;

      m.age += dt;
      if (playerPos) {
        const dx = m.x - px;
        const dz = m.z - pz;
        if (dx * dx + dz * dz > 15.5 * 15.5) {
          // Gently hasten fade-out for distant mist wisps outside hero radius
          m.age += dt * 2.2;
        }
      }

      if (m.age >= m.life) {
        m.active = false;
        continue;
      }

      const u = m.age / m.life;
      // Smooth bell-curve dissolve so wisps materialize and fade imperceptibly
      const bell = Math.sin(u * Math.PI);
      const fade = bell * bell;

      // Lazy atmospheric drift & subtle curl across the flagstones
      const curl = Math.sin(time * 0.55 + m.curlPhase) * 0.08;
      m.x += (m.vx + curl) * dt;
      m.z += (m.vz + Math.cos(time * 0.48 + m.curlPhase) * 0.08) * dt;
      m.y = Math.max(0.08, Math.min(0.38, m.y + (m.vy + Math.sin(time * 0.7 + m.curlPhase) * 0.012) * dt));
      m.ry += m.vry * dt;

      const grow = 0.80 + u * 0.42;
      dummy.position.set(m.x, m.y, m.z);
      dummy.rotation.set(m.tiltX, m.ry, m.tiltZ);
      dummy.scale.set(m.sx * grow, 1, m.sz * grow);
      dummy.updateMatrix();
      mistMesh.setMatrixAt(count, dummy.matrix);

      tmpColor.copy(m.color).multiplyScalar(fade * m.intensity);
      mistMesh.setColorAt(count, tmpColor);
      count++;
    }

    mistMesh.count = count;
    mistMesh.instanceMatrix.needsUpdate = true;
    if (mistMesh.instanceColor) mistMesh.instanceColor.needsUpdate = true;
  }

  function stepShockwaves(dt) {
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = ringItems[i];
      if (!r.active) continue;

      if (r.delay > 0) {
        r.delay -= dt;
        if (r.delay > 0) {
          r.mesh.visible = false;
          continue;
        }
        r.age += -r.delay;
        r.delay = 0;
      } else {
        r.age += dt;
      }

      if (r.age >= r.duration) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }

      const u = r.age / r.duration;
      const easeOut = 1 - Math.pow(1 - u, 2.4);
      const radius = r.startRadius + (r.maxRadius - r.startRadius) * easeOut;

      let opacity;
      if (u < 0.12) {
        opacity = 0.65 + 0.27 * (u / 0.12);
      } else {
        const fade = 1 - (u - 0.12) / 0.88;
        opacity = 0.92 * fade * fade;
      }

      r.mesh.visible = true;
      r.mesh.scale.set(radius, 1, radius);
      r.mat.opacity = Math.max(0, Math.min(1, opacity));
    }
  }

  function stepScorchDecals(dt, time) {
    for (let i = 0; i < MAX_SCORCH; i++) {
      const s = scorchItems[i];
      if (!s.active) continue;

      s.age += dt;
      if (s.age >= s.totalLife) {
        s.active = false;
        s.charMesh.visible = false;
        s.emberMesh.visible = false;
        continue;
      }

      // Snappy impact stamp-in during first 0.10s
      const stampT = Math.min(1, s.age / 0.10);
      const stampEase = 1 - (1 - stampT) * (1 - stampT);
      const curRadius = s.radius * (0.55 + 0.45 * stampEase);

      // Dark charred stone disc: stays visible through hot + ~9s cool period, then fades smoothly
      const coolEnd = s.hotDuration + s.coolDuration;
      let charOpacity;
      if (s.age < 0.12) {
        charOpacity = 0.84 * (s.age / 0.12);
      } else if (s.age < coolEnd) {
        const settle = (s.age - 0.12) / Math.max(0.1, coolEnd - 0.12);
        charOpacity = 0.84 - 0.12 * settle;
      } else {
        const fadeU = (s.age - coolEnd) / Math.max(0.1, s.fadeDuration);
        charOpacity = 0.72 * Math.max(0, 1 - fadeU);
      }

      s.charMesh.visible = charOpacity > 0.004;
      s.charMesh.scale.set(curRadius, 1, curRadius);
      s.charMat.opacity = charOpacity;

      // Glowing inner ember cracks: blazing orange-gold for ~1.5s, cooling organically to dark stone
      const emberFadeEnd = s.hotDuration + 0.85;
      if (s.age < emberFadeEnd) {
        const flicker = 0.92 + 0.08 * Math.sin(time * 16.0 + s.rotY * 3.0);
        let emberOpacity;
        let coolMix;
        if (s.age < s.hotDuration) {
          const hotU = s.age / s.hotDuration;
          emberOpacity = (0.94 - 0.48 * hotU * hotU) * flicker;
          coolMix = hotU * 0.75;
        } else {
          const tailU = (s.age - s.hotDuration) / 0.85;
          const inv = 1 - tailU;
          emberOpacity = 0.46 * inv * inv * flicker;
          coolMix = 0.75 + 0.25 * tailU;
        }
        s.emberMat.color.copy(scorchHotColor).lerp(scorchCoolColor, coolMix);
        s.emberMat.opacity = Math.max(0, emberOpacity);
        s.emberMesh.scale.set(curRadius, 1, curRadius);
        s.emberMesh.visible = s.emberMat.opacity > 0.005;
      } else {
        s.emberMesh.visible = false;
      }
    }
  }

  function update(dt, time, playerPos, torchWorldPos, torchFlames) {
    const safeDt = Math.min(0.05, Math.max(0, dt || 0));

    // 1. Continuous warm rising embers + motion ribbon & faint smoke wisps from hero's held torch
    if (torchWorldPos) {
      heroEmberAcc += safeDt * 24.0;
      while (heroEmberAcc >= 1) {
        heroEmberAcc -= 1;
        emitEmbers(torchWorldPos, 1, 0.11);
      }

      if (hasPrevTorch && safeDt > 0.0001) {
        const dx = torchWorldPos.x - prevTorchPos.x;
        const dy = torchWorldPos.y - prevTorchPos.y;
        const dz = torchWorldPos.z - prevTorchPos.z;
        const moveDist = Math.hypot(dx, dy, dz);
        const moveSpeed = moveDist / safeDt;

        // Delicate trailing ember ribbon when hero moves or swings torch
        if (moveSpeed > 0.85 && moveDist < 2.5) {
          torchRibbonAcc += safeDt * Math.min(44.0, moveSpeed * 7.5);
          while (torchRibbonAcc >= 1) {
            torchRibbonAcc -= 1;
            const t = Math.random();
            spawnParticle(glowPool, {
              x: prevTorchPos.x + dx * t + (Math.random() - 0.5) * 0.06,
              y: prevTorchPos.y + dy * t + (Math.random() - 0.5) * 0.05,
              z: prevTorchPos.z + dz * t + (Math.random() - 0.5) * 0.06,
              vx: -(dx / safeDt) * 0.14 + (Math.random() - 0.5) * 0.22,
              vy: 0.45 + Math.random() * 0.65,
              vz: -(dz / safeDt) * 0.14 + (Math.random() - 0.5) * 0.22,
              size: 0.032 + Math.random() * 0.028,
              life: 0.34 + Math.random() * 0.28,
              fadeFrac: 0.55,
              gravity: 0.32,
              drag: 0.94,
              swirl: 0.6,
              color: pick(EMBER_COLORS),
            });
          }
        }

        // Occasional faint dark-warm rising smoke wisps above the torch flame
        torchSmokeAcc += safeDt * (moveSpeed > 1.0 ? 6.5 : 3.2);
        while (torchSmokeAcc >= 1) {
          torchSmokeAcc -= 1;
          spawnParticle(solidPool, {
            x: torchWorldPos.x + (Math.random() - 0.5) * 0.08,
            y: torchWorldPos.y + 0.14,
            z: torchWorldPos.z + (Math.random() - 0.5) * 0.08,
            vx: (Math.random() - 0.5) * 0.18 - (moveDist < 2.5 ? (dx / safeDt) * 0.08 : 0),
            vy: 0.48 + Math.random() * 0.32,
            vz: (Math.random() - 0.5) * 0.18 - (moveDist < 2.5 ? (dz / safeDt) * 0.08 : 0),
            vrx: (Math.random() - 0.5) * 1.4,
            vry: (Math.random() - 0.5) * 1.4,
            vrz: (Math.random() - 0.5) * 1.4,
            size: 0.052 + Math.random() * 0.034,
            life: 0.68 + Math.random() * 0.42,
            fadeFrac: 0.62,
            growRate: 1.15,
            gravity: 0.12,
            drag: 0.96,
            swirl: 0.35,
            color: pick(SMOKE_COLORS),
          });
        }
      }

      prevTorchPos.set(torchWorldPos.x ?? 0, torchWorldPos.y ?? 1.3, torchWorldPos.z ?? 0);
      hasPrevTorch = true;
    }

    // 2. Continuous rising embers from nearby wall torches & braziers
    if (Array.isArray(torchFlames) && torchFlames.length > 0 && playerPos) {
      wallEmberAcc += safeDt * 36.0;
      while (wallEmberAcc >= 1) {
        wallEmberAcc -= 1;
        const idx = (Math.random() * torchFlames.length) | 0;
        if (getPosXYZ(torchFlames[idx], tmpVec)) {
          const dx = tmpVec.x - playerPos.x;
          const dz = tmpVec.z - playerPos.z;
          if (dx * dx + dz * dz < 20 * 20) {
            emitEmbers(tmpVec, 1, 0.16);
          }
        }
      }
    }

    // 3. Subtle warm atmospheric dust motes suspended in hero's torchlight radius
    if (playerPos) {
      dustAcc += safeDt * 24.0;
      while (dustAcc >= 1) {
        dustAcc -= 1;
        const ang = Math.random() * Math.PI * 2;
        const r = 0.5 + Math.random() * 6.8;
        spawnParticle(glowPool, {
          x: playerPos.x + Math.cos(ang) * r,
          y: 0.28 + Math.random() * 2.5,
          z: playerPos.z + Math.sin(ang) * r,
          vx: (Math.random() - 0.5) * 0.20,
          vy: 0.05 + Math.random() * 0.14,
          vz: (Math.random() - 0.5) * 0.20,
          size: 0.028 + Math.random() * 0.028,
          life: 1.8 + Math.random() * 1.8,
          gravity: 0.015,
          drag: 0.99,
          swirl: 0.35,
          color: Math.random() < 0.82 ? pick(DUST_COLORS) : 0x7c90ac,
        });
      }
    }

    stepPool(glowPool, glowMesh, safeDt, time || 0, true);
    stepPool(solidPool, solidMesh, safeDt, time || 0, false);
    stepMist(safeDt, time || 0, playerPos);
    stepShockwaves(safeDt);
    stepScorchDecals(safeDt, time || 0);
  }

  function dispose() {
    scene.remove(glowMesh);
    scene.remove(solidMesh);
    scene.remove(mistMesh);
    glowGeo.dispose();
    glowMat.dispose();
    solidGeo.dispose();
    solidMat.dispose();
    mistGeo.dispose();
    mistMat.dispose();
    if (mistTex) mistTex.dispose();

    for (let i = 0; i < MAX_RINGS; i++) {
      scene.remove(ringItems[i].mesh);
      ringItems[i].mat.dispose();
    }
    ringGeo.dispose();

    for (let i = 0; i < MAX_SCORCH; i++) {
      scene.remove(scorchItems[i].charMesh);
      scene.remove(scorchItems[i].emberMesh);
      scorchItems[i].charMat.dispose();
      scorchItems[i].emberMat.dispose();
    }
    scorchGeo.dispose();
    if (scorchCharTex) scorchCharTex.dispose();
    if (scorchEmberTex) scorchEmberTex.dispose();
  }

  return {
    emitEmbers,
    emitFootstepDust,
    emitSlimeSplash,
    emitGroundSlam,
    emitSlash,
    emitHitSparks,
    emitDeathBurst,
    emitPickup,
    emitShockwave,
    emitScorchDecal,
    update,
    dispose,
  };
}
