// Dungeon architecture props, traps, doors, chests, lights & atmospheric details for TORCHLIGHT DEPTHS.
// Accesses Three.js strictly via globalThis.THREE.

export function createMaterials(textures, theme = null) {
  const THREE = globalThis.THREE;
  const isOssuary = theme && theme.id === 'ossuary';
  const isVault = theme && theme.id === 'vault';

  const variantsSource =
    Array.isArray(textures.floorVariants) && textures.floorVariants.length > 0
      ? textures.floorVariants
      : [
          {
            map: textures.floorMap,
            normalMap: textures.floorNormal || null,
            bumpMap: textures.floorBump || null,
            roughnessMap: textures.floorRoughness || null,
            emissiveMap: null,
          },
        ];

  const floorVariantsMats = variantsSource.map((fv) => {
    const opts = {
      color: 0xffffff, // multiplied by subtle per-instance tint on floor InstancedMesh
      map: fv.map,
      roughnessMap: fv.roughnessMap || textures.floorRoughness,
      roughness: 1.0, // roughnessMap encodes ~0.58-0.70 worn edges/damp mortar, ~0.92 matte stone centers
      metalness: 0.05,
      envMapIntensity: 0.35,
    };
    if (fv.normalMap) {
      opts.normalMap = fv.normalMap;
      opts.normalScale = new THREE.Vector2(0.52, 0.52);
    } else if (fv.bumpMap) {
      opts.bumpMap = fv.bumpMap;
      opts.bumpScale = 0.04;
    }
    if (fv.emissiveMap) {
      opts.emissive = new THREE.Color(0xff5a14);
      opts.emissiveMap = fv.emissiveMap;
      opts.emissiveIntensity = 0.92;
    }
    return new THREE.MeshStandardMaterial(opts);
  });

  const mats = {
    floorVariantsMats,
    floorMat: floorVariantsMats[0],
    wallMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wallMap,
      normalMap: textures.wallNormal || null,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: textures.wallRoughness,
      roughness: 1.0,
      metalness: 0.05,
      envMapIntensity: 0.35,
    }),
    wallCapMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wallCapMap,
      normalMap: textures.wallCapNormal || null,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: textures.wallCapRoughness || null,
      roughness: textures.wallCapRoughness ? 1.0 : 0.94,
      metalness: 0.04,
      envMapIntensity: 0.25,
    }),
    cutCapMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cutCapMap || textures.wallCapMap,
      normalMap: textures.cutCapNormalMap || textures.wallCapNormal || null,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: textures.cutCapRoughness || textures.wallCapRoughness || null,
      roughness: textures.cutCapRoughness ? 1.0 : 0.93,
      metalness: 0.04,
      envMapIntensity: 0.25,
    }),
    trimMat: new THREE.MeshStandardMaterial({
      color: 0xc2cbd6,
      map: textures.trimMap,
      normalMap: textures.trimNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.trimRoughness || null,
      roughness: textures.trimRoughness ? 1.0 : 0.89,
      metalness: 0.06,
      envMapIntensity: 0.35,
    }),
    woodMat: new THREE.MeshStandardMaterial({
      color: 0xd8c8b6,
      map: textures.woodMap,
      normalMap: textures.woodNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.woodRoughness || null,
      roughness: textures.woodRoughness ? 1.0 : 0.88,
      metalness: 0.04,
      envMapIntensity: 0.30,
    }),
    darkWoodMat: new THREE.MeshStandardMaterial({
      color: 0x8f7d6c,
      map: textures.woodMap,
      normalMap: textures.woodNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.woodRoughness || null,
      roughness: textures.woodRoughness ? 1.0 : 0.9,
      metalness: 0.04,
      envMapIntensity: 0.30,
    }),
    ironMat: new THREE.MeshStandardMaterial({
      color: 0xc0c6d0,
      map: textures.ironMap,
      normalMap: textures.ironNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.ironRoughness || null,
      roughness: 0.38,
      metalness: 0.72,
      envMapIntensity: 1.15,
    }),
    steelBladeMat: new THREE.MeshStandardMaterial({
      color: 0x949eab,
      map: textures.ironMap,
      normalMap: textures.ironNormal || null,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: textures.ironRoughness || null,
      roughness: 0.32,
      metalness: 0.84,
      envMapIntensity: 1.25,
    }),
    goldMat: new THREE.MeshStandardMaterial({
      color: 0xe6b53c,
      emissive: 0x6e4708,
      emissiveIntensity: 0.68,
      roughness: 0.25,
      metalness: 0.85,
      envMapIntensity: 1.4,
    }),
    lockGlowMat: new THREE.MeshStandardMaterial({
      color: 0xf0be42,
      emissive: 0xd48e1a,
      emissiveIntensity: 0.9,
      roughness: 0.28,
      metalness: 0.82,
      envMapIntensity: 1.35,
    }),
    boneMat: new THREE.MeshStandardMaterial({
      color: 0x9e9583,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.28,
    }),
    rubbleMat: new THREE.MeshStandardMaterial({
      color: 0x7b838f,
      map: textures.wallMap,
      normalMap: textures.wallNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.wallRoughness || null,
      roughness: textures.wallRoughness ? 1.0 : 0.94,
      metalness: 0.04,
      envMapIntensity: 0.32,
    }),
    // Rich dark mirror wet puddle surface with scrolling ripple normalMap & sharp specular firelight sheen
    puddleMat: new THREE.MeshStandardMaterial({
      color: isVault ? 0x07131d : 0x080f19,
      alphaMap: textures.puddleAlpha,
      normalMap: textures.puddleRippleNormal || null,
      normalScale: new THREE.Vector2(0.32, 0.32),
      bumpMap: textures.puddleRippleNormal ? null : textures.puddleRippleBump,
      bumpScale: 0.02,
      roughness: 0.03,
      metalness: 0.82,
      envMapIntensity: 1.55,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    // Crisp darkened damp-stone outer halo ring framing each puddle
    puddleEdgeMat: new THREE.MeshStandardMaterial({
      color: 0x03060b,
      alphaMap: textures.puddleAlpha,
      roughness: 0.34,
      metalness: 0.22,
      envMapIntensity: 0.55,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    // Additive warm firelight/moonlight specular reflection glint template (cloned per puddle)
    puddleGlintMat: new THREE.MeshBasicMaterial({
      map: textures.softGlowMap,
      color: isOssuary ? 0xff8626 : 0xffa444,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
    // Subtle charcoal soot scorch plume above wall torches
    sootMat: new THREE.MeshBasicMaterial({
      map: textures.sootMap,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    // Soft additive camera-facing radial glow sprites for volumetric firelight & arcane halos
    torchGlowMat: new THREE.SpriteMaterial({
      map: textures.softGlowMap,
      color: isOssuary ? 0xff751a : 0xff8c2e,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    brazierGlowMat: new THREE.SpriteMaterial({
      map: textures.softGlowMap,
      color: isOssuary ? 0xff6b14 : 0xff8024,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    keyGlowMat: new THREE.SpriteMaterial({
      map: textures.softGlowMap,
      color: 0xffd05c,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    candleWaxMat: new THREE.MeshStandardMaterial({
      color: 0xcab998,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.30,
    }),
    candleGlowMat: new THREE.SpriteMaterial({
      map: textures.softGlowMap,
      color: 0xffa842,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    cobwebMat: new THREE.MeshBasicMaterial({
      map: textures.cobwebMap,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    bannerMats: textures.bannerMaps.map(
      (map) =>
        new THREE.MeshStandardMaterial({
          map,
          alphaTest: 0.35,
          transparent: true,
          side: THREE.DoubleSide,
          roughness: 0.94,
          metalness: 0.02,
          envMapIntensity: 0.20,
        })
    ),
    runeMat: new THREE.MeshBasicMaterial({
      map: textures.runeMap,
      color: 0x4cb4ff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    runeHaloMat: new THREE.MeshBasicMaterial({
      map: textures.runeMap,
      color: 0x3898ff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    runeRaisedRingMat: new THREE.MeshBasicMaterial({
      map: textures.runeRingMap,
      color: 0x76d6ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    runeVeilMat: new THREE.MeshBasicMaterial({
      color: 0x46b0ff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    runeAuraMat: new THREE.SpriteMaterial({
      map: textures.softGlowMap,
      color: 0x44adff,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    moonPoolMat: new THREE.MeshBasicMaterial({
      map: textures.moonPoolMap,
      color: 0x76b2f8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    moonShaftMat: new THREE.MeshBasicMaterial({
      map: textures.moonShaftMap,
      color: 0x86beff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    moonDustMat: new THREE.PointsMaterial({
      map: textures.softGlowMap,
      color: 0xc8e6ff,
      size: 0.16,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
    spikePlateMat: new THREE.MeshStandardMaterial({
      color: 0xc2c7cf,
      map: textures.spikePlateMap,
      normalMap: textures.spikePlateNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.spikePlateRoughness || null,
      roughness: 0.38,
      metalness: 0.72,
      envMapIntensity: 1.15,
    }),
    warningMat: new THREE.MeshBasicMaterial({
      color: 0xff9444,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    flameOuterMat: new THREE.MeshBasicMaterial({
      color: isOssuary ? 0xff5a0e : 0xff6814,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    flameTipMat: new THREE.MeshBasicMaterial({
      color: isOssuary ? 0xff3c08 : 0xff460a,
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    flameInnerMat: new THREE.MeshBasicMaterial({
      color: 0xffe492,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    emberMat: new THREE.MeshStandardMaterial({
      color: 0x3b180b,
      emissive: isOssuary ? 0xeb4c0c : 0xd94b0f,
      emissiveIntensity: isOssuary ? 1.55 : 1.38,
      roughness: 0.92,
      metalness: 0.05,
      envMapIntensity: 0.20,
    }),
    stairRimMat: new THREE.MeshStandardMaterial({
      color: 0x5c6676,
      map: textures.trimMap,
      normalMap: textures.trimNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.trimRoughness || null,
      roughness: textures.trimRoughness ? 1.0 : 0.92,
      metalness: 0.06,
      envMapIntensity: 0.35,
    }),
    stairStepMats: [0x6e7888, 0x505968, 0x38404d, 0x242a35, 0x131721, 0x06080d].map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          map: textures.floorMap,
          normalMap: textures.floorNormal || null,
          normalScale: new THREE.Vector2(0.48, 0.48),
          roughnessMap: textures.floorRoughness || null,
          roughness: textures.floorRoughness ? 1.0 : 0.92,
          metalness: 0.04,
          envMapIntensity: 0.30,
        })
    ),
    stairGlowMat: new THREE.MeshBasicMaterial({
      color: 0xd97d28,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    chestGlowMat: new THREE.MeshBasicMaterial({
      color: 0xffcb4d,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    potionMat: new THREE.MeshStandardMaterial({
      color: 0xb82432,
      emissive: 0x6b0d17,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.12,
      envMapIntensity: 1.15,
    }),
    darkPitMat: new THREE.MeshBasicMaterial({
      color: 0x06080d,
    }),
    alcoveDarkMat: new THREE.MeshStandardMaterial({
      color: 0x07090f,
      roughness: 0.96,
      metalness: 0.02,
      envMapIntensity: 0.12,
    }),
    emberFissureMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.emberFissureMap || null,
      emissive: 0xff5a12,
      emissiveMap: textures.emberFissureEmissive || null,
      emissiveIntensity: 1.55,
      normalMap: textures.emberFissureNormal || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.86,
      metalness: 0.08,
      envMapIntensity: 0.30,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  };

  mats.dispose = () => {
    const disposed = new Set();
    for (const [k, v] of Object.entries(mats)) {
      if (k === 'dispose') continue;
      if (Array.isArray(v)) {
        for (const m of v) {
          if (m && !disposed.has(m) && typeof m.dispose === 'function') {
            m.dispose();
            disposed.add(m);
          }
        }
      } else if (v && !disposed.has(v) && typeof v.dispose === 'function') {
        v.dispose();
        disposed.add(v);
      }
    }
  };

  return mats;
}

function setShadow(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

// Tapered teardrop flame tongue with base pivot at y = 0 so Y-scaling stretches upward organically
function createFlameTongueGeo(radius, height) {
  const THREE = globalThis.THREE;
  const geo = new THREE.SphereGeometry(1, 6, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y + 1) * 0.5;
    const taper = Math.pow(1 - t, 0.68) * (0.52 + 0.68 * Math.sin(t * Math.PI * 0.86));
    pos.setXYZ(i, x * radius * taper, t * height, z * radius * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildLayeredFlame(materials, { coreRadius, coreHeight, tongues }) {
  const THREE = globalThis.THREE;
  const flameMesh = new THREE.Group();

  const core = new THREE.Mesh(
    createFlameTongueGeo(coreRadius, coreHeight),
    materials.flameInnerMat
  );
  core.userData.flameRole = 'core';
  core.renderOrder = 4;
  flameMesh.add(core);

  for (const spec of tongues) {
    const mat = spec.tip ? materials.flameTipMat : materials.flameOuterMat;
    const tongue = new THREE.Mesh(createFlameTongueGeo(spec.radius, spec.height), mat);
    tongue.position.set(spec.x || 0, spec.y || 0, spec.z || 0);
    tongue.rotation.set(spec.rotX || 0, spec.rotY || 0, spec.rotZ || 0);
    tongue.userData = {
      flameRole: 'tongue',
      phaseOffset: spec.phaseOffset || 0,
      baseRotX: spec.rotX || 0,
      baseRotZ: spec.rotZ || 0,
    };
    tongue.renderOrder = 3;
    flameMesh.add(tongue);
  }

  return flameMesh;
}

export function createPillar(materials) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Heavy square stone base plinth
  const base1 = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.98), materials.trimMat));
  base1.position.y = 0.12;
  group.add(base1);

  const base2 = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.8), materials.trimMat));
  base2.position.y = 0.32;
  group.add(base2);

  // Octagonal carved stone column shaft (uses relief-carved trimMap/trimBump)
  const shaft = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 2.02, 8), materials.trimMat));
  shaft.position.y = 1.41;
  group.add(shaft);

  // Carved mid-shaft relief ring collar & iron strap accent
  const midRing = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.16, 8), materials.trimMat));
  midRing.position.y = 1.42;
  group.add(midRing);

  const collarBand = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.355, 0.355, 0.055, 8), materials.ironMat));
  collarBand.position.y = 2.28;
  group.add(collarBand);

  // Carved stone capital
  const cap1 = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.82), materials.trimMat));
  cap1.position.y = 2.48;
  group.add(cap1);

  const cap2 = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 0.98), materials.wallCapMat));
  cap2.position.y = 2.62;
  group.add(cap2);

  return group;
}

// Helper to add carved stone archway lintel, corbel brackets & stepped keystone atop doorway jambs
function addStoneArchLintel(group, materials, lintelY = 1.98) {
  const THREE = globalThis.THREE;

  // Left & right carved stone corbel shoulders supporting the lintel
  const corbelGeo = new THREE.BoxGeometry(0.28, 0.18, 0.38);
  for (const sx of [-0.84, 0.84]) {
    const corbel = setShadow(new THREE.Mesh(corbelGeo, materials.trimMat));
    corbel.position.set(sx, lintelY - 0.08, 0);
    group.add(corbel);
  }

  // Main carved horizontal stone lintel beam
  const lintel = setShadow(new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 0.38), materials.trimMat));
  lintel.position.set(0, lintelY + 0.06, 0);
  group.add(lintel);

  // Dark bevelled top coping molding
  const cap = setShadow(new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.07, 0.44), materials.wallCapMat));
  cap.position.set(0, lintelY + 0.20, 0);
  group.add(cap);

  // Central trapezoidal/stepped carved stone keystone
  const keystone = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.44), materials.trimMat));
  keystone.position.set(0, lintelY + 0.11, 0);
  group.add(keystone);
}

// Standalone carved stone archway frame for open 1-tile corridor-to-room thresholds
export function createArchway(materials, orientation = 'ns') {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (orientation === 'ew') {
    group.rotation.y = Math.PI * 0.5;
  }

  // Low worn threshold sill (walkable, flush)
  const sill = setShadow(
    new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.035, 0.36), materials.trimMat),
    false,
    true
  );
  sill.position.y = 0.0175;
  group.add(sill);

  // Slim stone pilasters tucked tightly against the flanking walls (leave full walkway open)
  const jambGeo = new THREE.BoxGeometry(0.20, 1.94, 0.36);
  for (const sx of [-0.90, 0.90]) {
    const jamb = setShadow(new THREE.Mesh(jambGeo, materials.trimMat));
    jamb.position.set(sx, 0.97, 0);
    group.add(jamb);

    const plinth = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.42), materials.wallCapMat));
    plinth.position.set(sx, 0.11, 0);
    group.add(plinth);
  }

  addStoneArchLintel(group, materials, 1.98);
  return group;
}

export function createDoor(materials, { locked = false, orientation = 'ns' } = {}) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (orientation === 'ew') {
    group.rotation.y = Math.PI * 0.5;
  }

  // Stone threshold sill
  const sill = setShadow(
    new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 0.44), materials.trimMat),
    false,
    true
  );
  sill.position.y = 0.03;
  group.add(sill);

  // Left & right carved stone door jambs
  const jambGeo = new THREE.BoxGeometry(0.24, 1.92, 0.34);
  const leftJamb = setShadow(new THREE.Mesh(jambGeo, materials.trimMat));
  leftJamb.position.set(-0.88, 0.96, 0);
  group.add(leftJamb);

  const rightJamb = setShadow(new THREE.Mesh(jambGeo, materials.trimMat));
  rightJamb.position.set(0.88, 0.96, 0);
  group.add(rightJamb);

  // Carved stone archway lintel & keystone framing the doorway
  addStoneArchLintel(group, materials, 1.94);

  // Hinged pivot at left jamb inner edge
  const pivot = new THREE.Group();
  pivot.position.set(-0.76, 0, 0);
  group.add(pivot);

  const leafW = 1.52;
  const leafH = 1.82;
  const leafD = locked ? 0.18 : 0.14;
  const doorWoodMat = locked ? materials.darkWoodMat : materials.woodMat;

  const leaf = setShadow(new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafD), doorWoodMat));
  leaf.position.set(leafW * 0.5, leafH * 0.5 + 0.04, 0);
  pivot.add(leaf);

  // Iron reinforcing bands
  const bandGeo = new THREE.BoxGeometry(leafW + 0.02, 0.11, leafD + 0.04);
  const bandYs = locked ? [0.34, 0.95, 1.56] : [0.42, 1.45];
  for (const by of bandYs) {
    const band = setShadow(new THREE.Mesh(bandGeo, materials.ironMat));
    band.position.set(leafW * 0.5, by, 0);
    pivot.add(band);
  }

  let lockGlowMesh = null;

  if (locked) {
    const vFrameGeo = new THREE.BoxGeometry(0.11, leafH + 0.02, leafD + 0.04);
    for (const vx of [0.06, leafW - 0.06]) {
      const vf = setShadow(new THREE.Mesh(vFrameGeo, materials.ironMat));
      vf.position.set(vx, leafH * 0.5 + 0.04, 0);
      pivot.add(vf);
    }

    const lockPlate = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, leafD + 0.08), materials.ironMat));
    lockPlate.position.set(leafW * 0.5, 0.95, 0);
    pivot.add(lockPlate);

    const localLockMat = materials.lockGlowMat.clone();
    lockGlowMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, leafD + 0.12), localLockMat);
    lockGlowMesh.position.set(leafW * 0.5, 0.95, 0);
    pivot.add(lockGlowMesh);
  } else {
    const handleGeo = new THREE.TorusGeometry(0.08, 0.02, 6, 10);
    for (const side of [-1, 1]) {
      const ring = setShadow(new THREE.Mesh(handleGeo, materials.ironMat));
      ring.position.set(leafW - 0.24, 0.92, side * (leafD * 0.5 + 0.04));
      pivot.add(ring);
    }
  }

  return {
    group,
    pivot,
    lockGlowMesh,
    openAngle: Math.PI * 0.56,
  };
}

