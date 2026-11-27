const DEPTH_TITLES = [
  'THE TORCHLIT CATACOMBS',
  'THE SUNKEN CRYPT',
  'HALL OF IRON CHAINS',
  'THE OSSUARY VAULTS',
  'THE ASHEN SANCTUM',
  'CHAMBER OF COLD STONE',
  'THE DEEP RELIQUARY',
  'THE ABYSSAL KEEP',
];

const BOSS_SUBTITLES = {
  'CRYPT WARDEN': 'KEEPER OF BONES',
  'BONE SOVEREIGN': 'LORD OF THE OSSUARY',
  'IRON JAILER': 'WARDEN OF CHAINS',
  'ASHEN REAPER': 'HERALD OF EMBERS',
  'ABYSSAL KNIGHT': 'SENTINEL OF THE DEEP',
};

function resolveBossSubtitle(bossName, explicitSubtitle) {
  if (explicitSubtitle) return explicitSubtitle;
  const key = String(bossName || '').trim().toUpperCase();
  return BOSS_SUBTITLES[key] || 'KEEPER OF BONES';
}

// Engraved ruby hearts: glossy specular glint, faceted crimson core, cracked iron empty sockets
const SVG_HEART_FULL = `<svg viewBox="0 0 11 10" width="16" height="14" shape-rendering="crispEdges"><path fill="#0a060a" d="M2 0h2v1h1v1h1V1h1V0h2v1h1v1h1v3h-1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V2h1V1h1V0z"/><path fill="#5c3e20" d="M2 1h2v1h1v1h1V2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1V1z"/><path fill="#a11824" d="M2 1h2v1h1v1h1V2h1V1h2v1h1v2H9v1H8v1H7v1H6v1H5V7H4V6H3V5H2V4H1V2h1V1z"/><path fill="#df2d38" d="M2 2h2v1h1v1h1V3h1V2h2v2H8v1H7v1H6v1H5V6H4V5H3V4H2V2z"/><path fill="#ff6d66" d="M2 2h2v1H3v1H2V2zm5 0h1v1H7V2z"/><path fill="#ffd5c9" d="M2 2h1v1H2V2z"/><path fill="#690c16" d="M8 4h1v1H8V4zM7 5h1v1H7V5zM6 6h1v1H6V6zM5 7h1v1H5V7z"/></svg>`;
const SVG_HEART_HALF = `<svg viewBox="0 0 11 10" width="16" height="14" shape-rendering="crispEdges"><path fill="#0a060a" d="M2 0h2v1h1v1h1V1h1V0h2v1h1v1h1v3h-1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V2h1V1h1V0z"/><path fill="#1b2232" d="M6 2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V3h1V2z"/><path fill="#2c374f" d="M7 2h2v2H8v1H7v1H6V3h1V2z"/><path fill="#111622" d="M8 2h1v1H8V2zM7 3h1v1H7V3zM7 5h1v1H7V5z"/><path fill="#a11824" d="M2 1h2v1h1v7H4V8H3V7H2V6H1V2h1V1z"/><path fill="#df2d38" d="M2 2h2v1h1v4H4V6H3V5H2V2z"/><path fill="#ff6d66" d="M2 2h2v1H3v1H2V2z"/><path fill="#ffd5c9" d="M2 2h1v1H2V2z"/></svg>`;
const SVG_HEART_EMPTY = `<svg viewBox="0 0 11 10" width="16" height="14" shape-rendering="crispEdges"><path fill="#0b0e16" d="M2 0h2v1h1v1h1V1h1V0h2v1h1v1h1v3h-1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V2h1V1h1V0z"/><path fill="#283246" d="M2 1h2v1h1v1h1V2h1V1h2v1h1v3H9v1H8v1H7v1H6v1H5V8H4V7H3V6H2V5H1V2h1V1z"/><path fill="#161c2a" d="M2 2h2v1h1v1h1V3h1V2h2v2H8v1H7v1H6v1H5V6H4V5H3V4H2V2z"/><path fill="#3a4760" d="M2 1h2v1H2V1zm5 0h2v1H7V1z"/><path fill="#0b0e16" d="M4 3h1v1H4V3zm1 1h1v1H5V4zm1 1h1v1H6V5zM3 4h1v1H3V4z"/></svg>`;

const SVG_COIN = `<svg viewBox="0 0 9 9" width="13" height="13" shape-rendering="crispEdges"><path fill="#2a1806" d="M2 0h5v1h1v1h1v5H8v1H7v1H2V8H1V7H0V2h1V1h1V0z"/><path fill="#d49530" d="M2 1h5v1h1v5H7v1H2V7H1V2h1V1z"/><path fill="#f3c556" d="M2 1h4v1h1v4H6v1H2V6H1V2h1V1z"/><path fill="#a36a1a" d="M6 3h1v3H6V3zM3 6h3v1H3V6z"/><path fill="#fff0ab" d="M2 2h1v3H2V2zm1-1h2v1H3V1z"/><path fill="#b87c22" d="M4 3h1v3H4V3z"/></svg>`;
const SVG_SKULL = `<svg viewBox="0 0 9 9" width="13" height="13" shape-rendering="crispEdges"><path fill="#0d111a" d="M2 0h5v1h1v4H7v1H6v2H3V6H2V5H1V1h1V0z"/><path fill="#cfd7e6" d="M2 1h5v4H6v2H3V5H2V1z"/><path fill="#8e9ab0" d="M6 1h1v4H6V1zM5 5h1v2H5V5z"/><path fill="#f0f4fb" d="M2 1h3v1H2V1z"/><path fill="#101520" d="M2 3h2v1H2V3zm3 0h2v1H5V3zM4 5h1v1H4V5zM4 6h1v1H4V6z"/></svg>`;
const SVG_POTION = `<svg viewBox="0 0 9 9" width="13" height="13" shape-rendering="crispEdges"><path fill="#180d18" d="M3 0h3v2h1v1h1v4H7v1H2V7H1V3h1V2h1V0z"/><path fill="#b89860" d="M3 1h3v1H3V1z"/><path fill="#8ea4b8" d="M3 2h3v1H3V2z"/><path fill="#c92e54" d="M2 3h5v4H2V3z"/><path fill="#881936" d="M5 4h2v3H5V4z"/><path fill="#ff8ca6" d="M2 4h1v2H2V4zm1-1h1v1H3V3z"/><path fill="#ffdbe4" d="M2 4h1v1H2V4z"/></svg>`;
const SVG_KEY = `<svg viewBox="0 0 11 8" width="15" height="11" shape-rendering="crispEdges"><path fill="#2d1a04" d="M1 1h3v1h1v1h6v2H9v2H8V5H7v1H6V5H5v1H1V5H0V2h1V1z"/><path fill="#f5be48" d="M1 2h3v3H1V2zm3 1h6v1H4V3zm4 1h1v2H8V4z"/><path fill="#fff3b5" d="M1 2h2v1H1V2zm3 1h5v1H4V3z"/><path fill="#382208" d="M2 3h1v1H2V3z"/></svg>`;
const SVG_SPEAKER_ON = `<svg viewBox="0 0 10 8" width="12" height="10" shape-rendering="crispEdges"><path fill="currentColor" d="M0 2h2v4H0V2zm2-1h2v6H2V1zm3 1h1v4H5V2zm2-1h1v6H7V1zm2 1h1v4H9V2z"/></svg>`;
const SVG_SPEAKER_OFF = `<svg viewBox="0 0 10 8" width="12" height="10" shape-rendering="crispEdges"><path fill="currentColor" d="M0 2h2v4H0V2zm2-1h2v6H2V1zm3 1h1v1H5V2zm3 0h1v1H8V2zM6 3h2v2H6V3zM5 5h1v1H5V5zm3 0h1v1H8V5z"/></svg>`;
const SVG_TORCH = `<svg viewBox="0 0 11 16" width="16" height="23" shape-rendering="crispEdges"><path class="tl-torch-flame-outer" fill="#df5b1c" d="M5 0h1v1h1v1h1v2h1v3H8v1H3V7H2V4h1V2h1V1h1V0z"/><path class="tl-torch-flame-mid" fill="#ffad36" d="M5 1h1v2h1v2h1v2H3V5h1V3h1V1z"/><path class="tl-torch-flame-core" fill="#fff3bd" d="M5 4h1v3H5V4zM4 5h3v1H4V5z"/><path fill="#090c12" d="M2 8h7v2H8v1H7v5H4v-5H3v-1H2V8z"/><path fill="#b89254" d="M3 8h5v1H3V8z"/><path fill="#7a5b32" d="M4 9h3v1H4V9z"/><path fill="#5d3b20" d="M5 10h1v5H5v-5z"/><path fill="#967440" d="M4 10h1v1H4v-1zm2 0h1v1H6v-1z"/></svg>`;

// Engraved Gothic Corner Diamond Filigree Ornament (rotated cleanly per corner)
const SVG_CORNER_FILIGREE = `<svg viewBox="0 0 11 11" width="11" height="11" shape-rendering="crispEdges"><path fill="#090c13" d="M0 0h11v2H9v1H5v1H4v1H3v4H2v2H0V0z"/><path fill="#785c34" d="M1 1h9v1H4v1H3v1H2v6H1V1z"/><path fill="#cfa968" d="M1 1h7v1H2v6H1V1z"/><path fill="#e7c682" d="M1 1h2v2H1V1z"/><path fill="#543e21" d="M4 3h2v1H5v1H4v1H3V4h1V3z"/><path fill="#c8a15d" d="M4 4h1v1H4V4z"/></svg>`;

// Engraved Winged Skull Crests flanking the Soulsborne Boss Health Bar
const SVG_BOSS_CAP_LEFT = `<svg viewBox="0 0 22 15" width="26" height="18" shape-rendering="crispEdges"><path fill="#07090f" d="M0 3h5V2h4V1h4v1h3v1h6v9h-6v1h-3v1H9v-1H5v-1H2v-2H0V3z"/><path fill="#6d512e" d="M1 4h4V3h4V2h3v1h2v9h-2v1H9v-1H5v-1H3V9H1V4z"/><path fill="#ad874c" d="M2 4h3V3h4V2h3v1H8v1H4v1H2V4zm2 2h5v1H4V6zm2 2h5v1H6V8z"/><path fill="#e3c27e" d="M3 4h2V3h3v1H5v1H3V4z"/><path fill="#967540" d="M13 3h2v9h-2V3z"/><path fill="#d8cfc0" d="M15 3h5v2h1v4h-1v2h-1v1h-3v-1h-1V3z"/><path fill="#9e9588" d="M19 4h1v5h-1V4zm-3 6h3v1h-3v-1z"/><path fill="#140709" d="M16 5h1v2h-1V5zm3 0h1v2h-1V5zm-1 3h1v1h-1V8zm-2 2h1v2h-1v-2zm2 0h1v2h-1v-2z"/><path fill="#ff4c3b" d="M16 6h1v1h-1V6zm3 0h1v1h-1V6z"/></svg>`;
const SVG_BOSS_CAP_RIGHT = `<svg viewBox="0 0 22 15" width="26" height="18" shape-rendering="crispEdges"><path fill="#07090f" d="M0 3h6V2h3V1h4v1h4v1h5v7h-2v2h-3v1h-4v1H9v-1H6v-1H0V3z"/><path fill="#6d512e" d="M8 3h2V2h3v1h4v1h4v5h-2v2h-2v1h-4v1h-3v-1H8V3z"/><path fill="#ad874c" d="M10 2h3v1h4v1h3v1h-2V4h-4V3h-4V2zm3 4h5v1h-5V6zm-2 2h5v1h-5V8z"/><path fill="#e3c27e" d="M14 3h3v1h2v1h-2V4h-3V3z"/><path fill="#967540" d="M7 3h2v9H7V3z"/><path fill="#d8cfc0" d="M2 3h5v8H6v1H3v-1H2V9H1V5h1V3z"/><path fill="#9e9588" d="M2 4h1v5H2V4zm1 6h3v1H3v-1z"/><path fill="#140709" d="M2 5h1v2H2V5zm3 0h1v2H5V5zM3 8h1v1H3V8zm0 2h1v2H3v-2zm2 0h1v2H5v-2z"/><path fill="#ff4c3b" d="M2 6h1v1H2V6zm3 0h1v1H5V6z"/></svg>`;

