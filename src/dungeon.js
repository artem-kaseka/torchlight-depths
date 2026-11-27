// Procedural dungeon generator, cut-away wall geometry, props, traps, lighting pool, and enemy spawning
// for TORCHLIGHT DEPTHS. Accesses Three.js strictly via globalThis.THREE.

import { createDungeonTextures, createRng } from './textures.js';
import {
  createMaterials,
  createPillar,
  createDoor,
  createArchway,
  createStairs,
  createKeyPedestal,
  createChest,
  createWallTorch,
  createBrazier,
  createBarrel,
  createCrate,
  createRubblePile,
  createBonesCluster,
  createCobweb,
  createBanner,
  createHangingChains,
  createFloorCandles,
  createCellBars,
  createPuddle,
  createWallSkullAlcove,
  createEmberFissure,
  createRuneCircle,
  createMoonlightGrate,
  createSpikeTrap,
  createPendulumTrap,
} from './props.js';

export const CELL_SIZE = 2.0;

// Subtle depth-based atmosphere themes cycling every 3 floors
const DEPTH_THEMES = [
  {
    // Depth 1, 4, 7... Classic Cold Slate Crypt
    id: 'crypt',
    name: 'Cold Slate Crypt',
    hemiSky: 0x2c4268,
    hemiGround: 0x0d1422,
    hemiIntensity: 0.39,
    rimColor: 0x46638f,
    rimIntensity: 0.16,
    bgColor: 0x050810,
    fogColor: 0x050810,
    fogDensity: 0.015,
    torchLow: 0xff7c1c,
    torchHigh: 0xffa93d,
    floorTint: [0.96, 0.98, 1.03],
    wallTint: [0.95, 0.98, 1.04],
    mossFactor: 1.0,
    puddleMultiplier: 1.0,
    postShadowTint: [0.91, 0.96, 1.08],
    postWarmTint: [1.05, 0.98, 0.92],
    bloomStrength: 0.30,
  },
  {
    // Depth 2, 5, 8... Damp Mossy Sunken Vault
    id: 'vault',
    name: 'Damp Mossy Sunken Vault',
    hemiSky: 0x224554,
    hemiGround: 0x09161b,
    hemiIntensity: 0.42,
    rimColor: 0x356475,
    rimIntensity: 0.18,
    bgColor: 0x04090e,
    fogColor: 0x04090e,
    fogDensity: 0.0165,
    torchLow: 0xff8222,
    torchHigh: 0xffae44,
    floorTint: [0.91, 1.01, 1.00],
    wallTint: [0.90, 1.00, 1.02],
    mossFactor: 1.85,
    puddleMultiplier: 1.75,
    postShadowTint: [0.88, 0.99, 1.06],
    postWarmTint: [1.05, 0.99, 0.91],
    bloomStrength: 0.31,
  },
  {
    // Depth 3, 6, 9... Ashen Ember Ossuary
    id: 'ossuary',
    name: 'Ashen Ember Ossuary',
    hemiSky: 0x282d46,
    hemiGround: 0x100c14,
    hemiIntensity: 0.37,
    rimColor: 0x46486e,
    rimIntensity: 0.16,
    bgColor: 0x06060d,
    fogColor: 0x06060d,
    fogDensity: 0.0155,
    torchLow: 0xff6210,
    torchHigh: 0xff9b2a,
    floorTint: [0.95, 0.92, 0.98],
    wallTint: [0.95, 0.92, 1.00],
    mossFactor: 0.38,
    puddleMultiplier: 0.85,
    postShadowTint: [0.92, 0.93, 1.07],
    postWarmTint: [1.08, 0.96, 0.88],
    bloomStrength: 0.33,
  },
];

export function getDepthTheme(depth = 1) {
  const safeDepth = Math.max(1, Math.floor(Number(depth) || 1));
  return DEPTH_THEMES[(safeDepth - 1) % DEPTH_THEMES.length];
}

export const TILE = {
  VOID: 0,
  FLOOR: 1,
  WALL: 2,
  DOOR: 3,
  LOCKED_DOOR: 4,
  STAIRS: 5,
  PILLAR: 6,
  GRATE: 7,
  CELL_BARS: 8,
};

function gridToWorld(gx, gz) {
  return {
    x: (gx + 0.5) * CELL_SIZE,
    z: (gz + 0.5) * CELL_SIZE,
  };
}

function worldToGrid(x, z) {
  return {
    gx: Math.floor(x / CELL_SIZE),
    gz: Math.floor(z / CELL_SIZE),
  };
}

function isInteriorTile(tile) {
  return tile !== TILE.VOID && tile !== TILE.WALL;
}

function isWalkableTile(tile) {
  return (
    tile === TILE.FLOOR ||
    tile === TILE.GRATE ||
    tile === TILE.STAIRS
  );
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// ============================================================================
// LAYOUT GENERATION WITH GUARANTEED BFS CONNECTIVITY & SINGLE-DOOR STAIRS ROOM
// ============================================================================

function rectsOverlap(a, b, pad = 2) {
  return !(
    a.gx + a.gw + pad <= b.gx ||
    b.gx + b.gw + pad <= a.gx ||
    a.gz + a.gh + pad <= b.gz ||
    b.gz + b.gh + pad <= a.gz
  );
}

function pointInRoom(gx, gz, room, inset = 0) {
  return (
    gx >= room.gx + inset &&
    gx < room.gx + room.gw - inset &&
    gz >= room.gz + inset &&
    gz < room.gz + room.gh - inset
  );
}

function runBfs(grid, width, height, startGx, startGz, allowLockedDoor) {
  const visited = Array.from({ length: height }, () => new Uint8Array(width));
  const queue = [];
  if (
    startGx < 0 ||
    startGx >= width ||
    startGz < 0 ||
    startGz >= height
  ) {
    return visited;
  }
  visited[startGz][startGx] = 1;
  queue.push([startGx, startGz]);
  let head = 0;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (head < queue.length) {
    const [cx, cz] = queue[head++];
    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      if (visited[nz][nx]) continue;
      const t = grid[nz][nx];
      const passable =
        t === TILE.FLOOR ||
        t === TILE.DOOR ||
        t === TILE.GRATE ||
        t === TILE.STAIRS ||
        (allowLockedDoor && t === TILE.LOCKED_DOOR);
      if (!passable) continue;
      visited[nz][nx] = 1;
      queue.push([nx, nz]);
    }
  }
  return visited;
}

function buildLayoutAttempt(levelIndex, seed) {
  const rng = createRng(seed);
  const depth = Math.max(1, Math.floor(Number(levelIndex) || 1));
  const isBossLevel = depth >= 3 && depth % 3 === 0;
  const width = clamp(26 + Math.min(6, (depth - 1) * 2), 26, 32);
  const height = width;

  const grid = Array.from({ length: height }, () => new Array(width).fill(TILE.VOID));
  const roomMap = Array.from({ length: height }, () => new Array(width).fill(-1));

  const minRooms = isBossLevel ? 7 : 6;
  const targetRooms = isBossLevel
    ? clamp(7 + Math.floor(rng() * 2), 7, 8)
    : clamp(6 + Math.floor(rng() * 3), 6, 8);
  const rooms = [];

  // Helper to attempt placing a room of given size
  const tryPlaceRoom = (gw, gh, preferredCorner = null) => {
    for (let tries = 0; tries < 90; tries++) {
      let gx;
      let gz;
      if (preferredCorner === 'nw' && tries < 35) {
        gx = 2 + Math.floor(rng() * 5);
        gz = 2 + Math.floor(rng() * 5);
      } else if (preferredCorner === 'se' && tries < 40) {
        gx = width - 2 - gw - Math.floor(rng() * 5);
        gz = height - 2 - gh - Math.floor(rng() * 5);
      } else {
        gx = 2 + Math.floor(rng() * (width - 4 - gw));
        gz = 2 + Math.floor(rng() * (height - 4 - gh));
      }
      if (gx < 2 || gz < 2 || gx + gw > width - 2 || gz + gh > height - 2) continue;
      const candidate = { gx, gz, gw, gh };
      let ok = true;
      for (const r of rooms) {
        if (rectsOverlap(candidate, r, 2)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        const cx = gx + Math.floor(gw / 2);
        const cz = gz + Math.floor(gh / 2);
        const room = {
          id: rooms.length,
          gx,
          gz,
          gw,
          gh,
          cx,
          cz,
          type: 'normal',
          worldCenter: gridToWorld(cx, cz),
        };
        rooms.push(room);
        return room;
      }
    }
    return null;
  };

  // 1. Place start room near NW quadrant
  const startRoom = tryPlaceRoom(5, 5, 'nw');
  if (!startRoom) return null;
  startRoom.type = 'start';

  // 2. Place compact stairs room near SE quadrant so it cleanly forms a locked leaf room
  const stairsRoom = tryPlaceRoom(4, 4, 'se');
  if (!stairsRoom) return null;
  stairsRoom.type = 'stairs';

  // 3. On boss levels, place a larger boss arena room (7x6 or 7x7)
  let bossRoom = null;
  if (isBossLevel) {
    bossRoom = tryPlaceRoom(7, 6) || tryPlaceRoom(6, 6);
    if (bossRoom) bossRoom.type = 'boss';
  }

  // 4. Place remaining rooms (4x4 to 6x6)
  for (let i = rooms.length; i < targetRooms; i++) {
    const gw = 4 + Math.floor(rng() * 3); // 4..6
    const gh = 4 + Math.floor(rng() * 3); // 4..6
    tryPlaceRoom(gw, gh);
  }

  if (rooms.length < minRooms) return null;

  // Assign distinct special room types among non-start, non-stairs, non-boss rooms
  const regularRooms = rooms.filter((r) => r.type === 'normal');
  // Sort by distance from startRoom descending so key room is deep in the dungeon
  regularRooms.sort((a, b) => {
    const da = Math.hypot(a.cx - startRoom.cx, a.cz - startRoom.cz);
    const db = Math.hypot(b.cx - startRoom.cx, b.cz - startRoom.cz);
    return db - da;
  });

  if (regularRooms.length < 4) return null;
  regularRooms[0].type = 'key';
  regularRooms[1].type = 'rune';
  regularRooms[2].type = 'moonlight';
  regularRooms[3].type = 'cell';

  // Carve rooms into grid
  for (const r of rooms) {
    for (let gz = r.gz; gz < r.gz + r.gh; gz++) {
      for (let gx = r.gx; gx < r.gx + r.gw; gx++) {
        grid[gz][gx] = TILE.FLOOR;
        roomMap[gz][gx] = r.id;
      }
    }
  }

  // Helper to check if carving at (gx, gz) touches the stairsRoom (forbidden for non-stairs corridors!)
  const touchesStairsRoom = (gx, gz, margin = 1) => {
    return (
      gx >= stairsRoom.gx - margin &&
      gx < stairsRoom.gx + stairsRoom.gw + margin &&
      gz >= stairsRoom.gz - margin &&
      gz < stairsRoom.gz + stairsRoom.gh + margin
    );
  };

  // Carve a 2-tile-wide L-shaped corridor between two non-stairs rooms avoiding stairsRoom
  const carveCorridor = (a, b, wide = true) => {
    const horizontalFirst = rng() < 0.5;
    const waypoints = horizontalFirst
      ? [
          [a.cx, a.cz],
          [b.cx, a.cz],
          [b.cx, b.cz],
        ]
      : [
          [a.cx, a.cz],
          [a.cx, b.cz],
          [b.cx, b.cz],
        ];

    // Check if path enters stairsRoom buffer; if so, flip L-bend
    const pathHitsStairs = (pts) => {
      for (let s = 0; s < pts.length - 1; s++) {
        let [x, z] = pts[s];
        const [tx, tz] = pts[s + 1];
        while (x !== tx || z !== tz) {
          if (touchesStairsRoom(x, z, 1)) return true;
          if (x !== tx) x += Math.sign(tx - x);
          else z += Math.sign(tz - z);
        }
      }
      return false;
    };

    let chosen = waypoints;
    if (pathHitsStairs(waypoints)) {
      const alt = horizontalFirst
        ? [
            [a.cx, a.cz],
            [a.cx, b.cz],
            [b.cx, b.cz],
          ]
        : [
            [a.cx, a.cz],
            [b.cx, a.cz],
            [b.cx, b.cz],
          ];
      if (!pathHitsStairs(alt)) {
        chosen = alt;
      } else {
        return false;
      }
    }

    for (let s = 0; s < chosen.length - 1; s++) {
      let [x, z] = chosen[s];
      const [tx, tz] = chosen[s + 1];
      const movingX = x !== tx;
      while (x !== tx || z !== tz) {
        if (grid[z][x] === TILE.VOID) grid[z][x] = TILE.FLOOR;
        if (wide) {
          const sx = movingX ? x : x + 1;
          const sz = movingX ? z + 1 : z;
          if (
            sx >= 2 &&
            sx < width - 2 &&
            sz >= 2 &&
            sz < height - 2 &&
            !touchesStairsRoom(sx, sz, 1) &&
            grid[sz][sx] === TILE.VOID
          ) {
            grid[sz][sx] = TILE.FLOOR;
          }
        }
        if (x !== tx) x += Math.sign(tx - x);
        else z += Math.sign(tz - z);
      }
    }
    return true;
  };

  // Build MST across all non-stairs rooms
  const mainRooms = rooms.filter((r) => r.id !== stairsRoom.id);
  const connected = new Set([mainRooms[0].id]);
  const edges = [];

  while (connected.size < mainRooms.length) {
    let bestA = null;
    let bestB = null;
    let bestDist = Infinity;
    for (const rA of mainRooms) {
      if (!connected.has(rA.id)) continue;
      for (const rB of mainRooms) {
        if (connected.has(rB.id)) continue;
        const d = Math.hypot(rA.cx - rB.cx, rA.cz - rB.cz);
        if (d < bestDist) {
          bestDist = d;
          bestA = rA;
          bestB = rB;
        }
      }
    }
    if (!bestA || !bestB) break;
    connected.add(bestB.id);
    edges.push([bestA, bestB]);
  }

  // Add 1-2 extra loops between close non-stairs rooms for richer exploration
  let loopsAdded = 0;
  for (let i = 0; i < mainRooms.length && loopsAdded < 2; i++) {
    for (let j = i + 1; j < mainRooms.length && loopsAdded < 2; j++) {
      const rA = mainRooms[i];
      const rB = mainRooms[j];
      const exists = edges.some(
        ([u, v]) => (u.id === rA.id && v.id === rB.id) || (u.id === rB.id && v.id === rA.id)
      );
      if (exists) continue;
      const d = Math.hypot(rA.cx - rB.cx, rA.cz - rB.cz);
      if (d < 13 && rng() < 0.45) {
        edges.push([rA, rB]);
        loopsAdded++;
      }
    }
  }

  for (const [rA, rB] of edges) {
    const wide = rA.type !== 'cell' && rB.type !== 'cell';
    if (!carveCorridor(rA, rB, wide)) {
      // Fallback: route via a third room or reject attempt
      return null;
    }
  }

  // Connect stairsRoom via a SINGLE 1-tile-wide corridor from its nearest non-start room (preferring bossRoom if boss level)
  let anchorRoom = null;
  if (bossRoom) {
    anchorRoom = bossRoom;
  } else {
    let bestD = Infinity;
    for (const r of mainRooms) {
      if (r.id === startRoom.id) continue;
      const d = Math.hypot(r.cx - stairsRoom.cx, r.cz - stairsRoom.cz);
      if (d < bestD) {
        bestD = d;
        anchorRoom = r;
      }
    }
  }
  if (!anchorRoom) return null;

  // Pick a clean single entry point on one of the 4 sides of stairsRoom facing anchorRoom
  const dxToAnchor = anchorRoom.cx - stairsRoom.cx;
  const dzToAnchor = anchorRoom.cz - stairsRoom.cz;

  const entryCandidates = [];
  if (Math.abs(dxToAnchor) >= Math.abs(dzToAnchor)) {
    if (dxToAnchor < 0) {
      entryCandidates.push({
        doorGx: stairsRoom.gx - 1,
        doorGz: stairsRoom.cz,
        outDx: -1,
        outDz: 0,
        orientation: 'ew',
      });
    } else {
      entryCandidates.push({
        doorGx: stairsRoom.gx + stairsRoom.gw,
        doorGz: stairsRoom.cz,
        outDx: 1,
        outDz: 0,
        orientation: 'ew',
      });
    }
    entryCandidates.push({
      doorGx: stairsRoom.cx,
      doorGz: dzToAnchor < 0 ? stairsRoom.gz - 1 : stairsRoom.gz + stairsRoom.gh,
      outDx: 0,
      outDz: dzToAnchor < 0 ? -1 : 1,
      orientation: 'ns',
    });
  } else {
    if (dzToAnchor < 0) {
      entryCandidates.push({
        doorGx: stairsRoom.cx,
        doorGz: stairsRoom.gz - 1,
        outDx: 0,
        outDz: -1,
        orientation: 'ns',
      });
    } else {
      entryCandidates.push({
        doorGx: stairsRoom.cx,
        doorGz: stairsRoom.gz + stairsRoom.gh,
        outDx: 0,
        outDz: 1,
        orientation: 'ns',
      });
    }
    entryCandidates.push({
      doorGx: dxToAnchor < 0 ? stairsRoom.gx - 1 : stairsRoom.gx + stairsRoom.gw,
      doorGz: stairsRoom.cz,
      outDx: dxToAnchor < 0 ? -1 : 1,
      outDz: 0,
      orientation: 'ew',
    });
  }

  let lockedDoorInfo = null;
  for (const cand of entryCandidates) {
    const { doorGx, doorGz, outDx, outDz, orientation } = cand;
    if (doorGx < 2 || doorGx >= width - 2 || doorGz < 2 || doorGz >= height - 2) continue;

    // Ensure perpendicular flanking tiles beside the locked door are VOID (will become WALL)
    const flank1 = grid[doorGz + outDx][doorGx + outDz];
    const flank2 = grid[doorGz - outDx][doorGx - outDz];
    if (flank1 !== TILE.VOID || flank2 !== TILE.VOID) continue;

    // Step 1 tile outside the locked door, then connect to anchorRoom center via 1-tile corridor
    const outsideGx = doorGx + outDx;
    const outsideGz = doorGz + outDz;
    if (outsideGx < 2 || outsideGx >= width - 2 || outsideGz < 2 || outsideGz >= height - 2) continue;

    // Place locked door tile
    grid[doorGz][doorGx] = TILE.LOCKED_DOOR;

    // Carve 1-tile-wide corridor from (outsideGx, outsideGz) to (anchorRoom.cx, anchorRoom.cz)
    // avoiding re-entering stairsRoom or touching stairsRoom boundary!
    let x = outsideGx;
    let z = outsideGz;
    if (grid[z][x] === TILE.VOID) grid[z][x] = TILE.FLOOR;

    // Move one axis first depending on exit direction so we pull away from stairsRoom cleanly
    const stepAxis = (targetX, targetZ) => {
      while (x !== targetX) {
        const nx = x + Math.sign(targetX - x);
        if (touchesStairsRoom(nx, z, 1) && !(nx === outsideGx && z === outsideGz)) return false;
        x = nx;
        if (grid[z][x] === TILE.VOID) grid[z][x] = TILE.FLOOR;
      }
      while (z !== targetZ) {
        const nz = z + Math.sign(targetZ - z);
        if (touchesStairsRoom(x, nz, 1) && !(x === outsideGx && nz === outsideGz)) return false;
        z = nz;
        if (grid[z][x] === TILE.VOID) grid[z][x] = TILE.FLOOR;
      }
      return true;
    };

    const stepAxisZFirst = (targetX, targetZ) => {
      while (z !== targetZ) {
        const nz = z + Math.sign(targetZ - z);
        if (touchesStairsRoom(x, nz, 1) && !(x === outsideGx && nz === outsideGz)) return false;
        z = nz;
        if (grid[z][x] === TILE.VOID) grid[z][x] = TILE.FLOOR;
      }
      while (x !== targetX) {
        const nx = x + Math.sign(targetX - x);
        if (touchesStairsRoom(nx, z, 1) && !(nx === outsideGx && z === outsideGz)) return false;
        x = nx;
        if (grid[z][x] === TILE.VOID) grid[z][x] = TILE.FLOOR;
      }
      return true;
    };

    const okPath =
      outDx !== 0
        ? stepAxis(anchorRoom.cx, anchorRoom.cz)
        : stepAxisZFirst(anchorRoom.cx, anchorRoom.cz);

    if (okPath) {
      lockedDoorInfo = { gx: doorGx, gz: doorGz, orientation };
      break;
    } else {
      return null;
    }
  }

  if (!lockedDoorInfo) return null;

  // Build surrounding WALL tiles on every VOID tile 8-connected to an interior tile
  for (let gz = 0; gz < height; gz++) {
    for (let gx = 0; gx < width; gx++) {
      if (grid[gz][gx] !== TILE.VOID) continue;
      let touchesInterior = false;
      for (let dz = -1; dz <= 1 && !touchesInterior; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
          if (isInteriorTile(grid[nz][nx])) {
            touchesInterior = true;
            break;
          }
        }
      }
      if (touchesInterior) {
        grid[gz][gx] = TILE.WALL;
      }
    }
  }

  // Verify strict BFS connectivity:
  // 1) With LOCKED_DOOR closed: all non-stairs rooms reachable, stairs room NOT reachable!
  const visLocked = runBfs(grid, width, height, startRoom.cx, startRoom.cz, false);
  for (const r of mainRooms) {
    if (!visLocked[r.cz][r.cx]) return null;
  }
  if (visLocked[stairsRoom.cz][stairsRoom.cx]) {
    // Leak into stairs room bypassing the locked door! Reject attempt.
    return null;
  }

  // 2) With LOCKED_DOOR open: stairs room IS reachable!
  const visOpen = runBfs(grid, width, height, startRoom.cx, startRoom.cz, true);
  if (!visOpen[stairsRoom.cz][stairsRoom.cx]) return null;

  return { width, height, grid, roomMap, rooms, lockedDoorInfo, rng };
}