export function createStairs(materials) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Deep dark descending abyss floor positioned BELOW all 6 treads
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), materials.darkPitMat);
  pit.rotation.x = -Math.PI * 0.5;
  pit.position.y = -0.96;
  group.add(pit);

  // Dark carved interior stairwell cheek walls plunging down into the pit
  const innerWallGeoX = new THREE.BoxGeometry(0.12, 1.0, 1.92);
  for (const sx of [-0.9, 0.9]) {
    const iw = new THREE.Mesh(innerWallGeoX, materials.stairStepMats[4]);
    iw.position.set(sx, -0.48, 0);
    group.add(iw);
  }
  const innerBack = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.0, 0.12), materials.stairStepMats[5]);
  innerBack.position.set(0, -0.48, -0.9);
  group.add(innerBack);
  const innerFront = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.35, 0.1), materials.stairStepMats[3]);
  innerFront.position.set(0, -0.175, 0.9);
  group.add(innerFront);

  // Dark stone stairwell rim framing the opening
  const northRim = setShadow(new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.34, 0.2), materials.stairRimMat), true, true);
  northRim.position.set(0, 0.17, -0.92);
  group.add(northRim);
  const northCap = setShadow(new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 0.24), materials.wallCapMat), true, true);
  northCap.position.set(0, 0.37, -0.92);
  group.add(northCap);

  const westRim = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 2.02), materials.stairRimMat), true, true);
  westRim.position.set(-0.92, 0.13, 0);
  group.add(westRim);
  const westCap = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 2.06), materials.wallCapMat), true, true);
  westCap.position.set(-0.92, 0.285, 0);
  group.add(westCap);

  const eastRim = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 2.02), materials.stairRimMat), true, true);
  eastRim.position.set(0.92, 0.06, 0);
  group.add(eastRim);

  const southThreshold = setShadow(new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.04, 0.18), materials.stairRimMat), false, true);
  southThreshold.position.set(0, 0.02, 0.92);
  group.add(southThreshold);

  // 6 stepped descending stone treads darkening progressively into deep shadow (#06080d)
  const stepCount = 6;
  const treadSpan = 1.64;
  const treadDepth = treadSpan / stepCount;
  const stepDrop = 0.135;
  for (let i = 0; i < stepCount; i++) {
    const mat = materials.stairStepMats[Math.min(i, materials.stairStepMats.length - 1)];
    const topY = -0.02 - i * stepDrop;
    const zCenter = 0.82 - (i + 0.5) * treadDepth;
    const blockH = topY + 0.96;
    const step = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(1.64, Math.max(0.08, blockH), treadDepth + 0.015), mat),
      false,
      true
    );
    step.position.set(0, topY - Math.max(0.08, blockH) * 0.5, zCenter);
    group.add(step);

    if (i < stepCount - 1) {
      const nosing = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 0.022, 0.024),
        materials.stairStepMats[Math.min(i + 2, materials.stairStepMats.length - 1)]
      );
      nosing.position.set(0, topY - 0.005, zCenter - treadDepth * 0.5);
      group.add(nosing);
    }
  }

  // Two small glowing wrought-iron corner ember braziers flanking the top step
  const flameMeshes = [];
  for (let s = 0; s < 2; s++) {
    const sx = s === 0 ? -0.88 : 0.88;
    const post = new THREE.Group();
    post.position.set(sx, 0, 0.86);

    const plinth = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), materials.stairRimMat), true, true);
    plinth.position.y = 0.17;
    post.add(plinth);

    const stem = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.26, 6), materials.ironMat), true, true);
    stem.position.y = 0.45;
    post.add(stem);

    const bowl = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.09, 0.14, 7), materials.ironMat), true, true);
    bowl.position.y = 0.62;
    post.add(bowl);

    const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.04, 7), materials.emberMat);
    coals.position.y = 0.69;
    post.add(coals);

    const miniFlame = buildLayeredFlame(materials, {
      coreRadius: 0.068,
      coreHeight: 0.21,
      tongues: [
        { radius: 0.105, height: 0.33, x: 0, y: -0.01, z: 0, rotZ: 0.04, phaseOffset: s * 2.3 },
        { radius: 0.08, height: 0.26, x: 0.032, y: 0, z: 0.025, rotZ: -0.16, rotX: 0.08, phaseOffset: s * 2.3 + 1.9 },
        { radius: 0.075, height: 0.24, x: -0.03, y: 0.01, z: -0.02, rotZ: 0.18, rotX: -0.1, phaseOffset: s * 2.3 + 4.1, tip: true },
      ],
    });
    miniFlame.position.y = 0.70;
    post.add(miniFlame);

    // Cozy soft radial additive glow halo around each stairwell brazier
    const glowMat = materials.torchGlowMat.clone();
    glowMat.opacity = 0.27;
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.set(0, 0.86, 0);
    glowSprite.scale.set(1.05, 1.05, 1);
    glowSprite.renderOrder = 5;
    post.add(glowSprite);

    flameMeshes.push({ mesh: miniFlame, glowSprite, phase: s * 2.7 + 0.5 });

    group.add(post);
  }

  // Warm inviting stairwell lantern light
  const light = new THREE.PointLight(0xff8e2b, 2.2, 7.5, 1.75);
  light.position.set(0, 1.15, 0.56);
  group.add(light);

  // Subtle deep subterranean warm glow tucked low inside the pit
  const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.85), materials.stairGlowMat.clone());
  glowMesh.rotation.x = -Math.PI * 0.5;
  glowMesh.position.set(0, -0.68, -0.35);
  group.add(glowMesh);

  return { group, glowMesh, flameMeshes, light };
}

