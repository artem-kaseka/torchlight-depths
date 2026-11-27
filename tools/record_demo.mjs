#!/usr/bin/env node
/**
 * TORCHLIGHT DEPTHS — Deterministic 1920x1080 @ 60fps Demo Video Recorder
 *
 * Launches Playwright Chromium with hardware Vulkan WebGL flags at exact 1920x1080,
 * steps the simulation deterministically at 1/60s per frame via window.__TORCHLIGHT__,
 * captures crisp full-page JPEG (q98) frames via CDP Page.captureScreenshot piped
 * straight into ffmpeg, and assembles a curated 35-second 3-Act showcase with
 * smooth cinematic fadeblack transitions.
 *
 * Usage:
 *   node tools/record_demo.mjs            # Full 1920x1080 @ 60fps capture -> torchlight-depths-demo.mp4
 *   node tools/record_demo.mjs --dry-run  # Fast pre-scan & determinism verification (no video output)
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = '/home/artem/.t3/projects/dangeon';
const HTML_PATH = path.join(ROOT_DIR, 'torchlight-depths.html');
const HTML_URL = pathToFileURL(HTML_PATH).href;
const OUTPUT_MP4 = path.join(ROOT_DIR, 'torchlight-depths-demo.mp4');
const SEG_DIR = path.join(ROOT_DIR, 'tmp_qa', 'demo_segments');

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 60;
const DT = 1 / FPS;
const JPEG_QUALITY = 98;
const XFADE_SEC = 0.4;
const XFADE_FRAMES = Math.round(XFADE_SEC * FPS); // 24 frames

// Curated 35.0s final runtime (2,100 frames @ 60fps) accounting for 2x 0.4s xfade overlaps:
// Act 1: 21.4s (1,284f) + Act 2: 6.4s (384f) + Act 3: 8.0s (480f) - 0.8s overlap = 35.0s (2,100f)
const ACT1_FRAMES = 1284; // 21.4s continuous from t=0s on Depth 1
const ACT2_FRAMES = 384;  // 6.4s spanning stairs descent + DEPTH 2 banner + Depth 2 entry fights
const ACT3_FRAMES = 480;  // 8.0s spanning Crypt Warden boss approach + full boss combat + climax

const ACT2_LEAD_FRAMES = 150; // 2.5s before Depth 2 loads (~2.08s before touching stairs)
const ACT3_LEAD_FRAMES = 105; // 1.75s before sustained Crypt Warden clash (1.35s visible after 0.4s xfade)

const PRNG_SEED = 0x544f5243; // 'TORC' — guarantees bit-identical pre-scan & capture runs

const CHROMIUM_ARGS = [
  '--no-sandbox',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--use-gl=angle',
  '--use-angle=vulkan',
  '--enable-features=Vulkan',
];

async function loadPlaywright() {
  const candidates = [
    path.join(ROOT_DIR, 'node_modules/playwright/index.mjs'),
    path.join(ROOT_DIR, 'node_modules/playwright-core/index.mjs'),
    '/home/artem/.t3/projects/one-paper-square/node_modules/playwright/index.mjs',
    '/home/artem/.t3/projects/pirate-storm-threejs/node_modules/playwright-core/index.mjs',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return await import(pathToFileURL(c).href);
    }
  }
  const req = createRequire(import.meta.url);
  return req('playwright');
}

/**
 * Installed before page scripts run so:
 * 1) Math.random() is seeded deterministically (Pass 1 pre-scan === Pass 2 capture).
 * 2) Uncontrolled boot requestAnimationFrame ticks cannot drift frame count before setDeterministic(true).
 * 3) HUD depth-banner setTimeout(2200ms) & opacity fade stay locked to deterministic 1/60s simulation
 *    time rather than wall-clock screenshot capture time.
 */
