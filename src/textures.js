// Procedural gritty pixel-crafted CanvasTextures for TORCHLIGHT DEPTHS.
// Accesses Three.js strictly via globalThis.THREE.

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

function toTexture(canvas, { isColor = true, repeatX = 1, repeatY = 1, clamp = false, smooth = false } = {}) {
  const THREE = globalThis.THREE;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  tex.minFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (isColor && 'SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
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

function buildFlagstoneTextures(rng, theme) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  const actx = albedo.getContext('2d', { willReadFrequently: true });
  const bctx = bump.getContext('2d');
  const rctx = rough.getContext('2d');

  const mossFactor = theme && typeof theme.mossFactor === 'number' ? theme.mossFactor : 1.0;
  const isVault = theme && theme.id === 'vault';
  const isOssuary = theme && theme.id === 'ossuary';

  // Deeper recessed cold mortar crevices
  actx.fillStyle = isOssuary ? '#111118' : isVault ? '#0e1519' : '#0f131a';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#121212';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#f8f8f8'; // ~0.97 roughness in deep mortar
  rctx.fillRect(0, 0, size, size);

  // Hand-crafted interlocking flagstone layout (tiling cleanly)
  const stones = [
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
  ];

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

  for (const st of stones) {
    const base = palette[Math.floor(rng() * palette.length)];
    const shift = Math.floor((rng() - 0.5) * 12);
    const r0 = clampByte(base[0] + shift);
    const g0 = clampByte(base[1] + shift);
    const b0 = clampByte(base[2] + shift);
    const stoneRoughBase = 216 + Math.floor(rng() * 18); // subtle worn sheen variation between slabs

    for (let py = st.y; py < st.y + st.h; py++) {
      for (let px = st.x; px < st.x + st.w; px++) {
        const lx = px - st.x;
        const ly = py - st.y;
        const isCorner = (lx === 0 || lx === st.w - 1) && (ly === 0 || ly === st.h - 1);
        if (isCorner && rng() < 0.78) continue;

        // Occasional chipped perimeter notch for aged medieval stonework
        const onOuterEdge = lx === 0 || ly === 0 || lx === st.w - 1 || ly === st.h - 1;
        if (onOuterEdge && rng() < 0.08) continue;

        const grain = Math.floor((rng() - 0.5) * 13);
        const fleck = rng() < 0.045 ? 10 : rng() < 0.05 ? -9 : 0;
        let bevel = 0;
        let heightVal = 176 + Math.floor((rng() - 0.5) * 28);
        let roughDelta = 0;

        if (ly === 0 || lx === 0) {
          // Crisp weathered top-left edge highlight catching firelight
          bevel = 13 + (rng() < 0.35 ? 5 : 0);
          heightVal = 220;
          roughDelta = -12;
        } else if (ly === 1 || lx === 1) {
          bevel = 4;
          heightVal = 196;
        } else if (ly === st.h - 1 || lx === st.w - 1) {
          // Deep crevice shadow along bottom-right edge
          bevel = -15;
          heightVal = 92;
          roughDelta = 14;
        } else if (ly === st.h - 2 || lx === st.w - 2) {
          bevel = -5;
          heightVal = 145;
        }

        const rr = clampByte(r0 + grain + bevel + fleck);
        const gg = clampByte(g0 + grain + bevel + fleck);
        const bb = clampByte(b0 + grain + bevel + fleck + (bevel > 0 ? 3 : 0));

        actx.fillStyle = `rgb(${rr},${gg},${bb})`;
        actx.fillRect(px, py, 1, 1);

        const hv = clampByte(heightVal);
        bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        bctx.fillRect(px, py, 1, 1);

        // Matte worn stone roughness ~0.82 - 0.95 (210..244)
        const rv = clampByte(stoneRoughBase + roughDelta + Math.floor((rng() - 0.5) * 16));
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(px, py, 1, 1);
      }
    }

    // Hairline cracks inside medium/large flagstones with subtle weathered edge highlight
    if (st.w >= 14 && st.h >= 11 && rng() < 0.68) {
      let cx = st.x + 2 + Math.floor(rng() * (st.w - 4));
      let cy = st.y + 2 + Math.floor(rng() * (st.h - 4));
      const len = 5 + Math.floor(rng() * 9);
      for (let k = 0; k < len; k++) {
        if (cx >= st.x + 1 && cx < st.x + st.w - 1 && cy >= st.y + 1 && cy < st.y + st.h - 1) {
          actx.fillStyle = '#151a22';
          actx.fillRect(cx, cy, 1, 1);
          bctx.fillStyle = '#242424';
          bctx.fillRect(cx, cy, 1, 1);
          rctx.fillStyle = '#f4f4f4';
          rctx.fillRect(cx, cy, 1, 1);

          // Tiny worn rim highlight beside crack
          if (cx + 1 < st.x + st.w - 1 && rng() < 0.45) {
            actx.fillStyle = `rgb(${clampByte(r0 + 11)},${clampByte(g0 + 12)},${clampByte(b0 + 14)})`;
            actx.fillRect(cx + 1, cy, 1, 1);
          }

          // Occasional mossy speck tucked right inside the stone crack
          if (rng() < 0.16 * mossFactor) {
            const mr = clampByte(36 + Math.floor(rng() * 14));
            const mg = clampByte(56 + Math.floor(rng() * 18));
            const mb = clampByte(35 + Math.floor(rng() * 12));
            actx.fillStyle = `rgb(${mr},${mg},${mb})`;
            actx.fillRect(cx, cy, 1, 1);
          }
        }
        cx += rng() < 0.62 ? (rng() < 0.5 ? 1 : -1) : 0;
        cy += rng() < 0.65 ? 1 : 0;
      }
    }
  }

  // Desaturated moss patches nestled in mortar crevices (scaled by depth theme)
  const mossClusters = Math.round(13 * mossFactor);
  for (let m = 0; m < mossClusters; m++) {
    const mx = Math.floor(rng() * size);
    const my = Math.floor(rng() * size);
    const count = 4 + Math.floor(rng() * 7);
    for (let k = 0; k < count; k++) {
      const px = (mx + Math.floor((rng() - 0.5) * 6) + size) % size;
      const py = (my + Math.floor((rng() - 0.5) * 6) + size) % size;
      const sample = actx.getImageData(px, py, 1, 1).data;
      if (sample[0] < 46 || rng() < 0.24) {
        const mr = clampByte(34 + Math.floor(rng() * 16));
        const mg = clampByte(52 + Math.floor(rng() * 22));
        const mb = clampByte(34 + Math.floor(rng() * 14));
        actx.fillStyle = `rgb(${mr},${mg},${mb})`;
        actx.fillRect(px, py, 1, 1);
        bctx.fillStyle = '#929292';
        bctx.fillRect(px, py, 1, 1);
        rctx.fillStyle = '#f6f6f6';
        rctx.fillRect(px, py, 1, 1);
      }
    }
  }

  // Subtle dark ash/char dust in crevices on Ossuary depths
  if (isOssuary) {
    for (let a = 0; a < 28; a++) {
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
    floorMap: toTexture(albedo, { isColor: true }),
    floorBump: toTexture(bump, { isColor: false }),
    floorRoughness: toTexture(rough, { isColor: false }),
  };
}

function buildWallTextures(rng, theme) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  const actx = albedo.getContext('2d', { willReadFrequently: true });
  const bctx = bump.getContext('2d');
  const rctx = rough.getContext('2d');

  const mossFactor = theme && typeof theme.mossFactor === 'number' ? theme.mossFactor : 1.0;
  const isVault = theme && theme.id === 'vault';
  const isOssuary = theme && theme.id === 'ossuary';

  // Deep shadow mortar
  actx.fillStyle = isOssuary ? '#0f1017' : '#0e1319';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#121212';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#f6f6f6';
  rctx.fillRect(0, 0, size, size);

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

      for (let py = curY; py < curY + rh && py < size; py++) {
        for (let px = Math.max(0, curX); px < Math.min(size, curX + bw - 2); px++) {
          const localX = px - curX;
          const localY = py - curY;
          const isCorner = (localX === 0 || localX === bw - 3) && (localY === 0 || localY === rh - 1);
          if (isCorner && rng() < 0.6) continue;

          const grain = Math.floor((rng() - 0.5) * 14);
          const pit = rng() < 0.04 ? -12 : rng() < 0.035 ? 9 : 0;
          let bevel = 0;
          let h = 176 + Math.floor((rng() - 0.5) * 32);

          if (localY === 0 || localX === 0) {
            bevel = 12 + (localY === 0 ? 3 : 0);
            h = 224;
          } else if (localY === 1) {
            bevel = 4;
            h = 198;
          } else if (localY === rh - 1 || localX === bw - 3) {
            bevel = -14;
            h = 88;
          } else if (localY === rh - 2) {
            bevel = -5;
            h = 140;
          }

          // Vertical dampness gradient near floor
          const damp = py > 44 ? -Math.floor((py - 44) * 0.72) : 0;

          const rr = clampByte(baseTone + grain + bevel + pit + grimeBottom + damp);
          const gg = clampByte(baseTone + greenShift + grain + bevel + pit + grimeBottom + damp);
          const bb = clampByte(baseTone + coldBlue + grain + bevel + pit + grimeBottom + damp);

          actx.fillStyle = `rgb(${rr},${gg},${bb})`;
          actx.fillRect(px, py, 1, 1);

          const hv = clampByte(h + pit * 2);
          bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
          bctx.fillRect(px, py, 1, 1);

          const rv = clampByte(222 + Math.floor(rng() * 22) - (bevel > 0 ? 10 : 0));
          rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
          rctx.fillRect(px, py, 1, 1);
        }
      }

      // Deeper vertical weathered stone crack
      if (rng() < 0.44) {
        const cx = curX + 4 + Math.floor(rng() * Math.max(2, bw - 8));
        if (cx > 1 && cx < size - 2) {
          for (let k = 0; k < Math.min(rh - 1, 8); k++) {
            const py = curY + 1 + k;
            const px = cx + (k > 3 ? (rng() < 0.5 ? 1 : -1) : 0);
            if (px >= 0 && px < size && py < size) {
              actx.fillStyle = '#131820';
              actx.fillRect(px, py, 1, 1);
              bctx.fillStyle = '#222222';
              bctx.fillRect(px, py, 1, 1);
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
    }
  }

  // Damp moss creeping along bottom of wall + horizontal mortar seams
  const mossSpecks = Math.round(44 * mossFactor);
  for (let i = 0; i < mossSpecks; i++) {
    const px = Math.floor(rng() * size);
    const py = rng() < 0.72 ? 50 + Math.floor(rng() * 14) : 15 + Math.floor(rng() * 3) * 16;
    if (py >= size) continue;
    actx.fillStyle = rng() < 0.5 ? '#263626' : '#31442f';
    actx.fillRect(px, py, 1, 1);
    if (rng() < 0.5 && py + 1 < size) {
      actx.fillRect(px, py + 1, 1, 1);
    }
  }

  return {
    wallMap: toTexture(albedo, { isColor: true }),
    wallBump: toTexture(bump, { isColor: false }),
    wallRoughness: toTexture(rough, { isColor: false }),
  };
}

function buildWallCapTextures(rng) {
  const size = 32;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d');

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      const innerRim = x === 1 || y === 1 || x === size - 2 || y === size - 2;
      const bevelLine = x === 3 || y === 3 || x === size - 4 || y === size - 4;
      const noise = Math.floor((rng() - 0.5) * 10);

      let base = 24;
      let h = 148;
      if (edge) {
        base = 48;
        h = 205;
      } else if (innerRim) {
        base = 35;
        h = 182;
      } else if (bevelLine) {
        base = 19;
        h = 112;
      }
      const r = clampByte(base + noise);
      const g = clampByte(base + 3 + noise);
      const b = clampByte(base + 8 + noise);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 1, 1);

      const hv = clampByte(h + noise * 2);
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);
    }
  }

  return {
    wallCapMap: toTexture(albedo, { isColor: true }),
    wallCapBump: toTexture(bump, { isColor: false }),
  };
}

