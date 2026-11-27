// Procedural gritty pixel-crafted CanvasTextures with tangent-space normal maps & per-pixel roughness maps
// for TORCHLIGHT DEPTHS. Accesses Three.js strictly via globalThis.THREE.

export function createRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function toTexture(canvas, { isColor = true, repeatX = 1, repeatY = 1, clamp = false, smooth = false, mipmap = false } = {}) {
  const THREE = globalThis.THREE;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  tex.minFilter = smooth
    ? mipmap
      ? THREE.LinearMipmapLinearFilter
      : THREE.LinearFilter
    : THREE.NearestFilter;
  tex.generateMipmaps = !!(smooth && mipmap);
  if (isColor && 'SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Silky HD-2D 3x3 Sobel height-to-tangent-space-normal converter.
// Expects heightCanvas's 2D context to have been initialized with { willReadFrequently: true }.
export function heightCanvasToNormalMap(heightCanvas, strength = 1.7, options = {}) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const clamp = !!options.clamp;
  const smooth = options.smooth !== undefined ? !!options.smooth : true;
  const mipmap = options.mipmap !== undefined ? !!options.mipmap : smooth;
  const repeatX = options.repeatX !== undefined ? options.repeatX : 1;
  const repeatY = options.repeatY !== undefined ? options.repeatY : 1;

  const hctx = heightCanvas.getContext('2d', { willReadFrequently: true });
  const src = hctx.getImageData(0, 0, w, h).data;

  const normalCanvas = makeCanvas(w, h);
  const nctx = normalCanvas.getContext('2d');
  const outImg = nctx.createImageData(w, h);
  const dst = outImg.data;

  const sampleH = (x, y) => {
    let sx = x;
    let sy = y;
    if (clamp) {
      if (sx < 0) sx = 0;
      else if (sx >= w) sx = w - 1;
      if (sy < 0) sy = 0;
      else if (sy >= h) sy = h - 1;
    } else {
      sx = ((sx % w) + w) % w;
      sy = ((sy % h) + h) % h;
    }
    return src[(sy * w + sx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      // 3x3 Sobel derivatives (OpenGL tangent-space convention with CanvasTexture flipY = true)
      const dX = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
      const dY = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);

      const nx = -dX * strength;
      const ny = dY * strength;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      const idx = (y * w + x) * 4;
      dst[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  nctx.putImageData(outImg, 0, 0);
  return toTexture(normalCanvas, { isColor: false, repeatX, repeatY, clamp, smooth, mipmap });
}

// Standalone smooth radial glow texture (pure white radial falloff so sprites can tint to any fire/rune/moon hue)
export function createSoftGlowTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.49);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.16, 'rgba(255, 246, 232, 0.72)');
  grad.addColorStop(0.38, 'rgba(255, 224, 194, 0.32)');
  grad.addColorStop(0.68, 'rgba(255, 200, 160, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 180, 140, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return toTexture(canvas, { isColor: true, clamp: true, smooth: true });
}

// 4 distinct interlocking tiling flagstone floor layouts
const FLAGSTONE_LAYOUTS = [
  // Variant 0: Weathered dressed flagstones
  [
    { x: 1, y: 1, w: 29, h: 19 },
    { x: 32, y: 1, w: 31, h: 14 },
    { x: 32, y: 17, w: 18, h: 18 },
    { x: 52, y: 17, w: 11, h: 25 },
    { x: 1, y: 22, w: 15, h: 20 },
    { x: 18, y: 22, w: 12, h: 13 },
    { x: 18, y: 37, w: 32, h: 12 },
    { x: 1, y: 44, w: 15, h: 19 },
    { x: 18, y: 51, w: 23, h: 12 },
    { x: 43, y: 51, w: 20, h: 12 },
    { x: 52, y: 44, w: 11, h: 5 },
  ],
  // Variant 1: Heavily cracked/fractured uneven flagstones
  [
    { x: 1, y: 1, w: 21, h: 22 },
    { x: 24, y: 1, w: 22, h: 15 },
    { x: 48, y: 1, w: 15, h: 24 },
    { x: 24, y: 18, w: 22, h: 17 },
    { x: 1, y: 25, w: 21, h: 14 },
    { x: 48, y: 27, w: 15, h: 16 },
    { x: 1, y: 41, w: 16, h: 22 },
    { x: 19, y: 37, w: 27, h: 13 },
    { x: 19, y: 52, w: 19, h: 11 },
    { x: 40, y: 52, w: 23, h: 11 },
    { x: 48, y: 45, w: 15, h: 5 },
  ],
  // Variant 2: Damp mossy cobblestones & broad flagstones
  [
    { x: 1, y: 1, w: 32, h: 16 },
    { x: 35, y: 1, w: 28, h: 20 },
    { x: 1, y: 19, w: 17, h: 21 },
    { x: 20, y: 19, w: 13, h: 15 },
    { x: 35, y: 23, w: 28, h: 17 },
    { x: 20, y: 36, w: 13, h: 13 },
    { x: 1, y: 42, w: 17, h: 21 },
    { x: 20, y: 51, w: 22, h: 12 },
    { x: 35, y: 42, w: 28, h: 7 },
    { x: 44, y: 51, w: 19, h: 12 },
  ],
  // Variant 3: Worn carved border slabs / ritual flagstones
  [
    { x: 1, y: 1, w: 18, h: 18 },
    { x: 21, y: 1, w: 22, h: 18 },
    { x: 45, y: 1, w: 18, h: 18 },
    { x: 1, y: 21, w: 18, h: 22 },
    { x: 21, y: 21, w: 22, h: 22 },
    { x: 45, y: 21, w: 18, h: 22 },
    { x: 1, y: 45, w: 18, h: 18 },
    { x: 21, y: 45, w: 22, h: 18 },
    { x: 45, y: 45, w: 18, h: 18 },
  ],
];

function buildFlagstoneVariant(rng, theme, variantIndex) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  const actx = albedo.getContext('2d', { willReadFrequently: true });
  const bctx = bump.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d', { willReadFrequently: true });

  const mossFactor = theme && typeof theme.mossFactor === 'number' ? theme.mossFactor : 1.0;
  const isVault = theme && theme.id === 'vault';
  const isOssuary = theme && theme.id === 'ossuary';
  const hasEmberCracks = variantIndex === 3 && isOssuary;

  let emissive = null;
  let ectx = null;
  if (hasEmberCracks) {
    emissive = makeCanvas(size, size);
    ectx = emissive.getContext('2d');
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, size, size);
  }

  // Deep recessed damp mortar crevices (~0.58-0.68 roughness so mortar catches subtle firelight glints!)
  actx.fillStyle = isOssuary ? '#0f1017' : isVault ? '#0d151a' : '#0e131a';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#101010';
  bctx.fillRect(0, 0, size, size);
  // Damp mortar crevices: ~0.58-0.66 roughness (148..170), slightly damper in mossy Variant 2
  const mortarRoughBase = variantIndex === 2 ? 142 : 158;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const mv = clampByte(mortarRoughBase + Math.floor((rng() - 0.5) * 20));
      rctx.fillStyle = `rgb(${mv},${mv},${mv})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  const stones = FLAGSTONE_LAYOUTS[variantIndex % FLAGSTONE_LAYOUTS.length];

  // Desaturated cold stone bases tuned subtly per theme
  const palette = isVault
    ? [
        [41, 53, 59],
        [49, 62, 68],
        [37, 48, 54],
        [52, 65, 70],
        [44, 56, 61],
      ]
    : isOssuary
      ? [
          [46, 48, 59],
          [53, 55, 67],
          [41, 43, 53],
          [57, 58, 70],
          [48, 49, 60],
        ]
      : [
          [45, 53, 64],
          [54, 63, 75],
          [41, 48, 58],
          [58, 67, 79],
          [48, 56, 66],
        ];

  for (let si = 0; si < stones.length; si++) {
    const st = stones[si];
    const base = palette[Math.floor(rng() * palette.length)];
    const variantShift = variantIndex === 1 ? -3 : variantIndex === 2 ? -2 : variantIndex === 3 ? 2 : 0;
    const shift = Math.floor((rng() - 0.5) * 13) + variantShift;
    const r0 = clampByte(base[0] + shift);
    const g0 = clampByte(base[1] + shift + (variantIndex === 2 ? 2 : 0));
    const b0 = clampByte(base[2] + shift);

    // Matte stone centers ~0.90-0.94 (229..240)
    const stoneRoughBase = 231 + Math.floor(rng() * 10);
    const slabHeightBase = 186 + Math.floor((rng() - 0.5) * 16);
    const isCarvedCenter = variantIndex === 3 && st.w >= 20 && st.h >= 20;

    for (let py = st.y; py < st.y + st.h; py++) {
      for (let px = st.x; px < st.x + st.w; px++) {
        const lx = px - st.x;
        const ly = py - st.y;
        const distLeft = lx;
        const distRight = st.w - 1 - lx;
        const distTop = ly;
        const distBot = st.h - 1 - ly;
        const edgeDist = Math.min(distLeft, distRight, distTop, distBot);

        const isCorner = (distLeft === 0 || distRight === 0) && (distTop === 0 || distBot === 0);
        if (isCorner && rng() < (variantIndex === 1 ? 0.92 : 0.78)) continue;

        // Occasional chipped perimeter notch for aged medieval stonework
        const chipChance = variantIndex === 1 ? 0.14 : 0.075;
        if (edgeDist === 0 && rng() < chipChance) continue;

        const grain = Math.floor((rng() - 0.5) * 13);
        const fleck = rng() < 0.045 ? 10 : rng() < 0.05 ? -9 : 0;
        let bevel = 0;
        let heightVal = slabHeightBase + Math.floor((rng() - 0.5) * 9);
        let roughVal = stoneRoughBase + Math.floor((rng() - 0.5) * 10);

        // Multi-step chiseled height bevel around every perimeter edge so Sobel normals catch grazing torchlight!
        if (edgeDist === 0) {
          heightVal = 98 + Math.floor(rng() * 16);
          roughVal = 158 + Math.floor(rng() * 22); // worn stone rim ~0.62-0.70
          if (distTop === 0 || distLeft === 0) {
            bevel = 13 + (rng() < 0.35 ? 5 : 0);
          } else {
            bevel = -15;
          }
        } else if (edgeDist === 1) {
          heightVal = 160 + Math.floor(rng() * 14);
          roughVal = 172 + Math.floor(rng() * 18); // chamfered edge ~0.67-0.74
          if (distTop === 1 || distLeft === 1) {
            bevel = 5;
          } else {
            bevel = -5;
          }
        } else if (edgeDist === 2) {
          heightVal = 202 + Math.floor(rng() * 10);
          roughVal = 212 + Math.floor(rng() * 16);
        }

        // Variant 3: subtle carved recessed stone border frame on central/square slabs
        if (isCarvedCenter && (edgeDist === 4 || edgeDist === 5)) {
          if (edgeDist === 4) {
            bevel -= 11;
            heightVal = 104;
            roughVal = 166;
          } else {
            bevel += 6;
            heightVal = 218;
            roughVal = 176;
          }
        } else if (variantIndex === 3 && edgeDist === 3 && (lx + ly) % 3 === 0) {
          // Subtle foot-worn polished center border highlight
          roughVal = Math.min(roughVal, 178);
        }

        const rr = clampByte(r0 + grain + bevel + fleck);
        const gg = clampByte(g0 + grain + bevel + fleck);
        const bb = clampByte(b0 + grain + bevel + fleck + (bevel > 0 ? 3 : 0));

        actx.fillStyle = `rgb(${rr},${gg},${bb})`;
        actx.fillRect(px, py, 1, 1);

        const hv = clampByte(heightVal);
        bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        bctx.fillRect(px, py, 1, 1);

        const rv = clampByte(roughVal);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(px, py, 1, 1);
      }
    }

    // Hairline or deep fracture cracks inside flagstones
    const crackProb = variantIndex === 1 ? 0.94 : variantIndex === 3 ? 0.58 : 0.62;
    const crackCount = variantIndex === 1 && st.w >= 16 ? 2 : 1;
    for (let ci = 0; ci < crackCount; ci++) {
      if (st.w >= 12 && st.h >= 10 && rng() < crackProb) {
        let cx = st.x + 2 + Math.floor(rng() * (st.w - 4));
        let cy = st.y + 2 + Math.floor(rng() * (st.h - 4));
        const len = (variantIndex === 1 ? 8 : 5) + Math.floor(rng() * (variantIndex === 1 ? 12 : 8));
        const dirX = rng() < 0.5 ? 1 : -1;
        for (let k = 0; k < len; k++) {
          if (cx >= st.x + 1 && cx < st.x + st.w - 1 && cy >= st.y + 1 && cy < st.y + st.h - 1) {
            if (hasEmberCracks && k >= 1 && k < len - 1) {
              // Faint glowing ember veins inside Ossuary Variant 3 cracks
              actx.fillStyle = k % 2 === 0 ? '#5c2210' : '#3a150b';
              actx.fillRect(cx, cy, 1, 1);
              if (ectx) {
                const emR = clampByte(185 + Math.floor(rng() * 65));
                const emG = clampByte(62 + Math.floor(rng() * 48));
                const emB = clampByte(12 + Math.floor(rng() * 14));
                ectx.fillStyle = `rgb(${emR},${emG},${emB})`;
                ectx.fillRect(cx, cy, 1, 1);
              }
            } else {
              actx.fillStyle = '#131720';
              actx.fillRect(cx, cy, 1, 1);
            }
            bctx.fillStyle = '#1c1c1c';
            bctx.fillRect(cx, cy, 1, 1);
            // Damp crack crevice catches subtle firelight glint (~0.60 roughness)
            rctx.fillStyle = '#9a9a9a';
            rctx.fillRect(cx, cy, 1, 1);

            // Chipped bright worn rim beside crack
            if (cx + 1 < st.x + st.w - 1 && rng() < 0.5) {
              actx.fillStyle = `rgb(${clampByte(r0 + 13)},${clampByte(g0 + 14)},${clampByte(b0 + 16)})`;
              actx.fillRect(cx + 1, cy, 1, 1);
              bctx.fillStyle = '#d4d4d4';
              bctx.fillRect(cx + 1, cy, 1, 1);
              rctx.fillStyle = '#a8a8a8';
              rctx.fillRect(cx + 1, cy, 1, 1);
            }

            // Occasional mossy speck tucked inside crack
            if (!hasEmberCracks && rng() < (variantIndex === 2 ? 0.34 : 0.14) * mossFactor) {
              const mr = clampByte(34 + Math.floor(rng() * 14));
              const mg = clampByte(58 + Math.floor(rng() * 20));
              const mb = clampByte(34 + Math.floor(rng() * 12));
              actx.fillStyle = `rgb(${mr},${mg},${mb})`;
              actx.fillRect(cx, cy, 1, 1);
            }
          }
          cx += rng() < 0.65 ? dirX : rng() < 0.5 ? -dirX : 0;
          cy += rng() < 0.68 ? 1 : 0;
        }
      }
    }
  }

  // Variant 1: Scattered tiny fractured pebbles & grit chips nestled in crevices
  if (variantIndex === 1) {
    for (let p = 0; p < 22; p++) {
      const px = Math.floor(rng() * (size - 2));
      const py = Math.floor(rng() * (size - 2));
      const pw = rng() < 0.55 ? 2 : 1;
      const ph = rng() < 0.45 ? 2 : 1;
      const tone = 52 + Math.floor(rng() * 22);
      actx.fillStyle = `rgb(${tone},${tone + 4},${tone + 10})`;
      actx.fillRect(px, py, pw, ph);
      bctx.fillStyle = '#e0e0e0';
      bctx.fillRect(px, py, pw, ph);
      rctx.fillStyle = '#b4b4b4';
      rctx.fillRect(px, py, pw, ph);
    }
  }

  // Variant 2 (and subtle on others): Emerald-olive moss creeping through mortar seams
  const variantMossMult = variantIndex === 2 ? 2.55 : variantIndex === 3 ? 0.45 : 0.9;
  const mossClusters = Math.max(variantIndex === 2 ? 18 : 4, Math.round(13 * mossFactor * variantMossMult));
  for (let m = 0; m < mossClusters; m++) {
    const mx = Math.floor(rng() * size);
    const my = Math.floor(rng() * size);
    const count = (variantIndex === 2 ? 6 : 4) + Math.floor(rng() * 8);
    for (let k = 0; k < count; k++) {
      const px = (mx + Math.floor((rng() - 0.5) * 7) + size) % size;
      const py = (my + Math.floor((rng() - 0.5) * 7) + size) % size;
      const sample = actx.getImageData(px, py, 1, 1).data;
      if (sample[0] < 48 || rng() < (variantIndex === 2 ? 0.36 : 0.2)) {
        const mr = clampByte((variantIndex === 2 ? 28 : 34) + Math.floor(rng() * 16));
        const mg = clampByte((variantIndex === 2 ? 60 : 52) + Math.floor(rng() * 26));
        const mb = clampByte((variantIndex === 2 ? 32 : 34) + Math.floor(rng() * 14));
        actx.fillStyle = `rgb(${mr},${mg},${mb})`;
        actx.fillRect(px, py, 1, 1);
        bctx.fillStyle = '#a4a4a4';
        bctx.fillRect(px, py, 1, 1);
        // Velvety moss is matte (~0.94), while adjacent damp mortar stays slick
        rctx.fillStyle = '#f0f0f0';
        rctx.fillRect(px, py, 1, 1);
      }
    }
  }

  // Variant 3: Subtle charcoal soot smudges & worn floor sheen (or faint ember crevices on Ossuary)
  if (variantIndex === 3) {
    for (let s = 0; s < 4; s++) {
      const sx = 10 + Math.floor(rng() * (size - 20));
      const sy = 10 + Math.floor(rng() * (size - 20));
      const sr = 6 + Math.floor(rng() * 7);
      const grad = actx.createRadialGradient(sx, sy, 1, sx, sy, sr);
      grad.addColorStop(0, 'rgba(10, 11, 15, 0.38)');
      grad.addColorStop(1, 'rgba(10, 11, 15, 0)');
      actx.fillStyle = grad;
      actx.beginPath();
      actx.arc(sx, sy, sr, 0, Math.PI * 2);
      actx.fill();
    }
    if (hasEmberCracks && ectx) {
      // Also tuck subtle glowing ember traces into a few mortar junctions on Ossuary floors
      for (let e = 0; e < 14; e++) {
        const ex = Math.floor(rng() * size);
        const ey = Math.floor(rng() * size);
        const sample = bctx.getImageData(ex, ey, 1, 1).data;
        if (sample[0] < 40) {
          ectx.fillStyle = 'rgb(210, 74, 16)';
          ectx.fillRect(ex, ey, 2, 1);
          actx.fillStyle = '#4f1e0e';
          actx.fillRect(ex, ey, 2, 1);
        }
      }
    }
  }

  // Subtle dark ash/char dust in crevices on Ossuary depths
  if (isOssuary && !hasEmberCracks) {
    for (let a = 0; a < 24; a++) {
      const px = Math.floor(rng() * size);
      const py = Math.floor(rng() * size);
      const sample = actx.getImageData(px, py, 1, 1).data;
      if (sample[0] < 44) {
        actx.fillStyle = 'rgba(18, 16, 22, 0.72)';
        actx.fillRect(px, py, 2, 1);
      }
    }
  }

  return {
    map: toTexture(albedo, { isColor: true }),
    bumpMap: toTexture(bump, { isColor: false, smooth: true, mipmap: true }),
    normalMap: heightCanvasToNormalMap(bump, 1.78, { clamp: false, smooth: true, mipmap: true }),
    roughnessMap: toTexture(rough, { isColor: false, smooth: true, mipmap: true }),
    emissiveMap: emissive ? toTexture(emissive, { isColor: true }) : null,
  };
}

function buildFlagstoneVariants(rng, theme) {
  const floorVariants = [
    buildFlagstoneVariant(rng, theme, 0),
    buildFlagstoneVariant(rng, theme, 1),
    buildFlagstoneVariant(rng, theme, 2),
    buildFlagstoneVariant(rng, theme, 3),
  ];

  return {
    floorVariants,
    // Backward-compatible primary aliases pointing to Variant 0
    floorMap: floorVariants[0].map,
    floorBump: floorVariants[0].bumpMap,
    floorNormal: floorVariants[0].normalMap,
    floorRoughness: floorVariants[0].roughnessMap,
  };
}

function buildWallTextures(rng, theme) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  const actx = albedo.getContext('2d', { willReadFrequently: true });
  const bctx = bump.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d', { willReadFrequently: true });

  const mossFactor = theme && typeof theme.mossFactor === 'number' ? theme.mossFactor : 1.0;
  const isVault = theme && theme.id === 'vault';
  const isOssuary = theme && theme.id === 'ossuary';

  // Deep shadow mortar (slightly damp near bottom ~0.62-0.70, drier higher up)
  actx.fillStyle = isOssuary ? '#0f1017' : '#0e1319';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#0e0e0e';
  bctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const dampRough = y > 38 ? 156 : 176;
    for (let x = 0; x < size; x++) {
      const mv = clampByte(dampRough + Math.floor((rng() - 0.5) * 18));
      rctx.fillStyle = `rgb(${mv},${mv},${mv})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  const rowHeights = [15, 16, 15, 16];
  let curY = 1;

  for (let row = 0; row < rowHeights.length; row++) {
    const rh = rowHeights[row] - 2;
    const offset = row % 2 === 0 ? 0 : 12;
    let curX = -offset;

    while (curX < size) {
      const bw = 16 + Math.floor(rng() * 14);
      const baseTone = (isOssuary ? 40 : 42) + Math.floor(rng() * 19);
      const coldBlue = isVault ? 10 + Math.floor(rng() * 7) : 9 + Math.floor(rng() * 9);
      const greenShift = isVault ? 7 : isOssuary ? 1 : 4;
      const grimeBottom = row === rowHeights.length - 1 ? -8 : 0;
      const blockHeight = 186 + Math.floor((rng() - 0.5) * 18);

      for (let py = curY; py < curY + rh && py < size; py++) {
        for (let px = Math.max(0, curX); px < Math.min(size, curX + bw - 2); px++) {
          const localX = px - curX;
          const localY = py - curY;
          const distR = bw - 3 - localX;
          const distB = rh - 1 - localY;
          const edgeDist = Math.min(localX, distR, localY, distB);

          const isCorner = (localX === 0 || distR === 0) && (localY === 0 || distB === 0);
          if (isCorner && rng() < 0.65) continue;

          const grain = Math.floor((rng() - 0.5) * 14);
          const pit = rng() < 0.04 ? -12 : rng() < 0.035 ? 9 : 0;
          let bevel = 0;
          let h = blockHeight + Math.floor((rng() - 0.5) * 9);
          let roughVal = 232 + Math.floor((rng() - 0.5) * 14); // matte stone center ~0.91

          if (edgeDist === 0) {
            h = 100 + Math.floor(rng() * 14);
            roughVal = 162 + Math.floor(rng() * 20); // beveled block rim ~0.64-0.71
            if (localY === 0 || localX === 0) {
              bevel = 13 + (localY === 0 ? 3 : 0);
            } else {
              bevel = -14;
            }
          } else if (edgeDist === 1) {
            h = 166 + Math.floor(rng() * 12);
            roughVal = 178 + Math.floor(rng() * 18);
            if (localY === 1 || localX === 1) bevel = 4;
            else bevel = -5;
          } else if (edgeDist === 2) {
            h = 206 + Math.floor(rng() * 8);
          }

          // Vertical dampness gradient near floor (slightly darker + slicker near base)
          const damp = py > 44 ? -Math.floor((py - 44) * 0.72) : 0;
          if (py > 46) {
            roughVal -= Math.floor((py - 46) * 1.4);
          }

          const rr = clampByte(baseTone + grain + bevel + pit + grimeBottom + damp);
          const gg = clampByte(baseTone + greenShift + grain + bevel + pit + grimeBottom + damp);
          const bb = clampByte(baseTone + coldBlue + grain + bevel + pit + grimeBottom + damp);

          actx.fillStyle = `rgb(${rr},${gg},${bb})`;
          actx.fillRect(px, py, 1, 1);

          const hv = clampByte(h + pit);
          bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
          bctx.fillRect(px, py, 1, 1);

          const rv = clampByte(Math.max(145, roughVal));
          rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
          rctx.fillRect(px, py, 1, 1);
        }
      }

      // Deeper vertical weathered stone crack
      if (rng() < 0.48) {
        const cx = curX + 4 + Math.floor(rng() * Math.max(2, bw - 8));
        if (cx > 1 && cx < size - 2) {
          for (let k = 0; k < Math.min(rh - 1, 8); k++) {
            const py = curY + 1 + k;
            const px = cx + (k > 3 ? (rng() < 0.5 ? 1 : -1) : 0);
            if (px >= 0 && px < size && py < size) {
              actx.fillStyle = '#131820';
              actx.fillRect(px, py, 1, 1);
              bctx.fillStyle = '#1c1c1c';
              bctx.fillRect(px, py, 1, 1);
              rctx.fillStyle = '#9e9e9e';
              rctx.fillRect(px, py, 1, 1);
            }
          }
        }
      }

      curX += bw;
    }
    curY += rowHeights[row];
  }

  // Subtle vertical mineral seepage streaks down masonry
  for (let s = 0; s < 5; s++) {
    const sx = Math.floor(rng() * size);
    const sy = Math.floor(rng() * 24);
    const slen = 14 + Math.floor(rng() * 22);
    for (let k = 0; k < slen && sy + k < size; k++) {
      const sample = actx.getImageData(sx, sy + k, 1, 1).data;
      const mult = 0.84 + rng() * 0.08;
      actx.fillStyle = `rgb(${clampByte(sample[0] * mult)},${clampByte(sample[1] * mult)},${clampByte(sample[2] * mult)})`;
      actx.fillRect(sx, sy + k, 1, 1);
      rctx.fillStyle = '#a4a4a4';
      rctx.fillRect(sx, sy + k, 1, 1);
    }
  }

  // Damp moss creeping along bottom of wall + horizontal mortar seams
  const mossSpecks = Math.round(46 * mossFactor);
  for (let i = 0; i < mossSpecks; i++) {
    const px = Math.floor(rng() * size);
    const py = rng() < 0.72 ? 50 + Math.floor(rng() * 14) : 15 + Math.floor(rng() * 3) * 16;
    if (py >= size) continue;
    actx.fillStyle = rng() < 0.5 ? '#263626' : '#31442f';
    actx.fillRect(px, py, 1, 1);
    rctx.fillStyle = '#f2f2f2';
    rctx.fillRect(px, py, 1, 1);
    if (rng() < 0.5 && py + 1 < size) {
      actx.fillRect(px, py + 1, 1, 1);
    }
  }

  return {
    wallMap: toTexture(albedo, { isColor: true }),
    wallBump: toTexture(bump, { isColor: false, smooth: true, mipmap: true }),
    wallNormal: heightCanvasToNormalMap(bump, 1.85, { clamp: false, smooth: true, mipmap: true }),
    wallRoughness: toTexture(rough, { isColor: false, smooth: true, mipmap: true }),
  };
}