function installDeterministicHarness(seed) {
  // 1. Deterministic Mulberry32 PRNG
  let s = seed >>> 0;
  Math.random = function seededRandom() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 2. Virtual timer clock synchronized to stepFixed(1/60)
  let virtualNowMs = 0;
  let nextTimerId = 1;
  const timers = new Map();

  window.setTimeout = function virtualSetTimeout(fn, delay = 0, ...args) {
    const id = nextTimerId++;
    timers.set(id, {
      id,
      fn,
      args,
      fireAt: virtualNowMs + Math.max(0, Number(delay) || 0),
    });
    return id;
  };
  window.clearTimeout = function virtualClearTimeout(id) {
    timers.delete(id);
  };

  // 3. Hold rAF during initial load so zero non-deterministic wall-clock frames slip in
  let rafId = 1;
  window.requestAnimationFrame = function heldRAF() {
    return rafId++;
  };
  window.cancelAnimationFrame = function heldCancelRAF() {};

  // 4. Deterministic HUD banner opacity driver (matches hud.js 420ms ease transition)
  let bannerOpacity = 0;
  let bannerStyled = false;
  function updateDeterministicBanner(dtMs) {
    const el = document.querySelector('.tl-banner');
    if (!el) return;
    if (!bannerStyled) {
      el.style.transition = 'none';
      bannerOpacity = el.classList.contains('visible') ? 1 : 0;
      el.style.opacity = bannerOpacity.toFixed(4);
      bannerStyled = true;
      return;
    }
    const target = el.classList.contains('visible') ? 1 : 0;
    const step = dtMs / 420;
    if (bannerOpacity < target) {
      bannerOpacity = Math.min(1, bannerOpacity + step);
    } else if (bannerOpacity > target) {
      bannerOpacity = Math.max(0, bannerOpacity - step);
    }
    // Smooth cubic ease for display
    const eased = bannerOpacity * bannerOpacity * (3 - 2 * bannerOpacity);
    el.style.opacity = eased.toFixed(4);
  }

  window.__DEMO_CLOCK__ = {
    advance(dtMs) {
      virtualNowMs += dtMs;
      const due = [];
      for (const t of timers.values()) {
        if (t.fireAt <= virtualNowMs + 1e-6) due.push(t);
      }
      due.sort((a, b) => a.fireAt - b.fireAt || a.id - b.id);
      for (const t of due) {
        if (!timers.has(t.id)) continue;
        timers.delete(t.id);
        if (typeof t.fn === 'function') {
          t.fn(...t.args);
        }
      }
      updateDeterministicBanner(dtMs);
    },
    syncBannerImmediate() {
      const el = document.querySelector('.tl-banner');
      if (!el) return;
      el.style.transition = 'none';
      bannerOpacity = el.classList.contains('visible') ? 1 : 0;
      el.style.opacity = bannerOpacity.toFixed(4);
      bannerStyled = true;
    },
    now() {
      return virtualNowMs;
    },
  };
}

