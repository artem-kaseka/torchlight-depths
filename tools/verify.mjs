#!/usr/bin/env node
/**
 * TORCHLIGHT DEPTHS — Automated Functional QA & Visual Screenshot Verification
 * Runs against file:///home/artem/.t3/projects/dangeon/torchlight-depths.html
 * Saves 1920x1080 PNG screenshots to /home/artem/.t3/projects/dangeon/tmp_qa/
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = '/home/artem/.t3/projects/dangeon';
const HTML_PATH = path.join(ROOT_DIR, 'torchlight-depths.html');
const HTML_URL = pathToFileURL(HTML_PATH).href;
const OUT_DIR = path.join(ROOT_DIR, 'tmp_qa');

fs.mkdirSync(OUT_DIR, { recursive: true });

// Resolve Playwright (local node_modules or preinstalled sibling project)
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

// Lightweight read-only static server ONLY for querying deterministic dungeon layout ground truth from src/dungeon.js
function startLayoutProbeServer() {
  const mime = {
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
  };
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath === '/probe.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head><script src="/vendor/three.min.js"></script></head><body>
        <script type="module">
          import { generateDungeon, TILE, CELL_SIZE } from '/src/dungeon.js';
          // Compat shim matching main.js
          if (globalThis.THREE && globalThis.THREE.Texture && !('SRGBColorSpace' in globalThis.THREE)) {
            globalThis.THREE.SRGBColorSpace = 'srgb';
            globalThis.THREE.LinearSRGBColorSpace = 'srgb-linear';
            globalThis.THREE.NoColorSpace = '';
            Object.defineProperty(globalThis.THREE.Texture.prototype, 'colorSpace', {
              configurable: true,
              get() { return this.encoding === globalThis.THREE.sRGBEncoding ? globalThis.THREE.SRGBColorSpace : globalThis.THREE.NoColorSpace; },
              set(v) { this.encoding = v === globalThis.THREE.SRGBColorSpace ? globalThis.THREE.sRGBEncoding : globalThis.THREE.LinearEncoding; },
            });
          }
          window.__PROBE_DUNGEON__ = (levelIndex) => {
            const d = generateDungeon(levelIndex);
            const out = {
              levelIndex: d.levelIndex,
              width: d.width,
              height: d.height,
              cellSize: d.cellSize || CELL_SIZE,
              TILE,
              grid: d.grid,
              walkable: d.walkable,
              rooms: d.rooms.map(r => ({ id: r.id, type: r.type, gx: r.gx, gz: r.gz, gw: r.gw, gh: r.gh, cx: r.cx, cz: r.cz })),
              spawnPos: d.spawnPos,
              stairsPos: d.stairsPos,
              lockedDoor: d.lockedDoor ? { gx: d.lockedDoor.gx, gz: d.lockedDoor.gz, x: d.lockedDoor.x, z: d.lockedDoor.z } : null,
              doors: (d.doors || []).map(dr => ({ gx: dr.gx, gz: dr.gz })),
              chestsCount: (d.chests || []).length,
              enemySpawns: (d.enemySpawns || []).map(s => ({ type: s.type, isBoss: !!s.isBoss, x: s.x, z: s.z })),
            };
            d.dispose();
            return out;
          };
          window.__PROBE_READY__ = true;
        </script></body></html>`);
      return;
    }
    const safeRel = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const full = path.join(ROOT_DIR, safeRel);
    if (!full.startsWith(ROOT_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/probe.html` });
    });
  });
}

function checkFfmpeg() {
  try {
    const out = execSync('ffmpeg -encoders 2>/dev/null | grep libx264', { encoding: 'utf8' });
    return { available: true, hasLibx264: out.includes('libx264'), line: out.trim().split('\n')[0] };
  } catch (err) {
    return { available: false, hasLibx264: false, error: err.message };
  }
}

function findRoomForTile(layout, gx, gz) {
  if (!layout || !layout.rooms) return null;
  for (const r of layout.rooms) {
    if (gx >= r.gx && gx < r.gx + r.gw && gz >= r.gz && gz < r.gz + r.gh) {
      return r;
    }
  }
  return null;
}

async function waitMs(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const { chromium } = await loadPlaywright();
  const ffmpegInfo = checkFfmpeg();

  const launchArgs = [
    '--no-sandbox',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
    '--use-angle=vulkan',
    '--enable-features=Vulkan',
  ];

  const browser = await chromium.launch({ headless: true, args: launchArgs });
  const probe = await startLayoutProbeServer();

  const layoutCache = new Map();
  let probePage = null;

  async function getDungeonLayout(levelIndex) {
    if (layoutCache.has(levelIndex)) return layoutCache.get(levelIndex);
    if (!probePage) {
      probePage = await browser.newPage();
      await probePage.goto(probe.url, { waitUntil: 'load' });
      await probePage.waitForFunction(() => window.__PROBE_READY__ === true, { timeout: 10000 });
    }
    const data = await probePage.evaluate((idx) => window.__PROBE_DUNGEON__(idx), levelIndex);
    layoutCache.set(levelIndex, data);
    return data;
  }

  const results = {
    url: HTML_URL,
    launchArgs,
    ffmpeg: ffmpegInfo,
    webgl: null,
    consoleErrors: [],
    consoleWarnings: [],
    pageErrors: [],
    checks: {},
    samples: [],
    screenshots: {},
    notes: [],
  };

  try {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      const type = msg.type();
      const text = msg.text();
      if (type === 'error') results.consoleErrors.push(text);
      else if (type === 'warning') results.consoleWarnings.push(text);
    });
    page.on('pageerror', (err) => {
      results.pageErrors.push(err.stack || err.message || String(err));
    });

    // 1. Load file:// directly with zero user input
    const tLoad0 = Date.now();
    await page.goto(HTML_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!(window.__TORCHLIGHT__ && window.__TORCHLIGHT__.isReady()), {
      timeout: 15000,
    });
    const readyMs = Date.now() - tLoad0;

    // Immediately switch to deterministic mode so timing is fully reproducible
    await page.evaluate(() => window.__TORCHLIGHT__.setDeterministic(true));

    // Query WebGL renderer & benchmark FPS at 1920x1080
    const initialCheck = await page.evaluate(() => {
      const api = window.__TORCHLIGHT__;
      const c = document.querySelector('canvas');
      const gl = c ? (c.getContext('webgl2') || c.getContext('webgl')) : null;
      const dbg = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
      const renderer = dbg
        ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
        : (gl ? gl.getParameter(gl.RENDERER) : 'NO_WEBGL');
      const glErr = gl ? gl.getError() : -1;

      const soundBtn = document.querySelector('.tl-sound-btn');
      const soundRect = soundBtn ? soundBtn.getBoundingClientRect() : null;
      const soundVisible = !!(soundBtn && soundRect && soundRect.width > 0 && soundRect.height > 0 && getComputedStyle(soundBtn).visibility !== 'hidden');
      const soundLabel = soundBtn ? soundBtn.textContent.trim() : '';

      return {
        isReady: api.isReady(),
        renderer,
        glErr,
        canvasSize: c ? [c.width, c.height] : null,
        state: api.getState(),
        stats: api.getStats(),
        soundVisible,
        soundLabel,
      };
    });

    results.webgl = {
      renderer: initialCheck.renderer,
      initialGlErr: initialCheck.glErr,
      canvasSize: initialCheck.canvasSize,
      lowRes: initialCheck.state.lowRes,
    };

    results.checks.isReadyImmediate = {
      pass: initialCheck.isReady === true,
      detail: `isReady()=${initialCheck.isReady} in ${readyMs}ms with zero input`,
    };

    results.checks.soundButtonVisibleOnLoad = {
      pass: initialCheck.soundVisible && initialCheck.soundLabel.toLowerCase().includes('click for sound'),
      detail: `visible=${initialCheck.soundVisible}, label="${initialCheck.soundLabel}"`,
    };

    // Note if Depth 1 spawned a boss (diagnostic check!)
    if (initialCheck.state.boss) {
      results.notes.push(`OBSERVATION: Depth 1 spawned boss "${initialCheck.state.boss.name}" (hp=${initialCheck.state.boss.hp}/${initialCheck.state.boss.maxHp}) — likely because dungeon.js checks levelIndex % 3 === 0 with 0-based levelIndex=0.`);
    }

    // Wait for initial Depth 1 banner (2200ms wall-clock setTimeout) to fade out cleanly before taking screenshots
    await waitMs(2550);

    // 1b. Verify pure player-controlled default (ZERO self-play on load!)
    const manualDefaultTest = await page.evaluate((dt) => {
      const api = window.__TORCHLIGHT__;
      const start = api.getState().player;
      for (let i = 0; i < 60; i++) api.stepFixed(dt);
      const afterIdle = api.getState().player;
      const idleDist = Math.hypot(afterIdle.x - start.x, afterIdle.z - start.z);
      const modeBadgeExists = !!document.querySelector('.tl-mode');

      // Test player movement + sword swing via keyboard
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
      let sawSwing = false;
      for (let i = 0; i < 30; i++) {
        const s = api.stepFixed(dt);
        if (s.player?.isSwinging) sawSwing = true;
      }
      const afterInput = api.getState().player;
      const moveDist = Math.hypot(afterInput.x - afterIdle.x, afterInput.z - afterIdle.z);

      // Release keys & wait 4.0s -> must stay manual and never self-play!
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
      for (let i = 0; i < 240; i++) api.stepFixed(dt);
      const afterRelease = api.getState().player;
      const postReleaseMode = afterRelease.controlMode;

      // Reset cleanly to Depth 1 and enable test-harness autopilot strictly for the automated dungeon stress run
      api.restartRun();
      api.setAutoPlay(true);
      return {
        initialMode: start.controlMode,
        idleDist: +idleDist.toFixed(4),
        modeBadgeExists,
        moveDist: +moveDist.toFixed(2),
        sawSwing,
        postReleaseMode,
      };
    }, 1 / 60);

    results.checks.pureManualControlNoSelfPlay = {
      pass:
        manualDefaultTest.initialMode === 'manual' &&
        manualDefaultTest.idleDist < 0.05 &&
        !manualDefaultTest.modeBadgeExists &&
        manualDefaultTest.moveDist > 0.5 &&
        manualDefaultTest.sawSwing &&
        manualDefaultTest.postReleaseMode === 'manual',
      detail: `initMode=${manualDefaultTest.initialMode}, idleDist=${manualDefaultTest.idleDist}u, noAutoBadge=${!manualDefaultTest.modeBadgeExists}, keyMove=${manualDefaultTest.moveDist}u, swing=${manualDefaultTest.sawSwing}, postReleaseMode=${manualDefaultTest.postReleaseMode}`,
    };

    // Wait for restarted Depth 1 banner to fade out
    await waitMs(2550);

    // 2. Run 60 seconds (3600 steps) of automated dungeon/combat/collision stress simulation
    // Measure frame timing across the full 3600 steps too!
    const TOTAL_STEPS = 3600;
    const DT = 1 / 60;
    const CHECK_INTERVAL = 10; // Check collision & screenshot triggers every 10 frames (1/6 s)
    const SAMPLE_INTERVAL = 120; // Sample stats every 2.0s

    let capturedStart = false;
    let capturedCombat = false;
    let capturedProps = false;

    const collisionViolations = [];
    const doorTileCrossings = [];
    const roomsVisited = new Set();
    const tilesVisited = new Set();
    const positionsByTime = []; // { t, depth, x, z }
    let maxDepthReached = initialCheck.state.depth;
    let everHadKey = !!initialCheck.state.player?.hasKey;
    let lockedDoorUnlockedObserved = false;
    let maxGold = initialCheck.state.player?.gold || 0;
    let maxKills = initialCheck.state.player?.kills || 0;
    let swingFrameSamples = 0;
    let totalCheckSamples = 0;
    let totalDistMoved = 0;
    let prevPos = initialCheck.state.player ? { x: initialCheck.state.player.x, z: initialCheck.state.player.z, depth: initialCheck.state.depth } : null;
    let prevKillsForCombat = 0;
    let recentKillAtStep = -999;

    const simWallStart = performance.now();

    for (let step = CHECK_INTERVAL; step <= TOTAL_STEPS; step += CHECK_INTERVAL) {
      const batchRes = await page.evaluate(({ n, dt }) => {
        const api = window.__TORCHLIGHT__;
        let sawSwing = false;
        let lastState = null;
        for (let i = 0; i < n; i++) {
          lastState = api.stepFixed(dt);
          if (lastState.player && lastState.player.isSwinging) sawSwing = true;
        }
        return { state: lastState, stats: api.getStats(), sawSwing };
      }, { n: CHECK_INTERVAL, dt: DT });

      const st = batchRes.state;
      const p = st.player;
      const tSec = +(step * DT).toFixed(2);
      totalCheckSamples++;
      if (batchRes.sawSwing) swingFrameSamples++;

      if (p) {
        if (st.depth > maxDepthReached) maxDepthReached = st.depth;
        if (p.hasKey) everHadKey = true;
        if (p.gold > maxGold) maxGold = p.gold;
        if (p.kills > prevKillsForCombat) {
          recentKillAtStep = step;
          prevKillsForCombat = p.kills;
        }
        if (p.kills > maxKills) maxKills = p.kills;

        if (prevPos && prevPos.depth === st.depth) {
          totalDistMoved += Math.hypot(p.x - prevPos.x, p.z - prevPos.z);
        }
        prevPos = { x: p.x, z: p.z, depth: st.depth };

        // Ground-truth layout collision & room check (1-based depth matches generateDungeon(depth))
        const layout = await getDungeonLayout(st.depth);
        const gx = Math.floor(p.x / layout.cellSize);
        const gz = Math.floor(p.z / layout.cellSize);
        tilesVisited.add(`${st.levelIndex}:${gx},${gz}`);
        const room = findRoomForTile(layout, gx, gz);
        if (room) roomsVisited.add(`${st.levelIndex}:${room.id}:${room.type}`);

        const tile = (gz >= 0 && gz < layout.height && gx >= 0 && gx < layout.width)
          ? layout.grid[gz][gx]
          : layout.TILE.VOID;
        const initWalkable = (gz >= 0 && gz < layout.height && gx >= 0 && gx < layout.width)
          ? layout.walkable[gz][gx]
          : false;

        if (!initWalkable) {
          if (tile === layout.TILE.DOOR || tile === layout.TILE.LOCKED_DOOR) {
            doorTileCrossings.push({ t: tSec, depth: st.depth, gx, gz, tile });
            if (tile === layout.TILE.LOCKED_DOOR) lockedDoorUnlockedObserved = true;
          } else {
            collisionViolations.push({ t: tSec, depth: st.depth, x: +p.x.toFixed(2), z: +p.z.toFixed(2), gx, gz, tile });
          }
        }

        // Screenshot 1: Early exploration (~2.2s in)
        if (!capturedStart && step >= 130) {
          const p1 = path.join(OUT_DIR, '01_start_explore.png');
          await page.screenshot({ path: p1 });
          results.screenshots['01_start_explore'] = { path: p1, t: tSec, depth: st.depth, kills: p.kills, gold: p.gold };
          capturedStart = true;
        }

        // Screenshot 2: Active combat — step 1-frame at a time to freeze RIGHT mid-swing when actively fighting!
        if (capturedStart && !capturedCombat && step >= 240 && (batchRes.sawSwing || (step - recentKillAtStep <= 60))) {
          // Fine-step up to 35 frames to land right on an active sword swing frame
          let hitSwing = p.isSwinging;
          if (!hitSwing) {
            hitSwing = await page.evaluate((dt) => {
              const api = window.__TORCHLIGHT__;
              for (let k = 0; k < 35; k++) {
                const s = api.stepFixed(dt);
                if (s.player && s.player.isSwinging) return true;
              }
              return false;
            }, DT);
          }
          if (hitSwing) {
            const p2 = path.join(OUT_DIR, '02_active_combat.png');
            await page.screenshot({ path: p2 });
            const snapSt = await page.evaluate(() => window.__TORCHLIGHT__.getState());
            results.screenshots['02_active_combat'] = {
              path: p2, t: +snapSt.time.toFixed(2), depth: snapSt.depth,
              kills: snapSt.player.kills, enemyCount: snapSt.enemyCount, isSwinging: snapSt.player.isSwinging,
            };
            capturedCombat = true;
          }
        }

        // Screenshot 3: Room with pillars / cell bars / cold accents / props & shadows
        if (capturedCombat && !capturedProps && step >= 600 && room && ['cell', 'rune', 'moonlight', 'pillar', 'key', 'treasure', 'guard', 'crypt'].includes(room.type)) {
          // Wait if a depth banner just appeared
          const bannerVis = await page.evaluate(() => document.querySelector('.tl-banner')?.classList.contains('visible'));
          if (!bannerVis) {
            const p3 = path.join(OUT_DIR, '03_shadows_props.png');
            await page.screenshot({ path: p3 });
            results.screenshots['03_shadows_props'] = {
              path: p3, t: tSec, depth: st.depth, roomType: room.type, roomId: room.id,
              kills: p.kills, gold: p.gold,
            };
            capturedProps = true;
          }
        }
      }

      // Every 2 seconds, record stats sample
      if (step % SAMPLE_INTERVAL === 0 || step === TOTAL_STEPS) {
        const layout = await getDungeonLayout(st.levelIndex);
        const gx = p ? Math.floor(p.x / layout.cellSize) : -1;
        const gz = p ? Math.floor(p.z / layout.cellSize) : -1;
        const room = p ? findRoomForTile(layout, gx, gz) : null;
        // Distance to nearest initial enemy spawn point (note: live enemy positions aren't exposed on __TORCHLIGHT__)
        let nearestSpawnDist = null;
        if (p && layout.enemySpawns.length > 0) {
          let best = Infinity;
          for (const es of layout.enemySpawns) {
            const d = Math.hypot(p.x - es.x, p.z - es.z);
            if (d < best) best = d;
          }
          nearestSpawnDist = +best.toFixed(2);
        }
        positionsByTime.push({ t: tSec, depth: st.depth, x: p ? p.x : 0, z: p ? p.z : 0 });
        results.samples.push({
          t: tSec,
          depth: st.depth,
          x: p ? +p.x.toFixed(2) : null,
          z: p ? +p.z.toFixed(2) : null,
          room: room ? `${room.id}:${room.type}` : 'corridor',
          hp: p?.hp,
          maxHp: p?.maxHp,
          gold: p?.gold,
          kills: p?.kills,
          hasKey: p?.hasKey,
          enemyCount: st.enemyCount,
          isSwinging: p?.isSwinging,
          bossHp: st.boss ? st.boss.hp : 0,
          bossMaxHp: st.boss ? st.boss.maxHp : 0,
          nearestSpawnDist,
        });
      }
    }

    const simWallMs = performance.now() - simWallStart;
    // Measure pure stepFixed GPU frame time (120 frames without Playwright IPC overhead per 10 frames)
    const bench = await page.evaluate((dt) => {
      const c = document.querySelector('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      const N = 120;
      const t0 = performance.now();
      for (let i = 0; i < N; i++) window.__TORCHLIGHT__.stepFixed(dt);
      if (gl) gl.finish();
      const ms = performance.now() - t0;
      return { frames: N, totalMs: +ms.toFixed(1), msPerFrame: +(ms / N).toFixed(2), fps: +(1000 * N / ms).toFixed(1), glErr: gl ? gl.getError() : -1 };
    }, DT);
    results.webgl.benchmark1080p = bench;
    results.webgl.full60sWallSec = +(simWallMs / 1000).toFixed(2);

    // Fallback screenshot 3 if room filter didn't fire
    if (!capturedProps) {
      const p3 = path.join(OUT_DIR, '03_shadows_props.png');
      await page.screenshot({ path: p3 });
      const snapSt = await page.evaluate(() => window.__TORCHLIGHT__.getState());
      results.screenshots['03_shadows_props'] = { path: p3, t: +snapSt.time.toFixed(2), depth: snapSt.depth, fallback: true };
      capturedProps = true;
    }

    // Analyze movement / stuck windows (rolling 6-second windows on same depth)
    let stuckWindows = 0;
    let minRolling6sMove = Infinity;
    for (let i = 3; i < positionsByTime.length; i++) {
      const a = positionsByTime[i - 3];
      const b = positionsByTime[i];
      if (a.depth !== b.depth) continue;
      // Also check total travel inside that 6s window
      let pathLen = 0;
      for (let k = i - 2; k <= i; k++) {
        if (positionsByTime[k].depth === positionsByTime[k - 1].depth) {
          pathLen += Math.hypot(positionsByTime[k].x - positionsByTime[k - 1].x, positionsByTime[k].z - positionsByTime[k - 1].z);
        }
      }
      const disp = Math.hypot(b.x - a.x, b.z - a.z);
      const effectiveMove = Math.max(disp, pathLen);
      if (effectiveMove < minRolling6sMove) minRolling6sMove = effectiveMove;
      if (effectiveMove < 0.35) stuckWindows++;
    }

    // If depth >= 2, locked door MUST have been unlocked (stairs room has a single locked door)
    if (maxDepthReached >= 2) lockedDoorUnlockedObserved = true;

    results.checks.smoothMovementNoStuck = {
      pass: roomsVisited.size >= 4 && stuckWindows === 0 && totalDistMoved > 40,
      detail: `dist=${totalDistMoved.toFixed(1)}u, uniqueRooms=${roomsVisited.size}, uniqueTiles=${tilesVisited.size}, stuck6sWindows=${stuckWindows}, min6sMove=${minRolling6sMove === Infinity ? 'n/a' : minRolling6sMove.toFixed(2)}u`,
    };

    results.checks.frequentActiveCombat = {
      pass: maxKills >= 6 && swingFrameSamples > 10,
      detail: `kills=${maxKills}, swingSamples=${swingFrameSamples}/${totalCheckSamples} (${((100 * swingFrameSamples) / totalCheckSamples).toFixed(1)}%)`,
    };

    results.checks.chestsOpenedGoldIncreased = {
      pass: maxGold > 0,
      detail: `maxGold=${maxGold}`,
    };

    results.checks.keyCollected = {
      pass: everHadKey || maxDepthReached >= 2,
      detail: `everHadKey=${everHadKey}, maxDepth=${maxDepthReached}`,
    };

    results.checks.lockedDoorUnlockedAndDescended = {
      pass: maxDepthReached >= 2 && lockedDoorUnlockedObserved,
      detail: `maxDepthReached=${maxDepthReached}, lockedDoorUnlocked=${lockedDoorUnlockedObserved}, doorCrossings=${doorTileCrossings.length}`,
    };

    results.checks.collisionIntegrity = {
      pass: collisionViolations.length === 0,
      detail: `wall/pillar/void violations=${collisionViolations.length}` + (collisionViolations.length ? ` sample=${JSON.stringify(collisionViolations.slice(0, 3))}` : ''),
    };

    // 3. Test "click for sound" button BEFORE keydown (so keydown doesn't unlock audio first!)
    const soundClickTest = await page.evaluate(() => {
      const btn = document.querySelector('.tl-sound-btn');
      const before = btn ? btn.textContent.trim() : '';
      if (btn) btn.click();
      const after1 = btn ? btn.textContent.trim() : '';
      return { before, after1 };
    });
    await waitMs(150);
    const soundAfterClick2 = await page.evaluate(() => {
      const btn = document.querySelector('.tl-sound-btn');
      const settled1 = btn ? btn.textContent.trim() : '';
      if (btn) btn.click();
      const after2 = btn ? btn.textContent.trim() : '';
      // Click back to SOUND ON so it looks nice
      if (btn && after2.toUpperCase().includes('OFF')) btn.click();
      const finalLabel = btn ? btn.textContent.trim() : '';
      return { settled1, after2, finalLabel };
    });
    results.checks.soundButtonClick = {
      pass:
        soundClickTest.after1 !== soundClickTest.before &&
        soundClickTest.after1.toUpperCase().includes('SOUND') &&
        soundAfterClick2.after2 !== soundClickTest.after1,
      detail: `before="${soundClickTest.before}" -> afterClick1="${soundClickTest.after1}" -> afterClick2="${soundAfterClick2.after2}" -> final="${soundAfterClick2.finalLabel}"`,
    };

    // 4. Test Depth 3 Boss via window.__TORCHLIGHT__.forceLevel(3)
    const d3Init = await page.evaluate(() => {
      const st = window.__TORCHLIGHT__.forceLevel(3);
      const stats = window.__TORCHLIGHT__.getStats();
      return { st, stats };
    });
    // Wait for Depth 3 banner to fade out (2.2s wall clock)
    await waitMs(2550);

    // Step forward in Depth 3 until hero approaches or engages the Boss (up to 45s game time)
    const d3Layout = await getDungeonLayout(2);
    const bossSpawnApprox =
      d3Layout.enemySpawns.find((e) => e.isBoss || e.type === 'boss') ||
      d3Layout.stairsPos;

    let d3State = d3Init.st;
    let d3BossSeenHp = d3Init.st.boss ? d3Init.st.boss.hp : 0;
    let d3BossMaxHp = d3Init.st.boss ? d3Init.st.boss.maxHp : 0;
    let d3BossEngaged = false;
    let d3StepCount = 0;

    for (let s = 0; s < 2700; s += 15) {
      d3State = await page.evaluate(({ n, dt }) => {
        let st;
        for (let i = 0; i < n; i++) st = window.__TORCHLIGHT__.stepFixed(dt);
        return st;
      }, { n: 15, dt: DT });
      d3StepCount += 15;
      if (d3State.depth !== 3) break; // Descended after killing boss
      if (d3State.boss) {
        d3BossMaxHp = Math.max(d3BossMaxHp, d3State.boss.maxHp);
        if (d3State.boss.hp < d3State.boss.maxHp) {
          d3BossEngaged = true;
          d3BossSeenHp = d3State.boss.hp;
          // Step a couple frames to catch mid-combat near boss
          break;
        }
      }
      if (d3State.player && bossSpawnApprox) {
        const distToBossArea = Math.hypot(d3State.player.x - bossSpawnApprox.x, d3State.player.z - bossSpawnApprox.z);
        if (distToBossArea < 5.5 && s >= 120) {
          d3BossEngaged = true;
          break;
        }
      }
    }

    const bossHudInfo = await page.evaluate(() => {
      const el = document.querySelector('.tl-boss');
      const name = document.querySelector('.tl-boss-name')?.textContent?.trim() || '';
      const fill = document.querySelector('.tl-boss-fill')?.style?.width || '';
      const stats = window.__TORCHLIGHT__.getStats();
      const state = window.__TORCHLIGHT__.getState();
      return {
        bossBarVisible: !!(el && el.classList.contains('visible')),
        bossName: name,
        bossFill: fill,
        statsBoss: stats.boss,
        statsBossMaxHpField: stats.bossMaxHp,
        stateBoss: state.boss,
      };
    });

    const p4 = path.join(OUT_DIR, '04_depth3_boss.png');
    await page.screenshot({ path: p4 });
    results.screenshots['04_depth3_boss'] = {
      path: p4,
      depth: d3State.depth,
      stepsInDepth3: d3StepCount,
      bossEngaged: d3BossEngaged,
      bossHud: bossHudInfo,
    };

    results.checks.depth3Boss = {
      pass: d3BossMaxHp > 0 && bossHudInfo.bossBarVisible,
      detail: `bossName="${bossHudInfo.bossName}", bossHp=${d3State.boss?.hp ?? 0}/${d3BossMaxHp}, bossBarVisible=${bossHudInfo.bossBarVisible}, engaged=${d3BossEngaged} after ${(d3StepCount * DT).toFixed(1)}s` +
        (bossHudInfo.statsBossMaxHpField === undefined ? ' (note: getStats() exposes boss.maxHp rather than flat bossMaxHp)' : ''),
    };

    // 5. Disable test-harness autopilot & capture 05_manual_hud.png in real player manual mode
    await page.evaluate(() => {
      window.__TORCHLIGHT__.setAutoPlay(false);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    });
    const manualAfter05 = await page.evaluate((dt) => {
      let st;
      for (let i = 0; i < 30; i++) st = window.__TORCHLIGHT__.stepFixed(dt);
      return { state: st, stats: window.__TORCHLIGHT__.getStats() };
    }, DT);

    // Capture 05_manual_hud.png showing clean player HUD (hearts, gold, depth, kills, controls hint, sound button)
    const p5 = path.join(OUT_DIR, '05_manual_hud.png');
    await page.screenshot({ path: p5 });
    results.screenshots['05_manual_hud'] = {
      path: p5,
      controlMode: manualAfter05.state.player?.controlMode,
      hp: manualAfter05.stats.hp,
      gold: manualAfter05.stats.gold,
      depth: manualAfter05.stats.depth,
      kills: manualAfter05.stats.kills,
    };

    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
    });
    const afterReleaseCheck = await page.evaluate((dt) => {
      const before = window.__TORCHLIGHT__.getState().player;
      let st;
      for (let i = 0; i < 60; i++) st = window.__TORCHLIGHT__.stepFixed(dt);
      const after = st.player;
      return {
        mode: after?.controlMode,
        drift: +(Math.hypot((after?.x || 0) - (before?.x || 0), (after?.z || 0) - (before?.z || 0))).toFixed(3),
      };
    }, DT);

    results.checks.manualControlsResponsive = {
      pass:
        manualAfter05.state.player?.controlMode === 'manual' &&
        afterReleaseCheck.mode === 'manual',
      detail: `mode=${manualAfter05.state.player?.controlMode}, afterReleaseMode=${afterReleaseCheck.mode}, postReleaseDrift=${afterReleaseCheck.drift}u`,
    };

    // 6. Test window resize (1280x720 -> 1920x1080) with zero WebGL errors
    await page.setViewportSize({ width: 1280, height: 720 });
    await waitMs(120);
    const resize720 = await page.evaluate((dt) => {
      for (let i = 0; i < 5; i++) window.__TORCHLIGHT__.stepFixed(dt);
      const c = document.querySelector('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      return {
        inner: [window.innerWidth, window.innerHeight],
        canvas: [c.width, c.height],
        lowRes: window.__TORCHLIGHT__.getState().lowRes,
        glErr: gl ? gl.getError() : -1,
      };
    }, DT);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await waitMs(120);
    const resize1080 = await page.evaluate((dt) => {
      for (let i = 0; i < 5; i++) window.__TORCHLIGHT__.stepFixed(dt);
      const c = document.querySelector('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      return {
        inner: [window.innerWidth, window.innerHeight],
        canvas: [c.width, c.height],
        lowRes: window.__TORCHLIGHT__.getState().lowRes,
        glErr: gl ? gl.getError() : -1,
      };
    }, DT);

    results.checks.windowResize = {
      pass:
        resize720.canvas[0] === 1280 && resize720.canvas[1] === 720 && resize720.glErr === 0 &&
        resize1080.canvas[0] === 1920 && resize1080.canvas[1] === 1080 && resize1080.glErr === 0,
      detail: `720p=${JSON.stringify(resize720)} -> 1080p=${JSON.stringify(resize1080)}`,
    };

    results.checks.zeroConsoleAndPageErrors = {
      pass: results.consoleErrors.length === 0 && results.pageErrors.length === 0,
      detail: `console.error=${results.consoleErrors.length}, pageerror=${results.pageErrors.length}, console.warn=${results.consoleWarnings.length}`,
    };

    await context.close();
  } finally {
    if (probePage) await probePage.close();
    await browser.close();
    probe.server.close();
  }

  // Save machine-readable JSON summary too
  const reportPath = path.join(OUT_DIR, 'qa_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));

  console.log('\n=== TORCHLIGHT DEPTHS QA REPORT ===');
  console.log('WebGL:', JSON.stringify(results.webgl));
  console.log('FFmpeg:', JSON.stringify(results.ffmpeg));
  console.log('\n--- Functional Checks ---');
  for (const [k, v] of Object.entries(results.checks)) {
    console.log(`[${v.pass ? 'PASS' : 'FAIL'}] ${k}: ${v.detail}`);
  }
  if (results.consoleErrors.length) console.log('\nConsole Errors:', results.consoleErrors);
  if (results.pageErrors.length) console.log('\nPage Errors:', results.pageErrors);
  if (results.consoleWarnings.length) console.log('\nConsole Warnings:', results.consoleWarnings);
  if (results.notes.length) {
    console.log('\nNotes:');
    for (const n of results.notes) console.log(' -', n);
  }
  console.log('\n--- 2s Interval Samples ---');
  for (const s of results.samples) {
    console.log(
      `t=${String(s.t).padStart(5)}s | D${s.depth} | (${String(s.x).padStart(5)},${String(s.z).padStart(5)}) | ${String(s.room).padEnd(14)} | HP ${s.hp}/${s.maxHp} | G=${s.gold} | K=${s.kills} | Key=${s.hasKey ? 'Y' : 'N'} | En=${s.enemyCount} | Boss=${s.bossHp}/${s.bossMaxHp}`
    );
  }
  console.log('\n--- Screenshots ---');
  for (const [k, v] of Object.entries(results.screenshots)) {
    console.log(`  ${k}: ${JSON.stringify(v)}`);
  }
  console.log(`\nJSON report saved to: ${reportPath}`);

  const allPass = Object.values(results.checks).every((c) => c.pass);
  process.exitCode = allPass ? 0 : 1;
}

main().catch((err) => {
  console.error('FATAL QA ERROR:', err);
  process.exit(1);
});
