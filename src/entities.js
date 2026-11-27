import { createHeroModel, createMonsterModel } from './models.js';

const THREE = globalThis.THREE;

// ============================================================================
// TORCHLIGHT DEPTHS — Entities, Solid Collision, Combat, A* AI & Manual Control
// ============================================================================

const INV_SQRT2 = Math.SQRT1_2;
const MANUAL_IDLE_TIMEOUT = 3.5;

const BOSS_NAMES = [
  'Crypt Warden',
  'Bone Lord',
  'Ash-Crown Ossuary',
  'Warden of the Deep',
];

const BOSS_SUBTITLES = [
  'KEEPER OF BONES',
  'SOVEREIGN OF ASH',
  'EMPEROR OF THE CRYPT',
  'LORD OF THE ABYSS',
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a, b, t) {
  const diff = normalizeAngle(b - a);
  return a + diff * clamp(t, 0, 1);
}

function isDoorOpen(door) {
  if (!door) return true;
  if (typeof door.open === 'boolean') return door.open;
  if (typeof door.isOpen === 'boolean') return door.isOpen;
  return false;
}

function isDoorLocked(door) {
  if (!door) return false;
  if (isDoorOpen(door)) return false;
  if (typeof door.locked === 'boolean') return door.locked;
  if (typeof door.isLocked === 'boolean') return door.isLocked;
  return false;
}

function openDoorObject(door) {
  if (!door) return;
  if (typeof door.unlock === 'function' && isDoorLocked(door)) {
    door.unlock();
  }
  if (typeof door.locked === 'boolean') door.locked = false;
  if (typeof door.isLocked === 'boolean') door.isLocked = false;

  if (typeof door.openDoor === 'function') {
    door.openDoor();
  } else if (typeof door.setOpen === 'function') {
    door.setOpen(true);
  } else if (typeof door.open === 'function') {
    door.open();
  }
  if (typeof door.open !== 'function') door.open = true;
  if (typeof door.isOpen === 'boolean') door.isOpen = true;
}

function getColliderBounds(c) {
  if (!c) return null;
  if (typeof c.minX === 'number' && typeof c.maxX === 'number' && typeof c.minZ === 'number' && typeof c.maxZ === 'number') {
    return { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ };
  }
  if (c.min && c.max) {
    return { minX: c.min.x, maxX: c.max.x, minZ: c.min.z, maxZ: c.max.z };
  }
  if (typeof c.x === 'number' && typeof c.z === 'number') {
    const hw = c.hw ?? c.halfW ?? (c.w != null ? c.w * 0.5 : (c.width != null ? c.width * 0.5 : 0.4));
    const hd = c.hd ?? c.halfD ?? (c.d != null ? c.d * 0.5 : (c.depth != null ? c.depth * 0.5 : hw));
    return { minX: c.x - hw, maxX: c.x + hw, minZ: c.z - hd, maxZ: c.z + hd };
  }
  return null;
}

