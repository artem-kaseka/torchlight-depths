const THREE = globalThis.THREE;

// ============================================================================
// TORCHLIGHT DEPTHS — Procedural 3D Character & Monster Models
// Dark-fantasy sculpted miniatures with grounded contact shadows, rich low-albedo
// forged iron & tarnished brass materials, articulated animations, 3-segment
// flowing cloak, 3-hit sword combos, expressive monster telegraphs,
// boss ground-slam warning ring, and hit flash.
// ============================================================================

function makeMat(color, roughness = 0.84, metalness = 0.08, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function makeGlowMat(color, extra = {}) {
  return new THREE.MeshBasicMaterial({
    color,
    ...extra,
  });
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function expLerp(cur, target, rate, dt) {
  return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}

// ============================================================================
// Shared Soft Grounded Contact Shadow Disc
// One cached procedural radial falloff CanvasTexture tinted to deep indigo-black
// (0x050810) and placed at y = 0.012 under every character & monster.
// ============================================================================
let sharedContactShadowTex = null;

export function createContactShadowTexture() {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  if (typeof document === 'undefined') return null;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.49);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.84)');
  grad.addColorStop(0.56, 'rgba(255, 255, 255, 0.44)');
  grad.addColorStop(0.80, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData = { shared: true };

  sharedContactShadowTex = tex;
  return tex;
}

function createContactShadow(radiusX, radiusZ = radiusX, opacity = 0.54) {
  const tex = createContactShadowTexture();
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x050810,
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = 0.012;
  mesh.renderOrder = 0;
  mesh.userData.noShadow = true;
  mesh.userData.noFlash = true;
  return mesh;
}

function enableShadows(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child.isMesh) {
      if (child.userData.noShadow) {
        child.castShadow = false;
        child.receiveShadow = false;
      } else {
        child.castShadow = cast;
        child.receiveShadow = receive;
      }
    }
  });
}

function createFlashController(root) {
  const entries = [];
  const seen = new Set();
  root.traverse((child) => {
    if (!child.isMesh || child.userData.noFlash) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const mat of mats) {
      if (!mat || seen.has(mat) || !mat.isMeshStandardMaterial) continue;
      seen.add(mat);
      entries.push({
        mat,
        baseEmissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
        baseIntensity: mat.emissiveIntensity ?? 1.0,
      });
    }
  });

  let timer = 0;
  let duration = 0.16;
  const flashColor = new THREE.Color(0xffffff);
  const scratchColor = new THREE.Color();

  return {
    trigger(colorHex = 0xffeedd, dur = 0.16) {
      flashColor.setHex(colorHex);
      duration = Math.max(0.05, dur);
      timer = duration;
    },
    update(dt) {
      if (timer <= 0) return;
      timer = Math.max(0, timer - dt);
      const t = timer / duration;
      const strength = t * t;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (timer <= 0) {
          e.mat.emissive.copy(e.baseEmissive);
          e.mat.emissiveIntensity = e.baseIntensity;
        } else {
          scratchColor.copy(e.baseEmissive).lerp(flashColor, strength);
          e.mat.emissive.copy(scratchColor);
          e.mat.emissiveIntensity = e.baseIntensity + strength * 1.45;
        }
      }
    },
  };
}