const CORNERS_HTML = `
  <span class="tl-corner tl" aria-hidden="true">${SVG_CORNER_FILIGREE}</span>
  <span class="tl-corner tr" aria-hidden="true">${SVG_CORNER_FILIGREE}</span>
  <span class="tl-corner bl" aria-hidden="true">${SVG_CORNER_FILIGREE}</span>
  <span class="tl-corner br" aria-hidden="true">${SVG_CORNER_FILIGREE}</span>
`;

function injectStyles() {
  if (document.getElementById('torchlight-hud-styles')) return;
  const style = document.createElement('style');
  style.id = 'torchlight-hud-styles';
  style.textContent = `
    .tl-hud-root {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 20;
      font-family: ui-monospace, "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace;
      color: #dce4f2;
      user-select: none;
      -webkit-font-smoothing: antialiased;
      image-rendering: pixelated;
    }

    /* Engraved gothic-iron corner diamond filigree ornaments */
    .tl-corner {
      position: absolute;
      width: 11px;
      height: 11px;
      pointer-events: none;
      z-index: 4;
      display: block;
      line-height: 0;
      filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.85));
    }
    .tl-corner svg {
      display: block;
      width: 11px;
      height: 11px;
    }
    .tl-corner.tl { top: -1px; left: -1px; }
    .tl-corner.tr { top: -1px; right: -1px; transform: scaleX(-1); }
    .tl-corner.bl { bottom: -1px; left: -1px; transform: scaleY(-1); }
    .tl-corner.br { bottom: -1px; right: -1px; transform: scale(-1, -1); }

    /* Top-left column: forged-iron HUD plate + tapered event feed */
    .tl-top-left {
      position: absolute;
      top: 14px;
      left: 14px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    /* Masterwork forged-iron & burnished-brass panel */
    .tl-panel {
      position: relative;
      background:
        repeating-linear-gradient(
          180deg,
          rgba(255, 255, 255, 0.016) 0px,
          rgba(255, 255, 255, 0.016) 1px,
          transparent 1px,
          transparent 3px
        ),
        radial-gradient(ellipse at 28% 12%, rgba(30, 39, 58, 0.94) 0%, rgba(13, 18, 28, 0.94) 58%, rgba(7, 10, 17, 0.97) 100%);
      border: 2px solid #070a10;
      box-shadow:
        0 0 0 1px #2b3447,
        0 10px 26px rgba(0, 0, 0, 0.82),
        0 2px 6px rgba(0, 0, 0, 0.72),
        0 0 22px rgba(214, 140, 56, 0.08),
        inset 0 0 0 1px #5e4727,
        inset 1px 1px 0 1px #a68248,
        inset -1px -1px 0 1px #392916,
        inset 0 0 0 3px #0c1019,
        inset 0 12px 18px rgba(255, 212, 140, 0.04);
      padding: 10px 14px 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 214px;
      transition: box-shadow 200ms ease;
    }
    .tl-panel::before {
      content: "";
      position: absolute;
      top: 1px;
      left: 16px;
      right: 16px;
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(236, 198, 126, 0.52), transparent);
      pointer-events: none;
      z-index: 3;
    }
    .tl-panel.low-hp {
      box-shadow:
        0 0 0 1px #591f25,
        0 10px 26px rgba(0, 0, 0, 0.84),
        0 0 20px rgba(206, 36, 44, 0.24),
        inset 0 0 0 1px #8c2e33,
        inset 1px 1px 0 1px #b84a48,
        inset -1px -1px 0 1px #421519,
        inset 0 0 0 3px #100b12,
        inset 0 0 16px rgba(204, 34, 42, 0.22);
    }
    .tl-panel.panel-hurt {
      animation: tl-panel-shake 280ms steps(4, end);
    }
    @keyframes tl-panel-shake {
      0% { transform: translate(0, 0); }
      20% { transform: translate(-2px, 1px); }
      45% { transform: translate(2px, -1px); }
      70% { transform: translate(-1px, 0); }
      100% { transform: translate(0, 0); }
    }

    .tl-row {
      display: flex;
      align-items: center;
      gap: 9px;
      line-height: 1;
    }
    .tl-row-header {
      padding-bottom: 6px;
      border-bottom: 1px solid rgba(154, 120, 68, 0.34);
      box-shadow: 0 1px 0 rgba(6, 9, 14, 0.7);
    }
    .tl-row-stats {
      padding-top: 6px;
      border-top: 1px solid rgba(154, 120, 68, 0.24);
      box-shadow: inset 0 1px 0 rgba(6, 9, 14, 0.65);
      gap: 11px;
    }

    .tl-depth-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .tl-depth-pip {
      width: 5px;
      height: 5px;
      background: linear-gradient(135deg, #ffe299, #b88234);
      transform: rotate(45deg);
      box-shadow: 0 0 6px rgba(246, 190, 88, 0.55), 0 0 0 1px #241709;
      flex-shrink: 0;
    }
    .tl-depth {
      font-family: "Palatino Linotype", "Book Antiqua", Georgia, serif;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 2px;
      color: #f3c978;
      text-shadow: 0 1px 0 #070a10, 0 0 10px rgba(240, 185, 92, 0.28);
    }

    .tl-mode {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 1.3px;
      padding: 2px 7px;
      border: 1px solid #3c4d6b;
      box-shadow:
        inset 0 1px 0 rgba(178, 204, 240, 0.16),
        inset 0 -1px 0 rgba(8, 11, 18, 0.6),
        0 1px 2px rgba(0, 0, 0, 0.75);
      color: #9bb4d8;
      background: linear-gradient(180deg, rgba(28, 39, 60, 0.92), rgba(14, 21, 34, 0.94));
      margin-left: auto;
      transition: color 160ms ease, border-color 160ms ease, background 160ms ease, box-shadow 160ms ease;
    }
    .tl-mode.manual {
      color: #ffe09a;
      border-color: #cf903e;
      background: linear-gradient(180deg, rgba(96, 54, 16, 0.92), rgba(52, 28, 8, 0.94));
      box-shadow:
        inset 0 1px 0 rgba(255, 232, 168, 0.34),
        0 0 10px rgba(255, 168, 60, 0.42),
        0 1px 2px rgba(0, 0, 0, 0.8);
    }

    /* Engraved ruby hearts + razor-thin crimson liquid vitality underline */
    .tl-vitality {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 1px 0;
    }
    .tl-hearts {
      display: flex;
      align-items: center;
      gap: 3px;
      transform-origin: left center;
    }
    .tl-hearts svg {
      display: block;
      flex-shrink: 0;
      filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.72));
    }
    .tl-hearts.low-hp {
      animation: tl-heartbeat 1.2s ease-in-out infinite;
    }
    .tl-hearts.hp-hurt {
      animation: tl-hp-hurt 320ms ease-out;
    }
    .tl-hearts.hp-heal {
      animation: tl-hp-heal 460ms ease-out;
    }

    .tl-hp-bar-track {
      position: relative;
      width: 100%;
      height: 2px;
      background: #120b10;
      border: 1px solid #3e2824;
      box-shadow:
        0 1px 0 rgba(0, 0, 0, 0.8),
        inset 0 1px 2px rgba(0, 0, 0, 0.9);
      overflow: hidden;
    }
    .tl-hp-bar-trail {
      position: absolute;
      top: 0;
      left: 0;
      bottom: 0;
      width: 100%;
      z-index: 1;
      background: linear-gradient(90deg, #b87420 0%, #f5c35c 70%, #ffeba8 100%);
      transition: width 580ms cubic-bezier(0.22, 1, 0.36, 1) 120ms;
    }
    .tl-hp-bar-trail.no-transition {
      transition: none;
    }
    .tl-hp-bar-fill {
      position: relative;
      z-index: 2;
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, #87131a 0%, #cf2730 62%, #ff6357 100%);
      box-shadow: 0 0 6px rgba(235, 52, 58, 0.65);
      transition: width 140ms ease-out;
    }

    @keyframes tl-heartbeat {
      0%, 100% {
        transform: scale(1);
        filter: drop-shadow(0 0 2px rgba(220, 48, 54, 0.4));
      }
      18% {
        transform: scale(1.06);
        filter: drop-shadow(0 0 7px rgba(248, 60, 66, 0.92));
      }
      34% {
        transform: scale(1);
        filter: drop-shadow(0 0 2px rgba(220, 48, 54, 0.4));
      }
      50% {
        transform: scale(1.045);
        filter: drop-shadow(0 0 6px rgba(248, 60, 66, 0.78));
      }
      72% {
        transform: scale(1);
        filter: drop-shadow(0 0 1px rgba(220, 48, 54, 0.25));
      }
    }
    @keyframes tl-hp-hurt {
      0% {
        transform: translateX(0);
        filter: brightness(2.4) drop-shadow(0 0 7px rgba(255, 110, 100, 0.95));
      }
      25% {
        transform: translateX(-2px);
        filter: brightness(1.8) drop-shadow(0 0 5px rgba(255, 64, 64, 0.88));
      }
      50% {
        transform: translateX(2px);
        filter: brightness(1.3) drop-shadow(0 0 3px rgba(220, 48, 52, 0.62));
      }
      75% {
        transform: translateX(-1px);
        filter: brightness(1.1);
      }
      100% {
        transform: translateX(0);
        filter: none;
      }
    }
    @keyframes tl-hp-heal {
      0% {
        transform: scale(1);
        filter: drop-shadow(0 0 0 rgba(110, 232, 152, 0));
      }
      35% {
        transform: scale(1.08) translateY(-1px);
        filter: brightness(1.38) drop-shadow(0 0 8px rgba(102, 238, 152, 0.9)) drop-shadow(0 0 4px rgba(255, 214, 108, 0.75));
      }
      100% {
        transform: scale(1);
        filter: none;
      }
    }

    .tl-hp-num {
      font-size: 10px;
      font-weight: 700;
      color: #a6b4cb;
      margin-left: auto;
      letter-spacing: 0.6px;
      text-shadow: 0 1px 0 #070a10;
      transition: color 180ms ease;
    }
    .tl-hp-num.low-hp {
      color: #ff7678;
      text-shadow: 0 1px 0 #070a10, 0 0 7px rgba(242, 62, 68, 0.55);
    }

    .tl-stat {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-shadow: 0 1px 0 #070a10;
      transform-origin: center;
    }
    .tl-stat svg {
      display: block;
      flex-shrink: 0;
      filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.72));
    }
    .tl-stat.gold { color: #f6ca62; }
    .tl-stat.kills { color: #c4d0e4; }
    .tl-stat.potions { color: #eb7c98; }
    .tl-stat.tl-stat-pop {
      animation: tl-stat-pop 380ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes tl-stat-pop {
      0% {
        transform: scale(1);
        filter: none;
      }
      30% {
        transform: scale(1.22);
        color: #ffeda8;
        filter: brightness(1.32) drop-shadow(0 0 7px rgba(255, 198, 78, 0.9));
      }
      100% {
        transform: scale(1);
        filter: none;
      }
    }

    .tl-key {
      display: none;
      align-items: center;
      gap: 4px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 1px;
      padding: 2px 6px;
      margin-left: auto;
      color: #ffe68c;
      background: linear-gradient(180deg, rgba(84, 56, 14, 0.88), rgba(46, 30, 7, 0.92));
      border: 1px solid #d4a03a;
      box-shadow:
        inset 0 1px 0 rgba(255, 240, 176, 0.28),
        0 0 10px rgba(255, 198, 70, 0.45);
      animation: tl-key-pulse 1.5s ease-in-out infinite;
    }
    .tl-key.visible { display: inline-flex; }
    @keyframes tl-key-pulse {
      0%, 100% {
        opacity: 0.88;
        transform: scale(1);
        box-shadow: inset 0 1px 0 rgba(255, 240, 176, 0.25), 0 0 6px rgba(255, 198, 70, 0.36);
      }
      50% {
        opacity: 1;
        transform: scale(1.05);
        box-shadow: inset 0 1px 0 rgba(255, 240, 176, 0.38), 0 0 13px rgba(255, 214, 92, 0.78);
      }
    }

    /* 3D-Projected Floating Combat Damage & Loot Numbers Layer (beneath HUD chrome) */
    .tl-float-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      z-index: 8;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }
    .tl-float-num {
      position: absolute;
      top: 0;
      left: 0;
      display: none;
      font-family: "Palatino Linotype", "Book Antiqua", Georgia, "Times New Roman", serif;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      line-height: 1;
      white-space: nowrap;
      letter-spacing: 0.6px;
      will-change: transform, opacity;
      text-shadow:
        -1px -1px 0 #07080d,
        1px -1px 0 #07080d,
        -1px 1px 0 #07080d,
        1px 1px 0 #07080d,
        0 2px 4px rgba(0, 0, 0, 0.92);
    }
    .tl-float-hit {
      font-size: 16px;
      color: #efe4cc;
    }
    .tl-float-crit {
      font-size: 21px;
      color: #ffd262;
      letter-spacing: 0.9px;
      text-shadow:
        -1px -1px 0 #140a03,
        1px -1px 0 #140a03,
        -1px 1px 0 #140a03,
        1px 1px 0 #140a03,
        0 0 8px rgba(255, 194, 68, 0.44),
        0 2px 5px rgba(0, 0, 0, 0.96);
    }
    .tl-float-playerHit {
      font-size: 17px;
      color: #ff5a4e;
      text-shadow:
        -1px -1px 0 #140507,
        1px -1px 0 #140507,
        -1px 1px 0 #140507,
        1px 1px 0 #140507,
        0 0 6px rgba(226, 46, 38, 0.36),
        0 2px 4px rgba(0, 0, 0, 0.95);
    }
    .tl-float-heal {
      font-size: 15px;
      color: #68e89e;
      text-shadow:
        -1px -1px 0 #05120b,
        1px -1px 0 #05120b,
        -1px 1px 0 #05120b,
        1px 1px 0 #05120b,
        0 0 6px rgba(96, 226, 152, 0.32),
        0 2px 4px rgba(0, 0, 0, 0.92);
    }
    .tl-float-gold {
      font-size: 14px;
      color: #f4c44e;
      text-shadow:
        -1px -1px 0 #140c04,
        1px -1px 0 #140c04,
        -1px 1px 0 #140c04,
        1px 1px 0 #140c04,
        0 0 5px rgba(244, 196, 78, 0.32),
        0 2px 4px rgba(0, 0, 0, 0.92);
    }

    /* Refined floating combat/loot feed: high-legibility dark pill strips with tarnished-brass accent */
    .tl-events {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 5px;
      min-width: 184px;
      max-width: 276px;
      pointer-events: none;
    }
    .tl-event {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 5px 14px 5px 10px;
      background: linear-gradient(
        90deg,
        rgba(8, 11, 18, 0.94) 0%,
        rgba(8, 11, 18, 0.88) 78%,
        rgba(8, 11, 18, 0.78) 100%
      );
      border-top: 1px solid rgba(168, 134, 78, 0.34);
      border-right: 1px solid rgba(132, 104, 62, 0.22);
      border-bottom: 1px solid rgba(132, 104, 62, 0.24);
      border-left: 2px solid #b89250;
      box-shadow:
        0 4px 12px rgba(0, 0, 0, 0.72),
        inset 1px 0 0 rgba(235, 200, 132, 0.16);
      border-radius: 2px 8px 8px 2px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.95px;
      line-height: 1.2;
      text-transform: uppercase;
      text-shadow: 0 1px 2px #04060a, 0 0 1px rgba(0, 0, 0, 0.95);
      color: #e6dcc8;
      opacity: 0;
      transform: translateX(-10px);
      transition: opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .tl-event.visible {
      opacity: 1;
      transform: translateX(0);
    }
    .tl-event.fading {
      opacity: 0;
      transform: translateY(-4px);
      transition: opacity 380ms ease, transform 380ms ease;
    }
    .tl-event-pip {
      width: 5px;
      height: 5px;
      flex-shrink: 0;
      transform: rotate(45deg);
      background: currentColor;
      box-shadow:
        0 0 6px currentColor,
        0 0 0 1px rgba(7, 10, 16, 0.9),
        inset 1px 1px 0 rgba(255, 255, 255, 0.55);
    }
    .tl-event-gold {
      color: #fae08c;
      border-left-color: #dfa53a;
      border-top-color: rgba(218, 164, 62, 0.42);
    }
    .tl-event-heal {
      color: #8af0ae;
      border-left-color: #4cc97a;
      border-top-color: rgba(82, 198, 126, 0.38);
    }
    .tl-event-combat {
      color: #ece2ce;
      border-left-color: #b89250;
    }
    .tl-event-key {
      color: #ffec99;
      border-left-color: #f0be3c;
      border-top-color: rgba(235, 188, 72, 0.52);
      border-bottom-color: rgba(196, 146, 48, 0.38);
      background: linear-gradient(
        90deg,
        rgba(38, 27, 10, 0.94) 0%,
        rgba(14, 14, 18, 0.9) 76%,
        rgba(8, 11, 18, 0.84) 100%
      );
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.76), 0 0 12px rgba(255, 206, 82, 0.22);
    }
    .tl-event-boss {
      color: #ff9c82;
      border-left-color: #df4032;
      border-top-color: rgba(220, 68, 56, 0.52);
      border-bottom-color: rgba(168, 44, 38, 0.38);
      background: linear-gradient(
        90deg,
        rgba(42, 13, 15, 0.94) 0%,
        rgba(16, 11, 18, 0.9) 76%,
        rgba(8, 11, 18, 0.84) 100%
      );
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.78), 0 0 12px rgba(218, 52, 42, 0.26);
    }
    .tl-event-info {
      color: #e6dcc8;
      border-left-color: #a88448;
    }

    /* AAA Tactical Fog-of-War Minimap (Top-Right) */
    .tl-minimap {
      position: absolute;
      top: 14px;
      right: 14px;
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 9px;
      padding: 8px 13px 13px;
      background:
        repeating-linear-gradient(
          180deg,
          rgba(255, 255, 255, 0.015) 0px,
          rgba(255, 255, 255, 0.015) 1px,
          transparent 1px,
          transparent 3px
        ),
        radial-gradient(ellipse at 50% 10%, rgba(28, 36, 54, 0.94) 0%, rgba(12, 16, 26, 0.95) 60%, rgba(7, 10, 16, 0.98) 100%);
      border: 2px solid #070a10;
      box-shadow:
        0 0 0 1px #2b3447,
        0 10px 26px rgba(0, 0, 0, 0.82),
        0 2px 6px rgba(0, 0, 0, 0.72),
        0 0 22px rgba(214, 140, 56, 0.07),
        inset 0 0 0 1px #5e4727,
        inset 1px 1px 0 1px #a68248,
        inset -1px -1px 0 1px #392916,
        inset 0 0 0 3px #0b0f18;
    }
    .tl-minimap::before {
      content: "";
      position: absolute;
      top: 1px;
      left: 16px;
      right: 16px;
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(236, 198, 126, 0.5), transparent);
      pointer-events: none;
      z-index: 3;
    }
    .tl-minimap.visible {
      display: flex;
    }
    .tl-minimap-header {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      font-family: "Palatino Linotype", "Book Antiqua", Georgia, serif;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 2.4px;
      color: #c8ab72;
      text-shadow: 0 1px 0 #070a10;
      line-height: 1;
      padding-top: 1px;
    }
    .tl-minimap-header::before,
    .tl-minimap-header::after {
      content: "";
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(168, 132, 74, 0.62));
    }
    .tl-minimap-header::after {
      background: linear-gradient(90deg, rgba(168, 132, 74, 0.62), transparent);
    }
    .tl-minimap-frame {
      position: relative;
      border: 1px solid #594426;
      box-shadow:
        0 0 0 1px #080b12,
        inset 0 0 10px rgba(0, 0, 0, 0.85);
      background: #070a11;
      line-height: 0;
    }
    .tl-minimap-canvas {
      width: 148px;
      height: 148px;
      display: block;
      image-rendering: pixelated;
      background: #070a11;
    }
    /* Tiny tarnished-brass cardinal compass pips on minimap frame edges */
    .tl-compass {
      position: absolute;
      z-index: 3;
      pointer-events: none;
      font-family: "Palatino Linotype", "Book Antiqua", Georgia, serif;
      font-size: 8px;
      font-weight: 700;
      line-height: 1;
      letter-spacing: 0;
      color: #cfa968;
      background: #0b0f18;
      border: 1px solid #6b522d;
      box-shadow: 0 0 0 1px #070a10, 0 1px 3px rgba(0, 0, 0, 0.85);
      padding: 1px 3px 1px;
      text-shadow: 0 1px 0 #06080e;
    }
    .tl-compass.n {
      top: -6px;
      left: 50%;
      transform: translateX(-50%);
      color: #f3cf82;
      border-color: #9e7a42;
    }
    .tl-compass.s {
      bottom: -6px;
      left: 50%;
      transform: translateX(-50%);
    }
    .tl-compass.w {
      left: -6px;
      top: 50%;
      transform: translateY(-50%);
    }
    .tl-compass.e {
      right: -6px;
      top: 50%;
      transform: translateY(-50%);
    }

    /* AAA Soulsborne Boss Health Bar (Top-Center) */
    .tl-boss {
      position: absolute;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 5px;
      background:
        repeating-linear-gradient(
          180deg,
          rgba(255, 255, 255, 0.014) 0px,
          rgba(255, 255, 255, 0.014) 1px,
          transparent 1px,
          transparent 3px
        ),
        radial-gradient(ellipse at 50% 0%, rgba(44, 24, 28, 0.94) 0%, rgba(15, 13, 20, 0.95) 56%, rgba(8, 9, 15, 0.97) 100%);
      border: 2px solid #07090e;
      padding: 9px 18px 11px;
      min-width: 396px;
      width: min(490px, 48vw);
      max-width: 52vw;
      box-shadow:
        0 0 0 1px #362429,
        0 10px 30px rgba(0, 0, 0, 0.86),
        0 0 26px rgba(176, 36, 32, 0.16),
        inset 0 0 0 1px #70412f,
        inset 1px 1px 0 1px #b08249,
        inset -1px -1px 0 1px #422020,
        inset 0 0 0 3px #0c0d14;
      transition: box-shadow 180ms ease;
    }
    .tl-boss.visible { display: flex; }
    .tl-boss.boss-hit {
      animation: tl-boss-hit 280ms steps(4, end);
      box-shadow:
        0 0 0 1px #752424,
        0 10px 32px rgba(0, 0, 0, 0.9),
        0 0 32px rgba(240, 64, 48, 0.48),
        inset 0 0 0 1px #b84836,
        inset 1px 1px 0 1px #e29d5b,
        inset -1px -1px 0 1px #611d1c,
        inset 0 0 18px rgba(235, 58, 44, 0.3);
    }
    @keyframes tl-boss-hit {
      0% { transform: translateX(-50%) translate(0, 0); }
      20% { transform: translateX(-50%) translate(-4px, 1px); }
      45% { transform: translateX(-50%) translate(4px, -1px); }
      72% { transform: translateX(-50%) translate(-2px, 0); }
      100% { transform: translateX(-50%) translate(0, 0); }
    }

    .tl-boss-filigree {
      width: 78%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      pointer-events: none;
    }
    .tl-boss-filigree-line {
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, transparent, #8c6a3b 48%, #d4af6a);
    }
    .tl-boss-filigree-line.right {
      background: linear-gradient(90deg, #d4af6a, #8c6a3b 52%, transparent);
    }
    .tl-boss-filigree-gem {
      width: 4px;
      height: 4px;
      background: #e3ba68;
      transform: rotate(45deg);
      box-shadow: 0 0 5px rgba(240, 178, 76, 0.65);
      flex-shrink: 0;
    }

    .tl-boss-title-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }
    .tl-boss-name {
      font-family: "Palatino Linotype", "Book Antiqua", Georgia, "Times New Roman", serif;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 3.4px;
      padding-left: 3px;
      color: #f6d5be;
      text-transform: uppercase;
      text-shadow: 0 2px 0 #07080d, 0 0 14px rgba(224, 68, 50, 0.42);
      line-height: 1.1;
    }
    .tl-boss-subtitle {
      display: none;
      align-items: center;
      gap: 8px;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 2.6px;
      padding-left: 2px;
      color: #bfa074;
      text-transform: uppercase;
      text-shadow: 0 1px 0 #07080d;
      line-height: 1.1;
    }
    .tl-boss-subtitle.visible {
      display: inline-flex;
    }
    .tl-boss-subtitle::before,
    .tl-boss-subtitle::after {
      content: "";
      width: 14px;
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(191, 160, 116, 0.65));
    }
    .tl-boss-subtitle::after {
      background: linear-gradient(90deg, rgba(191, 160, 116, 0.65), transparent);
    }

    .tl-boss-bar-row {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 1px;
    }
    .tl-boss-cap {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.9));
    }
    .tl-boss-track {
      position: relative;
      flex: 1;
      height: 12px;
      background: linear-gradient(180deg, #0c070b 0%, #170d14 100%);
      border: 1px solid #754a36;
      box-shadow:
        0 0 0 1px #080a0f,
        inset 0 2px 5px rgba(0, 0, 0, 0.92),
        0 1px 0 rgba(212, 168, 96, 0.16);
      overflow: hidden;
    }
    .tl-boss-trail {
      position: absolute;
      top: 0;
      left: 0;
      bottom: 0;
      width: 100%;
      z-index: 1;
      background: linear-gradient(180deg, #ffe399 0%, #eca63d 52%, #ab5e14 100%);
      transition: width 680ms cubic-bezier(0.22, 1, 0.36, 1) 120ms;
    }
    .tl-boss-trail.no-transition {
      transition: none;
    }
    .tl-boss-fill {
      position: relative;
      z-index: 2;
      height: 100%;
      width: 100%;
      background: linear-gradient(180deg, #f05944 0%, #cc2824 40%, #8e1419 78%, #610c10 100%);
      box-shadow:
        inset 0 1px 0 rgba(255, 214, 192, 0.42),
        inset 0 -1px 0 rgba(56, 4, 8, 0.65),
        0 0 10px rgba(224, 48, 38, 0.45);
      transition: width 110ms ease-out;
      overflow: hidden;
    }
    .tl-boss-fill::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: -38%;
      width: 34%;
      background: linear-gradient(
        105deg,
        transparent 0%,
        rgba(255, 198, 128, 0.1) 34%,
        rgba(255, 224, 174, 0.34) 50%,
        rgba(255, 164, 96, 0.1) 66%,
        transparent 100%
      );
      animation: tl-boss-sheen 3.4s ease-in-out infinite;
      pointer-events: none;
    }
    @keyframes tl-boss-sheen {
      0% { left: -38%; }
      55%, 100% { left: 118%; }
    }
    .tl-boss-ticks {
      position: absolute;
      inset: 0;
      z-index: 3;
      pointer-events: none;
      background: linear-gradient(
        90deg,
        transparent calc(25% - 0.5px),
        rgba(8, 10, 16, 0.62) calc(25% - 0.5px),
        rgba(8, 10, 16, 0.62) calc(25% + 0.5px),
        rgba(232, 196, 126, 0.18) calc(25% + 0.5px),
        rgba(232, 196, 126, 0.18) calc(25% + 1.5px),
        transparent calc(25% + 1.5px),
        transparent calc(50% - 1px),
        rgba(8, 10, 16, 0.78) calc(50% - 1px),
        rgba(8, 10, 16, 0.78) calc(50% + 0.5px),
        rgba(236, 200, 130, 0.28) calc(50% + 0.5px),
        rgba(236, 200, 130, 0.28) calc(50% + 1.5px),
        transparent calc(50% + 1.5px),
        transparent calc(75% - 0.5px),
        rgba(8, 10, 16, 0.62) calc(75% - 0.5px),
        rgba(8, 10, 16, 0.62) calc(75% + 0.5px),
        rgba(232, 196, 126, 0.18) calc(75% + 0.5px),
        rgba(232, 196, 126, 0.18) calc(75% + 1.5px),
        transparent calc(75% + 1.5px)
      );
    }

    /* Cinematic AAA Area-Title Depth Descent Banner */
    .tl-banner {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      opacity: 0;
      transition: opacity 420ms ease;
      pointer-events: none;
    }
    .tl-banner.visible { opacity: 1; }
    .tl-banner-inner {
      position: relative;
      width: min(760px, 86vw);
      background:
        radial-gradient(ellipse at 50% 50%, rgba(16, 18, 28, 0.92) 0%, rgba(8, 11, 18, 0.84) 48%, rgba(6, 8, 14, 0) 100%),
        linear-gradient(90deg, transparent 0%, rgba(6, 9, 15, 0.72) 18%, rgba(8, 11, 19, 0.88) 50%, rgba(6, 9, 15, 0.72) 82%, transparent 100%);
      padding: 20px 64px 22px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .tl-banner-inner::before,
    .tl-banner-inner::after {
      content: "";
      position: absolute;
      left: 8%;
      right: 8%;
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(166, 130, 72, 0.42) 25%, rgba(228, 188, 108, 0.72) 50%, rgba(166, 130, 72, 0.42) 75%, transparent);
      pointer-events: none;
    }
    .tl-banner-inner::before { top: 0; }
    .tl-banner-inner::after { bottom: 0; }

    .tl-banner-emblem {
      position: relative;
      margin-bottom: 7px;
      filter: drop-shadow(0 0 10px rgba(255, 162, 54, 0.65));
      animation: tl-torch-flicker 0.65s steps(3, end) infinite;
    }
    .tl-banner-emblem::before {
      content: "";
      position: absolute;
      inset: -10px -16px -4px -16px;
      background: radial-gradient(circle at 50% 42%, rgba(255, 158, 52, 0.24) 0%, transparent 70%);
      pointer-events: none;
    }
    @keyframes tl-torch-flicker {
      0%, 100% { transform: scale(1); filter: drop-shadow(0 0 8px rgba(255, 154, 48, 0.56)); }
      33% { transform: scale(1.04, 0.98); filter: drop-shadow(0 0 13px rgba(255, 198, 82, 0.84)); }
      66% { transform: scale(0.98, 1.04); filter: drop-shadow(0 0 9px rgba(255, 138, 38, 0.65)); }
    }

    .tl-banner-rule {
      width: min(340px, 68vw);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      margin: 5px 0;
    }
    .tl-banner-rule-double {
      flex: 1;
      height: 3px;
      border-top: 1px solid rgba(214, 174, 98, 0.72);
      border-bottom: 1px solid rgba(132, 98, 48, 0.48);
      mask-image: linear-gradient(90deg, transparent, #000 55%, #000);
      -webkit-mask-image: linear-gradient(90deg, transparent, #000 55%, #000);
    }
    .tl-banner-rule-double.right {
      mask-image: linear-gradient(90deg, #000, #000 45%, transparent);
      -webkit-mask-image: linear-gradient(90deg, #000, #000 45%, transparent);
    }
    .tl-banner-rule-gem {
      width: 6px;
      height: 6px;
      background: linear-gradient(135deg, #fff0ba, #d8a246);
      transform: rotate(45deg);
      box-shadow: 0 0 8px rgba(246, 194, 94, 0.72), 0 0 0 1px #1d1307;
      flex-shrink: 0;
    }

    .tl-banner-depth {
      font-family: "Palatino Linotype", "Book Antiqua", Georgia, "Times New Roman", serif;
      font-size: 24px;
      font-weight: 700;
      letter-spacing: 5.5px;
      padding-left: 6px;
      color: #f8dfa6;
      text-shadow:
        0 2px 0 #070a10,
        0 4px 12px rgba(0, 0, 0, 0.85),
        0 0 22px rgba(246, 192, 96, 0.36);
      margin: 4px 0 3px;
      transition: letter-spacing 520ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .tl-banner.visible .tl-banner-depth {
      letter-spacing: 7.5px;
      padding-left: 8px;
    }
    .tl-banner-sub {
      font-family: "Palatino Linotype", "Book Antiqua", Georgia, serif;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 4.2px;
      padding-left: 4px;
      color: #b4c2d8;
      text-shadow: 0 1px 2px #06080f, 0 0 10px rgba(154, 180, 218, 0.2);
      margin: 2px 0 4px;
      text-transform: uppercase;
    }

    /* Polished Bottom-Right Forged-Iron & Tarnished-Brass Controls */
    .tl-bottom-right {
      position: absolute;
      right: 14px;
      bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
      pointer-events: none;
    }
    .tl-key-hint {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 1.3px;
      color: rgba(176, 190, 214, 0.76);
      background: linear-gradient(180deg, rgba(18, 24, 38, 0.72), rgba(9, 13, 22, 0.78));
      border: 1px solid #090c12;
      box-shadow:
        0 0 0 1px rgba(96, 76, 46, 0.38),
        inset 0 1px 0 rgba(186, 156, 102, 0.14),
        0 3px 10px rgba(0, 0, 0, 0.55);
      padding: 4px 8px;
      text-shadow: 0 1px 0 #070a10;
      opacity: 0.5;
      transition: opacity 240ms ease, color 240ms ease, box-shadow 240ms ease;
    }
    .tl-key-hint.manual {
      opacity: 0.94;
      color: #f0cf8e;
      box-shadow:
        0 0 0 1px rgba(178, 132, 64, 0.72),
        inset 0 1px 0 rgba(255, 224, 152, 0.24),
        0 0 10px rgba(235, 168, 66, 0.22),
        0 3px 10px rgba(0, 0, 0, 0.65);
    }
    .tl-sound-btn {
      position: relative;
      pointer-events: auto;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      font-family: inherit;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 1px;
      color: #cad5e8;
      background: linear-gradient(180deg, rgba(24, 32, 48, 0.88) 0%, rgba(11, 15, 24, 0.92) 100%);
      border: 1px solid #070a10;
      box-shadow:
        0 0 0 1px rgba(112, 86, 48, 0.72),
        inset 0 1px 0 rgba(204, 168, 106, 0.26),
        inset 0 -1px 0 rgba(48, 35, 18, 0.75),
        0 4px 12px rgba(0, 0, 0, 0.68);
      text-shadow: 0 1px 0 #070a10;
      transition: color 150ms ease, box-shadow 150ms ease, background 150ms ease, transform 120ms ease;
    }
    .tl-sound-btn::before,
    .tl-sound-btn::after {
      content: "";
      position: absolute;
      width: 3px;
      height: 3px;
      background: #9e7d46;
      box-shadow: inset 1px 1px 0 #e2c27e;
      pointer-events: none;
    }
    .tl-sound-btn::before { top: 2px; left: 2px; }
    .tl-sound-btn::after { bottom: 2px; right: 2px; }
    .tl-sound-btn:hover {
      color: #fae09e;
      background: linear-gradient(180deg, rgba(36, 44, 64, 0.94) 0%, rgba(16, 21, 32, 0.96) 100%);
      box-shadow:
        0 0 0 1px #c89d52,
        inset 0 1px 0 rgba(255, 224, 148, 0.38),
        inset 0 -1px 0 rgba(72, 52, 24, 0.85),
        0 0 14px rgba(240, 178, 72, 0.28),
        0 4px 14px rgba(0, 0, 0, 0.76);
    }
    .tl-sound-btn:active {
      transform: translateY(1px);
    }
    .tl-sound-btn.active {
      color: #d6e0f2;
    }
    .tl-sound-icon {
      display: inline-flex;
      align-items: center;
      color: #d6b16a;
    }

    /* ---- Gothic Game Over Overlay ---- */
    .tl-gameover {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: radial-gradient(ellipse at center, rgba(14, 8, 12, 0.72) 0%, rgba(4, 6, 11, 0.90) 100%);
      opacity: 0;
      pointer-events: none;
      transition: opacity 420ms ease;
      z-index: 40;
    }
    .tl-gameover.visible {
      opacity: 1;
      pointer-events: auto;
    }
    .tl-gameover-card {
      position: relative;
      min-width: 340px;
      padding: 26px 34px 24px;
      text-align: center;
      background:
        radial-gradient(120% 100% at 50% 0%, rgba(56, 22, 24, 0.42) 0%, rgba(10, 13, 21, 0.96) 72%);
      border: 2px solid #090c12;
      box-shadow:
        0 0 0 1px #9c7a42,
        inset 0 0 0 1px rgba(214, 168, 86, 0.25),
        0 18px 46px rgba(0, 0, 0, 0.88);
    }
    .tl-gameover-title {
      font-family: 'Cinzel', 'Palatino Linotype', 'Book Antiqua', Georgia, serif;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: 0.24em;
      color: #e45c4c;
      text-shadow: 0 2px 14px rgba(220, 48, 36, 0.5), 0 2px 0 #08090e;
      margin-bottom: 8px;
    }
    .tl-gameover-sub {
      font-size: 11px;
      letter-spacing: 0.2em;
      color: #b7a88e;
      text-transform: uppercase;
      margin-bottom: 18px;
    }
    .tl-gameover-stats {
      display: flex;
      justify-content: center;
      gap: 22px;
      margin-bottom: 22px;
      padding: 10px 0;
      border-top: 1px solid rgba(156, 122, 66, 0.35);
      border-bottom: 1px solid rgba(156, 122, 66, 0.35);
      font-size: 12px;
      color: #e6dac2;
      letter-spacing: 0.1em;
    }
    .tl-gameover-stats strong {
      display: block;
      font-size: 16px;
      color: #f6cf76;
      margin-top: 2px;
    }
    .tl-restart-btn {
      cursor: pointer;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: #fae4aa;
      padding: 10px 22px;
      background: linear-gradient(180deg, rgba(64, 46, 26, 0.94) 0%, rgba(28, 20, 14, 0.96) 100%);
      border: 1px solid #090c12;
      box-shadow:
        0 0 0 1px #b8914e,
        inset 0 1px 0 rgba(255, 224, 150, 0.35),
        0 6px 18px rgba(0, 0, 0, 0.72);
      transition: transform 120ms ease, box-shadow 160ms ease, color 160ms ease;
    }
    .tl-restart-btn:hover {
      color: #fff2cc;
      box-shadow:
        0 0 0 1px #e2b86a,
        inset 0 1px 0 rgba(255, 232, 168, 0.5),
        0 0 18px rgba(240, 174, 68, 0.35),
        0 6px 20px rgba(0, 0, 0, 0.8);
    }
    .tl-restart-btn:active {
      transform: translateY(1px);
    }
  `;
  document.head.appendChild(style);
}