// Dark miniature diorama full-height wall top cap (#0f141e core with subtle chiseled slate bevel)
function buildWallCapTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d');

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edgeDist = Math.min(x, y, size - 1 - x, size - 1 - y);
      const noise = Math.floor((rng() - 0.5) * 6);

      // Deep #0f141e (15, 20, 30) center with quiet chiseled bevel
      let r0 = 15;
      let g0 = 20;
      let b0 = 30;
      let h = 156;
      let rv = 240;
      if (edgeDist === 0) {
        r0 = 34;
        g0 = 41;
        b0 = 54;
        h = 142;
        rv = 212;
      } else if (edgeDist === 1 || edgeDist === 2) {
        r0 = 28;
        g0 = 34;
        b0 = 46;
        h = 204;
        rv = 220;
      } else if (edgeDist === 3 || edgeDist === 4) {
        r0 = 21;
        g0 = 27;
        b0 = 38;
        h = 180;
        rv = 230;
      } else if (edgeDist === 5) {
        r0 = 11;
        g0 = 15;
        b0 = 23;
        h = 122;
        rv = 226;
      }
      const r = clampByte(r0 + noise);
      const g = clampByte(g0 + noise);
      const b = clampByte(b0 + noise);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 1, 1);

      const hv = clampByte(h + noise);
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);

      const rByte = clampByte(rv + Math.floor(noise * 0.5));
      rctx.fillStyle = `rgb(${rByte},${rByte},${rByte})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  return {
    wallCapMap: toTexture(albedo, { isColor: true }),
    wallCapBump: toTexture(bump, { isColor: false, smooth: true, mipmap: true }),
    wallCapNormal: heightCanvasToNormalMap(bump, 1.55, { clamp: false, smooth: true, mipmap: true }),
    wallCapRoughness: toTexture(rough, { isColor: false, smooth: true, mipmap: true }),
  };
}

// Quiet dark carved-slate cut-away wall cross-section cap:
// Deep moody charcoal-slate rubble infill (#161b24-#252c38) framed by subtle dressed stone curb (#323a48)
function buildCutCapTextures(rng, theme) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const height = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  const actx = albedo.getContext('2d', { willReadFrequently: true });
  const hctx = height.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d', { willReadFrequently: true });

  const isVault = theme && theme.id === 'vault';
  const isOssuary = theme && theme.id === 'ossuary';

  // Deep quiet charcoal-slate mortar core base (#10141c)
  actx.fillStyle = isOssuary ? '#11121a' : '#10141c';
  actx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#5c5c5c';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#efefef';
  rctx.fillRect(0, 0, size, size);

  // 1. Quiet carved charcoal-slate rubble infill inside the core (x, y in 7..56), #161b24-#252c38
  const coreMin = 7;
  const coreMax = size - 7;
  const rubbleCount = 52;
  const centers = [];
  for (let i = 0; i < rubbleCount; i++) {
    centers.push({
      cx: coreMin + 2 + rng() * (coreMax - coreMin - 4),
      cy: coreMin + 2 + rng() * (coreMax - coreMin - 4),
      rx: 3.5 + rng() * 4.4,
      ry: 3.0 + rng() * 4.2,
      ang: rng() * Math.PI,
      tone: 23 + Math.floor(rng() * 11), // keeps RGB cleanly in #161b24 (22,27,36) .. #252c38 (37,44,56)
      hBase: 122 + Math.floor(rng() * 32),
    });
  }

  for (const rc of centers) {
    const ca = Math.cos(rc.ang);
    const sa = Math.sin(rc.ang);
    const bound = Math.ceil(Math.max(rc.rx, rc.ry)) + 1;
    const x0 = Math.max(coreMin, Math.floor(rc.cx - bound));
    const x1 = Math.min(coreMax - 1, Math.ceil(rc.cx + bound));
    const y0 = Math.max(coreMin, Math.floor(rc.cy - bound));
    const y1 = Math.min(coreMax - 1, Math.ceil(rc.cy + bound));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px - rc.cx;
        const dy = py - rc.cy;
        const u = (dx * ca + dy * sa) / rc.rx;
        const v = (-dx * sa + dy * ca) / rc.ry;
        // Faceted carved-slate rock distance
        const d = Math.hypot(u, v) * 0.74 + (Math.abs(u) + Math.abs(v)) * 0.22;
        if (d > 0.96) continue;

        const grain = Math.floor((rng() - 0.5) * 5);
        const facet = u + v < -0.25 ? 3 : u + v > 0.35 ? -3 : 0;
        const rimDrop = d > 0.8 ? -4 : 0;
        const base = rc.tone + grain + facet + rimDrop;

        const rr = clampByte(base + (isOssuary ? 1 : 0));
        const gg = clampByte(base + (isVault ? 7 : 5));
        const bb = clampByte(base + (isOssuary ? 13 : 15));
        actx.fillStyle = `rgb(${rr},${gg},${bb})`;
        actx.fillRect(px, py, 1, 1);

        const hv = clampByte(rc.hBase * (1.0 - Math.max(0, d - 0.5) * 0.55) + grain);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(px, py, 1, 1);

        // Low roughness variation (~0.89-0.95) so cut-away rubble stays quiet matte slate
        const rv = clampByte(234 + Math.floor((rng() - 0.5) * 12));
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(px, py, 1, 1);
      }
    }
  }

  // 2. Subtle dressed stone curb border framing the cross-section (outer 7px perimeter, centered on #323a48)
  const curbW = 7;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edgeDist = Math.min(x, y, size - 1 - x, size - 1 - y);
      if (edgeDist >= curbW) continue;

      // Dressed curb block mortar joints every 16px along the perimeter
      const alongTopBot = y < curbW || y >= size - curbW;
      const alongLeftRight = x < curbW || x >= size - curbW;
      const isJoint =
        (alongTopBot && !alongLeftRight && x % 16 === 0) ||
        (alongLeftRight && !alongTopBot && y % 16 === 0);

      const blockId = alongTopBot ? Math.floor(x / 16) : Math.floor(y / 16);
      const blockShift = ((blockId * 17 + (alongTopBot ? 3 : 11)) % 5) - 2;
      const grain = Math.floor((rng() - 0.5) * 5);

      // Dressed stone curb base centered at #323a48 (50, 58, 72)
      let base = 48 + blockShift;
      let hv = 196;
      let rv = 226;

      if (isJoint) {
        base = 22;
        hv = 104;
        rv = 232;
      } else if (edgeDist === 0) {
        // Subtle outer chamfered lip edge
        base = 54 + blockShift;
        hv = 160;
        rv = 212;
      } else if (edgeDist === 1) {
        base = 52 + blockShift;
        hv = 212;
        rv = 218;
      } else if (edgeDist === curbW - 1) {
        // Inner curb step dropping softly into the dark charcoal-slate core
        base = 29;
        hv = 138;
        rv = 230;
      } else if (edgeDist === curbW - 2) {
        base = 43 + blockShift;
        hv = 186;
        rv = 226;
      }

      const rr = clampByte(base + grain);
      const gg = clampByte(base + (isVault ? 9 : 8) + grain);
      const bb = clampByte(base + (isOssuary ? 18 : 22) + grain);
      actx.fillStyle = `rgb(${rr},${gg},${bb})`;
      actx.fillRect(x, y, 1, 1);

      const hByte = clampByte(hv + grain);
      hctx.fillStyle = `rgb(${hByte},${hByte},${hByte})`;
      hctx.fillRect(x, y, 1, 1);

      const rByte = clampByte(rv + Math.floor(grain * 0.5));
      rctx.fillStyle = `rgb(${rByte},${rByte},${rByte})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  return {
    cutCapMap: toTexture(albedo, { isColor: true }),
    cutCapNormalMap: heightCanvasToNormalMap(height, 1.75, { clamp: false, smooth: true, mipmap: true }),
    cutCapRoughness: toTexture(rough, { isColor: false, smooth: true, mipmap: true }),
  };
}