function buildFallbackLayout(levelIndex) {
  // Deterministic guaranteed-valid 28x28 layout (used only if all random attempts fail)
  const depth = Math.max(1, Math.floor(Number(levelIndex) || 1));
  const width = 28;
  const height = 28;
  const grid = Array.from({ length: height }, () => new Array(width).fill(TILE.VOID));
  const roomMap = Array.from({ length: height }, () => new Array(width).fill(-1));
  const isBossLevel = depth >= 3 && depth % 3 === 0;

  const specs = [
    { gx: 2, gz: 2, gw: 5, gh: 5, type: 'start' },
    { gx: 11, gz: 2, gw: 5, gh: 5, type: 'cell' },
    { gx: 20, gz: 2, gw: 5, gh: 5, type: 'key' },
    { gx: 2, gz: 11, gw: 5, gh: 5, type: 'rune' },
    { gx: 11, gz: 11, gw: isBossLevel ? 6 : 5, gh: isBossLevel ? 6 : 5, type: isBossLevel ? 'boss' : 'normal' },
    { gx: 2, gz: 20, gw: 5, gh: 5, type: 'moonlight' },
    { gx: 21, gz: 21, gw: 4, gh: 4, type: 'stairs' },
  ];

  const rooms = specs.map((s, id) => {
    const cx = s.gx + Math.floor(s.gw / 2);
    const cz = s.gz + Math.floor(s.gh / 2);
    for (let z = s.gz; z < s.gz + s.gh; z++) {
      for (let x = s.gx; x < s.gx + s.gw; x++) {
        grid[z][x] = TILE.FLOOR;
        roomMap[z][x] = id;
      }
    }
    return { ...s, id, cx, cz, worldCenter: gridToWorld(cx, cz) };
  });

  const carveRect = (x0, z0, x1, z1) => {
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        if (grid[z][x] === TILE.VOID) grid[z][x] = TILE.FLOOR;
      }
    }
  };

  // Corridors connecting main rooms
  carveRect(7, 4, 10, 5);
  carveRect(16, 4, 19, 5);
  carveRect(4, 7, 5, 10);
  carveRect(7, 13, 10, 14);
  carveRect(4, 16, 5, 19);
  carveRect(13, 7, 14, 10);

  // Single 1-tile corridor to stairs room with locked door at (20, 23)
  carveRect(14, 17, 14, 23);
  carveRect(14, 23, 19, 23);
  grid[23][20] = TILE.LOCKED_DOOR;

  for (let gz = 0; gz < height; gz++) {
    for (let gx = 0; gx < width; gx++) {
      if (grid[gz][gx] !== TILE.VOID) continue;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx >= 0 && nx < width && nz >= 0 && nz < height && isInteriorTile(grid[nz][nx])) {
            grid[gz][gx] = TILE.WALL;
          }
        }
      }
    }
  }

  return {
    width,
    height,
    grid,
    roomMap,
    rooms,
    lockedDoorInfo: { gx: 20, gz: 23, orientation: 'ew' },
    rng: createRng(depth * 101 + 7),
  };
}

// ============================================================================
// MAIN DUNGEON GENERATOR
// ============================================================================

