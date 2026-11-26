const THREE = globalThis.THREE;

// ============================================================================
// TORCHLIGHT DEPTHS — Pooled InstancedMesh Particle & VFX System
// Warm drifting torch embers & motion ribbon, rising smoke wisps, footstep stone
// dust puffs, slime landing splash droplets, 3-hit combo sword sparks, boss
// ground-slam shockwave, lingering-then-fading battle aftermath (~4.5s bones &
// slime splatters), chest gold sparkles, emerald-gold heal rings & key shimmer.
// ============================================================================

const MAX_GLOW = 960;
const MAX_SOLID = 440;

const EMBER_COLORS = [0xff7a20, 0xff9a30, 0xffbe4d, 0xffe07a];
const DUST_COLORS = [0xd8a862, 0xebc27c, 0xc49456, 0x8ea0b8];
const STONE_DUST_COLORS = [0x6a645d, 0x56524c, 0x7a7368, 0x4b4844];
const SMOKE_COLORS = [0x2a2426, 0x342c2a, 0x221e22];
const SLIME_COLORS = [0x0c2015, 0x122c1d, 0x1a381b, 0x26461c];
const BONE_COLORS = [0xc2b69c, 0xa89b82, 0xd4c8ae, 0x8c806a];
const GOLD_COLORS = [0xffcf48, 0xffe680, 0xf2a92c, 0xfff4bd];
const HEAL_EMERALD_COLORS = [0x58ee94, 0x35c976, 0x9cf8be, 0xffe07a, 0xffc652];
const KEY_COLORS = [0xffd86b, 0x7ad7ff, 0xfff2b8, 0x5ab8f5];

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
        size: 0.042 + Math.random() * 0.044,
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
    const ringCount = 32;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.1;
      const spd = radius * 2.35 + Math.random() * 1.8;
      spawnParticle(glowPool, {
        x: px + Math.cos(ang) * 0.45,
        y: 0.16,
        z: pz + Math.sin(ang) * 0.45,
        vx: Math.cos(ang) * spd,
        vy: 0.9 + Math.random() * 2.2,
        vz: Math.sin(ang) * spd,
        size: 0.085 + Math.random() * 0.06,
        life: 0.34 + Math.random() * 0.24,
        gravity: -9.5,
        bounce: 0.32,
        drag: 0.91,
        color: i % 3 === 0 ? 0xfff0a8 : (i % 2 === 0 ? 0xff7020 : 0xff3b18),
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
    const count = isHeavy ? 18 : 11;
    const span = isHeavy ? 2.15 : 1.9;

    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const a = angle - span * 0.5 + u * span;
      const r = radius * (isHeavy ? (0.78 + Math.random() * 0.36) : (0.72 + Math.random() * 0.34));
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      spawnParticle(glowPool, {
        x: px + sx * r,
        y: py + (isHeavy ? (0.42 - u * 0.65) : (Math.random() - 0.5) * 0.18),
        z: pz + cz * r,
        vx: sx * (isHeavy ? (2.2 + Math.random() * 2.2) : (1.4 + Math.random() * 1.6)) + cz * 1.1,
        vy: isHeavy ? (0.5 + Math.random() * 1.4) : (0.3 + Math.random() * 0.9),
        vz: cz * (isHeavy ? (2.2 + Math.random() * 2.2) : (1.4 + Math.random() * 1.6)) - sx * 1.1,
        size: isHeavy ? (0.055 + Math.random() * 0.042) : (0.042 + Math.random() * 0.035),
        life: isHeavy ? (0.24 + Math.random() * 0.22) : (0.18 + Math.random() * 0.18),
        gravity: -4.5,
        drag: 0.92,
        color: i % 3 === 0 ? 0xffffff : (isHeavy ? 0xffb848 : color),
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

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.0;
      spawnParticle(glowPool, {
        x: px + (Math.random() - 0.5) * 0.16,
        y: py + (Math.random() - 0.5) * 0.22,
        z: pz + (Math.random() - 0.5) * 0.16,
        vx: Math.cos(ang) * spd + nx * 2.4,
        vy: 1.5 + Math.random() * 3.3,
        vz: Math.sin(ang) * spd + nz * 2.4,
        size: 0.046 + Math.random() * 0.048,
        life: 0.24 + Math.random() * 0.28,
        gravity: -13.5,
        bounce: 0.36,
        drag: 0.95,
        color: i % 4 === 0 ? 0xfff8e2 : color,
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
      // Dark impact fur/dust puffs + fiery crimson/amber sparks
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
          color: i % 2 === 0 ? 0x3b2f28 : 0x564940,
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
          color: i % 2 === 0 ? 0xff5a2b : 0xffbe62,
        });
      }
      return;
    }

    if (t === 'boss' || t === 'crypt_warden' || t === 'bone_lord') {
      // Dramatic explosion of charred bone shards & horned skull lingering ~4.8s + shockwave ring!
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
          color: i % 3 === 0 ? 0x30343c : pick(BONE_COLORS),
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
        color: 0xb4a88e,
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
          color: i % 2 === 0 ? 0xff7824 : 0xffe08a,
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
        color: i === 0 ? 0x5a4033 : pick(BONE_COLORS),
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
      color: 0xc4b89c,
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
        color: i % 2 === 0 ? 0xc8ff54 : 0xffe0a0,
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
  }

  function dispose() {
    scene.remove(glowMesh);
    scene.remove(solidMesh);
    glowGeo.dispose();
    glowMat.dispose();
    solidGeo.dispose();
    solidMat.dispose();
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
    update,
    dispose,
  };
}
