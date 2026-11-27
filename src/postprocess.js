const THREE = globalThis.THREE;

const VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Pass 1: 5-tap tent downsample + selective firelight/emissive highlight extraction (skips outer midnight void)
const BLOOM_THRESHOLD_FS = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uLowRes;

varying vec2 vUv;

vec3 sampleHighlight(vec2 uv) {
  vec2 cuv = clamp(uv, vec2(0.001), vec2(0.999));
  float z = texture2D(tDepth, cuv).x;
  float geomMask = 1.0 - smoothstep(0.9985, 0.9993, z);
  vec3 c = texture2D(tDiffuse, cuv).rgb * geomMask;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));

  // Favor warm fiery hues & saturated emissives (torches, flames, embers, runes, eyes, slash arcs)
  // so neutral lit stone and the hero's helmet stay crisp instead of blowing out to chalky cream
  float maxC = max(c.r, max(c.g, c.b));
  float minC = min(c.r, min(c.g, c.b));
  float sat = (maxC - minC) / max(0.001, maxC);
  float warmth = clamp((c.r - c.b) / max(0.25, maxC), 0.0, 1.0);
  float emissiveBias = clamp(sat * 0.76 + warmth * 0.40, 0.0, 1.0);

  // Higher HDR threshold (~1.05 neutral, ~0.82 fiery/saturated emissive) with silky soft knee
  float threshold = mix(1.05, 0.82, emissiveBias);
  float knee = 0.28;
  float soft = clamp(lum - threshold + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / max(0.0001, 4.0 * knee);
  float contrib = max(soft, lum - threshold) / max(0.0001, lum);
  float selectWeight = mix(0.48, 1.18, emissiveBias);

  // Clamp extreme spikes so single-pixel embers bloom smoothly without harsh flickering
  return min(c * max(0.0, contrib) * selectWeight, vec3(2.8));
}

void main() {
  vec2 texel = 1.0 / uLowRes;
  vec3 sum = sampleHighlight(vUv) * 0.40;
  sum += sampleHighlight(vUv + vec2( texel.x,  texel.y)) * 0.15;
  sum += sampleHighlight(vUv + vec2(-texel.x,  texel.y)) * 0.15;
  sum += sampleHighlight(vUv + vec2( texel.x, -texel.y)) * 0.15;
  sum += sampleHighlight(vUv + vec2(-texel.x, -texel.y)) * 0.15;
  gl_FragColor = vec4(sum, 1.0);
}
`;

// Pass 2 & 3: Separable 9-tap wide Gaussian blur on 1/4-res bloom buffer for silky optical glow
const BLOOM_BLUR_FS = /* glsl */ `
precision highp float;

uniform sampler2D tInput;
uniform vec2 uDirection;
uniform vec2 uBloomRes;

varying vec2 vUv;