async function openDeterministicPage(browser) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(installDeterministicHarness, PRNG_SEED);
  const page = await context.newPage();

  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.stack || err.message || String(err)}`);
  });

  await page.goto(HTML_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.__TORCHLIGHT__ && window.__TORCHLIGHT__.isReady()), {
    timeout: 15000,
  });
  await page.evaluate(() => {
    window.__TORCHLIGHT__.setDeterministic(true);
    window.__TORCHLIGHT__.setAutoPlay?.(true);
    window.__DEMO_CLOCK__.syncBannerImmediate();
  });

  return { context, page, errors };
}

/**
 * Pass 1: Fast dry-run pre-scan (no screenshots) to pinpoint exact curated frame indices:
 * - Depth 1 milestones (kills, key pickup, exact frame depth switches 1 -> 2)
 * - Depth 3 milestones after forceLevel(3) (exact frame Crypt Warden first takes damage & dies)
 */
async function prescanTimeline(browser) {
  const t0 = performance.now();
  const { context, page, errors } = await openDeterministicPage(browser);

  const scan = await page.evaluate(
    ({ dt, act1Frames, act2Lead, act2Frames, act3Lead }) => {
      const api = window.__TORCHLIGHT__;
      const clk = window.__DEMO_CLOCK__;
      const dtMs = dt * 1000;

      const d1Events = [];
      let prevKey = false;
      let prevKills = 0;
      let depth2Frame = -1;
      let act1EndState = null;

      // Step through Depth 1 until Depth 2 + post-entry window
      for (let f = 1; f <= 7200; f++) {
        const s = api.stepFixed(dt);
        clk.advance(dtMs);
        if (s.player.hasKey && !prevKey) {
          d1Events.push({ f, t: +(f * dt).toFixed(2), ev: 'GOT_KEY', kills: s.player.kills, gold: s.player.gold });
          prevKey = true;
        }
        if (s.player.kills !== prevKills) {
          d1Events.push({ f, t: +(f * dt).toFixed(2), ev: 'KILL', kills: s.player.kills });
          prevKills = s.player.kills;
        }
        if (f === act1Frames) {
          act1EndState = {
            kills: s.player.kills,
            gold: s.player.gold,
            hasKey: s.player.hasKey,
            hp: s.player.hp,
            depth: s.depth,
          };
        }
        if (s.depth === 2 && depth2Frame < 0) {
          depth2Frame = f;
          d1Events.push({ f, t: +(f * dt).toFixed(2), ev: 'DEPTH_2', kills: s.player.kills, gold: s.player.gold });
        }
        if (depth2Frame > 0 && f >= depth2Frame - act2Lead + act2Frames) {
          break;
        }
      }

      if (depth2Frame < 0) {
        throw new Error('Pre-scan failed: hero never transitioned from Depth 1 to Depth 2 within 120s.');
      }

      const act2StartFrame = Math.max(act1Frames, depth2Frame - act2Lead);
      const act2EndFrame = act2StartFrame + act2Frames;

      // Transition to Depth 3 at exact end of Act 2
      api.forceLevel(3);
      clk.syncBannerImmediate();

      let firstBossHitFrame = -1;
      let sustainedBossClashFrame = -1;
      let bossDeadFrame = -1;
      let bossInitialHp = null;
      const d3Events = [];

      for (let f = 1; f <= 7200; f++) {
        const s = api.stepFixed(dt);
        clk.advance(dtMs);
        const boss = s.boss;
        if (boss && bossInitialHp === null) {
          bossInitialHp = boss.maxHp;
        }
        if (boss && bossInitialHp !== null && boss.hp < bossInitialHp && firstBossHitFrame < 0) {
          firstBossHitFrame = f;
        }
        // Detect sustained boss melee engagement (ignores 1-HP incidental trap chip across the map)
        if (boss && bossInitialHp !== null && boss.hp <= bossInitialHp - 3 && sustainedBossClashFrame < 0) {
          sustainedBossClashFrame = f;
          d3Events.push({
            f,
            t: +(f * dt).toFixed(2),
            ev: 'BOSS_ENGAGED',
            bossName: boss.name,
            bossHp: boss.hp,
            bossMaxHp: boss.maxHp,
            playerHp: s.player.hp,
          });
        }
        if (sustainedBossClashFrame > 0 && !boss && bossDeadFrame < 0) {
          bossDeadFrame = f;
          d3Events.push({ f, t: +(f * dt).toFixed(2), ev: 'BOSS_DEFEATED', kills: s.player.kills });
          break;
        }
      }

      const bossAnchorFrame = sustainedBossClashFrame > 0 ? sustainedBossClashFrame : firstBossHitFrame;
      if (bossAnchorFrame < 0) {
        throw new Error('Pre-scan failed: hero never engaged Crypt Warden boss on Depth 3 within 120s.');
      }

      const act3StartFrame = Math.max(1, bossAnchorFrame - act3Lead);
      return {
        act1EndState,
        depth2Frame,
        act2StartFrame,
        act2EndFrame,
        firstBossHitFrame: bossAnchorFrame,
        bossDeadFrame,
        act3StartFrame,
        d1EventsCount: d1Events.length,
        d1KeyEvent: d1Events.find((e) => e.ev === 'GOT_KEY') || null,
        d3Events,
      };
    },
    {
      dt: DT,
      act1Frames: ACT1_FRAMES,
      act2Lead: ACT2_LEAD_FRAMES,
      act2Frames: ACT2_FRAMES,
      act3Lead: ACT3_LEAD_FRAMES,
    }
  );

  await context.close();
  if (errors.length > 0) {
    throw new Error(`Console/page errors during pre-scan:\n${errors.join('\n')}`);
  }

  const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(`[pre-scan] Completed in ${elapsed}s`);
  console.log(`[pre-scan] Act 1 end (f=${ACT1_FRAMES}):`, JSON.stringify(scan.act1EndState), 'key:', JSON.stringify(scan.d1KeyEvent));
  console.log(`[pre-scan] Act 2 window: f=${scan.act2StartFrame}..${scan.act2EndFrame} (Depth 2 loads at f=${scan.depth2Frame})`);
  console.log(
    `[pre-scan] Act 3 window: f=${scan.act3StartFrame}..${scan.act3StartFrame + ACT3_FRAMES} (boss clash at f=${scan.firstBossHitFrame}, defeated at f=${scan.bossDeadFrame})`
  );
  return scan;
}

/**
 * Spawn an ffmpeg process receiving raw JPEG frames over stdin and writing a
 * near-lossless intermediate segment MP4 (yuv444p, CRF 10) for zero-loss xfade assembly.
 */
function spawnSegmentEncoder(outPath) {
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', 'pipe:0',
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv444p',
    '-r', String(FPS),
    '-fps_mode', 'cfr',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv444p',
    '-color_range', 'tv',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-crf', '10',
    '-preset', 'veryfast',
    outPath,
  ];
  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });
  const done = new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg segment exited ${code}: ${stderr}`));
    });
  });

  async function writeFrame(buf) {
    if (!proc.stdin.write(buf)) {
      await new Promise((resolve) => proc.stdin.once('drain', resolve));
    }
  }

  async function finish() {
    proc.stdin.end();
    await done;
  }

  return { writeFrame, finish };
}