export function createKeyPedestal(materials) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Low stepped stone altar plinth
  const step1 = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.14, 8), materials.trimMat), true, true);
  step1.position.y = 0.07;
  group.add(step1);

  const step2 = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.36, 8), materials.trimMat), true, true);
  step2.position.y = 0.32;
  group.add(step2);

  const topSlab = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.68), materials.wallCapMat), true, true);
  topSlab.position.y = 0.55;
  group.add(topSlab);

  // Floating ornate golden key
  const keyMesh = new THREE.Group();
  keyMesh.position.y = 1.12;

  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.038, 8, 12), materials.goldMat);
  bow.position.y = 0.24;
  keyMesh.add(bow);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.44, 8), materials.goldMat);
  shaft.position.y = -0.06;
  keyMesh.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), materials.goldMat);
  collar.position.y = 0.08;
  keyMesh.add(collar);

  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), materials.goldMat);
  tooth1.position.set(0.08, -0.17, 0);
  keyMesh.add(tooth1);

  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.04), materials.goldMat);
  tooth2.position.set(0.06, -0.25, 0);
  keyMesh.add(tooth2);

  keyMesh.rotation.z = 0.18;
  group.add(keyMesh);

  // Soft golden radial glow halo around the hovering key
  const glowMat = materials.keyGlowMat.clone();
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.position.set(0, 1.14, 0);
  glowSprite.scale.set(1.65, 1.65, 1);
  glowSprite.renderOrder = 5;
  group.add(glowSprite);

  // Subtle golden point light illuminating the key pedestal
  const light = new THREE.PointLight(0xffc64b, 1.85, 6.4, 2);
  light.position.set(0, 1.25, 0);
  group.add(light);

  return { group, keyMesh, light, glowSprite };
}