const VALID_EVENT_KINDS = new Set(['gold', 'combat', 'heal', 'key', 'boss', 'info']);
const MAX_VISIBLE_EVENTS = 3;

const VALID_FLOAT_KINDS = new Set(['hit', 'crit', 'playerHit', 'heal', 'gold']);
const MAX_FLOATING_TEXTS = 18;
// Deterministic subtle horizontal scatter offsets so simultaneous hits never overlap
const FLOAT_SPREAD_X = [0, -0.24, 0.24, -0.14, 0.14, -0.32, 0.32, -0.08, 0.08];
const FLOAT_SPREAD_Z = [0, 0.18, -0.18, -0.24, 0.24, 0.10, -0.10, -0.16, 0.16];

// Tile constants matching src/dungeon.js TILE enum
const TILE_VOID = 0;
const TILE_FLOOR = 1;
const TILE_WALL = 2;
const TILE_DOOR = 3;
const TILE_LOCKED_DOOR = 4;
const TILE_STAIRS = 5;
const TILE_PILLAR = 6;
const TILE_GRATE = 7;
const TILE_CELL_BARS = 8;

function readGridCell(grid, gx, gz, width) {
  if (!grid) return TILE_VOID;
  const row = grid[gz];
  if (row !== undefined && typeof row === 'object') {
    return row[gx] ?? TILE_VOID;
  }
  return grid[gz * width + gx] ?? TILE_VOID;
}