function disposeObjectTree(root) {
  const geos = new Set();
  const mats = new Set();
  root.traverse((child) => {
    if (child.geometry) geos.add(child.geometry);
    if (child.material) {
      const list = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of list) {
        if (m) {
          if (m.map && !(m.map.userData && m.map.userData.shared)) {
            m.map.dispose();
          }
          mats.add(m);
        }
      }
    }
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
}

/**
 * Builds a crescent slash-arc mesh in the XZ plane for crisp readable sword/cleaver swings.
 */
function createSlashArcMesh(innerR, outerR, spanRad, outerHex, innerHex, baseOpacity = 0.62) {
  const segs = 28;
  const positions = [];
  const colors = [];
  const indices = [];

  const cOuter = new THREE.Color(outerHex);
  const cInner = new THREE.Color(innerHex);
  const cTmp = new THREE.Color();

  for (let i = 0; i <= segs; i++) {
    const u = i / segs; // 0 = trailing tail, 1 = leading blade tip
    const ang = -spanRad * 0.5 + u * spanRad;
    const tipPinch = Math.sin(u * Math.PI);
    const taper = Math.pow(Math.max(0, tipPinch), 0.72) * (0.28 + 0.72 * Math.pow(u, 0.55));
    const rOut = outerR;
    const rIn = outerR - (outerR - innerR) * taper;

    const sx = Math.sin(ang);
    const cz = Math.cos(ang);

    positions.push(sx * rIn, 0, cz * rIn);
    const tailFade = Math.pow(u, 1.45);
    cTmp.copy(cInner).multiplyScalar(0.10 + 0.34 * tailFade * tipPinch);
    colors.push(cTmp.r, cTmp.g, cTmp.b);

    positions.push(sx * rOut, 0.018, cz * rOut);
    cTmp.copy(cOuter).multiplyScalar(0.28 + 0.72 * tailFade * (0.35 + 0.65 * tipPinch));
    colors.push(cTmp.r, cTmp.g, cTmp.b);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: baseOpacity,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.noShadow = true;
  mesh.userData.noFlash = true;
  mesh.visible = false;
  return mesh;
}

// ============================================================================
// 1. HERO MODEL (~1.42 units tall)
// Deep weathered charcoal-navy hooded cloak (3 cascading hinged cape segments),
// blackened forged iron breastplate & beveled layered pauldrons with tarnished
// brass rivets & buckle, shadowed hood face with glinting eyes, hanging leather
// potion pouch, wrought-iron cage basket torch, fuller-detail steel broadsword,
// 3-hit combo animations & emerald-gold heal rings.
// ============================================================================
export function createHeroModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Soft grounded contact shadow disc
  const contactShadow = createContactShadow(0.56, 0.52, 0.54);
  group.add(contactShadow);

  // Rich, low-albedo dark-fantasy materials (resist chalky white blow-out under close torchlight)
  const cloakMat = makeMat(0x1b222e, 0.94, 0.03);
  const cloakMidMat = makeMat(0x161c27, 0.95, 0.03);
  const cloakDarkMat = makeMat(0x10151e, 0.96, 0.02);
  const cloakTrimMat = makeMat(0x283142, 0.90, 0.05);
  const ironMat = makeMat(0x2c3442, 0.52, 0.55);
  const ironDarkMat = makeMat(0x1d232e, 0.58, 0.52);
  const brassMat = makeMat(0x9c7a3c, 0.38, 0.72);
  const leatherMat = makeMat(0x2a1c13, 0.88, 0.04);
  const leatherDarkMat = makeMat(0x1b120c, 0.91, 0.03);
  const skinMat = makeMat(0x5c4637, 0.92, 0.02);
  const hoodShadowMat = makeMat(0x090c12, 0.98, 0.0);
  const steelMat = makeMat(0x606c7b, 0.36, 0.74);
  const steelFullerMat = makeMat(0x2c3440, 0.48, 0.66);
  const steelEdgeMat = makeMat(0x7c8a9b, 0.26, 0.80, { emissive: 0x000000, emissiveIntensity: 0.0 });
  const woodMat = makeMat(0x3a2416, 0.92, 0.03);
  const coalMat = makeMat(0x26120a, 0.95, 0.02, { emissive: 0x9c2e08, emissiveIntensity: 1.15 });
  const coalBrightMat = makeGlowMat(0xff6b1c);
  const potionMat = makeMat(0xb82238, 0.32, 0.10, { emissive: 0x801022, emissiveIntensity: 1.05 });
  const potionGlowMat = makeGlowMat(0xff526c, { transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
  const glassNeckMat = makeMat(0x8fa4b8, 0.25, 0.15, { transparent: true, opacity: 0.78 });

  // --- Articulated Legs (hip -> thigh -> kneePivot -> boot + foot, feet at y = 0) ---
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, 0.47, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.068, 0.23, 7), cloakDarkMat);
    thigh.position.y = -0.11;
    hip.add(thigh);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 5), ironMat);
    kneeCap.position.set(0, -0.22, 0.018);
    kneeCap.scale.set(0.96, 0.92, 1.05);
    hip.add(kneeCap);

    const kneeRivet = new THREE.Mesh(new THREE.SphereGeometry(0.014, 5, 4), brassMat);
    kneeRivet.position.set(0, -0.22, 0.084);
    hip.add(kneeRivet);

    const knee = new THREE.Group();
    knee.position.set(0, -0.22, 0);
    hip.add(knee);

    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.076, 0.065, 7), leatherDarkMat);
    bootCuff.position.y = -0.02;
    knee.add(bootCuff);

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.067, 0.22, 7), leatherMat);
    boot.position.y = -0.13;
    knee.add(boot);

    const shinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.16, 0.032), ironDarkMat);
    shinGuard.position.set(0, -0.12, 0.062);
    knee.add(shinGuard);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.08, 0.215), leatherDarkMat);
    foot.position.set(0, -0.21, 0.045);
    knee.add(foot);

    return { hip, knee };
  }

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  // --- Torso, Blackened Iron Breastplate, Tarnished Brass Rivets, Belt & Layered Pauldrons ---
  const torso = new THREE.Group();
  torso.position.y = 0.76;
  bodyPivot.add(torso);

  const tunicCore = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.50, 8), cloakDarkMat);
  torso.add(tunicCore);

  // Main beveled forged iron cuirass
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.265), ironMat);
  chestPlate.position.set(0, 0.06, 0.015);
  torso.add(chestPlate);

  // Sculpted beveled sternum keel & lower plackart lame
  const chestKeel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.062), ironMat);
  chestKeel.position.set(0, 0.08, 0.138);
  torso.add(chestKeel);

  const chestBevel = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.032), ironDarkMat);
  chestBevel.position.set(0, 0.08, 0.162);
  torso.add(chestBevel);

  const plackart = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.28), ironDarkMat);
  plackart.position.set(0, -0.075, 0.015);
  torso.add(plackart);

  // Tarnished brass chest rivets
  const rivetPositions = [
    [-0.12, 0.17, 0.150],
    [0.12, 0.17, 0.150],
    [-0.11, -0.02, 0.152],
    [0.11, -0.02, 0.152],
  ];
  for (let i = 0; i < rivetPositions.length; i++) {
    const rp = rivetPositions[i];
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), brassMat);
    rivet.position.set(rp[0], rp[1], rp[2]);
    torso.add(rivet);
  }

  // Sculpted gorget with brass throat clasp
  const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.21, 0.09, 8), ironDarkMat);
  gorget.position.set(0, 0.25, 0);
  torso.add(gorget);

  const gorgetClasp = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.042, 0.03), brassMat);
  gorgetClasp.position.set(0, 0.245, 0.165);
  torso.add(gorgetClasp);

  // Heavy leather belt + framed tarnished brass buckle
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.092, 0.295), leatherMat);
  belt.position.set(0, -0.15, 0);
  torso.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.082, 0.038), brassMat);
  buckle.position.set(0, -0.15, 0.150);
  torso.add(buckle);

  const buckleInset = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.044, 0.044), leatherDarkMat);
  buckleInset.position.set(0, -0.15, 0.151);
  torso.add(buckleInset);

  // Hanging stitched leather potion pouch on left (+X) hip
  const pouchGroup = new THREE.Group();
  pouchGroup.position.set(0.215, -0.20, 0.04);
  pouchGroup.rotation.z = 0.08;
  torso.add(pouchGroup);

  const pouchStrap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.05), leatherDarkMat);
  pouchStrap.position.y = 0.05;
  pouchGroup.add(pouchStrap);

  const pouchBody = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.125, 0.115), leatherMat);
  pouchBody.position.y = -0.02;
  pouchGroup.add(pouchBody);

  const pouchFlap = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.052, 0.122), leatherDarkMat);
  pouchFlap.position.set(0.005, 0.025, 0);
  pouchFlap.rotation.z = -0.18;
  pouchGroup.add(pouchFlap);

  const pouchClasp = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.032), brassMat);
  pouchClasp.position.set(0.048, 0.002, 0);
  pouchGroup.add(pouchClasp);

  // Crimson hip flask tucked in a leather loop on right (-X) hip (hidden while drinking)
  const hipHolster = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 5, 10), leatherDarkMat);
  hipHolster.position.set(-0.205, -0.185, 0.07);
  hipHolster.rotation.x = Math.PI * 0.5;
  torso.add(hipHolster);

  const hipFlask = new THREE.Mesh(new THREE.SphereGeometry(0.054, 7, 6), potionMat);
  hipFlask.position.set(-0.205, -0.195, 0.07);
  torso.add(hipFlask);

  // Front armored cloth tasset with dark trim & brass stud
  const tassetFront = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.042), cloakMat);
  tassetFront.position.set(0, -0.265, 0.13);
  tassetFront.rotation.x = -0.14;
  torso.add(tassetFront);

  const tassetTrim = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.026, 0.046), cloakTrimMat);
  tassetTrim.position.set(0, -0.34, 0.142);
  tassetTrim.rotation.x = -0.14;
  torso.add(tassetTrim);

  // Beveled layered forged-iron pauldrons with tarnished brass studs
  for (const side of [-1, 1]) {
    const pauldronUpper = new THREE.Mesh(
      new THREE.SphereGeometry(0.138, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
      ironMat
    );
    pauldronUpper.position.set(side * 0.245, 0.225, 0);
    pauldronUpper.rotation.z = -side * 0.34;
    pauldronUpper.scale.set(1.06, 0.90, 1.16);
    torso.add(pauldronUpper);

    // Second overlapping lower shoulder lame
    const pauldronLower = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 8, 5, 0, Math.PI * 2, Math.PI * 0.20, Math.PI * 0.36),
      ironDarkMat
    );
    pauldronLower.position.set(side * 0.275, 0.175, 0);
    pauldronLower.rotation.z = -side * 0.44;
    pauldronLower.scale.set(1.04, 0.88, 1.14);
    torso.add(pauldronLower);

    const pauldronRim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.017, 5, 10, Math.PI), ironDarkMat);
    pauldronRim.position.set(side * 0.255, 0.185, 0);
    pauldronRim.rotation.z = -side * 0.36;
    pauldronRim.rotation.x = Math.PI * 0.5;
    torso.add(pauldronRim);

    // Tarnished brass pauldron rivet
    const pStud = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), brassMat);
    pStud.position.set(side * 0.305, 0.255, 0.055);
    torso.add(pStud);
  }

  // --- Dynamic 3-Segment Hinged Flowing Cloak ---
  const cloakPivot = new THREE.Group();
  cloakPivot.position.set(0, 0.25, -0.12);
  torso.add(cloakPivot);

  const cloakUpper = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.33, 0.052), cloakMat);
  cloakUpper.position.set(0, -0.16, -0.025);
  cloakPivot.add(cloakUpper);

  // Mantle clasp strip across shoulders + twin tarnished brass pins
  const cloakMantle = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.095, 0.068), cloakDarkMat);
  cloakMantle.position.set(0, -0.02, -0.02);
  cloakPivot.add(cloakMantle);

  for (const side of [-1, 1]) {
    const claspPin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 6), brassMat);
    claspPin.position.set(side * 0.17, -0.01, 0.018);
    claspPin.rotation.x = Math.PI * 0.5;
    cloakPivot.add(claspPin);
  }

  const cloakMidPivot = new THREE.Group();
  cloakMidPivot.position.set(0, -0.31, -0.025);
  cloakPivot.add(cloakMidPivot);

  const cloakMid = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.31, 0.048), cloakMidMat);
  cloakMid.position.set(0, -0.15, 0);
  cloakMidPivot.add(cloakMid);

  const cloakHemPivot = new THREE.Group();
  cloakHemPivot.position.set(0, -0.29, 0);
  cloakMidPivot.add(cloakHemPivot);

  const cloakHem = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.26, 0.044), cloakDarkMat);
  cloakHem.position.set(0, -0.12, 0);
  cloakHemPivot.add(cloakHem);

  const cloakHemBorder = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.032, 0.048), cloakTrimMat);
  cloakHemBorder.position.set(0, -0.235, 0);
  cloakHemPivot.add(cloakHemBorder);

  // --- Head, Shadowed Face & Pointed Adventurer Hood ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.37, 0.01);
  torso.add(headPivot);

  // Deep hood shadow recess framing the shadowed face
  const hoodInterior = new THREE.Mesh(new THREE.SphereGeometry(0.148, 8, 7), hoodShadowMat);
  hoodInterior.position.set(0, 0.06, 0.025);
  hoodInterior.scale.set(0.96, 1.02, 1.04);
  headPivot.add(hoodInterior);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.112, 8, 7), skinMat);
  face.position.set(0, 0.02, 0.042);
  face.scale.set(0.90, 0.92, 0.96);
  headPivot.add(face);

  // Deep brow shadow casting darkness over upper face
  const shadowFace = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.095, 0.075), hoodShadowMat);
  shadowFace.position.set(0, 0.082, 0.112);
  headPivot.add(shadowFace);

  // Subtle glinting determined eyes recessed beneath hood shadow
  const heroEyeMat = makeGlowMat(0xdce8f8);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.014, 0.014), heroEyeMat);
    eye.position.set(side * 0.040, 0.056, 0.149);
    eye.rotation.z = -side * 0.14; // Determined narrowed angle
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
  }

  const hoodDome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 8), cloakMat);
  hoodDome.position.set(0, 0.075, -0.012);
  hoodDome.scale.set(1.04, 1.10, 1.14);
  headPivot.add(hoodDome);

  // Overhanging peaked hood brim + side cheek folds
  const hoodBrim = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.056, 0.155), cloakMat);
  hoodBrim.position.set(0, 0.158, 0.105);
  hoodBrim.rotation.x = 0.30;
  headPivot.add(hoodBrim);

  const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.10, 4), cloakMat);
  hoodPeak.position.set(0, 0.192, 0.155);
  hoodPeak.rotation.x = 1.25;
  hoodPeak.rotation.y = Math.PI * 0.25;
  headPivot.add(hoodPeak);

  for (const side of [-1, 1]) {
    const hoodCheek = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.17, 0.12), cloakMidMat);
    hoodCheek.position.set(side * 0.125, 0.055, 0.088);
    hoodCheek.rotation.y = side * 0.24;
    headPivot.add(hoodCheek);
  }

  const hoodTail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 7), cloakMat);
  hoodTail.position.set(0, 0.072, -0.21);
  hoodTail.rotation.x = -1.26;
  headPivot.add(hoodTail);

  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.26, 0.125, 8), cloakMidMat);
  cowl.position.set(0, -0.07, -0.01);
  headPivot.add(cowl);

  // --- Left Arm (+X): Articulated Shoulder + Elbow Holding Burning Wooden Torch ---
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.27, 0.20, 0.02);
  torso.add(leftArmPivot);

  const lUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.24, 7), cloakMat);
  lUpperArm.position.set(0.02, -0.08, 0.05);
  lUpperArm.rotation.x = -0.55;
  leftArmPivot.add(lUpperArm);

  const leftElbowPivot = new THREE.Group();
  leftElbowPivot.position.set(0.03, -0.15, 0.11);
  leftArmPivot.add(leftElbowPivot);

  const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 7), ironDarkMat);
  lForearm.position.set(0.01, 0.11, 0.10);
  lForearm.rotation.x = -1.35;
  leftElbowPivot.add(lForearm);

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), leatherMat);
  lHand.position.set(0.015, 0.18, 0.22);
  leftElbowPivot.add(lHand);

  const torchGroup = new THREE.Group();
  torchGroup.position.set(0.02, 0.19, 0.24);
  torchGroup.rotation.x = 0.18;
  leftElbowPivot.add(torchGroup);

  const torchStick = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.56, 7), woodMat);
  torchStick.position.y = 0.18;
  torchGroup.add(torchStick);

  // Forged iron grip rings along wooden handle
  const torchGripBand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.035, 7), ironDarkMat);
  torchGripBand.position.y = 0.36;
  torchGroup.add(torchGripBand);

  // Wrought-iron cage basket cradling the glowing coal bed
  const torchCupBase = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.033, 0.055, 7), ironDarkMat);
  torchCupBase.position.y = 0.435;
  torchGroup.add(torchCupBase);

  const torchCageMidRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.011, 5, 10), ironMat);
  torchCageMidRing.position.y = 0.495;
  torchCageMidRing.rotation.x = Math.PI * 0.5;
  torchGroup.add(torchCageMidRing);

  const torchCageTopRing = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.012, 5, 10), ironMat);
  torchCageTopRing.position.y = 0.555;
  torchCageTopRing.rotation.x = Math.PI * 0.5;
  torchGroup.add(torchCageTopRing);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.145, 5), ironDarkMat);
    bar.position.set(Math.cos(a) * 0.064, 0.505, Math.sin(a) * 0.064);
    bar.rotation.z = -Math.cos(a) * 0.22;
    bar.rotation.x = Math.sin(a) * 0.22;
    torchGroup.add(bar);
  }

  // Glowing cracked coal bed nestled inside the wrought-iron cage
  const torchCoal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.054, 0), coalMat);
  torchCoal.position.y = 0.505;
  torchCoal.scale.set(1.05, 0.85, 1.05);
  torchCoal.userData.noFlash = true;
  torchGroup.add(torchCoal);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const emberNugget = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), coalBrightMat);
    emberNugget.position.set(Math.cos(a) * 0.032, 0.525, Math.sin(a) * 0.032);
    emberNugget.userData.noShadow = true;
    emberNugget.userData.noFlash = true;
    torchGroup.add(emberNugget);
  }

  // Flame assembly pivots cleanly at coal base so tongues tilt opposite velocity
  const flamePivot = new THREE.Group();
  flamePivot.position.y = 0.53;
  torchGroup.add(flamePivot);

  const flameOuterMat = makeGlowMat(0xff5a12, { transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flameMidMat = makeGlowMat(0xff9c24, { transparent: true, opacity: 0.54, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flameTongueMat = makeGlowMat(0xffc948, { transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flameCoreMat = makeGlowMat(0xfff1b8, { transparent: true, opacity: 0.74, blending: THREE.AdditiveBlending, depthWrite: false });

  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.31, 6, 1, true), flameOuterMat);
  flameOuter.position.y = 0.13;
  flameOuter.userData.noShadow = true;
  flameOuter.userData.noFlash = true;
  flamePivot.add(flameOuter);

  const flameMid = new THREE.Mesh(new THREE.ConeGeometry(0.060, 0.24, 6, 1, true), flameMidMat);
  flameMid.position.y = 0.10;
  flameMid.userData.noShadow = true;
  flameMid.userData.noFlash = true;
  flamePivot.add(flameMid);

  const flameTongueA = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 5, 1, true), flameTongueMat);
  flameTongueA.position.set(0.028, 0.12, 0.014);
  flameTongueA.userData.noShadow = true;
  flameTongueA.userData.noFlash = true;
  flamePivot.add(flameTongueA);

  const flameTongueB = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.20, 5, 1, true), flameTongueMat);
  flameTongueB.position.set(-0.024, 0.11, -0.016);
  flameTongueB.userData.noShadow = true;
  flameTongueB.userData.noFlash = true;
  flamePivot.add(flameTongueB);

  const flameCore = new THREE.Mesh(new THREE.SphereGeometry(0.046, 7, 6), flameCoreMat);
  flameCore.position.y = 0.03;
  flameCore.userData.noShadow = true;
  flameCore.userData.noFlash = true;
  flamePivot.add(flameCore);

  // torchTip Object3D — world position tracked by the main PointLight & ember emitter!
  const torchTip = new THREE.Object3D();
  torchTip.position.set(0, 0.68, 0);
  torchGroup.add(torchTip);

  // --- Right Arm (-X): Articulated Shoulder + Elbow, Fuller-Detail Broadsword & Potion Vial ---
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.27, 0.20, 0.02);
  torso.add(rightArmPivot);

  const rUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.24, 7), cloakMat);
  rUpperArm.position.set(-0.02, -0.10, 0.03);
  rUpperArm.rotation.x = -0.3;
  rightArmPivot.add(rUpperArm);

  const rightElbowPivot = new THREE.Group();
  rightElbowPivot.position.set(-0.025, -0.19, 0.065);
  rightArmPivot.add(rightElbowPivot);

  const rElbowGuard = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), ironMat);
  rElbowGuard.scale.set(0.95, 0.9, 1.0);
  rightElbowPivot.add(rElbowGuard);

  const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 7), ironDarkMat);
  rForearm.position.set(-0.005, 0.01, 0.095);
  rForearm.rotation.x = -1.15;
  rightElbowPivot.add(rForearm);

  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), leatherMat);
  rHand.position.set(-0.005, 0.04, 0.225);
  rightElbowPivot.add(rHand);

  // Fuller-detail Steel Broadsword with Brass Crossguard & Faceted Pommel
  const swordGroup = new THREE.Group();
  swordGroup.position.set(-0.005, 0.04, 0.235);
  swordGroup.rotation.x = Math.PI * 0.42;
  rightElbowPivot.add(swordGroup);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), brassMat);
  pommel.position.y = -0.145;
  pommel.scale.set(1.0, 0.85, 0.85);
  swordGroup.add(pommel);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.021, 0.175, 6), leatherDarkMat);
  grip.position.y = -0.05;
  swordGroup.add(grip);

  const gripRing = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 6), brassMat);
  gripRing.position.y = -0.05;
  swordGroup.add(gripRing);

  // Brass crossguard with stepped quillions & center rain-guard block
  const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.038, 0.052), brassMat);
  crossguard.position.y = 0.04;
  swordGroup.add(crossguard);

  const rainGuard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.052, 0.058), brassMat);
  rainGuard.position.y = 0.048;
  swordGroup.add(rainGuard);

  for (const side of [-1, 1]) {
    const quillionTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), brassMat);
    quillionTip.position.set(side * 0.128, 0.044, 0);
    swordGroup.add(quillionTip);
  }

  // Broadsword blade with central recessed fuller & honed bevel edge
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.78, 0.022), steelMat);
  blade.position.y = 0.45;
  swordGroup.add(blade);

  const bladeFuller = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.62, 0.026), steelFullerMat);
  bladeFuller.position.y = 0.40;
  swordGroup.add(bladeFuller);

  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.74, 0.008), steelEdgeMat);
  bladeEdge.position.y = 0.46;
  swordGroup.add(bladeEdge);

  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.19, 4), steelEdgeMat);
  bladeTip.position.y = 0.925;
  bladeTip.rotation.y = Math.PI * 0.25;
  bladeTip.scale.set(1.0, 1.0, 0.28);
  swordGroup.add(bladeTip);

  // Additive kinetic blade-tip glint ribbon (flashes along the blade during high-velocity strikes)
  const bladeGlintMat = makeGlowMat(0xffe6a8, {
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bladeGlint = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.88), bladeGlintMat);
  bladeGlint.position.set(0, 0.56, 0.015);
  bladeGlint.userData.noShadow = true;
  bladeGlint.userData.noFlash = true;
  bladeGlint.visible = false;
  swordGroup.add(bladeGlint);

  // Detailed Glowing Crimson Potion Vial (shown in right hand during heal)
  const drinkPotionGroup = new THREE.Group();
  drinkPotionGroup.position.set(-0.005, 0.08, 0.245);
  drinkPotionGroup.visible = false;
  rightElbowPivot.add(drinkPotionGroup);

  const vialBulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 7), potionMat);
  vialBulb.userData.noFlash = true;
  drinkPotionGroup.add(vialBulb);

  const vialHalo = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 6), potionGlowMat);
  vialHalo.userData.noShadow = true;
  vialHalo.userData.noFlash = true;
  drinkPotionGroup.add(vialHalo);

  const vialNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.06, 6), glassNeckMat);
  vialNeck.position.y = 0.075;
  vialNeck.userData.noFlash = true;
  drinkPotionGroup.add(vialNeck);

  const vialCork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.020, 0.028, 6), woodMat);
  vialCork.position.y = 0.11;
  drinkPotionGroup.add(vialCork);

  // --- Rising Emerald-Gold Heal Rings around Hero ---
  const healRingMatA = makeGlowMat(0x5ef098, { transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const healRingMatB = makeGlowMat(0xffe07a, { transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  const healRingA = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.024, 6, 22), healRingMatA);
  healRingA.rotation.x = Math.PI * 0.5;
  healRingA.userData.noShadow = true;
  healRingA.userData.noFlash = true;
  healRingA.visible = false;
  group.add(healRingA);

  const healRingB = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.020, 6, 20), healRingMatB);
  healRingB.rotation.x = Math.PI * 0.5;
  healRingB.userData.noShadow = true;
  healRingB.userData.noFlash = true;
  healRingB.visible = false;
  group.add(healRingB);

  // --- Multi-Layer Crescent Sword Slash-Arc VFX (Standard + Trailing After-Image + Heavy Combo 3) ---
  const slashPivot = new THREE.Group();
  slashPivot.position.set(0, 0.86, 0.12);
  group.add(slashPivot);

  const slashArc = createSlashArcMesh(1.18, 2.04, Math.PI * 0.78, 0xffe6b0, 0xffc878, 0.68);
  slashPivot.add(slashArc);

  const slashEdge = createSlashArcMesh(1.88, 2.10, Math.PI * 0.72, 0xfff8dc, 0xffb85c, 0.72);
  slashEdge.position.y = 0.022;
  slashPivot.add(slashEdge);

  const slashTrailPivot = new THREE.Group();
  slashTrailPivot.position.set(0, 0.86, 0.12);
  group.add(slashTrailPivot);

  const slashTrail = createSlashArcMesh(1.36, 1.94, Math.PI * 0.66, 0xffb858, 0xc86420, 0.42);
  slashTrailPivot.add(slashTrail);

  // Wider brighter amber-steel crescent for Heavy Overhead Cleave (Combo Step 2)
  const heavySlashPivot = new THREE.Group();
  heavySlashPivot.position.set(0, 1.02, 0.18);
  group.add(heavySlashPivot);

  const heavySlashArc = createSlashArcMesh(1.06, 2.42, Math.PI * 0.94, 0xfff4c8, 0xff9a28, 0.88);
  heavySlashPivot.add(heavySlashArc);

  const heavySlashEdge = createSlashArcMesh(2.20, 2.48, Math.PI * 0.88, 0xffffff, 0xffc852, 0.86);
  heavySlashEdge.position.y = 0.024;
  heavySlashPivot.add(heavySlashEdge);

  // Molten gold impact flash star on flagstones at Combo 3 cleave apex
  const heavyImpactMat = makeGlowMat(0xffd86e, {
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const heavyImpactRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.68, 24), heavyImpactMat);
  heavyImpactRing.rotation.x = -Math.PI * 0.5;
  heavyImpactRing.position.set(0, 0.04, 1.15);
  heavyImpactRing.userData.noShadow = true;
  heavyImpactRing.userData.noFlash = true;
  heavyImpactRing.visible = false;
  group.add(heavyImpactRing);

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let walkPhase = 0;
  // Cascading cloak spring state
  let cloakP0 = 0.10, cloakP1 = 0.08, cloakP2 = 0.08;
  let cloakR0 = 0, cloakR1 = 0, cloakR2 = 0;
  let prevTorsoYaw = 0;
  // Delayed torch arm inertia state
  let torchLagFwd = 0;
  let torchLagSide = 0;

  function updateAnimation(state, dt, time) {
    flash.update(dt);

    const safeDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
    const moving = !!state.moving;
    const speedRatio = clamp(state.speedRatio ?? (moving ? 1 : 0), 0, 1.25);
    const swingProgress = state.swingProgress ?? -1;
    const swingDir = state.swingDir ?? 1;
    const comboStep = state.comboStep ?? 0; // 0 = forehand cut, 1 = rising backhand, 2 = leaping overhead cleave
    const angularVel = clamp(state.angularVel ?? 0, -14, 14);
    const hitTimer = state.hitTimer ?? 0;
    const potionTimer = state.potionTimer ?? 0;
    const potionDuration = state.potionDuration ?? 0.68;

    // 1. Flame flicker + velocity-driven lean opposite movement/turns
    const f1 = Math.sin(time * 19.3) * 0.5 + 0.5;
    const f2 = Math.sin(time * 31.7 + 1.4) * 0.5 + 0.5;
    const f3 = Math.cos(time * 11.1 + 0.6) * 0.5 + 0.5;
    const flicker = 0.86 + f1 * 0.14 + f2 * 0.12;

    torchLagFwd = expLerp(torchLagFwd, moving ? speedRatio : 0, 8.5, safeDt);
    torchLagSide = expLerp(torchLagSide, angularVel * 0.085, 9.0, safeDt);

    // Flame bends backward against forward run speed & sideways opposite turning
    const swingFlameWhip = (swingProgress >= 0 && swingProgress <= 1) ? Math.sin(swingProgress * Math.PI) * 0.28 : 0;
    flamePivot.rotation.x = clamp(-0.24 * torchLagFwd - swingFlameWhip + (f3 - 0.5) * 0.14, -0.58, 0.25);
    flamePivot.rotation.z = clamp(torchLagSide * 0.72 + (f1 - 0.5) * 0.18, -0.48, 0.48);

    flameOuter.scale.set(0.90 + f2 * 0.20, 0.84 + f1 * 0.34 + torchLagFwd * 0.12 + swingFlameWhip * 0.25, 0.90 + f3 * 0.20);
    flameOuter.rotation.z = (f1 - 0.5) * 0.22;
    flameOuter.rotation.x = (f3 - 0.5) * 0.16;
    flameMid.scale.set(0.88 + f3 * 0.18, 0.84 + f2 * 0.30, 0.88 + f1 * 0.18);
    flameMid.rotation.z = (f2 - 0.5) * 0.18;
    flameTongueA.scale.set(0.82 + f1 * 0.28, 0.76 + f3 * 0.45, 0.82 + f2 * 0.24);
    flameTongueA.rotation.z = -0.18 + (f2 - 0.5) * 0.28;
    flameTongueA.rotation.x = (f1 - 0.5) * 0.22;
    flameTongueB.scale.set(0.80 + f3 * 0.26, 0.74 + f1 * 0.42, 0.80 + f2 * 0.24);
    flameTongueB.rotation.z = 0.18 + (f3 - 0.5) * 0.26;
    flameTongueB.rotation.x = (f2 - 0.5) * 0.22;
    flameCore.scale.setScalar(0.90 + f1 * 0.18);

    // 2. Lively Walk & Idle Breathing Cycle with Springy Knee Lift
    if (moving && speedRatio > 0.05) {
      walkPhase += safeDt * (8.8 + speedRatio * 4.0);
    } else {
      walkPhase += safeDt * 1.4;
    }

    const strideSin = Math.sin(walkPhase);
    const strideCos = Math.cos(walkPhase);
    const strideAmp = moving ? Math.min(1.15, speedRatio) : 0;
    const stride = strideSin * 0.66 * strideAmp;

    // Articulated springy knee bend on leg lift phase
    const lKneeBend = moving ? Math.max(0, Math.sin(walkPhase - 0.55)) * 0.78 * strideAmp : 0.04;
    const rKneeBend = moving ? Math.max(0, Math.sin(walkPhase + Math.PI - 0.55)) * 0.78 * strideAmp : 0.04;

    let lHipX = stride - lKneeBend * 0.32;
    let lKneeX = lKneeBend;
    let rHipX = -stride - rKneeBend * 0.32;
    let rKneeX = rKneeBend;

    const breathe = Math.sin(time * 2.5);
    const walkBob = moving ? Math.abs(strideSin) * 0.072 * Math.min(1, speedRatio) : 0;
    let bodyY = walkBob + (moving ? 0 : breathe * 0.015);
    let bodyZ = 0;
    let bodyScaleX = 1;
    let bodyScaleY = moving ? 1 : 1 + breathe * 0.014;
    let bodyScaleZ = 1;

    bodyPivot.rotation.z = moving ? strideCos * 0.052 * strideAmp : Math.sin(time * 1.3) * 0.012;

    // Hip/shoulder counter-twist & forward run lean
    let torsoYaw = moving ? strideSin * 0.16 * strideAmp : Math.sin(time * 1.4) * 0.025;
    let torsoPitch = moving ? 0.10 * strideAmp : 0.02 + breathe * 0.012;
    let torsoRoll = moving ? -strideCos * 0.04 * strideAmp : 0;
    let headPitch = moving ? -0.04 * strideAmp : breathe * 0.025;
    let headYaw = moving ? -strideSin * 0.08 * strideAmp : Math.sin(time * 1.15) * 0.07;

    // 3. Delayed Torch Arm Sway (left arm trails speed & turns realistically)
    let lArmX = -0.34 + (moving ? -stride * 0.20 : Math.sin(time * 2.2) * 0.055) + torchLagFwd * 0.14;
    let lArmZ = 0.15 + Math.sin(time * 3.1) * 0.04 - torchLagSide * 0.32;
    let lArmY = (moving ? strideSin * 0.10 * strideAmp : 0) - torchLagSide * 0.25;
    let lElbowX = moving ? -0.08 * strideAmp : 0;

    // Right arm, articulated elbow & sword default pose
    let rArmX = moving ? stride * 0.44 : Math.sin(time * 2.0 + 1.0) * 0.045;
    let rArmY = 0;
    let rArmZ = -0.10;
    let rElbowX = moving ? -0.14 * Math.max(0, strideSin) * strideAmp : -0.06;
    let rElbowZ = 0;
    let swordRotX = Math.PI * 0.42;
    let swordRotY = 0;
    let swordRotZ = 0;

    // 4. AAA 3-Hit Combo Sword Animations (Anticipation -> Snap-Strike -> Hold -> Recovery + Combat Footwork)
    slashArc.visible = false;
    slashEdge.visible = false;
    slashTrail.visible = false;
    heavySlashArc.visible = false;
    heavySlashEdge.visible = false;
    heavyImpactRing.visible = false;
    bladeGlint.visible = false;
    let bladeGlow = 0;
    let bladeGlowHex = 0xffc668;

    if (swingProgress >= 0 && swingProgress <= 1) {
      const stanceBlend = swingProgress < 0.82 ? 1.0 : (1 - (swingProgress - 0.82) / 0.18);

      if (comboStep === 2) {
        // COMBO 3: LEAPING EXECUTIONER'S OVERHEAD CLEAVE
        // Phase A (0.00-0.29): Deep athletic crouch + high two-beat overhead sword draw + molten edge charge
        // Phase B (0.29-0.55): Springy forward vault + explosive overhead-diagonal slam
        // Phase C (0.55-0.71): Grounded heavy impact hold & squash
        // Phase D (0.71-1.00): Muscular wrench recovery back to guard
        if (swingProgress < 0.29) {
          const u = swingProgress / 0.29;
          const ease = 1 - Math.pow(1 - u, 2.2);
          bodyY = -0.105 * ease;
          bodyZ = -0.07 * ease;
          bodyScaleY = 1 - 0.06 * ease;
          bodyScaleX = 1 + 0.04 * ease;
          torsoPitch = -0.28 * ease;
          torsoYaw = -0.38 * ease;
          torsoRoll = -0.12 * ease;
          rArmX = -2.58 * ease;
          rArmY = -0.24 * ease;
          rArmZ = -0.28 * ease;
          rElbowX = -0.78 * ease;
          rElbowZ = -0.16 * ease;
          lArmX = -0.78 * ease;
          lArmY = 0.24 * ease;
          lElbowX = -0.35 * ease;
          swordRotX = Math.PI * (0.42 - 0.26 * ease);
          swordRotZ = -0.14 * ease;
          // Deep coiled combat stance knees
          lHipX = -0.44 * ease;
          lKneeX = 0.72 * ease;
          rHipX = 0.28 * ease;
          rKneeX = 0.56 * ease;
          bladeGlow = ease * 0.95;
          bladeGlowHex = 0xffa832;
        } else if (swingProgress < 0.55) {
          const u = (swingProgress - 0.29) / 0.26;
          const snap = 1 - Math.pow(1 - u, 3.6);
          const leapArc = Math.sin(u * Math.PI);
          bodyY = -0.105 * (1 - u) + leapArc * 0.20;
          bodyZ = -0.07 + 0.30 * snap;
          bodyScaleY = 1 + leapArc * 0.08;
          bodyScaleX = 1 - leapArc * 0.04;
          torsoPitch = -0.28 + 0.78 * snap;
          torsoYaw = -0.38 + 0.96 * snap;
          torsoRoll = -0.12 + 0.26 * snap;
          rArmX = -2.58 + 3.66 * snap;
          rArmY = -0.24 + 0.68 * snap;
          rArmZ = -0.28 + 0.24 * snap;
          rElbowX = -0.78 + 0.96 * snap; // Whip elbow straight through strike!
          rElbowZ = -0.16 + 0.24 * snap;
          lArmX = -0.78 + 1.12 * snap;
          lArmY = 0.24 - 0.52 * snap;
          lElbowX = -0.35 * (1 - snap);
          swordRotX = Math.PI * (0.16 + 0.56 * snap);
          swordRotZ = -0.14 + 0.34 * snap;
          // Lunge forward onto lead left leg, rear leg driving off flagstones
          lHipX = -0.44 - 0.22 * snap;
          lKneeX = 0.72 - 0.14 * leapArc;
          rHipX = 0.28 + 0.36 * snap;
          rKneeX = 0.56 - 0.34 * snap;
          bladeGlow = 1.35;
          bladeGlowHex = 0xffe484;
          bladeGlint.visible = true;
          bladeGlintMat.opacity = Math.sin(u * Math.PI) * 0.88;
          bladeGlintMat.color.setHex(0xffe69a);
          bladeGlint.scale.set(1.4, 1.15, 1);
        } else if (swingProgress < 0.71) {
          // Grounded heavy impact hold & recoil squash
          const u = (swingProgress - 0.55) / 0.16;
          const squash = Math.sin(u * Math.PI);
          const settle = 1 - u * 0.14;
          bodyY = -0.065 * squash;
          bodyZ = 0.23 * settle;
          bodyScaleY = 1 - 0.08 * squash;
          bodyScaleX = 1 + 0.06 * squash;
          bodyScaleZ = 1 + 0.05 * squash;
          torsoPitch = 0.50 + 0.06 * squash;
          torsoYaw = 0.58;
          torsoRoll = 0.14;
          rArmX = 1.08 + 0.08 * squash;
          rArmY = 0.44;
          rArmZ = -0.04;
          rElbowX = 0.18 - 0.08 * u;
          rElbowZ = 0.08;
          lArmX = 0.34;
          lArmY = -0.28;
          swordRotX = Math.PI * 0.72;
          swordRotZ = 0.20;
          lHipX = -0.66;
          lKneeX = 0.76 + 0.12 * squash;
          rHipX = 0.64;
          rKneeX = 0.28;
          bladeGlow = 1.1 * (1 - u * 0.55);
          bladeGlowHex = 0xffc452;
        } else {
          // Smooth muscular recovery
          const u = (swingProgress - 0.71) / 0.29;
          const ease = 1 - (u * u * (3 - 2 * u));
          bodyZ = 0.20 * ease;
          torsoPitch = 0.48 * ease;
          torsoYaw = 0.58 * ease;
          torsoRoll = 0.14 * ease;
          rArmX = 1.05 * ease;
          rArmY = 0.44 * ease;
          rArmZ = -0.10 + 0.06 * ease;
          rElbowX = 0.10 * ease - 0.06 * (1 - ease);
          lArmX = lArmX * (1 - ease) + 0.34 * ease;
          lArmY = lArmY * (1 - ease) - 0.28 * ease;
          swordRotX = Math.PI * (0.42 + 0.30 * ease);
          swordRotZ = 0.20 * ease;
          lHipX = lHipX * (1 - stanceBlend) + (-0.66 * ease) * stanceBlend;
          lKneeX = lKneeX * (1 - stanceBlend) + (0.76 * ease) * stanceBlend;
          rHipX = rHipX * (1 - stanceBlend) + (0.64 * ease) * stanceBlend;
          rKneeX = rKneeX * (1 - stanceBlend) + (0.28 * ease) * stanceBlend;
          bladeGlow = 0.5 * ease;
          bladeGlowHex = 0xffa832;
        }

        // Blazing wide amber-white overhead cleave arc + ground impact flash ring (ease-locked to blade tip!)
        if (swingProgress >= 0.29 && swingProgress <= 0.68) {
          const u = (swingProgress - 0.29) / 0.39;
          const arcEase = 1 - Math.pow(1 - u, 2.5);
          const alpha = Math.pow(Math.sin(u * Math.PI), 0.72);
          heavySlashArc.visible = true;
          heavySlashEdge.visible = true;
          heavySlashArc.material.opacity = alpha * 0.90;
          heavySlashEdge.material.opacity = alpha * 0.88;
          heavySlashPivot.scale.set(1.08, 1.08, 1.08);
          heavySlashPivot.rotation.set(-0.42 + arcEase * 0.78, -0.78 + arcEase * 1.66, 0.94 - arcEase * 0.34);
        }
        if (swingProgress >= 0.48 && swingProgress <= 0.78) {
          const u = (swingProgress - 0.48) / 0.30;
          const fade = 1 - u;
          heavyImpactRing.visible = true;
          heavyImpactRing.scale.setScalar(0.55 + u * 1.45);
          heavyImpactMat.opacity = fade * fade * 0.78;
        }
      } else if (comboStep === 1) {
        // COMBO 2: RISING REVERSE BACKHAND SLASH (low-left coiled crouch -> explosive rising diagonal cut)
        if (swingProgress < 0.18) {
          const u = swingProgress / 0.18;
          const ease = u * (2 - u);
          bodyY -= 0.075 * ease;
          bodyZ = -0.04 * ease;
          torsoYaw = 0.74 * ease;
          torsoPitch = 0.16 * ease;
          torsoRoll = 0.12 * ease;
          rArmY = 1.28 * ease;
          rArmX = -0.18 * ease;
          rArmZ = 0.32 * ease;
          rElbowX = -0.84 * ease; // Tucked tight across chest
          lArmX = -0.52 * ease;
          lArmY = 0.35 * ease;
          lElbowX = -0.22 * ease;
          swordRotX = Math.PI * (0.42 + 0.14 * ease);
          swordRotZ = -0.34 * ease;
          lHipX = 0.22 * ease;
          lKneeX = 0.46 * ease;
          rHipX = -0.46 * ease;
          rKneeX = 0.64 * ease;
          bladeGlow = 0.32 * ease;
        } else if (swingProgress < 0.48) {
          const u = (swingProgress - 0.18) / 0.30;
          const snap = 1 - Math.pow(1 - u, 3.6);
          const rise = Math.sin(u * Math.PI);
          bodyY += -0.075 * (1 - snap) + 0.068 * rise;
          bodyZ = -0.04 + 0.20 * snap;
          torsoYaw = 0.74 - 1.66 * snap;
          torsoPitch = 0.16 - 0.26 * snap;
          torsoRoll = 0.12 - 0.28 * snap;
          rArmY = 1.28 - 2.66 * snap;
          rArmX = -0.18 - 0.78 * snap;
          rArmZ = 0.32 - 0.96 * snap;
          rElbowX = -0.84 + 1.02 * snap; // Snap forearm straight outward
          lArmX = -0.52 + 0.68 * snap;
          lArmY = 0.35 - 0.64 * snap;
          lElbowX = -0.22 * (1 - snap);
          swordRotX = Math.PI * (0.56 + 0.08 * snap);
          swordRotY = -0.22 * snap;
          swordRotZ = -0.34 + 0.72 * snap;
          lHipX = 0.22 + 0.24 * snap;
          lKneeX = 0.46 - 0.20 * snap;
          rHipX = -0.46 - 0.14 * snap;
          rKneeX = 0.64 - 0.14 * rise;
          bladeGlow = 0.85 * (0.4 + 0.6 * rise);
          bladeGlint.visible = true;
          bladeGlintMat.opacity = rise * 0.72;
          bladeGlintMat.color.setHex(0xfff0c4);
          bladeGlint.scale.set(1.1, 1.0, 1);
        } else if (swingProgress < 0.62) {
          // Crisp follow-through poise at high-right apex
          const u = (swingProgress - 0.48) / 0.14;
          const rebound = Math.sin(u * Math.PI) * 0.06;
          bodyZ = 0.16;
          torsoYaw = -0.92 - rebound;
          torsoPitch = -0.10;
          torsoRoll = -0.16;
          rArmY = -1.38 - rebound;
          rArmX = -0.96;
          rArmZ = -0.64;
          rElbowX = 0.18 - 0.10 * u;
          lArmX = 0.16;
          lArmY = -0.29;
          swordRotX = Math.PI * 0.64;
          swordRotY = -0.22;
          swordRotZ = 0.38;
          lHipX = 0.46;
          lKneeX = 0.26;
          rHipX = -0.60;
          rKneeX = 0.56;
          bladeGlow = 0.35 * (1 - u);
        } else {
          const u = (swingProgress - 0.62) / 0.38;
          const ease = 1 - (u * u * (3 - 2 * u));
          bodyZ = 0.16 * ease;
          torsoYaw = -0.92 * ease;
          torsoPitch = -0.10 * ease;
          torsoRoll = -0.16 * ease;
          rArmY = -1.38 * ease;
          rArmX = -0.96 * ease;
          rArmZ = -0.10 - 0.54 * ease;
          rElbowX = 0.08 * ease - 0.06 * (1 - ease);
          lArmX = lArmX * (1 - ease) + 0.16 * ease;
          lArmY = lArmY * (1 - ease) - 0.29 * ease;
          swordRotX = Math.PI * (0.42 + 0.22 * ease);
          swordRotY = -0.22 * ease;
          swordRotZ = 0.38 * ease;
          lHipX = lHipX * (1 - stanceBlend) + (0.46 * ease) * stanceBlend;
          lKneeX = lKneeX * (1 - stanceBlend) + (0.26 * ease) * stanceBlend;
          rHipX = rHipX * (1 - stanceBlend) + (-0.60 * ease) * stanceBlend;
          rKneeX = rKneeX * (1 - stanceBlend) + (0.56 * ease) * stanceBlend;
        }

        // Rising diagonal reverse crescent + lagged smear trail (ease-locked to blade velocity!)
        if (swingProgress >= 0.18 && swingProgress <= 0.58) {
          const u = (swingProgress - 0.18) / 0.40;
          const arcEase = 1 - Math.pow(1 - u, 2.5);
          const alpha = Math.pow(Math.sin(u * Math.PI), 0.72);
          slashArc.visible = true;
          slashEdge.visible = true;
          slashArc.material.opacity = alpha * 0.72;
          slashEdge.material.opacity = alpha * 0.74;
          slashPivot.scale.set(-1, 1, 1);
          slashPivot.rotation.set(0.22 - arcEase * 0.34, 0.82 - arcEase * 1.78, 0.42 - arcEase * 0.44);

          if (u > 0.08) {
            const tu = clamp((u - 0.08) / 0.92, 0, 1);
            const tEase = 1 - Math.pow(1 - tu, 2.2);
            slashTrail.visible = true;
            slashTrail.material.opacity = Math.sin(tu * Math.PI) * 0.42;
            slashTrailPivot.scale.set(-1, 1, 1);
            slashTrailPivot.rotation.set(0.22 - tEase * 0.34, 0.96 - tEase * 1.72, 0.42 - tEase * 0.44);
          }
        }
      } else {
        // COMBO 1: FOREHAND DIAGONAL CUT (high-right coil -> whipping high-to-low diagonal slash)
        const dir = swingDir >= 0 ? 1 : -1;
        if (swingProgress < 0.19) {
          const u = swingProgress / 0.19;
          const ease = u * (2 - u);
          bodyY -= 0.055 * ease;
          bodyZ = -0.05 * ease;
          torsoYaw = -dir * 0.68 * ease;
          torsoPitch = -0.08 * ease;
          torsoRoll = -dir * 0.10 * ease;
          rArmY = -dir * 1.18 * ease;
          rArmX = -0.96 * ease;
          rArmZ = -0.58 * ease;
          rElbowX = -0.78 * ease; // Cock forearm high behind shoulder
          lArmX = -0.58 * ease;
          lArmY = -0.22 * ease;
          lElbowX = -0.26 * ease;
          swordRotX = Math.PI * (0.42 - 0.08 * ease);
          swordRotZ = -dir * 0.22 * ease;
          // Athletic step-in stance
          lHipX = -0.44 * ease;
          lKneeX = 0.62 * ease;
          rHipX = 0.26 * ease;
          rKneeX = 0.42 * ease;
          bladeGlow = 0.30 * ease;
        } else if (swingProgress < 0.47) {
          const u = (swingProgress - 0.19) / 0.28;
          const snap = 1 - Math.pow(1 - u, 3.8);
          const surge = Math.sin(u * Math.PI);
          bodyY += -0.055 * (1 - snap) + 0.032 * surge;
          bodyZ = -0.05 + 0.22 * snap;
          torsoYaw = dir * (-0.68 + 1.58 * snap);
          torsoPitch = -0.08 + 0.28 * snap;
          torsoRoll = dir * (-0.10 + 0.24 * snap);
          rArmY = dir * (-1.18 + 2.52 * snap);
          rArmX = -0.96 + 1.18 * snap;
          rArmZ = -0.58 - 0.20 * snap;
          rElbowX = -0.78 + 0.98 * snap; // Whip forearm & wrist straight through cut!
          lArmX = -0.58 + 0.72 * snap;
          lArmY = -0.22 + 0.56 * snap;
          lElbowX = -0.26 * (1 - snap);
          swordRotX = Math.PI * (0.34 + 0.26 * snap);
          swordRotY = dir * 0.20 * snap;
          swordRotZ = dir * (-0.22 + 0.54 * snap);
          lHipX = -0.44 - 0.16 * snap;
          lKneeX = 0.62 + 0.08 * surge;
          rHipX = 0.26 + 0.32 * snap;
          rKneeX = 0.42 - 0.18 * snap;
          bladeGlow = 0.80 * (0.4 + 0.6 * surge);
          bladeGlint.visible = true;
          bladeGlintMat.opacity = surge * 0.72;
          bladeGlintMat.color.setHex(0xffeec2);
          bladeGlint.scale.set(1.1, 1.0, 1);
        } else if (swingProgress < 0.61) {
          // Muscular follow-through hold with micro-rebound
          const u = (swingProgress - 0.47) / 0.14;
          const rebound = Math.sin(u * Math.PI) * 0.05;
          bodyZ = 0.17;
          torsoYaw = dir * (0.90 + rebound);
          torsoPitch = 0.20;
          torsoRoll = dir * 0.14;
          rArmY = dir * (1.34 + rebound);
          rArmX = 0.22;
          rArmZ = -0.78;
          rElbowX = 0.20 - 0.10 * u;
          lArmX = 0.14;
          lArmY = 0.34;
          swordRotX = Math.PI * 0.60;
          swordRotY = dir * 0.20;
          swordRotZ = dir * 0.32;
          lHipX = -0.60;
          lKneeX = 0.66;
          rHipX = 0.58;
          rKneeX = 0.24;
          bladeGlow = 0.32 * (1 - u);
        } else {
          const u = (swingProgress - 0.61) / 0.39;
          const ease = 1 - (u * u * (3 - 2 * u));
          bodyZ = 0.17 * ease;
          torsoYaw = dir * 0.90 * ease;
          torsoPitch = 0.20 * ease;
          torsoRoll = dir * 0.14 * ease;
          rArmY = dir * 1.34 * ease;
          rArmX = 0.22 * ease;
          rArmZ = -0.10 - 0.68 * ease;
          rElbowX = 0.10 * ease - 0.06 * (1 - ease);
          lArmX = lArmX * (1 - ease) + 0.14 * ease;
          lArmY = lArmY * (1 - ease) + 0.34 * ease;
          swordRotX = Math.PI * (0.42 + 0.18 * ease);
          swordRotY = dir * 0.20 * ease;
          swordRotZ = dir * 0.32 * ease;
          lHipX = lHipX * (1 - stanceBlend) + (-0.60 * ease) * stanceBlend;
          lKneeX = lKneeX * (1 - stanceBlend) + (0.66 * ease) * stanceBlend;
          rHipX = rHipX * (1 - stanceBlend) + (0.58 * ease) * stanceBlend;
          rKneeX = rKneeX * (1 - stanceBlend) + (0.24 * ease) * stanceBlend;
        }

        // High-to-low diagonal forehand crescent + lagged smear trail (ease-locked to blade velocity!)
        if (swingProgress >= 0.19 && swingProgress <= 0.59) {
          const u = (swingProgress - 0.19) / 0.40;
          const arcEase = 1 - Math.pow(1 - u, 2.5);
          const alpha = Math.pow(Math.sin(u * Math.PI), 0.72);
          slashArc.visible = true;
          slashEdge.visible = true;
          slashArc.material.opacity = alpha * 0.72;
          slashEdge.material.opacity = alpha * 0.74;
          slashPivot.scale.set(dir, 1, 1);
          slashPivot.rotation.set(-0.14 + arcEase * 0.32, dir * (-0.82 + arcEase * 1.78), dir * (-0.34 + arcEase * 0.52));

          if (u > 0.08) {
            const tu = clamp((u - 0.08) / 0.92, 0, 1);
            const tEase = 1 - Math.pow(1 - tu, 2.2);
            slashTrail.visible = true;
            slashTrail.material.opacity = Math.sin(tu * Math.PI) * 0.42;
            slashTrailPivot.scale.set(dir, 1, 1);
            slashTrailPivot.rotation.set(-0.14 + tEase * 0.32, dir * (-0.96 + tEase * 1.72), dir * (-0.34 + tEase * 0.52));
          }
        }
      }

      // Eyes-on-target combat head stabilization: counter-rotate hood against torso torque!
      headYaw = clamp(-torsoYaw * 0.74, -0.68, 0.68);
      headPitch = clamp(-torsoPitch * 0.45 + 0.05, -0.35, 0.28);
    }

    // Apply kinetic sword-edge glow (only when not currently overridden by damage flash)
    if (hitTimer <= 0) {
      if (bladeGlow > 0.01) {
        steelEdgeMat.emissive.setHex(bladeGlowHex);
        steelEdgeMat.emissiveIntensity = bladeGlow;
      } else {
        steelEdgeMat.emissive.setHex(0x000000);
        steelEdgeMat.emissiveIntensity = 0;
      }
    }

    // Apply articulated legs (walk or combat lunge stance)
    leftLeg.hip.rotation.x = lHipX;
    leftLeg.knee.rotation.x = lKneeX;
    rightLeg.hip.rotation.x = rHipX;
    rightLeg.knee.rotation.x = rKneeX;

    // 5. Distinct Potion Drinking Animation + Swirling Emerald-Gold Heal Rings
    if (potionTimer > 0) {
      const progress = clamp(1 - potionTimer / potionDuration, 0, 1);
      let raise = 0;
      let gulp = 0;
      if (progress < 0.24) {
        raise = progress / 0.24;
      } else if (progress < 0.74) {
        raise = 1.0;
        gulp = Math.sin(((progress - 0.24) / 0.50) * Math.PI);
      } else {
        raise = 1 - (progress - 0.74) / 0.26;
      }

      drinkPotionGroup.visible = true;
      swordGroup.visible = false;
      hipFlask.visible = false;

      rArmX = -1.28 * raise - 0.16 * gulp;
      rArmY = 0.48 * raise;
      rArmZ = 0.16 * raise;
      rElbowX = -0.35 * raise - 0.18 * gulp;
      drinkPotionGroup.rotation.x = -1.15 * gulp;
      drinkPotionGroup.rotation.z = 0.45 * gulp;
      vialHalo.scale.setScalar(0.95 + Math.sin(time * 26) * 0.22);

      headPitch = -0.44 * gulp - 0.14 * raise;
      torsoPitch -= 0.12 * gulp;

      healRingA.visible = true;
      healRingB.visible = true;
      const ringAlphaA = Math.sin(progress * Math.PI);
      const ringProgressB = (progress + 0.35) % 1;
      const ringAlphaB = Math.sin(ringProgressB * Math.PI) * Math.min(1, progress * 3.5) * Math.min(1, (1 - progress) * 3.5);

      healRingA.position.y = 0.12 + progress * 1.38;
      healRingA.rotation.z = time * 4.5;
      healRingA.scale.setScalar(0.82 + Math.sin(progress * Math.PI) * 0.34);
      healRingMatA.opacity = ringAlphaA * 0.78;

      healRingB.position.y = 0.08 + ringProgressB * 1.28;
      healRingB.rotation.z = -time * 5.2;
      healRingB.scale.setScalar(0.74 + Math.sin(ringProgressB * Math.PI) * 0.32);
      healRingMatB.opacity = ringAlphaB * 0.72;
    } else {
      drinkPotionGroup.visible = false;
      swordGroup.visible = true;
      hipFlask.visible = true;
      healRingA.visible = false;
      healRingB.visible = false;
    }

    // 6. Crisp Hit-Flinch Stagger with Recoil Tilt & Squash
    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.24, 0, 1);
      const snap = h * h;
      torsoPitch -= 0.42 * snap;
      torsoRoll += Math.sin(h * Math.PI * 2.5) * 0.16 * h;
      headPitch -= 0.26 * snap;
      bodyZ -= 0.11 * snap;
      bodyScaleX = 1 + 0.14 * snap;
      bodyScaleY = 1 - 0.15 * snap;
      bodyScaleZ = 1 + 0.11 * snap;
      lArmZ += 0.24 * snap;
      rArmZ -= 0.20 * snap;
    }

    // 7. Dynamic 3-Segment Cascading Cloak Physics
    const torsoYawVel = clamp((torsoYaw - prevTorsoYaw) / safeDt, -18, 18);
    prevTorsoYaw = torsoYaw;

    const swingCloakLift = (swingProgress >= 0 && swingProgress <= 1) ? Math.sin(swingProgress * Math.PI) * 0.24 : 0;
    const flutter1 = Math.sin(time * 4.6 + walkPhase * 0.4) * (0.04 + 0.06 * strideAmp);
    const flutter2 = Math.sin(time * 6.4 - 1.1 + walkPhase * 0.5) * (0.05 + 0.09 * strideAmp);
    const flutter3 = Math.sin(time * 8.2 - 2.3 + walkPhase * 0.6) * (0.06 + 0.11 * strideAmp);

    const targetP0 = 0.09 + strideAmp * 0.36 + swingCloakLift + Math.abs(strideSin) * 0.09 * strideAmp + flutter1;
    const targetP1 = 0.06 + strideAmp * 0.28 + swingCloakLift * 0.85 + flutter2;
    const targetP2 = 0.05 + strideAmp * 0.24 + swingCloakLift * 0.72 + flutter3;

    const whipSignal = clamp(-angularVel * 0.065 - torsoYawVel * 0.068, -0.86, 0.86);
    const walkSway = moving ? strideCos * 0.09 * strideAmp : Math.sin(time * 2.0) * 0.025;

    cloakP0 = expLerp(cloakP0, targetP0, 14.0, safeDt);
    cloakP1 = expLerp(cloakP1, targetP1 + (cloakP0 - targetP0) * 0.35, 9.5, safeDt);
    cloakP2 = expLerp(cloakP2, targetP2 + (cloakP1 - targetP1) * 0.45, 6.8, safeDt);

    cloakR0 = expLerp(cloakR0, whipSignal * 0.58 + walkSway, 13.0, safeDt);
    cloakR1 = expLerp(cloakR1, whipSignal * 0.78 + cloakR0 * 0.45 + walkSway * 1.1, 8.8, safeDt);
    cloakR2 = expLerp(cloakR2, whipSignal * 0.98 + cloakR1 * 0.55 + walkSway * 1.25, 6.0, safeDt);

    cloakPivot.rotation.set(clamp(cloakP0, -0.1, 0.88), whipSignal * 0.18, clamp(cloakR0, -0.70, 0.70));
    cloakMidPivot.rotation.set(clamp(cloakP1, -0.15, 0.78), whipSignal * 0.16, clamp(cloakR1, -0.78, 0.78));
    cloakHemPivot.rotation.set(clamp(cloakP2, -0.20, 0.82), whipSignal * 0.20, clamp(cloakR2, -0.88, 0.88));

    // Subtle grounded contact shadow tracking
    const shadowScale = clamp(1.0 - bodyY * 0.42, 0.86, 1.08);
    contactShadow.position.z = bodyZ * 0.75;
    contactShadow.scale.set(shadowScale, shadowScale, 1);

    // Apply body, torso, head, shoulders, elbows & sword
    bodyPivot.position.set(0, bodyY, bodyZ);
    bodyPivot.scale.set(bodyScaleX, bodyScaleY, bodyScaleZ);

    torso.rotation.set(torsoPitch, torsoYaw, torsoRoll);
    headPivot.rotation.set(headPitch, headYaw, 0);
    leftArmPivot.rotation.set(lArmX, lArmY, lArmZ);
    leftElbowPivot.rotation.x = lElbowX;
    rightArmPivot.rotation.set(rArmX, rArmY, rArmZ);
    rightElbowPivot.rotation.set(rElbowX, 0, rElbowZ);
    swordGroup.rotation.set(swordRotX, swordRotY, swordRotZ);

    return flicker;
  }

  return {
    group,
    torchTip,
    parts: {
      bodyPivot,
      torso,
      headPivot,
      leftArmPivot,
      leftElbowPivot,
      rightArmPivot,
      rightElbowPivot,
      cloakPivot,
      cloakMidPivot,
      cloakHemPivot,
      slashPivot,
    },
    updateAnimation,
    triggerFlash: flash.trigger,
    dispose: () => disposeObjectTree(group),
  };
}