export function createChest(materials, { hasPotion = false } = {}) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const base = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.56), materials.woodMat), true, true);
  base.position.y = 0.21;
  group.add(base);

  const bandGeo = new THREE.BoxGeometry(0.08, 0.44, 0.6);
  for (const bx of [-0.32, 0.32]) {
    const band = setShadow(new THREE.Mesh(bandGeo, materials.ironMat), true, true);
    band.position.set(bx, 0.22, 0);
    group.add(band);
  }

  // Iron base trim collar
  const baseTrim = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.6), materials.ironMat), true, true);
  baseTrim.position.y = 0.03;
  group.add(baseTrim);

  const coins = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.42), materials.goldMat);
  coins.position.y = 0.39;
  group.add(coins);

  if (hasPotion) {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 8), materials.potionMat);
    bottle.position.set(0.16, 0.48, 0.02);
    group.add(bottle);
  }

  const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.65), materials.chestGlowMat.clone());
  glowMesh.rotation.x = -Math.PI * 0.5;
  glowMesh.position.y = 0.46;
  group.add(glowMesh);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.42, -0.28);
  group.add(lidPivot);

  const lid = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.2, 0.58), materials.woodMat), true, true);
  lid.position.set(0, 0.1, 0.28);
  lidPivot.add(lid);

  const lidTop = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.42), materials.darkWoodMat), true, true);
  lidTop.position.set(0, 0.22, 0.28);
  lidPivot.add(lidTop);

  const lidBandGeo = new THREE.BoxGeometry(0.09, 0.24, 0.61);
  for (const bx of [-0.32, 0.32]) {
    const lb = setShadow(new THREE.Mesh(lidBandGeo, materials.ironMat), true, true);
    lb.position.set(bx, 0.11, 0.28);
    lidPivot.add(lb);
  }

  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), materials.goldMat);
  clasp.position.set(0, 0.03, 0.58);
  lidPivot.add(clasp);

  return { group, lidPivot, glowMesh };
}