function isCellExplored(explored, gx, gz, width, height) {
  if (!explored || gx < 0 || gz < 0 || gx >= width || gz >= height) return false;
  if (explored instanceof Set) {
    return explored.has(`${gx},${gz}`);
  }
  const row = explored[gz];
  if (row !== undefined && typeof row === 'object') {
    return !!row[gx];
  }
  return !!explored[gz * width + gx];
}

export function createHud(container, callbacks = {}) {
  injectStyles();

  const root = document.createElement('div');
  root.className = 'tl-hud-root';

  root.innerHTML = `
    <div class="tl-top-left">
      <div class="tl-panel">
        ${CORNERS_HTML}
        <div class="tl-row tl-row-header">
          <span class="tl-depth-wrap">
            <span class="tl-depth-pip" aria-hidden="true"></span>
            <span class="tl-depth">DEPTH 1</span>
          </span>
        </div>
        <div class="tl-vitality">
          <div class="tl-row">
            <div class="tl-hearts"></div>
            <span class="tl-hp-num"></span>
          </div>
          <div class="tl-hp-bar-track" aria-hidden="true">
            <div class="tl-hp-bar-trail"></div>
            <div class="tl-hp-bar-fill"></div>
          </div>
        </div>
        <div class="tl-row tl-row-stats">
          <span class="tl-stat gold">${SVG_COIN}<span class="tl-gold-val">0</span></span>
          <span class="tl-stat kills">${SVG_SKULL}<span class="tl-kills-val">0</span></span>
          <span class="tl-stat potions">${SVG_POTION}<span class="tl-potions-val">0</span></span>
          <span class="tl-key">${SVG_KEY}<span>KEY</span></span>
        </div>
      </div>
      <div class="tl-events" aria-live="polite"></div>
    </div>
    <div class="tl-boss">
      ${CORNERS_HTML}
      <div class="tl-boss-filigree" aria-hidden="true">
        <span class="tl-boss-filigree-line"></span>
        <span class="tl-boss-filigree-gem"></span>
        <span class="tl-boss-filigree-line right"></span>
      </div>
      <div class="tl-boss-title-wrap">
        <div class="tl-boss-name">CRYPT WARDEN</div>
        <div class="tl-boss-subtitle">KEEPER OF BONES</div>
      </div>
      <div class="tl-boss-bar-row">
        <span class="tl-boss-cap" aria-hidden="true">${SVG_BOSS_CAP_LEFT}</span>
        <div class="tl-boss-track">
          <div class="tl-boss-trail"></div>
          <div class="tl-boss-fill"></div>
          <div class="tl-boss-ticks"></div>
        </div>
        <span class="tl-boss-cap" aria-hidden="true">${SVG_BOSS_CAP_RIGHT}</span>
      </div>
      <div class="tl-boss-filigree" aria-hidden="true">
        <span class="tl-boss-filigree-line"></span>
        <span class="tl-boss-filigree-gem"></span>
        <span class="tl-boss-filigree-line right"></span>
      </div>
    </div>
    <div class="tl-minimap">
      ${CORNERS_HTML}
      <div class="tl-minimap-header">MAP</div>
      <div class="tl-minimap-frame">
        <span class="tl-compass n" aria-hidden="true">N</span>
        <span class="tl-compass e" aria-hidden="true">E</span>
        <span class="tl-compass s" aria-hidden="true">S</span>
        <span class="tl-compass w" aria-hidden="true">W</span>
        <canvas class="tl-minimap-canvas" width="148" height="148"></canvas>
      </div>
    </div>
    <div class="tl-banner">
      <div class="tl-banner-inner">
        <div class="tl-banner-emblem" aria-hidden="true">${SVG_TORCH}</div>
        <div class="tl-banner-rule" aria-hidden="true">
          <span class="tl-banner-rule-double"></span>
          <span class="tl-banner-rule-gem"></span>
          <span class="tl-banner-rule-double right"></span>
        </div>
        <div class="tl-banner-depth">DEPTH 1</div>
        <div class="tl-banner-sub">THE TORCHLIT CATACOMBS</div>
        <div class="tl-banner-rule" aria-hidden="true">
          <span class="tl-banner-rule-double"></span>
          <span class="tl-banner-rule-gem"></span>
          <span class="tl-banner-rule-double right"></span>
        </div>
      </div>
    </div>
    <div class="tl-gameover" aria-live="assertive">
      <div class="tl-gameover-card">
        ${CORNERS_HTML}
        <div class="tl-gameover-title">YOU HAVE FALLEN</div>
        <div class="tl-gameover-sub">THE TORCH FADES IN THE DEPTHS</div>
        <div class="tl-gameover-stats">
          <div>DEPTH<strong class="tl-go-depth">1</strong></div>
          <div>SLAIN<strong class="tl-go-kills">0</strong></div>
          <div>GOLD<strong class="tl-go-gold">0</strong></div>
        </div>
        <button type="button" class="tl-restart-btn">DESCEND AGAIN (R)</button>
      </div>
    </div>
    <div class="tl-bottom-right">
      <span class="tl-key-hint manual">WASD · SPACE/CLICK · E POTION</span>
      <button type="button" class="tl-sound-btn" aria-label="Toggle sound">
        <span class="tl-sound-icon">${SVG_SPEAKER_OFF}</span>
        <span class="tl-sound-label">click for sound</span>
      </button>
    </div>
  `;

  const hostContainer = container || document.body;
  const floatLayer = document.createElement('div');
  floatLayer.className = 'tl-float-layer';
  floatLayer.setAttribute('aria-hidden', 'true');
  hostContainer.appendChild(floatLayer);

  hostContainer.appendChild(root);

  const panelEl = root.querySelector('.tl-panel');
  const depthEl = root.querySelector('.tl-depth');
  const heartsEl = root.querySelector('.tl-hearts');
  const hpNumEl = root.querySelector('.tl-hp-num');
  const hpBarTrailEl = root.querySelector('.tl-hp-bar-trail');
  const hpBarFillEl = root.querySelector('.tl-hp-bar-fill');
  const goldStatEl = root.querySelector('.tl-stat.gold');
  const killsStatEl = root.querySelector('.tl-stat.kills');
  const potionsStatEl = root.querySelector('.tl-stat.potions');
  const goldEl = root.querySelector('.tl-gold-val');
  const killsEl = root.querySelector('.tl-kills-val');
  const potionsEl = root.querySelector('.tl-potions-val');
  const keyEl = root.querySelector('.tl-key');
  const eventsEl = root.querySelector('.tl-events');

  const minimapEl = root.querySelector('.tl-minimap');
  const minimapCanvas = root.querySelector('.tl-minimap-canvas');
  const minimapCtx = minimapCanvas.getContext('2d');

  const bossEl = root.querySelector('.tl-boss');
  const bossNameEl = root.querySelector('.tl-boss-name');
  const bossSubEl = root.querySelector('.tl-boss-subtitle');
  const bossTrailEl = root.querySelector('.tl-boss-trail');
  const bossFillEl = root.querySelector('.tl-boss-fill');

  const bannerEl = root.querySelector('.tl-banner');
  const bannerDepthEl = root.querySelector('.tl-banner-depth');
  const bannerSubEl = root.querySelector('.tl-banner-sub');

  const keyHintEl = root.querySelector('.tl-key-hint');
  const soundBtn = root.querySelector('.tl-sound-btn');
  const soundIconEl = root.querySelector('.tl-sound-icon');
  const soundLabelEl = root.querySelector('.tl-sound-label');
  const gameOverEl = root.querySelector('.tl-gameover');
  const goDepthEl = root.querySelector('.tl-go-depth');
  const goKillsEl = root.querySelector('.tl-go-kills');
  const goGoldEl = root.querySelector('.tl-go-gold');
  const restartBtn = root.querySelector('.tl-restart-btn');
  let onRestartHandler = null;

  restartBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (onRestartHandler) onRestartHandler();
  });

  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (callbacks.onToggleSound) callbacks.onToggleSound();
  });

  const activeTimers = new Set();
  function schedule(fn, ms) {
    const id = setTimeout(() => {
      activeTimers.delete(id);
      fn();
    }, ms);
    activeTimers.add(id);
    return id;
  }
  function cancelTimer(id) {
    if (id != null) {
      clearTimeout(id);
      activeTimers.delete(id);
    }
  }

  function triggerAnimClass(el, className, durationMs, timerStore, key) {
    if (!el) return;
    cancelTimer(timerStore[key]);
    el.classList.remove(className);
    // Force reflow so back-to-back triggers restart the keyframe cleanly
    void el.offsetWidth;
    el.classList.add(className);
    timerStore[key] = schedule(() => {
      el.classList.remove(className);
      timerStore[key] = null;
    }, durationMs);
  }

  let initialized = false;
  let lastHeartKey = '';
  let prevHp = null;
  let prevHpPct = null;
  let prevGold = 0;
  let prevKills = 0;
  let prevPotions = 0;
  let prevBossKey = '';
  let prevBossHp = null;
  let bannerTimer = null;
  let hasFractionalPlayerPos = false;
  let hasFractionalEnemyPos = false;
  const animTimers = {};
  const activeToasts = [];

  function renderHearts(hp, maxHp) {
    const safeMax = Math.max(1, Math.round(maxHp || 10));
    const safeHp = Math.max(0, Math.min(safeMax, hp ?? safeMax));
    // Display up to 8 crisp pixel hearts (each heart represents 1 HP if max<=8, or 2 HP if max>8)
    const perHeart = safeMax > 8 ? 2 : 1;
    const heartCount = Math.ceil(safeMax / perHeart);
    const pct = Math.max(0, Math.min(100, (safeHp / safeMax) * 100));
    const pctStr = `${pct.toFixed(1)}%`;

    const isLowHp = safeHp > 0 && safeHp <= 3;
    heartsEl.classList.toggle('low-hp', isLowHp);
    hpNumEl.classList.toggle('low-hp', isLowHp);
    panelEl.classList.toggle('low-hp', isLowHp);

    // Update crimson liquid vitality underline + delayed gold chip-damage trail
    hpBarFillEl.style.width = pctStr;
    if (!initialized || prevHpPct === null || pct > prevHpPct) {
      hpBarTrailEl.classList.add('no-transition');
      hpBarTrailEl.style.width = pctStr;
      void hpBarTrailEl.offsetWidth;
      hpBarTrailEl.classList.remove('no-transition');
    } else if (pct < prevHpPct) {
      hpBarTrailEl.style.width = pctStr;
    }
    prevHpPct = pct;

    if (initialized && prevHp !== null) {
      if (safeHp < prevHp) {
        heartsEl.classList.remove('hp-heal');
        triggerAnimClass(heartsEl, 'hp-hurt', 330, animTimers, 'hp');
        triggerAnimClass(panelEl, 'panel-hurt', 290, animTimers, 'panelHurt');
      } else if (safeHp > prevHp) {
        heartsEl.classList.remove('hp-hurt');
        triggerAnimClass(heartsEl, 'hp-heal', 470, animTimers, 'hp');
      }
    }
    prevHp = safeHp;

    const key = `${safeHp}/${safeMax}/${heartCount}`;
    if (key === lastHeartKey) return;
    lastHeartKey = key;

    let html = '';
    for (let i = 0; i < heartCount; i++) {
      const rem = safeHp - i * perHeart;
      if (rem >= perHeart) html += SVG_HEART_FULL;
      else if (rem > 0) html += SVG_HEART_HALF;
      else html += SVG_HEART_EMPTY;
    }
    heartsEl.innerHTML = html;
    hpNumEl.textContent = `${Math.ceil(safeHp)}/${safeMax}`;
  }

  function update(stats) {
    if (!stats) return;
    const depth = Math.max(1, Math.round(stats.depth || 1));
    depthEl.textContent = `DEPTH ${depth}`;

    renderHearts(stats.hp, stats.maxHp);

    const goldVal = Math.floor(stats.gold || 0);
    const killsVal = Math.floor(stats.kills || 0);
    const potionsVal = Math.floor(stats.potions || 0);

    goldEl.textContent = String(goldVal);
    killsEl.textContent = String(killsVal);
    potionsEl.textContent = String(potionsVal);

    if (initialized) {
      if (goldVal > prevGold) {
        triggerAnimClass(goldStatEl, 'tl-stat-pop', 390, animTimers, 'gold');
      }
      if (killsVal > prevKills) {
        triggerAnimClass(killsStatEl, 'tl-stat-pop', 390, animTimers, 'kills');
      }
      if (potionsVal > prevPotions) {
        triggerAnimClass(potionsStatEl, 'tl-stat-pop', 390, animTimers, 'potions');
      }
    }
    prevGold = goldVal;
    prevKills = killsVal;
    prevPotions = potionsVal;

    keyEl.classList.toggle('visible', !!stats.hasKey);

    // Soulsborne Boss HP bar (supports stats.boss object or flat bossHp/bossMaxHp fields)
    const boss = stats.boss;
    const bossHp = boss ? boss.hp : stats.bossHp;
    const bossMaxHp = boss ? boss.maxHp : stats.bossMaxHp;
    const bossName = (boss && boss.name) || stats.bossName || 'CRYPT WARDEN';
    const rawSubtitle = (boss && boss.subtitle) || stats.bossSubtitle || '';
    const bossSubtitle = resolveBossSubtitle(bossName, rawSubtitle);

    if (typeof bossHp === 'number' && typeof bossMaxHp === 'number' && bossMaxHp > 0 && bossHp > 0) {
      const pct = Math.max(0, Math.min(100, (bossHp / bossMaxHp) * 100));
      const pctStr = `${pct.toFixed(1)}%`;
      const bossKey = `${bossName}|${bossMaxHp}`;
      const isNewBoss = !bossEl.classList.contains('visible') || bossKey !== prevBossKey;

      bossEl.classList.add('visible');
      bossNameEl.textContent = bossName;
      if (bossSubtitle) {
        bossSubEl.textContent = bossSubtitle;
        bossSubEl.classList.add('visible');
      } else {
        bossSubEl.textContent = '';
        bossSubEl.classList.remove('visible');
      }

      bossFillEl.style.width = pctStr;

      if (isNewBoss || (prevBossHp !== null && bossHp > prevBossHp)) {
        bossTrailEl.classList.add('no-transition');
        bossTrailEl.style.width = pctStr;
        void bossTrailEl.offsetWidth;
        bossTrailEl.classList.remove('no-transition');
      } else if (prevBossHp !== null && bossHp < prevBossHp) {
        bossTrailEl.style.width = pctStr;
        triggerAnimClass(bossEl, 'boss-hit', 290, animTimers, 'bossHit');
      }

      prevBossKey = bossKey;
      prevBossHp = bossHp;
    } else {
      bossEl.classList.remove('visible');
      bossEl.classList.remove('boss-hit');
      prevBossKey = '';
      prevBossHp = null;
    }

    initialized = true;
  }

  function updateMinimap(data) {
    if (!data || !data.grid || !data.width || !data.height || !minimapCtx) return;

    const width = Math.max(1, Math.floor(data.width));
    const height = Math.max(1, Math.floor(data.height));
    const grid = data.grid;
    const explored = data.explored;

    if (!minimapEl.classList.contains('visible')) {
      minimapEl.classList.add('visible');
    }

    const cw = minimapCanvas.width;
    const ch = minimapCanvas.height;
    const ctx = minimapCtx;
    ctx.imageSmoothingEnabled = false;

    const pad = 4;
    const tilePx = Math.max(2, Math.floor(Math.min((cw - pad * 2) / width, (ch - pad * 2) / height)));
    const mapW = width * tilePx;
    const mapH = height * tilePx;
    const offsetX = Math.floor((cw - mapW) / 2);
    const offsetY = Math.floor((ch - mapH) / 2);

    const hasPlayer = typeof data.playerGx === 'number' && typeof data.playerGz === 'number';
    if (hasPlayer && (!Number.isInteger(data.playerGx) || !Number.isInteger(data.playerGz))) {
      hasFractionalPlayerPos = true;
    }

    const toPixelX = (gx, isTileCenter = true) =>
      offsetX + (isTileCenter ? (gx + 0.5) * tilePx : gx * tilePx);
    const toPixelY = (gz, isTileCenter = true) =>
      offsetY + (isTileCenter ? (gz + 0.5) * tilePx : gz * tilePx);

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.006);
    const flicker = 0.88 + 0.08 * Math.sin(nowMs * 0.015) + 0.04 * Math.sin(nowMs * 0.031);

    // 1. Clear to transparent so torchlight vision cone & halo mask strictly to explored floor tiles
    ctx.clearRect(0, 0, cw, ch);

    // 2. Render explored FLOOR tiles first (for strict floor-masked torchlight cone/halo)
    for (let gz = 0; gz < height; gz++) {
      const py = offsetY + gz * tilePx;
      for (let gx = 0; gx < width; gx++) {
        if (!isCellExplored(explored, gx, gz, width, height)) continue;
        const tile = readGridCell(grid, gx, gz, width);
        if (tile === TILE_VOID || tile === TILE_WALL) continue;

        const px = offsetX + gx * tilePx;
        if (tile === TILE_GRATE) {
          ctx.fillStyle = '#202c3f';
          ctx.fillRect(px, py, tilePx, tilePx);
          if (tilePx >= 3) {
            ctx.fillStyle = '#121926';
            ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
          }
        } else if (tile === TILE_DOOR) {
          ctx.fillStyle = '#332b29';
          ctx.fillRect(px, py, tilePx, tilePx);
          ctx.fillStyle = '#5c4938';
          ctx.fillRect(px, py, tilePx, 1);
        } else {
          // Subtle checkerboard stone slate variation for clean room readability
          ctx.fillStyle = ((gx + gz) & 1) === 0 ? '#1b2434' : '#1f2a3c';
          ctx.fillRect(px, py, tilePx, tilePx);
        }
      }
    }

    // 3. Warm flickering torchlight vision cone & halo masked STRICTLY to explored floors
    let heroPx = 0;
    let heroPy = 0;
    const angle = typeof data.playerAngle === 'number' ? data.playerAngle : 0;
    const fwdX = Math.sin(angle);
    const fwdY = Math.cos(angle);

    if (hasPlayer) {
      heroPx = Math.round(toPixelX(data.playerGx, !hasFractionalPlayerPos));
      heroPy = Math.round(toPixelY(data.playerGz, !hasFractionalPlayerPos));

      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';

      // Warm ambient torchlight halo around hero
      const haloRadius = Math.max(15, tilePx * 5.0) * (0.96 + 0.04 * flicker);
      const haloGrad = ctx.createRadialGradient(heroPx, heroPy, 1, heroPx, heroPy, haloRadius);
      haloGrad.addColorStop(0, `rgba(255, 178, 76, ${(0.34 * flicker).toFixed(3)})`);
      haloGrad.addColorStop(0.5, `rgba(255, 138, 44, ${(0.14 * flicker).toFixed(3)})`);
      haloGrad.addColorStop(1, 'rgba(255, 112, 28, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(heroPx, heroPy, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // Directional flickering torchlight vision cone following playerAngle
      const coneLen = Math.max(22, tilePx * 7.8) * (0.95 + 0.05 * flicker);
      const facingRad = Math.atan2(fwdY, fwdX);
      const halfCone = 0.68; // ~39 deg each side
      const coneGrad = ctx.createRadialGradient(heroPx, heroPy, 1, heroPx, heroPy, coneLen);
      coneGrad.addColorStop(0, `rgba(255, 206, 108, ${(0.38 * flicker).toFixed(3)})`);
      coneGrad.addColorStop(0.45, `rgba(255, 158, 56, ${(0.2 * flicker).toFixed(3)})`);
      coneGrad.addColorStop(1, 'rgba(255, 124, 34, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(heroPx, heroPy);
      ctx.arc(heroPx, heroPy, coneLen, facingRad - halfCone, facingRad + halfCone);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 4. Render explored WALLS, PILLARS, and CELL BARS on top with Diablo-style NW bevel highlights
    for (let gz = 0; gz < height; gz++) {
      const py = offsetY + gz * tilePx;
      for (let gx = 0; gx < width; gx++) {
        if (!isCellExplored(explored, gx, gz, width, height)) continue;
        const tile = readGridCell(grid, gx, gz, width);
        const px = offsetX + gx * tilePx;

        if (tile === TILE_WALL) {
          // Dark slate wall body
          ctx.fillStyle = '#2d394e';
          ctx.fillRect(px, py, tilePx, tilePx);

          // Brighter north-west bevel highlight + deeper south-east shadow edge
          const northWall = gz > 0 && readGridCell(grid, gx, gz - 1, width) === TILE_WALL;
          const westWall = gx > 0 && readGridCell(grid, gx - 1, gz, width) === TILE_WALL;
          const southWall = gz < height - 1 && readGridCell(grid, gx, gz + 1, width) === TILE_WALL;
          const eastWall = gx < width - 1 && readGridCell(grid, gx + 1, gz, width) === TILE_WALL;

          if (!northWall) {
            ctx.fillStyle = '#5a6f8f';
            ctx.fillRect(px, py, tilePx, 1);
          }
          if (!westWall) {
            ctx.fillStyle = '#506482';
            ctx.fillRect(px, py, 1, tilePx);
          }
          if (!northWall && !westWall) {
            ctx.fillStyle = '#758eb2';
            ctx.fillRect(px, py, 1, 1);
          }
          if (tilePx >= 3) {
            if (!southWall) {
              ctx.fillStyle = '#18202e';
              ctx.fillRect(px, py + tilePx - 1, tilePx, 1);
            }
            if (!eastWall) {
              ctx.fillStyle = '#1d2636';
              ctx.fillRect(px + tilePx - 1, py, 1, tilePx);
            }
          }
        } else if (tile === TILE_PILLAR) {
          if (tilePx >= 4) {
            ctx.fillStyle = '#151c29';
            ctx.fillRect(px + 1, py + 1, tilePx - 1, tilePx - 1);
            ctx.fillStyle = '#485b78';
            ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
            ctx.fillStyle = '#6d84a6';
            ctx.fillRect(px + 1, py + 1, tilePx - 2, 1);
            ctx.fillRect(px + 1, py + 1, 1, tilePx - 2);
          } else {
            ctx.fillStyle = '#556a8a';
            ctx.fillRect(px, py, tilePx, tilePx);
          }
        } else if (tile === TILE_CELL_BARS) {
          ctx.fillStyle = '#546885';
          ctx.fillRect(px, py, tilePx, Math.max(1, Math.floor(tilePx / 2)));
          ctx.fillStyle = '#7a91b2';
          ctx.fillRect(px, py, tilePx, 1);
        }
      }
    }

    // 5. Composite unexplored dark obsidian backdrop strictly behind explored geometry
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#070a11';
    ctx.fillRect(0, 0, cw, ch);
    ctx.restore();

    // 6. Closed locked door (forged iron & amber seal if explored or adjacent)
    if (data.lockedDoor && !data.lockedDoor.open) {
      const dgx = Math.floor(data.lockedDoor.gx);
      const dgz = Math.floor(data.lockedDoor.gz);
      const doorVisible =
        isCellExplored(explored, dgx, dgz, width, height) ||
        isCellExplored(explored, dgx + 1, dgz, width, height) ||
        isCellExplored(explored, dgx - 1, dgz, width, height) ||
        isCellExplored(explored, dgx, dgz + 1, width, height) ||
        isCellExplored(explored, dgx, dgz - 1, width, height);
      if (doorVisible) {
        const dx = offsetX + dgx * tilePx;
        const dy = offsetY + dgz * tilePx;
        ctx.fillStyle = '#3b1910';
        ctx.fillRect(dx - 1, dy - 1, tilePx + 2, tilePx + 2);
        ctx.fillStyle = '#c46432';
        ctx.fillRect(dx, dy, tilePx, tilePx);
        ctx.fillStyle = '#ffd56e';
        ctx.fillRect(dx + Math.floor(tilePx / 2), dy + Math.floor(tilePx / 2), 1, 1);
      }
    }

    // 7. Unopened chests (glinting burnished gold dots)
    if (Array.isArray(data.chests)) {
      for (let i = 0; i < data.chests.length; i++) {
        const chest = data.chests[i];
        if (!chest || chest.opened) continue;
        const cgx = Math.floor(chest.gx);
        const cgz = Math.floor(chest.gz);
        if (!isCellExplored(explored, cgx, cgz, width, height)) continue;
        const cx = Math.round(toPixelX(cgx, true));
        const cy = Math.round(toPixelY(cgz, true));
        ctx.fillStyle = '#472a08';
        ctx.fillRect(cx - 2, cy - 2, 4, 4);
        ctx.fillStyle = '#f2be49';
        ctx.fillRect(cx - 1, cy - 1, 2, 2);
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(cx - 1, cy - 1, 1, 1);
      }
    }

    // 8. Stairs (pulsing cyan-gold descent beacon if explored)
    if (data.stairsPos) {
      const sgx = Math.floor(data.stairsPos.gx);
      const sgz = Math.floor(data.stairsPos.gz);
      if (isCellExplored(explored, sgx, sgz, width, height)) {
        const sx = Math.round(toPixelX(sgx, true));
        const sy = Math.round(toPixelY(sgz, true));
        const beaconR = 5.5 + pulse * 3.5;
        const stGrad = ctx.createRadialGradient(sx, sy, 1, sx, sy, beaconR);
        stGrad.addColorStop(0, `rgba(92, 232, 245, ${(0.42 + pulse * 0.24).toFixed(2)})`);
        stGrad.addColorStop(1, 'rgba(92, 232, 245, 0)');
        ctx.fillStyle = stGrad;
        ctx.beginPath();
        ctx.arc(sx, sy, beaconR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#071018';
        ctx.fillRect(sx - 3, sy - 3, 7, 7);
        ctx.fillStyle = '#edc058';
        ctx.fillRect(sx - 2, sy - 2, 5, 5);
        ctx.fillStyle = '#4de2ee';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
        ctx.fillStyle = '#d9fdff';
        ctx.fillRect(sx - 1, sy - 1, 2, 1);
        ctx.fillRect(sx, sy, 1, 1);
      }
    }

    // 9. Uncollected key (pulsing gilded beacon if explored)
    if (data.keyPos) {
      const kgx = Math.floor(data.keyPos.gx);
      const kgz = Math.floor(data.keyPos.gz);
      if (isCellExplored(explored, kgx, kgz, width, height)) {
        const kx = Math.round(toPixelX(kgx, true));
        const ky = Math.round(toPixelY(kgz, true));
        const keyR = 5.5 + pulse * 3.8;
        const kGrad = ctx.createRadialGradient(kx, ky, 1, kx, ky, keyR);
        kGrad.addColorStop(0, `rgba(255, 218, 92, ${(0.48 + pulse * 0.28).toFixed(2)})`);
        kGrad.addColorStop(1, 'rgba(255, 192, 48, 0)');
        ctx.fillStyle = kGrad;
        ctx.beginPath();
        ctx.arc(kx, ky, keyR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#402605';
        ctx.fillRect(kx - 2, ky - 2, 5, 5);
        ctx.fillStyle = pulse > 0.5 ? '#ffec8f' : '#f2bd46';
        ctx.fillRect(kx - 1, ky - 1, 3, 3);
        ctx.fillStyle = '#fffbe0';
        ctx.fillRect(kx, ky, 1, 1);
      }
    }

    // 10. Nearby enemies & pulsing boss beacon (within explored tiles)
    if (Array.isArray(data.enemies)) {
      for (let i = 0; i < data.enemies.length; i++) {
        const enemy = data.enemies[i];
        if (!enemy || typeof enemy.gx !== 'number' || typeof enemy.gz !== 'number') continue;
        const egx = Math.floor(enemy.gx);
        const egz = Math.floor(enemy.gz);
        if (!isCellExplored(explored, egx, egz, width, height)) continue;

        if (!Number.isInteger(enemy.gx) || !Number.isInteger(enemy.gz)) {
          hasFractionalEnemyPos = true;
        }
        const ex = Math.round(toPixelX(enemy.gx, !hasFractionalEnemyPos));
        const ey = Math.round(toPixelY(enemy.gz, !hasFractionalEnemyPos));

        if (enemy.isBoss) {
          // Pulsing crimson-ember boss beacon + crowned skull pip
          const bossR = 6.5 + pulse * 4.2;
          const bGrad = ctx.createRadialGradient(ex, ey, 1, ex, ey, bossR);
          bGrad.addColorStop(0, `rgba(245, 58, 48, ${(0.52 + pulse * 0.3).toFixed(2)})`);
          bGrad.addColorStop(1, 'rgba(210, 32, 28, 0)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(ex, ey, bossR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#180709';
          ctx.fillRect(ex - 3, ey - 3, 7, 7);
          ctx.fillStyle = pulse > 0.5 ? '#ff584a' : '#d6302a';
          ctx.fillRect(ex - 2, ey - 2, 5, 4);
          ctx.fillStyle = '#ffd56b';
          ctx.fillRect(ex - 1, ey - 2, 3, 1);
          ctx.fillRect(ex - 1, ey + 2, 3, 1);
          ctx.fillStyle = '#120507';
          ctx.fillRect(ex - 1, ey - 1, 1, 1);
          ctx.fillRect(ex + 1, ey - 1, 1, 1);
        } else {
          // Crisp crimson pip for regular enemy
          ctx.fillStyle = 'rgba(34, 8, 12, 0.92)';
          ctx.fillRect(ex - 2, ey - 2, 4, 4);
          ctx.fillStyle = 'rgba(226, 72, 72, 0.9)';
          ctx.fillRect(ex - 1, ey - 1, 2, 2);
        }
      }
    }

    // 11. Hero: crisp amber-gold diamond + directional facing tick
    if (hasPlayer) {
      const tipX = Math.round(heroPx + fwdX * 4.5);
      const tipY = Math.round(heroPy + fwdY * 4.5);
      const midX = Math.round(heroPx + fwdX * 2.8);
      const midY = Math.round(heroPy + fwdY * 2.8);
      ctx.fillStyle = '#120b05';
      ctx.fillRect(tipX - 1, tipY - 1, 3, 3);
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(midX, midY, 1, 1);
      ctx.fillRect(tipX, tipY, 1, 1);

      // Dark forged outline diamond
      ctx.fillStyle = '#0e0904';
      ctx.fillRect(heroPx - 1, heroPy - 3, 3, 7);
      ctx.fillRect(heroPx - 3, heroPy - 1, 7, 3);
      ctx.fillRect(heroPx - 2, heroPy - 2, 5, 5);

      // Warm amber diamond body
      ctx.fillStyle = '#ffae38';
      ctx.fillRect(heroPx, heroPy - 2, 1, 5);
      ctx.fillRect(heroPx - 2, heroPy, 5, 1);
      ctx.fillRect(heroPx - 1, heroPy - 1, 3, 3);

      // Bright ivory core pixel
      ctx.fillStyle = '#fff6cf';
      ctx.fillRect(heroPx, heroPy, 1, 1);
    }

    // 12. Subtle radial obsidian vignette fading unexplored outer edges smoothly into the bezel
    const vig = ctx.createRadialGradient(
      cw * 0.5,
      ch * 0.5,
      cw * 0.32,
      cw * 0.5,
      ch * 0.5,
      cw * 0.72
    );
    vig.addColorStop(0, 'rgba(6, 8, 14, 0)');
    vig.addColorStop(0.68, 'rgba(6, 8, 14, 0.22)');
    vig.addColorStop(1, 'rgba(5, 7, 12, 0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);
  }

  function removeToastRecord(record) {
    if (!record || record.removed) return;
    record.removed = true;
    cancelTimer(record.fadeTimer);
    cancelTimer(record.removeTimer);
    const idx = activeToasts.indexOf(record);
    if (idx !== -1) activeToasts.splice(idx, 1);
    if (record.el.parentNode) record.el.parentNode.removeChild(record.el);
  }

  function pushEvent(text, kind = 'info') {
    if (!text) return;
    const safeKind = VALID_EVENT_KINDS.has(kind) ? kind : 'info';

    while (activeToasts.length >= MAX_VISIBLE_EVENTS) {
      removeToastRecord(activeToasts[0]);
    }

    const el = document.createElement('div');
    el.className = `tl-event tl-event-${safeKind}`;
    const pip = document.createElement('span');
    pip.className = 'tl-event-pip';
    const label = document.createElement('span');
    label.textContent = String(text);
    el.appendChild(pip);
    el.appendChild(label);
    eventsEl.appendChild(el);

    // Trigger crisp CSS entrance transition
    void el.offsetWidth;
    el.classList.add('visible');

    const record = {
      el,
      removed: false,
      fadeTimer: null,
      removeTimer: null,
    };

    record.fadeTimer = schedule(() => {
      el.classList.remove('visible');
      el.classList.add('fading');
    }, 1820);

    record.removeTimer = schedule(() => {
      removeToastRecord(record);
    }, 2220);

    activeToasts.push(record);
  }

  function showDepthBanner(depth, subtitle) {
    const safeDepth = Math.max(1, Math.round(depth || 1));
    const sub = subtitle || DEPTH_TITLES[(safeDepth - 1) % DEPTH_TITLES.length];
    bannerDepthEl.textContent = `DEPTH ${safeDepth}`;
    bannerSubEl.textContent = sub;
    bannerEl.classList.add('visible');

    cancelTimer(bannerTimer);
    bannerTimer = schedule(() => {
      bannerEl.classList.remove('visible');
      bannerTimer = null;
    }, 2200);
  }

  function setSoundState(unlocked, muted) {
    if (!unlocked) {
      soundBtn.classList.remove('active');
      soundIconEl.innerHTML = SVG_SPEAKER_OFF;
      soundLabelEl.textContent = 'click for sound';
    } else if (muted) {
      soundBtn.classList.add('active');
      soundIconEl.innerHTML = SVG_SPEAKER_OFF;
      soundLabelEl.textContent = 'SOUND OFF';
    } else {
      soundBtn.classList.add('active');
      soundIconEl.innerHTML = SVG_SPEAKER_ON;
      soundLabelEl.textContent = 'SOUND ON';
    }
  }

  // ---- 3D-Projected Floating Combat Damage & Loot Numbers Pool ----
  const floatPool = new Array(MAX_FLOATING_TEXTS);
  for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
    const el = document.createElement('div');
    el.className = 'tl-float-num tl-float-hit';
    floatLayer.appendChild(el);
    floatPool[i] = {
      el,
      active: false,
      wx: 0,
      wy: 0,
      wz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      decel: 3.1,
      age: 0,
      life: 0.75,
      kind: 'hit',
      isCrit: false,
    };
  }
  let floatSeq = 0;
  let floatProjVec = null;

  function spawnFloatingText(worldX, worldY, worldZ, text, kind = 'hit') {
    if (text == null || text === '') return;
    const safeKind = VALID_FLOAT_KINDS.has(kind) ? kind : 'hit';

    // Pick first inactive slot, or recycle the oldest active slot
    let slot = null;
    let oldest = floatPool[0];
    let oldestFrac = -1;
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      const item = floatPool[i];
      if (!item.active) {
        slot = item;
        break;
      }
      const frac = item.age / (item.life || 0.75);
      if (frac > oldestFrac) {
        oldestFrac = frac;
        oldest = item;
      }
    }
    if (!slot) slot = oldest;

    const seq = floatSeq++;
    const spreadIdx = seq % FLOAT_SPREAD_X.length;
    const sx = FLOAT_SPREAD_X[spreadIdx];
    const sz = FLOAT_SPREAD_Z[spreadIdx];
    const isCrit = safeKind === 'crit';

    slot.active = true;
    slot.kind = safeKind;
    slot.isCrit = isCrit;
    slot.wx = (Number(worldX) || 0) + sx * 0.65;
    slot.wy = (Number(worldY) || 1.2) + (isCrit ? 0.14 : 0);
    slot.wz = (Number(worldZ) || 0) + sz * 0.65;
    slot.vx = sx * 1.15;
    slot.vz = sz * 1.15;
    slot.vy = isCrit ? 2.65 : (safeKind === 'hit' ? 2.25 : (safeKind === 'playerHit' ? 2.05 : 1.85));
    slot.decel = isCrit ? 3.4 : 3.0;
    slot.age = 0;
    slot.life = isCrit ? 0.85 : (safeKind === 'heal' || safeKind === 'gold' ? 0.82 : 0.75);

    slot.el.textContent = String(text);
    slot.el.className = `tl-float-num tl-float-${safeKind}`;
    slot.el.style.display = 'none';
  }

  function updateFloatingTexts(camera, dt) {
    if (!camera) return;
    const safeDt = Math.max(0, Math.min(Number(dt) || 0, 0.05));
    const T = globalThis.THREE;
    if (!floatProjVec && T && T.Vector3) {
      floatProjVec = new T.Vector3();
    }
    if (!floatProjVec) return;

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const drag = Math.exp(-3.4 * safeDt);

    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      const item = floatPool[i];
      if (!item.active) continue;

      item.age += safeDt;
      if (item.age >= item.life) {
        item.active = false;
        item.el.style.display = 'none';
        continue;
      }

      // Smooth parabolic pop-up with upward deceleration & gentle lateral drift
      item.wx += item.vx * safeDt;
      item.wy += item.vy * safeDt;
      item.wz += item.vz * safeDt;
      item.vx *= drag;
      item.vz *= drag;
      item.vy = Math.max(0.12, item.vy - item.decel * safeDt);

      floatProjVec.set(item.wx, item.wy, item.wz).project(camera);
      if (floatProjVec.z < -1 || floatProjVec.z > 1) {
        item.el.style.display = 'none';
        continue;
      }

      const px = (floatProjVec.x * 0.5 + 0.5) * vw;
      const py = (-floatProjVec.y * 0.5 + 0.5) * vh;

      const t = item.age / item.life;
      // Fast pop-in scale: 0.6 -> 1.15 -> 1.0 (punchier pop-bounce on crit: 0.6 -> 1.26 -> 1.04)
      const peakScale = item.isCrit ? 1.26 : 1.15;
      const holdScale = item.isCrit ? 1.04 : 1.0;
      let scale;
      if (t < 0.14) {
        const u = t / 0.14;
        const easeOut = 1 - (1 - u) * (1 - u);
        scale = 0.6 + (peakScale - 0.6) * easeOut;
      } else if (t < 0.30) {
        const u = (t - 0.14) / 0.16;
        const ease = u * u * (3 - 2 * u);
        scale = peakScale + (holdScale - peakScale) * ease;
      } else if (t > 0.65) {
        const u = (t - 0.65) / 0.35;
        scale = holdScale - 0.06 * u;
      } else {
        scale = holdScale;
      }

      // Clean opacity fade in final 35% (quick entrance pop in first 6%)
      let opacity = 1.0;
      if (t < 0.06) {
        opacity = 0.68 + 0.32 * (t / 0.06);
      } else if (t > 0.65) {
        const fadeU = (t - 0.65) / 0.35;
        opacity = Math.max(0, 1 - fadeU * fadeU);
      }

      const st = item.el.style;
      st.display = 'block';
      st.opacity = opacity.toFixed(3);
      st.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    }
  }

  function clearFloatingTexts() {
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      const item = floatPool[i];
      item.active = false;
      item.age = 0;
      item.el.style.display = 'none';
    }
  }

  function showGameOver(stats, onRestart) {
    onRestartHandler = typeof onRestart === 'function' ? onRestart : null;
    if (stats) {
      goDepthEl.textContent = String(Math.max(1, Math.round(stats.depth || 1)));
      goKillsEl.textContent = String(Math.floor(stats.kills || 0));
      goGoldEl.textContent = String(Math.floor(stats.gold || 0));
    }
    gameOverEl.classList.add('visible');
  }

  function hideGameOver() {
    gameOverEl.classList.remove('visible');
  }

  function dispose() {
    for (const id of activeTimers) {
      clearTimeout(id);
    }
    activeTimers.clear();
    activeToasts.length = 0;
    clearFloatingTexts();
    if (floatLayer.parentNode) floatLayer.parentNode.removeChild(floatLayer);
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  return {
    update,
    updateMinimap,
    pushEvent,
    showDepthBanner,
    setSoundState,
    spawnFloatingText,
    updateFloatingTexts,
    clearFloatingTexts,
    showGameOver,
    hideGameOver,
    dispose,
  };
}