/**
 * Step simulation forward N frames without capturing screenshots (fast-forward).
 */
async function fastForward(page, frames) {
  if (frames <= 0) return null;
  return await page.evaluate(
    ({ count, dt }) => {
      const api = window.__TORCHLIGHT__;
      const clk = window.__DEMO_CLOCK__;
      const dtMs = dt * 1000;
      let state = null;
      for (let i = 0; i < count; i++) {
        state = api.stepFixed(dt);
        clk.advance(dtMs);
      }
      return state;
    },
    { count: frames, dt: DT }
  );
}

/**
 * Capture N deterministic 60fps frames into a segment MP4.
 */
async function captureSegment({ page, cdp, frames, outPath, label }) {
  const encoder = spawnSegmentEncoder(outPath);
  const t0 = performance.now();
  let lastState = null;

  for (let i = 0; i < frames; i++) {
    lastState = await page.evaluate((dt) => {
      const s = window.__TORCHLIGHT__.stepFixed(dt);
      window.__DEMO_CLOCK__.advance(dt * 1000);
      return {
        depth: s.depth,
        kills: s.player ? s.player.kills : 0,
        gold: s.player ? s.player.gold : 0,
        hp: s.player ? s.player.hp : 0,
        hasKey: s.player ? s.player.hasKey : false,
        bossHp: s.boss ? s.boss.hp : null,
      };
    }, DT);

    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: JPEG_QUALITY,
    });
    await encoder.writeFrame(Buffer.from(data, 'base64'));

    if ((i + 1) % 120 === 0 || i + 1 === frames) {
      const elapsed = (performance.now() - t0) / 1000;
      const msPerFrame = ((performance.now() - t0) / (i + 1)).toFixed(1);
      console.log(
        `[${label}] ${i + 1}/${frames} frames (${elapsed.toFixed(1)}s, ${msPerFrame}ms/f) ` +
          `depth=${lastState.depth} hp=${lastState.hp} kills=${lastState.kills} gold=${lastState.gold} key=${lastState.hasKey} bossHp=${lastState.bossHp}`
      );
    }
  }

  await encoder.finish();
  return lastState;
}

/**
 * Render an act's deterministic Web Audio track via Chromium's native OfflineAudioContext
 * and write it to a 48 kHz stereo WAV file on disk.
 */
async function renderActAudioWav(page, events, frames, outWavPath, options = {}) {
  const durationSec = frames / FPS;
  const b64 = await page.evaluate(
    async ({ evs, dur, opts }) => {
      return await window.__TORCHLIGHT__.renderOfflineAudio(evs, dur, opts);
    },
    { evs: events, dur: durationSec, opts: { sampleRate: 48000, ...options } }
  );
  fs.writeFileSync(outWavPath, Buffer.from(b64, 'base64'));
  return outWavPath;
}

/**
 * Join 3 act WAVs with 0.4s acrossfade transitions matching the exact fadeblack xfade points
 * into a single 35.0s 48 kHz stereo master WAV.
 */