export function createWallTorch(materials, direction = 'south') {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (direction === 'east') {
    group.rotation.y = Math.PI * 0.5;
  }

  // Subtle dark charcoal soot scorch plume climbing the masonry behind & above the torch
  const soot = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.98), materials.sootMat);
  soot.position.set(0, 2.15, 0.014);
  group.add(soot);

  // Ornate gothic wrought-iron sconce backplate with pointed finial tips & bolted bosses
  const backplate = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.42, 0.055), materials.ironMat), false, true);
  backplate.position.set(0, 1.54, 0.028);
  group.add(backplate);

  const finialGeo = new THREE.ConeGeometry(0.085, 0.14, 4);
  const topFinial = new THREE.Mesh(finialGeo, materials.ironMat);
  topFinial.position.set(0, 1.81, 0.032);
  topFinial.rotation.y = Math.PI * 0.25;
  group.add(topFinial);

  const botFinial = new THREE.Mesh(finialGeo, materials.ironMat);
  botFinial.position.set(0, 1.27, 0.032);
  botFinial.rotation.z = Math.PI;
  botFinial.rotation.y = Math.PI * 0.25;
  group.add(botFinial);

  // Horizontal wrought-iron arm + lower diagonal gothic support strut
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.058, 0.28), materials.ironMat);
  arm.position.set(0, 1.62, 0.16);
  group.add(arm);

  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.26, 0.044), materials.ironMat);
  strut.position.set(0, 1.49, 0.14);
  strut.rotation.x = 0.72;
  group.add(strut);

  // Wrought-iron clamping ring collar around the angled torch shaft
  const clampCollar = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.016, 6, 10), materials.ironMat);
  clampCollar.position.set(0, 1.63, 0.28);
  clampCollar.rotation.x = Math.PI * 0.5 + 0.24;
  group.add(clampCollar);

  // Angled wooden torch stick
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.028, 0.50, 6), materials.darkWoodMat);
  stick.position.set(0, 1.68, 0.28);
  stick.rotation.x = 0.25;
  group.add(stick);

  // Iron fire-bowl cup + gothic iron fire-cage rings & vertical ribs
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.056, 0.11, 8), materials.ironMat);
  cup.position.set(0, 1.89, 0.34);
  group.add(cup);

  const cageRingLower = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 6, 12), materials.ironMat);
  cageRingLower.position.set(0, 1.94, 0.345);
  cageRingLower.rotation.x = Math.PI * 0.5;
  group.add(cageRingLower);

  const cageRingUpper = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.013, 6, 12), materials.ironMat);
  cageRingUpper.position.set(0, 2.02, 0.35);
  cageRingUpper.rotation.x = Math.PI * 0.5;
  group.add(cageRingUpper);

  const ribGeo = new THREE.BoxGeometry(0.016, 0.14, 0.016);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI * 0.25;
    const rib = new THREE.Mesh(ribGeo, materials.ironMat);
    rib.position.set(Math.cos(a) * 0.102, 1.97, 0.348 + Math.sin(a) * 0.102);
    rib.rotation.z = -Math.cos(a) * 0.16;
    rib.rotation.x = Math.sin(a) * 0.16;
    group.add(rib);
  }

  // Warm glowing ember coal bed nested inside the wrought-iron fire-cage
  const emberBed = new THREE.Mesh(new THREE.DodecahedronGeometry(0.072, 0), materials.emberMat);
  emberBed.position.set(0, 1.945, 0.348);
  emberBed.scale.set(1.08, 0.68, 1.08);
  group.add(emberBed);

  // Layered translucent additive flickering flame cluster
  const flameMesh = buildLayeredFlame(materials, {
    coreRadius: 0.068,
    coreHeight: 0.22,
    tongues: [
      { radius: 0.112, height: 0.36, x: 0, y: -0.015, z: 0, rotZ: 0.04, rotX: -0.03, phaseOffset: 0.0 },
      { radius: 0.088, height: 0.3, x: 0.034, y: -0.005, z: 0.026, rotZ: -0.15, rotX: 0.08, phaseOffset: 2.1 },
      { radius: 0.082, height: 0.27, x: -0.032, y: 0.005, z: -0.024, rotZ: 0.17, rotX: -0.1, phaseOffset: 4.3, tip: true },
    ],
  });
  flameMesh.position.set(0, 1.96, 0.35);
  group.add(flameMesh);

  // Soft warm camera-facing radial additive glow halo into the misty dungeon air
  const glowMat = materials.torchGlowMat.clone();
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.position.set(0, 2.09, 0.36);
  glowSprite.scale.set(1.48, 1.48, 1);
  glowSprite.renderOrder = 5;
  group.add(glowSprite);

  const flameOffset =
    direction === 'east'
      ? { x: 0.35, y: 2.07, z: 0 }
      : { x: 0, y: 2.07, z: 0.35 };

  return { group, flameMesh, glowSprite, flameOffset, baseIntensity: 4.4 };
}

export function createBrazier(materials) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Heavy octagonal stone pedestal base
  const base = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.22, 8), materials.trimMat), true, true);
  base.position.y = 0.11;
  group.add(base);

  // Iron tripod/stem
  const stem = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.42, 6), materials.ironMat), true, true);
  stem.position.y = 0.42;
  group.add(stem);

  // Hammered rusted iron fire bowl + riveted lip ring
  const bowl = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.26, 8), materials.ironMat), true, true);
  bowl.position.y = 0.74;
  group.add(bowl);

  const rim = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.44, 0.06, 8), materials.ironMat), true, true);
  rim.position.y = 0.86;
  group.add(rim);

  // Glowing coal bed
  const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.08, 8), materials.emberMat);
  embers.position.y = 0.87;
  group.add(embers);

  // Multi-tongued layered translucent additive fire cluster
  const flameMesh = buildLayeredFlame(materials, {
    coreRadius: 0.16,
    coreHeight: 0.38,
    tongues: [
      { radius: 0.24, height: 0.62, x: 0, y: -0.02, z: 0, rotZ: 0.03, rotX: -0.02, phaseOffset: 0.0 },
      { radius: 0.17, height: 0.48, x: 0.11, y: -0.01, z: 0.07, rotZ: -0.18, rotX: 0.08, phaseOffset: 2.0 },
      { radius: 0.16, height: 0.44, x: -0.1, y: -0.01, z: -0.08, rotZ: 0.2, rotX: -0.09, phaseOffset: 4.1, tip: true },
      { radius: 0.13, height: 0.38, x: -0.04, y: 0.0, z: 0.09, rotZ: 0.1, rotX: 0.14, phaseOffset: 5.2, tip: true },
    ],
  });
  flameMesh.position.y = 0.89;
  group.add(flameMesh);

  // Soft warm radial glow halo hovering over the brazier fire
  const glowMat = materials.brazierGlowMat.clone();
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.position.set(0, 1.24, 0);
  glowSprite.scale.set(2.15, 2.15, 1);
  glowSprite.renderOrder = 5;
  group.add(glowSprite);

  return {
    group,
    flameMesh,
    glowSprite,
    flameOffset: { x: 0, y: 1.18, z: 0 },
    baseIntensity: 5.6,
  };
}

export function createBarrel(materials, scale = 1.0) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const body = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.26, 0.72, 10), materials.woodMat), true, true);
  body.position.y = 0.36;
  group.add(body);

  // Recessed darker oak top lid
  const lid = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 10), materials.darkWoodMat), false, true);
  lid.position.y = 0.715;
  group.add(lid);

  // Three forged iron stave hoops (top, middle, bottom)
  const hoopSpecs = [
    { y: 0.13, rTop: 0.295, rBot: 0.285 },
    { y: 0.38, rTop: 0.305, rBot: 0.302 },
    { y: 0.61, rTop: 0.302, rBot: 0.298 },
  ];
  for (const hs of hoopSpecs) {
    const hoop = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(hs.rTop, hs.rBot, 0.06, 10), materials.ironMat),
      true,
      true
    );
    hoop.position.y = hs.y;
    group.add(hoop);
  }

  group.scale.setScalar(scale);
  return group;
}

export function createCrate(materials, scale = 1.0) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const box = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), materials.woodMat), true, true);
  box.position.y = 0.34;
  group.add(box);

  // Corner framing planks
  const frameGeo = new THREE.BoxGeometry(0.72, 0.09, 0.72);
  for (const fy of [0.06, 0.62]) {
    const f = setShadow(new THREE.Mesh(frameGeo, materials.darkWoodMat), true, true);
    f.position.y = fy;
    group.add(f);
  }

  // Banded forged iron corner brackets & mid-straps
  const cornerGeo = new THREE.BoxGeometry(0.08, 0.70, 0.08);
  for (const sx of [-0.33, 0.33]) {
    for (const sz of [-0.33, 0.33]) {
      const c = setShadow(new THREE.Mesh(cornerGeo, materials.ironMat), true, true);
      c.position.set(sx, 0.34, sz);
      group.add(c);
    }
  }
  const midStrap = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.065, 0.73), materials.ironMat), true, true);
  midStrap.position.y = 0.34;
  group.add(midStrap);

  group.scale.setScalar(scale);
  return group;
}

export function createRubblePile(materials, rng) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const count = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < count; i++) {
    const r = 0.1 + rng() * 0.18;
    const rock = setShadow(
      new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), materials.rubbleMat),
      true,
      true
    );
    const angle = rng() * Math.PI * 2;
    const dist = rng() * 0.34;
    rock.position.set(Math.cos(angle) * dist, r * 0.6, Math.sin(angle) * dist);
    rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    rock.scale.set(1 + rng() * 0.4, 0.6 + rng() * 0.4, 1 + rng() * 0.3);
    group.add(rock);
  }

  return group;
}