void main() {
  vec2 stepUv = (uDirection / uBloomRes) * 1.45;
  vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
  sum += texture2D(tInput, clamp(vUv + stepUv * 1.0, vec2(0.002), vec2(0.998))).rgb * 0.194595;
  sum += texture2D(tInput, clamp(vUv - stepUv * 1.0, vec2(0.002), vec2(0.998))).rgb * 0.194595;
  sum += texture2D(tInput, clamp(vUv + stepUv * 2.0, vec2(0.002), vec2(0.998))).rgb * 0.121622;
  sum += texture2D(tInput, clamp(vUv - stepUv * 2.0, vec2(0.002), vec2(0.998))).rgb * 0.121622;
  sum += texture2D(tInput, clamp(vUv + stepUv * 3.0, vec2(0.002), vec2(0.998))).rgb * 0.054054;
  sum += texture2D(tInput, clamp(vUv - stepUv * 3.0, vec2(0.002), vec2(0.998))).rgb * 0.054054;
  sum += texture2D(tInput, clamp(vUv + stepUv * 4.0, vec2(0.002), vec2(0.998))).rgb * 0.016216;
  sum += texture2D(tInput, clamp(vUv - stepUv * 4.0, vec2(0.002), vec2(0.998))).rgb * 0.016216;
  gl_FragColor = vec4(sum, 1.0);
}
`;

// Final Composite Pass: Highlight-Weighted Tilt-Shift Bokeh + Focal Micro-Sharpen + 12-Sample Depth SSAO + Selective Firelight Bloom + Cinema Grade + 4x4 Bayer Dither
const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform vec2 uLowRes;
uniform vec2 uScreenRes;
uniform float uFocusY;
uniform float uFocusDepth;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uTime;
uniform float uExposure;
uniform float uBloomStrength;
uniform vec3 uShadowTint;
uniform vec3 uWarmTint;
uniform float uFade;
uniform float uDamageFlash;

varying vec2 vUv;

float readRawDepth(vec2 uv) {
  return texture2D(tDepth, clamp(uv, vec2(0.001), vec2(0.999))).x;
}

float linearizeDepth(float z) {
  float ndc = z * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) /
         max(0.0001, (uCameraFar + uCameraNear - ndc * (uCameraFar - uCameraNear)));
}

float readLinearDepth(vec2 uv) {
  return linearizeDepth(readRawDepth(uv));
}

// Keep background/void samples at deep linear midnight blue-black (~#04070e after tone map + gamma)
vec3 readSceneColor(vec2 uv) {
  vec2 cuv = clamp(uv, vec2(0.0005), vec2(0.9995));
  vec3 c = texture2D(tDiffuse, cuv).rgb;
  float z = texture2D(tDepth, cuv).x;
  float isVoid = smoothstep(0.9986, 0.9994, z);
  return mix(c, vec3(0.0007, 0.0016, 0.0048), isVoid);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Exact 4x4 ordered Bayer matrix in [0, 15/16], WebGL1/2 compatible
float bayer2(vec2 a) {
  a = mod(floor(a), 2.0);
  return fract(dot(a, vec2(0.5, a.y * 0.75)));
}

float bayer4(vec2 p) {
  return bayer2(floor(p * 0.5)) * 0.25 + bayer2(p);
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Fast 12-sample (6 rotated opposing pairs) depth-based SSAO & crevice contact shadows.
// Opposing pairs cancel flat-plane perspective slope on floors & walls while grounding every
// wall-floor corner, pillar plinth, crate base, and character foot without silhouette halos.
float computeSSAO(vec2 uv, float centerDepth, float geomMask, vec2 lowCoord) {
  if (geomMask < 0.01) return 1.0;

  vec2 texel = 1.0 / uLowRes;
  float resScale = clamp(uLowRes.y / 446.0, 0.78, 1.65);
  float distScale = clamp(uFocusDepth / max(uCameraNear, centerDepth), 0.74, 1.30);
  float radiusScale = resScale * distScale;

  // Ordered 4x4 Bayer rotation avoids directional banding and grainy noise clumps
  float angle = bayer4(lowCoord) * 3.14159265;
  float ca = cos(angle);
  float sa = sin(angle);
  mat2 rot = mat2(ca, -sa, sa, ca);

  // 6 opposing pairs (= 12 samples): tight inner contact ring (4.4-6.8 px) + outer crevice ring (8.8-13.2 px)
  vec2 pairs[6];
  pairs[0] = vec2( 1.0000,  0.0000) * 4.4;
  pairs[1] = vec2( 0.8660,  0.5000) * 10.6;
  pairs[2] = vec2( 0.5000,  0.8660) * 5.6;
  pairs[3] = vec2( 0.0000,  1.0000) * 13.2;
  pairs[4] = vec2(-0.5000,  0.8660) * 6.8;
  pairs[5] = vec2(-0.8660,  0.5000) * 8.8;

  float occSum = 0.0;

  for (int i = 0; i < 6; i++) {
    vec2 offset = (rot * pairs[i]) * radiusScale * texel;
    vec2 uvA = clamp(uv + offset, texel * 0.5, vec2(1.0) - texel * 0.5);
    vec2 uvB = clamp(uv - offset, texel * 0.5, vec2(1.0) - texel * 0.5);

    float rawA = texture2D(tDepth, uvA).x;
    float rawB = texture2D(tDepth, uvB).x;

    float gA = 1.0 - smoothstep(0.9984, 0.9992, rawA);
    float gB = 1.0 - smoothstep(0.9984, 0.9992, rawB);

    float dA = linearizeDepth(rawA);
    float dB = linearizeDepth(rawB);

    // Positive when neighbor is closer to the camera than the center pixel
    float diffA = centerDepth - dA;
    float diffB = centerDepth - dB;

    // Smooth physical range falloff (0.08..1.15 world units) prevents foreground silhouette halos
    float rangeA = 1.0 - smoothstep(0.72, 1.15, max(0.0, diffA));
    float rangeB = 1.0 - smoothstep(0.72, 1.15, max(0.0, diffB));
    float pairValid = min(rangeA, rangeB) * gA * gB;

    float concavity = diffA + diffB;
    occSum += smoothstep(0.08, 0.54, concavity) * pairValid;
  }

  float avgOcc = occSum / 6.0;
  float ao = clamp(1.0 - avgOcc * 1.40, 0.18, 1.0);
  return mix(1.0, ao, geomMask);
}

// Depth-guarded micro unsharp mask scaled by (1.0 - coc) for crisp focal clarity without masonry edge ringing
vec3 applyFocalSharpen(vec2 snappedUv, vec3 col, float centerDepth, float coc, float geomMask) {
  float sharpWeight = (1.0 - smoothstep(0.0, 0.30, coc)) * geomMask;
  if (sharpWeight < 0.01) return col;

  vec2 texel = 1.0 / uLowRes;
  vec2 uvL = clamp(snappedUv + vec2(-texel.x, 0.0), texel * 0.5, vec2(1.0) - texel * 0.5);
  vec2 uvR = clamp(snappedUv + vec2( texel.x, 0.0), texel * 0.5, vec2(1.0) - texel * 0.5);
  vec2 uvD = clamp(snappedUv + vec2(0.0, -texel.y), texel * 0.5, vec2(1.0) - texel * 0.5);
  vec2 uvU = clamp(snappedUv + vec2(0.0,  texel.y), texel * 0.5, vec2(1.0) - texel * 0.5);

  float wL = exp(-abs(readLinearDepth(uvL) - centerDepth) * 2.8);
  float wR = exp(-abs(readLinearDepth(uvR) - centerDepth) * 2.8);
  float wD = exp(-abs(readLinearDepth(uvD) - centerDepth) * 2.8);
  float wU = exp(-abs(readLinearDepth(uvU) - centerDepth) * 2.8);

  float wSum = wL + wR + wD + wU;
  if (wSum < 0.001) return col;

  vec3 avg = (
    readSceneColor(uvL) * wL +
    readSceneColor(uvR) * wR +
    readSceneColor(uvD) * wD +
    readSceneColor(uvU) * wU
  ) / wSum;

  vec3 detail = clamp(col - avg, vec3(-0.08), vec3(0.12));
  return max(vec3(0.0), col + detail * (0.14 * sharpWeight));
}

vec3 sampleTiltShift(vec2 uv, float coc, float centerDepth, vec2 lowCoord) {
  vec2 texel = 1.0 / uLowRes;

  // Razor-sharp focus band: snap to exact reduced-res texel center for crisp pixel craft
  if (coc < 0.008) {
    vec2 snappedUv = (lowCoord + 0.5) * texel;
    return readSceneColor(snappedUv);
  }

  // Deterministic per-pixel rotation removes concentric ring artifacts without temporal shimmer
  float angle = hash12(lowCoord) * 6.2831853;
  float ca = cos(angle);
  float sa = sin(angle);
  mat2 rot = mat2(ca, -sa, sa, ca);

  // Max blur radius ~5.5 low-res texels for authentic miniature diorama tilt-shift bokeh
  float radius = coc * 5.5;

  // 16-tap Vogel/Poisson bokeh disc offsets (normalized within unit circle)
  vec2 taps[16];
  taps[0]  = vec2( 0.18,  0.00);
  taps[1]  = vec2(-0.14,  0.22);
  taps[2]  = vec2(-0.04, -0.32);
  taps[3]  = vec2( 0.34,  0.20);
  taps[4]  = vec2(-0.42, -0.10);
  taps[5]  = vec2( 0.16, -0.46);
  taps[6]  = vec2(-0.24,  0.48);
  taps[7]  = vec2( 0.56, -0.16);
  taps[8]  = vec2(-0.56,  0.28);
  taps[9]  = vec2( 0.38,  0.54);
  taps[10] = vec2(-0.44, -0.52);
  taps[11] = vec2( 0.04,  0.74);
  taps[12] = vec2(-0.74, -0.18);
  taps[13] = vec2( 0.72,  0.34);
  taps[14] = vec2( 0.52, -0.68);
  taps[15] = vec2(-0.18, -0.84);

  vec3 centerCol = readSceneColor(uv);
  float centerLum = dot(centerCol, vec3(0.2126, 0.7152, 0.0722));
  float centerWeight = 0.58 * (1.0 + smoothstep(0.65, 2.0, centerLum) * 0.45 * coc);
  vec3 accum = centerCol * centerWeight;
  float weightSum = centerWeight;

  // Ultra-subtle macro-lens chromatic aberration ONLY in heavily defocused tilt-shift edges (coc > 0.35)
  float caStrength = smoothstep(0.35, 1.0, coc) * 0.0022;
  vec2 radialDir = uv - vec2(0.5);
  vec2 caShift = radialDir * caStrength;

  for (int i = 0; i < 16; i++) {
    vec2 offset = (rot * taps[i]) * radius * texel;
    vec2 sampleUv = clamp(uv + offset, texel * 0.5, vec2(1.0) - texel * 0.5);
    vec3 sampleCol = readSceneColor(sampleUv);

    if (caStrength > 0.0001) {
      float rCh = readSceneColor(clamp(sampleUv + caShift, texel * 0.5, vec2(1.0) - texel * 0.5)).r;
      float bCh = readSceneColor(clamp(sampleUv - caShift, texel * 0.5, vec2(1.0) - texel * 0.5)).b;
      sampleCol = vec3(mix(sampleCol.r, rCh, 0.55), sampleCol.g, mix(sampleCol.b, bCh, 0.55));
    }

    float sampleDepth = readLinearDepth(sampleUv);

    // Depth-aware bleeding guard: prevent focused center objects from smudging heavily into far backdrop
    float sampleInFocus = 1.0 - smoothstep(1.2, 4.2, abs(sampleDepth - uFocusDepth));
    float focusLeakGuard = 1.0 - 0.55 * sampleInFocus * smoothstep(2.5, 8.0, centerDepth - sampleDepth);

    // Highlight-weighted circular bokeh: bright flames, embers & runes blossom into miniature lens orbs
    float lum = dot(sampleCol, vec3(0.2126, 0.7152, 0.0722));
    float bokehBoost = 1.0 + smoothstep(0.62, 1.95, lum) * 1.45 * coc;

    float w = focusLeakGuard * bokehBoost;
    accum += sampleCol * w;
    weightSum += w;
  }

  vec3 blurred = accum / max(0.0001, weightSum);
  vec3 sharp = readSceneColor((lowCoord + 0.5) * texel);
  return mix(sharp, blurred, smoothstep(0.008, 0.14, coc));
}

void main() {
  vec2 lowCoord = floor(vUv * uLowRes);
  vec2 snappedUv = (lowCoord + 0.5) / uLowRes;
  float rawDepth = readRawDepth(snappedUv);
  float centerDepth = linearizeDepth(rawDepth);

  // Geometry mask: 1.0 on actual dungeon geometry (rawDepth < 0.9992), smoothly fading to 0.0 on outer void
  float geomMask = 1.0 - smoothstep(0.9984, 0.9992, rawDepth);

  // Real depth-aware tilt-shift CoC:
  // Horizontal band ~22% tall through player (|vUv.y - uFocusY| <= 0.11) is RAZOR SHARP (coc = 0.0)
  float dy = abs(vUv.y - uFocusY);
  float bandDist = max(0.0, dy - 0.11);
  float verticalCoC = smoothstep(0.0, 0.35, bandDist);
  verticalCoC = pow(verticalCoC, 1.18);

  // Depth delta relative to player distance reinforces miniature lens plane
  float depthDelta = abs(centerDepth - uFocusDepth);
  float depthCoC = clamp(max(0.0, depthDelta - 2.6) / 13.5, 0.0, 1.0);
  float outsideBand = smoothstep(0.0, 0.045, bandDist);

  float coc = clamp(
    verticalCoC * 0.76 + depthCoC * 0.34 * outsideBand + verticalCoC * depthCoC * 0.24,
    0.0,
    1.0
  );

  // 1. Highlight-weighted depth-aware tilt-shift sample + focal band micro-sharpening
  vec3 col = sampleTiltShift(vUv, coc, centerDepth, lowCoord);
  col = applyFocalSharpen(snappedUv, col, centerDepth, coc, geomMask);

  // 2. 12-sample rotated depth-based SSAO / crevice contact shadows (BEFORE bloom & tone mapping)
  float ao = computeSSAO(snappedUv, centerDepth, geomMask, lowCoord);
  float aoMix = mix(1.0, ao, 0.46 * geomMask * (1.0 - 0.38 * coc));
  vec3 creviceTint = mix(vec3(0.80, 0.87, 1.0), vec3(1.0), aoMix);
  col *= aoMix * creviceTint;

  // 3. Soft selective firelight & arcane bloom (silky 1/4-res Gaussian halo)
  vec3 bloom = texture2D(tBloom, clamp(vUv, vec2(0.002), vec2(0.998))).rgb;
  // Enrich warm amber-copper firelight halos while keeping blue arcane runes & moonlight crisp
  float fireWarmth = smoothstep(-0.06, 0.24, bloom.r - bloom.b);
  vec3 bloomTint = mix(vec3(0.88, 0.98, 1.12), vec3(1.16, 0.92, 0.72), fireWarmth);
  // Mask bloom softly on outer void so deep midnight abyss stays clean and atmospheric
  float bloomVoidAtten = mix(0.42, 1.0, geomMask);
  col += bloom * bloomTint * (uBloomStrength * bloomVoidAtten);

  // 4. Cold Prussian blue-grey shadow legibility lift ONLY on dungeon geometry (outer void stays #04070e)
  vec3 shadowLift = vec3(0.0066, 0.0118, 0.0222) * geomMask * mix(0.62, 1.0, aoMix);
  col = col * uExposure + shadowLift;

  // 5. ACES filmic tone mapping
  col = acesFilm(col);

  // 6. Cinema color grade: cold carved slate/Prussian shadows vs. rich warm amber-copper torchlight
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(uShadowTint, uWarmTint, smoothstep(0.08, 0.56, lum));

  // Keep unlit stone subtly desaturated so crevices read as cold slate (#1c2a3e-#2f4464), never neon
  float shadowDesat = (1.0 - smoothstep(0.05, 0.34, lum)) * 0.14 * geomMask;
  col = mix(col, vec3(lum), shadowDesat);

  // Subtle sculptural S-curve contrast on dungeon geometry so lit bevels & shadows separate crisply
  vec3 sCurve = col * col * (3.0 - 2.0 * col);
  col = mix(col, sCurve, 0.15 * geomMask);

  // 7. Linear -> sRGB encoding
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // 8. Subtle ordered 4x4 Bayer dither across 34 tonal levels on the reduced-res pixel grid
  const float LEVELS = 34.0;
  float srgbLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float bayer = bayer4(lowCoord) - 0.46875;
  float ditherMask = smoothstep(0.045, 0.17, srgbLum) * (1.0 - 0.35 * coc);
  vec3 dithered = clamp(col + vec3(bayer * (0.38 / LEVELS) * ditherMask), 0.0, 1.0);
  vec3 quantized = floor(dithered * LEVELS + 0.5) / LEVELS;
  col = mix(dithered, quantized, 0.38);

  // 9. Soft vignette & delicate time-varying film grain
  vec2 centered = (vUv - 0.5) * vec2(uScreenRes.x / max(1.0, uScreenRes.y) * 0.62, 1.0);
  float vig = 1.0 - 0.36 * pow(clamp(length(centered) * 1.12, 0.0, 1.5), 1.85);
  col *= clamp(vig, 0.48, 1.0);

  float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * mix(0.006, 0.014, geomMask);
  col += vec3(grain);

  // 10. Subtle damage edge pulse
  if (uDamageFlash > 0.001) {
    float edge = smoothstep(0.28, 0.85, length(vUv - 0.5) * 1.45);
    col = mix(col, vec3(0.58, 0.07, 0.06), edge * uDamageFlash * 0.58);
  }

  // 11. Dark fade transition between dungeon levels
  col *= (1.0 - clamp(uFade, 0.0, 1.0));

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function canUseHalfFloatTarget(renderer) {
  try {
    const gl = renderer.getContext();
    if (!gl) return false;
    if (renderer.capabilities && renderer.capabilities.isWebGL2) {
      return !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    }
    return !!(gl.getExtension('EXT_color_buffer_half_float') && gl.getExtension('OES_texture_half_float'));
  } catch (_) {
    return false;
  }
}

function canUseLinearHalfFloat(renderer, useHalfFloat) {
  if (!useHalfFloat) return false;
  try {
    if (renderer.capabilities && renderer.capabilities.isWebGL2) return true;
    const gl = renderer.getContext();
    return !!(gl && gl.getExtension('OES_texture_half_float_linear'));
  } catch (_) {
    return false;
  }
}

export function createPostProcessor(renderer, width, height) {
  const useHalfFloat = canUseHalfFloatTarget(renderer);
  const useLinearHalfFloat = canUseLinearHalfFloat(renderer, useHalfFloat);
  const isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);

  function computeLowRes(w, h) {
    const lowWidth = Math.max(360, Math.round(w * 0.62));
    const lowHeight = Math.max(202, Math.round(h * 0.62));
    return {
      lowWidth,
      lowHeight,
      bloomWidth: Math.max(112, Math.round(lowWidth * 0.35)),
      bloomHeight: Math.max(63, Math.round(lowHeight * 0.35)),
    };
  }

  function makeRenderTarget(lw, lh) {
    const depthTexture = new THREE.DepthTexture(lw, lh);
    depthTexture.type = isWebGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType;
    depthTexture.format = THREE.DepthFormat;
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;

    const rt = new THREE.WebGLRenderTarget(lw, lh, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }

  function makeBloomTarget(bw, bh) {
    const rt = new THREE.WebGLRenderTarget(bw, bh, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: useLinearHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }

  let { lowWidth, lowHeight, bloomWidth, bloomHeight } = computeLowRes(width, height);
  let renderTarget = makeRenderTarget(lowWidth, lowHeight);
  let bloomRtA = makeBloomTarget(bloomWidth, bloomHeight);
  let bloomRtB = makeBloomTarget(bloomWidth, bloomHeight);

  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeometry = new THREE.PlaneGeometry(2, 2);

  // Bloom threshold pass
  const thresholdScene = new THREE.Scene();
  const thresholdUniforms = {
    tDiffuse: { value: renderTarget.texture },
    tDepth: { value: renderTarget.depthTexture },
    uLowRes: { value: new THREE.Vector2(lowWidth, lowHeight) },
  };
  const thresholdMat = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: BLOOM_THRESHOLD_FS,
    uniforms: thresholdUniforms,
    depthTest: false,
    depthWrite: false,
  });
  const thresholdQuad = new THREE.Mesh(quadGeometry, thresholdMat);
  thresholdQuad.frustumCulled = false;
  thresholdScene.add(thresholdQuad);

  // Separable Gaussian bloom blur pass
  const blurScene = new THREE.Scene();
  const blurUniforms = {
    tInput: { value: bloomRtA.texture },
    uDirection: { value: new THREE.Vector2(1, 0) },
    uBloomRes: { value: new THREE.Vector2(bloomWidth, bloomHeight) },
  };
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: BLOOM_BLUR_FS,
    uniforms: blurUniforms,
    depthTest: false,
    depthWrite: false,
  });
  const blurQuad = new THREE.Mesh(quadGeometry, blurMat);
  blurQuad.frustumCulled = false;
  blurScene.add(blurQuad);

  // Final composite pass
  const postScene = new THREE.Scene();
  const uniforms = {
    tDiffuse: { value: renderTarget.texture },
    tDepth: { value: renderTarget.depthTexture },
    tBloom: { value: bloomRtA.texture },
    uLowRes: { value: new THREE.Vector2(lowWidth, lowHeight) },
    uScreenRes: { value: new THREE.Vector2(width, height) },
    uFocusY: { value: 0.5 },
    uFocusDepth: { value: 31.0 },
    uCameraNear: { value: 10.0 },
    uCameraFar: { value: 75.0 },
    uTime: { value: 0.0 },
    uExposure: { value: 1.12 },
    uBloomStrength: { value: 0.30 },
    uShadowTint: { value: new THREE.Vector3(0.91, 0.96, 1.08) },
    uWarmTint: { value: new THREE.Vector3(1.05, 0.98, 0.92) },
    uFade: { value: 0.0 },
    uDamageFlash: { value: 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new THREE.Mesh(quadGeometry, material);
  quad.frustumCulled = false;
  postScene.add(quad);

  function resize(w, h) {
    const next = computeLowRes(w, h);
    uniforms.uScreenRes.value.set(w, h);
    if (next.lowWidth !== lowWidth || next.lowHeight !== lowHeight) {
      lowWidth = next.lowWidth;
      lowHeight = next.lowHeight;
      bloomWidth = next.bloomWidth;
      bloomHeight = next.bloomHeight;

      const prevMain = renderTarget;
      const prevA = bloomRtA;
      const prevB = bloomRtB;

      renderTarget = makeRenderTarget(lowWidth, lowHeight);
      bloomRtA = makeBloomTarget(bloomWidth, bloomHeight);
      bloomRtB = makeBloomTarget(bloomWidth, bloomHeight);

      thresholdUniforms.tDiffuse.value = renderTarget.texture;
      thresholdUniforms.tDepth.value = renderTarget.depthTexture;
      thresholdUniforms.uLowRes.value.set(lowWidth, lowHeight);

      blurUniforms.uBloomRes.value.set(bloomWidth, bloomHeight);

      uniforms.tDiffuse.value = renderTarget.texture;
      uniforms.tDepth.value = renderTarget.depthTexture;
      uniforms.tBloom.value = bloomRtA.texture;
      uniforms.uLowRes.value.set(lowWidth, lowHeight);

      if (prevMain.depthTexture) prevMain.depthTexture.dispose();
      prevMain.dispose();
      prevA.dispose();
      prevB.dispose();
    }
  }

  function setFocus(focusY, focusDepth, near, far) {
    uniforms.uFocusY.value = Math.max(0.25, Math.min(0.75, focusY));
    uniforms.uFocusDepth.value = focusDepth;
    if (typeof near === 'number') uniforms.uCameraNear.value = near;
    if (typeof far === 'number') uniforms.uCameraFar.value = far;
  }

  function setTheme(theme) {
    if (!theme) return;
    if (Array.isArray(theme.postShadowTint) && theme.postShadowTint.length === 3) {
      uniforms.uShadowTint.value.set(
        theme.postShadowTint[0],
        theme.postShadowTint[1],
        theme.postShadowTint[2]
      );
    }
    if (Array.isArray(theme.postWarmTint) && theme.postWarmTint.length === 3) {
      uniforms.uWarmTint.value.set(
        theme.postWarmTint[0],
        theme.postWarmTint[1],
        theme.postWarmTint[2]
      );
    }
    if (typeof theme.bloomStrength === 'number') {
      uniforms.uBloomStrength.value = theme.bloomStrength;
    }
  }

  function render(scene, camera, time, options = {}) {
    uniforms.uTime.value = time;
    uniforms.uFade.value = options.fade || 0.0;
    uniforms.uDamageFlash.value = options.damageFlash || 0.0;
    const nearVal = typeof options.cameraNear === 'number' ? options.cameraNear : camera?.near;
    const farVal = typeof options.cameraFar === 'number' ? options.cameraFar : camera?.far;
    if (typeof nearVal === 'number') uniforms.uCameraNear.value = nearVal;
    if (typeof farVal === 'number') uniforms.uCameraFar.value = farVal;

    // 1. Render 3D scene to reduced-res HDR render target with depth buffer
    renderer.setRenderTarget(renderTarget);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    // 2. Extract bright firelight & magic highlights into 1/4-res bloom buffer A
    renderer.setRenderTarget(bloomRtA);
    renderer.render(thresholdScene, postCamera);

    // 3. Horizontal separable Gaussian blur: A -> B
    blurUniforms.tInput.value = bloomRtA.texture;
    blurUniforms.uDirection.value.set(1, 0);
    renderer.setRenderTarget(bloomRtB);
    renderer.render(blurScene, postCamera);

    // 4. Vertical separable Gaussian blur: B -> A
    blurUniforms.tInput.value = bloomRtB.texture;
    blurUniforms.uDirection.value.set(0, 1);
    renderer.setRenderTarget(bloomRtA);
    renderer.render(blurScene, postCamera);

    // 5. Final composite: tilt-shift bokeh + focal micro-sharpen + 12-tap SSAO + selective bloom + cinema grade + Bayer dither
    uniforms.tBloom.value = bloomRtA.texture;
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCamera);
  }

  function dispose() {
    quadGeometry.dispose();
    thresholdMat.dispose();
    blurMat.dispose();
    material.dispose();
    if (renderTarget.depthTexture) renderTarget.depthTexture.dispose();
    renderTarget.dispose();
    bloomRtA.dispose();
    bloomRtB.dispose();
  }

  return {
    get renderTarget() { return renderTarget; },
    get lowWidth() { return lowWidth; },
    get lowHeight() { return lowHeight; },
    resize,
    setFocus,
    setTheme,
    render,
    dispose,
  };
}