function assembleMasterAudioWav(wav1, wav2, wav3, outMasterWav) {
  const filterComplex = [
    `[0:a][1:a]acrossfade=d=${XFADE_SEC}:c1=tri:c2=tri[a01]`,
    `[a01][2:a]acrossfade=d=${XFADE_SEC}:c1=tri:c2=tri,alimiter=limit=0.94:attack=3:release=40[aout]`,
  ].join(';');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel', 'warning',
      '-i', wav1,
      '-i', wav2,
      '-i', wav3,
      '-filter_complex', filterComplex,
      '-map', '[aout]',
      '-ar', '48000',
      '-ac', '2',
      '-c:a', 'pcm_s16le',
      outMasterWav,
    ],
    { stdio: 'inherit' }
  );
}

/**
 * Mux an existing video-only MP4 with the synchronized master WAV without re-encoding video.
 */
function muxAudioIntoExistingMp4(videoMp4, masterWav, outputPath) {
  const tmpOut = outputPath + '.mux.mp4';
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel', 'warning',
      '-i', videoMp4,
      '-i', masterWav,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '48000',
      '-ac', '2',
      '-shortest',
      '-movflags', '+faststart',
      tmpOut,
    ],
    { stdio: 'inherit' }
  );
  fs.renameSync(tmpOut, outputPath);
}

/**
 * Fast deterministic pass (no screenshots) that collects exact timestamped gameplay sound events
 * across all 3 acts matching the bit-identical video timeline, renders 3 stereo 48kHz WAVs via
 * OfflineAudioContext, and assembles the 35.0s master soundtrack.
 */
async function renderSynchronizedAudio(browser, plan, outMasterWav) {
  const { context, page, errors } = await openDeterministicPage(browser);
  const t0 = performance.now();

  const soundLog = await page.evaluate(
    ({ dt, act1Frames, act2Start, act2Frames, act3Start, act3Frames }) => {
      const api = window.__TORCHLIGHT__;
      const clk = window.__DEMO_CLOCK__;
      const dtMs = dt * 1000;

      const act1Events = [];
      const act2Events = [];
      const act3Events = [];
      let activeList = null;
      let localFrame = 0;

      api.setSoundEventSink((name, opts) => {
        if (!activeList) return;
        activeList.push({
          t: +(localFrame * dt).toFixed(4),
          name,
          opts: opts ? { ...opts } : {},
        });
      });

      // Act 1: f = 1..act1Frames
      activeList = act1Events;
      for (let i = 0; i < act1Frames; i++) {
        localFrame = i;
        api.stepFixed(dt);
        clk.advance(dtMs);
      }

      // Skip to Act 2 start
      activeList = null;
      const skip2 = act2Start - act1Frames;
      for (let i = 0; i < skip2; i++) {
        api.stepFixed(dt);
        clk.advance(dtMs);
      }

      // Act 2: act2Frames
      activeList = act2Events;
      for (let i = 0; i < act2Frames; i++) {
        localFrame = i;
        api.stepFixed(dt);
        clk.advance(dtMs);
      }

      // Jump to Depth 3 and skip to Act 3 start
      activeList = null;
      api.forceLevel(3);
      clk.syncBannerImmediate();
      for (let i = 0; i < act3Start; i++) {
        api.stepFixed(dt);
        clk.advance(dtMs);
      }

      // Act 3: act3Frames
      activeList = act3Events;
      for (let i = 0; i < act3Frames; i++) {
        localFrame = i;
        api.stepFixed(dt);
        clk.advance(dtMs);
      }

      api.setSoundEventSink(null);
      return { act1Events, act2Events, act3Events };
    },
    {
      dt: DT,
      act1Frames: ACT1_FRAMES,
      act2Start: plan.act2StartFrame,
      act2Frames: ACT2_FRAMES,
      act3Start: plan.act3StartFrame,
      act3Frames: ACT3_FRAMES,
    }
  );

  console.log(
    `[audio] Captured deterministic SFX events: act1=${soundLog.act1Events.length}, act2=${soundLog.act2Events.length}, act3=${soundLog.act3Events.length}`
  );

  fs.mkdirSync(SEG_DIR, { recursive: true });
  const wav1 = path.join(SEG_DIR, 'act1.wav');
  const wav2 = path.join(SEG_DIR, 'act2.wav');
  const wav3 = path.join(SEG_DIR, 'act3.wav');

  await renderActAudioWav(page, soundLog.act1Events, ACT1_FRAMES, wav1, {
    seed: 0x544c0001,
    fadeIn: 0.25,
    fadeOut: 0.05,
    masterVolume: 0.88,
  });
  await renderActAudioWav(page, soundLog.act2Events, ACT2_FRAMES, wav2, {
    seed: 0x544c0002,
    fadeIn: 0.05,
    fadeOut: 0.05,
    masterVolume: 0.88,
  });
  await renderActAudioWav(page, soundLog.act3Events, ACT3_FRAMES, wav3, {
    seed: 0x544c0003,
    fadeIn: 0.05,
    fadeOut: 0.65,
    masterVolume: 0.90,
  });

  await context.close();
  if (errors.length > 0) {
    throw new Error(`Console/page errors during audio render:\n${errors.join('\n')}`);
  }

  assembleMasterAudioWav(wav1, wav2, wav3, outMasterWav);
  const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(`[audio] Rendered & crossfaded 35.0s 48kHz stereo soundtrack in ${elapsed}s -> ${outMasterWav}`);
}