export function createBonesCluster(materials, rng) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const boneCount = 2 + Math.floor(rng() * 3);
  const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.34, 5);
  const knobGeo = new THREE.SphereGeometry(0.036, 5, 4);

  for (let i = 0; i < boneCount; i++) {
    const b = new THREE.Group();
    const shaft = setShadow(new THREE.Mesh(shaftGeo, materials.boneMat), false, true);
    shaft.rotation.z = Math.PI * 0.5;
    b.add(shaft);

    for (const sx of [-0.16, 0.16]) {
      const k = new THREE.Mesh(knobGeo, materials.boneMat);
      k.position.x = sx;
      b.add(k);
    }

    b.position.set((rng() - 0.5) * 0.55, 0.03, (rng() - 0.5) * 0.55);
    b.rotation.y = rng() * Math.PI * 2;
    group.add(b);
  }

  if (rng() < 0.78) {
    const skull = new THREE.Group();
    const cranium = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), materials.boneMat), true, true);
    cranium.scale.set(0.92, 0.95, 1.05);
    skull.add(cranium);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.09), materials.boneMat);
    jaw.position.set(0, -0.07, 0.05);
    skull.add(jaw);

    const eyeGeo = new THREE.BoxGeometry(0.038, 0.034, 0.03);
    for (const ex of [-0.038, 0.038]) {
      const eye = new THREE.Mesh(eyeGeo, materials.darkPitMat);
      eye.position.set(ex, 0.0, 0.095);
      skull.add(eye);
    }

    skull.position.set((rng() - 0.5) * 0.32, 0.1, (rng() - 0.5) * 0.32);
    skull.rotation.set(-0.2 + rng() * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
    group.add(skull);
  }

  return group;
}

export function createCobweb(materials) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const web1 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), materials.cobwebMat);
  web1.position.set(0.35, 2.05, 0.35);
  web1.rotation.y = Math.PI * 0.25;
  web1.rotation.x = 0.2;
  group.add(web1);

  const web2 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), materials.cobwebMat);
  web2.position.set(0.24, 1.58, 0.24);
  web2.rotation.y = Math.PI * 0.25;
  web2.rotation.x = -0.15;
  group.add(web2);

  return group;
}

export function createBanner(materials, direction = 'south', variant = 0) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (direction === 'east') {
    group.rotation.y = Math.PI * 0.5;
  }

  const rod = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.04, 6), materials.ironMat), false, true);
  rod.rotation.z = Math.PI * 0.5;
  rod.position.set(0, 2.28, 0.06);
  group.add(rod);

  const clothPivot = new THREE.Group();
  clothPivot.position.set(0, 2.26, 0.07);
  group.add(clothPivot);

  const mat = materials.bannerMats[variant % materials.bannerMats.length];
  const clothMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.44), mat);
  clothMesh.position.set(0, -0.72, 0.01);
  clothMesh.receiveShadow = true;
  clothPivot.add(clothMesh);

  return { group, clothPivot };
}

// Hanging wrought-iron wall chains with shackles mounted on select full-height walls
export function createHangingChains(materials, direction = 'south', rng) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (direction === 'east') {
    group.rotation.y = Math.PI * 0.5;
  }

  // Bolted iron wall anchor plate
  const plate = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.05), materials.ironMat), false, true);
  plate.position.set(0, 2.26, 0.025);
  group.add(plate);

  const linkGeo = new THREE.TorusGeometry(0.048, 0.015, 5, 8);
  const shackleGeo = new THREE.TorusGeometry(0.09, 0.022, 6, 10);
  const chainPivots = [];

  const strandSpecs = [
    { x: -0.15, links: 6 + Math.floor(rng() * 4), hasShackle: true },
    { x: 0.15, links: 4 + Math.floor(rng() * 4), hasShackle: rng() < 0.65 },
  ];

  for (const spec of strandSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(spec.x, 2.22, 0.08);
    group.add(pivot);

    for (let i = 0; i < spec.links; i++) {
      const link = new THREE.Mesh(linkGeo, materials.ironMat);
      link.position.y = -0.05 - i * 0.082;
      link.rotation.y = i % 2 === 0 ? 0 : Math.PI * 0.5;
      link.scale.set(0.85, 1.2, 0.85);
      pivot.add(link);
    }

    if (spec.hasShackle) {
      const shackle = new THREE.Mesh(shackleGeo, materials.ironMat);
      shackle.position.y = -0.07 - spec.links * 0.082;
      shackle.rotation.x = 0.25;
      pivot.add(shackle);
    }

    chainPivots.push({ pivot, phase: rng() * Math.PI * 2 });
  }

  return { group, chainPivots };
}

// Flickering tiny floor wax candles tucked near shrines, key pedestals & altars
export function createFloorCandles(materials, rng) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Melted wax drip puddle base
  const waxPool = setShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.018, 8), materials.candleWaxMat),
    false,
    true
  );
  waxPool.position.y = 0.009;
  group.add(waxPool);

  const specs = [
    { x: -0.06, z: -0.03, r: 0.036, h: 0.21 + rng() * 0.07 },
    { x: 0.065, z: 0.02, r: 0.032, h: 0.14 + rng() * 0.05 },
    { x: -0.01, z: 0.075, r: 0.028, h: 0.09 + rng() * 0.04 },
  ];

  const flames = [];
  const flameGeo = createFlameTongueGeo(0.024, 0.085);

  for (const sp of specs) {
    const body = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(sp.r * 0.92, sp.r, sp.h, 6), materials.candleWaxMat),
      false,
      true
    );
    body.position.set(sp.x, sp.h * 0.5 + 0.015, sp.z);
    group.add(body);

    const flame = new THREE.Mesh(flameGeo, materials.flameInnerMat);
    flame.position.set(sp.x, sp.h + 0.015, sp.z);
    flame.renderOrder = 4;
    group.add(flame);
    flames.push({ mesh: flame, phase: rng() * Math.PI * 2 });
  }

  // Tiny warm radial glow halo shared by the candle cluster
  const glowMat = materials.candleGlowMat.clone();
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.position.set(0, 0.28, 0);
  glowSprite.scale.set(0.62, 0.62, 1);
  glowSprite.renderOrder = 5;
  group.add(glowSprite);

  return { group, flames, glowSprite };
}

export function createCellBars(materials, orientation = 'ns') {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (orientation === 'ew') {
    group.rotation.y = Math.PI * 0.5;
  }

  const beamGeo = new THREE.BoxGeometry(1.98, 0.09, 0.12);
  for (const by of [0.1, 1.25, 2.38]) {
    const beam = setShadow(new THREE.Mesh(beamGeo, materials.ironMat), true, true);
    beam.position.y = by;
    group.add(beam);
  }

  const barGeo = new THREE.CylinderGeometry(0.038, 0.038, 2.36, 6);
  for (let i = 0; i < 7; i++) {
    const bx = -0.84 + i * 0.28;
    const bar = setShadow(new THREE.Mesh(barGeo, materials.ironMat), true, true);
    bar.position.set(bx, 1.24, 0);
    group.add(bar);
  }

  return group;
}

