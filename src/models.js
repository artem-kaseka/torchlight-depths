const THREE = globalThis.THREE;

// ============================================================================
// TORCHLIGHT DEPTHS — Procedural 3D Character & Monster Models
// Matte, gritty dark-fantasy miniatures with articulated animations,
// 3-segment flowing cloak, 3-hit sword combos, expressive monster telegraphs,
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
          if (m.map) m.map.dispose();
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
// Hooded weathered charcoal cloak (3 cascading hinged cape segments), dark
// forged iron plate, articulated legs with knee lift, burning wooden torch
// held high in left hand (+X) with delayed sway & velocity-tilted flames,
// steel sword in right (-X) with 3-hit combo animations & potion vial + rings.
// ============================================================================
export function createHeroModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Materials
  const cloakMat = makeMat(0x232a36, 0.92, 0.04);
  const cloakMidMat = makeMat(0x1e2430, 0.93, 0.04);
  const cloakDarkMat = makeMat(0x161b24, 0.94, 0.03);
  const ironMat = makeMat(0x38414e, 0.62, 0.45);
  const ironDarkMat = makeMat(0x252b35, 0.68, 0.42);
  const leatherMat = makeMat(0x2d1f16, 0.88, 0.05);
  const leatherDarkMat = makeMat(0x1f150f, 0.90, 0.04);
  const bronzeMat = makeMat(0x6e5432, 0.58, 0.48);
  const skinMat = makeMat(0x7c614c, 0.88, 0.02);
  const steelMat = makeMat(0x7d8794, 0.44, 0.62);
  const woodMat = makeMat(0x452d1c, 0.91, 0.04);
  const coalMat = makeMat(0x2a1810, 0.95, 0.02, { emissive: 0x6b2008, emissiveIntensity: 0.9 });
  const potionMat = makeMat(0xb82238, 0.34, 0.10, { emissive: 0x801022, emissiveIntensity: 1.05 });
  const potionGlowMat = makeGlowMat(0xff526c, { transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
  const glassNeckMat = makeMat(0x8fa4b8, 0.25, 0.15, { transparent: true, opacity: 0.78 });

  // --- Articulated Legs (hip -> thigh -> kneePivot -> boot + foot, feet at y = 0) ---
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.13, 0.47, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.23, 7), cloakDarkMat);
    thigh.position.y = -0.11;
    hip.add(thigh);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 5), ironDarkMat);
    kneeCap.position.set(0, -0.22, 0.015);
    hip.add(kneeCap);

    const knee = new THREE.Group();
    knee.position.set(0, -0.22, 0);
    hip.add(knee);

    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.076, 0.06, 7), leatherDarkMat);
    bootCuff.position.y = -0.02;
    knee.add(bootCuff);

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.067, 0.22, 7), leatherMat);
    boot.position.y = -0.13;
    knee.add(boot);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.21), leatherDarkMat);
    foot.position.set(0, -0.21, 0.045);
    knee.add(foot);

    return { hip, knee };
  }

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  // --- Torso, Breastplate, Belt & Pauldrons ---
  const torso = new THREE.Group();
  torso.position.y = 0.76;
  bodyPivot.add(torso);

  const tunicCore = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.50, 8), cloakDarkMat);
  torso.add(tunicCore);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.27), ironMat);
  chestPlate.position.set(0, 0.05, 0.015);
  torso.add(chestPlate);

  const chestRidge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.06), ironDarkMat);
  chestRidge.position.set(0, 0.07, 0.14);
  torso.add(chestRidge);

  const gorget = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.20, 0.09, 8), ironDarkMat);
  gorget.position.set(0, 0.25, 0);
  torso.add(gorget);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.09, 0.29), leatherMat);
  belt.position.set(0, -0.15, 0);
  torso.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.04), bronzeMat);
  buckle.position.set(0, -0.15, 0.15);
  torso.add(buckle);

  const hipFlask = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), potionMat);
  hipFlask.position.set(-0.20, -0.19, 0.07);
  torso.add(hipFlask);

  const tassetFront = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.17, 0.04), cloakMat);
  tassetFront.position.set(0, -0.26, 0.13);
  tassetFront.rotation.x = -0.14;
  torso.add(tassetFront);

  // Pauldrons
  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), ironMat);
    pauldron.position.set(side * 0.25, 0.21, 0);
    pauldron.rotation.z = -side * 0.35;
    pauldron.scale.set(1.05, 0.9, 1.15);
    torso.add(pauldron);

    const pauldronRim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 5, 10, Math.PI), ironDarkMat);
    pauldronRim.position.set(side * 0.25, 0.18, 0);
    pauldronRim.rotation.z = -side * 0.35;
    pauldronRim.rotation.x = Math.PI * 0.5;
    torso.add(pauldronRim);
  }

  // --- Dynamic 3-Segment Hinged Flowing Cloak ---
  const cloakPivot = new THREE.Group();
  cloakPivot.position.set(0, 0.25, -0.12);
  torso.add(cloakPivot);

  const cloakUpper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.33, 0.052), cloakMat);
  cloakUpper.position.set(0, -0.16, -0.025);
  cloakPivot.add(cloakUpper);

  // Mantle clasp strip across shoulders
  const cloakMantle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.065), cloakDarkMat);
  cloakMantle.position.set(0, -0.02, -0.02);
  cloakPivot.add(cloakMantle);

  const cloakMidPivot = new THREE.Group();
  cloakMidPivot.position.set(0, -0.31, -0.025);
  cloakPivot.add(cloakMidPivot);

  const cloakMid = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.31, 0.048), cloakMidMat);
  cloakMid.position.set(0, -0.15, 0);
  cloakMidPivot.add(cloakMid);

  const cloakHemPivot = new THREE.Group();
  cloakHemPivot.position.set(0, -0.29, 0);
  cloakMidPivot.add(cloakHemPivot);

  const cloakHem = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.26, 0.044), cloakDarkMat);
  cloakHem.position.set(0, -0.12, 0);
  cloakHemPivot.add(cloakHem);

  // --- Head & Pointed Adventurer Hood ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.37, 0.01);
  torso.add(headPivot);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.125, 8, 7), skinMat);
  face.position.set(0, 0.04, 0.03);
  headPivot.add(face);

  const shadowFace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), cloakDarkMat);
  shadowFace.position.set(0, 0.075, 0.115);
  headPivot.add(shadowFace);

  const heroEyeMat = makeGlowMat(0xd9e3f0);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.015), heroEyeMat);
    eye.position.set(side * 0.042, 0.055, 0.145);
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
  }

  const hoodDome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 9, 8), cloakMat);
  hoodDome.position.set(0, 0.07, -0.01);
  hoodDome.scale.set(1.02, 1.08, 1.12);
  headPivot.add(hoodDome);

  const hoodBrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.14), cloakMat);
  hoodBrim.position.set(0, 0.15, 0.10);
  hoodBrim.rotation.x = 0.28;
  headPivot.add(hoodBrim);

  const hoodTail = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.30, 7), cloakMat);
  hoodTail.position.set(0, 0.07, -0.20);
  hoodTail.rotation.x = -1.25;
  headPivot.add(hoodTail);

  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.25, 0.12, 8), cloakMat);
  cowl.position.set(0, -0.07, -0.01);
  headPivot.add(cowl);

  // --- Left Arm (+X): Held-High Burning Wooden Torch ---
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.27, 0.20, 0.02);
  torso.add(leftArmPivot);

  const lUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.24, 7), cloakMat);
  lUpperArm.position.set(0.02, -0.08, 0.05);
  lUpperArm.rotation.x = -0.55;
  leftArmPivot.add(lUpperArm);

  const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.24, 7), ironDarkMat);
  lForearm.position.set(0.04, -0.04, 0.21);
  lForearm.rotation.x = -1.35;
  leftArmPivot.add(lForearm);

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), leatherMat);
  lHand.position.set(0.045, 0.03, 0.33);
  leftArmPivot.add(lHand);

  const torchGroup = new THREE.Group();
  torchGroup.position.set(0.05, 0.04, 0.35);
  torchGroup.rotation.x = 0.18;
  leftArmPivot.add(torchGroup);

  const torchStick = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.56, 7), woodMat);
  torchStick.position.y = 0.18;
  torchGroup.add(torchStick);

  const torchBasket = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.038, 0.11, 7), ironDarkMat);
  torchBasket.position.y = 0.45;
  torchGroup.add(torchBasket);

  const torchCoal = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), coalMat);
  torchCoal.position.y = 0.51;
  torchCoal.userData.noFlash = true;
  torchGroup.add(torchCoal);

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

  // --- Right Arm (-X): Steel Sword & Detailed Glowing Crimson Potion Vial ---
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.27, 0.20, 0.02);
  torso.add(rightArmPivot);

  const rUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.24, 7), cloakMat);
  rUpperArm.position.set(-0.02, -0.10, 0.03);
  rUpperArm.rotation.x = -0.3;
  rightArmPivot.add(rUpperArm);

  const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.24, 7), ironDarkMat);
  rForearm.position.set(-0.03, -0.18, 0.16);
  rForearm.rotation.x = -1.15;
  rightArmPivot.add(rForearm);

  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), leatherMat);
  rHand.position.set(-0.03, -0.15, 0.29);
  rightArmPivot.add(rHand);

  // Steel Broadsword
  const swordGroup = new THREE.Group();
  swordGroup.position.set(-0.03, -0.15, 0.30);
  swordGroup.rotation.x = Math.PI * 0.42;
  rightArmPivot.add(swordGroup);

  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), bronzeMat);
  pommel.position.y = -0.14;
  swordGroup.add(pommel);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.17, 6), leatherDarkMat);
  grip.position.y = -0.05;
  swordGroup.add(grip);

  const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), ironDarkMat);
  crossguard.position.y = 0.04;
  swordGroup.add(crossguard);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.78, 0.022), steelMat);
  blade.position.y = 0.44;
  swordGroup.add(blade);

  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.18, 4), steelMat);
  bladeTip.position.y = 0.91;
  bladeTip.rotation.y = Math.PI * 0.25;
  bladeTip.scale.set(1.0, 1.0, 0.32);
  swordGroup.add(bladeTip);

  // Detailed Glowing Crimson Potion Vial (shown in right hand during heal)
  const drinkPotionGroup = new THREE.Group();
  drinkPotionGroup.position.set(-0.03, -0.11, 0.31);
  drinkPotionGroup.visible = false;
  rightArmPivot.add(drinkPotionGroup);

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

  // --- Sleek Translucent Crescent Sword Slash-Arc VFX (Standard + Heavy Combo 3) ---
  const slashPivot = new THREE.Group();
  slashPivot.position.set(0, 0.84, 0.08);
  group.add(slashPivot);

  const slashArc = createSlashArcMesh(1.24, 1.98, Math.PI * 0.74, 0xffe6b0, 0xffc878, 0.64);
  slashPivot.add(slashArc);

  const slashEdge = createSlashArcMesh(1.86, 2.04, Math.PI * 0.70, 0xfff3d0, 0xffb356, 0.58);
  slashEdge.position.y = 0.02;
  slashPivot.add(slashEdge);

  // Wider brighter amber-steel crescent for Heavy Overhead Cleave (Combo Step 2)
  const heavySlashPivot = new THREE.Group();
  heavySlashPivot.position.set(0, 0.96, 0.14);
  group.add(heavySlashPivot);

  const heavySlashArc = createSlashArcMesh(1.12, 2.34, Math.PI * 0.88, 0xfff2c2, 0xffa430, 0.82);
  heavySlashPivot.add(heavySlashArc);

  const heavySlashEdge = createSlashArcMesh(2.14, 2.40, Math.PI * 0.84, 0xffffff, 0xffc452, 0.78);
  heavySlashEdge.position.y = 0.02;
  heavySlashPivot.add(heavySlashEdge);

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
    const comboStep = state.comboStep ?? 0; // 0 = forehand, 1 = backhand, 2 = heavy overhead cleave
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
    flamePivot.rotation.x = clamp(-0.24 * torchLagFwd + (f3 - 0.5) * 0.14, -0.52, 0.25);
    flamePivot.rotation.z = clamp(torchLagSide * 0.72 + (f1 - 0.5) * 0.18, -0.48, 0.48);

    flameOuter.scale.set(0.90 + f2 * 0.20, 0.84 + f1 * 0.34 + torchLagFwd * 0.12, 0.90 + f3 * 0.20);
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

    leftLeg.hip.rotation.x = stride - lKneeBend * 0.32;
    leftLeg.knee.rotation.x = lKneeBend;
    rightLeg.hip.rotation.x = -stride - rKneeBend * 0.32;
    rightLeg.knee.rotation.x = rKneeBend;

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

    // Right arm & Sword default pose
    let rArmX = moving ? stride * 0.44 : Math.sin(time * 2.0 + 1.0) * 0.045;
    let rArmY = 0;
    let rArmZ = -0.10;
    let swordRotX = Math.PI * 0.42;
    let swordRotZ = 0;

    // 4. 3-Hit Combo Sword Animations
    slashArc.visible = false;
    slashEdge.visible = false;
    heavySlashArc.visible = false;
    heavySlashEdge.visible = false;

    if (swingProgress >= 0 && swingProgress <= 1) {
      if (comboStep === 2) {
        // COMBO 3: HEAVY OVERHEAD CLEAVE (dramatic windup -> crushing vertical-diagonal cleave)
        if (swingProgress < 0.28) {
          const u = swingProgress / 0.28;
          const ease = u * (2 - u);
          bodyY -= 0.055 * ease; // Anticipation crouch dip
          torsoPitch = -0.22 * ease;
          torsoYaw = -0.34 * ease;
          torsoRoll = -0.10 * ease;
          rArmX = -2.42 * ease;
          rArmY = -0.28 * ease;
          rArmZ = -0.32 * ease;
          lArmX -= 0.35 * ease; // Off-hand balances overhead lift
          swordRotX = Math.PI * (0.42 - 0.18 * ease);
        } else if (swingProgress < 0.62) {
          const u = (swingProgress - 0.28) / 0.34;
          const ease = 1 - Math.pow(1 - u, 3);
          bodyY += Math.sin(u * Math.PI) * 0.065; // Springy lunge into slam
          bodyZ += 0.10 * Math.sin(u * Math.PI);
          torsoPitch = -0.22 + 0.58 * ease;
          torsoYaw = -0.34 + 0.92 * ease;
          torsoRoll = -0.10 + 0.22 * ease;
          rArmX = -2.42 + 3.25 * ease;
          rArmY = -0.28 + 0.72 * ease;
          rArmZ = -0.32 + 0.18 * ease;
          lArmX += 0.28 * ease;
          swordRotX = Math.PI * (0.24 + 0.44 * ease);
          swordRotZ = 0.16 * ease;
        } else {
          const u = (swingProgress - 0.62) / 0.38;
          const ease = 1 - u;
          torsoPitch = 0.36 * ease;
          torsoYaw = 0.58 * ease;
          torsoRoll = 0.12 * ease;
          rArmX = 0.83 * ease;
          rArmY = 0.44 * ease;
          rArmZ = -0.10 - 0.04 * ease;
          swordRotX = Math.PI * (0.42 + 0.26 * ease);
          swordRotZ = 0.16 * ease;
        }

        // Brighter wider amber-steel diagonal-overhead cleave arc
        if (swingProgress >= 0.25 && swingProgress <= 0.72) {
          const u = (swingProgress - 0.25) / 0.47;
          const alpha = Math.sin(u * Math.PI);
          heavySlashArc.visible = true;
          heavySlashEdge.visible = true;
          heavySlashArc.material.opacity = alpha * 0.86;
          heavySlashEdge.material.opacity = alpha * 0.82;
          // Tilted dramatically into an overhead-to-diagonal cleave plane
          heavySlashPivot.scale.set(1.06, 1.06, 1.06);
          heavySlashPivot.rotation.set(-0.34 + u * 0.58, -0.78 + u * 1.66, 0.88 - u * 0.30);
        }
      } else if (comboStep === 1) {
        // COMBO 2: BACKHAND RETURN SLASH (snappy reverse diagonal arc with torso counter-twist)
        const dir = -1;
        if (swingProgress < 0.16) {
          const u = swingProgress / 0.16;
          torsoYaw = -dir * 0.62 * u;
          torsoPitch = 0.12 * u;
          rArmY = -dir * 1.15 * u;
          rArmX = -0.36 * u;
          rArmZ = -0.25 * u;
          swordRotX = Math.PI * 0.50;
          swordRotZ = -0.28 * u;
        } else if (swingProgress < 0.56) {
          const u = (swingProgress - 0.16) / 0.40;
          const ease = 1 - Math.pow(1 - u, 3);
          torsoYaw = dir * (-0.62 + 1.44 * ease);
          torsoPitch = 0.12 - 0.06 * ease;
          torsoRoll = -0.14 * Math.sin(u * Math.PI);
          rArmY = dir * (-1.15 + 2.45 * ease);
          rArmX = -0.36 - 0.34 * ease;
          rArmZ = -0.25 - 0.58 * ease;
          lArmY -= 0.28 * ease;
          swordRotX = Math.PI * 0.58;
          swordRotZ = -0.28 + 0.52 * ease;
        } else {
          const u = (swingProgress - 0.56) / 0.44;
          const ease = 1 - u;
          torsoYaw = dir * 0.82 * ease;
          rArmY = dir * 1.30 * ease;
          rArmX = -0.70 * ease;
          rArmZ = -0.10 - 0.73 * ease;
          swordRotX = Math.PI * (0.42 + 0.16 * ease);
          swordRotZ = 0.24 * ease;
        }

        if (swingProgress >= 0.14 && swingProgress <= 0.65) {
          const u = (swingProgress - 0.14) / 0.51;
          const alpha = Math.sin(u * Math.PI);
          slashArc.visible = true;
          slashEdge.visible = true;
          slashArc.material.opacity = alpha * 0.68;
          slashEdge.material.opacity = alpha * 0.62;
          slashPivot.scale.set(-1, 1, 1);
          slashPivot.rotation.set(0.14, 0.98 - u * 1.96, 0.34 - u * 0.30);
        }
      } else {
        // COMBO 1: FOREHAND HORIZONTAL SWEEP (fast crisp right-to-left crescent arc)
        const dir = swingDir >= 0 ? 1 : -1;
        if (swingProgress < 0.17) {
          const u = swingProgress / 0.17;
          torsoYaw = -dir * 0.56 * u;
          rArmY = -dir * 1.02 * u;
          rArmX = -0.45 * u;
          rArmZ = -0.48 * u;
          swordRotX = Math.PI * 0.48;
        } else if (swingProgress < 0.56) {
          const u = (swingProgress - 0.17) / 0.39;
          const ease = 1 - Math.pow(1 - u, 3);
          torsoYaw = dir * (-0.56 + 1.34 * ease);
          torsoPitch = 0.10 * Math.sin(u * Math.PI);
          rArmY = dir * (-1.02 + 2.28 * ease);
          rArmX = -0.58;
          rArmZ = -0.74;
          lArmY += 0.20 * ease;
          swordRotX = Math.PI * 0.54;
          swordRotZ = dir * 0.24;
        } else {
          const u = (swingProgress - 0.56) / 0.44;
          const ease = 1 - u;
          torsoYaw = dir * 0.78 * ease;
          rArmY = dir * 1.26 * ease;
          rArmX = -0.58 * ease;
          rArmZ = -0.10 - 0.64 * ease;
          swordRotX = Math.PI * (0.42 + 0.12 * ease);
          swordRotZ = dir * 0.24 * ease;
        }

        if (swingProgress >= 0.14 && swingProgress <= 0.65) {
          const u = (swingProgress - 0.14) / 0.51;
          const alpha = Math.sin(u * Math.PI);
          slashArc.visible = true;
          slashEdge.visible = true;
          slashArc.material.opacity = alpha * 0.65;
          slashEdge.material.opacity = alpha * 0.58;
          slashPivot.scale.set(dir, 1, 1);
          slashPivot.rotation.set(0, dir * (-0.94 + u * 1.88), dir * (-0.15 + u * 0.26));
        }
      }
    }

    // 5. Distinct Potion Drinking Animation + Swirling Emerald-Gold Heal Rings
    if (potionTimer > 0) {
      const progress = clamp(1 - potionTimer / potionDuration, 0, 1);
      // Smooth raise -> drink tilt -> lower envelope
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

      rArmX = -1.48 * raise - 0.18 * gulp;
      rArmY = 0.52 * raise;
      rArmZ = 0.18 * raise;
      drinkPotionGroup.rotation.x = -1.15 * gulp;
      drinkPotionGroup.rotation.z = 0.45 * gulp;
      vialHalo.scale.setScalar(0.95 + Math.sin(time * 26) * 0.22);

      // Tilt head back to drink!
      headPitch = -0.44 * gulp - 0.14 * raise;
      torsoPitch -= 0.12 * gulp;

      // Two counter-rotating rising emerald-gold heal rings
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
    // Billows backward with run speed and whips sideways with rotational velocity + sword swing twist
    const torsoYawVel = clamp((torsoYaw - prevTorsoYaw) / safeDt, -18, 18);
    prevTorsoYaw = torsoYaw;

    const flutter1 = Math.sin(time * 4.6 + walkPhase * 0.4) * (0.04 + 0.06 * strideAmp);
    const flutter2 = Math.sin(time * 6.4 - 1.1 + walkPhase * 0.5) * (0.05 + 0.09 * strideAmp);
    const flutter3 = Math.sin(time * 8.2 - 2.3 + walkPhase * 0.6) * (0.06 + 0.11 * strideAmp);

    const targetP0 = 0.09 + strideAmp * 0.36 + Math.abs(strideSin) * 0.09 * strideAmp + flutter1;
    const targetP1 = 0.06 + strideAmp * 0.28 + flutter2;
    const targetP2 = 0.05 + strideAmp * 0.24 + flutter3;

    // Sideways whip combines character turning angular velocity + torso swing velocity
    const whipSignal = clamp(-angularVel * 0.065 - torsoYawVel * 0.055, -0.78, 0.78);
    const walkSway = moving ? strideCos * 0.09 * strideAmp : Math.sin(time * 2.0) * 0.025;

    // Cascading lag rates: upper reacts fastest, mid follows, hem whips widest with delay
    cloakP0 = expLerp(cloakP0, targetP0, 14.0, safeDt);
    cloakP1 = expLerp(cloakP1, targetP1 + (cloakP0 - targetP0) * 0.35, 9.5, safeDt);
    cloakP2 = expLerp(cloakP2, targetP2 + (cloakP1 - targetP1) * 0.45, 6.8, safeDt);

    cloakR0 = expLerp(cloakR0, whipSignal * 0.55 + walkSway, 13.0, safeDt);
    cloakR1 = expLerp(cloakR1, whipSignal * 0.75 + cloakR0 * 0.45 + walkSway * 1.1, 8.8, safeDt);
    cloakR2 = expLerp(cloakR2, whipSignal * 0.95 + cloakR1 * 0.55 + walkSway * 1.25, 6.0, safeDt);

    cloakPivot.rotation.set(clamp(cloakP0, -0.1, 0.85), whipSignal * 0.16, clamp(cloakR0, -0.65, 0.65));
    cloakMidPivot.rotation.set(clamp(cloakP1, -0.15, 0.75), whipSignal * 0.14, clamp(cloakR1, -0.75, 0.75));
    cloakHemPivot.rotation.set(clamp(cloakP2, -0.20, 0.78), whipSignal * 0.18, clamp(cloakR2, -0.85, 0.85));

    // Apply body, torso, head & arms
    bodyPivot.position.set(0, bodyY, bodyZ);
    bodyPivot.scale.set(bodyScaleX, bodyScaleY, bodyScaleZ);

    torso.rotation.set(torsoPitch, torsoYaw, torsoRoll);
    headPivot.rotation.set(headPitch, headYaw, 0);
    leftArmPivot.rotation.set(lArmX, lArmY, lArmZ);
    rightArmPivot.rotation.set(rArmX, rArmY, rArmZ);
    swordGroup.rotation.x = swordRotX;
    swordGroup.rotation.z = swordRotZ;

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
      rightArmPivot,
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
// Articulated rattling shambling walk, chattering jaw/skull bob, unmistakable
// raised-weapon telegraph windup with blazing eye flare, staggered hit recoil.
// ============================================================================
export function createSkeletonModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const boneMat = makeMat(0xa89b82, 0.88, 0.04);
  const boneDarkMat = makeMat(0x7e725c, 0.91, 0.04);
  const socketMat = makeMat(0x141210, 0.95, 0.0);
  const ragMat = makeMat(0x282420, 0.93, 0.02);
  const rustMat = makeMat(0x5a4033, 0.72, 0.55);
  const woodShieldMat = makeMat(0x473526, 0.88, 0.05);
  const eyeMat = makeGlowMat(0xd8ff66);
  const eyeHaloMat = makeGlowMat(0xffe866, {
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Articulated Bony Legs with Knee Pivots
  function buildBoneLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.52, 0);

    const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.25, 6), boneMat);
    femur.position.y = -0.12;
    hip.add(femur);

    const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), boneDarkMat);
    kneeBall.position.y = -0.25;
    hip.add(kneeBall);

    const knee = new THREE.Group();
    knee.position.y = -0.25;
    hip.add(knee);

    const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.24, 6), boneMat);
    tibia.position.y = -0.13;
    knee.add(tibia);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.16), boneDarkMat);
    foot.position.set(0, -0.25, 0.04);
    knee.add(foot);
    return { hip, knee };
  }

  const leftLeg = buildBoneLeg(1);
  const rightLeg = buildBoneLeg(-1);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  // Pelvis & Torso
  const torso = new THREE.Group();
  torso.position.y = 0.78;
  bodyPivot.add(torso);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.10, 0.14), boneDarkMat);
  pelvis.position.y = -0.23;
  torso.add(pelvis);

  const rag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.16), ragMat);
  rag.position.set(0, -0.31, 0);
  torso.add(rag);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.44, 6), boneDarkMat);
  spine.position.set(0, 0.0, -0.04);
  torso.add(spine);

  for (let i = 0; i < 4; i++) {
    const w = 0.27 - i * 0.022;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(w, 0.032, 0.17), boneMat);
    rib.position.set(0, 0.15 - i * 0.075, 0.01);
    torso.add(rib);
  }

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.08), boneMat);
  collar.position.set(0, 0.23, 0);
  torso.add(collar);

  // Skull + Hinged Chattering Jaw + Flaring Eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.34, 0.02);
  torso.add(headPivot);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 7), boneMat);
  cranium.position.set(0, 0.07, 0);
  cranium.scale.set(0.95, 1.05, 1.05);
  headPivot.add(cranium);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.005, 0.01);
  headPivot.add(jawPivot);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.075, 0.12), boneDarkMat);
  jaw.position.set(0, -0.035, 0.035);
  jawPivot.add(jaw);

  const eyeMeshes = [];
  const eyeHalos = [];
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.052, 0.04), socketMat);
    socket.position.set(side * 0.050, 0.065, 0.115);
    headPivot.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), eyeMat);
    eye.position.set(side * 0.050, 0.065, 0.142);
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
    eyeMeshes.push(eye);

    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 6), eyeHaloMat);
    halo.position.set(side * 0.050, 0.065, 0.148);
    halo.userData.noShadow = true;
    halo.userData.noFlash = true;
    headPivot.add(halo);
    eyeHalos.push(halo);
  }

  // Left Arm (+X) with Buckler
  const leftArm = new THREE.Group();
  leftArm.position.set(0.22, 0.21, 0);
  torso.add(leftArm);

  const lArmBone = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.36, 6), boneMat);
  lArmBone.position.set(0.02, -0.14, 0.08);
  lArmBone.rotation.x = -0.65;
  leftArm.add(lArmBone);

  const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.045, 9), woodShieldMat);
  buckler.position.set(0.07, -0.16, 0.24);
  buckler.rotation.x = Math.PI * 0.45;
  buckler.rotation.z = -0.35;
  leftArm.add(buckler);

  const bucklerBoss = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), rustMat);
  bucklerBoss.position.set(0.08, -0.16, 0.27);
  leftArm.add(bucklerBoss);

  // Right Arm (-X) with Rusted Shortsword
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.22, 0.21, 0);
  torso.add(rightArm);

  const rArmBone = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.36, 6), boneMat);
  rArmBone.position.set(-0.02, -0.14, 0.08);
  rArmBone.rotation.x = -0.65;
  rightArm.add(rArmBone);

  const rustSword = new THREE.Group();
  rustSword.position.set(-0.03, -0.22, 0.22);
  rustSword.rotation.x = Math.PI * 0.42;
  rightArm.add(rustSword);

  const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.04), rustMat);
  rustSword.add(sGuard);

  const sBlade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, 0.02), rustMat);
  sBlade.position.y = 0.31;
  rustSword.add(sBlade);

  // Subtle strike smear arc for skeleton sword chop
  const skelSlashPivot = new THREE.Group();
  skelSlashPivot.position.set(-0.08, 0.88, 0.12);
  group.add(skelSlashPivot);

  const skelSlashArc = createSlashArcMesh(0.75, 1.32, Math.PI * 0.62, 0xe8d8a8, 0x9c6b42, 0.48);
  skelSlashPivot.add(skelSlashArc);

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let phase = Math.random() * 6.28;
  const eyeBaseCol = new THREE.Color(0xd8ff66);
  const eyeFlareCol = new THREE.Color(0xfff5aa);
  const eyeTmpCol = new THREE.Color();

  function updateAnimation(state, dt, time) {
    flash.update(dt);
    const moving = !!state.moving;
    const attackState = state.attackState || 'none';
    const attackProgress = state.attackProgress ?? 0;
    const hitTimer = state.hitTimer ?? 0;

    phase += dt * (moving ? 8.2 : 1.9);

    // Creaky asymmetric shambling gait with knee lift
    const stride = moving ? Math.sin(phase) * 0.64 : 0;
    const limp = moving ? Math.sin(phase * 2) * 0.07 : 0;
    const lKnee = moving ? Math.max(0, Math.sin(phase - 0.5)) * 0.72 : 0.08;
    const rKnee = moving ? Math.max(0, Math.sin(phase + Math.PI - 0.5)) * 0.72 : 0.08;

    leftLeg.hip.rotation.x = stride - lKnee * 0.3;
    leftLeg.knee.rotation.x = lKnee;
    rightLeg.hip.rotation.x = -stride - rKnee * 0.3;
    rightLeg.knee.rotation.x = rKnee;

    // Shambling hunch, rattle & skull/jaw bob
    let bodyY = moving ? Math.abs(Math.sin(phase)) * 0.055 + limp * 0.25 : 0;
    let bodyZ = 0;
    let torsoPitch = 0.17 + (moving ? Math.sin(phase * 2) * 0.065 : Math.sin(time * 2.6) * 0.025);
    let torsoRoll = moving ? Math.cos(phase) * 0.13 + Math.sin(time * 18) * 0.015 : Math.sin(time * 1.7) * 0.035;
    let torsoYaw = moving ? Math.sin(phase) * 0.14 : 0;
    let headPitch = moving ? Math.sin(phase * 2 + 0.4) * 0.08 : Math.sin(time * 2.4) * 0.04;
    let headRoll = Math.sin(time * 3.8 + phase * 0.25) * 0.10;
    let jawOpen = moving ? (Math.sin(phase * 2.0) * 0.5 + 0.5) * 0.14 : (Math.sin(time * 5.5) * 0.5 + 0.5) * 0.06;

    leftArm.rotation.x = -0.22 + (moving ? -stride * 0.36 : Math.sin(time * 2.2) * 0.05);
    leftArm.rotation.z = moving ? 0.08 : 0.04;

    let eyeFlare = 0;
    skelSlashArc.visible = false;

    if (attackState === 'telegraph') {
      const u = clamp(attackProgress, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2);
      // Unmistakable raised-weapon overhead windup + crouch + jaw rattle + blazing eyes!
      bodyY -= 0.07 * ease;
      torsoPitch = -0.18 * ease;
      torsoYaw = -0.52 * ease;
      rightArm.rotation.x = -2.42 * ease;
      rightArm.rotation.z = -0.44 * ease;
      leftArm.rotation.x = -0.62 * ease;
      headPitch = -0.16 * ease;
      jawOpen = 0.32 * ease + Math.sin(time * 42) * 0.08 * ease;
      // Eye flare intensifies sharply right before chopping down
      eyeFlare = Math.pow(u, 1.35) * (0.75 + 0.25 * Math.sin(time * 44));
    } else if (attackState === 'strike') {
      const u = clamp(attackProgress, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      bodyZ = 0.14 * Math.sin(u * Math.PI);
      torsoPitch = -0.18 + 0.58 * ease;
      torsoYaw = -0.52 + 1.15 * ease;
      rightArm.rotation.x = -2.42 + 3.25 * ease;
      rightArm.rotation.z = -0.44 * (1 - ease);
      leftArm.rotation.x = -0.62 * (1 - ease) + 0.25 * ease;
      jawOpen = 0.26 * (1 - u);
      eyeFlare = 0.85 * (1 - u);

      if (u < 0.78) {
        const alpha = Math.sin((u / 0.78) * Math.PI);
        skelSlashArc.visible = true;
        skelSlashArc.material.opacity = alpha * 0.52;
        skelSlashPivot.rotation.set(-0.2 + u * 0.4, -0.6 + u * 1.3, 0.72);
      }
    } else {
      rightArm.rotation.x = moving ? stride * 0.48 : -0.15;
      rightArm.rotation.z = 0;
    }

    // Staggered hit recoil
    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.22, 0, 1);
      torsoPitch -= 0.50 * h;
      torsoRoll += Math.sin(h * Math.PI * 3.0) * 0.22 * h;
      headPitch -= 0.45 * h;
      jawOpen += 0.32 * h;
      bodyZ -= 0.12 * h;
    }

    // Apply eye flare
    eyeTmpCol.copy(eyeBaseCol).lerp(eyeFlareCol, clamp(eyeFlare, 0, 1));
    eyeMat.color.copy(eyeTmpCol);
    const eyeScale = 1.0 + eyeFlare * 0.78;
    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(eyeScale);
      eyeHalos[i].scale.setScalar(0.8 + eyeFlare * 1.1);
    }
    eyeHaloMat.opacity = eyeFlare * 0.62;

    bodyPivot.position.set(0, bodyY, bodyZ);
    torso.rotation.set(torsoPitch, torsoYaw, torsoRoll);
    headPivot.rotation.set(headPitch, 0, headRoll);
    jawPivot.rotation.x = jawOpen;
  }

  return {
    group,
    parts: { bodyPivot, torso, headPivot, jawPivot, leftArm, rightArm },
    updateAnimation,
    triggerFlash: flash.trigger,
    dispose: () => disposeObjectTree(group),
  };
}