/**
 * Join the 3 segment MP4s with cinematic fadeblack xfade transitions + synchronized stereo audio
 * into the final H.264 yuv420p CRF 16 1920x1080 @ 60.00 fps + 192k AAC faststart MP4.
 */
function assembleFinalMp4(seg1, seg2, seg3, masterWav, outputPath) {
  const offset1 = +(ACT1_FRAMES / FPS - XFADE_SEC).toFixed(6); // 21.0s
  const offset2 = +(offset1 + ACT2_FRAMES / FPS - XFADE_SEC).toFixed(6); // 27.0s

  const filterComplex = [
    `[0:v]settb=AVTB,fps=${FPS}[v0]`,
    `[1:v]settb=AVTB,fps=${FPS}[v1]`,
    `[2:v]settb=AVTB,fps=${FPS}[v2]`,
    `[v0][v1]xfade=transition=fadeblack:duration=${XFADE_SEC}:offset=${offset1}[v01]`,
    `[v01][v2]xfade=transition=fadeblack:duration=${XFADE_SEC}:offset=${offset2},scale=in_range=tv:out_range=tv:out_color_matrix=bt709,format=yuv420p[vout]`,
  ].join(';');

  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'warning',
    '-i', seg1,
    '-i', seg2,
    '-i', seg3,
    '-i', masterWav,
    '-filter_complex', filterComplex,
    '-map', '[vout]',
    '-map', '3:a:0',
    '-r', String(FPS),
    '-fps_mode', 'cfr',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-color_range', 'tv',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-crf', '21',
    '-maxrate', '11M',
    '-bufsize', '22M',
    '-preset', 'medium',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-ac', '2',
    '-shortest',
    '-movflags', '+faststart',
    outputPath,
  ];

  console.log(`[assemble] Joining 3 acts + stereo audio with ${XFADE_SEC}s fadeblack transitions -> ${outputPath}`);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const audioOnly = process.argv.includes('--audio-only');
  const tStart = performance.now();
  const { chromium } = await loadPlaywright();

  console.log(`[init] Launching Chromium (${WIDTH}x${HEIGHT} @ ${FPS}fps) with Vulkan WebGL...`);
  const browser = await chromium.launch({
    headless: true,
    args: CHROMIUM_ARGS,
  });

  try {
    // Pass 1: Fast pre-scan to discover exact curated transition & boss frames
    const plan = await prescanTimeline(browser);
    if (dryRun) {
      console.log('[dry-run] Pre-scan complete. Exiting without recording.');
      return;
    }

    fs.mkdirSync(SEG_DIR, { recursive: true });
    const masterWavPath = path.join(SEG_DIR, 'master_audio.wav');

    // Render deterministic synchronized stereo Web Audio soundtrack
    await renderSynchronizedAudio(browser, plan, masterWavPath);

    if (audioOnly) {
      if (!fs.existsSync(OUTPUT_MP4)) {
        throw new Error(`--audio-only requires an existing ${OUTPUT_MP4}`);
      }
      console.log(`[mux] Muxing 48kHz stereo AAC audio into ${OUTPUT_MP4} (stream-copying 1080p60 video)...`);
      muxAudioIntoExistingMp4(OUTPUT_MP4, masterWavPath, OUTPUT_MP4);
      fs.rmSync(SEG_DIR, { recursive: true, force: true });
      const stat = fs.statSync(OUTPUT_MP4);
      const totalSec = ((performance.now() - tStart) / 1000).toFixed(1);
      console.log(`[done] Muxed synchronized stereo audio into ${OUTPUT_MP4} (${(stat.size / (1024 * 1024)).toFixed(2)} MiB) in ${totalSec}s.`);
      return;
    }

    const seg1Path = path.join(SEG_DIR, 'act1.mp4');
    const seg2Path = path.join(SEG_DIR, 'act2.mp4');
    const seg3Path = path.join(SEG_DIR, 'act3.mp4');

    // Pass 2: Full 1920x1080 60fps capture on fresh identical deterministic page
    const { context, page, errors } = await openDeterministicPage(browser);
    const cdp = await context.newCDPSession(page);

    const glInfo = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const gl = c ? c.getContext('webgl2') || c.getContext('webgl') : null;
      const dbg = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
      return {
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : 'NONE',
        canvas: c ? [c.width, c.height] : null,
      };
    });
    console.log('[webgl]', JSON.stringify(glInfo));

    // ---- ACT 1: Continuous start from t=0s on Depth 1 ----
    console.log(`[act1] Capturing ${ACT1_FRAMES} frames (${(ACT1_FRAMES / FPS).toFixed(2)}s) from t=0s...`);
    await captureSegment({
      page,
      cdp,
      frames: ACT1_FRAMES,
      outPath: seg1Path,
      label: 'act1',
    });

    // ---- Fast-forward to Act 2 window (2.5s before Depth 2 loads) ----
    const skipToAct2 = plan.act2StartFrame - ACT1_FRAMES;
    console.log(`[act2] Fast-forwarding ${skipToAct2} frames (${(skipToAct2 / FPS).toFixed(2)}s) to stairs approach...`);
    await fastForward(page, skipToAct2);

    // ---- ACT 2: Unlocking / descending stairs -> DEPTH 2 banner -> Depth 2 entry fights ----
    console.log(`[act2] Capturing ${ACT2_FRAMES} frames (${(ACT2_FRAMES / FPS).toFixed(2)}s)...`);
    const act2End = await captureSegment({
      page,
      cdp,
      frames: ACT2_FRAMES,
      outPath: seg2Path,
      label: 'act2',
    });
    if (act2End.depth !== 2) {
      throw new Error(`Expected Depth 2 by end of Act 2, got depth=${act2End.depth}`);
    }

    // ---- Jump to Depth 3 & fast-forward to 1.5s before Crypt Warden boss clash ----
    console.log(`[act3] Calling forceLevel(3) and fast-forwarding ${plan.act3StartFrame} frames (${(plan.act3StartFrame / FPS).toFixed(2)}s) to Crypt Warden arena...`);
    await page.evaluate(() => {
      window.__TORCHLIGHT__.forceLevel(3);
      window.__DEMO_CLOCK__.syncBannerImmediate();
    });
    await fastForward(page, plan.act3StartFrame);

    // ---- ACT 3: Crypt Warden Boss Combat ----
    console.log(`[act3] Capturing ${ACT3_FRAMES} frames (${(ACT3_FRAMES / FPS).toFixed(2)}s) of Crypt Warden combat...`);
    await captureSegment({
      page,
      cdp,
      frames: ACT3_FRAMES,
      outPath: seg3Path,
      label: 'act3',
    });

    await context.close();

    if (errors.length > 0) {
      throw new Error(`Console/page errors occurred during capture:\n${errors.join('\n')}`);
    }

    // ---- Final cinematic assembly ----
    assembleFinalMp4(seg1Path, seg2Path, seg3Path, masterWavPath, OUTPUT_MP4);

    // Clean up intermediate segment MP4s
    fs.rmSync(SEG_DIR, { recursive: true, force: true });

    const stat = fs.statSync(OUTPUT_MP4);
    const totalSec = ((performance.now() - tStart) / 1000).toFixed(1);
    console.log(
      `[done] Recorded ${OUTPUT_MP4} (${(stat.size / (1024 * 1024)).toFixed(2)} MiB) in ${totalSec}s with 0 console/page errors.`
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('[record_demo] FATAL:', err);
  process.exit(1);
});