// ============================================================================
// 2. SKELETON MODEL (~1.34 units tall)
// Sculptural aged-ochre skull with recessed chartreuse eyes, curved ribcage,
// rusted iron shoulder guard & tattered dark loincloth, notched rusted sword,
// iron-rimmed cracked wooden round buckler, rattling gait & raised telegraph.
// ============================================================================
export function createSkeletonModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Soft grounded contact shadow disc
  const contactShadow = createContactShadow(0.46, 0.44, 0.50);
  group.add(contactShadow);

  // Aged ivory/ochre bone darkened slightly so it never blows out white under close torchlight
  const boneMat = makeMat(0x9a8c74, 0.89, 0.04);
  const boneDarkMat = makeMat(0x706450, 0.92, 0.04);
  const socketMat = makeMat(0x0d0b09, 0.97, 0.0);
  const ragMat = makeMat(0x1f1c18, 0.95, 0.02);
  const ragEdgeMat = makeMat(0x2a251f, 0.94, 0.02);
  const rustMat = makeMat(0x52392c, 0.72, 0.56);
  const rustDarkMat = makeMat(0x3a2820, 0.78, 0.52);
  const woodShieldMat = makeMat(0x3e2d20, 0.90, 0.04);
  const eyeMat = makeGlowMat(0xd8ff55);
  const eyeHaloMat = makeGlowMat(0xd8ff55, {
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Articulated Bony Legs with Knee Pivots
  function buildBoneLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.52, 0);

    const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.027, 0.25, 6), boneMat);
    femur.position.y = -0.12;
    hip.add(femur);

    const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.040, 6, 5), boneDarkMat);
    kneeBall.position.y = -0.25;
    hip.add(kneeBall);

    const knee = new THREE.Group();
    knee.position.y = -0.25;
    hip.add(knee);

    const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.24, 6), boneMat);
    tibia.position.y = -0.13;
    knee.add(tibia);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.04, 0.165), boneDarkMat);
    foot.position.set(0, -0.25, 0.04);
    knee.add(foot);
    return { hip, knee };
  }

  const leftLeg = buildBoneLeg(1);
  const rightLeg = buildBoneLeg(-1);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  // Pelvis, Tattered Loincloth, Curved Ribcage & Rusted Iron Shoulder Guard
  const torso = new THREE.Group();
  torso.position.y = 0.78;
  bodyPivot.add(torso);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.10, 0.145), boneDarkMat);
  pelvis.position.y = -0.23;
  torso.add(pelvis);

  // Layered tattered dark loincloth draping front & rear
  const ragBelt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.17), ragEdgeMat);
  ragBelt.position.set(0, -0.21, 0);
  torso.add(ragBelt);

  const ragFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.032), ragMat);
  ragFront.position.set(0, -0.33, 0.075);
  ragFront.rotation.x = -0.08;
  torso.add(ragFront);

  const ragTailA = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.028), ragEdgeMat);
  ragTailA.position.set(-0.045, -0.45, 0.082);
  ragTailA.rotation.z = 0.10;
  torso.add(ragTailA);

  const ragTailB = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.028), ragMat);
  ragTailB.position.set(0.05, -0.43, 0.080);
  ragTailB.rotation.z = -0.12;
  torso.add(ragTailB);

  const ragBack = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.21, 0.032), ragMat);
  ragBack.position.set(0, -0.33, -0.075);
  ragBack.rotation.x = 0.08;
  torso.add(ragBack);

  // Spine + Sternum + Curved Ribs
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.45, 6), boneDarkMat);
  spine.position.set(0, 0.0, -0.055);
  torso.add(spine);

  const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.24, 0.028), boneDarkMat);
  sternum.position.set(0, 0.08, 0.088);
  torso.add(sternum);

  // 4 pairs of curved ribs wrapping from spine to sternum around a hollow ribcage
  for (let i = 0; i < 4; i++) {
    const rad = 0.122 - i * 0.011;
    const ribY = 0.16 - i * 0.068;
    const arcLen = i === 3 ? Math.PI * 0.62 : Math.PI * 0.84;
    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.015, 5, 8, arcLen), boneMat);
      rib.position.set(side * 0.014, ribY, 0.012);
      rib.rotation.x = Math.PI * 0.5 + 0.10;
      rib.rotation.z = side > 0 ? -Math.PI * 0.42 : Math.PI * 0.58;
      rib.scale.set(1.06, 0.82, 1.0);
      torso.add(rib);
    }
  }

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.044, 0.075), boneMat);
  collar.position.set(0, 0.23, 0);
  torso.add(collar);

  // Asymmetrical rusted iron shoulder guard (+X shield shoulder) + cross-strap
  const rustPauldron = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
    rustMat
  );
  rustPauldron.position.set(0.22, 0.245, 0);
  rustPauldron.rotation.z = -0.38;
  rustPauldron.scale.set(1.06, 0.92, 1.15);
  torso.add(rustPauldron);

  const rustPauldronRim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.015, 5, 9, Math.PI), rustDarkMat);
  rustPauldronRim.position.set(0.23, 0.215, 0);
  rustPauldronRim.rotation.z = -0.38;
  rustPauldronRim.rotation.x = Math.PI * 0.5;
  torso.add(rustPauldronRim);

  const chestStrap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.46, 0.185), ragEdgeMat);
  chestStrap.position.set(0.02, 0.02, 0.01);
  chestStrap.rotation.z = -0.52;
  torso.add(chestStrap);

  // Sculptural Ivory/Aged-Ochre Skull + Hinged Chattering Jaw + Flaring Chartreuse Eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.34, 0.02);
  torso.add(headPivot);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.136, 9, 8), boneMat);
  cranium.position.set(0, 0.078, -0.005);
  cranium.scale.set(0.94, 1.06, 1.06);
  headPivot.add(cranium);

  // Brow ridge & cheekbones for sculptural undead face silhouette
  const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.034, 0.068), boneMat);
  browRidge.position.set(0, 0.112, 0.105);
  headPivot.add(browRidge);

  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.065), boneDarkMat);
    cheek.position.set(side * 0.088, 0.036, 0.085);
    cheek.rotation.y = side * 0.35;
    headPivot.add(cheek);
  }

  // Recessed nasal hollow
  const nasal = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.044, 3), socketMat);
  nasal.position.set(0, 0.032, 0.130);
  nasal.rotation.y = Math.PI;
  headPivot.add(nasal);

  // Upper teeth ridge
  const upperTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.024, 0.045), boneDarkMat);
  upperTeeth.position.set(0, -0.004, 0.108);
  headPivot.add(upperTeeth);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.002, 0.01);
  headPivot.add(jawPivot);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.068, 0.118), boneDarkMat);
  jaw.position.set(0, -0.036, 0.042);
  jawPivot.add(jaw);

  const eyeMeshes = [];
  const eyeHalos = [];
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.054, 0.048), socketMat);
    socket.position.set(side * 0.050, 0.068, 0.112);
    headPivot.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 7, 6), eyeMat);
    eye.position.set(side * 0.050, 0.068, 0.140);
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
    eyeMeshes.push(eye);

    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), eyeHaloMat);
    halo.position.set(side * 0.050, 0.068, 0.146);
    halo.userData.noShadow = true;
    halo.userData.noFlash = true;
    headPivot.add(halo);
    eyeHalos.push(halo);
  }

  // Left Arm (+X) with Articulated Elbow & Iron-Rimmed Cracked Wooden Round Buckler
  const leftArm = new THREE.Group();
  leftArm.position.set(0.22, 0.21, 0);
  torso.add(leftArm);

  const lUpperBone = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.20, 6), boneMat);
  lUpperBone.position.set(0.015, -0.09, 0.04);
  lUpperBone.rotation.x = -0.42;
  leftArm.add(lUpperBone);

  const lElbow = new THREE.Group();
  lElbow.position.set(0.025, -0.17, 0.09);
  leftArm.add(lElbow);

  const lForeBone = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.19, 6), boneDarkMat);
  lForeBone.position.set(0.01, -0.02, 0.075);
  lForeBone.rotation.x = -1.05;
  lElbow.add(lForeBone);

  const bucklerGroup = new THREE.Group();
  bucklerGroup.position.set(0.055, 0.01, 0.155);
  bucklerGroup.rotation.x = Math.PI * 0.45;
  bucklerGroup.rotation.z = -0.35;
  lElbow.add(bucklerGroup);

  const bucklerWood = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.042, 10), woodShieldMat);
  bucklerGroup.add(bucklerWood);

  // Iron outer rim around cracked wooden buckler
  const bucklerRim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.022, 6, 12), rustMat);
  bucklerRim.rotation.x = Math.PI * 0.5;
  bucklerGroup.add(bucklerRim);

  // Dark diagonal wood crack seam + iron repair staple
  const bucklerCrack = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.31), socketMat);
  bucklerCrack.position.set(0.03, 0.002, 0.01);
  bucklerCrack.rotation.y = 0.42;
  bucklerGroup.add(bucklerCrack);

  const bucklerBoss = new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 5), rustDarkMat);
  bucklerBoss.position.set(0, 0.024, 0);
  bucklerBoss.scale.set(1.0, 0.62, 1.0);
  bucklerGroup.add(bucklerBoss);

  // Right Arm (-X) with Articulated Elbow & Notched Rusted Sword
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.22, 0.21, 0);
  torso.add(rightArm);

  const rUpperBone = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.20, 6), boneMat);
  rUpperBone.position.set(-0.015, -0.09, 0.04);
  rUpperBone.rotation.x = -0.42;
  rightArm.add(rUpperBone);

  const rElbow = new THREE.Group();
  rElbow.position.set(-0.025, -0.17, 0.09);
  rightArm.add(rElbow);

  const rForeBone = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.19, 6), boneDarkMat);
  rForeBone.position.set(-0.005, -0.03, 0.07);
  rForeBone.rotation.x = -1.05;
  rElbow.add(rForeBone);

  const rustSword = new THREE.Group();
  rustSword.position.set(-0.005, -0.05, 0.13);
  rustSword.rotation.x = Math.PI * 0.42;
  rElbow.add(rustSword);

  const sPommel = new THREE.Mesh(new THREE.SphereGeometry(0.026, 5, 5), rustDarkMat);
  sPommel.position.y = -0.11;
  rustSword.add(sPommel);

  const sGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.018, 0.11, 5), ragMat);
  sGrip.position.y = -0.05;
  rustSword.add(sGrip);

  const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.032, 0.042), rustDarkMat);
  sGuard.rotation.z = 0.06;
  rustSword.add(sGuard);

  // Battle-notched rusted blade (two offset segments leaving a visible jagged chip notch)
  const sBladeLower = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.30, 0.020), rustMat);
  sBladeLower.position.set(0, 0.16, 0);
  rustSword.add(sBladeLower);

  const sBladeNotchSpine = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.08, 0.020), rustDarkMat);
  sBladeNotchSpine.position.set(-0.015, 0.34, 0);
  rustSword.add(sBladeNotchSpine);

  const sBladeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.24, 0.019), rustMat);
  sBladeUpper.position.set(0, 0.49, 0);
  rustSword.add(sBladeUpper);

  const sBladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 4), rustMat);
  sBladeTip.position.set(0, 0.67, 0);
  sBladeTip.rotation.y = Math.PI * 0.25;
  sBladeTip.scale.set(1.0, 1.0, 0.32);
  rustSword.add(sBladeTip);

  // Dual-layer bone-amber strike smear arc for skeleton chop & cross-slash
  const skelSlashPivot = new THREE.Group();
  skelSlashPivot.position.set(-0.06, 0.88, 0.16);
  group.add(skelSlashPivot);

  const skelSlashArc = createSlashArcMesh(0.72, 1.42, Math.PI * 0.68, 0xe8d8a8, 0x9c6b42, 0.56);
  skelSlashPivot.add(skelSlashArc);

  const skelSlashEdge = createSlashArcMesh(1.30, 1.46, Math.PI * 0.62, 0xfff0c0, 0xd8ff55, 0.50);
  skelSlashEdge.position.y = 0.018;
  skelSlashPivot.add(skelSlashEdge);

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let phase = Math.random() * 6.28;
  const eyeBaseCol = new THREE.Color(0xd8ff55);
  const eyeFlareCol = new THREE.Color(0xfff5aa);
  const eyeTmpCol = new THREE.Color();

  function updateAnimation(state, dt, time) {
    flash.update(dt);
    const moving = !!state.moving;
    const attackState = state.attackState || 'none';
    const attackProgress = state.attackProgress ?? 0;
    const attackVariant = state.attackVariant ?? 0; // 0 = Shield-Brace Overhead Chop, 1 = Wide Cross-Slash
    const hitTimer = state.hitTimer ?? 0;

    phase += dt * (moving ? 8.2 : 1.9);

    const stride = moving ? Math.sin(phase) * 0.64 : 0;
    const limp = moving ? Math.sin(phase * 2) * 0.07 : 0;
    const lKnee = moving ? Math.max(0, Math.sin(phase - 0.5)) * 0.72 : 0.08;
    const rKnee = moving ? Math.max(0, Math.sin(phase + Math.PI - 0.5)) * 0.72 : 0.08;

    let lHipX = stride - lKnee * 0.3;
    let lKneeX = lKnee;
    let rHipX = -stride - rKnee * 0.3;
    let rKneeX = rKnee;

    let bodyY = moving ? Math.abs(Math.sin(phase)) * 0.055 + limp * 0.25 : 0;
    let bodyZ = 0;
    let torsoPitch = 0.17 + (moving ? Math.sin(phase * 2) * 0.065 : Math.sin(time * 2.6) * 0.025);
    let torsoRoll = moving ? Math.cos(phase) * 0.13 + Math.sin(time * 18) * 0.015 : Math.sin(time * 1.7) * 0.035;
    let torsoYaw = moving ? Math.sin(phase) * 0.14 : 0;
    let headPitch = moving ? Math.sin(phase * 2 + 0.4) * 0.08 : Math.sin(time * 2.4) * 0.04;
    let headYaw = 0;
    let headRoll = Math.sin(time * 3.8 + phase * 0.25) * 0.10;
    let jawOpen = moving ? (Math.sin(phase * 2.0) * 0.5 + 0.5) * 0.14 : (Math.sin(time * 5.5) * 0.5 + 0.5) * 0.06;

    leftArm.rotation.set(-0.22 + (moving ? -stride * 0.36 : Math.sin(time * 2.2) * 0.05), 0, moving ? 0.08 : 0.04);
    lElbow.rotation.set(0, 0, 0);
    rElbow.rotation.set(0, 0, 0);
    rustSword.rotation.set(Math.PI * 0.42, 0, 0);

    let eyeFlare = 0;
    skelSlashArc.visible = false;
    skelSlashEdge.visible = false;

    if (attackState === 'telegraph') {
      const u = clamp(attackProgress, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2.2);
      const rattle = Math.sin(time * 54) * 0.06 * ease;
      bodyY = -0.085 * ease;
      bodyZ = -0.06 * ease;
      // Plant feet into wide menacing guard stance
      lHipX = -0.36 * ease;
      lKneeX = 0.62 * ease;
      rHipX = 0.24 * ease;
      rKneeX = 0.48 * ease;

      if (attackVariant === 1) {
        // Variant 1: Wide Back-Coiled Cross-Slash Telegraph
        torsoPitch = 0.06 * ease;
        torsoYaw = -0.78 * ease;
        torsoRoll = -0.14 * ease;
        rightArm.rotation.set(-0.82 * ease + rattle, -0.72 * ease, -0.64 * ease);
        rElbow.rotation.set(-0.76 * ease, 0, -0.18 * ease);
        rustSword.rotation.set(Math.PI * 0.48, 0, -0.25 * ease);
        // Raise wooden buckler defensively across chest
        leftArm.rotation.set(-0.85 * ease, -0.45 * ease, 0.22 * ease);
        lElbow.rotation.set(-0.42 * ease, 0, 0);
      } else {
        // Variant 0: Shield-Brace Overhead Bone-Cleaver Chop Telegraph
        torsoPitch = -0.24 * ease;
        torsoYaw = -0.48 * ease;
        torsoRoll = -0.10 * ease;
        rightArm.rotation.set(-2.55 * ease + rattle, -0.24 * ease, -0.36 * ease);
        rElbow.rotation.set(-0.72 * ease, 0, 0);
        rustSword.rotation.set(Math.PI * (0.42 - 0.18 * ease), 0, 0);
        leftArm.rotation.set(-0.92 * ease, -0.52 * ease, 0.18 * ease);
        lElbow.rotation.set(-0.48 * ease, 0, 0);
      }

      headPitch = -0.18 * ease;
      headYaw = -torsoYaw * 0.65;
      jawOpen = 0.36 * ease + Math.sin(time * 48) * 0.10 * ease;
      eyeFlare = Math.pow(u, 1.25) * (0.78 + 0.22 * Math.sin(time * 44));
    } else if (attackState === 'strike') {
      const u = clamp(attackProgress, 0, 1);
      const snap = 1 - Math.pow(1 - clamp(u / 0.58, 0, 1), 3.4);
      const recov = u > 0.72 ? (u - 0.72) / 0.28 : 0;
      const hold = 1 - recov * 0.55;
      bodyZ = 0.20 * Math.sin(clamp(u / 0.78, 0, 1) * Math.PI);
      bodyY = -0.085 * (1 - snap) + 0.04 * Math.sin(u * Math.PI);
      lHipX = (-0.36 - 0.22 * snap) * hold;
      lKneeX = (0.62 + 0.12 * snap) * hold;
      rHipX = (0.24 + 0.38 * snap) * hold;
      rKneeX = 0.48 * (1 - snap * 0.5) * hold;

      if (attackVariant === 1) {
        // Variant 1: Snappy Horizontal-Diagonal Cross-Slash Strike
        torsoPitch = (0.06 + 0.24 * snap) * hold;
        torsoYaw = (-0.78 + 1.64 * snap) * hold;
        torsoRoll = (-0.14 + 0.32 * snap) * hold;
        rightArm.rotation.set((-0.82 + 1.38 * snap) * hold, (-0.72 + 1.98 * snap) * hold, (-0.64 - 0.16 * snap) * hold);
        rElbow.rotation.set((-0.76 + 0.94 * snap) * hold, 0, 0.18 * snap * hold);
        rustSword.rotation.set(Math.PI * (0.48 + 0.14 * snap * hold), 0, 0.34 * snap * hold);
        // Whip buckler open for torque
        leftArm.rotation.set((-0.85 + 1.25 * snap) * hold, (-0.45 + 0.95 * snap) * hold, 0.32 * snap * hold);
        lElbow.rotation.set(-0.42 * (1 - snap), 0, 0);

        if (u < 0.76) {
          const su = u / 0.76;
          const alpha = Math.pow(Math.sin(su * Math.PI), 0.8);
          skelSlashArc.visible = true;
          skelSlashEdge.visible = true;
          skelSlashArc.material.opacity = alpha * 0.62;
          skelSlashEdge.material.opacity = alpha * 0.56;
          skelSlashPivot.rotation.set(0.08, -1.02 + su * 2.08, -0.22 + su * 0.34);
        }
      } else {
        // Variant 0: Crushing Overhead Diagonal Chop Strike
        torsoPitch = (-0.24 + 0.72 * snap) * hold;
        torsoYaw = (-0.48 + 1.16 * snap) * hold;
        torsoRoll = (-0.10 + 0.26 * snap) * hold;
        rightArm.rotation.set((-2.55 + 3.55 * snap) * hold, (-0.24 + 0.74 * snap) * hold, (-0.36 + 0.42 * snap) * hold);
        rElbow.rotation.set((-0.72 + 0.92 * snap) * hold, 0, 0);
        rustSword.rotation.set(Math.PI * (0.24 + 0.46 * snap * hold), 0, 0.22 * snap * hold);
        leftArm.rotation.set((-0.92 + 1.32 * snap) * hold, (-0.52 + 0.82 * snap) * hold, 0.24 * snap * hold);
        lElbow.rotation.set(-0.48 * (1 - snap), 0, 0);

        if (u < 0.76) {
          const su = u / 0.76;
          const alpha = Math.pow(Math.sin(su * Math.PI), 0.8);
          skelSlashArc.visible = true;
          skelSlashEdge.visible = true;
          skelSlashArc.material.opacity = alpha * 0.64;
          skelSlashEdge.material.opacity = alpha * 0.58;
          skelSlashPivot.rotation.set(-0.32 + su * 0.62, -0.74 + su * 1.56, 0.82 - su * 0.24);
        }
      }

      headYaw = -torsoYaw * 0.62;
      jawOpen = 0.28 * (1 - u);
      eyeFlare = 0.92 * (1 - u);
    } else {
      rightArm.rotation.set(moving ? stride * 0.48 : -0.15, 0, 0);
    }

    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.22, 0, 1);
      torsoPitch -= 0.50 * h;
      torsoRoll += Math.sin(h * Math.PI * 3.0) * 0.22 * h;
      headPitch -= 0.45 * h;
      jawOpen += 0.32 * h;
      bodyZ -= 0.12 * h;
    }

    leftLeg.hip.rotation.x = lHipX;
    leftLeg.knee.rotation.x = lKneeX;
    rightLeg.hip.rotation.x = rHipX;
    rightLeg.knee.rotation.x = rKneeX;

    eyeTmpCol.copy(eyeBaseCol).lerp(eyeFlareCol, clamp(eyeFlare, 0, 1));
    eyeMat.color.copy(eyeTmpCol);
    const eyeScale = 1.0 + eyeFlare * 0.78;
    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(eyeScale);
      eyeHalos[i].scale.setScalar(0.8 + eyeFlare * 1.1);
    }
    eyeHaloMat.opacity = eyeFlare * 0.62;

    contactShadow.position.z = bodyZ * 0.75;
    const shScale = clamp(1.0 - bodyY * 0.4, 0.88, 1.08);
    contactShadow.scale.set(shScale, shScale, 1);

    bodyPivot.position.set(0, bodyY, bodyZ);
    torso.rotation.set(torsoPitch, torsoYaw, torsoRoll);
    headPivot.rotation.set(headPitch, headYaw, headRoll);
    jawPivot.rotation.x = jawOpen;
  }

  return {
    group,
    parts: { bodyPivot, torso, headPivot, jawPivot, leftArm, lElbow, rightArm, rElbow },
    updateAnimation,
    triggerFlash: flash.trigger,
    dispose: () => disposeObjectTree(group),
  };
}