// ============================================================================
// 3. GIANT RAT MODEL (~0.56 tall, ~1.25 long)
// Arching spine scurry cycle, twitching snout & ears, sinusoidal 4-segment
// whipping tail, crouched coil telegraph + forward lunge bite, tumbling death roll.
// ============================================================================
export function createRatModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const furMat = makeMat(0x3a2e27, 0.92, 0.03);
  const furDarkMat = makeMat(0x271f1b, 0.94, 0.02);
  const skinTailMat = makeMat(0x523b36, 0.82, 0.04);
  const toothMat = makeMat(0xc4b89c, 0.78, 0.04);
  const eyeMat = makeGlowMat(0xff3822);

  // Split spine: front rib/shoulder pivot + rear haunch pivot for arching scurry
  const frontBody = new THREE.Group();
  frontBody.position.set(0, 0.24, 0.04);
  bodyPivot.add(frontBody);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 7), furMat);
  torso.position.set(0, 0.01, -0.02);
  torso.scale.set(0.86, 0.82, 1.24);
  frontBody.add(torso);

  const haunchPivot = new THREE.Group();
  haunchPivot.position.set(0, 0.23, -0.10);
  bodyPivot.add(haunchPivot);

  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), furDarkMat);
  haunch.position.set(0, 0, -0.12);
  haunch.scale.set(0.96, 0.92, 1.08);
  haunchPivot.add(haunch);

  // Head & twitching snout + ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.04, 0.24);
  frontBody.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), furMat);
  skull.scale.set(0.92, 0.85, 1.15);
  headPivot.add(skull);

  const snoutPivot = new THREE.Group();
  snoutPivot.position.set(0, -0.02, 0.11);
  headPivot.add(snoutPivot);

  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 7), furDarkMat);
  snout.rotation.x = Math.PI * 0.5;
  snout.position.set(0, 0, 0.06);
  snoutPivot.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), skinTailMat);
  nose.position.set(0, 0, 0.18);
  snoutPivot.add(nose);

  const earPivots = [];
  const eyeMeshes = [];
  for (const side of [-1, 1]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.06, 4), toothMat);
    tooth.position.set(side * 0.024, -0.055, 0.07);
    tooth.rotation.x = Math.PI;
    snoutPivot.add(tooth);

    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.10, 0.09, -0.02);
    headPivot.add(earPivot);

    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.022, 7), skinTailMat);
    ear.position.set(side * 0.015, 0.015, 0);
    ear.rotation.x = Math.PI * 0.42;
    ear.rotation.z = side * 0.4;
    earPivot.add(ear);
    earPivots.push(earPivot);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), eyeMat);
    eye.position.set(side * 0.078, 0.048, 0.108);
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
    eyeMeshes.push(eye);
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
  const eyeBaseCol = new THREE.Color(0xff3822);
  const eyeCoilCol = new THREE.Color(0xffcc55);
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

    if (attackState === 'telegraph') {
      // Crouched coil telegraph: compresses low & springs back, ears flatten, eyes flare!
      const u = clamp(attackProgress, 0, 1);
      const ease = u * (2 - u);
      lungeZ = -0.22 * ease;
      lungeY = -0.06 * ease;
      pitch = -0.26 * ease;
      sx = 1 + 0.22 * ease;
      sy = 1 - 0.26 * ease;
      sz = 1 - 0.24 * ease;
      frontBody.rotation.x = -0.24 * ease;
      haunchPivot.rotation.x = 0.28 * ease;
      headPivot.rotation.x = -0.28 * ease;
      earPivots[0].rotation.x = -0.45 * ease;
      earPivots[1].rotation.x = -0.45 * ease;
      eyeFlare = ease;
    } else if (attackState === 'strike') {
      // Explosive snappy forward lunge bite!
      const u = clamp(attackProgress, 0, 1);
      const leap = Math.sin(u * Math.PI);
      lungeZ = 0.48 * leap;
      lungeY = 0.20 * leap;
      pitch = 0.24 * leap;
      sx = 1 - 0.16 * leap;
      sy = 1 - 0.10 * leap;
      sz = 1 + 0.34 * leap;
      headPivot.rotation.x = 0.30 * leap;
      snoutPivot.rotation.x = 0.25 * Math.sin(u * Math.PI * 2);
      earPivots[0].rotation.x = -0.3 * leap;
      earPivots[1].rotation.x = -0.3 * leap;
      eyeFlare = 1 - u;
    } else {
      headPivot.rotation.x = Math.sin(time * 5.2) * 0.06;
      earPivots[0].rotation.x = 0;
      earPivots[1].rotation.x = 0;
    }

    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.2, 0, 1);
      lungeY += 0.11 * h;
      pitch -= 0.40 * h;
      sy *= 1 - 0.18 * h;
      sx *= 1 + 0.20 * h;
    }

    eyeTmpCol.copy(eyeBaseCol).lerp(eyeCoilCol, eyeFlare);
    eyeMat.color.copy(eyeTmpCol);
    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(1 + eyeFlare * 0.45);
    }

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
// Multi-harmonic gelatinous squash-and-stretch hop, landing splash detection,
// delayed internal bobbing nucleus & glowing eyes, bursting ooze on death.
// ============================================================================
export function createSlimeModel() {
  const group = new THREE.Group();
  const squashPivot = new THREE.Group();
  group.add(squashPivot);

  const gelMat = makeMat(0x1b3b28, 0.22, 0.08, {
    transparent: true,
    opacity: 0.84,
    emissive: 0x0d2614,
    emissiveIntensity: 0.55,
  });

  const rimMat = makeMat(0x142d1e, 0.28, 0.08, {
    transparent: true,
    opacity: 0.88,
    emissive: 0x081a0e,
    emissiveIntensity: 0.40,
  });

  const coreMat = makeGlowMat(0x7ea828, { transparent: true, opacity: 0.92 });
  const eyeMat = makeGlowMat(0xd4ff44);
  const speckMat = makeMat(0x706754, 0.88, 0.02);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.58),
    gelMat
  );
  dome.position.y = 0.08;
  dome.scale.set(1.06, 1.32, 1.06);
  dome.renderOrder = 1;
  squashPivot.add(dome);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.49, 0.12, 12), rimMat);
  skirt.position.y = 0.06;
  skirt.renderOrder = 1;
  squashPivot.add(skirt);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), gelMat);
    lobe.position.set(Math.cos(a) * 0.30, 0.14, Math.sin(a) * 0.30);
    lobe.scale.set(1.1, 0.65, 1.1);
    lobe.renderOrder = 1;
    squashPivot.add(lobe);
  }

  // Delayed internal bobbing nucleus + suspended bone
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 1), coreMat);
  core.position.set(0, 0.28, -0.02);
  core.renderOrder = 0;
  core.userData.noShadow = true;
  core.userData.noFlash = true;
  squashPivot.add(core);

  const trappedBone = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), speckMat);
  trappedBone.position.set(-0.12, 0.34, -0.06);
  trappedBone.rotation.set(0.4, 0.6, 0.3);
  squashPivot.add(trappedBone);

  // Delayed glowing eyes group
  const eyeGroup = new THREE.Group();
  squashPivot.add(eyeGroup);

  const eyeMeshes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.066, 8, 7), eyeMat);
    eye.position.set(side * 0.138, 0.34, 0.348);
    eye.renderOrder = 2;
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    eyeGroup.add(eye);
    eyeMeshes.push(eye);
  }

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let hopPhase = Math.random() * 6.28;
  let wasAirborne = false;
  let landImpact = 0;
  // Viscous delayed internal lag state for core & eyes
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
      landImpact = Math.max(0, landImpact - safeDt * 3.2);
    }

    let sx = 1;
    let sy = 1;
    let sz = 1;
    let py = 0;
    let pz = 0;
    let landed = false;

    if (attackState === 'telegraph') {
      const u = clamp(attackProgress, 0, 1);
      const quiver = Math.sin(time * 34) * 0.045 * u;
      sx = 1 + 0.38 * u + quiver;
      sz = 1 + 0.28 * u - quiver;
      sy = 1 - 0.42 * u;
      pz = -0.14 * u;
      wasAirborne = false;
    } else if (attackState === 'strike') {
      const u = clamp(attackProgress, 0, 1);
      const leap = Math.sin(u * Math.PI);
      sx = 1 - 0.26 * leap;
      sz = 1 + 0.38 * leap;
      sy = 1 + 0.30 * leap;
      py = 0.26 * leap;
      pz = 0.46 * leap;
      if (wasAirborne && u > 0.85) {
        landed = true;
        landImpact = 1.0;
        wasAirborne = false;
      } else if (u <= 0.85) {
        wasAirborne = true;
      }
    } else if (moving) {
      const wave = Math.sin(hopPhase);
      if (wave > 0) {
        // Tall mid-leap stretch!
        wasAirborne = true;
        const arc = Math.pow(wave, 0.85);
        py = arc * 0.30;
        sy = 1 + arc * 0.36;
        sx = 1 - arc * 0.18;
        sz = 1 - arc * 0.18;
      } else {
        // Flattens wide on landing with wet splash!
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

    // Multi-harmonic post-landing jelly jiggle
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

    // Delayed internal bobbing nucleus & eyes (lag behind vertical & forward dome motion)
    const targetCoreY = -py * 0.26 + (1 - sy) * 0.12;
    const targetCoreZ = -pz * 0.22;
    coreLagY = expLerp(coreLagY, targetCoreY, 6.2, safeDt);
    coreLagZ = expLerp(coreLagZ, targetCoreZ, 6.5, safeDt);
    eyeLagY = expLerp(eyeLagY, targetCoreY * 0.85, 8.0, safeDt);

    core.rotation.y = time * 1.5;
    core.rotation.x = Math.sin(time * 2.3) * 0.45 + coreLagZ * 1.2;
    core.position.set(
      Math.sin(time * 3.1) * 0.025,
      clamp(0.28 + Math.sin(time * 4.2) * 0.035 + coreLagY, 0.16, 0.42),
      -0.02 + coreLagZ
    );
    trappedBone.position.y = 0.34 + coreLagY * 1.1;
    trappedBone.rotation.z = 0.3 + Math.sin(time * 3.4) * 0.22;

    eyeGroup.position.set(0, clamp(eyeLagY, -0.07, 0.08), coreLagZ * 0.45);
    const eyeBoost = attackState === 'telegraph' ? 1 + attackProgress * 0.35 : 1;
    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(eyeBoost);
    }

    squashPivot.scale.set(sx, sy, sz);
    squashPivot.position.set(0, py, pz);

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
// Heavy stomping stride (returns { stomped }), 2-segment tattered war cape,
// Furnace Cleave (blazing wide arc) + Crypt Ground-Slam (expanding crimson-amber
// floor warning ring + overhead slam).
// ============================================================================
export function createBossModel() {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const boneMat = makeMat(0x8e836d, 0.87, 0.05);
  const armorMat = makeMat(0x2b303a, 0.62, 0.46);
  const armorTrimMat = makeMat(0x363c48, 0.58, 0.48);
  const capeMat = makeMat(0x3c181c, 0.92, 0.04);
  const capeHemMat = makeMat(0x281014, 0.94, 0.03);
  const socketMat = makeMat(0x110e0c, 0.95, 0.0);
  const cleaverMat = makeMat(0x2e333d, 0.52, 0.56);
  const emberMat = makeGlowMat(0xff5518);
  const emberHotMat = makeGlowMat(0xffa838);
  const bossEyeMat = makeGlowMat(0xff5518);

  // Heavy articulated armored skeletal legs
  function buildBossLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.25, 0.92, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.44, 7), boneMat);
    thigh.position.y = -0.22;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);

    const kneeSpike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 5), armorTrimMat);
    kneeSpike.position.set(0, 0, 0.16);
    kneeSpike.rotation.x = Math.PI * 0.45;
    knee.add(kneeSpike);

    const greave = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.26), armorMat);
    greave.position.y = -0.20;
    knee.add(greave);

    const sabaton = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.36), armorTrimMat);
    sabaton.position.set(0, -0.41, 0.06);
    knee.add(sabaton);
    return { hip, knee };
  }

  const leftLeg = buildBossLeg(1);
  const rightLeg = buildBossLeg(-1);
  bodyPivot.add(leftLeg.hip, rightLeg.hip);

  // Hulking Torso & Ribcage Ember Core
  const torso = new THREE.Group();
  torso.position.y = 1.46;
  bodyPivot.add(torso);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.36), armorMat);
  pelvis.position.y = -0.44;
  torso.add(pelvis);

  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.22), armorMat);
  backPlate.position.set(0, 0.06, -0.14);
  torso.add(backPlate);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.62 - i * 0.05, 0.075, 0.38), boneMat);
    rib.position.set(0, 0.24 - i * 0.15, 0.02);
    torso.add(rib);
  }

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 1), emberMat);
  chestCore.position.set(0, 0.06, 0.04);
  chestCore.userData.noShadow = true;
  chestCore.userData.noFlash = true;
  torso.add(chestCore);

  const chestCoreInner = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), emberHotMat);
  chestCoreInner.position.set(0, 0.06, 0.08);
  chestCoreInner.userData.noShadow = true;
  chestCoreInner.userData.noFlash = true;
  torso.add(chestCoreInner);

  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.28, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.65), armorMat);
    pauldron.position.set(side * 0.49, 0.36, 0);
    pauldron.rotation.z = -side * 0.35;
    pauldron.scale.set(1.1, 0.92, 1.18);
    torso.add(pauldron);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.30, 5), armorTrimMat);
    spike.position.set(side * 0.60, 0.56, 0);
    spike.rotation.z = -side * 0.45;
    torso.add(spike);
  }

  // Two-segment tattered crimson-charcoal war cape
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.40, -0.24);
  torso.add(capePivot);

  const capeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 0.07), capeMat);
  capeUpper.position.set(0, -0.36, -0.04);
  capePivot.add(capeUpper);

  const capeHemPivot = new THREE.Group();
  capeHemPivot.position.set(0, -0.70, -0.04);
  capePivot.add(capeHemPivot);

  const capeLower = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.60, 0.06), capeHemMat);
  capeLower.position.set(0, -0.30, 0);
  capeHemPivot.add(capeLower);

  // Skull Head & Horned Iron Crown
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.04);
  torso.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 8), boneMat);
  skull.position.y = 0.14;
  skull.scale.set(0.95, 1.08, 1.04);
  headPivot.add(skull);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.22), boneMat);
  jaw.position.set(0, -0.03, 0.08);
  headPivot.add(jaw);

  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.10, 9), armorTrimMat);
  crownBand.position.set(0, 0.27, 0);
  headPivot.add(crownBand);

  for (let i = 0; i < 5; i++) {
    const a = -0.8 + i * 0.4;
    const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.16, 4), armorTrimMat);
    crownSpike.position.set(Math.sin(a) * 0.23, 0.38, Math.cos(a) * 0.23);
    headPivot.add(crownSpike);
  }

  const eyeMeshes = [];
  for (const side of [-1, 1]) {
    const hornBase = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 6), armorMat);
    hornBase.position.set(side * 0.29, 0.40, -0.02);
    hornBase.rotation.z = -side * 0.72;
    hornBase.rotation.x = 0.22;
    headPivot.add(hornBase);

    const socket = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.085, 0.06), socketMat);
    socket.position.set(side * 0.088, 0.135, 0.21);
    headPivot.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 7), bossEyeMat);
    eye.position.set(side * 0.088, 0.135, 0.252);
    eye.userData.noShadow = true;
    eye.userData.noFlash = true;
    headPivot.add(eye);
    eyeMeshes.push(eye);
  }

  // Left Arm (+X) — Armored Clawed Gauntlet
  const leftArm = new THREE.Group();
  leftArm.position.set(0.48, 0.28, 0);
  torso.add(leftArm);

  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 7), boneMat);
  lUpper.position.set(0.04, -0.20, 0.06);
  lUpper.rotation.x = -0.35;
  leftArm.add(lUpper);

  const lGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.42, 0.22), armorMat);
  lGauntlet.position.set(0.06, -0.46, 0.22);
  lGauntlet.rotation.x = -0.75;
  leftArm.add(lGauntlet);

  // Right Arm (-X) — Massive Notched Rune Cleaver
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.48, 0.28, 0);
  torso.add(rightArm);

  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 7), boneMat);
  rUpper.position.set(-0.04, -0.20, 0.06);
  rUpper.rotation.x = -0.35;
  rightArm.add(rUpper);

  const rGauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.42, 0.22), armorMat);
  rGauntlet.position.set(-0.06, -0.46, 0.22);
  rGauntlet.rotation.x = -0.85;
  rightArm.add(rGauntlet);

  const cleaverGroup = new THREE.Group();
  cleaverGroup.position.set(-0.06, -0.56, 0.36);
  cleaverGroup.rotation.x = Math.PI * 0.44;
  rightArm.add(cleaverGroup);

  const cShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.85, 7), armorTrimMat);
  cShaft.position.y = 0.08;
  cleaverGroup.add(cShaft);

  const cBlade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.18, 0.055), cleaverMat);
  cBlade.position.set(0.04, 0.92, 0);
  cleaverGroup.add(cBlade);

  const runeEdgeMat = makeGlowMat(0xff6b1c);
  const runeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.058, 1.14, 0.070), runeEdgeMat);
  runeEdge.position.set(0.19, 0.92, 0);
  runeEdge.userData.noShadow = true;
  runeEdge.userData.noFlash = true;
  cleaverGroup.add(runeEdge);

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
  slamFill.userData.noShadow = true;
  slamFill.userData.noFlash = true;
  slamRingGroup.add(slamFill);

  const slamOuter = new THREE.Mesh(new THREE.RingGeometry(0.90, 1.0, 36), slamOuterMat);
  slamOuter.rotation.x = -Math.PI * 0.5;
  slamOuter.position.y = 0.01;
  slamOuter.userData.noShadow = true;
  slamOuter.userData.noFlash = true;
  slamRingGroup.add(slamOuter);

  const slamWave = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.96, 36), slamWaveMat);
  slamWave.rotation.x = -Math.PI * 0.5;
  slamWave.position.y = 0.02;
  slamWave.userData.noShadow = true;
  slamWave.userData.noFlash = true;
  slamRingGroup.add(slamWave);

  enableShadows(group, true, true);
  const flash = createFlashController(group);

  let stompPhase = 0;
  let prevStompSin = 0;

  // Kept as a safe no-op: boss health is displayed cleanly in the top-center pixel HUD
  function setHealthRatio(_ratio) {}

  function updateAnimation(state, dt, time) {
    flash.update(dt);
    const safeDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
    const moving = !!state.moving;
    const attackState = state.attackState || 'none';
    const attackKind = state.attackKind || 'cleave'; // 'cleave' | 'slam'
    const attackProgress = state.attackProgress ?? 0;
    const hitTimer = state.hitTimer ?? 0;
    const slamRadius = state.slamRadius ?? 2.85;

    // Pulsing furnace core
    const basePulse = 0.92 + Math.sin(time * 6.5) * 0.14;
    const attackBoost = attackState === 'telegraph' ? 0.22 + attackProgress * 0.35 : 0;
    chestCore.scale.setScalar(basePulse + attackBoost);
    chestCore.rotation.y = time * 1.4;
    chestCoreInner.scale.setScalar(1.0 + attackBoost * 0.8);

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

    leftLeg.hip.rotation.x = stride - lKnee * 0.25;
    leftLeg.knee.rotation.x = lKnee;
    rightLeg.hip.rotation.x = -stride - rKnee * 0.25;
    rightLeg.knee.rotation.x = rKnee;

    let bodyY = moving ? Math.abs(Math.sin(stompPhase)) * 0.088 : Math.sin(time * 2.0) * 0.025;
    bodyPivot.rotation.z = moving ? Math.cos(stompPhase) * 0.055 : 0;

    // Cascading heavy war cape
    capePivot.rotation.x = (moving ? 0.26 : 0.09) + Math.sin(time * 2.8) * 0.06;
    capeHemPivot.rotation.x = (moving ? 0.18 : 0.06) + Math.sin(time * 3.6 - 0.8) * 0.08;

    cleaveArc.visible = false;
    cleaveRim.visible = false;
    slamRingGroup.visible = false;
    let eyeScale = 1.0;

    if (attackState === 'telegraph') {
      const u = clamp(attackProgress, 0, 1);
      const ease = u * (2 - u);
      eyeScale = 1.0 + 0.55 * ease;

      if (attackKind === 'slam') {
        // CRYPT GROUND-SLAM TELEGRAPH: raises cleaver straight overhead + expanding crimson-amber warning ring!
        bodyY -= 0.06 * ease;
        torso.rotation.y = -0.18 * ease;
        torso.rotation.x = -0.26 * ease;
        rightArm.rotation.x = -2.62 * ease;
        rightArm.rotation.z = -0.14 * ease;
        leftArm.rotation.x = -2.10 * ease;
        leftArm.rotation.z = 0.24 * ease;
        cleaverGroup.rotation.x = Math.PI * (0.44 - 0.16 * ease);

        runeEdgeMat.color.setHex(Math.sin(time * 42) > 0 ? 0xfff09a : 0xff4c18);
        bossEyeMat.color.setHex(0xffb844);

        // Glowing crimson-amber warning ring expands on floor beneath boss
        slamRingGroup.visible = true;
        const pulse = 0.85 + 0.15 * Math.sin(time * 34);
        slamOuter.scale.setScalar(slamRadius);
        slamFill.scale.setScalar(slamRadius * (0.28 + 0.72 * ease));
        slamWave.scale.setScalar(slamRadius * Math.max(0.15, u));
        slamFillMat.opacity = (0.14 + 0.24 * u) * pulse;
        slamOuterMat.opacity = (0.55 + 0.38 * u) * pulse;
        slamWaveMat.opacity = (0.85 - 0.18 * u) * pulse;
        slamOuterMat.color.setHex(u > 0.72 ? 0xffaa38 : 0xff4818);
      } else {
        // FURNACE CLEAVE TELEGRAPH: raises massive notched cleaver wide with blazing ember glow
        torso.rotation.y = -0.82 * ease;
        torso.rotation.x = -0.20 * ease;
        rightArm.rotation.x = -2.30 * ease;
        rightArm.rotation.z = -0.62 * ease;
        leftArm.rotation.x = -0.65 * ease;
        leftArm.rotation.z = 0.16 * ease;
        cleaverGroup.rotation.x = Math.PI * 0.44;

        runeEdgeMat.color.setHex(Math.sin(time * 38) > 0 ? 0xffe894 : 0xff6b1c);
        bossEyeMat.color.setHex(0xff9428);
      }
    } else if (attackState === 'strike') {
      const u = clamp(attackProgress, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);

      if (attackKind === 'slam') {
        // CRYPT GROUND-SLAM IMPACT: crushes cleaver straight down into flagstones!
        const slamCurve = clamp(u / 0.32, 0, 1);
        const slamEase = 1 - Math.pow(1 - slamCurve, 3);
        bodyY = -0.14 * slamEase * (1 - Math.max(0, u - 0.5) * 1.4);
        torso.rotation.y = -0.18 + 0.30 * slamEase;
        torso.rotation.x = -0.26 + 0.78 * slamEase;
        rightArm.rotation.x = -2.62 + 3.45 * slamEase;
        rightArm.rotation.z = -0.14 * (1 - slamEase);
        leftArm.rotation.x = -2.10 + 2.55 * slamEase;
        leftArm.rotation.z = 0.24 * (1 - slamEase);
        cleaverGroup.rotation.x = Math.PI * (0.28 + 0.36 * slamEase);
        runeEdgeMat.color.setHex(0xffe07a);
        bossEyeMat.color.setHex(0xffd060);

        // Flash & rapidly fade floor shockwave ring on impact
        if (u < 0.65) {
          const fade = 1 - u / 0.65;
          slamRingGroup.visible = true;
          slamOuter.scale.setScalar(slamRadius * (1 + u * 0.16));
          slamFill.scale.setScalar(slamRadius);
          slamWave.scale.setScalar(slamRadius * (0.95 + u * 0.35));
          slamFillMat.opacity = 0.38 * fade * fade;
          slamOuterMat.opacity = 0.95 * fade;
          slamWaveMat.opacity = 0.90 * fade;
          slamOuterMat.color.setHex(0xffe07a);
        }
      } else {
        // FURNACE CLEAVE STRIKE: wide blazing ember arc
        torso.rotation.y = -0.82 + 1.78 * ease;
        torso.rotation.x = -0.20 + 0.44 * ease;
        rightArm.rotation.x = -2.30 + 3.05 * ease;
        rightArm.rotation.z = -0.62 + 0.92 * ease;
        leftArm.rotation.x = -0.65 * (1 - ease);
        leftArm.rotation.z = 0;
        cleaverGroup.rotation.x = Math.PI * 0.48;
        runeEdgeMat.color.setHex(0xffc858);
        bossEyeMat.color.setHex(0xff9c30);

        const alpha = Math.sin(u * Math.PI);
        cleaveArc.visible = true;
        cleaveRim.visible = true;
        cleaveArc.material.opacity = alpha * 0.88;
        cleaveRim.material.opacity = alpha * 0.82;
        cleavePivot.rotation.y = -1.18 + u * 2.36;
      }
    } else {
      torso.rotation.y = moving ? Math.sin(stompPhase) * 0.12 : 0;
      torso.rotation.x = moving ? 0.09 : 0.03;
      rightArm.rotation.x = moving ? stride * 0.38 : -0.10;
      rightArm.rotation.z = -0.12;
      leftArm.rotation.x = moving ? -stride * 0.38 : 0;
      leftArm.rotation.z = 0.06;
      cleaverGroup.rotation.x = Math.PI * 0.44;
      runeEdgeMat.color.setHex(0xff6b1c);
      bossEyeMat.color.setHex(0xff5518);
    }

    for (let i = 0; i < eyeMeshes.length; i++) {
      eyeMeshes[i].scale.setScalar(eyeScale);
    }

    if (hitTimer > 0) {
      const h = clamp(hitTimer / 0.18, 0, 1);
      torso.rotation.x -= 0.24 * h;
      bodyPivot.position.z = -0.08 * h;
    } else {
      bodyPivot.position.z = 0;
    }

    bodyPivot.position.y = bodyY;

    return { stomped };
  }

  return {
    group,
    parts: { bodyPivot, torso, headPivot, leftArm, rightArm, capePivot, capeHemPivot, slamRingGroup },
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