export function createPuddle(materials, rx = 0.85, rz = 0.72, rot = 0) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Crisp darkened damp-stone outer halo ring underneath
  const outerHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2.34, rz * 2.34),
    materials.puddleEdgeMat
  );
  outerHalo.rotation.x = -Math.PI * 0.5;
  outerHalo.rotation.z = rot + 0.14;
  outerHalo.position.y = -0.005;
  outerHalo.receiveShadow = true;
  group.add(outerHalo);

  // Tight inner saturated dark-stone rim right around water shoreline
  const innerRim = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2.12, rz * 2.12),
    materials.puddleEdgeMat
  );
  innerRim.rotation.x = -Math.PI * 0.5;
  innerRim.rotation.z = rot - 0.05;
  innerRim.position.y = -0.002;
  innerRim.receiveShadow = true;
  group.add(innerRim);

  // Rich dark mirror reflective water surface with animated ripple normalMap catching firelight
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2, rz * 2),
    materials.puddleMat
  );
  waterMesh.rotation.x = -Math.PI * 0.5;
  waterMesh.rotation.z = rot;
  waterMesh.position.y = 0.0;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Broad warm/cool firelight reflection sheen sitting on the puddle surface
  const glintMat = materials.puddleGlintMat.clone();
  const glintMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 1.56, rz * 1.56),
    glintMat
  );
  glintMesh.rotation.x = -Math.PI * 0.5;
  glintMesh.rotation.z = rot;
  glintMesh.position.y = 0.004;
  glintMesh.renderOrder = 2;
  group.add(glintMesh);

  // Concentrated bright specular firelight highlight core dancing on the water ripples
  const glintCoreMat = materials.puddleGlintMat.clone();
  const glintCoreMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 0.72, rz * 0.72),
    glintCoreMat
  );
  glintCoreMesh.rotation.x = -Math.PI * 0.5;
  glintCoreMesh.rotation.z = rot + 0.35;
  glintCoreMesh.position.y = 0.006;
  glintCoreMesh.renderOrder = 3;
  group.add(glintCoreMesh);

  group.userData.glintMesh = glintMesh;
  group.userData.glintCoreMesh = glintCoreMesh;
  group.userData.rx = rx;
  group.userData.rz = rz;

  return group;
}

// Recessed gothic stone wall skull alcove with perched skull & tiny flickering candle stub
export function createWallSkullAlcove(materials, direction = 'south', rng) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (direction === 'east') {
    group.rotation.y = Math.PI * 0.5;
  }

  // Dark recessed arch interior cavity (flush against wall face, framed by protruding stone surround)
  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.03), materials.alcoveDarkMat);
  cavity.position.set(0, 1.44, 0.015);
  group.add(cavity);

  // Carved stone sill ledge projecting gently from the wall
  const sill = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.22), materials.trimMat), true, true);
  sill.position.set(0, 1.13, 0.11);
  group.add(sill);

  const sillCorbel = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.14), materials.wallCapMat), false, true);
  sillCorbel.position.set(0, 1.05, 0.07);
  group.add(sillCorbel);

  // Left & right carved stone niche jamb columns
  const jambGeo = new THREE.BoxGeometry(0.10, 0.58, 0.16);
  for (const sx of [-0.27, 0.27]) {
    const jamb = setShadow(new THREE.Mesh(jambGeo, materials.trimMat), true, true);
    jamb.position.set(sx, 1.46, 0.08);
    group.add(jamb);
  }

  // Stepped gothic arch header & central carved keystone
  const archL = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.17), materials.trimMat), true, true);
  archL.position.set(-0.12, 1.78, 0.085);
  archL.rotation.z = 0.24;
  group.add(archL);

  const archR = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.17), materials.trimMat), true, true);
  archR.position.set(0.12, 1.78, 0.085);
  archR.rotation.z = -0.24;
  group.add(archR);

  const keystone = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.20), materials.wallCapMat), true, true);
  keystone.position.set(0, 1.83, 0.10);
  group.add(keystone);

  // Perched weathered skull inside the niche
  const skull = new THREE.Group();
  const cranium = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.105, 7, 6), materials.boneMat), true, true);
  cranium.scale.set(0.92, 0.96, 1.04);
  skull.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.065, 0.085), materials.boneMat);
  jaw.position.set(0, -0.065, 0.045);
  skull.add(jaw);

  const eyeGeo = new THREE.BoxGeometry(0.036, 0.032, 0.028);
  for (const ex of [-0.036, 0.036]) {
    const eye = new THREE.Mesh(eyeGeo, materials.darkPitMat);
    eye.position.set(ex, 0.0, 0.09);
    skull.add(eye);
  }

  const skullSide = rng() < 0.5 ? -0.075 : 0.075;
  skull.position.set(skullSide, 1.28, 0.11);
  skull.rotation.set(-0.08, (rng() - 0.5) * 0.45, (rng() - 0.5) * 0.14);
  group.add(skull);

  // Tiny melted wax candle stub tucked beside the skull on the sill
  const candleX = -skullSide * 1.45;
  const candleH = 0.11 + rng() * 0.05;
  const candle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.032, candleH, 6),
    materials.candleWaxMat
  );
  candle.position.set(candleX, 1.175 + candleH * 0.5, 0.14);
  group.add(candle);

  const flame = new THREE.Mesh(createFlameTongueGeo(0.022, 0.08), materials.flameInnerMat);
  flame.position.set(candleX, 1.175 + candleH, 0.14);
  flame.renderOrder = 4;
  group.add(flame);

  const glowMat = materials.candleGlowMat.clone();
  glowMat.opacity = 0.22;
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.position.set(candleX, 1.22 + candleH, 0.16);
  glowSprite.scale.set(0.58, 0.58, 1);
  glowSprite.renderOrder = 5;
  group.add(glowSprite);

  return { group, flame, glowSprite, phase: rng() * Math.PI * 2 };
}

// Cracked glowing floor ember grate / volcanic fissure for Depth 3+ Ossuary rooms (walkable, zero collider)
export function createEmberFissure(materials, rng) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const fissureMat = materials.emberFissureMat.clone();
  const size = 1.42 + rng() * 0.34;
  const fissureMesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), fissureMat);
  fissureMesh.rotation.x = -Math.PI * 0.5;
  fissureMesh.rotation.z = rng() * Math.PI * 2;
  fissureMesh.position.y = 0.014;
  fissureMesh.receiveShadow = true;
  group.add(fissureMesh);

  // Optional flush forged-iron ember grate bars spanning part of the fissure (~55% chance)
  if (rng() < 0.55) {
    const grateRot = (Math.floor(rng() * 2) * Math.PI) / 2;
    const grate = new THREE.Group();
    grate.rotation.y = grateRot;
    const frameGeo = new THREE.BoxGeometry(0.96, 0.024, 0.06);
    for (const fz of [-0.45, 0.45]) {
      const fr = setShadow(new THREE.Mesh(frameGeo, materials.ironMat), false, true);
      fr.position.set(0, 0.012, fz);
      grate.add(fr);
    }
    const barGeo = new THREE.BoxGeometry(0.04, 0.02, 0.90);
    for (let i = -2; i <= 2; i++) {
      const bar = setShadow(new THREE.Mesh(barGeo, materials.ironMat), false, true);
      bar.position.set(i * 0.19, 0.012, 0);
      grate.add(bar);
    }
    group.add(grate);
  }

  // Subtle warm additive underground ember heat glow hovering just above the crack
  const glowMat = materials.puddleGlintMat.clone();
  glowMat.color.setHex(0xff5e14);
  glowMat.opacity = 0.24;
  const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.12, size * 1.12), glowMat);
  glowMesh.rotation.x = -Math.PI * 0.5;
  glowMesh.position.y = 0.019;
  glowMesh.renderOrder = 2;
  group.add(glowMesh);

  return { group, fissureMat, glowMesh, phase: rng() * Math.PI * 2 };
}