// ============================================================================
// 3. GIANT RAT MODEL (~0.56 tall, ~1.25 long)
// Dark gritty mottled sewer-brown & charcoal fur, bristled spine ridge,
// unmistakable blazing crimson-red eyes, arching spine scurry cycle,
// twitching snout & ears, sinusoidal 4-segment tail, tumbling death roll.
// ============================================================================
export function createRatModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Soft grounded elongated contact shadow disc
  const contactShadow = createContactShadow(0.36, 0.58, 0.52);
  group.add(contactShadow);

  const furMat = makeMat(0x2d231d, 0.94, 0.02);
  const furDarkMat = makeMat(0x1f1814, 0.96, 0.02);
  const furMottleMat = makeMat(0x3a2c24, 0.93, 0.02);
  const skinTailMat = makeMat(0x4a3530, 0.82, 0.04);
  const toothMat = makeMat(0x9e9178, 0.80, 0.03);
  const eyeMat = makeGlowMat(0xff2a18);
  const eyeHaloMat = makeGlowMat(0xff2a18, {
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Split spine: front rib/shoulder pivot + rear haunch pivot for arching scurry
  const frontBody = new THREE.Group();
  frontBody.position.set(0, 0.24, 0.04);
  bodyPivot.add(frontBody);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 7), furMat);
  torso.position.set(0, 0.01, -0.02);
  torso.scale.set(0.86, 0.82, 1.24);
  frontBody.add(torso);

  // Gritty mottled fur patches along shoulders
  for (const side of [-1, 1]) {
    const mottlePatch = new THREE.Mesh(new THREE.SphereGeometry(0.115, 6, 5), furMottleMat);
    mottlePatch.position.set(side * 0.12, 0.04, 0.03);
    mottlePatch.scale.set(0.65, 0.75, 1.25);
    frontBody.add(mottlePatch);
  }

  // Bristled charcoal spine ridge tufts along the arched front back
  for (let i = 0; i < 3; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.042 - i * 0.004, 0.13, 4), furDarkMat);
    tuft.position.set(0, 0.185 - i * 0.01, 0.12 - i * 0.115);
    tuft.rotation.x = -0.58;
    tuft.scale.set(0.55, 1.0, 1.25);
    frontBody.add(tuft);
  }

  const haunchPivot = new THREE.Group();
  haunchPivot.position.set(0, 0.23, -0.10);
  bodyPivot.add(haunchPivot);

  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), furDarkMat);
  haunch.position.set(0, 0, -0.12);
  haunch.scale.set(0.96, 0.92, 1.08);
  haunchPivot.add(haunch);

  // Bristled rear spine ridge tufts
  for (let i = 0; i < 2; i++) {
    const rTuft = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.115, 4), furDarkMat);
    rTuft.position.set(0, 0.175 - i * 0.025, -0.06 - i * 0.11);
    rTuft.rotation.x = -0.72;
    rTuft.scale.set(0.52, 1.0, 1.2);
    haunchPivot.add(rTuft);
  }

  // Head & twitching snout + ears + blazing crimson-red eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.04, 0.24);
  frontBody.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.142, 8, 6), furMat);
  skull.scale.set(0.92, 0.84, 1.16);
  headPivot.add(skull);

  const browTuft = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.095, 4), furDarkMat);
  browTuft.position.set(0, 0.115, -0.02);
  browTuft.rotation.x = -0.52;
  browTuft.scale.set(0.7, 1.0, 1.1);
  headPivot.add(browTuft);

  const snoutPivot = new THREE.Group();
  snoutPivot.position.set(0, -0.02, 0.11);
  headPivot.add(snoutPivot);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.096, 0.245, 7), skinTailMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.position.set(0, 0, 0.06);
  snoutPivot.add(snout);

  const snoutBridge = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.055, 0.14), furDarkMat);
  snoutBridge.position.set(0, 0.035, 0.02);
  snoutPivot.add(snoutBridge);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.033, 6, 5), skinTailMat);
  nose.position.set(0, 0, 0.185);
  snoutPivot.add(nose);

  // Articulated snapping lower jaw with lower incisors for hiss-telegraph & mid-air snap bite
  const lowerJawPivot = new THREE.Group();
  lowerJawPivot.position.set(0, -0.042, 0.055);
  headPivot.add(lowerJawPivot);

  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.042, 0.14), skinTailMat);
  lowerJaw.position.set(0, -0.015, 0.055);
  lowerJawPivot.add(lowerJaw);

  for (const side of [-1, 1]) {
    const lowerTooth = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.048, 4), toothMat);
    lowerTooth.position.set(side * 0.022, 0.016, 0.105);
    lowerJawPivot.add(lowerTooth);
  }

  // Dual crimson-ivory fang/claw pounce slash VFX at snout strike point
  const biteSlashGroup = new THREE.Group();
  biteSlashGroup.position.set(0, 0.34, 0.56);
  biteSlashGroup.visible = false;
  group.add(biteSlashGroup);

  const biteArcA = createSlashArcMesh(0.24, 0.62, Math.PI * 0.58, 0xffd8c4, 0xff3b22, 0.72);
  biteArcA.rotation.z = 0.62;
  biteSlashGroup.add(biteArcA);

  const biteArcB = createSlashArcMesh(0.24, 0.62, Math.PI * 0.58, 0xffd8c4, 0xff3b22, 0.72);
  biteArcB.rotation.z = -0.62;
  biteSlashGroup.add(biteArcB);

  const earPivots = [];
  const eyeMeshes = [];
  const eyeHalos = [];
  for (const side of [-1, 1]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.068, 4), toothMat);
    tooth.position.set(side * 0.024, -0.056, 0.075);
    tooth.rotation.x = Math.PI;
    snoutPivot.add(tooth);

    // Thin dark whiskers
    const whisker = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.008, 0.008), furDarkMat);
    whisker.position.set(side * 0.085, -0.01, 0.11);
    whisker.rotation.y = -side * 0.35;
    whisker.rotation.z = side * 0.12;
    snoutPivot.add(whisker);

    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.10, 0.09, -0.02);
    headPivot.add(earPivot);

    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.022, 7), skinTailMat);
    ear.position.set(side * 0.015, 0.015, 0);
    ear.rotation.x = Math.PI * 0.42;
    ear.rotation.z = side * 0.4;
    earPivot.add(ear);
    earPivots.push(earPivot);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 7, 6), eyeMat);
    eye.position.set(side * 0.078, 0.048, 0.110);
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
    eyeMeshes.push(eye);

    const eyeHalo = new THREE.Mesh(new THREE.SphereGeometry(0.072, 6, 5), eyeHaloMat);
    eyeHalo.position.set(side * 0.078, 0.048, 0.114);
    eyeHalo.userData.noShadow = true;
    eyeHalo.userData.noFlash = true;
    headPivot.add(eyeHalo);
    eyeHalos.push(eyeHalo);
  }

  // Four scurrying legs (front attached to frontBody, rear to haunchPivot)
  const legs = [];
  const legSpecs = [
    { parent: frontBody, pos: [0.14, -0.10, 0.14] },
    { parent: frontBody, pos: [-0.14, -0.10, 0.14] },
    { parent: haunchPivot, pos: [0.16, -0.08, -0.12] },
    { parent: haunchPivot, pos: [-0.16, -0.08, -0.12] },
  ];
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Group();
    leg.position.set(legSpecs[i].pos[0], legSpecs[i].pos[1], legSpecs[i].pos[2]);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.16, 6), furDarkMat);
    limb.position.y = -0.06;
    leg.add(limb);
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.032, 0.11), skinTailMat);
    paw.position.set(0, -0.13, 0.03);
    leg.add(paw);
    legSpecs[i].parent.add(leg);
    legs.push(leg);
  }

  // Segmented sinusoidal whipping tail (4 articulated segments)
  const tailSegments = [];
  let parent = haunchPivot;
  for (let i = 0; i < 4; i++) {
    const segPivot = new THREE.Group();
    if (i === 0) {
      segPivot.position.set(0, -0.04, -0.27);
    } else {
      segPivot.position.set(0, -0.012, -0.17);
    }
    const rTop = 0.042 - i * 0.008;
    const rBot = 0.034 - i * 0.007;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rBot, rTop, 0.18, 6), skinTailMat);
    seg.rotation.x = Math.PI * 0.5;
    seg.position.z = -0.09;
    segPivot.add(seg);
    parent.add(segPivot);
    tailSegments.push(segPivot);
    parent = segPivot;
  }

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let phase = Math.random() * 6.28;
  const eyeBaseCol = new THREE.Color(0xff2a18);
  const eyeCoilCol = new THREE.Color(0xff8c30);
  const eyeTmpCol = new THREE.Color();

  function updateAnimation(state, dt, time) {
    flash.update(dt);
    const moving = !!state.moving;
    const attackState = state.attackState || 'none';
    const attackProgress = state.attackProgress ?? 0;
    const hitTimer = state.hitTimer ?? 0;
    const deathProgress = state.deathProgress ?? -1;

    // Tumbling death roll!
    if (deathProgress >= 0) {
      const p = clamp(deathProgress, 0, 1);
      bodyPivot.position.set(0, 0.16, 0);
      bodyPivot.rotation.set(p * Math.PI * 2.2, 0, p * Math.PI * 3.8);
      const shrink = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
      bodyPivot.scale.setScalar(Math.max(0.05, shrink));
      contactShadow.scale.setScalar(Math.max(0.05, shrink));
      contactShadow.material.opacity = 0.52 * shrink;
      for (let i = 0; i < 4; i++) {
        legs[i].rotation.x = Math.sin(time * 36 + i * 1.5) * 0.95;
      }
      for (let i = 0; i < tailSegments.length; i++) {
        tailSegments[i].rotation.y = Math.sin(time * 24 - i * 0.9) * 0.65;
      }
      return;
    }

    phase += dt * (moving ? 17.5 : 3.4);

    // Bounding gallop legs + arching spine scurry cycle
    const frontStride = moving ? Math.sin(phase) * 0.78 : 0;
    const rearStride = moving ? Math.sin(phase + Math.PI * 0.85) * 0.78 : 0;
    legs[0].rotation.x = frontStride;
    legs[1].rotation.x = frontStride * 0.85 + (moving ? Math.cos(phase) * 0.22 : 0);
    legs[2].rotation.x = rearStride;
    legs[3].rotation.x = rearStride * 0.85 - (moving ? Math.cos(phase) * 0.22 : 0);

    const spineArch = moving ? Math.sin(phase) * 0.22 : Math.sin(time * 3.2) * 0.03;
    frontBody.rotation.x = spineArch;
    haunchPivot.rotation.x = -spineArch * 1.15;

    // Erratic twitching snout & ears
    const twitchPulse = Math.pow(Math.max(0, Math.sin(time * 3.7 + phase * 0.1)), 6);
    const snoutTwitch = Math.sin(time * 34.0) * (0.09 + twitchPulse * 0.16);
    snoutPivot.rotation.x = snoutTwitch;
    snoutPivot.rotation.y = Math.cos(time * 27.0) * (0.06 + twitchPulse * 0.12);

    const earTwitchL = Math.sin(time * 23.0 + 0.5) * (0.08 + twitchPulse * 0.28);
    const earTwitchR = Math.cos(time * 26.0 + 1.8) * (0.08 + twitchPulse * 0.28);
    earPivots[0].rotation.z = earTwitchL;
    earPivots[1].rotation.z = -earTwitchR;

    // Sinusoidal multi-segment whipping tail
    const tailFreq = moving ? 15.5 : (attackState === 'telegraph' ? 22.0 : 4.6);
    const tailAmp = moving ? 0.38 : (attackState === 'telegraph' ? 0.42 : 0.16);
    for (let i = 0; i < tailSegments.length; i++) {
      const segFactor = 0.75 + i * 0.25;
      tailSegments[i].rotation.y = Math.sin(time * tailFreq - i * 0.95) * tailAmp * segFactor;
      tailSegments[i].rotation.x = (i === 0 ? -0.14 : 0.06) + Math.cos(time * tailFreq * 0.5 - i) * 0.06;
    }

    let lungeZ = 0;
    let lungeY = moving ? Math.abs(Math.sin(phase)) * 0.055 : 0;
    let pitch = moving ? Math.sin(phase) * 0.10 : 0;
    let sx = 1, sy = 1, sz = 1;
    let eyeFlare = 0;
    let jawAngle = 0.04;
    biteSlashGroup.visible = false;
    biteArcA.visible = false;
    biteArcB.visible = false;

    if (attackState === 'telegraph') {
      const u = clamp(attackProgress, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2);
      const hiss = Math.sin(time * 48) * 0.06 * ease;
      // Predatory coil: haunches dug low, spine arched taut, front paws scraping, fanged maw wide open
      lungeZ = -0.28 * ease;
      lungeY = -0.075 * ease;
      pitch = -0.32 * ease;
      sx = 1 + 0.25 * ease;
      sy = 1 - 0.30 * ease;
      sz = 1 - 0.28 * ease;
      frontBody.rotation.x = -0.32 * ease;
      haunchPivot.rotation.x = 0.36 * ease;
      headPivot.rotation.x = -0.34 * ease + hiss;
      jawAngle = 0.62 * ease + Math.abs(hiss) * 1.4;
      legs[0].rotation.x = -0.65 * ease + Math.sin(time * 36) * 0.28 * ease;
      legs[1].rotation.x = -0.65 * ease - Math.sin(time * 36) * 0.28 * ease;
      legs[2].rotation.x = 0.58 * ease;
      legs[3].rotation.x = 0.58 * ease;
      earPivots[0].rotation.x = -0.55 * ease;
      earPivots[1].rotation.x = -0.55 * ease;
      eyeFlare = ease;
    } else if (attackState === 'strike') {
      const u = clamp(attackProgress, 0, 1);
      if (u < 0.78) {
        // Ballistic fangs-first predatory pounce + mid-air snap-bite chomp!
        const p = u / 0.78;
        const leap = Math.sin(p * Math.PI);
        lungeZ = -0.28 * (1 - p) + 0.62 * Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5);
        lungeY = 0.34 * leap;
        pitch = (0.38 - p * 0.72) * leap; // Nose-up launch -> nose-down dive!
        sx = 1 - 0.20 * leap;
        sy = 1 - 0.10 * leap;
        sz = 1 + 0.42 * leap;
        frontBody.rotation.x = 0.18 * leap;
        haunchPivot.rotation.x = -0.22 * leap;
        headPivot.rotation.x = 0.26 * leap;
        // Front paws rake forward, rear legs kick straight back!
        legs[0].rotation.x = -1.12 * leap;
        legs[1].rotation.x = -1.04 * leap;
        legs[2].rotation.x = 1.15 * leap;
        legs[3].rotation.x = 1.10 * leap;
        // Tail streams straight behind during leap
        for (let i = 0; i < tailSegments.length; i++) {
          tailSegments[i].rotation.y *= 0.25;
          tailSegments[i].rotation.x = 0.08 * leap;
        }
        // Wide open maw snapping shut at p = 0.48!
        jawAngle = p < 0.45 ? 0.68 * (1 - p * 0.3) : Math.max(0, 0.58 * (1 - (p - 0.45) / 0.16));
        snoutPivot.rotation.x = p > 0.42 && p < 0.62 ? 0.32 * Math.sin(((p - 0.42) / 0.20) * Math.PI) : 0;
        earPivots[0].rotation.x = -0.4 * leap;
        earPivots[1].rotation.x = -0.4 * leap;

        if (p >= 0.26 && p <= 0.76) {
          const bu = (p - 0.26) / 0.50;
          const alpha = Math.sin(bu * Math.PI);
          biteSlashGroup.visible = true;
          biteArcA.visible = true;
          biteArcB.visible = true;
          biteSlashGroup.position.set(0, 0.28 + lungeY * 0.75, 0.48 + lungeZ * 0.85);
          biteSlashGroup.scale.setScalar(0.75 + bu * 0.45);
          biteArcA.material.opacity = alpha * 0.76;
          biteArcB.material.opacity = alpha * 0.76;
          biteArcA.rotation.y = -0.4 + bu * 0.8;
          biteArcB.rotation.y = 0.4 - bu * 0.8;
        }
      } else {
        // Cushioned landing squash & settle
        const lp = (u - 0.78) / 0.22;
        const sq = Math.sin(lp * Math.PI);
        lungeZ = 0.34 * (1 - lp);
        lungeY = 0;
        pitch = 0.08 * (1 - lp);
        sx = 1 + 0.22 * sq;
        sy = 1 - 0.24 * sq;
        sz = 1 + 0.16 * sq;
        jawAngle = 0.05;
      }
      eyeFlare = 1 - u;
    } else {
      headPivot.rotation.x = Math.sin(time * 5.2) * 0.06;
      earPivots[0].rotation.x = 0;
      earPivots[1].rotation.x = 0;
    }

    lowerJawPivot.rotation.x = jawAngle;

    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.2, 0, 1);
      lungeY += 0.11 * h;
      pitch -= 0.40 * h;
      sy *= 1 - 0.18 * h;
      sx *= 1 + 0.20 * h;
    }

    eyeTmpCol.copy(eyeBaseCol).lerp(eyeCoilCol, eyeFlare);
    eyeMat.color.copy(eyeTmpCol);
    eyeHaloMat.opacity = 0.34 + eyeFlare * 0.36;
    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(1 + eyeFlare * 0.45);
      eyeHalos[i].scale.setScalar(0.95 + eyeFlare * 0.75);
    }

    // Contact shadow tracks leap height & horizontal stretch
    const hFactor = clamp(1.0 - Math.max(0, lungeY) * 1.4, 0.58, 1.0);
    contactShadow.position.z = lungeZ * 0.85;
    contactShadow.scale.set(sx * hFactor, sz * hFactor, 1);
    contactShadow.material.opacity = 0.52 * hFactor;

    bodyPivot.position.set(0, lungeY, lungeZ);
    bodyPivot.rotation.set(pitch, 0, 0);
    bodyPivot.scale.set(sx, sy, sz);
  }

  return {
    group,
    parts: { bodyPivot, frontBody, haunchPivot, headPivot, snoutPivot, earPivots, tailSegments },
    updateAnimation,
    triggerFlash: flash.trigger,
    dispose: () => disposeObjectTree(group),
  };
}