export function generateDungeon(levelIndex = 1) {
  const THREE = globalThis.THREE;
  // Normalize to 1-based depth (1, 2, 3...) so Depth 3, 6, 9... are boss floors
  const depth = Math.max(1, Math.floor(Number(levelIndex) || 1));
  const isBossLevel = depth >= 3 && depth % 3 === 0;

  let layout = null;
  for (let attempt = 0; attempt < 36; attempt++) {
    const seed = (depth * 2654435761 + attempt * 1597334677 + 918273) >>> 0;
    layout = buildLayoutAttempt(depth, seed);
    if (layout) break;
  }
  if (!layout) {
    layout = buildFallbackLayout(depth);
  }

  const { width, height, grid, roomMap, rooms, lockedDoorInfo, rng } = layout;
  const theme = getDepthTheme(depth);
  const textures = createDungeonTextures(depth, theme);
  const materials = createMaterials(textures, theme);

  const group = new THREE.Group();
  group.name = `dungeon_level_${depth}`;

  const startRoom = rooms.find((r) => r.type === 'start') || rooms[0];
  const stairsRoom = rooms.find((r) => r.type === 'stairs') || rooms[rooms.length - 1];
  const keyRoom = rooms.find((r) => r.type === 'key') || rooms[1];
  const runeRoom = rooms.find((r) => r.type === 'rune') || null;
  const moonRoom = rooms.find((r) => r.type === 'moonlight') || null;
  const cellRoom = rooms.find((r) => r.type === 'cell') || null;
  const bossRoom = rooms.find((r) => r.type === 'boss') || null;

  // Mark stairs tile inside stairs room (center)
  const stairsGx = stairsRoom.cx;
  const stairsGz = stairsRoom.cz;
  grid[stairsGz][stairsGx] = TILE.STAIRS;
  const stairsWorld = gridToWorld(stairsGx, stairsGz);
  const stairsPos = { x: stairsWorld.x, z: stairsWorld.z, gx: stairsGx, gz: stairsGz };

  // Spawn position in start room
  const spawnGx = startRoom.cx;
  const spawnGz = startRoom.cz;
  const spawnWorld = gridToWorld(spawnGx, spawnGz);
  const spawnPos = { x: spawnWorld.x, z: spawnWorld.z, gx: spawnGx, gz: spawnGz };

  // Mark moonlight grate tile in moonlight room
  if (moonRoom) {
    grid[moonRoom.cz][moonRoom.cx] = TILE.GRATE;
  }

  // Place decorative wooden doors in clean 1-tile corridor doorways (flanked by 2 opposite WALL tiles)
  const doorSpecs = [
    {
      gx: lockedDoorInfo.gx,
      gz: lockedDoorInfo.gz,
      locked: true,
      orientation: lockedDoorInfo.orientation,
    },
  ];

  for (let gz = 2; gz < height - 2; gz++) {
    for (let gx = 2; gx < width - 2; gx++) {
      if (grid[gz][gx] !== TILE.FLOOR || roomMap[gz][gx] !== -1) continue;
      if (doorSpecs.length >= 5) break;

      const nWall = grid[gz - 1][gx] === TILE.WALL;
      const sWall = grid[gz + 1][gx] === TILE.WALL;
      const wWall = grid[gz][gx - 1] === TILE.WALL;
      const eWall = grid[gz][gx + 1] === TILE.WALL;
      const nFloor = grid[gz - 1][gx] === TILE.FLOOR;
      const sFloor = grid[gz + 1][gx] === TILE.FLOOR;
      const wFloor = grid[gz][gx - 1] === TILE.FLOOR;
      const eFloor = grid[gz][gx + 1] === TILE.FLOOR;

      // Must sit right at a room threshold (one side in a room, other side corridor)
      let orientation = null;
      if (wWall && eWall && nFloor && sFloor) {
        const adjRoom = (roomMap[gz - 1][gx] >= 0) !== (roomMap[gz + 1][gx] >= 0);
        if (adjRoom) orientation = 'ns';
      } else if (nWall && sWall && wFloor && eFloor) {
        const adjRoom = (roomMap[gz][gx - 1] >= 0) !== (roomMap[gz][gx + 1] >= 0);
        if (adjRoom) orientation = 'ew';
      }

      if (!orientation) continue;
      // Avoid putting doors too close to each other
      const tooClose = doorSpecs.some((d) => Math.hypot(d.gx - gx, d.gz - gz) < 4);
      if (tooClose) continue;
      if (rng() < 0.65) {
        grid[gz][gx] = TILE.DOOR;
        doorSpecs.push({ gx, gz, locked: false, orientation });
      }
    }
  }

  // Reserve special tile set so props/pillars/traps never obstruct critical tiles
  const reserved = new Set();
  const keyStr = (gx, gz) => `${gx},${gz}`;
  reserved.add(keyStr(spawnGx, spawnGz));
  reserved.add(keyStr(stairsGx, stairsGz));
  reserved.add(keyStr(keyRoom.cx, keyRoom.cz));
  if (runeRoom) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        reserved.add(keyStr(runeRoom.cx + dx, runeRoom.cz + dz));
      }
    }
  }
  if (moonRoom) {
    reserved.add(keyStr(moonRoom.cx, moonRoom.cz));
  }
  for (const d of doorSpecs) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        reserved.add(keyStr(d.gx + dx, d.gz + dz));
      }
    }
  }

  // Also reserve all tiles directly adjacent to room entrances so doorways never get blocked
  const isNearCorridorExit = (gx, gz, room) => {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      if (!pointInRoom(nx, nz, room, 0) && isInteriorTile(grid[nz][nx])) {
        return true;
      }
    }
    return false;
  };

  for (const room of rooms) {
    for (let gz = room.gz; gz < room.gz + room.gh; gz++) {
      for (let gx = room.gx; gx < room.gx + room.gw; gx++) {
        if (isNearCorridorExit(gx, gz, room)) {
          reserved.add(keyStr(gx, gz));
        }
      }
    }
  }

  // Place prison cell iron bars inside cellRoom (along one back corner/edge, keeping main room connected!)
  const cellBarPlacements = [];
  if (cellRoom && cellRoom.gw >= 4 && cellRoom.gh >= 4) {
    // Partition a 1-tile deep prison strip along the north edge of cellRoom if it has no north doorway
    let northClear = true;
    for (let gx = cellRoom.gx; gx < cellRoom.gx + cellRoom.gw; gx++) {
      if (isInteriorTile(grid[cellRoom.gz - 1][gx])) northClear = false;
      if (isInteriorTile(grid[cellRoom.gz][cellRoom.gx - 1])) northClear = false;
      if (isInteriorTile(grid[cellRoom.gz][cellRoom.gx + cellRoom.gw])) northClear = false;
    }

    if (northClear) {
      const barGz = cellRoom.gz + 1;
      for (let gx = cellRoom.gx; gx < cellRoom.gx + cellRoom.gw; gx++) {
        if (reserved.has(keyStr(gx, barGz))) continue;
        // Verify placing CELL_BARS keeps BFS intact
        grid[barGz][gx] = TILE.CELL_BARS;
        const testVis = runBfs(grid, width, height, startRoom.cx, startRoom.cz, false);
        const allOk = rooms
          .filter((r) => r.type !== 'stairs')
          .every((r) => testVis[r.cz][r.cx]);
        if (allOk) {
          cellBarPlacements.push({ gx, gz: barGz, orientation: 'ns' });
          reserved.add(keyStr(gx, barGz));
          reserved.add(keyStr(gx, cellRoom.gz)); // inside the locked cell
        } else {
          grid[barGz][gx] = TILE.FLOOR;
        }
      }
    }
  }

  // Place architectural stone pillars inside larger rooms (never blocking doorways or centers)
  const pillarPositions = [];
  for (const room of rooms) {
    if (room.type === 'stairs' || room.type === 'cell') continue;
    if (room.gw >= 5 && room.gh >= 5) {
      const candidates = [
        [room.gx + 1, room.gz + 1],
        [room.gx + room.gw - 2, room.gz + 1],
        [room.gx + 1, room.gz + room.gh - 2],
        [room.gx + room.gw - 2, room.gz + room.gh - 2],
      ];
      for (const [px, pz] of candidates) {
        if (reserved.has(keyStr(px, pz))) continue;
        if (grid[pz][px] !== TILE.FLOOR) continue;
        if (room.type === 'start' && rng() > 0.5) continue;
        grid[pz][px] = TILE.PILLAR;
        reserved.add(keyStr(px, pz));
        pillarPositions.push({ gx: px, gz: pz });
      }
    }
  }

  // Build walkable 2D array
  const walkable = Array.from({ length: height }, (_, gz) =>
    Array.from({ length: width }, (_, gx) => {
      const t = grid[gz][gx];
      if (t === TILE.CELL_BARS || t === TILE.PILLAR || t === TILE.WALL || t === TILE.VOID) {
        return false;
      }
      if (t === TILE.LOCKED_DOOR) return false;
      if (t === TILE.DOOR) return false; // opens via openDoor()
      return isWalkableTile(t);
    })
  );

  // Mark interior cell tiles behind CELL_BARS as non-walkable so enemies never spawn trapped inside a prison cell
  if (cellBarPlacements.length > 0 && cellRoom) {
    const reachableNow = runBfs(grid, width, height, startRoom.cx, startRoom.cz, true);
    for (let gz = 0; gz < height; gz++) {
      for (let gx = 0; gx < width; gx++) {
        if (!reachableNow[gz][gx] && grid[gz][gx] === TILE.FLOOR) {
          walkable[gz][gx] = false;
        }
      }
    }
  }

  // ============================================================================
  // INSTANCED FLOOR & CUT-AWAY / FULL-HEIGHT WALL GEOMETRY
  // ============================================================================

  const floorTiles = [];
  const fullWallTiles = [];
  const cutawayWallTiles = [];

  for (let gz = 0; gz < height; gz++) {
    for (let gx = 0; gx < width; gx++) {
      const t = grid[gz][gx];
      if (isInteriorTile(t) && t !== TILE.STAIRS) {
        floorTiles.push({ gx, gz });
      } else if (t === TILE.WALL) {
        // Cut-away front wall rule:
        // Camera sits in (+X, +Y, +Z) looking toward (-X, -Y, -Z).
        // Any wall with interior space to its NORTH (gz-1), WEST (gx-1), or NW (gx-1, gz-1)
        // is a SOUTH/EAST front edge wall and MUST be cut-away low (~0.52 tall)!
        const northInterior = gz > 0 && isInteriorTile(grid[gz - 1][gx]);
        const westInterior = gx > 0 && isInteriorTile(grid[gz][gx - 1]);
        const nwInterior = gx > 0 && gz > 0 && isInteriorTile(grid[gz - 1][gx - 1]);
        if (northInterior || westInterior || nwInterior) {
          cutawayWallTiles.push({ gx, gz });
        } else {
          fullWallTiles.push({ gx, gz });
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Deterministic hash helper for organic tile variant & 90-degree rotation assignment
  const hashTile = (gx, gz, salt = 0) => {
    let h = Math.imul(gx + 37, 374761393) ^ Math.imul(gz + 91, 668265263) ^ Math.imul(depth + salt + 17, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  };

  // Multi-variant floor flagstones: 4 InstancedMesh batches with deterministic hash variant & 90° rotation
  if (floorTiles.length > 0) {
    const floorMats =
      Array.isArray(materials.floorVariantsMats) && materials.floorVariantsMats.length > 0
        ? materials.floorVariantsMats
        : [materials.floorMat];
    const variantCount = floorMats.length;
    const buckets = Array.from({ length: variantCount }, () => []);

    for (let i = 0; i < floorTiles.length; i++) {
      const ft = floorTiles[i];
      const { gx, gz } = ft;
      const h = hashTile(gx, gz, 11);
      const u = (h & 0xffff) / 65536;
      const nearWall =
        (gz > 0 && grid[gz - 1][gx] === TILE.WALL) ||
        (gx > 0 && grid[gz][gx - 1] === TILE.WALL) ||
        (gz < height - 1 && grid[gz + 1][gx] === TILE.WALL) ||
        (gx < width - 1 && grid[gz][gx + 1] === TILE.WALL);

      let vIdx = 0;
      if (variantCount >= 4) {
        if (theme.id === 'vault') {
          // Damp mossy sunken vault: high mossy variant weight, especially along walls
          const mossCut = nearWall ? 0.44 : 0.34;
          if (u < mossCut) vIdx = 2;
          else if (u < mossCut + 0.28) vIdx = 0;
          else if (u < mossCut + 0.48) vIdx = 1;
          else vIdx = 3;
        } else if (theme.id === 'ossuary') {
          // Ashen ember ossuary: prominent fractured + faint glowing ember-crack variant 3
          if (u < 0.31) vIdx = 0;
          else if (u < 0.59) vIdx = 1;
          else if (u < 0.71) vIdx = 2;
          else vIdx = 3;
        } else {
          // Classic cold slate crypt: balanced dressed, cracked, mossy (wall-biased), carved/soot
          const mossBias = nearWall ? 0.25 : 0.16;
          if (u < 0.40) vIdx = 0;
          else if (u < 0.64) vIdx = 1;
          else if (u < 0.64 + mossBias) vIdx = 2;
          else vIdx = 3;
        }
      } else {
        vIdx = h % variantCount;
      }

      buckets[vIdx].push({
        gx,
        gz,
        rotSteps: (h >>> 16) & 3,
        shadeNoise: ((h >>> 20) & 0xff) / 255 - 0.5,
      });
    }

    const floorGeo = new THREE.BoxGeometry(CELL_SIZE, 0.16, CELL_SIZE);
    for (let v = 0; v < variantCount; v++) {
      const list = buckets[v];
      if (list.length === 0) continue;

      const floorInst = new THREE.InstancedMesh(floorGeo, floorMats[v], list.length);
      floorInst.receiveShadow = true;
      floorInst.castShadow = false;

      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const wpos = gridToWorld(item.gx, item.gz);
        dummy.position.set(wpos.x, -0.08, wpos.z);
        dummy.rotation.set(0, item.rotSteps * (Math.PI * 0.5), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        floorInst.setMatrixAt(i, dummy.matrix);

        // Subtle weathered tonal variation across flagstones (slightly darker near back walls)
        const nearBackWall =
          (item.gz > 0 && grid[item.gz - 1][item.gx] === TILE.WALL) ||
          (item.gx > 0 && grid[item.gz][item.gx - 1] === TILE.WALL);
        const shade = (nearBackWall ? 0.86 : 0.96) + item.shadeNoise * 0.12;
        tmpColor.setRGB(
          shade * theme.floorTint[0],
          shade * theme.floorTint[1],
          shade * theme.floorTint[2]
        );
        floorInst.setColorAt(i, tmpColor);
      }

      floorInst.instanceMatrix.needsUpdate = true;
      if (floorInst.instanceColor) floorInst.instanceColor.needsUpdate = true;
      group.add(floorInst);
    }
  }

  // Full-height North/West back walls (~2.7 tall + dark bevelled cap + stepped baseboards + top cornices + buttress pilasters)
  const FULL_WALL_H = 2.7;
  const fullWallKeySet = new Set(fullWallTiles.map((w) => keyStr(w.gx, w.gz)));

  if (fullWallTiles.length > 0) {
    const wallGeo = new THREE.BoxGeometry(CELL_SIZE, FULL_WALL_H, CELL_SIZE);
    const wallInst = new THREE.InstancedMesh(wallGeo, materials.wallMat, fullWallTiles.length);
    wallInst.castShadow = true;
    wallInst.receiveShadow = true;

    const capGeo = new THREE.BoxGeometry(CELL_SIZE + 0.05, 0.12, CELL_SIZE + 0.05);
    const capInst = new THREE.InstancedMesh(capGeo, materials.wallCapMat, fullWallTiles.length);
    capInst.castShadow = true;
    capInst.receiveShadow = true;

    // Collect interior-facing wall faces for stepped baseboard plinths & chiseled top cornice moldings
    const trimFaces = [];
    for (let i = 0; i < fullWallTiles.length; i++) {
      const { gx, gz } = fullWallTiles[i];
      const wpos = gridToWorld(gx, gz);

      dummy.position.set(wpos.x, FULL_WALL_H * 0.5, wpos.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);

      const shade = 0.92 + (rng() - 0.5) * 0.12;
      tmpColor.setRGB(
        shade * theme.wallTint[0],
        shade * theme.wallTint[1],
        shade * theme.wallTint[2]
      );
      wallInst.setColorAt(i, tmpColor);

      dummy.position.set(wpos.x, FULL_WALL_H + 0.06, wpos.z);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);

      // South face (+Z) facing an interior floor tile
      if (gz + 1 < height && isInteriorTile(grid[gz + 1][gx])) {
        trimFaces.push({ x: wpos.x, z: wpos.z + CELL_SIZE * 0.5, rotY: 0 });
      }
      // East face (+X) facing an interior floor tile
      if (gx + 1 < width && isInteriorTile(grid[gz][gx + 1])) {
        trimFaces.push({ x: wpos.x + CELL_SIZE * 0.5, z: wpos.z, rotY: Math.PI * 0.5 });
      }
    }

    wallInst.instanceMatrix.needsUpdate = true;
    if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;

    group.add(wallInst);
    group.add(capInst);

    // Instanced 2-tier stepped stone baseboard plinths + 2-tier chiseled top cornice moldings along interior faces
    if (trimFaces.length > 0) {
      const baseLowerGeo = new THREE.BoxGeometry(CELL_SIZE + 0.04, 0.16, 0.14);
      const baseUpperGeo = new THREE.BoxGeometry(CELL_SIZE + 0.02, 0.12, 0.09);
      const corniceUpperGeo = new THREE.BoxGeometry(CELL_SIZE + 0.06, 0.13, 0.15);
      const corniceLowerGeo = new THREE.BoxGeometry(CELL_SIZE + 0.04, 0.09, 0.09);

      const baseLowerInst = new THREE.InstancedMesh(baseLowerGeo, materials.trimMat, trimFaces.length);
      const baseUpperInst = new THREE.InstancedMesh(baseUpperGeo, materials.trimMat, trimFaces.length);
      const corniceUpperInst = new THREE.InstancedMesh(corniceUpperGeo, materials.trimMat, trimFaces.length);
      const corniceLowerInst = new THREE.InstancedMesh(corniceLowerGeo, materials.trimMat, trimFaces.length);

      baseLowerInst.receiveShadow = true;
      baseUpperInst.receiveShadow = true;
      corniceUpperInst.castShadow = true;
      corniceUpperInst.receiveShadow = true;
      corniceLowerInst.receiveShadow = true;

      for (let i = 0; i < trimFaces.length; i++) {
        const tf = trimFaces[i];
        const nx = tf.rotY === 0 ? 0 : 1;
        const nz = tf.rotY === 0 ? 1 : 0;

        // Lower stepped baseboard resting flush on flagstones
        dummy.position.set(tf.x + nx * 0.055, 0.08, tf.z + nz * 0.055);
        dummy.rotation.set(0, tf.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        baseLowerInst.setMatrixAt(i, dummy.matrix);

        // Upper recessed chamfer step of baseboard
        dummy.position.set(tf.x + nx * 0.035, 0.22, tf.z + nz * 0.035);
        dummy.updateMatrix();
        baseUpperInst.setMatrixAt(i, dummy.matrix);

        // Chiseled upper top cornice crown below wall cap
        dummy.position.set(tf.x + nx * 0.06, FULL_WALL_H - 0.065, tf.z + nz * 0.06);
        dummy.updateMatrix();
        corniceUpperInst.setMatrixAt(i, dummy.matrix);

        // Lower dentil/corbel lip beneath top cornice
        dummy.position.set(tf.x + nx * 0.035, FULL_WALL_H - 0.175, tf.z + nz * 0.035);
        dummy.updateMatrix();
        corniceLowerInst.setMatrixAt(i, dummy.matrix);
      }

      baseLowerInst.instanceMatrix.needsUpdate = true;
      baseUpperInst.instanceMatrix.needsUpdate = true;
      corniceUpperInst.instanceMatrix.needsUpdate = true;
      corniceLowerInst.instanceMatrix.needsUpdate = true;

      group.add(baseLowerInst);
      group.add(baseUpperInst);
      group.add(corniceUpperInst);
      group.add(corniceLowerInst);
    }

    // Protruding gothic stone buttress pilasters spaced periodically at wall-tile joints along longer full-height wall runs
    // Placed strictly on masonry joints between two interior-facing full walls so torches/banners/alcoves stay framed cleanly!
    const pilasterSpots = [];

    // Scan horizontal North wall runs (facing south into gz + 1)
    for (let gz = 0; gz < height - 1; gz++) {
      let gx = 0;
      while (gx < width) {
        const valid =
          fullWallKeySet.has(keyStr(gx, gz)) &&
          isInteriorTile(grid[gz + 1][gx]) &&
          grid[gz + 1][gx] !== TILE.DOOR &&
          grid[gz + 1][gx] !== TILE.LOCKED_DOOR;
        if (!valid) {
          gx++;
          continue;
        }
        const runStart = gx;
        while (
          gx < width &&
          fullWallKeySet.has(keyStr(gx, gz)) &&
          isInteriorTile(grid[gz + 1][gx]) &&
          grid[gz + 1][gx] !== TILE.DOOR &&
          grid[gz + 1][gx] !== TILE.LOCKED_DOOR
        ) {
          gx++;
        }
        const runLen = gx - runStart;
        if (runLen >= 3) {
          // Place pilasters at spaced interior masonry joints (every 2 tiles along long runs)
          for (let offset = 1; offset < runLen; offset += 2) {
            const seamGx = runStart + offset;
            pilasterSpots.push({
              x: seamGx * CELL_SIZE,
              z: (gz + 1) * CELL_SIZE,
              rotY: 0,
            });
          }
        }
      }
    }

    // Scan vertical West wall runs (facing east into gx + 1)
    for (let gx = 0; gx < width - 1; gx++) {
      let gz = 0;
      while (gz < height) {
        const valid =
          fullWallKeySet.has(keyStr(gx, gz)) &&
          isInteriorTile(grid[gz][gx + 1]) &&
          grid[gz][gx + 1] !== TILE.DOOR &&
          grid[gz][gx + 1] !== TILE.LOCKED_DOOR;
        if (!valid) {
          gz++;
          continue;
        }
        const runStart = gz;
        while (
          gz < height &&
          fullWallKeySet.has(keyStr(gx, gz)) &&
          isInteriorTile(grid[gz][gx + 1]) &&
          grid[gz][gx + 1] !== TILE.DOOR &&
          grid[gz][gx + 1] !== TILE.LOCKED_DOOR
        ) {
          gz++;
        }
        const runLen = gz - runStart;
        if (runLen >= 3) {
          for (let offset = 1; offset < runLen; offset += 2) {
            const seamGz = runStart + offset;
            pilasterSpots.push({
              x: (gx + 1) * CELL_SIZE,
              z: seamGz * CELL_SIZE,
              rotY: Math.PI * 0.5,
            });
          }
        }
      }
    }

    if (pilasterSpots.length > 0) {
      const shaftGeo = new THREE.BoxGeometry(0.28, FULL_WALL_H - 0.18, 0.16);
      const pBaseGeo = new THREE.BoxGeometry(0.38, 0.34, 0.22);
      const pCapGeo = new THREE.BoxGeometry(0.40, 0.22, 0.24);

      const pilasterShaftInst = new THREE.InstancedMesh(shaftGeo, materials.trimMat, pilasterSpots.length);
      const pilasterBaseInst = new THREE.InstancedMesh(pBaseGeo, materials.wallCapMat, pilasterSpots.length);
      const pilasterCapInst = new THREE.InstancedMesh(pCapGeo, materials.wallCapMat, pilasterSpots.length);

      pilasterShaftInst.castShadow = true;
      pilasterShaftInst.receiveShadow = true;
      pilasterBaseInst.castShadow = true;
      pilasterBaseInst.receiveShadow = true;
      pilasterCapInst.castShadow = true;
      pilasterCapInst.receiveShadow = true;

      for (let i = 0; i < pilasterSpots.length; i++) {
        const ps = pilasterSpots[i];
        const nx = ps.rotY === 0 ? 0 : 1;
        const nz = ps.rotY === 0 ? 1 : 0;

        dummy.rotation.set(0, ps.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(ps.x + nx * 0.065, (FULL_WALL_H - 0.18) * 0.5 + 0.12, ps.z + nz * 0.065);
        dummy.updateMatrix();
        pilasterShaftInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(ps.x + nx * 0.09, 0.17, ps.z + nz * 0.09);
        dummy.updateMatrix();
        pilasterBaseInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(ps.x + nx * 0.095, FULL_WALL_H - 0.09, ps.z + nz * 0.095);
        dummy.updateMatrix();
        pilasterCapInst.setMatrixAt(i, dummy.matrix);
      }

      pilasterShaftInst.instanceMatrix.needsUpdate = true;
      pilasterBaseInst.instanceMatrix.needsUpdate = true;
      pilasterCapInst.instanceMatrix.needsUpdate = true;

      group.add(pilasterShaftInst);
      group.add(pilasterBaseInst);
      group.add(pilasterCapInst);
    }
  }

  // Cut-away South/East front walls (~0.52 units tall with dark slate beveled lip & quiet charcoal-slate cross-section cap)
  const CUT_WALL_H = 0.44;
  if (cutawayWallTiles.length > 0) {
    const cutGeo = new THREE.BoxGeometry(CELL_SIZE, CUT_WALL_H, CELL_SIZE);
    const cutInst = new THREE.InstancedMesh(cutGeo, materials.wallMat, cutawayWallTiles.length);
    cutInst.castShadow = true;
    cutInst.receiveShadow = true;

    // Quiet dark chiseled-slate beveled lip framing the cut-away diorama rim
    const cutLipGeo = new THREE.BoxGeometry(CELL_SIZE + 0.07, 0.042, CELL_SIZE + 0.07);
    const cutLipInst = new THREE.InstancedMesh(cutLipGeo, materials.wallCapMat, cutawayWallTiles.length);
    cutLipInst.castShadow = true;
    cutLipInst.receiveShadow = true;

    // Dressed charcoal-slate curb + quiet dark carved-slate rubble cross-section top cap
    const cutCapGeo = new THREE.BoxGeometry(CELL_SIZE + 0.02, 0.056, CELL_SIZE + 0.02);
    const cutCapInst = new THREE.InstancedMesh(cutCapGeo, materials.cutCapMat, cutawayWallTiles.length);
    cutCapInst.castShadow = true;
    cutCapInst.receiveShadow = true;

    for (let i = 0; i < cutawayWallTiles.length; i++) {
      const { gx, gz } = cutawayWallTiles[i];
      const wpos = gridToWorld(gx, gz);
      const hCut = hashTile(gx, gz, 43);

      dummy.position.set(wpos.x, CUT_WALL_H * 0.5, wpos.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cutInst.setMatrixAt(i, dummy.matrix);

      const shade = 0.78 + (rng() - 0.5) * 0.08;
      tmpColor.setRGB(
        shade * theme.wallTint[0],
        shade * theme.wallTint[1],
        shade * theme.wallTint[2]
      );
      cutInst.setColorAt(i, tmpColor);

      // Dark slate stepped lip sits at y = 0.452
      dummy.position.set(wpos.x, CUT_WALL_H + 0.012, wpos.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      cutLipInst.setMatrixAt(i, dummy.matrix);

      // Quiet dark carved-slate cross-section cap sits cleanly at y = 0.524 with deterministic 90° rotation
      dummy.position.set(wpos.x, CUT_WALL_H + 0.056, wpos.z);
      dummy.rotation.set(0, ((hCut >>> 4) & 3) * (Math.PI * 0.5), 0);
      dummy.updateMatrix();
      cutCapInst.setMatrixAt(i, dummy.matrix);

      const capShade = 0.94 + (((hCut >>> 8) & 0xff) / 255 - 0.5) * 0.08;
      tmpColor.setRGB(
        capShade * theme.wallTint[0],
        capShade * theme.wallTint[1],
        capShade * theme.wallTint[2]
      );
      cutCapInst.setColorAt(i, tmpColor);
    }

    cutInst.instanceMatrix.needsUpdate = true;
    if (cutInst.instanceColor) cutInst.instanceColor.needsUpdate = true;
    cutLipInst.instanceMatrix.needsUpdate = true;
    cutCapInst.instanceMatrix.needsUpdate = true;
    if (cutCapInst.instanceColor) cutCapInst.instanceColor.needsUpdate = true;

    group.add(cutInst);
    group.add(cutLipInst);
    group.add(cutCapInst);
  }

  // ============================================================================
  // COLLIDERS (MERGED HORIZONTAL WALL RUNS + PILLARS + PROPS + DOORS)
  // ============================================================================

  const colliders = [];

  // Merge horizontal contiguous runs of WALL and CELL_BARS into crisp AABB wall colliders
  for (let gz = 0; gz < height; gz++) {
    let gx = 0;
    while (gx < width) {
      const isSolidWall = grid[gz][gx] === TILE.WALL || grid[gz][gx] === TILE.CELL_BARS;
      if (!isSolidWall) {
        gx++;
        continue;
      }
      const startX = gx;
      while (gx < width && (grid[gz][gx] === TILE.WALL || grid[gz][gx] === TILE.CELL_BARS)) {
        gx++;
      }
      const runLen = gx - startX;
      const worldCenterX = (startX + runLen * 0.5) * CELL_SIZE;
      const worldCenterZ = (gz + 0.5) * CELL_SIZE;
      colliders.push({
        x: worldCenterX,
        z: worldCenterZ,
        hw: runLen * CELL_SIZE * 0.5,
        hd: CELL_SIZE * 0.5,
        kind: 'wall',
      });
    }
  }

  // ============================================================================
  // PILLARS, CELL BARS, STAIRS, DOORS, KEY PEDESTAL, CHESTS
  // ============================================================================

  for (const p of pillarPositions) {
    const wpos = gridToWorld(p.gx, p.gz);
    const pillar = createPillar(materials);
    pillar.position.set(wpos.x, 0, wpos.z);
    group.add(pillar);
    colliders.push({
      x: wpos.x,
      z: wpos.z,
      hw: 0.48,
      hd: 0.48,
      kind: 'pillar',
    });
  }

  for (const cb of cellBarPlacements) {
    const wpos = gridToWorld(cb.gx, cb.gz);
    const bars = createCellBars(materials, cb.orientation);
    bars.position.set(wpos.x, 0, wpos.z);
    group.add(bars);
  }

  // Descending stone stairs
  const stairsBuild = createStairs(materials);
  stairsBuild.group.position.set(stairsPos.x, 0, stairsPos.z);
  group.add(stairsBuild.group);

  // Doors (including lockedDoor)
  const doors = [];
  const animatedDoors = [];
  let lockedDoor = null;

  for (const ds of doorSpecs) {
    const wpos = gridToWorld(ds.gx, ds.gz);
    const built = createDoor(materials, { locked: ds.locked, orientation: ds.orientation });
    built.group.position.set(wpos.x, 0, wpos.z);
    group.add(built.group);

    const doorObj = {
      gx: ds.gx,
      gz: ds.gz,
      x: wpos.x,
      z: wpos.z,
      locked: ds.locked,
      open: false,
      mesh: built.group,
      openDoor() {
        if (this.locked) return false;
        if (this.open) return true;
        this.open = true;
        walkable[this.gz][this.gx] = true;
        return true;
      },
    };

    if (ds.locked) {
      doorObj.unlock = function unlock() {
        if (this.open && !this.locked) return;
        this.locked = false;
        this.open = true;
        walkable[this.gz][this.gx] = true;
        if (built.lockGlowMesh) {
          built.lockGlowMesh.visible = false;
        }
      };
      lockedDoor = doorObj;
    }

    doors.push(doorObj);
    animatedDoors.push({
      doorObj,
      pivot: built.pivot,
      openAngle: built.openAngle,
      currentAngle: 0,
    });

    colliders.push({
      x: wpos.x,
      z: wpos.z,
      hw: ds.orientation === 'ns' ? 0.94 : 0.24,
      hd: ds.orientation === 'ns' ? 0.24 : 0.94,
      kind: 'door',
      doorRef: doorObj,
    });
  }

  // Carved stone archway lintels/frames over open 1-tile room entrances flanked by walls (no wooden door)
  const archwayPlaced = new Set(doorSpecs.map((d) => keyStr(d.gx, d.gz)));
  let archCount = 0;
  for (let gz = 2; gz < height - 2 && archCount < 7; gz++) {
    for (let gx = 2; gx < width - 2 && archCount < 7; gx++) {
      if (grid[gz][gx] !== TILE.FLOOR || roomMap[gz][gx] !== -1) continue;
      if (archwayPlaced.has(keyStr(gx, gz))) continue;

      const nWall = grid[gz - 1][gx] === TILE.WALL;
      const sWall = grid[gz + 1][gx] === TILE.WALL;
      const wWall = grid[gz][gx - 1] === TILE.WALL;
      const eWall = grid[gz][gx + 1] === TILE.WALL;
      const nFloor = isInteriorTile(grid[gz - 1][gx]);
      const sFloor = isInteriorTile(grid[gz + 1][gx]);
      const wFloor = isInteriorTile(grid[gz][gx - 1]);
      const eFloor = isInteriorTile(grid[gz][gx + 1]);

      let archOrient = null;
      if (wWall && eWall && nFloor && sFloor) {
        if ((roomMap[gz - 1][gx] >= 0) !== (roomMap[gz + 1][gx] >= 0)) archOrient = 'ns';
      } else if (nWall && sWall && wFloor && eFloor) {
        if ((roomMap[gz][gx - 1] >= 0) !== (roomMap[gz][gx + 1] >= 0)) archOrient = 'ew';
      }
      if (!archOrient) continue;

      const awPos = gridToWorld(gx, gz);
      const arch = createArchway(materials, archOrient);
      arch.position.set(awPos.x, 0, awPos.z);
      group.add(arch);
      archwayPlaced.add(keyStr(gx, gz));
      archCount++;
    }
  }

  // Golden Key on stone pedestal in keyRoom
  const keyWorld = gridToWorld(keyRoom.cx, keyRoom.cz);
  const keyBuild = createKeyPedestal(materials);
  keyBuild.group.position.set(keyWorld.x, 0, keyWorld.z);
  group.add(keyBuild.group);

  const keyItem = {
    x: keyWorld.x,
    z: keyWorld.z,
    gx: keyRoom.cx,
    gz: keyRoom.cz,
    collected: false,
    mesh: keyBuild.keyMesh,
    light: keyBuild.light,
    glowSprite: keyBuild.glowSprite,
    collect() {
      if (this.collected) return;
      this.collected = true;
      this.mesh.visible = false;
      if (this.glowSprite) {
        this.glowSprite.visible = false;
      }
      if (this.light) {
        this.light.intensity = 0;
        this.light.visible = false;
      }
    },
  };

  // Flickering tiny floor wax candles flanking the key pedestal altar & shrines
  const animatedCandles = [];
  const addCandleCluster = (wx, wz) => {
    const built = createFloorCandles(materials, rng);
    built.group.position.set(wx, 0, wz);
    built.group.rotation.y = rng() * Math.PI * 2;
    group.add(built.group);
    animatedCandles.push({
      flames: built.flames,
      glowSprite: built.glowSprite,
      phase: rng() * Math.PI * 2,
    });
  };
  addCandleCluster(keyWorld.x - 0.66, keyWorld.z + 0.56);
  addCandleCluster(keyWorld.x + 0.64, keyWorld.z - 0.58);
  if (runeRoom) {
    const rw = gridToWorld(runeRoom.cx, runeRoom.cz);
    addCandleCluster(rw.x - 1.55, rw.z - 1.55);
    addCandleCluster(rw.x + 1.55, rw.z - 1.55);
  }
  addCandleCluster(stairsPos.x - 1.18, stairsPos.z + 1.12);

  // Treasure Chests (3 to 4 per level, tucked cleanly along room walls)
  const chests = [];
  const animatedChests = [];
  const chestRoomCandidates = rooms.filter(
    (r) => r.type !== 'start' && r.type !== 'stairs'
  );
  const propOccupied = new Set(reserved);

  const solidPropTiles = new Set(pillarPositions.map((p) => keyStr(p.gx, p.gz)));
  const doorCoordSet = new Set(doors.filter((d) => !d.locked).map((d) => keyStr(d.gx, d.gz)));
  const requiredReachTargets = [
    keyStr(keyRoom.cx, keyRoom.cz),
    ...rooms.filter((r) => r.type !== 'stairs').map((r) => keyStr(r.cx, r.cz)),
  ];
  // Include at least one walkable neighbor of the locked door
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = lockedDoor.gx + dx;
    const nz = lockedDoor.gz + dz;
    if (nx >= 0 && nz >= 0 && nx < width && nz < height && walkable[nz][nx] && roomMap[nz][nx] !== stairsRoom.id) {
      requiredReachTargets.push(keyStr(nx, nz));
      break;
    }
  }
  const keepsConnectivity = (blockGx, blockGz) => {
    const blockKey = keyStr(blockGx, blockGz);
    if (blockKey === keyStr(spawnGx, spawnGz)) return false;
    const visited = new Set([keyStr(spawnGx, spawnGz)]);
    const queue = [[spawnGx, spawnGz]];
    while (queue.length > 0) {
      const [cx, cz] = queue.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
        const k = keyStr(nx, nz);
        if (k === blockKey || visited.has(k) || solidPropTiles.has(k)) continue;
        if (!walkable[nz][nx] && !doorCoordSet.has(k)) continue;
        visited.add(k);
        queue.push([nx, nz]);
      }
    }
    for (const target of requiredReachTargets) {
      if (!visited.has(target)) return false;
    }
    return true;
  };

  for (const room of chestRoomCandidates) {
    if (chests.length >= 4) break;
    // Prefer placing chest against the North back wall of the room so it faces the camera (+Z)!
    const chestSpots = [];
    for (let gx = room.gx; gx < room.gx + room.gw; gx++) {
      const gz = room.gz;
      if (
        grid[gz][gx] === TILE.FLOOR &&
        walkable[gz][gx] &&
        !propOccupied.has(keyStr(gx, gz)) &&
        gz > 0 &&
        grid[gz - 1][gx] === TILE.WALL &&
        keepsConnectivity(gx, gz)
      ) {
        chestSpots.push({ gx, gz, rotY: 0 });
      }
    }
    if (chestSpots.length === 0) {
      for (let gz = room.gz; gz < room.gz + room.gh; gz++) {
        const gx = room.gx;
        if (
          grid[gz][gx] === TILE.FLOOR &&
          walkable[gz][gx] &&
          !propOccupied.has(keyStr(gx, gz)) &&
          gx > 0 &&
          grid[gz][gx - 1] === TILE.WALL &&
          keepsConnectivity(gx, gz)
        ) {
          chestSpots.push({ gx, gz, rotY: Math.PI * 0.5 });
        }
      }
    }

    if (chestSpots.length === 0) continue;
    const spot = chestSpots[Math.floor(rng() * chestSpots.length)];
    const wpos = gridToWorld(spot.gx, spot.gz);
    // Shift slightly toward back wall for clean walkway clearance
    const offsetX = spot.rotY === 0 ? 0 : -0.34;
    const offsetZ = spot.rotY === 0 ? -0.34 : 0;
    const cx = wpos.x + offsetX;
    const cz = wpos.z + offsetZ;

    const hasPotion = chests.length === 0 || rng() < 0.45;
    const gold = 15 + Math.floor(rng() * 26) + depth * 5;
    const built = createChest(materials, { hasPotion });
    built.group.position.set(cx, 0, cz);
    built.group.rotation.y = spot.rotY;
    group.add(built.group);

    const chestObj = {
      id: chests.length,
      gx: spot.gx,
      gz: spot.gz,
      x: cx,
      z: cz,
      opened: false,
      hasPotion,
      gold,
      mesh: built.group,
      open() {
        if (this.opened) return;
        this.opened = true;
      },
    };
    chests.push(chestObj);
    animatedChests.push({
      chestObj,
      lidPivot: built.lidPivot,
      glowMesh: built.glowMesh,
      openProgress: 0,
    });
    propOccupied.add(keyStr(spot.gx, spot.gz));
    solidPropTiles.add(keyStr(spot.gx, spot.gz));

    colliders.push({
      x: cx,
      z: cz,
      hw: spot.rotY === 0 ? 0.44 : 0.3,
      hd: spot.rotY === 0 ? 0.3 : 0.44,
      kind: 'prop',
    });
  }

  // ============================================================================
  // SPECIAL ROOM FEATURES & COLD ACCENT POINT LIGHTS (2 COLD LIGHTS)
  // ============================================================================

  const coldLights = [];
  let runeRig = null;
  let moonRig = null;

  if (runeRoom) {
    const rpos = gridToWorld(runeRoom.cx, runeRoom.cz);
    runeRig = createRuneCircle(materials);
    runeRig.group.position.set(rpos.x, 0, rpos.z);
    group.add(runeRig.group);

    const runeLight = new THREE.PointLight(0x3898ff, 2.4, 8.5, 1.6);
    runeLight.position.set(rpos.x, 0.95, rpos.z);
    group.add(runeLight);
    coldLights.push({
      x: rpos.x,
      y: 0.95,
      z: rpos.z,
      color: 0x3898ff,
      baseIntensity: 2.4,
      kind: 'rune',
      light: runeLight,
    });
  }

  if (moonRoom) {
    const mpos = gridToWorld(moonRoom.cx, moonRoom.cz);
    moonRig = createMoonlightGrate(materials);
    moonRig.group.position.set(mpos.x, 0, mpos.z);
    group.add(moonRig.group);

    const moonLight = new THREE.PointLight(0x6ea8f0, 2.2, 8.5, 1.5);
    moonLight.position.set(mpos.x, 2.15, mpos.z);
    group.add(moonLight);
    coldLights.push({
      x: mpos.x,
      y: 2.15,
      z: mpos.z,
      color: 0x6ea8f0,
      baseIntensity: 2.2,
      kind: 'moonlight',
      light: moonLight,
    });
  }

  // ============================================================================
  // ENVIRONMENTAL FIRE LIGHTING: WALL TORCHES, BRAZIERS & 4-LIGHT DYNAMIC POOL
  // ============================================================================

  const torchFlames = [];
  const animatedBanners = [];
  const animatedChains = [];
  const animatedAlcoves = [];
  const fullWallSet = new Set(fullWallTiles.map((w) => keyStr(w.gx, w.gz)));
  const wallDecorUsed = new Set();

  // Mount wall torches, tattered banners, hanging iron chains & recessed skull alcoves on visible interior faces
  const tryMountWallFeature = (wallGx, wallGz, direction, kind) => {
    const k = `${wallGx},${wallGz},${direction}`;
    if (wallDecorUsed.has(k)) return false;
    if (!fullWallSet.has(keyStr(wallGx, wallGz))) return false;
    const faceGx = direction === 'east' ? wallGx + 1 : wallGx;
    const faceGz = direction === 'south' ? wallGz + 1 : wallGz;
    if (faceGx < 0 || faceGx >= width || faceGz < 0 || faceGz >= height) return false;
    if (!isInteriorTile(grid[faceGz][faceGx])) return false;
    if (grid[faceGz][faceGx] === TILE.DOOR || grid[faceGz][faceGx] === TILE.LOCKED_DOOR) return false;

    const wpos = gridToWorld(wallGx, wallGz);
    const mountX = direction === 'east' ? wpos.x + CELL_SIZE * 0.5 : wpos.x;
    const mountZ = direction === 'south' ? wpos.z + CELL_SIZE * 0.5 : wpos.z;

    if (kind === 'torch') {
      const built = createWallTorch(materials, direction);
      built.group.position.set(mountX, 0, mountZ);
      group.add(built.group);

      torchFlames.push({
        x: mountX + built.flameOffset.x,
        y: built.flameOffset.y,
        z: mountZ + built.flameOffset.z,
        baseIntensity: built.baseIntensity,
        flameMesh: built.flameMesh,
        glowSprite: built.glowSprite,
        baseGlowScale: 1.48,
        baseGlowOpacity: 0.30,
        phase: rng() * Math.PI * 2,
      });
    } else if (kind === 'banner') {
      const variant = rng() < 0.55 ? 0 : 1;
      const built = createBanner(materials, direction, variant);
      built.group.position.set(mountX, 0, mountZ);
      group.add(built.group);
      animatedBanners.push({
        clothPivot: built.clothPivot,
        phase: rng() * Math.PI * 2,
      });
    } else if (kind === 'chains') {
      const built = createHangingChains(materials, direction, rng);
      built.group.position.set(mountX, 0, mountZ);
      group.add(built.group);
      for (const cp of built.chainPivots) {
        animatedChains.push(cp);
      }
    } else if (kind === 'alcove') {
      const built = createWallSkullAlcove(materials, direction, rng);
      built.group.position.set(mountX, 0, mountZ);
      group.add(built.group);
      animatedAlcoves.push({
        flame: built.flame,
        glowSprite: built.glowSprite,
        phase: built.phase,
      });
    }

    wallDecorUsed.add(k);
    return true;
  };

  // Warm wall torches in standard/boss/start rooms; leave rune & moonlight rooms cool-lit for warm-vs-cool contrast
  for (const room of rooms) {
    let torchesInRoom = 0;
    const targetTorches =
      room.type === 'boss' || room.type === 'start'
        ? 2
        : room.type === 'rune' || room.type === 'moonlight'
          ? 0
          : 1;

    // North wall row (wallGz = room.gz - 1, facing 'south' into room)
    const northWallGz = room.gz - 1;
    const northCols = [];
    for (let gx = room.gx; gx < room.gx + room.gw; gx++) {
      if (fullWallSet.has(keyStr(gx, northWallGz))) northCols.push(gx);
    }

    // West wall col (wallGx = room.gx - 1, facing 'east' into room)
    const westWallGx = room.gx - 1;
    const westRows = [];
    for (let gz = room.gz; gz < room.gz + room.gh; gz++) {
      if (fullWallSet.has(keyStr(westWallGx, gz))) westRows.push(gz);
    }

    if (northCols.length > 0 && torchesInRoom < targetTorches) {
      const gx = northCols[Math.floor(northCols.length / 2)];
      if (tryMountWallFeature(gx, northWallGz, 'south', 'torch')) torchesInRoom++;
    }
    if (westRows.length > 0 && torchesInRoom < targetTorches) {
      const gz = westRows[Math.floor(westRows.length / 2)];
      if (tryMountWallFeature(westWallGx, gz, 'east', 'torch')) torchesInRoom++;
    }

    // Tattered banners, hanging iron chains & occasional recessed skull alcoves on remaining North/West walls
    const alcoveChance = theme.id === 'ossuary' ? 0.34 : 0.22;
    if (northCols.length >= 3) {
      for (const gx of [northCols[0], northCols[northCols.length - 1]]) {
        const roll = rng();
        if (room.type === 'cell' && roll < 0.85) {
          tryMountWallFeature(gx, northWallGz, 'south', 'chains');
        } else if (roll < alcoveChance && animatedAlcoves.length < 5) {
          tryMountWallFeature(gx, northWallGz, 'south', 'alcove');
        } else if (roll < alcoveChance + 0.38) {
          tryMountWallFeature(gx, northWallGz, 'south', 'banner');
        } else if (roll < alcoveChance + 0.68) {
          tryMountWallFeature(gx, northWallGz, 'south', 'chains');
        }
      }
    }
    if (westRows.length >= 3) {
      const gz = westRows[0];
      const roll = rng();
      if ((room.type === 'cell' || room.type === 'boss') && roll < 0.72) {
        tryMountWallFeature(westWallGx, gz, 'east', 'chains');
      } else if (roll < alcoveChance && animatedAlcoves.length < 5) {
        tryMountWallFeature(westWallGx, gz, 'east', 'alcove');
      } else if (roll < alcoveChance + 0.36) {
        tryMountWallFeature(westWallGx, gz, 'east', 'banner');
      } else if (roll < alcoveChance + 0.64) {
        tryMountWallFeature(westWallGx, gz, 'east', 'chains');
      }
    }

    // Ensure at least 1 skull alcove on an unused full-height wall in ossuary/key/boss/normal rooms if available
    if (animatedAlcoves.length < 5 && (theme.id === 'ossuary' || rng() < 0.45)) {
      let alcovePlaced = false;
      for (const gx of northCols) {
        if (tryMountWallFeature(gx, northWallGz, 'south', 'alcove')) {
          alcovePlaced = true;
          break;
        }
      }
      if (!alcovePlaced) {
        for (const gz of westRows) {
          if (tryMountWallFeature(westWallGx, gz, 'east', 'alcove')) break;
        }
      }
    }

    // Corner cobwebs in interior NW corners where full-height North & West walls meet
    const nwGx = room.gx;
    const nwGz = room.gz;
    if (
      fullWallSet.has(keyStr(nwGx, nwGz - 1)) &&
      fullWallSet.has(keyStr(nwGx - 1, nwGz)) &&
      rng() < 0.72
    ) {
      const cwPos = gridToWorld(nwGx, nwGz);
      const cobweb = createCobweb(materials);
      cobweb.position.set(cwPos.x - CELL_SIZE * 0.5, 0, cwPos.z - CELL_SIZE * 0.5);
      group.add(cobweb);
    }
  }

  // Extra wall torches along corridors for atmospheric warm firelight trails
  for (let gz = 2; gz < height - 2; gz++) {
    for (let gx = 2; gx < width - 2; gx++) {
      if (roomMap[gz][gx] !== -1 || grid[gz][gx] !== TILE.FLOOR) continue;
      const wpos = gridToWorld(gx, gz);
      const nearExistingTorch = torchFlames.some((t) => Math.hypot(t.x - wpos.x, t.z - wpos.z) < 7.5);
      if (nearExistingTorch) continue;
      if (fullWallSet.has(keyStr(gx, gz - 1))) {
        tryMountWallFeature(gx, gz - 1, 'south', 'torch');
      } else if (fullWallSet.has(keyStr(gx - 1, gz))) {
        tryMountWallFeature(gx - 1, gz, 'east', 'torch');
      }
    }
  }

  // Standing stone/iron braziers in key focal rooms (start, boss, stairs, normal)
  const brazierRooms = [startRoom, stairsRoom];
  if (bossRoom) brazierRooms.push(bossRoom);
  for (const r of rooms) {
    if (r.type === 'normal' && rng() < 0.65) brazierRooms.push(r);
  }

  // Helper: never place a solid prop (brazier/barrel/crate) on a room perimeter tile that fronts a corridor exit or door!
  const isRoomExitTile = (gx, gz) => {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of dirs) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
      const t = grid[nz][nx];
      if (t === TILE.DOOR || t === TILE.LOCKED_DOOR) return true;
      if (roomMap[nz][nx] === -1 && isInteriorTile(t)) return true;
    }
    return false;
  };

  for (const room of brazierRooms) {
    const spots = [
      [room.gx, room.gz],
      [room.gx + room.gw - 1, room.gz],
      [room.gx, room.gz + room.gh - 1],
    ];
    let placed = 0;
    const maxInRoom = room.type === 'boss' ? 2 : 1;
    for (const [bx, bz] of spots) {
      if (placed >= maxInRoom) break;
      if (propOccupied.has(keyStr(bx, bz))) continue;
      if (grid[bz][bx] !== TILE.FLOOR || !walkable[bz][bx]) continue;
      if (isRoomExitTile(bx, bz)) continue;
      if (!keepsConnectivity(bx, bz)) continue;

      const wpos = gridToWorld(bx, bz);
      const built = createBrazier(materials);
      built.group.position.set(wpos.x, 0, wpos.z);
      group.add(built.group);

      torchFlames.push({
        x: wpos.x + built.flameOffset.x,
        y: built.flameOffset.y,
        z: wpos.z + built.flameOffset.z,
        baseIntensity: built.baseIntensity,
        flameMesh: built.flameMesh,
        glowSprite: built.glowSprite,
        baseGlowScale: 2.15,
        baseGlowOpacity: 0.34,
        phase: rng() * Math.PI * 2,
      });

      propOccupied.add(keyStr(bx, bz));
      solidPropTiles.add(keyStr(bx, bz));
      colliders.push({
        x: wpos.x,
        z: wpos.z,
        hw: 0.42,
        hd: 0.42,
        kind: 'prop',
      });
      placed++;
    }
  }

  // Pool of 4 warm flickering PointLights dynamically tracking the 4 nearest torchFlames to playerPos
  const WARM_POOL_SIZE = 4;
  const warmPool = [];
  for (let i = 0; i < WARM_POOL_SIZE; i++) {
    const light = new THREE.PointLight(0xff8c30, 0, 14.5, 2);
    light.castShadow = false;
    group.add(light);
    warmPool.push({
      light,
      assignedTorchIndex: -1,
    });
  }

  // ============================================================================
  // ROOM & EDGE PROPS: BARRELS, CRATES, RUBBLE, BONES/SKULLS, REFLECTIVE PUDDLES
  // ============================================================================

  // Put bones/skulls inside the prison cell alcove behind CELL_BARS
  if (cellRoom && cellBarPlacements.length > 0) {
    for (let gx = cellRoom.gx; gx < cellRoom.gx + cellRoom.gw; gx++) {
      const gz = cellRoom.gz;
      const wpos = gridToWorld(gx, gz);
      if (rng() < 0.78) {
        const bones = createBonesCluster(materials, rng);
        bones.position.set(wpos.x, 0, wpos.z);
        group.add(bones);
      } else {
        const rubble = createRubblePile(materials, rng);
        rubble.position.set(wpos.x, 0, wpos.z);
        group.add(rubble);
      }
    }
  }

  const animatedPuddles = [];
  const animatedEmbers = [];
  const registerPuddle = (puddle, wx, wz, roomType = 'corridor') => {
    const glintMesh = puddle.userData && puddle.userData.glintMesh ? puddle.userData.glintMesh : null;
    const glintCoreMesh = puddle.userData && puddle.userData.glintCoreMesh ? puddle.userData.glintCoreMesh : null;
    let nearestTorchIdx = -1;
    let nearestTorchDist = Infinity;
    for (let i = 0; i < torchFlames.length; i++) {
      const d = Math.hypot(torchFlames[i].x - wx, torchFlames[i].z - wz);
      if (d < nearestTorchDist) {
        nearestTorchDist = d;
        nearestTorchIdx = i;
      }
    }
    const isCoolRoom = roomType === 'moonlight' || roomType === 'rune';
    const glintHex =
      isCoolRoom && nearestTorchDist > 5.5
        ? roomType === 'rune'
          ? 0x54c2ff
          : 0x8cc8ff
        : theme.id === 'ossuary'
          ? 0xff8626
          : 0xffa64a;
    if (glintMesh) {
      glintMesh.material.color.setHex(glintHex);
    }
    if (glintCoreMesh) {
      glintCoreMesh.material.color.setHex(
        isCoolRoom && nearestTorchDist > 5.5 ? 0xd0ecff : 0xffd27a
      );
    }
    animatedPuddles.push({
      x: wx,
      z: wz,
      glintMesh,
      glintCoreMesh,
      nearestTorchIdx,
      nearestTorchDist,
      isCoolRoom,
      phase: rng() * Math.PI * 2,
    });
  };

  for (const room of rooms) {
    // Collect perimeter edge tiles inside the room that are safe for edge props
    const edgeTiles = [];
    for (let gz = room.gz; gz < room.gz + room.gh; gz++) {
      for (let gx = room.gx; gx < room.gx + room.gw; gx++) {
        const isEdge =
          gx === room.gx ||
          gx === room.gx + room.gw - 1 ||
          gz === room.gz ||
          gz === room.gz + room.gh - 1;
        if (!isEdge) continue;
        if (propOccupied.has(keyStr(gx, gz))) continue;
        if (grid[gz][gx] !== TILE.FLOOR || !walkable[gz][gx]) continue;
        if (isRoomExitTile(gx, gz)) continue;
        edgeTiles.push({ gx, gz });
      }
    }

    // Shuffle edgeTiles
    for (let i = edgeTiles.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [edgeTiles[i], edgeTiles[j]] = [edgeTiles[j], edgeTiles[i]];
    }

    const solidPropBudget = room.type === 'stairs' ? 1 : room.type === 'start' ? 2 : 3;
    let solidPlaced = 0;

    for (const et of edgeTiles) {
      const wpos = gridToWorld(et.gx, et.gz);
      // Push props slightly toward the nearest wall edge so corridors/rooms stay spacious
      let offX = 0;
      let offZ = 0;
      if (et.gx === room.gx) offX = -0.35;
      else if (et.gx === room.gx + room.gw - 1) offX = 0.35;
      if (et.gz === room.gz) offZ = -0.35;
      else if (et.gz === room.gz + room.gh - 1) offZ = 0.35;

      const roll = rng();
      if (solidPlaced < solidPropBudget && roll < 0.45 && keepsConnectivity(et.gx, et.gz)) {
        const px = wpos.x + offX;
        const pz = wpos.z + offZ;
        if (rng() < 0.52) {
          const barrel = createBarrel(materials, 0.92 + rng() * 0.18);
          barrel.position.set(px, 0, pz);
          group.add(barrel);
          colliders.push({ x: px, z: pz, hw: 0.34, hd: 0.34, kind: 'prop' });
        } else {
          const crate = createCrate(materials, 0.88 + rng() * 0.2);
          crate.position.set(px, 0, pz);
          crate.rotation.y = (rng() - 0.5) * 0.28;
          group.add(crate);
          colliders.push({ x: px, z: pz, hw: 0.38, hd: 0.38, kind: 'prop' });
        }
        propOccupied.add(keyStr(et.gx, et.gz));
        solidPropTiles.add(keyStr(et.gx, et.gz));
        solidPlaced++;
      } else if (roll < 0.72) {
        // Non-blocking decorative rubble pile
        const rubble = createRubblePile(materials, rng);
        rubble.position.set(wpos.x + offX * 0.8, 0, wpos.z + offZ * 0.8);
        group.add(rubble);
      } else if (roll < 0.88) {
        // Non-blocking scattered bones & skulls
        const bones = createBonesCluster(materials, rng);
        bones.position.set(wpos.x + offX * 0.5, 0, wpos.z + offZ * 0.5);
        group.add(bones);
      }
    }

    // Place reflective animated puddles on flagstones near firelight/moonlight (scaled by theme)
    const basePuddles = room.type === 'boss' || room.type === 'moonlight' ? 2 : 1;
    const puddleCount = Math.max(1, Math.round(basePuddles * theme.puddleMultiplier));
    for (let p = 0; p < puddleCount; p++) {
      const pgx = room.gx + Math.floor(rng() * room.gw);
      const pgz = room.gz + Math.floor(rng() * room.gh);
      if (grid[pgz][pgx] !== TILE.FLOOR) continue;
      if (runeRoom && room.id === runeRoom.id && Math.hypot(pgx - runeRoom.cx, pgz - runeRoom.cz) < 1.8) {
        continue;
      }
      const pw = gridToWorld(pgx, pgz);
      const wx = pw.x + (rng() - 0.5) * 0.4;
      const wz = pw.z + (rng() - 0.5) * 0.4;
      const puddle = createPuddle(
        materials,
        0.65 + rng() * 0.55,
        0.55 + rng() * 0.45,
        rng() * Math.PI * 2
      );
      puddle.position.set(wx, 0.018, wz);
      group.add(puddle);
      registerPuddle(puddle, wx, wz, room.type);
    }

    // Subtle cracked glowing floor ember grates/fissures in Depth 3+ Ossuary rooms (walkable, zero collider)
    if (depth >= 3 && theme.id === 'ossuary' && room.type !== 'rune' && room.type !== 'moonlight') {
      const fissureCount = room.type === 'boss' ? 2 : 1;
      for (let f = 0; f < fissureCount; f++) {
        for (let tries = 0; tries < 8; tries++) {
          const fgx = room.gx + Math.floor(rng() * room.gw);
          const fgz = room.gz + Math.floor(rng() * room.gh);
          if (grid[fgz][fgx] !== TILE.FLOOR || !walkable[fgz][fgx]) continue;
          if (fgx === stairsGx && fgz === stairsGz) continue;
          if (fgx === keyRoom.cx && fgz === keyRoom.cz) continue;
          if (fgx === spawnGx && fgz === spawnGz) continue;
          const fw = gridToWorld(fgx, fgz);
          const built = createEmberFissure(materials, rng);
          built.group.position.set(fw.x + (rng() - 0.5) * 0.25, 0, fw.z + (rng() - 0.5) * 0.25);
          group.add(built.group);
          animatedEmbers.push({
            fissureMat: built.fissureMat,
            glowMesh: built.glowMesh,
            phase: built.phase,
          });
          break;
        }
      }
    }
  }

  // A few puddles in corridors too so torchlight catches wet stone trails
  let corridorPuddles = 0;
  const maxCorridorPuddles = Math.round(6 * theme.puddleMultiplier);
  for (let gz = 2; gz < height - 2 && corridorPuddles < maxCorridorPuddles; gz++) {
    for (let gx = 2; gx < width - 2 && corridorPuddles < maxCorridorPuddles; gx++) {
      if (roomMap[gz][gx] !== -1 || grid[gz][gx] !== TILE.FLOOR) continue;
      if (rng() < 0.08 * theme.puddleMultiplier) {
        const pw = gridToWorld(gx, gz);
        const puddle = createPuddle(materials, 0.58 + rng() * 0.35, 0.48 + rng() * 0.3, rng() * Math.PI);
        puddle.position.set(pw.x, 0.018, pw.z);
        group.add(puddle);
        registerPuddle(puddle, pw.x, pw.z, 'corridor');
        corridorPuddles++;
      }
    }
  }

  // ============================================================================
  // TRAPS: SPIKE PLATES & SWINGING PENDULUM BLADES
  // ============================================================================

  const traps = [];
  const trapAnimData = [];
  const trapTiles = new Set();

  const canPlaceTrap = (gx, gz) => {
    if (grid[gz][gx] !== TILE.FLOOR || !walkable[gz][gx]) return false;
    if (propOccupied.has(keyStr(gx, gz)) || trapTiles.has(keyStr(gx, gz))) return false;
    const wpos = gridToWorld(gx, gz);
    // Keep traps comfortably away from player spawn
    if (Math.hypot(wpos.x - spawnPos.x, wpos.z - spawnPos.z) < 5.5) return false;
    // Don't overlap any existing collider
    for (const c of colliders) {
      if (Math.abs(wpos.x - c.x) < c.hw + 0.6 && Math.abs(wpos.z - c.z) < c.hd + 0.6) {
        return false;
      }
    }
    // Keep traps spaced out
    for (const t of traps) {
      if (Math.hypot(t.x - wpos.x, t.z - wpos.z) < 4.5) return false;
    }
    return true;
  };

  // Place 2-3 swinging pendulum blades in corridors
  const corridorCandidates = [];
  for (let gz = 2; gz < height - 2; gz++) {
    for (let gx = 2; gx < width - 2; gx++) {
      if (roomMap[gz][gx] !== -1) continue;
      if (!canPlaceTrap(gx, gz)) continue;
      // Determine corridor axis
      const nsOpen = grid[gz - 1][gx] === TILE.FLOOR && grid[gz + 1][gx] === TILE.FLOOR;
      const ewOpen = grid[gz][gx - 1] === TILE.FLOOR && grid[gz][gx + 1] === TILE.FLOOR;
      if (nsOpen && !ewOpen) {
        corridorCandidates.push({ gx, gz, orientation: 'ew' });
      } else if (ewOpen && !nsOpen) {
        corridorCandidates.push({ gx, gz, orientation: 'ns' });
      } else if (nsOpen || ewOpen) {
        corridorCandidates.push({ gx, gz, orientation: nsOpen ? 'ew' : 'ns' });
      }
    }
  }

  for (let i = corridorCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [corridorCandidates[i], corridorCandidates[j]] = [corridorCandidates[j], corridorCandidates[i]];
  }

  let bladesPlaced = 0;
  const maxBlades = 2 + Math.min(2, Math.floor(depth / 2));
  for (const cand of corridorCandidates) {
    if (bladesPlaced >= maxBlades) break;
    if (!canPlaceTrap(cand.gx, cand.gz)) continue;

    const wpos = gridToWorld(cand.gx, cand.gz);
    const phaseOffset = rng() * Math.PI * 2;
    const built = createPendulumTrap(materials, cand.orientation, phaseOffset);
    built.group.position.set(wpos.x, 0, wpos.z);
    group.add(built.group);

    const trapObj = {
      type: 'blade',
      gx: cand.gx,
      gz: cand.gz,
      x: wpos.x,
      z: wpos.z,
      radius: 0.72,
      active: false,
      damage: 1,
      mesh: built.group,
    };
    traps.push(trapObj);
    trapAnimData.push({ trapObj, kind: 'blade', armPivot: built.armPivot, phaseOffset });
    trapTiles.add(keyStr(cand.gx, cand.gz));
    bladesPlaced++;
  }

  // Place 4-6 spike plate traps across rooms and corridors
  const spikeCandidates = [];
  for (let gz = 2; gz < height - 2; gz++) {
    for (let gx = 2; gx < width - 2; gx++) {
      const rid = roomMap[gz][gx];
      if (rid === startRoom.id || rid === stairsRoom.id) continue;
      if (canPlaceTrap(gx, gz)) {
        spikeCandidates.push({ gx, gz });
      }
    }
  }
  for (let i = spikeCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [spikeCandidates[i], spikeCandidates[j]] = [spikeCandidates[j], spikeCandidates[i]];
  }

  let spikesPlaced = 0;
  const maxSpikes = 4 + Math.min(3, Math.floor(depth / 2));
  for (const cand of spikeCandidates) {
    if (spikesPlaced >= maxSpikes) break;
    if (!canPlaceTrap(cand.gx, cand.gz)) continue;

    const wpos = gridToWorld(cand.gx, cand.gz);
    const phaseOffset = rng() * 3.2;
    const built = createSpikeTrap(materials, phaseOffset);
    built.group.position.set(wpos.x, 0, wpos.z);
    group.add(built.group);

    const trapObj = {
      type: 'spikes',
      gx: cand.gx,
      gz: cand.gz,
      x: wpos.x,
      z: wpos.z,
      radius: 0.72,
      active: false,
      damage: 1,
      mesh: built.group,
    };
    traps.push(trapObj);
    trapAnimData.push({
      trapObj,
      kind: 'spikes',
      spikesGroup: built.spikesGroup,
      warningRing: built.warningRing,
      phaseOffset,
    });
    trapTiles.add(keyStr(cand.gx, cand.gz));
    spikesPlaced++;
  }

  // ============================================================================
  // DENSE ENEMY SPAWNS (20-28 ENEMIES + START EDGE ENEMIES + BOSS EVERY 3RD LVL)
  // ============================================================================

  const enemySpawns = [];

  const isSafeEnemyTile = (gx, gz, minDistFromSpawn = 4.2, minEnemySpacing = 1.6) => {
    if (gx < 1 || gx >= width - 1 || gz < 1 || gz >= height - 1) return false;
    if (!walkable[gz][gx]) return false;
    const t = grid[gz][gx];
    if (t !== TILE.FLOOR && t !== TILE.GRATE) return false;
    if (trapTiles.has(keyStr(gx, gz))) return false;
    if (gx === spawnGx && gz === spawnGz) return false;
    if (gx === stairsGx && gz === stairsGz) return false;
    if (gx === keyRoom.cx && gz === keyRoom.cz) return false;

    const wpos = gridToWorld(gx, gz);
    if (Math.hypot(wpos.x - spawnPos.x, wpos.z - spawnPos.z) < minDistFromSpawn) return false;

    // Must not overlap any collider (including props, pillars, walls, doors)
    for (const c of colliders) {
      if (Math.abs(wpos.x - c.x) < c.hw + 0.56 && Math.abs(wpos.z - c.z) < c.hd + 0.56) {
        return false;
      }
    }

    // Spacing from already-placed enemies
    for (const e of enemySpawns) {
      if (Math.hypot(e.x - wpos.x, e.z - wpos.z) < minEnemySpacing) return false;
    }

    return true;
  };

  const pickEnemyType = (roomType) => {
    const r = rng();
    if (roomType === 'rune' || roomType === 'moonlight') {
      return r < 0.55 ? 'skeleton' : r < 0.82 ? 'slime' : 'rat';
    }
    if (roomType === 'cell') {
      return r < 0.5 ? 'rat' : r < 0.85 ? 'skeleton' : 'slime';
    }
    return r < 0.42 ? 'skeleton' : r < 0.72 ? 'rat' : 'slime';
  };

  const addEnemy = (gx, gz, type, roomId) => {
    const wpos = gridToWorld(gx, gz);
    enemySpawns.push({
      x: wpos.x,
      z: wpos.z,
      gx,
      gz,
      type,
      roomId,
    });
  };

  // 1. Put 1-2 enemies right near the start room exit/edge (4.2-6.5 units from spawn) so combat starts within 1-2 seconds!
  const nearStartCandidates = [];
  for (let gz = 1; gz < height - 1; gz++) {
    for (let gx = 1; gx < width - 1; gx++) {
      if (!isSafeEnemyTile(gx, gz, 4.1, 1.5)) continue;
      const wpos = gridToWorld(gx, gz);
      const dist = Math.hypot(wpos.x - spawnPos.x, wpos.z - spawnPos.z);
      if (dist >= 4.2 && dist <= 6.8) {
        nearStartCandidates.push({ gx, gz, dist, roomId: roomMap[gz][gx] });
      }
    }
  }
  nearStartCandidates.sort((a, b) => Math.abs(a.dist - 5.2) - Math.abs(b.dist - 5.2));

  let startGuards = 0;
  for (const cand of nearStartCandidates) {
    if (startGuards >= 2) break;
    if (!isSafeEnemyTile(cand.gx, cand.gz, 4.1, 1.8)) continue;
    addEnemy(cand.gx, cand.gz, startGuards === 0 ? 'rat' : 'skeleton', cand.roomId);
    startGuards++;
  }

  // 2. Boss spawn on every 3rd depth (depth >= 3 && depth % 3 === 0)
  if (isBossLevel) {
    const arena = bossRoom || rooms.find((r) => r.type !== 'start' && r.type !== 'stairs' && r.type !== 'key') || rooms[1];
    let bossPlaced = false;
    // Try center of boss arena first, then spiral outward
    for (let rad = 0; rad <= 3 && !bossPlaced; rad++) {
      for (let dz = -rad; dz <= rad && !bossPlaced; dz++) {
        for (let dx = -rad; dx <= rad && !bossPlaced; dx++) {
          const gx = arena.cx + dx;
          const gz = arena.cz + dz;
          if (!pointInRoom(gx, gz, arena, 0)) continue;
          if (isSafeEnemyTile(gx, gz, 5.0, 1.8)) {
            addEnemy(gx, gz, 'boss', arena.id);
            bossPlaced = true;
          }
        }
      }
    }
  }

  // 3. Populate EVERY room (2-4 enemies per room, 1-2 in stairs room)
  for (const room of rooms) {
    if (room.type === 'start') continue;
    const candidates = [];
    for (let gz = room.gz; gz < room.gz + room.gh; gz++) {
      for (let gx = room.gx; gx < room.gx + room.gw; gx++) {
        if (isSafeEnemyTile(gx, gz, 4.2, 1.6)) {
          candidates.push({ gx, gz });
        }
      }
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }

    const desired =
      room.type === 'stairs'
        ? 2
        : room.type === 'boss'
          ? 3
          : room.type === 'key'
            ? 3
            : 2 + Math.floor(rng() * 2);

    let count = 0;
    for (const c of candidates) {
      if (count >= desired) break;
      if (!isSafeEnemyTile(c.gx, c.gz, 4.2, 1.7)) continue;
      addEnemy(c.gx, c.gz, pickEnemyType(room.type), room.id);
      count++;
    }
  }

  // 4. Populate MOST corridors to reach 20-28 total enemies (excluding boss)
  const targetNonBoss = clamp(22 + Math.min(6, depth - 1), 20, 28);
  const corridorSpawnTiles = [];
  for (let gz = 2; gz < height - 2; gz++) {
    for (let gx = 2; gx < width - 2; gx++) {
      if (roomMap[gz][gx] !== -1) continue;
      if (isSafeEnemyTile(gx, gz, 4.8, 1.8)) {
        corridorSpawnTiles.push({ gx, gz });
      }
    }
  }
  for (let i = corridorSpawnTiles.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [corridorSpawnTiles[i], corridorSpawnTiles[j]] = [corridorSpawnTiles[j], corridorSpawnTiles[i]];
  }

  const nonBossCount = () => enemySpawns.filter((e) => e.type !== 'boss').length;

  for (const ct of corridorSpawnTiles) {
    if (nonBossCount() >= targetNonBoss) break;
    if (!isSafeEnemyTile(ct.gx, ct.gz, 4.8, 2.3)) continue;
    addEnemy(ct.gx, ct.gz, pickEnemyType('corridor'), -1);
  }

  // If still below 20 (e.g., compact layout), add extra spawns in spacious rooms
  if (nonBossCount() < 20) {
    const extraTiles = [];
    for (let gz = 2; gz < height - 2; gz++) {
      for (let gx = 2; gx < width - 2; gx++) {
        if (isSafeEnemyTile(gx, gz, 4.5, 1.6)) {
          extraTiles.push({ gx, gz, roomId: roomMap[gz][gx] });
        }
      }
    }
    for (let i = extraTiles.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [extraTiles[i], extraTiles[j]] = [extraTiles[j], extraTiles[i]];
    }
    for (const et of extraTiles) {
      if (nonBossCount() >= 22) break;
      if (!isSafeEnemyTile(et.gx, et.gz, 4.5, 1.6)) continue;
      addEnemy(et.gx, et.gz, pickEnemyType('normal'), et.roomId);
    }
  }

  // ============================================================================
  // UPDATE LOOP (LIGHTS POOL, TORCHES, TRAPS, KEY, CHESTS, DOORS, RUNES)
  // ============================================================================

  const warmColorA = new THREE.Color(theme.torchLow);
  const warmColorB = new THREE.Color(theme.torchHigh);
  const tmpLightColor = new THREE.Color();

  // Pre-allocate scratch array for torch distance sorting (zero GC per frame)
  const torchDists = torchFlames.map((_, idx) => ({ idx, distSq: 0 }));

  function animateFlameGroup(flameMesh, t, ph, flicker) {
    flameMesh.scale.set(
      0.94 + (flicker - 1.0) * 0.45,
      0.92 + (flicker - 1.0) * 0.85,
      0.94 + (flicker - 1.0) * 0.45
    );
    flameMesh.rotation.z = Math.sin(t * 5.8 + ph) * 0.07;
    flameMesh.rotation.x = Math.cos(t * 4.9 + ph * 1.3) * 0.06;

    const children = flameMesh.children;
    for (let c = 0; c < children.length; c++) {
      const ch = children[c];
      const ud = ch.userData;
      if (!ud || !ud.flameRole) continue;
      if (ud.flameRole === 'core') {
        const cp = 1.0 + 0.14 * Math.sin(t * 11.2 + ph) + 0.08 * Math.cos(t * 19.3 + ph);
        ch.scale.set(0.95 + (cp - 1.0) * 0.4, cp, 0.95 + (cp - 1.0) * 0.4);
      } else if (ud.flameRole === 'tongue') {
        const tp = ph + (ud.phaseOffset || 0);
        const stretch = 1.0 + 0.24 * Math.sin(t * 8.6 + tp) + 0.12 * Math.sin(t * 17.1 + tp * 1.7);
        const pinch = 1.0 - (stretch - 1.0) * 0.36;
        ch.scale.set(pinch, stretch, pinch);
        ch.rotation.z = (ud.baseRotZ || 0) + Math.sin(t * 7.2 + tp) * 0.15;
        ch.rotation.x = (ud.baseRotX || 0) + Math.cos(t * 6.5 + tp * 1.2) * 0.12;
      }
    }
  }

  function update(dt, time, playerPos) {
    const safeDt = clamp(dt || 0, 0, 0.1);
    const t = typeof time === 'number' ? time : 0;
    const px = playerPos && typeof playerPos.x === 'number' ? playerPos.x : spawnPos.x;
    const pz = playerPos && typeof playerPos.z === 'number' ? playerPos.z : spawnPos.z;

    // 1. Animate all wall torch & brazier layered translucent flames + compute distances to player
    for (let i = 0; i < torchFlames.length; i++) {
      const tf = torchFlames[i];
      const ph = tf.phase;
      const flicker =
        1.0 +
        0.14 * Math.sin(t * 7.4 + ph) +
        0.09 * Math.sin(t * 14.3 + ph * 1.9) +
        0.05 * Math.cos(t * 22.7 + ph * 0.6);

      if (tf.flameMesh) {
        animateFlameGroup(tf.flameMesh, t, ph, flicker);
      }
      if (tf.glowSprite) {
        const gScale = (tf.baseGlowScale || 1.45) * (0.94 + (flicker - 1.0) * 0.42);
        tf.glowSprite.scale.set(gScale, gScale, 1);
        tf.glowSprite.material.opacity = clamp((tf.baseGlowOpacity || 0.30) * (0.86 + (flicker - 1.0) * 0.85), 0.18, 0.40);
      }

      const dx = tf.x - px;
      const dz = tf.z - pz;
      torchDists[i].idx = i;
      torchDists[i].distSq = dx * dx + dz * dz;
    }

    // 2. Update 4 pooled warm PointLights to track the 4 nearest torchFlames smoothly with zero pop
    if (torchDists.length > 0) {
      torchDists.sort((a, b) => a.distSq - b.distSq);
      const activeCount = Math.min(WARM_POOL_SIZE, torchDists.length);
      const desiredSet = new Set();
      for (let i = 0; i < activeCount; i++) {
        desiredSet.add(torchDists[i].idx);
      }

      // Preserve existing slot assignments if still among the 4 closest
      const claimed = new Set();
      for (const slot of warmPool) {
        if (desiredSet.has(slot.assignedTorchIndex)) {
          claimed.add(slot.assignedTorchIndex);
        } else {
          slot.assignedTorchIndex = -1;
        }
      }

      // Assign newly-entered torches to free slots
      for (let i = 0; i < activeCount; i++) {
        const idx = torchDists[i].idx;
        if (claimed.has(idx)) continue;
        const freeSlot = warmPool.find((s) => s.assignedTorchIndex === -1);
        if (freeSlot) {
          freeSlot.assignedTorchIndex = idx;
          claimed.add(idx);
        }
      }

      // Update each pooled light's position, flicker, color warmth & distance-faded intensity
      for (const slot of warmPool) {
        if (slot.assignedTorchIndex < 0) {
          slot.light.intensity = 0;
          continue;
        }
        const tf = torchFlames[slot.assignedTorchIndex];
        const ph = tf.phase;
        const dist = Math.hypot(tf.x - px, tf.z - pz);
        // Smooth radial fade: full brightness inside 11 units, smoothly fades to 0 by 19 units
        const distFade = 1.0 - smoothstep(10.5, 19.0, dist);
        const flicker =
          1.0 +
          0.16 * Math.sin(t * 7.8 + ph) +
          0.09 * Math.sin(t * 15.1 + ph * 2.1) +
          0.06 * Math.cos(t * 24.3 + ph * 0.7);

        slot.light.position.set(
          tf.x + Math.sin(t * 9.5 + ph) * 0.03,
          tf.y + Math.cos(t * 11.2 + ph) * 0.025,
          tf.z + Math.cos(t * 8.7 + ph) * 0.03
        );
        slot.light.intensity = tf.baseIntensity * flicker * distFade;

        const warmth = clamp(0.5 + (flicker - 1.0) * 1.8, 0, 1);
        tmpLightColor.copy(warmColorA).lerp(warmColorB, warmth);
        slot.light.color.copy(tmpLightColor);
      }
    }

    // 3. Animate cold accent lights, rune circle, and moonlight shimmer
    for (const cl of coldLights) {
      if (cl.kind === 'rune') {
        cl.light.intensity = cl.baseIntensity + Math.sin(t * 2.4) * 0.36;
      } else if (cl.kind === 'moonlight') {
        cl.light.intensity = cl.baseIntensity + Math.sin(t * 0.9) * 0.14;
      }
    }
    if (runeRig) {
      runeRig.outerMesh.rotation.z = t * 0.16;
      runeRig.innerMesh.rotation.z = -t * 0.34;
      const pulse = 0.78 + 0.2 * Math.sin(t * 2.4);
      runeRig.outerMesh.material.opacity = pulse;
      runeRig.innerMesh.material.opacity = pulse * 0.85;
      if (runeRig.haloMesh) {
        runeRig.haloMesh.material.opacity = 0.28 + 0.09 * Math.sin(t * 2.4);
      }
      if (runeRig.raisedRingMesh) {
        runeRig.raisedRingMesh.rotation.z = -t * 0.24;
        runeRig.raisedRingMesh.position.y = 0.26 + Math.sin(t * 1.9) * 0.045;
        runeRig.raisedRingMesh.material.opacity = 0.62 + 0.16 * Math.sin(t * 2.4 + 0.6);
      }
      if (runeRig.veilMesh) {
        runeRig.veilMesh.rotation.y = t * 0.18;
        runeRig.veilMesh.material.opacity = 0.11 + 0.045 * Math.sin(t * 2.4);
      }
      if (runeRig.auraSprite) {
        const auraPulse = 0.24 + 0.08 * Math.sin(t * 2.1);
        runeRig.auraSprite.material.opacity = auraPulse;
        const as = 3.8 + 0.28 * Math.sin(t * 2.1);
        runeRig.auraSprite.scale.set(as, as * 0.72, 1);
      }
    }
    if (moonRig) {
      moonRig.shaftMesh.material.opacity = 0.20 + 0.035 * Math.sin(t * 0.9);
      if (moonRig.innerShaftMesh) {
        moonRig.innerShaftMesh.material.opacity = 0.12 + 0.025 * Math.sin(t * 0.9 + 0.8);
      }
      moonRig.poolMesh.material.opacity = 0.84 + 0.1 * Math.sin(t * 0.9);
      if (moonRig.corePoolMesh) {
        moonRig.corePoolMesh.material.opacity = 0.44 + 0.08 * Math.sin(t * 0.9);
      }
      // Slowly drift illuminated dust motes upward & across the volumetric moonlight shaft
      if (moonRig.dustPoints && moonRig.dustPoints.userData.dustMeta) {
        const posAttr = moonRig.dustPoints.geometry.attributes.position;
        const meta = moonRig.dustPoints.userData.dustMeta;
        for (let i = 0; i < meta.length; i++) {
          const dm = meta[i];
          const hFrac = (dm.hFrac + t * dm.speed) % 1.0;
          const y = 0.32 + hFrac * 3.65;
          const tiltOffset = -0.15 * y;
          const swirl = dm.baseAng + t * 0.14 + Math.sin(t * 0.7 + dm.driftPhase) * 0.22;
          const rad = dm.rad * (1.0 - hFrac * 0.22);
          posAttr.setXYZ(
            i,
            Math.cos(swirl) * rad + tiltOffset,
            y,
            Math.sin(swirl) * rad + tiltOffset
          );
        }
        posAttr.needsUpdate = true;
        moonRig.dustPoints.material.opacity = 0.52 + 0.12 * Math.sin(t * 1.3);
      }
    }

    // 4. Animate stairs flanking ember braziers, beacon light & deep stairwell glow
    if (stairsBuild.flameMeshes) {
      for (const sf of stairsBuild.flameMeshes) {
        const sFlicker =
          1.0 +
          0.14 * Math.sin(t * 7.6 + sf.phase) +
          0.08 * Math.sin(t * 14.9 + sf.phase * 1.7);
        animateFlameGroup(sf.mesh, t, sf.phase, sFlicker);
        if (sf.glowSprite) {
          const sg = 1.05 * (0.94 + (sFlicker - 1.0) * 0.4);
          sf.glowSprite.scale.set(sg, sg, 1);
          sf.glowSprite.material.opacity = clamp(0.27 * (0.88 + (sFlicker - 1.0) * 0.7), 0.18, 0.35);
        }
      }
    }
    if (stairsBuild.light) {
      stairsBuild.light.intensity = 2.15 + 0.28 * Math.sin(t * 6.8) + 0.14 * Math.sin(t * 14.1);
    }
    if (stairsBuild.glowMesh) {
      stairsBuild.glowMesh.material.opacity = 0.12 + 0.04 * Math.sin(t * 1.8);
    }

    // 5. Animate floating/spinning golden key & its soft golden halo
    if (!keyItem.collected && keyItem.mesh) {
      keyItem.mesh.rotation.y = t * 1.85;
      keyItem.mesh.position.y = 1.12 + Math.sin(t * 2.8) * 0.1;
      if (keyItem.light) {
        keyItem.light.intensity = 1.65 + Math.sin(t * 3.4) * 0.35;
      }
      if (keyItem.glowSprite) {
        keyItem.glowSprite.position.y = keyItem.mesh.position.y + 0.02;
        const ks = 1.62 + 0.18 * Math.sin(t * 3.4);
        keyItem.glowSprite.scale.set(ks, ks, 1);
        keyItem.glowSprite.material.opacity = 0.26 + 0.07 * Math.sin(t * 3.4);
      }
    }

    // 6. Animate opening doors
    for (const ad of animatedDoors) {
      if (ad.doorObj.open && ad.currentAngle < ad.openAngle) {
        ad.currentAngle = Math.min(ad.openAngle, ad.currentAngle + safeDt * 3.4);
        ad.pivot.rotation.y = ad.currentAngle;
      }
    }

    // 7. Animate opening chests & warm interior gold glow
    for (const ac of animatedChests) {
      if (ac.chestObj.opened && ac.openProgress < 1) {
        ac.openProgress = Math.min(1, ac.openProgress + safeDt * 3.2);
        const eased = 1 - Math.pow(1 - ac.openProgress, 3);
        ac.lidPivot.rotation.x = -Math.PI * 0.62 * eased;
        ac.glowMesh.material.opacity = 0.45 * eased;
      } else if (ac.chestObj.opened) {
        ac.glowMesh.material.opacity = 0.38 + 0.1 * Math.sin(t * 4.0);
      }
    }

    // 8. Animate tattered hanging banners, iron wall chains, floor candles & wet puddle ripples/glints
    for (const ab of animatedBanners) {
      ab.clothPivot.rotation.x = 0.03 + Math.sin(t * 1.6 + ab.phase) * 0.04;
    }
    for (const ac of animatedChains) {
      ac.pivot.rotation.z = Math.sin(t * 1.15 + ac.phase) * 0.032;
      ac.pivot.rotation.x = 0.02 + Math.cos(t * 0.95 + ac.phase) * 0.02;
    }
    for (const cd of animatedCandles) {
      const cf = 1.0 + 0.16 * Math.sin(t * 10.5 + cd.phase) + 0.08 * Math.cos(t * 19.2 + cd.phase);
      for (const fl of cd.flames) {
        const fLocal = 1.0 + 0.2 * Math.sin(t * 12.1 + fl.phase);
        fl.mesh.scale.set(0.92 + (fLocal - 1) * 0.3, fLocal, 0.92 + (fLocal - 1) * 0.3);
      }
      if (cd.glowSprite) {
        cd.glowSprite.material.opacity = clamp(0.24 * cf, 0.16, 0.32);
        const cs = 0.60 * (0.94 + (cf - 1.0) * 0.35);
        cd.glowSprite.scale.set(cs, cs, 1);
      }
    }
    for (const al of animatedAlcoves) {
      const af = 1.0 + 0.18 * Math.sin(t * 11.4 + al.phase) + 0.08 * Math.cos(t * 20.1 + al.phase);
      if (al.flame) {
        al.flame.scale.set(0.92 + (af - 1.0) * 0.28, af, 0.92 + (af - 1.0) * 0.28);
      }
      if (al.glowSprite) {
        al.glowSprite.material.opacity = clamp(0.22 * af, 0.14, 0.30);
        const as = 0.58 * (0.94 + (af - 1.0) * 0.32);
        al.glowSprite.scale.set(as, as, 1);
      }
    }
    for (const em of animatedEmbers) {
      const ep = 0.5 + 0.5 * Math.sin(t * 2.1 + em.phase) * Math.cos(t * 0.85 + em.phase * 1.4);
      if (em.fissureMat) {
        em.fissureMat.emissiveIntensity = 1.25 + ep * 0.72;
      }
      if (em.glowMesh) {
        em.glowMesh.material.opacity = 0.16 + ep * 0.14;
      }
    }

    // Scroll subtle water ripple normal/bump textures & shimmer stronger warm/cool firelight glints on wet puddles
    const ripOffX = (t * 0.042) % 1.0;
    const ripOffY = (t * 0.028 + Math.sin(t * 0.55) * 0.018) % 1.0;
    if (textures.puddleRippleBump) {
      textures.puddleRippleBump.offset.set(ripOffX, ripOffY);
    }
    if (textures.puddleRippleNormal) {
      textures.puddleRippleNormal.offset.set(ripOffX, ripOffY);
    }
    for (const ap of animatedPuddles) {
      if (!ap.glintMesh) continue;
      let staticGlint = 0;
      if (ap.isCoolRoom && ap.nearestTorchDist > 5.5) {
        staticGlint = 0.18 + 0.05 * Math.sin(t * 1.6 + ap.phase);
      } else if (ap.nearestTorchIdx >= 0 && ap.nearestTorchDist < 8.4) {
        const tf = torchFlames[ap.nearestTorchIdx];
        const prox = 1.0 - smoothstep(1.4, 8.4, ap.nearestTorchDist);
        const tfFlicker = 0.82 + 0.18 * Math.sin(t * 8.4 + tf.phase) + 0.10 * Math.cos(t * 16.2 + ap.phase);
        staticGlint = prox * 0.34 * tfFlicker;
      }

      // Hero's moving torch also casts a vivid warm flickering specular glint when passing near any puddle
      const distPlayer = Math.hypot(ap.x - px, ap.z - pz);
      const playerProx = 1.0 - smoothstep(1.1, 6.8, distPlayer);
      const playerGlint = playerProx * 0.30 * (0.85 + 0.15 * Math.sin(t * 10.6 + ap.phase));

      const totalGlint = clamp(Math.max(staticGlint, playerGlint) + Math.min(staticGlint, playerGlint) * 0.38, 0, 0.44);
      ap.glintMesh.material.opacity = totalGlint;
      if (totalGlint > 0.005) {
        const shimmer = 0.95 + 0.06 * Math.sin(t * 4.5 + ap.phase);
        ap.glintMesh.scale.set(shimmer, shimmer, 1);
      }
      if (ap.glintCoreMesh) {
        const rippleSparkle = 0.72 + 0.28 * Math.sin(t * 9.8 + ap.phase * 1.7) * Math.cos(t * 5.3 + ap.phase);
        ap.glintCoreMesh.material.opacity = clamp(totalGlint * 0.85 * rippleSparkle, 0, 0.38);
        if (totalGlint > 0.005) {
          const coreScale = 0.90 + 0.12 * Math.sin(t * 6.4 + ap.phase);
          ap.glintCoreMesh.scale.set(coreScale, coreScale, 1);
          ap.glintCoreMesh.position.x = Math.sin(t * 1.9 + ap.phase) * 0.04;
          ap.glintCoreMesh.position.z = Math.cos(t * 2.3 + ap.phase) * 0.04;
        }
      }
    }

    // 9. Animate traps (spike plates & swinging pendulum blades) and update trap.active
    const SPIKE_PERIOD = 3.2;
    for (const ta of trapAnimData) {
      if (ta.kind === 'spikes') {
        const u = ((t + ta.phaseOffset) % SPIKE_PERIOD) / SPIKE_PERIOD;
        if (u < 0.54) {
          // Dormant
          ta.spikesGroup.position.y = -0.48;
          ta.warningRing.material.opacity = 0;
          ta.trapObj.active = false;
        } else if (u < 0.72) {
          // Clear warning shimmer & peeking spike tips
          const wu = (u - 0.54) / 0.18;
          ta.spikesGroup.position.y = -0.48 + 0.16 * wu + Math.sin(t * 55) * 0.018;
          ta.warningRing.material.opacity = 0.18 + 0.32 * Math.abs(Math.sin(t * 22));
          ta.trapObj.active = false;
        } else if (u < 0.9) {
          // Erupted!
          const eu = Math.min(1, (u - 0.72) / 0.045);
          ta.spikesGroup.position.y = -0.32 + 0.38 * eu;
          ta.warningRing.material.opacity = 0.22;
          ta.trapObj.active = true;
        } else {
          // Retracting
          const ru = (u - 0.9) / 0.1;
          ta.spikesGroup.position.y = 0.06 - 0.54 * ru;
          ta.warningRing.material.opacity = 0;
          ta.trapObj.active = false;
        }
      } else if (ta.kind === 'blade') {
        const swingAngle = Math.sin(t * 2.05 + ta.phaseOffset) * 1.02;
        ta.armPivot.rotation.z = swingAngle;
        // Blade is dangerous as it sweeps through the lower central arc
        ta.trapObj.active = Math.abs(swingAngle) < 0.38;
      }
    }
  }

  // Initialize light positions cleanly on creation
  update(0, 0, spawnPos);

  // ============================================================================
  // CLEAN DISPOSAL OF GEOMETRIES, MATERIALS & TEXTURES
  // ============================================================================

  function dispose() {
    const disposedGeos = new Set();
    const disposedMats = new Set();

    group.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
      if (obj.material) {
        const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of matList) {
          if (m && !disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });

    materials.dispose();
    textures.dispose();
  }

  return {
    depth,
    levelIndex: depth - 1, // 0-based index for entities.js (which computes depth = levelIndex + 1)
    theme,
    width,
    height,
    cellSize: CELL_SIZE,
    grid,
    walkable,
    gridToWorld,
    worldToGrid,
    group,
    rooms,
    spawnPos,
    stairsPos,
    keyItem,
    lockedDoor,
    doors,
    chests,
    traps,
    colliders,
    torchFlames,
    coldLights,
    enemySpawns,
    update,
    dispose,
  };
}