export function createGameWorld(scene, levelData, particles, callbacks = {}, carryStats = null) {
  const cb = callbacks || {};
  const cellSize = levelData.cellSize || 2.0;
  const gridW = levelData.width || 30;
  const gridH = levelData.height || 30;

  function gridToWorld(gx, gz) {
    if (typeof levelData.gridToWorld === 'function') {
      const p = levelData.gridToWorld(gx, gz);
      if (Array.isArray(p)) return { x: p[0], z: p[1] };
      if (p && typeof p.x === 'number') return { x: p.x, z: p.z };
    }
    return { x: (gx + 0.5) * cellSize, z: (gz + 0.5) * cellSize };
  }

  function worldToGrid(x, z) {
    if (typeof levelData.worldToGrid === 'function') {
      const g = levelData.worldToGrid(x, z);
      if (Array.isArray(g)) return { gx: g[0], gz: g[1] };
      if (g && typeof g.gx === 'number') return { gx: g.gx, gz: g.gz };
      if (g && typeof g.x === 'number') return { gx: g.x, gz: g.z };
    }
    return { gx: Math.floor(x / cellSize), gz: Math.floor(z / cellSize) };
  }

  function resolvePosXZ(obj) {
    if (!obj) return null;
    if (typeof obj.x === 'number' && typeof obj.z === 'number') {
      return { x: obj.x, z: obj.z };
    }
    if (obj.position && typeof obj.position.x === 'number') {
      return { x: obj.position.x, z: obj.position.z };
    }
    if (typeof obj.gx === 'number' && typeof obj.gz === 'number') {
      return gridToWorld(obj.gx, obj.gz);
    }
    return null;
  }

  // ---- Walkability grid adapter (supports 2D [gz][gx], [gx][gz], or flat 1D) ----
  const rawWalk = levelData.walkable;
  const is2DWalk = Array.isArray(rawWalk) && Array.isArray(rawWalk[0]);
  const isXYWalk = is2DWalk && rawWalk.length === gridW && rawWalk[0].length === gridH && gridW !== gridH;

  function isBaseWalkable(gx, gz) {
    if (gx < 0 || gz < 0 || gx >= gridW || gz >= gridH) return false;
    if (!rawWalk) return true;
    if (is2DWalk) {
      return isXYWalk ? !!rawWalk[gx]?.[gz] : !!rawWalk[gz]?.[gx];
    }
    return !!rawWalk[gz * gridW + gx];
  }

  // Identify door tiles (doors & lockedDoor)
  const allDoors = [];
  if (Array.isArray(levelData.doors)) {
    for (const d of levelData.doors) if (d) allDoors.push(d);
  }
  if (levelData.lockedDoor && !allDoors.includes(levelData.lockedDoor)) {
    allDoors.push(levelData.lockedDoor);
  }

  const doorTileMap = new Map(); // "gx,gz" -> door
  for (const d of allDoors) {
    const p = resolvePosXZ(d);
    if (!p) continue;
    const g = worldToGrid(p.x, p.z);
    doorTileMap.set(`${g.gx},${g.gz}`, d);
  }

  const lockedDoor = levelData.lockedDoor || null;
  const lockedDoorPos = resolvePosXZ(lockedDoor);
  const lockedDoorGrid = lockedDoorPos ? worldToGrid(lockedDoorPos.x, lockedDoorPos.z) : null;

  // Precompute static obstacle penalties/blocks for A* (so AI routes cleanly around pillars & props)
  const colliders = Array.isArray(levelData.colliders) ? levelData.colliders : [];
  const tileBlockedByProp = new Uint8Array(gridW * gridH);
  const tilePropPenalty = new Float32Array(gridW * gridH);

  for (const c of colliders) {
    if (!c || c.doorRef || c.solid === false || c.disabled) continue;
    const b = getColliderBounds(c);
    if (!b) continue;
    const gMin = worldToGrid(b.minX + 0.05, b.minZ + 0.05);
    const gMax = worldToGrid(b.maxX - 0.05, b.maxZ - 0.05);
    for (let gz = Math.max(0, gMin.gz); gz <= Math.min(gridH - 1, gMax.gz); gz++) {
      for (let gx = Math.max(0, gMin.gx); gx <= Math.min(gridW - 1, gMax.gx); gx++) {
        if (!isBaseWalkable(gx, gz)) continue;
        if (doorTileMap.has(`${gx},${gz}`)) continue;
        const wCenter = gridToWorld(gx, gz);
        // Check if collider truly blocks the center of this walkable tile (like a pillar/brazier)
        const pad = 0.14;
        const overlapsCenter =
          wCenter.x >= b.minX - pad && wCenter.x <= b.maxX + pad &&
          wCenter.z >= b.minZ - pad && wCenter.z <= b.maxZ + pad;
        if (overlapsCenter) {
          tileBlockedByProp[gz * gridW + gx] = 1;
        } else {
          tilePropPenalty[gz * gridW + gx] = Math.max(tilePropPenalty[gz * gridW + gx], 0.8);
        }
      }
    }
  }

  // Ensure spawn, key, stairs, and doors are never accidentally flagged as prop-blocked
  const keyPositionsToKeepClear = [
    resolvePosXZ(levelData.spawnPos),
    resolvePosXZ(levelData.stairsPos),
    resolvePosXZ(levelData.keyItem),
    lockedDoorPos,
  ];
  for (const p of keyPositionsToKeepClear) {
    if (!p) continue;
    const g = worldToGrid(p.x, p.z);
    if (g.gx >= 0 && g.gz >= 0 && g.gx < gridW && g.gz < gridH) {
      tileBlockedByProp[g.gz * gridW + g.gx] = 0;
    }
  }

  function isTileWalkableForAI(gx, gz, allowLockedDoor = false) {
    if (gx < 0 || gz < 0 || gx >= gridW || gz >= gridH) return false;
    const key = `${gx},${gz}`;
    const door = doorTileMap.get(key);
    if (door) {
      if (isDoorOpen(door)) return true;
      if (isDoorLocked(door)) return allowLockedDoor;
      return true; // Unlocked wooden doors open automatically as hero approaches
    }
    if (!isBaseWalkable(gx, gz)) return false;
    if (tileBlockedByProp[gz * gridW + gx]) return false;
    return true;
  }

  function isTileWalkableForPhysics(gx, gz) {
    if (gx < 0 || gz < 0 || gx >= gridW || gz >= gridH) return false;
    const door = doorTileMap.get(`${gx},${gz}`);
    if (door && isDoorOpen(door)) return true;
    return isBaseWalkable(gx, gz);
  }

  // ---- Active trap lookup for A* avoidance ----
  const traps = Array.isArray(levelData.traps) ? levelData.traps : [];
  function getTrapCostAtTile(gx, gz) {
    if (traps.length === 0) return 0;
    const wc = gridToWorld(gx, gz);
    for (let i = 0; i < traps.length; i++) {
      const tr = traps[i];
      if (!tr) continue;
      const tp = resolvePosXZ(tr);
      if (!tp) continue;
      const dx = tp.x - wc.x;
      const dz = tp.z - wc.z;
      if (dx * dx + dz * dz < (cellSize * 0.55) * (cellSize * 0.55)) {
        const active = !!(tr.active || tr.isActive);
        return active ? 7.5 : 1.5;
      }
    }
    return 0;
  }

  // ---- Strict No-Corner-Cutting Grid A* Pathfinder ----
  const DIRS = [
    [1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
    [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
  ];

  const astarSize = gridW * gridH;
  const gScore = new Float32Array(astarSize);
  const fScore = new Float32Array(astarSize);
  const cameFrom = new Int32Array(astarSize);
  const visitedMark = new Uint32Array(astarSize);
  const closedMark = new Uint32Array(astarSize);
  let searchStamp = 1;

  function findNearestWalkableTile(gx, gz, allowLocked = false, refX = null, refZ = null) {
    if (isTileWalkableForAI(gx, gz, allowLocked)) return { gx, gz };
    const useRef = typeof refX === 'number' && typeof refZ === 'number';
    for (let r = 1; r <= 4; r++) {
      let best = null;
      let bestScore = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = gx + dx;
          const nz = gz + dz;
          if (!isTileWalkableForAI(nx, nz, allowLocked)) continue;
          if (!useRef) return { gx: nx, gz: nz };
          const wc = gridToWorld(nx, nz);
          const d = Math.hypot(wc.x - refX, wc.z - refZ);
          const clearBonus = hasClearLine(refX, refZ, wc.x, wc.z) ? 0 : 4.0;
          const score = d + clearBonus;
          if (score < bestScore) {
            bestScore = score;
            best = { gx: nx, gz: nz };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  function findPath(startX, startZ, goalX, goalZ, opts = {}) {
    const allowLocked = !!opts.allowLocked;
    const avoidTraps = opts.avoidTraps !== false;
    const maxNodes = opts.maxNodes ?? 700;

    const sgRaw = worldToGrid(startX, startZ);
    const ggRaw = worldToGrid(goalX, goalZ);
    const sg = findNearestWalkableTile(sgRaw.gx, sgRaw.gz, allowLocked, startX, startZ);
    const gg = findNearestWalkableTile(ggRaw.gx, ggRaw.gz, allowLocked, goalX, goalZ);
    if (!sg || !gg) return null;

    if (sg.gx === gg.gx && sg.gz === gg.gz) {
      return [{ x: goalX, z: goalZ }];
    }

    searchStamp++;
    if (searchStamp > 0xfffffff0) {
      visitedMark.fill(0);
      closedMark.fill(0);
      searchStamp = 1;
    }

    const startIdx = sg.gz * gridW + sg.gx;
    const goalIdx = gg.gz * gridW + gg.gx;

    // Lightweight binary min-heap on indices
    const heap = [startIdx];
    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(gg.gx - sg.gx, gg.gz - sg.gz);
    cameFrom[startIdx] = -1;
    visitedMark[startIdx] = searchStamp;

    function heapPush(idx) {
      heap.push(idx);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (fScore[heap[p]] <= fScore[heap[i]]) break;
        const tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
      }
    }

    function heapPop() {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        const len = heap.length;
        while (true) {
          const l = (i << 1) + 1;
          const r = l + 1;
          let smallest = i;
          if (l < len && fScore[heap[l]] < fScore[heap[smallest]]) smallest = l;
          if (r < len && fScore[heap[r]] < fScore[heap[smallest]]) smallest = r;
          if (smallest === i) break;
          const tmp = heap[i];
          heap[i] = heap[smallest];
          heap[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    }

    let expanded = 0;
    let found = false;

    while (heap.length > 0 && expanded < maxNodes) {
      const cur = heapPop();
      if (cur === goalIdx) {
        found = true;
        break;
      }
      if (closedMark[cur] === searchStamp) continue;
      closedMark[cur] = searchStamp;
      expanded++;

      const cx = cur % gridW;
      const cz = (cur / gridW) | 0;
      const curG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const dx = DIRS[d][0];
        const dz = DIRS[d][1];
        const nx = cx + dx;
        const nz = cz + dz;
        if (!isTileWalkableForAI(nx, nz, allowLocked)) continue;

        // STRICT anti-corner-cutting: diagonal requires BOTH orthogonal neighbors walkable!
        if (dx !== 0 && dz !== 0) {
          if (!isTileWalkableForAI(cx + dx, cz, allowLocked) || !isTileWalkableForAI(cx, cz + dz, allowLocked)) {
            continue;
          }
        }

        const nIdx = nz * gridW + nx;
        if (closedMark[nIdx] === searchStamp) continue;

        let stepCost = DIRS[d][2] + tilePropPenalty[nIdx];
        if (avoidTraps) stepCost += getTrapCostAtTile(nx, nz);

        const tentativeG = curG + stepCost;
        if (visitedMark[nIdx] !== searchStamp || tentativeG < gScore[nIdx]) {
          visitedMark[nIdx] = searchStamp;
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentativeG;
          fScore[nIdx] = tentativeG + Math.hypot(gg.gx - nx, gg.gz - nz);
          heapPush(nIdx);
        }
      }
    }

    if (!found) return null;

    const rev = [];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      const gx = cur % gridW;
      const gz = (cur / gridW) | 0;
      rev.push(gridToWorld(gx, gz));
      cur = cameFrom[cur];
    }
    rev.reverse();
    return rev;
  }

  // ---- Solid Circle-vs-AABB & Grid-Wall Collision Physics ----
  function resolveCircleAABB(ent, minX, maxX, minZ, maxZ) {
    const r = ent.radius;
    const cx = clamp(ent.x, minX, maxX);
    const cz = clamp(ent.z, minZ, maxZ);
    const dx = ent.x - cx;
    const dz = ent.z - cz;
    const distSq = dx * dx + dz * dz;

    if (distSq >= r * r) return false;

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = r - dist;
      ent.x += (dx / dist) * push;
      ent.z += (dz / dist) * push;
      return true;
    }

    // Center is inside AABB: push out along nearest edge
    const penL = Math.abs(ent.x - minX);
    const penR = Math.abs(maxX - ent.x);
    const penT = Math.abs(ent.z - minZ);
    const penB = Math.abs(maxZ - ent.z);
    const minPen = Math.min(penL, penR, penT, penB);
    if (minPen === penL) ent.x = minX - r;
    else if (minPen === penR) ent.x = maxX + r;
    else if (minPen === penT) ent.z = minZ - r;
    else ent.z = maxZ + r;
    return true;
  }

  function resolveWorldCollision(ent) {
    const r = ent.radius;
    // Clamp inside overall dungeon bounds
    const maxWorldX = gridW * cellSize - r;
    const maxWorldZ = gridH * cellSize - r;
    ent.x = clamp(ent.x, r, maxWorldX);
    ent.z = clamp(ent.z, r, maxWorldZ);

    for (let iter = 0; iter < 2; iter++) {
      // 1. Active colliders (walls, pillars, props, closed doors)
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c || c.solid === false || c.disabled) continue;
        if (c.doorRef && isDoorOpen(c.doorRef)) continue;
        if (c.open === true) continue;
        const b = getColliderBounds(c);
        if (!b) continue;
        // Quick broadphase reject
        if (ent.x + r < b.minX || ent.x - r > b.maxX || ent.z + r < b.minZ || ent.z - r > b.maxZ) {
          continue;
        }
        resolveCircleAABB(ent, b.minX, b.maxX, b.minZ, b.maxZ);
      }

      // 2. Tile-grid wall safety clamping (guarantees zero wall clipping even if a wall collider is absent)
      const g = worldToGrid(ent.x, ent.z);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = g.gx + dx;
          const nz = g.gz + dz;
          if (isTileWalkableForPhysics(nx, nz)) continue;
          const minX = nx * cellSize;
          const maxX = (nx + 1) * cellSize;
          const minZ = nz * cellSize;
          const maxZ = (nz + 1) * cellSize;
          resolveCircleAABB(ent, minX, maxX, minZ, maxZ);
        }
      }
    }
  }

  function moveEntityWithCollision(ent, moveX, moveZ) {
    const dist = Math.hypot(moveX, moveZ);
    const maxStep = ent.radius * 0.45;
    const steps = dist > maxStep ? Math.min(6, Math.ceil(dist / maxStep)) : 1;
    const sx = moveX / steps;
    const sz = moveZ / steps;
    for (let s = 0; s < steps; s++) {
      ent.x += sx;
      ent.z += sz;
      resolveWorldCollision(ent);
    }
  }

  function hasClearLine(ax, az, bx, bz) {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 0.45));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const g = worldToGrid(x, z);
      if (!isTileWalkableForAI(g.gx, g.gz, false)) return false;
    }
    return true;
  }

  // ---- Player Setup ----
  const depth = typeof levelData.depth === 'number'
    ? levelData.depth
    : (typeof levelData.levelIndex === 'number'
      ? levelData.levelIndex + 1
      : (carryStats?.depth ?? 1));

  const spawn = resolvePosXZ(levelData.spawnPos) || gridToWorld(Math.floor(gridW / 2), Math.floor(gridH / 2));
  const stairsPos = resolvePosXZ(levelData.stairsPos);

  const heroModel = createHeroModel();
  heroModel.group.position.set(spawn.x, 0, spawn.z);
  scene.add(heroModel.group);

  const maxHp = carryStats?.maxHp ?? 10;
  const startHp = carryStats && typeof carryStats.hp === 'number'
    ? clamp(carryStats.hp, 1, maxHp)
    : maxHp;

  const player = {
    x: spawn.x,
    y: 0,
    z: spawn.z,
    angle: 0,
    radius: 0.38,
    mass: 1.0,
    hp: startHp,
    maxHp,
    gold: carryStats?.gold ?? 0,
    kills: carryStats?.kills ?? 0,
    potions: carryStats?.potions ?? 2,
    hasKey: !levelData.keyItem,
    depth,
    controlMode: 'manual',
    dead: false,
    torchWorldPos: new THREE.Vector3(spawn.x, 1.35, spawn.z),
    torchIntensity: 1.0,
    isSwinging: false,
    mesh: heroModel.group,

    // Internal combat & physics state
    vx: 0,
    vz: 0,
    kbX: 0,
    kbZ: 0,
    prevAngle: 0,
    angularVel: 0,
    swingTimer: 0,
    swingDuration: 0.34,
    swingCooldown: 0,
    swingDir: 1,
    comboStep: 0,
    activeComboStep: 0,
    comboResetTimer: 0,
    swingVfxEmitted: false,
    heavyImpactVfxEmitted: false,
    attackBufferTimer: 0,
    attackBufferAimAngle: null,
    swingHitSet: new Set(),
    invulnTimer: 0,
    hitTimer: 0,
    potionTimer: 0,
    potionDuration: 0.68,
    potionCooldown: 0,
    stepSoundTimer: 0,
    turnDustCooldown: 0,
  };

  resolveWorldCollision(player);
  heroModel.group.position.set(player.x, 0, player.z);
  heroModel.group.updateMatrixWorld(true);
  heroModel.torchTip.getWorldPosition(player.torchWorldPos);

  // ---- Minimap Fog-of-War Explored Grid (2D [gz][gx]) ----
  const explored = Array.from({ length: gridH }, () => new Array(gridW).fill(false));
  let lastExploredGx = -999;
  let lastExploredGz = -999;
  const EXPLORE_RADIUS = 5.5;
  const EXPLORE_RADIUS_SQ = EXPLORE_RADIUS * EXPLORE_RADIUS;

  function revealAroundPlayer() {
    const g = worldToGrid(player.x, player.z);
    if (g.gx === lastExploredGx && g.gz === lastExploredGz) return;
    lastExploredGx = g.gx;
    lastExploredGz = g.gz;
    const radCeil = Math.ceil(EXPLORE_RADIUS);
    const minZ = Math.max(0, g.gz - radCeil);
    const maxZ = Math.min(gridH - 1, g.gz + radCeil);
    const minX = Math.max(0, g.gx - radCeil);
    const maxX = Math.min(gridW - 1, g.gx + radCeil);
    for (let gz = minZ; gz <= maxZ; gz++) {
      const dz = gz - g.gz;
      const dzSq = dz * dz;
      const row = explored[gz];
      for (let gx = minX; gx <= maxX; gx++) {
        const dx = gx - g.gx;
        if (dx * dx + dzSq <= EXPLORE_RADIUS_SQ) {
          row[gx] = true;
        }
      }
    }
  }
  revealAroundPlayer();

  // ---- Combat Micro-Hitstop & Dying Tumbling Effects (e.g. Giant Rat Death Roll) ----
  let hitstopTimer = 0;
  const dyingEffects = [];

  // ---- Monster Spawning ----
  const enemies = [];
  let enemyIdCounter = 1;

  function makeEnemyStats(type) {
    const t = String(type || 'skeleton').toLowerCase();
    if (t === 'rat' || t === 'giant_rat') {
      return {
        type: 'rat',
        isBoss: false,
        name: 'Giant Rat',
        hp: 3 + Math.floor((depth - 1) * 0.45),
        speed: 3.3,
        radius: 0.30,
        mass: 0.65,
        aggroRange: 9.0,
        attackRange: 1.25,
        telegraphDur: 0.28,
        strikeDur: 0.24,
        attackCooldown: 0.72,
        damage: 1,
        goldDrop: 6 + ((Math.random() * 6) | 0) + depth,
      };
    }
    if (t === 'slime' || t === 'ooze') {
      return {
        type: 'slime',
        isBoss: false,
        name: 'Dungeon Slime',
        hp: 5 + Math.floor((depth - 1) * 0.65),
        speed: 2.0,
        radius: 0.38,
        mass: 0.95,
        aggroRange: 8.2,
        attackRange: 1.35,
        telegraphDur: 0.40,
        strikeDur: 0.28,
        attackCooldown: 0.95,
        damage: 1,
        goldDrop: 8 + ((Math.random() * 7) | 0) + depth,
      };
    }
    if (t === 'boss' || t === 'crypt_warden' || t === 'bone_lord') {
      const bossIdx = Math.max(0, Math.floor((depth - 1) / 3)) % BOSS_NAMES.length;
      return {
        type: 'boss',
        isBoss: true,
        name: BOSS_NAMES[bossIdx],
        subtitle: BOSS_SUBTITLES[bossIdx] || 'KEEPER OF BONES',
        hp: 16 + depth * 3,
        speed: 2.25,
        radius: 0.66,
        mass: 3.5,
        aggroRange: 11.5,
        attackRange: 2.55,
        slamRadius: 2.85,
        telegraphDur: 0.58,
        slamTelegraphDur: 0.58,
        strikeDur: 0.42,
        slamStrikeDur: 0.58,
        attackCooldown: 1.12,
        damage: 2,
        goldDrop: 45 + depth * 15,
      };
    }
    return {
      type: 'skeleton',
      isBoss: false,
      name: 'Skeleton',
      hp: 4 + Math.floor((depth - 1) * 0.6),
      speed: 2.45,
      radius: 0.36,
      mass: 1.0,
      aggroRange: 8.8,
      attackRange: 1.55,
      telegraphDur: 0.38,
      strikeDur: 0.26,
      attackCooldown: 0.85,
      damage: 1,
      goldDrop: 9 + ((Math.random() * 7) | 0) + depth,
    };
  }

  function spawnEnemy(spawnDef) {
    const pos = resolvePosXZ(spawnDef);
    if (!pos) return null;
    const type = spawnDef.isBoss ? 'boss' : (spawnDef.type || 'skeleton');
    const st = makeEnemyStats(type);
    const model = createMonsterModel(st.type);
    model.group.position.set(pos.x, 0, pos.z);
    scene.add(model.group);

    const enemy = {
      id: enemyIdCounter++,
      ...st,
      maxHp: st.hp,
      x: pos.x,
      y: 0,
      z: pos.z,
      spawnX: pos.x,
      spawnZ: pos.z,
      angle: Math.random() * Math.PI * 2,
      kbX: 0,
      kbZ: 0,
      alive: true,
      dead: false,
      aggro: false,
      bossAwakened: false,
      attackState: 'none', // 'none' | 'telegraph' | 'strike'
      attackKind: 'cleave', // for boss: 'cleave' | 'backhand' | 'slam'
      attackVariant: 0, // alternating swing style for skeletons
      attackCount: 0,
      attackTimer: 0,
      attackDidHit: false,
      slamImpactDone: false,
      cooldownTimer: Math.random() * 0.4,
      hitTimer: 0,
      trapCooldown: 0,
      roamTimer: 1.0 + Math.random() * 2.5,
      roamTarget: null,
      path: null,
      pathTimer: 0,
      model,
      mesh: model.group,
    };

    resolveWorldCollision(enemy);
    model.group.position.set(enemy.x, 0, enemy.z);
    if (enemy.isBoss && model.setHealthRatio) {
      model.setHealthRatio(1);
    }
    enemies.push(enemy);
    return enemy;
  }

  let hasBossSpawn = false;
  if (Array.isArray(levelData.enemySpawns)) {
    for (const sp of levelData.enemySpawns) {
      if (!sp) continue;
      if (sp.isBoss || String(sp.type || '').toLowerCase() === 'boss') hasBossSpawn = true;
      spawnEnemy(sp);
    }
  }

  // Every 3rd level (1-based depth 3, 6, 9...) guarantees a Boss encounter if dungeon.js didn't emit one.
  const isFallbackBossLevel = depth >= 3 && depth % 3 === 0;
  if (isFallbackBossLevel && !hasBossSpawn) {
    let bossPos = null;
    if (stairsPos) {
      // Place boss near stairs room (slightly offset from stairs)
      const g = worldToGrid(stairsPos.x, stairsPos.z);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
        if (isTileWalkableForAI(g.gx + dx, g.gz + dz, true)) {
          bossPos = gridToWorld(g.gx + dx, g.gz + dz);
          break;
        }
      }
      bossPos = bossPos || stairsPos;
    }
    if (bossPos) {
      spawnEnemy({ type: 'boss', isBoss: true, x: bossPos.x, z: bossPos.z });
    }
  }

  // ---- Interactive World Items (Chests, Key, Doors, Stairs) ----
  const chests = Array.isArray(levelData.chests) ? levelData.chests : [];
  let keyCollected = !levelData.keyItem;
  let levelCompleted = false;
  let hudDirty = true;
  let hudEmitTimer = 0;

  function isChestOpened(ch) {
    if (!ch) return true;
    return !!(ch._opened || ch.opened || ch.isOpen);
  }

  function tryOpenChest(ch) {
    if (!ch || isChestOpened(ch)) return;
    ch._opened = true;
    let res = null;
    if (typeof ch.open === 'function') {
      res = ch.open();
    } else {
      ch.opened = true;
    }
    const pos = resolvePosXZ(ch) || { x: player.x, z: player.z };
    const goldGain = (res && typeof res.gold === 'number')
      ? res.gold
      : (typeof ch.gold === 'number' ? ch.gold : (16 + ((Math.random() * 18) | 0) + depth * 5));
    player.gold += goldGain;

    const givePotion = (res && res.potion) || ch.hasPotion || (player.potions < 4 && Math.random() < 0.72);
    if (givePotion) {
      player.potions = Math.min(5, player.potions + 1);
    }

    particles?.emitPickup?.({ x: pos.x, y: 0.4, z: pos.z }, 'gold');
    cb.onFloatingText?.(pos.x, 1.05, pos.z, `+${goldGain}g`, 'gold');
    cb.onSound?.('chest');
    cb.onSound?.('coin');
    cb.onEvent?.(`+${goldGain} GOLD`, 'gold');
    if (givePotion) {
      cb.onEvent?.('FOUND POTION', 'heal');
    }
    hudDirty = true;
  }

  function tryCollectKey() {
    if (keyCollected || !levelData.keyItem) return;
    const kp = resolvePosXZ(levelData.keyItem);
    if (!kp) return;
    const d = Math.hypot(kp.x - player.x, kp.z - player.z);
    if (d <= 1.38) {
      keyCollected = true;
      player.hasKey = true;
      if (typeof levelData.keyItem.collect === 'function') {
        levelData.keyItem.collect();
      } else if (typeof levelData.keyItem.pickup === 'function') {
        levelData.keyItem.pickup();
      } else {
        levelData.keyItem.collected = true;
        if (levelData.keyItem.mesh) levelData.keyItem.mesh.visible = false;
      }
      particles?.emitPickup?.({ x: kp.x, y: 0.6, z: kp.z }, 'key');
      cb.onSound?.('key');
      cb.onEvent?.('FOUND DUNGEON KEY', 'key');
      hudDirty = true;
    }
  }

  function updateWorldInteractions() {
    // 1. Key pickup
    tryCollectKey();

    // 2. Doors (auto-open unlocked doors, unlock locked door when player has key)
    for (let i = 0; i < allDoors.length; i++) {
      const door = allDoors[i];
      if (!door || isDoorOpen(door)) continue;
      const dp = resolvePosXZ(door);
      if (!dp) continue;
      const d = Math.hypot(dp.x - player.x, dp.z - player.z);
      if (isDoorLocked(door)) {
        if (player.hasKey && d <= 2.35) {
          openDoorObject(door);
          particles?.emitPickup?.({ x: dp.x, y: 1.0, z: dp.z }, 'unlock');
          cb.onSound?.('doorUnlock');
          cb.onEvent?.('STAIRS UNLOCKED', 'key');
          aiPath = null; // Immediately re-evaluate route into newly opened area!
          hudDirty = true;
        }
      } else if (d <= 2.05) {
        openDoorObject(door);
        cb.onSound?.('doorUnlock');
      }
    }

    // 3. Chests
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (!ch || isChestOpened(ch)) continue;
      const cp = resolvePosXZ(ch);
      if (!cp) continue;
      if (Math.hypot(cp.x - player.x, cp.z - player.z) <= 2.05) {
        tryOpenChest(ch);
      }
    }

    // 4. Stairs -> level complete!
    if (!levelCompleted && stairsPos) {
      const bossAlive = enemies.some((e) => e.alive && e.isBoss);
      const lockedStillClosed = lockedDoor && isDoorLocked(lockedDoor);
      if (!lockedStillClosed && (!bossAlive || player.controlMode === 'manual')) {
        if (Math.hypot(stairsPos.x - player.x, stairsPos.z - player.z) <= 1.25) {
          levelCompleted = true;
          cb.onLevelComplete?.(getStats());
        }
      }
    }
  }

  // ---- Player Combat & Healing Actions ----
  function startPlayerSwing(aimAngle = null) {
    if (player.swingCooldown > 0 || player.swingTimer > 0) return false;
    if (typeof aimAngle === 'number') {
      player.angle = aimAngle;
    }

    // 3-Hit Combo progression: 0 (Forehand Diagonal Cut) -> 1 (Rising Backhand) -> 2 (Leaping Overhead Cleave)
    const step = player.comboResetTimer > 0 ? player.comboStep : 0;
    player.activeComboStep = step;
    player.comboStep = (step + 1) % 3;

    if (step === 2) {
      player.swingDuration = 0.48;
      player.swingCooldown = 0.56;
      player.swingDir = 1;
      player.comboResetTimer = 0.95;
    } else if (step === 1) {
      player.swingDuration = 0.33;
      player.swingCooldown = 0.39;
      player.swingDir = -1;
      player.comboResetTimer = 1.15;
    } else {
      player.swingDuration = 0.34;
      player.swingCooldown = 0.39;
      player.swingDir = 1;
      player.comboResetTimer = 1.15;
    }

    player.swingTimer = player.swingDuration;
    player.swingVfxEmitted = false;
    player.heavyImpactVfxEmitted = false;
    player.swingHitSet.clear();
    player.isSwinging = true;
    cb.onSound?.('swordSwing', { comboStep: step, heavy: step === 2 });
    return true;
  }

  function drinkPotion() {
    if (player.potions <= 0 || player.potionCooldown > 0 || player.hp >= player.maxHp) return false;
    const prevHp = player.hp;
    player.potions--;
    player.hp = Math.min(player.maxHp, player.hp + 3);
    const healed = Math.max(1, Math.round(player.hp - prevHp));
    player.potionDuration = 0.68;
    player.potionTimer = player.potionDuration;
    player.potionCooldown = 1.6;
    particles?.emitPickup?.(player, 'potion');
    cb.onFloatingText?.(player.x, 1.55, player.z, `+${healed} HP`, 'heal');
    cb.onSound?.('potion');
    cb.onEvent?.('POTION +3 HP', 'heal');
    hudDirty = true;
    return true;
  }

  function damagePlayer(amount, fromX, fromZ, soundName = 'playerHit') {
    if (player.invulnTimer > 0 || levelCompleted) return;
    player.hp = Math.max(0, player.hp - amount);
    player.invulnTimer = 0.68;
    player.hitTimer = 0.24;
    heroModel.triggerFlash(0xff4433, 0.20);

    const dx = player.x - fromX;
    const dz = player.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    player.kbX += (dx / len) * 4.8;
    player.kbZ += (dz / len) * 4.8;

    particles?.emitHitSparks?.(player, dx, dz, 10, 0xff7050);
    cb.onFloatingText?.(player.x, 1.55, player.z, `-${amount}`, 'playerHit');
    cb.onSound?.(soundName);
    cb.onCameraShake?.(0.28);
    hudDirty = true;

    if (player.hp <= 0) {
      if (autoPlayEnabled) {
        // Safeguard only when automated demo bot is explicitly enabled
        player.hp = Math.min(player.maxHp, 4);
        player.invulnTimer = 1.4;
        heroModel.triggerFlash(0xffdf80, 0.35);
        particles?.emitPickup?.(player, 'secondwind');
        cb.onSound?.('potion');
        cb.onEvent?.('SECOND WIND!', 'heal');
        cb.onCameraShake?.(0.42);
        for (const e of enemies) {
          if (!e.alive) continue;
          const ex = e.x - player.x;
          const ez = e.z - player.z;
          const dist = Math.hypot(ex, ez);
          if (dist < 4.0 && dist > 0.001) {
            const push = e.isBoss ? 3.5 : 8.0;
            e.kbX += (ex / dist) * push;
            e.kbZ += (ez / dist) * push;
            e.hitTimer = 0.22;
            e.model.triggerFlash(0xffdf80, 0.18);
          }
        }
      } else if (!player.dead) {
        player.dead = true;
        player.isSwinging = false;
        player.swingTimer = 0;
        cb.onEvent?.('YOU HAVE FALLEN', 'boss');
        cb.onCameraShake?.(0.55);
        cb.onPlayerDeath?.(getStats());
      }
      hudDirty = true;
    }
  }

  function damageEnemy(enemy, amount, fromX, fromZ, isTrap = false, opts = null) {
    if (!enemy || !enemy.alive) return;
    const isHeavy = !!(opts && opts.heavy);
    enemy.hp -= amount;
    enemy.hitTimer = isHeavy ? 0.26 : 0.20;
    enemy.aggro = true;
    enemy.model.triggerFlash(enemy.hp <= 0 ? 0xffffff : (isHeavy ? 0xffe082 : 0xff5a3c), 0.18);

    const dx = enemy.x - fromX;
    const dz = enemy.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    const baseKb = enemy.isBoss ? 2.6 : (isTrap ? 4.5 : 6.8);
    const kbForce = isHeavy ? baseKb * 1.25 : baseKb; // +25% knockback on Heavy Overhead Cleave!
    enemy.kbX += (dx / len) * kbForce;
    enemy.kbZ += (dz / len) * kbForce;

    const sparkCount = enemy.isBoss ? (isHeavy ? 26 : 18) : (isHeavy ? 22 : 13);
    particles?.emitHitSparks?.(enemy, dx, dz, sparkCount, isHeavy ? 0xffe082 : 0xffd28a);
    if (isHeavy) {
      particles?.emitFootstepDust?.(enemy, false);
      particles?.emitShockwave?.(enemy, 1.45, 0xffc44d, 0.26);
    }
    const floatY = enemy.isBoss ? 2.35 : (enemy.type === 'rat' ? 0.95 : (enemy.type === 'slime' ? 1.15 : 1.45));
    cb.onFloatingText?.(enemy.x, floatY, enemy.z, isHeavy ? `-${amount}!` : `-${amount}`, isHeavy ? 'crit' : 'hit');
    cb.onSound?.('hit', { isBoss: enemy.isBoss, heavy: isHeavy });
    cb.onCameraShake?.(enemy.isBoss ? (isHeavy ? 0.30 : 0.22) : (isHeavy ? 0.22 : 0.14));

    // Crisp micro-hitstop (~24ms standard, ~38ms heavy blows/kills, ~48ms boss hits/kills)
    if (!isTrap) {
      if (enemy.isBoss) {
        hitstopTimer = Math.max(hitstopTimer, isHeavy || enemy.hp <= 0 ? 0.048 : 0.036);
      } else if (isHeavy || enemy.hp <= 0) {
        hitstopTimer = Math.max(hitstopTimer, 0.038);
      } else {
        hitstopTimer = Math.max(hitstopTimer, 0.022);
      }
    }

    if (enemy.isBoss && enemy.model.setHealthRatio) {
      enemy.model.setHealthRatio(Math.max(0, enemy.hp) / enemy.maxHp);
      hudDirty = true;
    }

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.dead = true;
      player.kills++;
      player.gold += enemy.goldDrop;

      // Occasional bonus potion drop when hero is hurt (Boss always drops a potion!)
      if (enemy.isBoss || (player.hp <= player.maxHp * 0.65 && player.potions < 3 && Math.random() < 0.38)) {
        player.potions = Math.min(5, player.potions + 1);
        particles?.emitPickup?.(enemy, 'potion');
      }

      particles?.emitDeathBurst?.(enemy, enemy.type);
      cb.onSound?.('monsterDie', { type: enemy.type, isBoss: enemy.isBoss });
      cb.onSound?.('coin');
      cb.onCameraShake?.(enemy.isBoss ? 0.55 : 0.18);

      if (enemy.isBoss) {
        particles?.emitShockwave?.(enemy, 4.4, 0xff6e20, 0.55);
        particles?.emitShockwave?.(enemy, 3.1, 0xffd262, 0.38, 0.05);
        particles?.emitScorchDecal?.(enemy, 2.6);
        cb.onEvent?.(`${enemy.name.toUpperCase()} SLAIN!`, 'boss');
      }

      if (enemy.type === 'rat') {
        // Giant Rat: dramatic tumbling death roll across the flagstones before disappearing!
        dyingEffects.push({
          model: enemy.model,
          mesh: enemy.mesh,
          x: enemy.x,
          y: 0.08,
          z: enemy.z,
          vx: (dx / len) * (isHeavy ? 5.2 : 4.1),
          vy: 2.8,
          vz: (dz / len) * (isHeavy ? 5.2 : 4.1),
          angle: enemy.angle,
          radius: enemy.radius,
          age: 0,
          duration: 0.48,
        });
      } else {
        scene.remove(enemy.mesh);
        enemy.model.dispose();
      }
      hudDirty = true;
    }
  }

  function evaluatePlayerSwordHits() {
    if (player.swingTimer <= 0) return;
    const step = player.activeComboStep;
    const isHeavy = step === 2;
    const progress = 1 - player.swingTimer / player.swingDuration;

    // Emit blade-wake slash sparks right as the sword accelerates out of anticipation!
    const vfxTrigger = isHeavy ? 0.29 : 0.17;
    if (!player.swingVfxEmitted && progress >= vfxTrigger) {
      player.swingVfxEmitted = true;
      particles?.emitSlash?.(
        player,
        player.angle,
        isHeavy ? 1.95 : 1.60,
        isHeavy ? 0xffc458 : 0xffd28a,
        { heavy: isHeavy, comboStep: step, reverse: step === 1 }
      );
    }

    // Combo 3 Overhead Executioner's Cleave: flagstone impact dust & molten spark wave on slam!
    if (isHeavy && !player.heavyImpactVfxEmitted && progress >= 0.50) {
      player.heavyImpactVfxEmitted = true;
      const slamX = player.x + Math.sin(player.angle) * 1.18;
      const slamZ = player.z + Math.cos(player.angle) * 1.18;
      particles?.emitFootstepDust?.({ x: slamX, z: slamZ }, false);
      particles?.emitShockwave?.({ x: slamX, z: slamZ }, 1.25, 0xffd262, 0.24);
      cb.onCameraShake?.(0.11);
    }

    const hitStart = isHeavy ? 0.29 : 0.17;
    const hitEnd = isHeavy ? 0.62 : 0.56;
    if (progress < hitStart || progress > hitEnd) return;

    const reach = isHeavy ? 2.58 : 2.32;
    const fwdX = Math.sin(player.angle);
    const fwdZ = Math.cos(player.angle);
    const cosHalfArc = Math.cos(((isHeavy ? 72 : 66) * Math.PI) / 180);

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || player.swingHitSet.has(e.id)) continue;
      const dx = e.x - player.x;
      const dz = e.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.radius) continue;

      const dot = dist > 0.001 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot >= cosHalfArc || dist < 0.95 + e.radius) {
        player.swingHitSet.add(e.id);
        const baseDmg = (player.kills % 4 === 3) ? 3 : 2;
        const dmg = isHeavy ? baseDmg + 1 : baseDmg;
        damageEnemy(e, dmg, player.x, player.z, false, { heavy: isHeavy });
      }
    }
  }

  // ---- Traps Update ----
  function updateTraps(dt) {
    if (traps.length === 0) return;
    for (let i = 0; i < traps.length; i++) {
      const tr = traps[i];
      if (!tr || !(tr.active || tr.isActive)) continue;
      const tp = resolvePosXZ(tr);
      if (!tp) continue;
      const trapRad = tr.radius ?? 0.78;
      const trapDmg = tr.damage ?? 1;

      if (Math.hypot(player.x - tp.x, player.z - tp.z) < trapRad + player.radius * 0.45) {
        damagePlayer(trapDmg, tp.x, tp.z, 'trap');
      }

      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (!e.alive || e.trapCooldown > 0) continue;
        if (Math.hypot(e.x - tp.x, e.z - tp.z) < trapRad + e.radius * 0.45) {
          e.trapCooldown = 0.85;
          damageEnemy(e, trapDmg, tp.x, tp.z, true);
        }
      }
    }
  }

  // ---- Manual Input State ----
  // Supports BOTH screen-space { screenDx, screenDz, attack, potion, aimAngle }
  // AND pre-projected world-space { moveX, moveZ, dx, dz, attack, potion, aimAngle, active }
  const manualInput = { worldDx: 0, worldDz: 0, attack: false, potion: false, aimAngle: null, active: false };
  let manualIdleTimer = 0;
  let autoPlayEnabled = false;

  function setAutoPlay(enabled) {
    autoPlayEnabled = !!enabled;
    player.controlMode = autoPlayEnabled ? 'auto' : 'manual';
    if (autoPlayEnabled) {
      aiPath = null;
      currentObj = null;
    }
    hudDirty = true;
    return autoPlayEnabled;
  }

  function setManualInput(input) {
    if (!input) return;
    let wx = 0;
    let wz = 0;

    if (typeof input.screenDx === 'number' || typeof input.screenDz === 'number') {
      const sdx = Number(input.screenDx) || 0;
      const sdz = Number(input.screenDz) || 0;
      // Isometric camera in +X/+Z looking toward -X/-Z:
      // screen-right (+1, 0) -> (+0.707, -0.707); screen-down (0, +1) -> (+0.707, +0.707)
      wx = (sdx + sdz) * INV_SQRT2;
      wz = (-sdx + sdz) * INV_SQRT2;
    } else if (typeof input.moveX === 'number' || typeof input.moveZ === 'number') {
      wx = Number(input.moveX) || 0;
      wz = Number(input.moveZ) || 0;
    } else if (typeof input.dx === 'number' || typeof input.dz === 'number') {
      wx = Number(input.dx) || 0;
      wz = Number(input.dz) || 0;
    }

    const len = Math.hypot(wx, wz);
    if (len > 1) {
      wx /= len;
      wz /= len;
    }

    const atk = !!input.attack;
    const pot = !!input.potion;
    const isActive = len > 0.08 || atk || pot;

    manualInput.worldDx = wx;
    manualInput.worldDz = wz;
    manualInput.attack = atk;
    manualInput.potion = pot;
    manualInput.aimAngle = typeof input.aimAngle === 'number' ? input.aimAngle : null;
    manualInput.active = isActive;

    if (isActive) {
      if (player.controlMode !== 'manual') {
        player.controlMode = 'manual';
        hudDirty = true;
      }
      manualIdleTimer = 0;
    }
  }

  // ---- Self-Playing A* AI State & Anti-Stuck Watchdog ----
  let aiPath = null;
  let aiPathIdx = 0;
  let aiRepathTimer = 0;
  let aiTargetKey = '';
  let weaveDir = 1;
  let weaveTimer = 0;
  let floorElapsed = 0;

  // Anti-stuck watchdog
  let stuckCheckTimer = 0;
  let lastCheckX = player.x;
  let lastCheckZ = player.z;
  let stuckCount = 0;
  let unstuckTimer = 0;
  let unstuckDirX = 0;
  let unstuckDirZ = 0;
  const tempBlacklist = new Map(); // targetKey -> expireTime

  function isBlacklisted(key, now) {
    const exp = tempBlacklist.get(key);
    return exp != null && exp > now;
  }

  function findBestAIObjective(now) {
    // 1. Nearby reachable monsters (priority combat!)
    let bestEnemy = null;
    let bestEnemyScore = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const key = `enemy:${e.id}`;
      if (isBlacklisted(key, now)) continue;
      const dist = Math.hypot(e.x - player.x, e.z - player.z);
      const maxRange = e.aggro ? 10.5 : (e.isBoss ? 11.5 : 7.8);
      if (dist > maxRange) continue;
      // Score closer & aggroed enemies highest
      const score = dist - (e.aggro ? 1.8 : 0) - (e.isBoss ? 1.0 : 0);
      if (score < bestEnemyScore) {
        bestEnemyScore = score;
        bestEnemy = e;
      }
    }
    if (bestEnemy) {
      const path = hasClearLine(player.x, player.z, bestEnemy.x, bestEnemy.z)
        ? [{ x: bestEnemy.x, z: bestEnemy.z }]
        : findPath(player.x, player.z, bestEnemy.x, bestEnemy.z, { avoidTraps: true, maxNodes: 450 });
      if (path) {
        return { kind: 'enemy', key: `enemy:${bestEnemy.id}`, target: bestEnemy, x: bestEnemy.x, z: bestEnemy.z, path };
      }
    }

    // 2. Nearby unopened chests (< 8.5 units)
    let nearChest = null;
    let nearChestDist = 8.5;
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (!ch || isChestOpened(ch)) continue;
      const key = `chest:${i}`;
      if (isBlacklisted(key, now)) continue;
      const cp = resolvePosXZ(ch);
      if (!cp) continue;
      const d = Math.hypot(cp.x - player.x, cp.z - player.z);
      if (d < nearChestDist) {
        nearChestDist = d;
        nearChest = { ch, cp, key };
      }
    }
    if (nearChest) {
      const path = findPath(player.x, player.z, nearChest.cp.x, nearChest.cp.z, { avoidTraps: true });
      if (path) {
        return { kind: 'chest', key: nearChest.key, x: nearChest.cp.x, z: nearChest.cp.z, path };
      }
    }

    // 3. Key Item (if uncollected)
    if (!keyCollected && levelData.keyItem) {
      const kp = resolvePosXZ(levelData.keyItem);
      if (kp) {
        const path = findPath(player.x, player.z, kp.x, kp.z, { avoidTraps: true, maxNodes: 900 });
        if (path) {
          return { kind: 'key', key: 'key', x: kp.x, z: kp.z, path };
        }
      }
    }

    // 4. Locked Door (once hero has key and door is still locked)
    if (player.hasKey && lockedDoor && isDoorLocked(lockedDoor) && lockedDoorPos) {
      // Path to an adjacent walkable tile next to the locked door
      const path = findPath(player.x, player.z, lockedDoorPos.x, lockedDoorPos.z, {
        allowLocked: true,
        avoidTraps: true,
        maxNodes: 900,
      });
      if (path) {
        return { kind: 'lockedDoor', key: 'lockedDoor', x: lockedDoorPos.x, z: lockedDoorPos.z, path };
      }
    }

    // 5. Living Boss (once reachable!)
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || !e.isBoss) continue;
      const path = findPath(player.x, player.z, e.x, e.z, { avoidTraps: true, maxNodes: 900 });
      if (path) {
        return { kind: 'enemy', key: `enemy:${e.id}`, target: e, x: e.x, z: e.z, path };
      }
    }

    // 6. Any reachable unopened chest (if floor hasn't dragged on too long)
    if (floorElapsed < 36) {
      let bestC = null;
      let bestCDist = Infinity;
      for (let i = 0; i < chests.length; i++) {
        const ch = chests[i];
        if (!ch || isChestOpened(ch)) continue;
        const key = `chest:${i}`;
        if (isBlacklisted(key, now)) continue;
        const cp = resolvePosXZ(ch);
        if (!cp) continue;
        const d = Math.hypot(cp.x - player.x, cp.z - player.z);
        if (d < bestCDist) {
          const path = findPath(player.x, player.z, cp.x, cp.z, { avoidTraps: true, maxNodes: 800 });
          if (path) {
            bestCDist = d;
            bestC = { key, x: cp.x, z: cp.z, path };
          }
        }
      }
      if (bestC) {
        return { kind: 'chest', ...bestC };
      }
    }

    // 7. Stairs to next depth!
    if (stairsPos) {
      const path = findPath(player.x, player.z, stairsPos.x, stairsPos.z, { avoidTraps: true, maxNodes: 1000 });
      if (path) {
        return { kind: 'stairs', key: 'stairs', x: stairsPos.x, z: stairsPos.z, path };
      }
    }

    // 8. Fallback: hunt any reachable living monster anywhere on the floor
    let farEnemy = null;
    let farDist = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const d = Math.hypot(e.x - player.x, e.z - player.z);
      if (d < farDist) {
        const path = findPath(player.x, player.z, e.x, e.z, { avoidTraps: true, maxNodes: 900 });
        if (path) {
          farDist = d;
          farEnemy = { kind: 'enemy', key: `enemy:${e.id}`, target: e, x: e.x, z: e.z, path };
        }
      }
    }
    return farEnemy;
  }

  let currentObj = null;

  function stepAutoAI(dt, time) {
    // Priority 1: Drink potion when hurt
    if (player.hp <= player.maxHp * 0.55 && player.potions > 0 && player.potionCooldown <= 0) {
      drinkPotion();
    }

    weaveTimer -= dt;
    if (weaveTimer <= 0) {
      weaveTimer = 0.85 + Math.random() * 0.75;
      weaveDir = -weaveDir;
    }

    // Active unstuck lateral maneuver
    if (unstuckTimer > 0) {
      unstuckTimer -= dt;
      return { moveX: unstuckDirX, moveZ: unstuckDirZ, wantsMove: true };
    }

    aiRepathTimer -= dt;
    const targetDead = currentObj && currentObj.kind === 'enemy' && (!currentObj.target || !currentObj.target.alive);
    if (aiRepathTimer <= 0 || !currentObj || targetDead || !aiPath) {
      currentObj = findBestAIObjective(time);
      aiRepathTimer = currentObj?.kind === 'enemy' ? 0.25 : 0.45;
      if (currentObj && currentObj.path) {
        aiPath = currentObj.path;
        aiPathIdx = 0;
        aiTargetKey = currentObj.key;
      } else {
        aiPath = null;
        aiTargetKey = '';
      }
    }

    if (!currentObj) {
      return { moveX: 0, moveZ: 0, wantsMove: false };
    }

    // Priority 2: Active Sword Combat Micro-Control
    if (currentObj.kind === 'enemy' && currentObj.target && currentObj.target.alive) {
      const target = currentObj.target;
      const dx = target.x - player.x;
      const dz = target.z - player.z;
      const dist = Math.hypot(dx, dz);
      const attackRange = 2.05 + target.radius;

      if (dist <= attackRange && hasClearLine(player.x, player.z, target.x, target.z)) {
        const aimAngle = Math.atan2(dx, dz);
        player.angle = lerpAngle(player.angle, aimAngle, dt * 16);

        if (player.swingCooldown <= 0 && player.swingTimer <= 0) {
          startPlayerSwing(aimAngle);
        }

        // Kinetic micro-strafe & spacing between swings (backstep slightly if Boss telegraphs!)
        const nx = dx / (dist || 1);
        const nz = dz / (dist || 1);
        const perpX = -nz * weaveDir;
        const perpZ = nx * weaveDir;

        let radMove = 0;
        if (target.isBoss && target.attackState === 'telegraph') {
          radMove = target.attackKind === 'slam' ? -1.08 : -0.78; // Smartly step back from Boss cleave & slam ring!
        } else if (dist < 1.15 + target.radius * 0.6) {
          radMove = -0.35;
        } else if (dist > 1.75 + target.radius * 0.6) {
          radMove = 0.55;
        }

        const mx = nx * radMove + perpX * 0.58;
        const mz = nz * radMove + perpZ * 0.58;
        const mLen = Math.hypot(mx, mz) || 1;
        return { moveX: (mx / mLen) * 0.72, moveZ: (mz / mLen) * 0.72, wantsMove: false };
      }
    }

    // Follow A* waypoints smoothly
    if (aiPath && aiPathIdx < aiPath.length) {
      // Lookahead to skip unnecessary intermediate grid zigzags when clear
      while (aiPathIdx < aiPath.length - 1) {
        const wp = aiPath[aiPathIdx];
        const dWp = Math.hypot(wp.x - player.x, wp.z - player.z);
        if (dWp < 0.52) {
          aiPathIdx++;
        } else {
          break;
        }
      }

      const wp = aiPath[aiPathIdx];
      const dx = wp.x - player.x;
      const dz = wp.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.30) {
        aiPathIdx++;
        if (aiPathIdx >= aiPath.length) {
          aiPath = null;
          // Final direct nudge toward objective (e.g. chest/key/lockedDoor/stairs) if not yet triggered
          const tdx = currentObj.x - player.x;
          const tdz = currentObj.z - player.z;
          const tDist = Math.hypot(tdx, tdz);
          if (tDist > 0.25) {
            return { moveX: tdx / tDist, moveZ: tdz / tDist, wantsMove: true };
          }
          return { moveX: 0, moveZ: 0, wantsMove: false };
        }
      }
      const len = dist || 1;
      return { moveX: dx / len, moveZ: dz / len, wantsMove: true };
    }

    // Direct approach fallback when already on goal tile
    const tdx = currentObj.x - player.x;
    const tdz = currentObj.z - player.z;
    const tDist = Math.hypot(tdx, tdz);
    if (tDist > 0.25 && tDist < 3.5) {
      return { moveX: tdx / tDist, moveZ: tdz / tDist, wantsMove: true };
    }

    return { moveX: 0, moveZ: 0, wantsMove: false };
  }

  function updateAntiStuckWatchdog(dt, time, wantsMove) {
    if (!wantsMove || player.controlMode !== 'auto') {
      stuckCheckTimer = 0;
      lastCheckX = player.x;
      lastCheckZ = player.z;
      return;
    }

    stuckCheckTimer += dt;
    if (stuckCheckTimer < 0.8) return;

    const moved = Math.hypot(player.x - lastCheckX, player.z - lastCheckZ);
    stuckCheckTimer = 0;
    lastCheckX = player.x;
    lastCheckZ = player.z;

    if (moved >= 0.28) {
      stuckCount = 0;
      return;
    }

    stuckCount++;
    aiPath = null;

    // Pick a lateral escape direction toward the nearest open walkable tile center
    const g = worldToGrid(player.x, player.z);
    let escX = 0;
    let escZ = 0;
    const center = gridToWorld(g.gx, g.gz);
    if (isTileWalkableForAI(g.gx, g.gz, false)) {
      escX = center.x - player.x;
      escZ = center.z - player.z;
    }
    if (Math.hypot(escX, escZ) < 0.2) {
      // Try neighboring walkable tiles perpendicular/away from current facing
      const candidates = [];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (isTileWalkableForAI(g.gx + dx, g.gz + dz, false)) {
          candidates.push(gridToWorld(g.gx + dx, g.gz + dz));
        }
      }
      if (candidates.length > 0) {
        // Prefer the closest walkable neighbor with a clear line from current position!
        candidates.sort((a, b) => {
          const da = Math.hypot(a.x - player.x, a.z - player.z) + (hasClearLine(player.x, player.z, a.x, a.z) ? 0 : 4.0);
          const db = Math.hypot(b.x - player.x, b.z - player.z) + (hasClearLine(player.x, player.z, b.x, b.z) ? 0 : 4.0);
          return da - db;
        });
        const pickTile = stuckCount % 2 === 1 ? candidates[0] : candidates[(Math.random() * candidates.length) | 0];
        escX = pickTile.x - player.x;
        escZ = pickTile.z - player.z;
      } else {
        const randA = Math.random() * Math.PI * 2;
        escX = Math.cos(randA);
        escZ = Math.sin(randA);
      }
    }

    const eLen = Math.hypot(escX, escZ) || 1;
    unstuckDirX = escX / eLen;
    unstuckDirZ = escZ / eLen;
    unstuckTimer = 0.38;

    // Temporarily deprioritize secondary target if stuck repeatedly
    if (stuckCount >= 2 && aiTargetKey && aiTargetKey !== 'key' && aiTargetKey !== 'lockedDoor' && aiTargetKey !== 'stairs') {
      tempBlacklist.set(aiTargetKey, time + 6.5);
      currentObj = null;
    }

    // Extreme fallback: gently re-center onto nearest guaranteed walkable tile
    if (stuckCount >= 4) {
      const safe = findNearestWalkableTile(g.gx, g.gz, false, player.x, player.z);
      if (safe) {
        const wp = gridToWorld(safe.gx, safe.gz);
        player.x = player.x * 0.4 + wp.x * 0.6;
        player.z = player.z * 0.4 + wp.z * 0.6;
        resolveWorldCollision(player);
      }
      stuckCount = 0;
    }
  }

  // ---- Monster AI & Combat Update ----
  function updateEnemies(dt, time) {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) {
        enemies.splice(i, 1);
        continue;
      }

      if (e.hitTimer > 0) e.hitTimer = Math.max(0, e.hitTimer - dt);
      if (e.cooldownTimer > 0) e.cooldownTimer = Math.max(0, e.cooldownTimer - dt);
      if (e.trapCooldown > 0) e.trapCooldown = Math.max(0, e.trapCooldown - dt);

      // Decay knockback velocity smoothly
      let kbMoveX = e.kbX * dt;
      let kbMoveZ = e.kbZ * dt;
      const kbDecay = Math.pow(0.0018, dt);
      e.kbX *= kbDecay;
      e.kbZ *= kbDecay;
      if (Math.hypot(e.kbX, e.kbZ) < 0.08) {
        e.kbX = 0;
        e.kbZ = 0;
      }

      const dx = player.x - e.x;
      const dz = player.z - e.z;
      const distToPlayer = Math.hypot(dx, dz);

      // Notice hero within aggro range (if not sealed behind locked door)
      if (!e.aggro && distToPlayer <= e.aggroRange) {
        if (hasClearLine(e.x, e.z, player.x, player.z) || findPath(e.x, e.z, player.x, player.z, { maxNodes: 160 })) {
          e.aggro = true;
          if (e.isBoss) {
            if (!e.bossAwakened) {
              e.bossAwakened = true;
              cb.onEvent?.(`${e.name.toUpperCase()} AWAKENS`, 'boss');
            }
            hudDirty = true;
          }
        }
      } else if (e.aggro && distToPlayer > e.aggroRange * 1.9) {
        e.aggro = false;
      }

      if (e.isBoss && !e.bossAwakened && (e.aggro || distToPlayer <= 13.0)) {
        e.bossAwakened = true;
        cb.onEvent?.(`${e.name.toUpperCase()} AWAKENS`, 'boss');
        hudDirty = true;
      }

      let moveX = 0;
      let moveZ = 0;
      let attackProgress = 0;

      const curTelegraphDur = (e.isBoss && e.attackKind === 'slam') ? (e.slamTelegraphDur || 0.55) : e.telegraphDur;
      const curStrikeDur = (e.isBoss && e.attackKind === 'slam') ? (e.slamStrikeDur || 0.38) : e.strikeDur;

      if (e.attackState === 'telegraph') {
        e.attackTimer += dt;
        attackProgress = clamp(e.attackTimer / curTelegraphDur, 0, 1);
        e.angle = lerpAngle(e.angle, Math.atan2(dx, dz), dt * (e.isBoss && e.attackKind === 'slam' ? 4 : 9));
        if (e.attackTimer >= curTelegraphDur) {
          e.attackState = 'strike';
          e.attackTimer = 0;
          e.attackDidHit = false;
          e.slamImpactDone = false;
          if (e.isBoss && e.attackKind !== 'slam') {
            particles?.emitSlash?.(e, e.angle, 2.45, 0xff7b28, {
              heavy: true,
              reverse: e.attackKind === 'backhand',
              comboStep: e.attackKind === 'backhand' ? 1 : 0,
            });
            particles?.emitFootstepDust?.(e, true);
            cb.onSound?.('swordSwing', { isBoss: true, heavy: true });
            cb.onCameraShake?.(0.18);
          } else if (e.type === 'skeleton') {
            particles?.emitSlash?.(e, e.angle, 1.32, 0xd8c896, {
              heavy: false,
              comboStep: e.attackVariant === 1 ? 1 : 0,
            });
          }
        }
      } else if (e.attackState === 'strike') {
        e.attackTimer += dt;
        attackProgress = clamp(e.attackTimer / curStrikeDur, 0, 1);
        // Explosive ballistic forward surge for leaping monsters & combat step-in for melee swings
        if (e.type === 'rat' || e.type === 'slime') {
          const surgeWindow = e.type === 'slime' ? 0.70 : 0.74;
          if (attackProgress < surgeWindow) {
            const p = attackProgress / surgeWindow;
            const surge = Math.sin(p * Math.PI) * 1.35;
            moveX = Math.sin(e.angle) * e.speed * surge * dt;
            moveZ = Math.cos(e.angle) * e.speed * surge * dt;
          }
        } else if (e.type === 'skeleton' && attackProgress < 0.52) {
          const surge = Math.sin((attackProgress / 0.52) * Math.PI) * 0.55;
          moveX = Math.sin(e.angle) * e.speed * surge * dt;
          moveZ = Math.cos(e.angle) * e.speed * surge * dt;
        } else if (e.isBoss && e.attackKind !== 'slam' && attackProgress < 0.45) {
          const surge = Math.sin((attackProgress / 0.45) * Math.PI) * 0.65;
          moveX = Math.sin(e.angle) * e.speed * surge * dt;
          moveZ = Math.cos(e.angle) * e.speed * surge * dt;
        }

        if (e.isBoss && e.attackKind === 'slam') {
          // Crypt Ground-Slam radial impact shockwave right as the colossal blade slams into flagstones!
          if (!e.slamImpactDone && attackProgress >= 0.27) {
            e.slamImpactDone = true;
            const slamRad = e.slamRadius || 2.85;
            particles?.emitGroundSlam?.(e, slamRad);
            particles?.emitShockwave?.(e, 3.1, 0xff4620, 0.42);
            particles?.emitShockwave?.(e, 2.45, 0xffa638, 0.32, 0.06);
            particles?.emitScorchDecal?.(e, 2.3);
            cb.onSound?.('bossSlam', { isBoss: true });
            cb.onCameraShake?.(0.46);
            if (!e.attackDidHit && distToPlayer <= slamRad + player.radius * 0.45) {
              e.attackDidHit = true;
              damagePlayer(e.damage, e.x, e.z, 'playerHit');
            }
          }
        } else {
          // Standard / Furnace Cleave / Backhand Sweep directional hit check mid-strike
          const hitMin = e.isBoss ? 0.22 : 0.28;
          const hitMax = e.isBoss ? 0.62 : 0.68;
          if (!e.attackDidHit && attackProgress >= hitMin && attackProgress <= hitMax) {
            const hitReach = e.attackRange + player.radius * 0.75;
            if (distToPlayer <= hitReach) {
              const fwdX = Math.sin(e.angle);
              const fwdZ = Math.cos(e.angle);
              const dot = distToPlayer > 0.001 ? (dx * fwdX + dz * fwdZ) / distToPlayer : 1;
              if (dot > (e.isBoss ? 0.12 : 0.25) || distToPlayer < e.radius + player.radius + 0.35) {
                e.attackDidHit = true;
                damagePlayer(e.damage, e.x, e.z, 'playerHit');
              }
            }
          }
        }

        if (e.attackTimer >= curStrikeDur) {
          e.attackState = 'none';
          e.attackTimer = 0;
          e.cooldownTimer = e.attackCooldown;
        }
      } else if (e.aggro) {
        // Chase or start attack telegraph
        const triggerRange = e.isBoss ? Math.max(e.attackRange, e.slamRadius || 2.85) : e.attackRange;
        if (distToPlayer <= triggerRange && e.cooldownTimer <= 0 && hasClearLine(e.x, e.z, player.x, player.z)) {
          e.attackState = 'telegraph';
          e.attackTimer = 0;
          e.angle = Math.atan2(dx, dz);
          if (e.isBoss) {
            // 3-Move Dread Lord Boss Rotation: Furnace Cleave -> Crypt Ground-Slam -> Reverse Molten Sweep
            const bossCycle = e.attackCount % 3;
            e.attackKind = bossCycle === 1 ? 'slam' : (bossCycle === 2 ? 'backhand' : 'cleave');
            e.attackCount++;
          } else {
            e.attackVariant = e.attackCount % 2;
            e.attackCount++;
          }
        } else if (distToPlayer > e.attackRange * 0.82) {
          // Direct steering if clear line of sight; otherwise lightweight A* around pillars/corners!
          let goalX = player.x;
          let goalZ = player.z;
          if (!hasClearLine(e.x, e.z, player.x, player.z)) {
            e.pathTimer -= dt;
            if (e.pathTimer <= 0 || !e.path || e.path.length === 0) {
              e.path = findPath(e.x, e.z, player.x, player.z, { avoidTraps: false, maxNodes: 240 });
              e.pathTimer = 0.45 + Math.random() * 0.2;
            }
            if (e.path && e.path.length > 0) {
              while (e.path.length > 1 && Math.hypot(e.path[0].x - e.x, e.path[0].z - e.z) < 0.5) {
                e.path.shift();
              }
              goalX = e.path[0].x;
              goalZ = e.path[0].z;
            }
          } else {
            e.path = null;
          }
          const gx = goalX - e.x;
          const gz = goalZ - e.z;
          const gLen = Math.hypot(gx, gz) || 1;
          moveX = (gx / gLen) * e.speed * dt;
          moveZ = (gz / gLen) * e.speed * dt;
          e.angle = lerpAngle(e.angle, Math.atan2(gx, gz), dt * 10);
        } else {
          e.angle = lerpAngle(e.angle, Math.atan2(dx, dz), dt * 10);
        }
      } else {
        // Calm room patrol / idle
        e.roamTimer -= dt;
        if (e.roamTimer <= 0) {
          e.roamTimer = 2.0 + Math.random() * 2.5;
          if (Math.random() < 0.65) {
            const a = Math.random() * Math.PI * 2;
            const r = 0.8 + Math.random() * 1.8;
            const tx = e.spawnX + Math.cos(a) * r;
            const tz = e.spawnZ + Math.sin(a) * r;
            const tg = worldToGrid(tx, tz);
            if (isTileWalkableForAI(tg.gx, tg.gz, false)) {
              e.roamTarget = { x: tx, z: tz };
            }
          } else {
            e.roamTarget = null;
          }
        }
        if (e.roamTarget) {
          const rx = e.roamTarget.x - e.x;
          const rz = e.roamTarget.z - e.z;
          const rDist = Math.hypot(rx, rz);
          if (rDist < 0.25) {
            e.roamTarget = null;
          } else {
            const roamSpd = e.speed * 0.45;
            moveX = (rx / rDist) * roamSpd * dt;
            moveZ = (rz / rDist) * roamSpd * dt;
            e.angle = lerpAngle(e.angle, Math.atan2(rx, rz), dt * 6);
          }
        }
      }

      moveEntityWithCollision(e, moveX + kbMoveX, moveZ + kbMoveZ);

      const isMoving = Math.hypot(moveX, moveZ) > 0.002;
      const animResult = e.model.updateAnimation(
        {
          moving: isMoving,
          attackState: e.attackState,
          attackKind: e.attackKind,
          attackVariant: e.attackVariant,
          attackProgress,
          hitTimer: e.hitTimer,
          slamRadius: e.slamRadius,
        },
        dt,
        time
      );
      e.mesh.position.set(e.x, 0, e.z);
      e.mesh.rotation.y = e.angle;

      // Expressive environmental footfall & landing VFX
      if (animResult && animResult.landed && e.type === 'slime') {
        particles?.emitSlimeSplash?.(e);
      }
      if (animResult && animResult.stomped && e.isBoss) {
        particles?.emitFootstepDust?.(e, true);
        if (distToPlayer < 13.0) {
          cb.onCameraShake?.(0.055);
          cb.onSound?.('footstep', { heavy: true });
        }
      }
    }
  }

  function updateDyingEffects(dt, time) {
    for (let i = dyingEffects.length - 1; i >= 0; i--) {
      const fx = dyingEffects[i];
      fx.age += dt;
      if (fx.age >= fx.duration) {
        scene.remove(fx.mesh);
        fx.model.dispose();
        dyingEffects.splice(i, 1);
        continue;
      }
      fx.vy -= 14.5 * dt;
      fx.y += fx.vy * dt;
      if (fx.y < 0) {
        fx.y = 0;
        fx.vy = Math.abs(fx.vy) * 0.36;
        fx.vx *= 0.65;
        fx.vz *= 0.65;
      }
      moveEntityWithCollision(fx, fx.vx * dt, fx.vz * dt);
      fx.mesh.position.set(fx.x, fx.y, fx.z);
      fx.mesh.rotation.y = fx.angle;
      fx.model.updateAnimation({ deathProgress: fx.age / fx.duration }, dt, time);
    }
  }

  // ---- Circle-vs-Circle Entity Separation (no overlapping hero or monsters!) ----
  function resolveEntitySeparation() {
    // Hero vs Enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      const dx = e.x - player.x;
      const dz = e.z - player.z;
      const minDist = player.radius + e.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = minDist - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        const totalMass = player.mass + e.mass;
        const pShare = e.mass / totalMass;
        const eShare = player.mass / totalMass;
        player.x -= nx * overlap * pShare;
        player.z -= nz * overlap * pShare;
        e.x += nx * overlap * eShare;
        e.z += nz * overlap * eShare;
      }
    }

    // Enemy vs Enemy
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
        }
      }
    }

    // Re-clamp against walls so separation never shoves anyone into a wall or pillar
    resolveWorldCollision(player);
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].alive) resolveWorldCollision(enemies[i]);
    }
  }

  // ---- Main Update Loop ----
  function update(dt, time) {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt || 0.016));
    const now = time ?? 0;
    floorElapsed += safeDt;

    // Micro-hitstop: briefly freezes combat action (~32-45ms) on heavy hits/kills
    // while particles & camera shake keep pulsing smoothly without stalling stepFixed!
    let simDt = safeDt;
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - safeDt);
      simDt = safeDt * 0.05;
    }

    // Timers
    if (player.swingCooldown > 0) player.swingCooldown = Math.max(0, player.swingCooldown - simDt);
    if (player.attackBufferTimer > 0) player.attackBufferTimer = Math.max(0, player.attackBufferTimer - safeDt);
    if (player.comboResetTimer > 0) {
      player.comboResetTimer = Math.max(0, player.comboResetTimer - simDt);
      if (player.comboResetTimer <= 0) player.comboStep = 0;
    }
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - simDt);
    if (player.hitTimer > 0) player.hitTimer = Math.max(0, player.hitTimer - simDt);
    if (player.potionTimer > 0) player.potionTimer = Math.max(0, player.potionTimer - simDt);
    if (player.potionCooldown > 0) player.potionCooldown = Math.max(0, player.potionCooldown - simDt);
    if (player.turnDustCooldown > 0) player.turnDustCooldown = Math.max(0, player.turnDustCooldown - simDt);

    if (player.swingTimer > 0) {
      player.swingTimer = Math.max(0, player.swingTimer - simDt);
      player.isSwinging = player.swingTimer > 0;
    } else {
      player.isSwinging = false;
    }

    // Determine desired movement from Manual or Auto AI
    let moveDirX = 0;
    let moveDirZ = 0;
    let wantsMove = false;
    const playerSpeed = 4.45;

    if (!player.dead && player.controlMode === 'manual') {
      const mag = Math.hypot(manualInput.worldDx, manualInput.worldDz);
      const hasInput = manualInput.active || mag > 0.08 || manualInput.attack || manualInput.potion;
      if (hasInput) {
        manualIdleTimer = 0;
      } else if (autoPlayEnabled) {
        manualIdleTimer += safeDt;
        if (manualIdleTimer >= MANUAL_IDLE_TIMEOUT) {
          player.controlMode = 'auto';
          aiPath = null;
          currentObj = null;
          hudDirty = true;
        }
      }

      if (player.controlMode === 'manual') {
        if (mag > 0.08) {
          moveDirX = manualInput.worldDx;
          moveDirZ = manualInput.worldDz;
          wantsMove = true;
        }

        if (manualInput.potion) {
          drinkPotion();
          manualInput.potion = false;
        }

        if (manualInput.attack) {
          let aimAngle = manualInput.aimAngle;
          if (aimAngle === null) {
            // Gently snap swing aim toward a close enemy in front if one is nearby
            let bestDist = 3.0;
            for (const e of enemies) {
              if (!e.alive) continue;
              const d = Math.hypot(e.x - player.x, e.z - player.z);
              if (d < bestDist) {
                bestDist = d;
                aimAngle = Math.atan2(e.x - player.x, e.z - player.z);
              }
            }
          }
          if (!startPlayerSwing(aimAngle)) {
            // Responsive 0.18s combo input buffer so chaining 1 -> 2 -> 3 feels silky-smooth!
            player.attackBufferTimer = 0.18;
            player.attackBufferAimAngle = aimAngle;
          }
          manualInput.attack = false;
          manualInput.aimAngle = null;
        } else if (player.attackBufferTimer > 0 && player.swingCooldown <= 0 && player.swingTimer <= 0) {
          let aimAngle = player.attackBufferAimAngle;
          if (aimAngle === null) {
            let bestDist = 3.0;
            for (const e of enemies) {
              if (!e.alive) continue;
              const d = Math.hypot(e.x - player.x, e.z - player.z);
              if (d < bestDist) {
                bestDist = d;
                aimAngle = Math.atan2(e.x - player.x, e.z - player.z);
              }
            }
          }
          if (startPlayerSwing(aimAngle)) {
            player.attackBufferTimer = 0;
            player.attackBufferAimAngle = null;
          }
        }
      }
    }

    if (!player.dead && autoPlayEnabled && player.controlMode === 'auto') {
      const ai = stepAutoAI(simDt, now);
      moveDirX = ai.moveX;
      moveDirZ = ai.moveZ;
      wantsMove = ai.wantsMove;
    }

    // Apply player movement + tactile combat step-in lunge + knockback with solid collision
    const kbMoveX = player.kbX * simDt;
    const kbMoveZ = player.kbZ * simDt;
    const kbDecay = Math.pow(0.0012, simDt);
    player.kbX *= kbDecay;
    player.kbZ *= kbDecay;
    if (Math.hypot(player.kbX, player.kbZ) < 0.08) {
      player.kbX = 0;
      player.kbZ = 0;
    }

    let swingLungeX = 0;
    let swingLungeZ = 0;
    let swingMoveScale = 1.0;
    if (player.swingTimer > 0) {
      const sp = 1 - player.swingTimer / player.swingDuration;
      const isHeavy = player.activeComboStep === 2;
      swingMoveScale = isHeavy ? 0.42 : 0.62;
      const lStart = isHeavy ? 0.28 : 0.16;
      const lEnd = isHeavy ? 0.54 : 0.44;
      if (sp >= lStart && sp <= lEnd) {
        // Gentle brake if already face-to-face with an enemy so step-in feels grounded
        let brake = 1.0;
        const fwdX = Math.sin(player.angle);
        const fwdZ = Math.cos(player.angle);
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (!e.alive) continue;
          const edx = e.x - player.x;
          const edz = e.z - player.z;
          const d = Math.hypot(edx, edz);
          if (d < player.radius + e.radius + 0.45 && (edx * fwdX + edz * fwdZ) > 0) {
            brake = 0.25;
            break;
          }
        }
        const lu = (sp - lStart) / (lEnd - lStart);
        const lungeSpd = (isHeavy ? 4.4 : 2.9) * Math.sin(lu * Math.PI) * brake;
        swingLungeX = fwdX * lungeSpd * simDt;
        swingLungeZ = fwdZ * lungeSpd * simDt;
      }
    }

    const stepX = moveDirX * playerSpeed * swingMoveScale * simDt;
    const stepZ = moveDirZ * playerSpeed * swingMoveScale * simDt;
    const moveSpeedRatio = Math.hypot(moveDirX, moveDirZ);

    moveEntityWithCollision(player, stepX + swingLungeX + kbMoveX, stepZ + swingLungeZ + kbMoveZ);

    // Track rotational velocity for dynamic flowing cloak & torch flame lag
    player.prevAngle = player.angle;
    if (moveSpeedRatio > 0.12 && player.swingTimer <= 0) {
      player.angle = lerpAngle(player.angle, Math.atan2(moveDirX, moveDirZ), simDt * 13);
    }
    const rawAngVel = normalizeAngle(player.angle - player.prevAngle) / Math.max(0.001, simDt);
    player.angularVel = player.angularVel * 0.65 + rawAngVel * 0.35;

    // Footstep sound & subtle stone dust puffs on strides and crisp turns
    if (moveSpeedRatio > 0.25) {
      player.stepSoundTimer -= simDt;
      if (player.stepSoundTimer <= 0) {
        player.stepSoundTimer = 0.34;
        cb.onSound?.('footstep');
        particles?.emitFootstepDust?.(player, false);
      }
      if (Math.abs(player.angularVel) > 5.2 && player.turnDustCooldown <= 0) {
        player.turnDustCooldown = 0.22;
        particles?.emitFootstepDust?.(player, false);
      }
    }

    // Reveal explored tiles around hero for minimap telemetry
    revealAroundPlayer();

    // Evaluate active sword hits
    evaluatePlayerSwordHits();

    // Update monsters, dying tumble effects, traps, separation & interactions
    updateEnemies(simDt, now);
    updateDyingEffects(safeDt, now);
    updateTraps(simDt);
    resolveEntitySeparation();
    updateWorldInteractions();
    updateAntiStuckWatchdog(simDt, now, wantsMove);

    // Sync Hero 3D transform, animation & torch world position
    const swingProgress = player.swingTimer > 0 ? 1 - player.swingTimer / player.swingDuration : -1;
    const flameFlicker = heroModel.updateAnimation(
      {
        moving: moveSpeedRatio > 0.12,
        speedRatio: moveSpeedRatio,
        swingProgress,
        swingDir: player.swingDir,
        comboStep: player.activeComboStep,
        angularVel: player.angularVel,
        hitTimer: player.hitTimer,
        potionTimer: player.potionTimer,
        potionDuration: player.potionDuration,
      },
      simDt,
      now
    );

    heroModel.group.position.set(player.x, 0, player.z);
    heroModel.group.rotation.y = player.angle;
    heroModel.group.updateMatrixWorld(true);
    heroModel.torchTip.getWorldPosition(player.torchWorldPos);

    // Organic torch light intensity (subtle flicker + brief glow pulse on swing/heal)
    const swingBoost = player.isSwinging ? (player.activeComboStep === 2 ? 0.15 : 0.08) : 0;
    const healBoost = player.potionTimer > 0 ? 0.18 : 0;
    player.torchIntensity = (flameFlicker || 1.0) + swingBoost + healBoost;

    // Periodic & dirty HUD updates
    hudEmitTimer += safeDt;
    if (hudDirty || hudEmitTimer >= 0.25) {
      hudDirty = false;
      hudEmitTimer = 0;
      cb.onHudUpdate?.(getStats());
    }
  }

  function getStats() {
    let bossHp = 0;
    let bossMaxHp = 0;
    let bossName = '';
    let bossSubtitle = '';
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.alive && e.isBoss) {
        const distToHero = Math.hypot(e.x - player.x, e.z - player.z);
        if (distToHero <= 15.0 || e.aggro || e.hp < e.maxHp) {
          bossHp = Math.max(0, e.hp);
          bossMaxHp = e.maxHp;
          bossName = e.name;
          bossSubtitle = e.subtitle || 'KEEPER OF BONES';
        }
        break;
      }
    }
    return {
      hp: player.hp,
      maxHp: player.maxHp,
      gold: player.gold,
      kills: player.kills,
      potions: player.potions,
      hasKey: player.hasKey,
      depth: player.depth,
      controlMode: player.controlMode,
      bossHp,
      bossMaxHp,
      bossName,
      bossSubtitle,
      boss: bossMaxHp > 0 ? { name: bossName, subtitle: bossSubtitle, hp: bossHp, maxHp: bossMaxHp } : null,
    };
  }

  function getMinimapData() {
    const pg = worldToGrid(player.x, player.z);
    const playerGx = clamp(pg.gx, 0, gridW - 1);
    const playerGz = clamp(pg.gz, 0, gridH - 1);

    const liveEnemies = [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || !e.alive) continue;
      const eg = worldToGrid(e.x, e.z);
      liveEnemies.push({
        gx: clamp(eg.gx, 0, gridW - 1),
        gz: clamp(eg.gz, 0, gridH - 1),
        isBoss: !!e.isBoss,
      });
    }

    let keyPos = null;
    if (levelData.keyItem && !keyCollected && !levelData.keyItem.collected) {
      if (typeof levelData.keyItem.gx === 'number' && typeof levelData.keyItem.gz === 'number') {
        keyPos = { gx: levelData.keyItem.gx, gz: levelData.keyItem.gz };
      } else {
        const kp = resolvePosXZ(levelData.keyItem);
        if (kp) {
          const kg = worldToGrid(kp.x, kp.z);
          keyPos = { gx: kg.gx, gz: kg.gz };
        }
      }
    }

    let stairsGridPos = null;
    if (levelData.stairsPos) {
      if (typeof levelData.stairsPos.gx === 'number' && typeof levelData.stairsPos.gz === 'number') {
        stairsGridPos = { gx: levelData.stairsPos.gx, gz: levelData.stairsPos.gz };
      } else if (stairsPos) {
        const sg = worldToGrid(stairsPos.x, stairsPos.z);
        stairsGridPos = { gx: sg.gx, gz: sg.gz };
      }
    }

    let lockedDoorInfo = null;
    if (levelData.lockedDoor) {
      const d = levelData.lockedDoor;
      const dg = (typeof d.gx === 'number' && typeof d.gz === 'number')
        ? { gx: d.gx, gz: d.gz }
        : (lockedDoorGrid || { gx: 0, gz: 0 });
      lockedDoorInfo = { gx: dg.gx, gz: dg.gz, open: isDoorOpen(d) };
    }

    const chestInfos = (levelData.chests || []).map((c) => {
      let cg;
      if (typeof c.gx === 'number' && typeof c.gz === 'number') {
        cg = { gx: c.gx, gz: c.gz };
      } else {
        const cp = resolvePosXZ(c);
        cg = cp ? worldToGrid(cp.x, cp.z) : { gx: 0, gz: 0 };
      }
      return { gx: cg.gx, gz: cg.gz, opened: isChestOpened(c) };
    });

    return {
      width: levelData.width ?? gridW,
      height: levelData.height ?? gridH,
      grid: levelData.grid,
      explored,
      playerGx,
      playerGz,
      playerAngle: player.angle,
      enemies: liveEnemies,
      keyPos,
      stairsPos: stairsGridPos,
      lockedDoor: lockedDoorInfo,
      chests: chestInfos,
    };
  }

  function dispose() {
    scene.remove(heroModel.group);
    heroModel.dispose();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      scene.remove(e.mesh);
      e.model.dispose();
    }
    enemies.length = 0;
    for (let i = 0; i < dyingEffects.length; i++) {
      const fx = dyingEffects[i];
      scene.remove(fx.mesh);
      fx.model.dispose();
    }
    dyingEffects.length = 0;
  }

  // Emit initial HUD state immediately
  cb.onHudUpdate?.(getStats());

  return {
    player,
    enemies,
    setManualInput,
    setAutoPlay,
    update,
    getStats,
    getMinimapData,
    dispose,
  };
}