export function createRuneCircle(materials) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Wide subtle arcane blue floor glow halo
  const haloMat = materials.runeHaloMat.clone();
  const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), haloMat);
  haloMesh.rotation.x = -Math.PI * 0.5;
  haloMesh.position.y = 0.018;
  group.add(haloMesh);

  const outerMat = materials.runeMat.clone();
  const outerMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), outerMat);
  outerMesh.rotation.x = -Math.PI * 0.5;
  outerMesh.position.y = 0.022;
  group.add(outerMesh);

  const innerMat = materials.runeMat.clone();
  innerMat.opacity = 0.78;
  const innerMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), innerMat);
  innerMesh.rotation.x = -Math.PI * 0.5;
  innerMesh.position.y = 0.026;
  group.add(innerMesh);

  // Softly rotating raised translucent outer rune ring hovering above the floor sigil
  const raisedMat = materials.runeRaisedRingMat.clone();
  const raisedRingMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.75, 3.75), raisedMat);
  raisedRingMesh.rotation.x = -Math.PI * 0.5;
  raisedRingMesh.position.y = 0.26;
  raisedRingMesh.renderOrder = 3;
  group.add(raisedRingMesh);

  // Subtle vertical translucent arcane shimmer veil around the outer ring perimeter
  const veilMat = materials.runeVeilMat.clone();
  const veilMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 1.72, 0.34, 24, 1, true), veilMat);
  veilMesh.position.y = 0.18;
  veilMesh.renderOrder = 3;
  group.add(veilMesh);

  // Pulsing cold-blue atmospheric glow aura sprite contrasting sharply with warm amber firelight
  const auraMat = materials.runeAuraMat.clone();
  const auraSprite = new THREE.Sprite(auraMat);
  auraSprite.position.set(0, 0.62, 0);
  auraSprite.scale.set(3.9, 2.8, 1);
  auraSprite.renderOrder = 4;
  group.add(auraSprite);

  return { group, outerMesh, innerMesh, haloMesh, raisedRingMesh, veilMesh, auraSprite };
}

export function createMoonlightGrate(materials) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  // Floor iron drain grate inset (walkable)
  const drainPit = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.42), materials.darkPitMat);
  drainPit.rotation.x = -Math.PI * 0.5;
  drainPit.position.y = 0.008;
  group.add(drainPit);

  const frameGeoH = new THREE.BoxGeometry(1.52, 0.04, 0.09);
  const frameGeoV = new THREE.BoxGeometry(0.09, 0.04, 1.52);
  for (const p of [-0.72, 0.72]) {
    const fh = setShadow(new THREE.Mesh(frameGeoH, materials.ironMat), false, true);
    fh.position.set(0, 0.014, p);
    group.add(fh);
    const fv = setShadow(new THREE.Mesh(frameGeoV, materials.ironMat), false, true);
    fv.position.set(p, 0.014, 0);
    group.add(fv);
  }
  const barGeo = new THREE.BoxGeometry(1.42, 0.03, 0.045);
  for (let i = -2; i <= 2; i++) {
    const b = setShadow(new THREE.Mesh(barGeo, materials.ironMat), false, true);
    b.position.set(0, 0.014, i * 0.25);
    group.add(b);
  }

  // Crisp cold blue (#6ea8f0) moonlight pool with iron grate shadow bars projected on flagstones
  const poolMat = materials.moonPoolMat.clone();
  const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 4.7), poolMat);
  poolMesh.rotation.x = -Math.PI * 0.5;
  poolMesh.position.y = 0.022;
  group.add(poolMesh);

  // Brighter inner floor shaft decal reinforcing the cold moonlight contrast & crisp grate shadow
  const corePoolMat = materials.moonPoolMat.clone();
  corePoolMat.opacity = 0.52;
  const corePoolMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 2.75), corePoolMat);
  corePoolMesh.rotation.x = -Math.PI * 0.5;
  corePoolMesh.position.y = 0.025;
  group.add(corePoolMesh);

  // Outer soft tilted translucent volumetric moonlight god-ray shaft
  const shaftMat = materials.moonShaftMat.clone();
  const shaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.98, 5.1, 16, 1, true), shaftMat);
  shaftMesh.position.set(-0.38, 2.45, -0.38);
  shaftMesh.rotation.z = -0.15;
  shaftMesh.rotation.x = 0.15;
  shaftMesh.renderOrder = 4;
  group.add(shaftMesh);

  // Inner concentrated volumetric god-ray core for genuine atmospheric depth
  const innerShaftMat = materials.moonShaftMat.clone();
  innerShaftMat.opacity = 0.14;
  const innerShaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 1.15, 4.9, 12, 1, true), innerShaftMat);
  innerShaftMesh.position.set(-0.36, 2.38, -0.36);
  innerShaftMesh.rotation.z = -0.15;
  innerShaftMesh.rotation.x = 0.15;
  innerShaftMesh.renderOrder = 4;
  group.add(innerShaftMesh);

  // Slow drifting illuminated dust motes suspended inside the tilted moonbeam
  const dustCount = 26;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustMeta = [];
  for (let i = 0; i < dustCount; i++) {
    // Deterministic pseudo-random distribution inside tilted cone
    const s1 = Math.sin(i * 12.9898 + 1.7) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 78.233 + 3.1) * 43758.5453;
    const r2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 39.425 + 5.9) * 43758.5453;
    const r3 = s3 - Math.floor(s3);

    const hFrac = r1; // 0..1 along shaft height (0.35 .. 3.95)
    const ang = r2 * Math.PI * 2;
    const rad = Math.sqrt(r3) * (1.55 - hFrac * 0.65);
    const y = 0.35 + hFrac * 3.6;
    const tiltOffset = -0.15 * y;

    dustPositions[i * 3] = Math.cos(ang) * rad + tiltOffset;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = Math.sin(ang) * rad + tiltOffset;

    dustMeta.push({
      baseAng: ang,
      rad,
      hFrac,
      speed: 0.032 + (i % 5) * 0.008,
      driftPhase: r2 * Math.PI * 2,
    });
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustPoints = new THREE.Points(dustGeo, materials.moonDustMat.clone());
  dustPoints.userData.dustMeta = dustMeta;
  dustPoints.renderOrder = 5;
  group.add(dustPoints);

  return { group, shaftMesh, innerShaftMesh, poolMesh, corePoolMesh, dustPoints };
}

export function createSpikeTrap(materials, phaseOffset = 0) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  const plate = setShadow(new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.05, 1.52), materials.spikePlateMat), false, true);
  plate.position.y = 0.025;
  group.add(plate);

  const warningMat = materials.warningMat.clone();
  const warningRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 4), warningMat);
  warningRing.rotation.x = -Math.PI * 0.5;
  warningRing.rotation.z = Math.PI * 0.25;
  warningRing.position.y = 0.056;
  group.add(warningRing);

  const spikesGroup = new THREE.Group();
  spikesGroup.position.y = -0.45;
  const spikeGeo = new THREE.ConeGeometry(0.068, 0.72, 5);
  const offsets = [-0.4, 0, 0.4];
  for (const oz of offsets) {
    for (const ox of offsets) {
      const spike = setShadow(new THREE.Mesh(spikeGeo, materials.steelBladeMat), true, true);
      spike.position.set(ox, 0.36, oz);
      spikesGroup.add(spike);
    }
  }
  group.add(spikesGroup);

  return { group, spikesGroup, warningRing, phaseOffset };
}

export function createPendulumTrap(materials, orientation = 'ew', phaseOffset = 0) {
  const THREE = globalThis.THREE;
  const group = new THREE.Group();

  if (orientation === 'ns') {
    group.rotation.y = Math.PI * 0.5;
  }

  const groove = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.16), materials.darkPitMat);
  groove.rotation.x = -Math.PI * 0.5;
  groove.position.y = 0.015;
  group.add(groove);

  const pivotY = 2.75;
  const anchor = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.32), materials.ironMat), false, true);
  anchor.position.set(0, pivotY, 0);
  group.add(anchor);

  const armPivot = new THREE.Group();
  armPivot.position.set(0, pivotY, 0);
  group.add(armPivot);

  const armLen = 2.05;
  const rod = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, armLen, 6), materials.ironMat), true, true);
  rod.position.y = -armLen * 0.5;
  armPivot.add(rod);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.56, 0.12);
  bladeShape.quadraticCurveTo(0, -0.34, 0.56, 0.12);
  bladeShape.quadraticCurveTo(0, 0.02, -0.56, 0.12);

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  bladeGeo.center();

  const blade = setShadow(new THREE.Mesh(bladeGeo, materials.steelBladeMat), true, true);
  blade.position.set(0, -armLen - 0.08, 0);
  armPivot.add(blade);

  return { group, armPivot, phaseOffset };
}