// ============================================================================
// 4. SLIME MODEL (~0.74 tall, ~0.92 wide)
// Dark murky translucent mossy-verdigris gelatinous membrane containing a
// wobbling glowing chartreuse inner nucleus, vivid eyes, tiny floating internal
// bubbles, and a miniature trapped ivory skull suspended inside the ooze!
// Grounded contact shadow scales dynamically with slime jump height & squash.
// ============================================================================
export function createSlimeModel() {
  const group = new THREE.Group();
  const squashPivot = new THREE.Group();
  group.add(squashPivot);

  // Soft grounded contact shadow disc (scales dynamically with jump height!)
  const contactShadow = createContactShadow(0.60, 0.60, 0.56);
  group.add(contactShadow);

  const gelMat = makeMat(0x143322, 0.18, 0.06, {
    transparent: true,
    opacity: 0.78,
    emissive: 0x0a2013,
    emissiveIntensity: 0.48,
    depthWrite: false,
  });

  const rimMat = makeMat(0x0d2417, 0.24, 0.06, {
    transparent: true,
    opacity: 0.84,
    emissive: 0x06150c,
    emissiveIntensity: 0.36,
    depthWrite: false,
  });

  const coreMat = makeGlowMat(0x88c828, { transparent: true, opacity: 0.94 });
  const coreAuraMat = makeGlowMat(0xa8f542, {
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bubbleMat = makeMat(0x7be888, 0.10, 0.04, {
    transparent: true,
    opacity: 0.56,
    emissive: 0x2c6e34,
    emissiveIntensity: 0.5,
    depthWrite: false,
  });
  const eyeMat = makeGlowMat(0xd8ff44);
  const trappedIvoryMat = makeMat(0xa89b82, 0.86, 0.04);
  const trappedDarkMat = makeMat(0x161c14, 0.96, 0.0);

  // Translucent mossy-verdigris outer gelatinous dome (renderOrder = 2 so internals shine clearly through!)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 13, 9, 0, Math.PI * 2, 0, Math.PI * 0.58),
    gelMat
  );
  dome.position.y = 0.08;
  dome.scale.set(1.06, 1.32, 1.06);
  dome.renderOrder = 2;
  squashPivot.add(dome);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.49, 0.12, 12), rimMat);
  skirt.position.y = 0.06;
  skirt.renderOrder = 2;
  squashPivot.add(skirt);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), gelMat);
    lobe.position.set(Math.cos(a) * 0.30, 0.14, Math.sin(a) * 0.30);
    lobe.scale.set(1.1, 0.65, 1.1);
    lobe.renderOrder = 2;
    squashPivot.add(lobe);
  }

  // Wobbling glowing chartreuse inner nucleus + soft inner glow aura (renderOrder = 1)
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), coreMat);
  core.position.set(0.03, 0.27, -0.02);
  core.renderOrder = 1;
  core.userData.noShadow = true;
  core.userData.noFlash = true;
  squashPivot.add(core);

  const coreAura = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 7), coreAuraMat);
  coreAura.position.copy(core.position);
  coreAura.renderOrder = 1;
  coreAura.userData.noShadow = true;
  coreAura.userData.noFlash = true;
  squashPivot.add(coreAura);

  // Miniature trapped ivory skull suspended inside the ooze!
  const trappedSkull = new THREE.Group();
  trappedSkull.position.set(-0.145, 0.35, 0.04);
  trappedSkull.rotation.set(0.28, 0.48, -0.35);
  squashPivot.add(trappedSkull);

  const miniCranium = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 7), trappedIvoryMat);
  miniCranium.scale.set(0.94, 1.04, 1.05);
  miniCranium.renderOrder = 1;
  trappedSkull.add(miniCranium);

  const miniJaw = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.044, 0.068), trappedIvoryMat);
  miniJaw.position.set(0, -0.064, 0.024);
  miniJaw.renderOrder = 1;
  trappedSkull.add(miniJaw);

  for (const side of [-1, 1]) {
    const miniSocket = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 4), trappedDarkMat);
    miniSocket.position.set(side * 0.030, -0.005, 0.070);
    miniSocket.renderOrder = 1;
    miniSocket.userData.noShadow = true;
    trappedSkull.add(miniSocket);
  }

  const miniNose = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.020, 0.014), trappedDarkMat);
  miniNose.position.set(0, -0.028, 0.078);
  miniNose.renderOrder = 1;
  miniNose.userData.noShadow = true;
  trappedSkull.add(miniNose);

  // Tiny trapped bone splinter on opposite flank
  const trappedBone = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.032, 0.032), trappedIvoryMat);
  trappedBone.position.set(0.17, 0.22, -0.10);
  trappedBone.rotation.set(0.5, -0.7, 0.4);
  trappedBone.renderOrder = 1;
  squashPivot.add(trappedBone);

  // Tiny floating internal bubbles suspended inside the ooze
  const bubbleSpecs = [
    { x: 0.16, y: 0.42, z: 0.10, r: 0.036, phase: 0.2, speed: 2.4 },
    { x: -0.20, y: 0.20, z: 0.14, r: 0.028, phase: 1.5, speed: 3.1 },
    { x: 0.06, y: 0.49, z: -0.11, r: 0.032, phase: 2.7, speed: 2.1 },
    { x: -0.08, y: 0.19, z: -0.19, r: 0.040, phase: 4.0, speed: 2.8 },
    { x: 0.23, y: 0.28, z: -0.04, r: 0.024, phase: 5.1, speed: 3.5 },
    { x: -0.04, y: 0.44, z: 0.19, r: 0.022, phase: 0.9, speed: 2.9 },
  ];
  const bubbles = [];
  for (let i = 0; i < bubbleSpecs.length; i++) {
    const sp = bubbleSpecs[i];
    const b = new THREE.Mesh(new THREE.SphereGeometry(sp.r, 6, 5), bubbleMat);
    b.position.set(sp.x, sp.y, sp.z);
    b.renderOrder = 1;
    b.userData.noShadow = true;
    b.userData.noFlash = true;
    squashPivot.add(b);
    bubbles.push({ mesh: b, spec: sp });
  }

  // Delayed glowing eyes group (renderOrder = 3 so they remain vividly readable)
  const eyeGroup = new THREE.Group();
  squashPivot.add(eyeGroup);

  const eyeMeshes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.066, 8, 7), eyeMat);
    eye.position.set(side * 0.138, 0.34, 0.348);
    eye.renderOrder = 3;
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    eyeGroup.add(eye);
    eyeMeshes.push(eye);
  }

  // Acid-lime impact splash ring for Slime catapult body-slam
  const acidRingMat = makeGlowMat(0x9cf03c, {
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const acidSplashRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.72, 24), acidRingMat);
  acidSplashRing.rotation.x = -Math.PI * 0.5;
  acidSplashRing.position.set(0, 0.036, 0);
  acidSplashRing.userData.noShadow = true;
  acidSplashRing.userData.noFlash = true;
  acidSplashRing.visible = false;
  group.add(acidSplashRing);

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let hopPhase = Math.random() * 6.28;
  let wasAirborne = false;
  let landImpact = 0;
  let slamRingTimer = 0;
  // Viscous delayed internal lag state for core, skull, bubbles & eyes
  let coreLagY = 0;
  let coreLagZ = 0;
  let eyeLagY = 0;

  function updateAnimation(state, dt, time) {
    flash.update(dt);
    const safeDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
    const moving = !!state.moving;
    const attackState = state.attackState || 'none';
    const attackProgress = state.attackProgress ?? 0;
    const hitTimer = state.hitTimer ?? 0;

    hopPhase += safeDt * (moving ? 7.6 : 2.7);
    if (landImpact > 0) {
      landImpact = Math.max(0, landImpact - safeDt * 3.0);
    }
    if (slamRingTimer > 0) {
      slamRingTimer = Math.max(0, slamRingTimer - safeDt);
      const ru = 1 - slamRingTimer / 0.34;
      acidSplashRing.visible = true;
      acidSplashRing.scale.setScalar(0.65 + ru * 1.45);
      acidRingMat.opacity = (1 - ru) * (1 - ru) * 0.64;
    } else {
      acidSplashRing.visible = false;
    }

    let sx = 1;
    let sy = 1;
    let sz = 1;
    let py = 0;
    let pz = 0;
    let pitch = 0;
    let landed = false;

    if (attackState === 'telegraph') {
      const u = clamp(attackProgress, 0, 1);
      const ease = 1 - Math.pow(1 - u, 1.8);
      const quiver = Math.sin(time * 38) * 0.055 * ease;
      // Deep elastic suction-compression coiling backward before catapulting!
      sx = 1 + 0.44 * ease + quiver;
      sz = 1 + 0.34 * ease - quiver;
      sy = 1 - 0.48 * ease;
      pz = -0.20 * ease;
      pitch = -0.18 * ease;
      wasAirborne = false;
    } else if (attackState === 'strike') {
      const u = clamp(attackProgress, 0, 1);
      if (u < 0.72) {
        // High parabolic catapult lunge, elongating & pitching along its flight arc!
        const p = u / 0.72;
        const leap = Math.sin(p * Math.PI);
        sx = 1 - 0.28 * leap;
        sz = 1 + 0.44 * leap;
        sy = 1 + 0.42 * leap;
        py = 0.46 * leap;
        pz = -0.20 * (1 - p) + 0.56 * Math.sin(Math.min(1, p * 1.1) * Math.PI * 0.5);
        pitch = (0.34 - p * 0.68) * leap;
        wasAirborne = true;
      } else {
        // Heavy gelatinous body-slam pancake squash + acid ring splash!
        if (wasAirborne) {
          landed = true;
          landImpact = 1.35;
          slamRingTimer = 0.34;
          acidSplashRing.position.z = 0.42;
          wasAirborne = false;
        }
        const lp = (u - 0.72) / 0.28;
        const slamSq = Math.sin(lp * Math.PI);
        sx = 1 + 0.42 * slamSq;
        sz = 1 + 0.42 * slamSq;
        sy = 1 - 0.44 * slamSq;
        py = 0;
        pz = 0.46 * (1 - lp);
        pitch = 0.08 * (1 - lp);
      }
    } else if (moving) {
      const wave = Math.sin(hopPhase);
      if (wave > 0) {
        wasAirborne = true;
        const arc = Math.pow(wave, 0.85);
        py = arc * 0.30;
        sy = 1 + arc * 0.36;
        sx = 1 - arc * 0.18;
        sz = 1 - arc * 0.18;
      } else {
        if (wasAirborne) {
          wasAirborne = false;
          landed = true;
          landImpact = 1.0;
        }
        const sq = -wave;
        py = 0;
        sy = 1 - sq * 0.30;
        sx = 1 + sq * 0.24;
        sz = 1 + sq * 0.24;
      }
    } else {
      wasAirborne = false;
      const h1 = Math.sin(hopPhase) * 0.085;
      const h2 = Math.sin(hopPhase * 2.0 + 0.8) * 0.032;
      sy = 1 + h1 + h2;
      sx = 1 - h1 * 0.65 + h2 * 0.5;
      sz = 1 - h1 * 0.65 - h2 * 0.5;
    }

    if (landImpact > 0.01) {
      const jiggle = Math.sin(time * 24.0) * landImpact * 0.14;
      sy *= 1 - jiggle;
      sx *= 1 + jiggle * 0.85;
      sz *= 1 + jiggle * 0.85;
    }

    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.2, 0, 1);
      sy *= 1 - 0.34 * h;
      sx *= 1 + 0.32 * h;
      sz *= 1 + 0.32 * h;
    }

    // Delayed internal bobbing nucleus, trapped ivory skull, bubbles & eyes
    const targetCoreY = -py * 0.26 + (1 - sy) * 0.12;
    const targetCoreZ = -pz * 0.22;
    coreLagY = expLerp(coreLagY, targetCoreY, 6.2, safeDt);
    coreLagZ = expLerp(coreLagZ, targetCoreZ, 6.5, safeDt);
    eyeLagY = expLerp(eyeLagY, targetCoreY * 0.85, 8.0, safeDt);

    core.rotation.y = time * 1.5;
    core.rotation.x = Math.sin(time * 2.3) * 0.45 + coreLagZ * 1.2;
    core.position.set(
      0.03 + Math.sin(time * 3.1) * 0.025,
      clamp(0.27 + Math.sin(time * 4.2) * 0.035 + coreLagY, 0.15, 0.42),
      -0.02 + coreLagZ
    );
    const chargeBoost = attackState === 'telegraph' ? attackProgress * 0.38 : 0;
    coreAura.position.copy(core.position);
    coreAura.scale.setScalar(0.95 + Math.sin(time * 5.2) * 0.10 + chargeBoost);
    coreAuraMat.opacity = 0.26 + chargeBoost * 0.55;

    // Trapped ivory skull drifts & gently rocks inside the ooze
    trappedSkull.position.set(
      -0.145 + Math.cos(time * 2.0) * 0.016,
      clamp(0.35 + Math.sin(time * 2.6 + 0.8) * 0.024 + coreLagY * 1.05, 0.20, 0.48),
      0.04 + coreLagZ * 0.9
    );
    trappedSkull.rotation.set(
      0.28 + Math.sin(time * 1.9) * 0.14 + coreLagZ * 0.6,
      0.48 + Math.sin(time * 1.2) * 0.18,
      -0.35 + Math.cos(time * 2.3) * 0.15
    );

    trappedBone.position.y = clamp(0.22 + coreLagY * 1.1, 0.12, 0.36);
    trappedBone.rotation.z = 0.4 + Math.sin(time * 3.4) * 0.22;

    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      const sp = b.spec;
      const bob = Math.sin(time * sp.speed + sp.phase) * 0.032;
      b.mesh.position.set(
        sp.x + Math.cos(time * (sp.speed * 0.7) + sp.phase) * 0.015,
        clamp(sp.y + bob + coreLagY * 0.85, 0.12, 0.54),
        sp.z + coreLagZ * 0.75
      );
      b.mesh.scale.setScalar(0.90 + Math.sin(time * sp.speed * 1.4 + sp.phase) * 0.14);
    }

    eyeGroup.position.set(0, clamp(eyeLagY, -0.07, 0.08), coreLagZ * 0.45);
    const eyeBoost = attackState === 'telegraph' ? 1 + attackProgress * 0.42 : 1;
    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(eyeBoost);
    }

    // Grounded contact shadow scales dynamically with slime jump height & horizontal squash!
    const heightScale = clamp(1.0 - py * 1.35, 0.42, 1.0);
    contactShadow.position.z = pz * 0.92;
    contactShadow.scale.set(sx * heightScale, sz * heightScale, 1);
    contactShadow.material.opacity = 0.56 * heightScale * clamp(0.88 + (sx - 1) * 0.32, 0.68, 1.05);

    squashPivot.scale.set(sx, sy, sz);
    squashPivot.position.set(0, py, pz);
    squashPivot.rotation.x = pitch;

    return { landed };
  }

  return {
    group,
    parts: { squashPivot, core, eyeGroup },
    updateAnimation,
    triggerFlash: flash.trigger,
    dispose: () => disposeObjectTree(group),
  };
}