// Carved stone architectural trim with fluted channels, cornice bands & geometric diamond reliefs
function buildTrimTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d');

  for (let y = 0; y < size; y++) {
    const isCorniceGroove = y === 0 || y === 1 || y === 15 || y === 16 || y === 47 || y === 48 || y === 63;
    const isCorniceHighlight = y === 2 || y === 17 || y === 49;
    const inReliefBand = y >= 24 && y <= 39;

    for (let x = 0; x < size; x++) {
      const grain = Math.floor((rng() - 0.5) * 11);
      let base = 56;
      let h = 180;

      if (isCorniceGroove) {
        base = 28;
        h = 72;
      } else if (isCorniceHighlight) {
        base = 69;
        h = 222;
      } else if (inReliefBand) {
        // Carved diamond/chevron architectural relief frieze
        const localY = y - 24; // 0..15
        const localX = x % 16;
        const distDiamond = Math.abs(localX - 7.5) + Math.abs(localY - 7.5);
        if (localY === 0 || localY === 15) {
          base = 30;
          h = 84;
        } else if (distDiamond > 5.4 && distDiamond < 7.2) {
          // Raised carved diamond ridge
          base = 68;
          h = 226;
        } else if (distDiamond <= 2.4) {
          // Raised central boss stud
          base = 66;
          h = 216;
        } else {
          // Recessed carved background niche
          base = 39;
          h = 112;
        }
      } else {
        // Fluted column ribs with chisel highlight + recessed groove
        const fx = x % 8;
        if (fx === 0) {
          base = 36;
          h = 104;
        } else if (fx === 1) {
          base = 66;
          h = 212;
        } else if (fx === 7) {
          base = 44;
          h = 132;
        } else {
          base = 56;
          h = 184;
        }
      }

      const r = clampByte(base + grain);
      const g = clampByte(base + 4 + grain);
      const b = clampByte(base + 10 + grain);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 1, 1);

      const hv = clampByte(h + grain * 2);
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);
    }
  }

  return {
    trimMap: toTexture(albedo, { isColor: true }),
    trimBump: toTexture(bump, { isColor: false }),
  };
}

function buildWoodTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d');

  const plankWidth = 16;
  const plankTones = [
    [62, 43, 29],
    [51, 35, 23],
    [68, 47, 32],
    [47, 33, 22],
  ];

  // Knot centers per plank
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
        bctx.fillStyle = '#1d1d1d';
        bctx.fillRect(x, y, 1, 1);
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

      const hv = clampByte(156 + grain * 3);
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);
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
        bctx.fillStyle = '#e8ecf2';
        bctx.fillRect(nx, ny, 2, 2);
      }
    }
  }

  return {
    woodMap: toTexture(albedo, { isColor: true }),
    woodBump: toTexture(bump, { isColor: false }),
  };
}

// Forged banded iron grain with hammered dimples, horizontal strap seams, rivets & mottled rust
function buildIronTextures(rng) {
  const size = 64;
  const albedo = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d');

  for (let y = 0; y < size; y++) {
    const isBandEdge = y === 0 || y === 15 || y === 16 || y === 47 || y === 48 || y === 63;
    const isBandHighlight = y === 1 || y === 17 || y === 49;
    const bandTone = y >= 16 && y < 48 ? 4 : 0;

    for (let x = 0; x < size; x++) {
      // Directional forged grain + hammered dimple noise
      const brushed = Math.sin(y * 0.9 + Math.sin(x * 0.25) * 1.2) * 4;
      const hammer = Math.floor((rng() - 0.5) * 15);
      let base = 44 + bandTone + brushed;
      let h = 152 + hammer * 3;

      if (isBandEdge) {
        base = 24;
        h = 70;
      } else if (isBandHighlight) {
        base = 64;
        h = 205;
      }

      const r = clampByte(base + hammer);
      const g = clampByte(base + 3 + hammer);
      const b = clampByte(base + 9 + hammer);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 1, 1);

      const hv = clampByte(h);
      bctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bctx.fillRect(x, y, 1, 1);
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
    }
  }

  // Mottled rust clusters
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

        const h = clampByte(94 + Math.floor(rng() * 40));
        bctx.fillStyle = `rgb(${h},${h},${h})`;
        bctx.fillRect(px, py, 1, 1);
      }
    }
  }

  return {
    ironMap: toTexture(albedo, { isColor: true }),
    ironBump: toTexture(bump, { isColor: false }),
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
  // Soft vertical teardrop smoke plume (darkest near flame base, tapering upward)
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

  // Desaturated aged medieval fabric colors
  const primary = variant === 0 ? [82, 34, 38] : [39, 51, 68];
  const darkShade = variant === 0 ? [54, 21, 24] : [26, 34, 47];
  const trim = [122, 99, 56]; // tarnished antique gold

  // Frayed tattered bottom profile
  const bottomEdge = new Array(w);
  for (let x = 0; x < w; x++) {
    const distCenter = Math.abs(x - w / 2) / (w / 2);
    const vCut = Math.floor(distCenter * 12); // swallowtail notch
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

  // Faded central heraldic sigil (sword / diamond crest)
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

  // Soft arcane glow halo
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62);
  grad.addColorStop(0, 'rgba(145, 224, 255, 0.58)');
  grad.addColorStop(0.45, 'rgba(48, 146, 240, 0.30)');
  grad.addColorStop(0.82, 'rgba(30, 100, 195, 0.14)');
  grad.addColorStop(1, 'rgba(20, 60, 140, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Crisp concentric arcane rings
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

  // Overlapping geometric triangles (hexagram sigil)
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

  // Runic tick marks in outer ring band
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

  // Bright central crystal core
  ctx.fillStyle = '#c8f2ff';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();

  return toTexture(canvas, { isColor: true, clamp: true });
}

// Raised translucent floating outer rune ring texture for arcane rune circles
function buildRuneOuterRingTexture() {
  const size = 128;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Soft ring band halo
  const grad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 62);
  grad.addColorStop(0.0, 'rgba(60, 168, 255, 0)');
  grad.addColorStop(0.42, 'rgba(92, 198, 255, 0.28)');
  grad.addColorStop(0.75, 'rgba(130, 224, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(40, 120, 220, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Double outer filigree rings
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

  // 16 carved celestial rune marks & diamond nodes around perimeter
  ctx.strokeStyle = '#d4f6ff';
  ctx.fillStyle = '#b4eeff';
  ctx.lineWidth = 1.4;
  const marks = 16;
  for (let i = 0; i < marks; i++) {
    const a = (i / marks) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    if (i % 4 === 0) {
      // Cardinal arcane star node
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

// Seamlessly tiling subtle water ripple bump texture for animated firelight-catching puddles
function buildPuddleRippleTexture() {
  const size = 64;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const TAU = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * TAU;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      // Periodic multi-frequency water wavelets (guaranteed seamless wrap at 0..2*PI)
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
  return toTexture(canvas, { isColor: false, repeatX: 2.2, repeatY: 2.2, clamp: false, smooth: true });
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

  // Crisp pale cold moonlight pool (#6ea8f0)
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 60);
  grad.addColorStop(0, 'rgba(210, 234, 255, 0.90)');
  grad.addColorStop(0.46, 'rgba(116, 174, 245, 0.58)');
  grad.addColorStop(0.82, 'rgba(72, 128, 210, 0.24)');
  grad.addColorStop(1, 'rgba(48, 92, 160, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Carve crisp dark iron ceiling-grate shadows across the moonlit pool
  ctx.globalCompositeOperation = 'destination-out';
  // Soft shadow penumbra around iron bars
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  const barStep = 22;
  for (let p = 18; p < size - 14; p += barStep) {
    ctx.fillRect(p - 1, 0, 8, size);
    ctx.fillRect(0, p - 1, size, 8);
  }
  // Crisp iron bar core shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
  for (let p = 18; p < size - 14; p += barStep) {
    ctx.fillRect(p, 0, 6, size);
    ctx.fillRect(0, p, size, 6);
  }
  ctx.globalCompositeOperation = 'source-over';

  return toTexture(canvas, { isColor: true, clamp: true });
}

// Soft vertical streaked volumetric god-ray shaft texture for moonlight ceiling grates
function buildMoonShaftTexture() {
  const w = 128;
  const h = 128;
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Smooth vertical attenuation: fades smoothly at top ceiling exit and bottom floor contact
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0.0, 'rgba(170, 214, 255, 0.0)');
  vGrad.addColorStop(0.16, 'rgba(176, 218, 255, 0.62)');
  vGrad.addColorStop(0.55, 'rgba(130, 186, 250, 0.52)');
  vGrad.addColorStop(0.88, 'rgba(108, 166, 240, 0.28)');
  vGrad.addColorStop(1.0, 'rgba(92, 148, 224, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical light shafts carved by overhead iron grate bars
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
  const actx = albedo.getContext('2d');
  const bctx = bump.getContext('2d');

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const border = x < 3 || y < 3 || x >= size - 3 || y >= size - 3;
      const n = Math.floor((rng() - 0.5) * 14);
      const base = border ? 32 : 44;
      const rust = rng() < 0.18 ? 16 : 0;
      actx.fillStyle = `rgb(${clampByte(base + n + rust)},${clampByte(base + n)},${clampByte(base + 4 + n - Math.floor(rust * 0.5))})`;
      actx.fillRect(x, y, 1, 1);

      const h = clampByte((border ? 195 : 155) + n * 2);
      bctx.fillStyle = `rgb(${h},${h},${h})`;
      bctx.fillRect(x, y, 1, 1);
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
    }
  }

  for (const bx of [6, size - 8]) {
    for (const by of [6, size - 8]) {
      actx.fillStyle = '#656c75';
      actx.fillRect(bx, by, 2, 2);
      bctx.fillStyle = '#ffffff';
      bctx.fillRect(bx, by, 2, 2);
    }
  }

  return {
    spikePlateMap: toTexture(albedo, { isColor: true, clamp: true }),
    spikePlateBump: toTexture(bump, { isColor: false, clamp: true }),
  };
}

export function createDungeonTextures(seed = 1, theme = null) {
  const rng = createRng((seed * 7919 + 1337) >>> 0);

  const flagstone = buildFlagstoneTextures(rng, theme);
  const wall = buildWallTextures(rng, theme);
  const wallCap = buildWallCapTextures(rng);
  const trim = buildTrimTextures(rng);
  const wood = buildWoodTextures(rng);
  const iron = buildIronTextures(rng);
  const sootMap = buildSootTexture(rng);
  const banner0 = buildBannerTexture(rng, 0);
  const banner1 = buildBannerTexture(rng, 1);
  const runeMap = buildRuneCircleTexture();
  const runeRingMap = buildRuneOuterRingTexture();
  const puddleAlpha = buildPuddleAlphaTexture(rng);
  const puddleRippleBump = buildPuddleRippleTexture();
  const cobwebMap = buildCobwebTexture();
  const moonPoolMap = buildMoonPoolTexture();
  const moonShaftMap = buildMoonShaftTexture();
  const softGlowMap = createSoftGlowTexture();
  const spikePlate = buildSpikePlateTextures(rng);

  const allTextures = [
    flagstone.floorMap,
    flagstone.floorBump,
    flagstone.floorRoughness,
    wall.wallMap,
    wall.wallBump,
    wall.wallRoughness,
    wallCap.wallCapMap,
    wallCap.wallCapBump,
    trim.trimMap,
    trim.trimBump,
    wood.woodMap,
    wood.woodBump,
    iron.ironMap,
    iron.ironBump,
    sootMap,
    banner0,
    banner1,
    runeMap,
    runeRingMap,
    puddleAlpha,
    puddleRippleBump,
    cobwebMap,
    moonPoolMap,
    moonShaftMap,
    softGlowMap,
    spikePlate.spikePlateMap,
    spikePlate.spikePlateBump,
  ];

  return {
    ...flagstone,
    ...wall,
    ...wallCap,
    ...trim,
    ...wood,
    ...iron,
    sootMap,
    bannerMaps: [banner0, banner1],
    runeMap,
    runeRingMap,
    puddleAlpha,
    puddleRippleBump,
    cobwebMap,
    moonPoolMap,
    moonShaftMap,
    softGlowMap,
    ...spikePlate,
    dispose() {
      for (const t of allTextures) {
        if (t && typeof t.dispose === 'function') t.dispose();
      }
    },
  };
}