// Carved stone architectural trim with fluted channels, cornice bands & geometric diamond reliefs
function buildTrimTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d');

  for (let y = 0; y < size; y++) {
    const isCorniceGroove = y === 0 || y === 1 || y === 15 || y === 16 || y === 47 || y === 48 || y === 63;
    const isCorniceHighlight = y === 2 || y === 17 || y === 49;
    const inReliefBand = y >= 24 && y <= 39;

    for (let x = 0; x < size; x++) {
      const grain = Math.floor((rng() - 0.5) * 11);
      let base = 56;
      let h = 180;
      let rv = 228;

      if (isCorniceGroove) {
        base = 28;
        h = 64;
        rv = 172;
      } else if (isCorniceHighlight) {
        base = 69;
        h = 228;
        rv = 168;
      } else if (inReliefBand) {
        // Carved diamond/chevron architectural relief frieze
        const localY = y - 24;
        const localX = x % 16;
        const distDiamond = Math.abs(localX - 7.5) + Math.abs(localY - 7.5);
        if (localY === 0 || localY === 15) {
          base = 30;
          h = 78;
          rv = 175;
        } else if (distDiamond > 5.4 && distDiamond < 7.2) {
          base = 68;
          h = 232;
          rv = 166;
        } else if (distDiamond <= 2.4) {
          base = 66;
          h = 220;
          rv = 164;
        } else {
          base = 39;
          h = 108;
          rv = 236;
        }
      } else {
        // Fluted column ribs with chisel highlight + recessed groove
        const fx = x % 8;
        if (fx === 0) {
          base = 36;
          h = 98;
          rv = 178;
        } else if (fx === 1) {
          base = 66;
          h = 216;
          rv = 170;
        } else if (fx === 7) {
          base = 44;
          h = 132;
          rv = 210;
        } else {
          base = 56;
          h = 184;
          rv = 230;
        }
      }

      const r = clampByte(base + grain);
      const g = clampByte(base + 4 + grain);
      const b = clampByte(base + 10 + grain);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 1, 1);

      const hv = clampByte(h + grain);
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);

      const rByte = clampByte(rv + grain);
      rctx.fillStyle = `rgb(${rByte},${rByte},${rByte})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  return {
    trimMap: toTexture(albedo, { isColor: true }),
    trimBump: toTexture(bump, { isColor: false, smooth: true, mipmap: true }),
    trimNormal: heightCanvasToNormalMap(bump, 1.72, { clamp: false, smooth: true, mipmap: true }),
    trimRoughness: toTexture(rough, { isColor: false, smooth: true, mipmap: true }),
  };
}

function buildWoodTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d');

  const plankWidth = 16;
  const plankTones = [
    [62, 43, 29],
    [51, 35, 23],
    [68, 47, 32],
    [47, 33, 22],
  ];

  const knots = [
    { px: 7, py: 22, r: 3.2 },
    { px: 25, py: 44, r: 2.8 },
    { px: 40, py: 18, r: 3.0 },
    { px: 55, py: 38, r: 2.6 },
  ];

  for (let x = 0; x < size; x++) {
    const plankIdx = Math.floor(x / plankWidth);
    const localX = x % plankWidth;
    const isSeam = localX === 0 || localX === plankWidth - 1;
    const isChamfer = localX === 1 || localX === plankWidth - 2;
    const tone = plankTones[plankIdx % plankTones.length];
    const streak = Math.floor((rng() - 0.5) * 10);

    for (let y = 0; y < size; y++) {
      if (isSeam) {
        actx.fillStyle = '#140c07';
        actx.fillRect(x, y, 1, 1);
        bctx.fillStyle = '#181818';
        bctx.fillRect(x, y, 1, 1);
        rctx.fillStyle = '#f0f0f0';
        rctx.fillRect(x, y, 1, 1);
        continue;
      }

      const wave = Math.sin(y * 0.28 + plankIdx * 2.1 + localX * 0.45) * 5.5;
      const fiber = Math.sin(x * 1.45 + Math.sin(y * 0.14) * 1.8) * 3.5;
      let knotDelta = 0;
      for (const kn of knots) {
        const kd = Math.hypot((x - kn.px) * 1.5, y - kn.py);
        if (kd < kn.r * 1.5) {
          knotDelta -= Math.floor((1.0 - kd / (kn.r * 1.5)) * 18);
        }
      }

      const chamferDelta = isChamfer ? (localX === 1 ? 6 : -7) : 0;
      const grain = Math.floor((rng() - 0.5) * 8 + wave + fiber + streak * 0.6 + knotDelta + chamferDelta);
      const rr = clampByte(tone[0] + grain);
      const gg = clampByte(tone[1] + Math.floor(grain * 0.78));
      const bb = clampByte(tone[2] + Math.floor(grain * 0.55));
      actx.fillStyle = `rgb(${rr},${gg},${bb})`;
      actx.fillRect(x, y, 1, 1);

      const hv = clampByte(156 + Math.floor(grain * 2));
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);

      // Aged rough wood ~0.82-0.93, slightly smoother along worn chamfers
      const rv = clampByte((isChamfer ? 196 : 226) - Math.floor(fiber * 2) + Math.floor((rng() - 0.5) * 14));
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  // Dark iron nail heads & subtle countersunk shadow near top & bottom of each plank
  for (let p = 0; p < 4; p++) {
    const nx1 = p * plankWidth + 4;
    const nx2 = p * plankWidth + 11;
    for (const ny of [5, size - 7]) {
      for (const nx of [nx1, nx2]) {
        actx.fillStyle = '#15100c';
        actx.fillRect(nx - 1, ny + 1, 3, 2);
        actx.fillStyle = '#2a2e36';
        actx.fillRect(nx, ny, 2, 2);
        actx.fillStyle = '#4e5561';
        actx.fillRect(nx, ny, 1, 1);
        bctx.fillStyle = '#ececec';
        bctx.fillRect(nx, ny, 2, 2);
        rctx.fillStyle = '#707070'; // iron nail glint
        rctx.fillRect(nx, ny, 2, 2);
      }
    }
  }

  return {
    woodMap: toTexture(albedo, { isColor: true }),
    woodBump: toTexture(bump, { isColor: false, smooth: true, mipmap: true }),
    woodNormal: heightCanvasToNormalMap(bump, 1.48, { clamp: false, smooth: true, mipmap: true }),
    woodRoughness: toTexture(rough, { isColor: false, smooth: true, mipmap: true }),
  };
}

// Forged banded iron grain with hammered dimples, horizontal strap seams, rivets & mottled rust
function buildIronTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d');

  for (let y = 0; y < size; y++) {
    const isBandEdge = y === 0 || y === 15 || y === 16 || y === 47 || y === 48 || y === 63;
    const isBandHighlight = y === 1 || y === 17 || y === 49;
    const bandTone = y >= 16 && y < 48 ? 4 : 0;

    for (let x = 0; x < size; x++) {
      const brushed = Math.sin(y * 0.9 + Math.sin(x * 0.25) * 1.2) * 4;
      const hammer = Math.floor((rng() - 0.5) * 15);
      let base = 44 + bandTone + brushed;
      let h = 152 + Math.floor(hammer * 2);
      let rv = 216 + Math.floor((rng() - 0.5) * 28); // calibrated for ironMat roughness: 0.38 (~0.30-0.35 effective)

      if (isBandEdge) {
        base = 24;
        h = 74;
        rv = 244;
      } else if (isBandHighlight) {
        base = 64;
        h = 204;
        rv = 182; // burnished strap rim catches crypt env & firelight
      }

      const r = clampByte(base + hammer);
      const g = clampByte(base + 3 + hammer);
      const b = clampByte(base + 9 + hammer);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 1, 1);

      const hv = clampByte(h);
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);

      const rByte = clampByte(rv);
      rctx.fillStyle = `rgb(${rByte},${rByte},${rByte})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  // Forged iron rivets along iron band seams
  for (const ry of [7, 24, 39, 55]) {
    for (let rx = 6; rx < size; rx += 16) {
      actx.fillStyle = '#1b1e24';
      actx.fillRect(rx - 1, ry - 1, 4, 4);
      actx.fillStyle = '#5a626e';
      actx.fillRect(rx, ry, 2, 2);
      actx.fillStyle = '#7e8896';
      actx.fillRect(rx, ry, 1, 1);
      bctx.fillStyle = '#f0f0f0';
      bctx.fillRect(rx, ry, 2, 2);
      rctx.fillStyle = '#a0a0a0'; // polished rivet highlight
      rctx.fillRect(rx, ry, 2, 2);
    }
  }

  // Mottled rough rust clusters
  for (let c = 0; c < 18; c++) {
    const cx = Math.floor(rng() * size);
    const cy = Math.floor(rng() * size);
    const rad = 2 + Math.floor(rng() * 5);
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (dx * dx + dy * dy > rad * rad) continue;
        if (rng() > 0.6) continue;
        const px = (cx + dx + size) % size;
        const py = (cy + dy + size) % size;
        const rr = clampByte(86 + Math.floor(rng() * 28));
        const gg = clampByte(45 + Math.floor(rng() * 16));
        const bb = clampByte(27 + Math.floor(rng() * 12));
        actx.fillStyle = `rgb(${rr},${gg},${bb})`;
        actx.fillRect(px, py, 1, 1);

        const h = clampByte(104 + Math.floor(rng() * 32));
        bctx.fillStyle = `rgb(${h},${h},${h})`;
        bctx.fillRect(px, py, 1, 1);

        // Rust sits at max roughness multiplier contrasting against burnished hammered iron
        const rv = clampByte(246 + Math.floor(rng() * 9));
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(px, py, 1, 1);
      }
    }
  }

  return {
    ironMap: toTexture(albedo, { isColor: true }),
    ironBump: toTexture(bump, { isColor: false, smooth: true, mipmap: true }),
    ironNormal: heightCanvasToNormalMap(bump, 1.60, { clamp: false, smooth: true, mipmap: true }),
    ironRoughness: toTexture(rough, { isColor: false, smooth: true, mipmap: true }),
  };
}