// ============================================================================
// 5. BOSS MODEL — Crypt Warden / Bone Lord (~2.55 units tall, ~1.85x hero)
// Dark-fantasy dread lord in blackened forged iron plate armor with tarnished
// bronze bevel trim, layered spiked pauldrons, horned iron skull crown, deep
// crimson-charcoal tattered royal war mantle with golden hem trim, blazing
// furnace ribcage core & ember-orange eyes, colossal notched rune-etched
// greatsword, Furnace Cleave + Crypt Ground-Slam warning ring.
// ============================================================================
export function createBossModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Massive grounded contact shadow disc beneath the dread lord
  const contactShadow = createContactShadow(1.18, 1.10, 0.58);
  group.add(contactShadow);

  // Dark-fantasy dread lord material palette
  const armorMat = makeMat(0x1c202a, 0.48, 0.62);
  const armorDarkMat = makeMat(0x12151d, 0.56, 0.58);
  const bronzeTrimMat = makeMat(0x8a6938, 0.40, 0.70);
  const crownIronMat = makeMat(0x262b36, 0.46, 0.64);
  const boneMat = makeMat(0x63594a, 0.88, 0.05);
  const boneDarkMat = makeMat(0x463e33, 0.92, 0.04);
  const capeMat = makeMat(0x3d1418, 0.92, 0.03);
  const capeHemMat = makeMat(0x290d10, 0.94, 0.02);
  const goldHemMat = makeMat(0x9e7a34, 0.46, 0.64);
  const socketMat = makeMat(0x0a0808, 0.97, 0.0);
  const cleaverMat = makeMat(0x1c212b, 0.44, 0.68);
  const cleaverEdgeMat = makeMat(0x363f4e, 0.36, 0.74);
  const emberMat = makeGlowMat(0xff5c18);
  const emberHotMat = makeGlowMat(0xffbe4a);
  const emberHaloMat = makeGlowMat(0xff5c18, {
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bossEyeMat = makeGlowMat(0xff5c18);
  const bossEyeHaloMat = makeGlowMat(0xff5c18, {
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const runeEdgeMat = makeGlowMat(0xff6a1a);

  // Heavy articulated blackened-iron armored skeletal legs
  function buildBossLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.25, 0.92, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.44, 7), boneDarkMat);
    thigh.position.y = -0.22;
    hip.add(thigh);

    // Armored cuisse thigh plate with bronze bevel trim
    const cuisse = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.30, 0.23), armorMat);
    cuisse.position.set(side * 0.02, -0.19, 0.02);
    hip.add(cuisse);

    const cuisseTrim = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.035, 0.245), bronzeTrimMat);
    cuisseTrim.position.set(side * 0.02, -0.33, 0.02);
    hip.add(cuisseTrim);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);

    const kneePoleyn = new THREE.Mesh(new THREE.SphereGeometry(0.115, 7, 6), armorDarkMat);
    kneePoleyn.position.set(0, 0.02, 0.08);
    kneePoleyn.scale.set(1.05, 0.92, 1.0);
    knee.add(kneePoleyn);

    const kneeSpike = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.19, 5), bronzeTrimMat);
    kneeSpike.position.set(0, 0.02, 0.18);
    kneeSpike.rotation.x = Math.PI * 0.44;
    knee.add(kneeSpike);

    const greave = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.46, 0.27), armorMat);
    greave.position.y = -0.20;
    knee.add(greave);

    const greaveRidge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.045), bronzeTrimMat);
    greaveRidge.position.set(0, -0.20, 0.135);
    knee.add(greaveRidge);

    const sabaton = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.145, 0.38), armorDarkMat);
    sabaton.position.set(0, -0.41, 0.065);
    knee.add(sabaton);

    const sabatonToeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.04, 0.10), bronzeTrimMat);
    sabatonToeTrim.position.set(0, -0.43, 0.22);
    knee.add(sabatonToeTrim);
    return { hip, knee };
  }

  const leftLeg = buildBossLeg(1);
  const rightLeg = buildBossLeg(-1);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  // Hulking Blackened Iron Torso & Blazing Furnace Ribcage Core
  const torso = new THREE.Group();
  torso.position.y = 1.46;
  bodyPivot.add(torso);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.22, 0.38), armorMat);
  pelvis.position.y = -0.44;
  torso.add(pelvis);

  const waistTrim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.055, 0.40), bronzeTrimMat);
  waistTrim.position.y = -0.34;
  torso.add(waistTrim);

  const waistBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), bronzeTrimMat);
  waistBuckle.position.set(0, -0.34, 0.21);
  waistBuckle.scale.set(1.15, 1.0, 0.45);
  torso.add(waistBuckle);

  // Hanging armored fauld tasset plates over hips
  for (const side of [-1, 1]) {
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.055), armorDarkMat);
    tasset.position.set(side * 0.21, -0.57, 0.175);
    tasset.rotation.x = -0.14;
    tasset.rotation.z = -side * 0.06;
    torso.add(tasset);

    const tassetRim = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.032, 0.062), bronzeTrimMat);
    tassetRim.position.set(side * 0.21, -0.70, 0.195);
    tassetRim.rotation.x = -0.14;
    torso.add(tassetRim);
  }

  // Dark forged iron backplate & armored collar gorget
  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.76, 0.24), armorMat);
  backPlate.position.set(0, 0.06, -0.14);
  torso.add(backPlate);

  const upperChestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.42), armorMat);
  upperChestPlate.position.set(0, 0.36, 0.01);
  torso.add(upperChestPlate);

  const upperChestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.042, 0.44), bronzeTrimMat);
  upperChestTrim.position.set(0, 0.28, 0.015);
  torso.add(upperChestTrim);

  // Curved armored furnace ribcage arches wrapping around the blazing core
  for (let i = 0; i < 4; i++) {
    const rad = 0.295 - i * 0.022;
    const ribY = 0.21 - i * 0.135;
    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.036, 6, 9, Math.PI * 0.72),
        i % 2 === 0 ? armorDarkMat : boneMat
      );
      rib.position.set(side * 0.03, ribY, 0.02);
      rib.rotation.x = Math.PI * 0.5 + 0.12;
      rib.rotation.z = side > 0 ? -Math.PI * 0.36 : Math.PI * 0.64;
      rib.scale.set(1.06, 0.85, 1.0);
      torso.add(rib);

      // Bronze rivet tips flanking the open furnace chest
      const ribTip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 5, 4), bronzeTrimMat);
      ribTip.position.set(side * (0.14 - i * 0.012), ribY, 0.235 - i * 0.015);
      torso.add(ribTip);
    }
  }

  // Blazing furnace ribcage core + white-hot inner heart + additive furnace glow aura
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.21, 1), emberMat);
  chestCore.position.set(0, 0.05, 0.05);
  chestCore.userData.noShadow = true;
  chestCore.userData.noFlash = true;
  torso.add(chestCore);

  const chestCoreInner = new THREE.Mesh(new THREE.SphereGeometry(0.115, 7, 6), emberHotMat);
  chestCoreInner.position.set(0, 0.05, 0.10);
  chestCoreInner.userData.noShadow = true;
  chestCoreInner.userData.noFlash = true;
  torso.add(chestCoreInner);

  const chestCoreHalo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 7), emberHaloMat);
  chestCoreHalo.position.set(0, 0.05, 0.08);
  chestCoreHalo.userData.noShadow = true;
  chestCoreHalo.userData.noFlash = true;
  torso.add(chestCoreHalo);

  // Layered spiked pauldrons with tarnished bronze bevel trim
  for (const side of [-1, 1]) {
    const pauldronUpper = new THREE.Mesh(
      new THREE.SphereGeometry(0.30, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.62),
      armorMat
    );
    pauldronUpper.position.set(side * 0.50, 0.39, 0);
    pauldronUpper.rotation.z = -side * 0.34;
    pauldronUpper.scale.set(1.12, 0.94, 1.20);
    torso.add(pauldronUpper);

    // Lower overlapping iron pauldron tier
    const pauldronLower = new THREE.Mesh(
      new THREE.SphereGeometry(0.285, 9, 6, 0, Math.PI * 2, Math.PI * 0.22, Math.PI * 0.38),
      armorDarkMat
    );
    pauldronLower.position.set(side * 0.56, 0.29, 0);
    pauldronLower.rotation.z = -side * 0.46;
    pauldronLower.scale.set(1.08, 0.90, 1.16);
    torso.add(pauldronLower);

    // Tarnished bronze bevel trim rim on pauldron
    const pauldronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.028, 6, 12, Math.PI), bronzeTrimMat);
    pauldronTrim.position.set(side * 0.51, 0.34, 0);
    pauldronTrim.rotation.z = -side * 0.36;
    pauldronTrim.rotation.x = Math.PI * 0.5;
    torso.add(pauldronTrim);

    // Twin forged iron spikes rising aggressively from each pauldron
    const spikeMain = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.36, 5), crownIronMat);
    spikeMain.position.set(side * 0.61, 0.62, 0);
    spikeMain.rotation.z = -side * 0.42;
    torso.add(spikeMain);

    const spikeOuter = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 5), bronzeTrimMat);
    spikeOuter.position.set(side * 0.72, 0.45, 0.04);
    spikeOuter.rotation.z = -side * 0.78;
    torso.add(spikeOuter);
  }

  // Deep crimson-charcoal tattered royal war mantle with golden hem trim
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.42, -0.25);
  torso.add(capePivot);

  const capeMantle = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.11), capeMat);
  capeMantle.position.set(0, -0.04, -0.02);
  capePivot.add(capeMantle);

  for (const side of [-1, 1]) {
    const mantleClasp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), bronzeTrimMat);
    mantleClasp.position.set(side * 0.34, -0.02, 0.045);
    capePivot.add(mantleClasp);
  }

  const capeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.74, 0.068), capeMat);
  capeUpper.position.set(0, -0.38, -0.04);
  capePivot.add(capeUpper);

  // Subtle royal golden side piping on upper war mantle
  for (const side of [-1, 1]) {
    const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.72, 0.074), goldHemMat);
    sideTrim.position.set(side * 0.42, -0.38, -0.04);
    capePivot.add(sideTrim);
  }

  const capeHemPivot = new THREE.Group();
  capeHemPivot.position.set(0, -0.73, -0.04);
  capePivot.add(capeHemPivot);

  const capeLower = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.56, 0.06), capeHemMat);
  capeLower.position.set(0, -0.28, 0);
  capeHemPivot.add(capeLower);

  // Golden hem trim across the tattered lower royal war mantle
  const capeGoldHem = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.055, 0.066), goldHemMat);
  capeGoldHem.position.set(0, -0.52, 0);
  capeHemPivot.add(capeGoldHem);

  // Ragged tattered pennant tips hanging beneath the golden hem
  const tatterX = [-0.36, -0.12, 0.14, 0.37];
  const tatterH = [0.22, 0.16, 0.25, 0.18];
  for (let i = 0; i < tatterX.length; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, tatterH[i], 0.052), capeHemMat);
    strip.position.set(tatterX[i], -0.56 - tatterH[i] * 0.5, 0);
    capeHemPivot.add(strip);

    const tipGold = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.028, 0.056), goldHemMat);
    tipGold.position.set(tatterX[i], -0.56 - tatterH[i] + 0.01, 0);
    capeHemPivot.add(tipGold);
  }

  // Darkened Crypt Skull Head, Horned Iron Skull Crown & Vivid Ember-Orange Eye Sockets
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.04);
  torso.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 8), boneMat);
  skull.position.y = 0.14;
  skull.scale.set(0.95, 1.08, 1.04);
  headPivot.add(skull);

  const browPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.068, 0.11), boneDarkMat);
  browPlate.position.set(0, 0.205, 0.185);
  headPivot.add(browPlate);

  const nasalHollow = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.07, 3), socketMat);
  nasalHollow.position.set(0, 0.065, 0.232);
  nasalHollow.rotation.y = Math.PI;
  headPivot.add(nasalHollow);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.135, 0.21), boneDarkMat);
  jaw.position.set(0, -0.025, 0.085);
  headPivot.add(jaw);

  // Iron skull crown band (0x262b36) with tarnished bronze fillet & jagged crown spires
  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.262, 0.248, 0.115, 9), crownIronMat);
  crownBand.position.set(0, 0.28, 0);
  headPivot.add(crownBand);

  const crownFillet = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.022, 5, 12), bronzeTrimMat);
  crownFillet.position.set(0, 0.245, 0);
  crownFillet.rotation.x = Math.PI * 0.5;
  headPivot.add(crownFillet);

  for (let i = 0; i < 5; i++) {
    const a = -0.84 + i * 0.42;
    const isCenter = i === 2;
    const crownSpike = new THREE.Mesh(
      new THREE.ConeGeometry(isCenter ? 0.048 : 0.036, isCenter ? 0.25 : 0.17, 4),
      isCenter ? bronzeTrimMat : crownIronMat
    );
    crownSpike.position.set(Math.sin(a) * 0.24, isCenter ? 0.44 : 0.40, Math.cos(a) * 0.24);
    headPivot.add(crownSpike);
  }

  const eyeMeshes = [];
  const eyeHalos = [];
  for (const side of [-1, 1]) {
    // Sweeping curved two-segment iron crown horns
    const hornBase = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.082, 0.30, 6), crownIronMat);
    hornBase.position.set(side * 0.29, 0.36, -0.02);
    hornBase.rotation.z = -side * 0.92;
    hornBase.rotation.x = 0.18;
    headPivot.add(hornBase);

    const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.34, 6), armorDarkMat);
    hornTip.position.set(side * 0.43, 0.54, 0.05);
    hornTip.rotation.z = -side * 0.30;
    hornTip.rotation.x = 0.36;
    headPivot.add(hornTip);

    const socket = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.088, 0.07), socketMat);
    socket.position.set(side * 0.090, 0.135, 0.205);
    headPivot.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 7), bossEyeMat);
    eye.position.set(side * 0.090, 0.135, 0.248);
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
    eyeMeshes.push(eye);

    const eyeHalo = new THREE.Mesh(new THREE.SphereGeometry(0.098, 7, 6), bossEyeHaloMat);
    eyeHalo.position.set(side * 0.090, 0.135, 0.256);
    eyeHalo.userData.noShadow = true;
    eyeHalo.userData.noFlash = true;
    headPivot.add(eyeHalo);
    eyeHalos.push(eyeHalo);
  }

  // Left Arm (+X) — Articulated Shoulder + Elbow with Armored Clawed Gauntlet
  const leftArm = new THREE.Group();
  leftArm.position.set(0.48, 0.28, 0);
  torso.add(leftArm);

  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.42, 7), armorDarkMat);
  lUpper.position.set(0.04, -0.20, 0.06);
  lUpper.rotation.x = -0.35;
  leftArm.add(lUpper);

  const lElbow = new THREE.Group();
  lElbow.position.set(0.055, -0.36, 0.13);
  leftArm.add(lElbow);

  const lGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.43, 0.23), armorMat);
  lGauntlet.position.set(0.005, -0.10, 0.09);
  lGauntlet.rotation.x = -0.75;
  lElbow.add(lGauntlet);

  const lCuffTrim = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.05, 0.245), bronzeTrimMat);
  lCuffTrim.position.set(0.005, 0.02, 0.01);
  lCuffTrim.rotation.x = -0.75;
  lElbow.add(lCuffTrim);

  // Right Arm (-X) — Articulated Shoulder + Elbow with Colossal Notched Rune-Etched Greatsword
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.48, 0.28, 0);
  torso.add(rightArm);

  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.42, 7), armorDarkMat);
  rUpper.position.set(-0.04, -0.20, 0.06);
  rUpper.rotation.x = -0.35;
  rightArm.add(rUpper);

  const rElbow = new THREE.Group();
  rElbow.position.set(-0.055, -0.36, 0.13);
  rightArm.add(rElbow);

  const rGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.43, 0.23), armorMat);
  rGauntlet.position.set(-0.005, -0.10, 0.09);
  rGauntlet.rotation.x = -0.85;
  rElbow.add(rGauntlet);

  const rCuffTrim = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.05, 0.245), bronzeTrimMat);
  rCuffTrim.position.set(-0.005, 0.02, 0.01);
  rCuffTrim.rotation.x = -0.85;
  rElbow.add(rCuffTrim);

  const cleaverGroup = new THREE.Group();
  cleaverGroup.position.set(-0.005, -0.20, 0.23);
  cleaverGroup.rotation.x = Math.PI * 0.44;
  rElbow.add(cleaverGroup);

  // Heavy bronze pommel & two-handed iron-wrapped hilt
  const gsPommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.078, 0), bronzeTrimMat);
  gsPommel.position.y = -0.36;
  cleaverGroup.add(gsPommel);

  const cShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.66, 7), armorDarkMat);
  cShaft.position.y = -0.02;
  cleaverGroup.add(cShaft);

  // Sweeping winged blackened iron crossguard with bronze trim & ember jewel
  const gsGuard = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.085, 0.11), armorMat);
  gsGuard.position.y = 0.32;
  cleaverGroup.add(gsGuard);

  for (const side of [-1, 1]) {
    const guardWing = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.20, 4), bronzeTrimMat);
    guardWing.position.set(side * 0.32, 0.37, 0);
    guardWing.rotation.z = -side * 0.85;
    cleaverGroup.add(guardWing);
  }

  const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), runeEdgeMat);
  guardGem.position.set(0, 0.32, 0);
  guardGem.scale.set(1.0, 1.0, 1.45);
  guardGem.userData.noShadow = true;
  guardGem.userData.noFlash = true;
  cleaverGroup.add(guardGem);

  // Colossal dark iron notched greatsword blade
  const cBladeLower = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.056), cleaverMat);
  cBladeLower.position.set(0.01, 0.62, 0);
  cleaverGroup.add(cBladeLower);

  // Notched middle spine section creating unmistakable battle-notched silhouette
  const cBladeMid = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.18, 0.054), cleaverMat);
  cBladeMid.position.set(0.032, 0.96, 0);
  cleaverGroup.add(cBladeMid);

  const cBladeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.052), cleaverMat);
  cBladeUpper.position.set(0.01, 1.26, 0);
  cleaverGroup.add(cBladeUpper);

  // Honed outer bevel edge + ruthless greatsword point
  const cBladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.042, 1.12, 0.022), cleaverEdgeMat);
  cBladeEdge.position.set(0.155, 0.92, 0);
  cleaverGroup.add(cBladeEdge);

  const cBladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.165, 0.36, 4), cleaverEdgeMat);
  cBladeTip.position.set(0.01, 1.65, 0);
  cBladeTip.rotation.y = Math.PI * 0.25;
  cBladeTip.scale.set(1.0, 1.0, 0.24);
  cleaverGroup.add(cBladeTip);

  // Glowing molten orange rune strips inlaid down the fuller & diagonally across blade
  const runeCenterStrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 1.06, 0.066), runeEdgeMat);
  runeCenterStrip.position.set(0.015, 0.94, 0);
  runeCenterStrip.userData.noShadow = true;
  runeCenterStrip.userData.noFlash = true;
  cleaverGroup.add(runeCenterStrip);

  const runeBarY = [0.54, 0.78, 1.12, 1.36];
  for (let i = 0; i < runeBarY.length; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.068), runeEdgeMat);
    bar.position.set(0.02, runeBarY[i], 0);
    bar.rotation.z = i % 2 === 0 ? 0.38 : -0.38;
    bar.userData.noShadow = true;
    bar.userData.noFlash = true;
    cleaverGroup.add(bar);
  }

  // Heavy Furnace Cleave Slash Arc VFX
  const cleavePivot = new THREE.Group();
  cleavePivot.position.set(0, 1.28, 0.20);
  group.add(cleavePivot);

  const cleaveArc = createSlashArcMesh(1.30, 2.68, Math.PI * 0.88, 0xff9b40, 0x9c240a, 0.78);
  cleavePivot.add(cleaveArc);

  const cleaveRim = createSlashArcMesh(2.50, 2.74, Math.PI * 0.84, 0xfff0b0, 0xff7020, 0.72);
  cleaveRim.position.y = 0.02;
  cleavePivot.add(cleaveRim);

  // --- Crypt Ground-Slam Glowing Crimson-Amber Floor Warning Ring ---
  const slamRingGroup = new THREE.Group();
  slamRingGroup.position.set(0, 0.05, 0);
  slamRingGroup.visible = false;
  group.add(slamRingGroup);

  const slamFillMat = makeGlowMat(0xd42214, {
    transparent: true,
    opacity: 0.20,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const slamOuterMat = makeGlowMat(0xff601c, {
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const slamWaveMat = makeGlowMat(0xffcc52, {
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const slamFill = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), slamFillMat);
  slamFill.rotation.x = -Math.PI * 0.5;
  slamFill.renderOrder = 1;
  slamFill.userData.noShadow = true;
  slamFill.userData.noFlash = true;
  slamRingGroup.add(slamFill);

  const slamOuter = new THREE.Mesh(new THREE.RingGeometry(0.90, 1.0, 36), slamOuterMat);
  slamOuter.rotation.x = -Math.PI * 0.5;
  slamOuter.position.y = 0.01;
  slamOuter.renderOrder = 1;
  slamOuter.userData.noShadow = true;
  slamOuter.userData.noFlash = true;
  slamRingGroup.add(slamOuter);

  const slamWave = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.96, 36), slamWaveMat);
  slamWave.rotation.x = -Math.PI * 0.5;
  slamWave.position.y = 0.02;
  slamWave.renderOrder = 1;
  slamWave.userData.noShadow = true;
  slamWave.userData.noFlash = true;
  slamRingGroup.add(slamWave);

  // Spinning inner runic sigil spokes inside the ground-slam warning ring
  const slamRunePivot = new THREE.Group();
  slamRunePivot.position.y = 0.024;
  slamRingGroup.add(slamRunePivot);

  const slamRuneMat = makeGlowMat(0xff9030, {
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.88), slamRuneMat);
    spoke.rotation.x = -Math.PI * 0.5;
    spoke.rotation.z = a;
    spoke.position.set(Math.sin(a) * 0.44, 0, Math.cos(a) * 0.44);
    spoke.renderOrder = 1;
    spoke.userData.noShadow = true;
    spoke.userData.noFlash = true;
    slamRunePivot.add(spoke);
  }

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let stompPhase = 0;
  let prevStompSin = 0;
  let healthRatio = 1.0;

  const runeIdleLow = new THREE.Color(0xd94e10);
  const runeIdleHigh = new THREE.Color(0xff7820);
  const runeTmpCol = new THREE.Color();

  // Boss health is displayed cleanly in the top-center HUD; also intensifies furnace rage slightly at low HP
  function setHealthRatio(ratio) {
    if (typeof ratio === 'number' && !Number.isNaN(ratio)) {
      healthRatio = clamp(ratio, 0, 1);
    }
  }

  function updateAnimation(state, dt, time) {
    flash.update(dt);
    const safeDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
    const moving = !!state.moving;
    const attackState = state.attackState || 'none';
    const attackKind = state.attackKind || 'cleave'; // 'cleave' | 'backhand' | 'slam'
    const attackProgress = state.attackProgress ?? 0;
    const hitTimer = state.hitTimer ?? 0;
    const slamRadius = state.slamRadius ?? 2.85;

    // Pulsing blazing furnace ribcage core (intensifies with attack telegraph & low HP rage)
    const rage = 1 - healthRatio;
    const basePulse = 0.94 + Math.sin(time * (6.2 + rage * 3.0)) * 0.14 + rage * 0.12;
    const attackBoost = attackState === 'telegraph' ? 0.24 + attackProgress * 0.36 : (attackState === 'strike' ? 0.28 : 0);
    chestCore.scale.setScalar(basePulse + attackBoost);
    chestCore.rotation.y = time * 1.4;
    chestCoreInner.scale.setScalar(1.0 + attackBoost * 0.85);
    chestCoreHalo.scale.setScalar(0.95 + Math.sin(time * 7.5) * 0.12 + attackBoost * 0.7);
    emberHaloMat.opacity = clamp(0.30 + rage * 0.14 + attackBoost * 0.45, 0.25, 0.72);

    // Heavy stomping stride + step detection for dust puffs & thud
    let stomped = false;
    if (moving) {
      stompPhase += safeDt * 5.0;
      const curSin = Math.sin(stompPhase);
      if ((prevStompSin > 0 && curSin <= 0) || (prevStompSin < 0 && curSin >= 0)) {
        stomped = true;
      }
      prevStompSin = curSin;
    }

    const stride = moving ? Math.sin(stompPhase) * 0.52 : 0;
    const lKnee = moving ? Math.max(0, Math.sin(stompPhase - 0.5)) * 0.55 : 0.04;
    const rKnee = moving ? Math.max(0, Math.sin(stompPhase + Math.PI - 0.5)) * 0.55 : 0.04;

    let lHipX = stride - lKnee * 0.25;
    let lKneeX = lKnee;
    let rHipX = -stride - rKnee * 0.25;
    let rKneeX = rKnee;

    let bodyY = moving ? Math.abs(Math.sin(stompPhase)) * 0.088 : Math.sin(time * 2.0) * 0.025;
    let bodyZ = 0;
    let headPitch = 0;
    let headYaw = 0;
    let capeLift = (moving ? 0.26 : 0.09) + Math.sin(time * 2.8) * 0.06;
    let capeHemLift = (moving ? 0.18 : 0.06) + Math.sin(time * 3.6 - 0.8) * 0.08;
    let capeRoll = 0;

    bodyPivot.rotation.z = moving ? Math.cos(stompPhase) * 0.055 : 0;
    lElbow.rotation.set(0, 0, 0);
    rElbow.rotation.set(0, 0, 0);
    cleaverGroup.rotation.set(Math.PI * 0.44, 0, 0);
    cleavePivot.scale.set(1, 1, 1);
    cleavePivot.rotation.set(0, 0, 0);

    cleaveArc.visible = false;
    cleaveRim.visible = false;
    slamRingGroup.visible = false;
    let eyeScale = 1.0;
    let eyeHaloOpacity = 0.44 + Math.sin(time * 5.4) * 0.08;

    if (attackState === 'telegraph') {
      const u = clamp(attackProgress, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2.2);
      eyeScale = 1.0 + 0.60 * ease;
      eyeHaloOpacity = 0.55 + 0.38 * ease;

      if (attackKind === 'slam') {
        // CATACLYSMIC CRYPT GROUND-SLAM TELEGRAPH: deep crouch + two-handed overhead greatsword hoist + spinning runic ring
        bodyY = -0.14 * ease;
        bodyZ = -0.12 * ease;
        lHipX = -0.40 * ease;
        lKneeX = 0.64 * ease;
        rHipX = -0.34 * ease;
        rKneeX = 0.58 * ease;
        torso.rotation.set(-0.34 * ease, -0.14 * ease, 0);
        headPitch = -0.32 * ease; // Horned skull tilted back roaring!
        rightArm.rotation.set(-2.68 * ease, -0.14 * ease, -0.12 * ease);
        rElbow.rotation.set(-0.62 * ease, 0, 0);
        leftArm.rotation.set(-2.45 * ease, 0.22 * ease, 0.18 * ease);
        lElbow.rotation.set(-0.68 * ease, 0, 0);
        cleaverGroup.rotation.set(Math.PI * (0.44 - 0.24 * ease), 0, 0);
        capeLift = 0.36 * ease + Math.sin(time * 24) * 0.05;
        capeHemLift = 0.28 * ease;

        runeEdgeMat.color.setHex(Math.sin(time * 42) > 0 ? 0xfff4a8 : 0xff5a18);
        bossEyeMat.color.setHex(0xffc248);

        slamRingGroup.visible = true;
        const pulse = 0.85 + 0.15 * Math.sin(time * 34);
        slamOuter.scale.setScalar(slamRadius);
        slamFill.scale.setScalar(slamRadius * (0.28 + 0.72 * ease));
        slamWave.scale.setScalar(slamRadius * Math.max(0.15, u));
        slamRunePivot.scale.setScalar(slamRadius * (0.35 + 0.65 * ease));
        slamRunePivot.rotation.y = time * (2.2 + u * 4.5);
        slamRuneMat.opacity = (0.28 + 0.50 * u) * pulse;
        slamFillMat.opacity = (0.14 + 0.24 * u) * pulse;
        slamOuterMat.opacity = (0.55 + 0.38 * u) * pulse;
        slamWaveMat.opacity = (0.85 - 0.18 * u) * pulse;
        slamOuterMat.color.setHex(u > 0.72 ? 0xffaa38 : 0xff4818);
      } else if (attackKind === 'backhand') {
        // REVERSE MOLTEN SWEEP TELEGRAPH: coils low across left hip for rising backhand uppercut
        bodyY = -0.12 * ease;
        bodyZ = -0.08 * ease;
        lHipX = 0.24 * ease;
        lKneeX = 0.44 * ease;
        rHipX = -0.44 * ease;
        rKneeX = 0.66 * ease;
        torso.rotation.set(0.16 * ease, 0.90 * ease, 0.14 * ease);
        headYaw = -0.62 * ease;
        rightArm.rotation.set(-0.34 * ease, 1.08 * ease, 0.36 * ease);
        rElbow.rotation.set(-0.82 * ease, 0, 0);
        leftArm.rotation.set(-0.72 * ease, 0.44 * ease, 0.28 * ease);
        lElbow.rotation.set(-0.48 * ease, 0, 0);
        cleaverGroup.rotation.set(Math.PI * 0.56, 0, -0.34 * ease);
        capeRoll = -0.36 * ease;
        runeEdgeMat.color.setHex(Math.sin(time * 38) > 0 ? 0xffee9c : 0xff6a1a);
        bossEyeMat.color.setHex(0xff9c30);
      } else {
        // FURNACE CLEAVE TELEGRAPH: plants front sabaton, coils wide right with blazing molten runes
        bodyY = -0.09 * ease;
        bodyZ = -0.10 * ease;
        lHipX = -0.44 * ease;
        lKneeX = 0.62 * ease;
        rHipX = 0.28 * ease;
        rKneeX = 0.42 * ease;
        torso.rotation.set(-0.22 * ease, -0.94 * ease, -0.12 * ease);
        headYaw = 0.64 * ease;
        rightArm.rotation.set(-1.92 * ease, -0.58 * ease, -0.70 * ease);
        rElbow.rotation.set(-0.78 * ease, 0, -0.16 * ease);
        leftArm.rotation.set(-0.78 * ease, -0.34 * ease, 0.22 * ease);
        lElbow.rotation.set(-0.44 * ease, 0, 0);
        cleaverGroup.rotation.set(Math.PI * 0.38, 0, -0.22 * ease);
        capeRoll = 0.38 * ease;

        runeEdgeMat.color.setHex(Math.sin(time * 38) > 0 ? 0xffee9c : 0xff6a1a);
        bossEyeMat.color.setHex(0xff9428);
      }
    } else if (attackState === 'strike') {
      const u = clamp(attackProgress, 0, 1);
      const snap = 1 - Math.pow(1 - clamp(u / 0.52, 0, 1), 3.4);
      const recov = u > 0.74 ? (u - 0.74) / 0.26 : 0;
      const hold = 1 - recov * 0.48;
      eyeScale = 1.38 - 0.32 * u;
      eyeHaloOpacity = 0.84 * (1 - u * 0.45);

      if (attackKind === 'slam') {
        // CATACLYSMIC GROUND-SLAM: vaulting plunge -> blade buried in molten flagstones -> heavy wrench pull-up!
        if (u < 0.28) {
          const p = u / 0.28;
          const plunge = p * p;
          const hop = Math.sin(p * Math.PI);
          bodyY = -0.14 * (1 - p) + 0.26 * hop - 0.22 * plunge;
          bodyZ = -0.12 + 0.38 * p;
          torso.rotation.set(-0.34 + 0.96 * plunge, -0.14 + 0.22 * plunge, 0);
          headPitch = -0.32 + 0.54 * plunge;
          rightArm.rotation.set(-2.68 + 3.68 * plunge, -0.14 + 0.26 * plunge, -0.12 * (1 - plunge));
          rElbow.rotation.set(-0.62 + 0.84 * plunge, 0, 0);
          leftArm.rotation.set(-2.45 + 3.05 * plunge, 0.22 * (1 - plunge), 0.18 * (1 - plunge));
          lElbow.rotation.set(-0.68 + 0.82 * plunge, 0, 0);
          cleaverGroup.rotation.set(Math.PI * (0.20 + 0.48 * plunge), 0, 0);
          lHipX = -0.40 - 0.24 * plunge;
          lKneeX = 0.64 + 0.18 * plunge;
          rHipX = -0.34 + 0.72 * plunge;
          rKneeX = 0.58 - 0.24 * plunge;
          capeLift = 0.85 * hop + 0.48 * plunge;
          capeHemLift = 0.72 * hop + 0.38 * plunge;
        } else if (u < 0.72) {
          // Embedded-blade seismic impact hold!
          const hp = (u - 0.28) / 0.44;
          const tremor = Math.sin(time * 55) * 0.018 * (1 - hp);
          bodyY = -0.22 + tremor;
          bodyZ = 0.26;
          torso.rotation.set(0.62 + tremor * 1.5, 0.08, 0);
          headPitch = 0.22;
          rightArm.rotation.set(1.00, 0.12, 0);
          rElbow.rotation.set(0.22, 0, 0);
          leftArm.rotation.set(0.60, 0, 0);
          lElbow.rotation.set(0.14, 0, 0);
          cleaverGroup.rotation.set(Math.PI * 0.68, 0, 0);
          lHipX = -0.64;
          lKneeX = 0.82;
          rHipX = 0.38;
          rKneeX = 0.34;
          capeLift = 0.56 * (1 - hp * 0.55);
          capeHemLift = 0.48 * (1 - hp * 0.55);
        } else {
          // Heavy wrench recovery hauling greatsword out of cracked stone
          const rp = (u - 0.72) / 0.28;
          const ease = 1 - (rp * rp * (3 - 2 * rp));
          bodyY = -0.22 * ease;
          bodyZ = 0.26 * ease;
          torso.rotation.set(0.62 * ease, 0.08 * ease, 0);
          headPitch = 0.22 * ease;
          rightArm.rotation.set(1.00 * ease, 0.12 * ease, -0.12 * (1 - ease));
          rElbow.rotation.set(0.22 * ease, 0, 0);
          leftArm.rotation.set(0.60 * ease, 0, 0.06 * (1 - ease));
          lElbow.rotation.set(0.14 * ease, 0, 0);
          cleaverGroup.rotation.set(Math.PI * (0.44 + 0.24 * ease), 0, 0);
          lHipX = -0.64 * ease;
          lKneeX = 0.82 * ease;
          rHipX = 0.38 * ease;
          rKneeX = 0.34 * ease;
        }
        runeEdgeMat.color.setHex(0xffe888);
        bossEyeMat.color.setHex(0xffd060);

        if (u < 0.72) {
          const fade = 1 - u / 0.72;
          slamRingGroup.visible = true;
          slamOuter.scale.setScalar(slamRadius * (1 + u * 0.18));
          slamFill.scale.setScalar(slamRadius);
          slamWave.scale.setScalar(slamRadius * (0.95 + u * 0.38));
          slamRunePivot.scale.setScalar(slamRadius * (1 + u * 0.10));
          slamRunePivot.rotation.y = time * 5.0;
          slamRuneMat.opacity = 0.78 * fade;
          slamFillMat.opacity = 0.38 * fade * fade;
          slamOuterMat.opacity = 0.95 * fade;
          slamWaveMat.opacity = 0.90 * fade;
          slamOuterMat.color.setHex(0xffe07a);
        }
      } else if (attackKind === 'backhand') {
        // REVERSE MOLTEN SWEEP STRIKE: explosive low-to-high backhand greatsword uppercut!
        bodyY = (-0.12 * (1 - snap) + 0.10 * Math.sin(clamp(u / 0.65, 0, 1) * Math.PI)) * hold;
        bodyZ = (-0.08 + 0.34 * snap) * hold;
        lHipX = (0.24 + 0.34 * snap) * hold;
        lKneeX = (0.44 - 0.18 * snap) * hold;
        rHipX = (-0.44 - 0.22 * snap) * hold;
        rKneeX = (0.66 - 0.12 * snap) * hold;
        torso.rotation.set((0.16 - 0.34 * snap) * hold, (0.90 - 1.98 * snap) * hold, (0.14 - 0.32 * snap) * hold);
        headYaw = -torso.rotation.y * 0.62;
        rightArm.rotation.set((-0.34 - 1.24 * snap) * hold, (1.08 - 2.48 * snap) * hold, (0.36 - 1.12 * snap) * hold);
        rElbow.rotation.set((-0.82 + 1.02 * snap) * hold, 0, 0);
        leftArm.rotation.set((-0.72 + 1.16 * snap) * hold, (0.44 - 0.96 * snap) * hold, 0.28 * hold);
        lElbow.rotation.set(-0.48 * (1 - snap), 0, 0);
        cleaverGroup.rotation.set(Math.PI * (0.56 + 0.08 * snap * hold), 0, (-0.34 + 0.74 * snap) * hold);
        capeLift = 0.54 * Math.sin(u * Math.PI) + 0.18;
        capeRoll = 0.56 * snap * hold;
        runeEdgeMat.color.setHex(0xffe078);
        bossEyeMat.color.setHex(0xffaa38);

        if (u < 0.72) {
          const su = u / 0.72;
          const arcEase = 1 - Math.pow(1 - su, 2.4);
          const alpha = Math.pow(Math.sin(su * Math.PI), 0.72);
          cleaveArc.visible = true;
          cleaveRim.visible = true;
          cleaveArc.material.opacity = alpha * 0.90;
          cleaveRim.material.opacity = alpha * 0.86;
          cleavePivot.scale.set(-1, 1, 1);
          cleavePivot.rotation.set(0.24 - arcEase * 0.42, 0.96 - arcEase * 2.04, 0.34 - arcEase * 0.46);
        }
      } else {
        // FURNACE CLEAVE STRIKE: titanic forehand horizontal-diagonal molten sweep!
        bodyY = (-0.09 * (1 - snap) + 0.07 * Math.sin(clamp(u / 0.65, 0, 1) * Math.PI)) * hold;
        bodyZ = (-0.10 + 0.36 * snap) * hold;
        lHipX = (-0.44 - 0.24 * snap) * hold;
        lKneeX = (0.62 + 0.12 * snap) * hold;
        rHipX = (0.28 + 0.40 * snap) * hold;
        rKneeX = (0.42 - 0.18 * snap) * hold;
        torso.rotation.set((-0.22 + 0.56 * snap) * hold, (-0.94 + 2.08 * snap) * hold, (-0.12 + 0.30 * snap) * hold);
        headYaw = -torso.rotation.y * 0.62;
        rightArm.rotation.set((-1.92 + 2.68 * snap) * hold, (-0.58 + 2.02 * snap) * hold, (-0.70 + 0.96 * snap) * hold);
        rElbow.rotation.set((-0.78 + 0.98 * snap) * hold, 0, 0.18 * snap * hold);
        leftArm.rotation.set((-0.78 + 1.22 * snap) * hold, (-0.34 + 0.92 * snap) * hold, 0.22 * hold);
        lElbow.rotation.set(-0.44 * (1 - snap), 0, 0);
        cleaverGroup.rotation.set(Math.PI * (0.38 + 0.22 * snap * hold), 0, (-0.22 + 0.58 * snap) * hold);
        capeLift = 0.56 * Math.sin(u * Math.PI) + 0.18;
        capeRoll = -0.58 * snap * hold;
        runeEdgeMat.color.setHex(0xffd468);
        bossEyeMat.color.setHex(0xff9c30);

        if (u < 0.72) {
          const su = u / 0.72;
          const arcEase = 1 - Math.pow(1 - su, 2.4);
          const alpha = Math.pow(Math.sin(su * Math.PI), 0.72);
          cleaveArc.visible = true;
          cleaveRim.visible = true;
          cleaveArc.material.opacity = alpha * 0.90;
          cleaveRim.material.opacity = alpha * 0.86;
          cleavePivot.scale.set(1, 1, 1);
          cleavePivot.rotation.set(-0.18 + arcEase * 0.36, -0.96 + arcEase * 2.04, -0.26 + arcEase * 0.42);
        }
      }
    } else {
      torso.rotation.set(moving ? 0.09 : 0.03, moving ? Math.sin(stompPhase) * 0.12 : 0, 0);
      rightArm.rotation.set(moving ? stride * 0.38 : -0.10, 0, -0.12);
      leftArm.rotation.set(moving ? -stride * 0.38 : 0, 0, 0.06);
      const idleRunePulse = Math.sin(time * 4.4) * 0.5 + 0.5;
      runeTmpCol.copy(runeIdleLow).lerp(runeIdleHigh, idleRunePulse);
      runeEdgeMat.color.copy(runeTmpCol);
      bossEyeMat.color.setHex(0xff5c18);
    }

    leftLeg.hip.rotation.x = lHipX;
    leftLeg.knee.rotation.x = lKneeX;
    rightLeg.hip.rotation.x = rHipX;
    rightLeg.knee.rotation.x = rKneeX;

    capePivot.rotation.set(capeLift, 0, capeRoll);
    capeHemPivot.rotation.set(capeHemLift, 0, capeRoll * 0.75);
    headPivot.rotation.set(headPitch, headYaw, 0);

    bossEyeHaloMat.opacity = eyeHaloOpacity;
    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(eyeScale);
      eyeHalos[i].scale.setScalar(0.95 + (eyeScale - 1.0) * 1.1);
    }

    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.18, 0, 1);
      torso.rotation.x -= 0.24 * h;
      bodyZ -= 0.08 * h;
    }

    const shScale = clamp(1.0 - bodyY * 0.35, 0.88, 1.15);
    contactShadow.position.z = bodyZ * 0.75;
    contactShadow.scale.set(shScale, shScale, 1);
    bodyPivot.position.set(0, bodyY, bodyZ);

    return { stomped };
  }

  return {
    group,
    parts: { bodyPivot, torso, headPivot, leftArm, lElbow, rightArm, rElbow, capePivot, capeHemPivot, slamRingGroup },
    updateAnimation,
    setHealthRatio,
    triggerFlash: flash.trigger,
    dispose: () => disposeObjectTree(group),
  };
}

export function createMonsterModel(type) {
  const t = String(type || 'skeleton').toLowerCase();
  if (t === 'rat' || t === 'giant_rat' || t === 'giantrat') return createRatModel();
  if (t === 'slime' || t === 'ooze') return createSlimeModel();
  if (t === 'boss' || t === 'crypt_warden' || t === 'bone_lord' || t === 'warden') return createBossModel();
  return createSkeletonModel();
}