// Subtle charcoal soot scorch plume rising above wall-mounted torches
function buildSootTexture(rng) {
  const w = 64;
  const h = 96;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  for (let i = 0; i < 6; i++) {
    const y = h * (0.72 - i * 0.11);
    const rx = 14 + i * 2.2;
    const ry = 18 + i * 2.5;
    const alpha = Math.max(0.05, 0.34 - i * 0.048);
    ctx.save();
    ctx.translate(cx + (rng() - 0.5) * 4, y);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
    grad.addColorStop(0, `rgba(6, 7, 10, ${alpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(10, 11, 14, ${(alpha * 0.45).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(10, 11, 14, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return toTexture(canvas, { isColor: true, clamp: true, smooth: true });
}

function buildBannerTexture(rng, variant) {
  const w = 48;
  const h = 80;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const primary = variant === 0 ? [82, 34, 38] : [39, 51, 68];
  const darkShade = variant === 0 ? [54, 21, 24] : [26, 34, 47];
  const trim = [122, 99, 56];

  const bottomEdge = new Array(w);
  for (let x = 0; x < w; x++) {
    const distCenter = Math.abs(x - w / 2) / (w / 2);
    const vCut = Math.floor(distCenter * 12);
    const tear = Math.floor(rng() * 7) - (x % 7 === 0 ? 5 : 0);
    bottomEdge[x] = h - 4 - vCut - Math.max(0, tear);
  }

  for (let y = 0; y < h; y++) {
    for (let x = 2; x < w - 2; x++) {
      if (y > bottomEdge[x]) continue;
      if (y > h - 22 && rng() < 0.03) continue;

      const grime = Math.floor((y / h) * 18);
      const weave = ((x + y) % 2 === 0 ? 3 : -3) + Math.floor((rng() - 0.5) * 9);
      const isBorder = x === 5 || x === 6 || x === w - 6 || x === w - 7 || y === 4 || y === 5;
      const isEdgeShade = x < 5 || x >= w - 5;

      let col = primary;
      if (isBorder) col = trim;
      else if (isEdgeShade) col = darkShade;

      const r = clampByte(col[0] + weave - grime);
      const g = clampByte(col[1] + weave - grime);
      const b = clampByte(col[2] + weave - grime);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  ctx.fillStyle = 'rgba(130, 106, 62, 0.78)';
  const cx = Math.floor(w / 2);
  if (variant === 0) {
    ctx.fillRect(cx - 1, 16, 3, 34);
    ctx.fillRect(cx - 8, 25, 17, 3);
    ctx.fillRect(cx - 3, 14, 7, 3);
  } else {
    for (let dy = -12; dy <= 12; dy++) {
      const span = 12 - Math.abs(dy);
      ctx.fillRect(cx - span, 32 + dy, span * 2 + 1, 1);
    }
    ctx.fillStyle = 'rgba(32, 42, 56, 0.85)';
    for (let dy = -8; dy <= 8; dy++) {
      const span = 8 - Math.abs(dy);
      ctx.fillRect(cx - span, 32 + dy, span * 2 + 1, 1);
    }
    ctx.fillStyle = 'rgba(130, 106, 62, 0.8)';
    ctx.fillRect(cx - 1, 25, 3, 15);
    ctx.fillRect(cx - 6, 31, 13, 3);
  }

  return toTexture(canvas, { isColor: true, clamp: true });
}

function buildRuneCircleTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62);
  grad.addColorStop(0, 'rgba(145, 224, 255, 0.58)');
  grad.addColorStop(0.45, 'rgba(48, 146, 240, 0.30)');
  grad.addColorStop(0.82, 'rgba(30, 100, 195, 0.14)');
  grad.addColorStop(1, 'rgba(20, 60, 140, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#6ad0ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#3b9be8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#8ee2ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#7cd8ff';
  ctx.lineWidth = 1.5;
  for (let rot = 0; rot < 2; rot++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3 + (rot * Math.PI) / 3 - Math.PI / 2;
      const x = cx + Math.cos(a) * 43;
      const y = cy + Math.sin(a) * 43;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = '#b4ecff';
  ctx.lineWidth = 1.5;
  const glyphCount = 12;
  for (let i = 0; i < glyphCount; i++) {
    const a = (i / glyphCount) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * 47;
    const y1 = cy + Math.sin(a) * 47;
    const x2 = cx + Math.cos(a) * 54;
    const y2 = cy + Math.sin(a) * 54;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    const a2 = a + 0.1;
    ctx.moveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5);
    ctx.lineTo(cx + Math.cos(a2) * 53, cy + Math.sin(a2) * 53);
    ctx.stroke();
  }

  ctx.fillStyle = '#c8f2ff';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();

  return toTexture(canvas, { isColor: true, clamp: true });
}

function buildRuneOuterRingTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 62);
  grad.addColorStop(0.0, 'rgba(60, 168, 255, 0)');
  grad.addColorStop(0.42, 'rgba(92, 198, 255, 0.28)');
  grad.addColorStop(0.75, 'rgba(130, 224, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(40, 120, 220, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#9be8ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#58bcff';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 49, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#d4f6ff';
  ctx.fillStyle = '#b4eeff';
  ctx.lineWidth = 1.4;
  const marks = 16;
  for (let i = 0; i < marks; i++) {
    const a = (i / marks) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    if (i % 4 === 0) {
      const nx = cx + ca * 53.5;
      const ny = cy + sa * 53.5;
      ctx.beginPath();
      ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx + ca * 50.5, cy + sa * 50.5);
      ctx.lineTo(cx + ca * 56.5, cy + sa * 56.5);
      const aOff = a + (i % 2 === 0 ? 0.08 : -0.08);
      ctx.moveTo(cx + ca * 53.5, cy + sa * 53.5);
      ctx.lineTo(cx + Math.cos(aOff) * 56.5, cy + Math.sin(aOff) * 56.5);
      ctx.stroke();
    }
  }

  return toTexture(canvas, { isColor: true, clamp: true });
}

function buildPuddleAlphaTexture(rng) {
  const size = 64;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const lobes = [
    { x: cx, y: cy, rx: 22, ry: 17 },
    { x: cx - 10, y: cy - 5, rx: 14, ry: 11 },
    { x: cx + 11, y: cy + 6, rx: 15, ry: 10 },
    { x: cx + 6, y: cy - 9, rx: 11, ry: 9 },
    { x: cx - 8, y: cy + 8, rx: 12, ry: 9 },
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let best = 99;
      for (const l of lobes) {
        const dx = (x - l.x) / l.rx;
        const dy = (y - l.y) / l.ry;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < best) best = d;
      }
      const edgeNoise = (rng() - 0.5) * 0.14;
      const dist = best + edgeNoise;
      if (dist < 0.85) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, 1, 1);
      } else if (dist < 1.0) {
        const v = clampByte((1.0 - (dist - 0.85) / 0.15) * 210);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  return toTexture(canvas, { isColor: false, clamp: true });
}

// Seamlessly tiling subtle water ripple height + normal textures for animated firelight-catching puddles
function buildPuddleRippleTextures() {
  const size = 64;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const TAU = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * TAU;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      const w1 = Math.sin(u * 2.0 + v * 1.0) * 0.34;
      const w2 = Math.cos(u * 1.0 - v * 3.0) * 0.28;
      const w3 = Math.sin(u * 4.0 + v * 3.0 + 1.1) * 0.18;
      const w4 = Math.cos(u * 3.0 + v * 5.0 - 0.6) * 0.12;
      const w5 = Math.sin(Math.hypot(Math.sin(u), Math.sin(v)) * 4.0) * 0.14;
      const h = clampByte(128 + (w1 + w2 + w3 + w4 + w5) * 92);

      const idx = (y * size + x) * 4;
      data[idx] = h;
      data[idx + 1] = h;
      data[idx + 2] = h;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return {
    puddleRippleBump: toTexture(canvas, { isColor: false, repeatX: 2.2, repeatY: 2.2, clamp: false, smooth: true, mipmap: true }),
    puddleRippleNormal: heightCanvasToNormalMap(canvas, 1.05, { repeatX: 2.2, repeatY: 2.2, clamp: false, smooth: true, mipmap: true }),
  };
}

function buildCobwebTexture() {
  const size = 64;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(170, 178, 188, 0.78)';
  ctx.lineWidth = 1;

  const rays = 6;
  for (let i = 0; i <= rays; i++) {
    const a = (i / rays) * (Math.PI * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 62, Math.sin(a) * 62);
    ctx.stroke();
  }

  const rings = [14, 26, 39, 52];
  for (const r of rings) {
    for (let i = 0; i < rays; i++) {
      if (r === 52 && (i === 1 || i === 4)) continue;
      const a1 = (i / rays) * (Math.PI * 0.5);
      const a2 = ((i + 1) / rays) * (Math.PI * 0.5);
      const x1 = Math.cos(a1) * r;
      const y1 = Math.sin(a1) * r;
      const x2 = Math.cos(a2) * r;
      const y2 = Math.sin(a2) * r;
      const mx = (x1 + x2) * 0.44;
      const my = (y1 + y2) * 0.44;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();
    }
  }

  return toTexture(canvas, { isColor: true, clamp: true });
}

function buildMoonPoolTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 60);
  grad.addColorStop(0, 'rgba(210, 234, 255, 0.90)');
  grad.addColorStop(0.46, 'rgba(116, 174, 245, 0.58)');
  grad.addColorStop(0.82, 'rgba(72, 128, 210, 0.24)');
  grad.addColorStop(1, 'rgba(48, 92, 160, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  const barStep = 22;
  for (let p = 18; p < size - 14; p += barStep) {
    ctx.fillRect(p - 1, 0, 8, size);
    ctx.fillRect(0, p - 1, size, 8);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
  for (let p = 18; p < size - 14; p += barStep) {
    ctx.fillRect(p, 0, 6, size);
    ctx.fillRect(0, p, size, 6);
  }
  ctx.globalCompositeOperation = 'source-over';

  return toTexture(canvas, { isColor: true, clamp: true });
}

function buildMoonShaftTexture() {
  const w = 128;
  const h = 128;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0.0, 'rgba(170, 214, 255, 0.0)');
  vGrad.addColorStop(0.16, 'rgba(176, 218, 255, 0.62)');
  vGrad.addColorStop(0.55, 'rgba(130, 186, 250, 0.52)');
  vGrad.addColorStop(0.88, 'rgba(108, 166, 240, 0.28)');
  vGrad.addColorStop(1.0, 'rgba(92, 148, 224, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'destination-in';
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x / w) * Math.PI * 2;
      const streak = 0.62 + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(u * 6.0), 1.4);
      const a = clampByte(streak * 255);
      const idx = (y * w + x) * 4;
      d[idx] = 255;
      d[idx + 1] = 255;
      d[idx + 2] = 255;
      d[idx + 3] = a;
    }
  }
  const maskCanvas = makeCanvas(w, h);
  maskCanvas.getContext('2d').putImageData(img, 0, 0);
  ctx.drawImage(maskCanvas, 0, 0);
  ctx.globalCompositeOperation = 'source-over';

  return toTexture(canvas, { isColor: true, clamp: false, smooth: true });
}

function buildSpikePlateTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d', { willReadFrequently: true });
  const rctx = rough.getContext('2d');

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const border = x < 3 || y < 3 || x >= size - 3 || y >= size - 3;
      const n = Math.floor((rng() - 0.5) * 14);
      const base = border ? 32 : 44;
      const rust = rng() < 0.18 ? 16 : 0;
      actx.fillStyle = `rgb(${clampByte(base + n + rust)},${clampByte(base + n)},${clampByte(base + 4 + n - Math.floor(rust * 0.5))})`;
      actx.fillRect(x, y, 1, 1);

      const h = clampByte((border ? 195 : 155) + n);
      bctx.fillStyle = `rgb(${h},${h},${h})`;
      bctx.fillRect(x, y, 1, 1);

      const rv = clampByte((rust > 0 ? 250 : border ? 202 : 224) + n);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, 1, 1);
    }
  }

  const coords = [16, 32, 48];
  for (const cy of coords) {
    for (const cx of coords) {
      actx.fillStyle = '#555d66';
      actx.beginPath();
      actx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      actx.fill();

      actx.fillStyle = '#0c0f14';
      actx.beginPath();
      actx.arc(cx, cy, 3.0, 0, Math.PI * 2);
      actx.fill();

      bctx.fillStyle = '#141414';
      bctx.beginPath();
      bctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      bctx.fill();

      rctx.fillStyle = '#b8b8b8';
      rctx.beginPath();
      rctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  for (const bx of [6, size - 8]) {
    for (const by of [6, size - 8]) {
      actx.fillStyle = '#656c75';
      actx.fillRect(bx, by, 2, 2);
      bctx.fillStyle = '#ffffff';
      bctx.fillRect(bx, by, 2, 2);
      rctx.fillStyle = '#a4a4a4';
      rctx.fillRect(bx, by, 2, 2);
    }
  }

  return {
    spikePlateMap: toTexture(albedo, { isColor: true, clamp: true }),
    spikePlateBump: toTexture(bump, { isColor: false, clamp: true, smooth: true, mipmap: true }),
    spikePlateNormal: heightCanvasToNormalMap(bump, 1.55, { clamp: true, smooth: true, mipmap: true }),
    spikePlateRoughness: toTexture(rough, { isColor: false, clamp: true, smooth: true, mipmap: true }),
  };
}

// Cracked glowing floor ember fissure textures for Depth 3+ Ossuary rooms
function buildEmberFissureTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const emissive = makeCanvas(size, size);
  const height = makeCanvas(size, size);

  const actx = albedo.getContext('2d');
  const ectx = emissive.getContext('2d');
  const hctx = height.getContext('2d', { willReadFrequently: true });

  actx.clearRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#909090';
  hctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Soft charred stone halo around the fissure opening
  const charGrad = actx.createRadialGradient(cx, cy, 5, cx, cy, 29);
  charGrad.addColorStop(0.0, 'rgba(18, 12, 12, 0.94)');
  charGrad.addColorStop(0.55, 'rgba(20, 14, 16, 0.72)');
  charGrad.addColorStop(0.85, 'rgba(16, 13, 18, 0.28)');
  charGrad.addColorStop(1.0, 'rgba(16, 13, 18, 0.0)');
  actx.fillStyle = charGrad;
  actx.fillRect(0, 0, size, size);

  // Branching jagged molten fissures radiating from central ember pocket
  const branches = 5;
  for (let b = 0; b < branches; b++) {
    let ang = (b / branches) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    let x = cx + (rng() - 0.5) * 4;
    let y = cy + (rng() - 0.5) * 4;
    const steps = 14 + Math.floor(rng() * 10);

    for (let s = 0; s < steps; s++) {
      const fade = 1.0 - s / steps;
      const wCrack = Math.max(1, Math.round(1.2 + fade * 2.4));

      // Charred stone rim + deep fissure height drop
      actx.fillStyle = 'rgba(22, 12, 10, 0.92)';
      actx.fillRect(Math.round(x) - 1, Math.round(y) - 1, wCrack + 2, wCrack + 2);
      hctx.fillStyle = '#181818';
      hctx.fillRect(Math.round(x), Math.round(y), wCrack, wCrack);

      // Molten ember core glow
      const rCol = clampByte(195 + fade * 60);
      const gCol = clampByte(44 + fade * 120);
      const bCol = clampByte(8 + fade * 24);
      actx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
      actx.fillRect(Math.round(x), Math.round(y), Math.max(1, wCrack - 1), Math.max(1, wCrack - 1));

      ectx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
      ectx.fillRect(Math.round(x), Math.round(y), wCrack, wCrack);

      ang += (rng() - 0.5) * 0.55;
      x += Math.cos(ang) * 1.45;
      y += Math.sin(ang) * 1.45;
      if (x < 4 || x >= size - 4 || y < 4 || y >= size - 4) break;
    }
  }

  // Hot glowing central coal pocket
  const coreGrad = ectx.createRadialGradient(cx, cy, 1, cx, cy, 12);
  coreGrad.addColorStop(0, 'rgba(255, 200, 92, 1.0)');
  coreGrad.addColorStop(0.45, 'rgba(245, 92, 20, 0.85)');
  coreGrad.addColorStop(1, 'rgba(180, 32, 6, 0.0)');
  ectx.fillStyle = coreGrad;
  ectx.beginPath();
  ectx.arc(cx, cy, 12, 0, Math.PI * 2);
  ectx.fill();

  return {
    emberFissureMap: toTexture(albedo, { isColor: true, clamp: true }),
    emberFissureEmissive: toTexture(emissive, { isColor: true, clamp: true, smooth: true }),
    emberFissureNormal: heightCanvasToNormalMap(height, 1.45, { clamp: true, smooth: true, mipmap: true }),
  };
}

export function createDungeonTextures(seed = 1, theme = null) {
  const rng = createRng((seed * 7919 + 1337) >>> 0);

  const flagstone = buildFlagstoneVariants(rng, theme);
  const wall = buildWallTextures(rng, theme);
  const wallCap = buildWallCapTextures(rng);
  const cutCap = buildCutCapTextures(rng, theme);
  const trim = buildTrimTextures(rng);
  const wood = buildWoodTextures(rng);
  const iron = buildIronTextures(rng);
  const sootMap = buildSootTexture(rng);
  const banner0 = buildBannerTexture(rng, 0);
  const banner1 = buildBannerTexture(rng, 1);
  const runeMap = buildRuneCircleTexture();
  const runeRingMap = buildRuneOuterRingTexture();
  const puddleAlpha = buildPuddleAlphaTexture(rng);
  const puddleRipples = buildPuddleRippleTextures();
  const cobwebMap = buildCobwebTexture();
  const moonPoolMap = buildMoonPoolTexture();
  const moonShaftMap = buildMoonShaftTexture();
  const softGlowMap = createSoftGlowTexture();
  const spikePlate = buildSpikePlateTextures(rng);
  const emberFissure = buildEmberFissureTextures(rng);

  const allTextures = [];
  for (const fv of flagstone.floorVariants) {
    allTextures.push(fv.map, fv.bumpMap, fv.normalMap, fv.roughnessMap);
    if (fv.emissiveMap) allTextures.push(fv.emissiveMap);
  }
  allTextures.push(
    wall.wallMap,
    wall.wallBump,
    wall.wallNormal,
    wall.wallRoughness,
    wallCap.wallCapMap,
    wallCap.wallCapBump,
    wallCap.wallCapNormal,
    wallCap.wallCapRoughness,
    cutCap.cutCapMap,
    cutCap.cutCapNormalMap,
    cutCap.cutCapRoughness,
    trim.trimMap,
    trim.trimBump,
    trim.trimNormal,
    trim.trimRoughness,
    wood.woodMap,
    wood.woodBump,
    wood.woodNormal,
    wood.woodRoughness,
    iron.ironMap,
    iron.ironBump,
    iron.ironNormal,
    iron.ironRoughness,
    sootMap,
    banner0,
    banner1,
    runeMap,
    runeRingMap,
    puddleAlpha,
    puddleRipples.puddleRippleBump,
    puddleRipples.puddleRippleNormal,
    cobwebMap,
    moonPoolMap,
    moonShaftMap,
    softGlowMap,
    spikePlate.spikePlateMap,
    spikePlate.spikePlateBump,
    spikePlate.spikePlateNormal,
    spikePlate.spikePlateRoughness,
    emberFissure.emberFissureMap,
    emberFissure.emberFissureEmissive,
    emberFissure.emberFissureNormal
  );

  return {
    ...flagstone,
    ...wall,
    ...wallCap,
    ...cutCap,
    ...trim,
    ...wood,
    ...iron,
    sootMap,
    bannerMaps: [banner0, banner1],
    runeMap,
    runeRingMap,
    puddleAlpha,
    ...puddleRipples,
    cobwebMap,
    moonPoolMap,
    moonShaftMap,
    softGlowMap,
    ...spikePlate,
    ...emberFissure,
    dispose() {
      const disposed = new Set();
      for (const t of allTextures) {
        if (t && !disposed.has(t) && typeof t.dispose === 'function') {
          t.dispose();
          disposed.add(t);
        }
      }
    },
  };
}
