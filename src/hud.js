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

const SVG_HEART_FULL = `<svg viewBox="0 0 9 8" width="15" height="13" shape-rendering="crispEdges"><path fill="#1b090e" d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1V0z"/><path fill="#d83a3e" d="M1 1h2v1h1v1h1V2h1V1h2v3H7v1H6v1H5v1H4V6H3V5H2V4H1V1z"/><path fill="#9d1c24" d="M7 3h1v1H7V3zM6 4h1v1H6V4zM5 5h1v1H5V5zM4 6h1v1H4V6z"/><path fill="#ff9888" d="M2 2h1v1H2z"/></svg>`;
const SVG_HEART_HALF = `<svg viewBox="0 0 9 8" width="15" height="13" shape-rendering="crispEdges"><path fill="#1b090e" d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1V0z"/><path fill="#232c3d" d="M5 2h1V1h2v3H7v1H6v1H5v1H4V3h1V2z"/><path fill="#d83a3e" d="M1 1h2v1h1v5H3V6H2V5H1V4H1V1z"/><path fill="#ff9888" d="M2 2h1v1H2z"/></svg>`;
const SVG_HEART_EMPTY = `<svg viewBox="0 0 9 8" width="15" height="13" shape-rendering="crispEdges"><path fill="#141926" d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1V0z"/><path fill="#252f43" d="M1 1h2v1h1v1h1V2h1V1h2v3H7v1H6v1H5v1H4V6H3V5H2V4H1V1z"/><path fill="#1b2232" d="M2 2h1v2H2V2zm4 0h1v2H6V2z"/></svg>`;
const SVG_COIN = `<svg viewBox="0 0 8 8" width="13" height="13" shape-rendering="crispEdges"><path fill="#4a2e0a" d="M2 0h4v1h1v1h1v4H7v1H6v1H2V7H1V6H0V2h1V1h1V0z"/><path fill="#e7b244" d="M2 1h4v1h1v4H6v1H2V6H1V2h1V1z"/><path fill="#b87e22" d="M5 3h1v3H5V3zM3 5h2v1H3V5z"/><path fill="#ffe491" d="M2 2h1v3H2V2zm1-1h2v1H3V1z"/></svg>`;
const SVG_SKULL = `<svg viewBox="0 0 8 8" width="13" height="13" shape-rendering="crispEdges"><path fill="#181f2c" d="M2 0h4v1h1v4H6v1H5v1H3V6H2V5H1V1h1V0z"/><path fill="#c6d0e0" d="M2 1h4v3H5v2H3V4H2V1z"/><path fill="#8e9bb0" d="M5 1h1v3H5V1z"/><path fill="#121824" d="M2 2h1v1H2V2zm3 0h1v1H5V2zM3 5h1v1H3V5z"/></svg>`;
const SVG_POTION = `<svg viewBox="0 0 8 8" width="13" height="13" shape-rendering="crispEdges"><path fill="#1f1422" d="M3 0h2v2h1v1h1v4H6v1H2V7H1V3h1V2h1V0z"/><path fill="#9eb4c7" d="M3 1h2v1H3V1z"/><path fill="#c83f62" d="M2 3h4v4H2V3z"/><path fill="#942343" d="M5 4h1v3H5V4z"/><path fill="#f596ad" d="M2 4h1v2H2V4z"/></svg>`;
const SVG_KEY = `<svg viewBox="0 0 10 8" width="15" height="12" shape-rendering="crispEdges"><path fill="#3f2606" d="M1 1h3v1h1v1h5v2H8v2H7V5H6v1H5V5H4v1H1V5H0V2h1V1z"/><path fill="#ffd15c" d="M1 2h2v3H1V2zm2 1h6v1H3V3zm4 1h1v2H7V4z"/><path fill="#fff3b8" d="M1 2h1v1H1V2zm3 1h4v1H4V3z"/></svg>`;
const SVG_SPEAKER_ON = `<svg viewBox="0 0 9 8" width="12" height="11" shape-rendering="crispEdges"><path fill="currentColor" d="M0 2h2v4H0V2zm2-1h2v6H2V1zm3 1h1v4H5V2zm2-1h1v6H7V1z"/></svg>`;
const SVG_SPEAKER_OFF = `<svg viewBox="0 0 9 8" width="12" height="11" shape-rendering="crispEdges"><path fill="currentColor" d="M0 2h2v4H0V2zm2-1h2v6H2V1zm3 1h1v1H5V2zm2 0h1v1H7V2zm-1 1h1v2H6V3zm-1 2h1v1H5V5zm2 0h1v1H7V5z"/></svg>`;
const SVG_TORCH = `<svg viewBox="0 0 9 13" width="13" height="19" shape-rendering="crispEdges"><path class="tl-torch-flame-outer" fill="#e86a24" d="M4 0h1v1h1v1h1v3H6v1H3V5H2V2h1V1h1V0z"/><path class="tl-torch-flame-mid" fill="#ffb842" d="M4 1h1v2h1v2H3V3h1V1z"/><path class="tl-torch-flame-core" fill="#fff2b3" d="M4 3h1v2H4V3z"/><path fill="#0a0d14" d="M2 6h5v2H6v5H3V8H2V6z"/><path fill="#8c6e40" d="M3 6h3v1H3V6z"/><path fill="#6d4826" d="M4 7h1v5H4V7z"/><path fill="#5a4528" d="M3 7h1v1H3V7zm2 0h1v1H5V7z"/></svg>`;
const SVG_BOSS_CAP_LEFT = `<svg viewBox="0 0 15 11" width="20" height="15" shape-rendering="crispEdges"><path fill="#0a0d14" d="M0 3h3V2h3V1h3v1h2v1h4v5h-4v1H9v1H6V9H3V8H0V3z"/><path fill="#6b5537" d="M1 4h2V3h3V2h2v1h1v5H8v1H6V8H3V7H1V4z"/><path fill="#a3834f" d="M2 4h2V3h2v1H4v1H2V4z"/><path fill="#c8bfb0" d="M9 3h4v4h-1v1h-2V7H9V3z"/><path fill="#1b0d10" d="M10 4h1v1h-1V4zm2 0h1v1h-1V4zm-1 2h1v1h-1V6z"/></svg>`;
const SVG_BOSS_CAP_RIGHT = `<svg viewBox="0 0 15 11" width="20" height="15" shape-rendering="crispEdges"><path fill="#0a0d14" d="M0 3h4V2h2V1h3v1h3v1h3v5h-3v1H9v1H6V9H4V8H0V3z"/><path fill="#6b5537" d="M6 3h1V2h2v1h3v1h2v3h-2v1H9v1H7V8H6V3z"/><path fill="#a3834f" d="M9 3h2v1h2v1h-2V4H9V3z"/><path fill="#c8bfb0" d="M2 3h4v4H5v1H3V7H2V3z"/><path fill="#1b0d10" d="M2 4h1v1H2V4zm2 0h1v1H4V4zM3 6h1v1H3V6z"/></svg>`;

const RIVETS_HTML = `
  <span class="tl-rivet tl" aria-hidden="true"></span>
  <span class="tl-rivet tr" aria-hidden="true"></span>
  <span class="tl-rivet bl" aria-hidden="true"></span>
  <span class="tl-rivet br" aria-hidden="true"></span>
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
      color: #d6dfee;
      user-select: none;
      -webkit-font-smoothing: none;
      image-rendering: pixelated;
    }

    /* Shared forged-iron & tarnished-brass pixel frame rivets */
    .tl-rivet {
      position: absolute;
      width: 3px;
      height: 3px;
      background: #8c6e40;
      box-shadow: inset 1px 1px 0 #c6a468, 1px 1px 0 #0a0d14;
      pointer-events: none;
      z-index: 3;
    }
    .tl-rivet.tl { top: 3px; left: 3px; }
    .tl-rivet.tr { top: 3px; right: 3px; }
    .tl-rivet.bl { bottom: 3px; left: 3px; }
    .tl-rivet.br { bottom: 3px; right: 3px; }

    /* Top-left column: main HUD panel + fading event toast feed */
    .tl-top-left {
      position: absolute;
      top: 14px;
      left: 14px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 7px;
    }

    /* Ornate hammered-iron & tarnished-brass pixel panel */
    .tl-panel {
      position: relative;
      background: rgba(10, 14, 22, 0.85);
      border: 2px solid #0a0d14;
      box-shadow:
        0 0 0 1px #273042,
        0 4px 16px rgba(0, 0, 0, 0.72),
        inset 0 0 0 1px #5a4528,
        inset 1px 1px 0 1px #8c6e40,
        inset -1px -1px 0 1px #3d2e1a,
        inset 0 0 0 3px #0e131e;
      padding: 9px 13px 9px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 204px;
      transition: box-shadow 180ms ease;
    }
    .tl-panel.low-hp {
      box-shadow:
        0 0 0 1px #4c1d22,
        0 4px 16px rgba(0, 0, 0, 0.75),
        inset 0 0 0 1px #7d2c30,
        inset 1px 1px 0 1px #a14340,
        inset -1px -1px 0 1px #44191c,
        inset 0 0 10px rgba(190, 38, 44, 0.16);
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
      gap: 10px;
      line-height: 1;
    }
    .tl-row-header {
      padding-bottom: 5px;
      border-bottom: 1px solid rgba(140, 110, 64, 0.28);
    }
    .tl-row-stats {
      padding-top: 4px;
      border-top: 1px solid rgba(140, 110, 64, 0.2);
    }

    .tl-depth {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.5px;
      color: #f0be6c;
      text-shadow: 0 1px 0 #080b12, 0 0 8px rgba(240, 185, 101, 0.22);
    }

    .tl-mode {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 1.1px;
      padding: 2px 6px;
      border: 1px solid #3c4d69;
      box-shadow: inset 0 1px 0 rgba(164, 192, 232, 0.12), 0 1px 0 #080b12;
      color: #8ca5cb;
      background: rgba(20, 29, 46, 0.86);
      margin-left: auto;
      transition: color 160ms ease, border-color 160ms ease, background 160ms ease, box-shadow 160ms ease;
    }
    .tl-mode.manual {
      color: #ffd084;
      border-color: #c2853a;
      background: rgba(74, 42, 13, 0.82);
      box-shadow:
        inset 0 1px 0 rgba(255, 224, 156, 0.22),
        0 0 8px rgba(255, 168, 64, 0.34),
        0 1px 0 #080b12;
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
    }
    .tl-hearts.low-hp {
      animation: tl-heartbeat 1.25s ease-in-out infinite;
    }
    .tl-hearts.hp-hurt {
      animation: tl-hp-hurt 320ms ease-out;
    }
    .tl-hearts.hp-heal {
      animation: tl-hp-heal 440ms ease-out;
    }

    @keyframes tl-heartbeat {
      0%, 100% {
        transform: scale(1);
        filter: drop-shadow(0 0 2px rgba(216, 58, 62, 0.35));
      }
      18% {
        transform: scale(1.06);
        filter: drop-shadow(0 0 6px rgba(235, 62, 66, 0.85));
      }
      34% {
        transform: scale(1);
        filter: drop-shadow(0 0 2px rgba(216, 58, 62, 0.35));
      }
      50% {
        transform: scale(1.045);
        filter: drop-shadow(0 0 5px rgba(235, 62, 66, 0.72));
      }
      72% {
        transform: scale(1);
        filter: drop-shadow(0 0 1px rgba(216, 58, 62, 0.25));
      }
    }
    @keyframes tl-hp-hurt {
      0% {
        transform: translateX(0);
        filter: brightness(2.2) drop-shadow(0 0 6px rgba(255, 92, 92, 0.95));
      }
      25% {
        transform: translateX(-2px);
        filter: brightness(1.7) drop-shadow(0 0 5px rgba(255, 64, 64, 0.85));
      }
      50% {
        transform: translateX(2px);
        filter: brightness(1.25) drop-shadow(0 0 3px rgba(220, 48, 52, 0.6));
      }
      75% {
        transform: translateX(-1px);
        filter: brightness(1.08);
      }
      100% {
        transform: translateX(0);
        filter: none;
      }
    }
    @keyframes tl-hp-heal {
      0% {
        transform: scale(1);
        filter: drop-shadow(0 0 0 rgba(110, 224, 152, 0));
      }
      35% {
        transform: scale(1.08) translateY(-1px);
        filter: brightness(1.35) drop-shadow(0 0 7px rgba(124, 232, 152, 0.85)) drop-shadow(0 0 3px rgba(255, 214, 108, 0.7));
      }
      100% {
        transform: scale(1);
        filter: none;
      }
    }

    .tl-hp-num {
      font-size: 10px;
      font-weight: 700;
      color: #9ba8be;
      margin-left: auto;
      letter-spacing: 0.5px;
      text-shadow: 0 1px 0 #080b12;
      transition: color 180ms ease;
    }
    .tl-hp-num.low-hp {
      color: #ef6e72;
      text-shadow: 0 1px 0 #080b12, 0 0 6px rgba(235, 68, 72, 0.45);
    }

    .tl-stat {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-shadow: 0 1px 0 #080b12;
      transform-origin: center;
    }
    .tl-stat svg {
      display: block;
      flex-shrink: 0;
    }
    .tl-stat.gold { color: #f4c65d; }
    .tl-stat.kills { color: #bcc8dc; }
    .tl-stat.potions { color: #e27894; }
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
        color: #ffe89e;
        filter: brightness(1.3) drop-shadow(0 0 6px rgba(255, 198, 78, 0.85));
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
      letter-spacing: 0.9px;
      padding: 2px 5px;
      margin-left: auto;
      color: #ffe07d;
      background: rgba(62, 42, 10, 0.78);
      border: 1px solid #c79838;
      box-shadow: inset 0 1px 0 rgba(255, 236, 166, 0.2), 0 0 8px rgba(255, 198, 70, 0.42);
      animation: tl-key-pulse 1.5s ease-in-out infinite;
    }
    .tl-key.visible { display: inline-flex; }
    @keyframes tl-key-pulse {
      0%, 100% {
        opacity: 0.86;
        transform: scale(1);
        box-shadow: inset 0 1px 0 rgba(255, 236, 166, 0.2), 0 0 5px rgba(255, 198, 70, 0.35);
      }
      50% {
        opacity: 1;
        transform: scale(1.05);
        box-shadow: inset 0 1px 0 rgba(255, 236, 166, 0.32), 0 0 11px rgba(255, 212, 92, 0.72);
      }
    }

    /* Subtle fading event toast feed below top-left HUD */
    .tl-events {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      min-width: 170px;
      max-width: 248px;
      pointer-events: none;
    }
    .tl-event {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 8px 3px 6px;
      background: rgba(10, 14, 22, 0.8);
      border: 1px solid #1f2737;
      border-left: 2px solid #526685;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.9px;
      line-height: 1.15;
      text-transform: uppercase;
      text-shadow: 0 1px 0 #080b12;
      color: #a6b7d0;
      opacity: 0;
      transform: translateX(-6px);
      transition: opacity 220ms ease, transform 220ms ease;
    }
    .tl-event.visible {
      opacity: 1;
      transform: translateX(0);
    }
    .tl-event.fading {
      opacity: 0;
      transform: translateY(-3px);
      transition: opacity 380ms ease, transform 380ms ease;
    }
    .tl-event-pip {
      width: 4px;
      height: 4px;
      flex-shrink: 0;
      background: currentColor;
      box-shadow: 0 0 4px currentColor;
    }
    .tl-event-gold {
      color: #f2c45e;
      border-left-color: #c8902e;
    }
    .tl-event-heal {
      color: #82d99d;
      border-left-color: #4aa86b;
    }
    .tl-event-combat {
      color: #c2cfe2;
      border-left-color: #7488a6;
    }
    .tl-event-key {
      color: #ffe27a;
      border-left-color: #e6b43c;
      border-color: rgba(196, 152, 58, 0.45);
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.6), 0 0 8px rgba(255, 206, 82, 0.18);
    }
    .tl-event-boss {
      color: #f3886c;
      border-left-color: #c9382e;
      border-color: rgba(180, 62, 54, 0.45);
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.65), 0 0 10px rgba(201, 56, 46, 0.22);
    }
    .tl-event-info {
      color: #9cb0cc;
      border-left-color: #546a8a;
    }

    /* Compact Fog-of-War Minimap (Top-Right) */
    .tl-minimap {
      position: absolute;
      top: 14px;
      right: 14px;
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 6px 8px 8px;
      background: rgba(10, 14, 22, 0.85);
      border: 2px solid #0a0d14;
      box-shadow:
        0 0 0 1px #273042,
        0 4px 16px rgba(0, 0, 0, 0.72),
        inset 0 0 0 1px #5a4528,
        inset 1px 1px 0 1px #8c6e40,
        inset -1px -1px 0 1px #3d2e1a,
        inset 0 0 0 3px #0e131e;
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
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 2px;
      color: #b79a66;
      text-shadow: 0 1px 0 #080b12;
      line-height: 1;
      padding-top: 1px;
    }
    .tl-minimap-header::before,
    .tl-minimap-header::after {
      content: "";
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(140, 110, 64, 0.55));
    }
    .tl-minimap-header::after {
      background: linear-gradient(90deg, rgba(140, 110, 64, 0.55), transparent);
    }
    .tl-minimap-frame {
      position: relative;
      border: 1px solid #3d2f1c;
      box-shadow: 0 0 0 1px #0a0d14, inset 0 0 8px rgba(0, 0, 0, 0.75);
      background: #080b12;
      line-height: 0;
    }
    .tl-minimap-canvas {
      width: 136px;
      height: 136px;
      display: block;
      image-rendering: pixelated;
      background: #080b12;
    }

    /* Soulsborne-style Boss Health Bar (Top-Center) */
    .tl-boss {
      position: absolute;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      display: none;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      background: rgba(10, 14, 22, 0.88);
      border: 2px solid #0a0d14;
      padding: 8px 16px 10px;
      min-width: 300px;
      max-width: 46vw;
      box-shadow:
        0 0 0 1px #2c2026,
        0 6px 22px rgba(0, 0, 0, 0.78),
        inset 0 0 0 1px #6a3d2e,
        inset 1px 1px 0 1px #9c6a43,
        inset -1px -1px 0 1px #3e2020,
        inset 0 0 0 3px #0e111a;
    }
    .tl-boss.visible { display: flex; }
    .tl-boss.boss-hit {
      animation: tl-boss-hit 240ms steps(4, end);
    }
    @keyframes tl-boss-hit {
      0% { transform: translateX(-50%) translate(0, 0); }
      25% { transform: translateX(-50%) translate(-3px, 1px); }
      55% { transform: translateX(-50%) translate(3px, -1px); }
      80% { transform: translateX(-50%) translate(-1px, 0); }
      100% { transform: translateX(-50%) translate(0, 0); }
    }

    .tl-boss-title-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }
    .tl-boss-name {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 2.3px;
      color: #f3c4ab;
      text-transform: uppercase;
      text-shadow: 0 1px 0 #090b10, 0 0 10px rgba(212, 68, 54, 0.35);
      line-height: 1.1;
    }
    .tl-boss-subtitle {
      display: none;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 2px;
      color: #a48a6b;
      text-transform: uppercase;
      text-shadow: 0 1px 0 #090b10;
      line-height: 1;
    }
    .tl-boss-subtitle.visible {
      display: block;
    }

    .tl-boss-bar-row {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 2px;
    }
    .tl-boss-cap {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.8));
    }
    .tl-boss-track {
      position: relative;
      flex: 1;
      height: 10px;
      background: #140d14;
      border: 1px solid #59352b;
      box-shadow:
        0 0 0 1px #090b11,
        inset 0 2px 4px rgba(0, 0, 0, 0.85);
      overflow: hidden;
    }
    .tl-boss-trail {
      position: absolute;
      top: 0;
      left: 0;
      bottom: 0;
      width: 100%;
      z-index: 1;
      background: linear-gradient(180deg, #f5c36a 0%, #e8a84c 55%, #b57322 100%);
      transition: width 650ms cubic-bezier(0.22, 1, 0.36, 1) 110ms;
    }
    .tl-boss-trail.no-transition {
      transition: none;
    }
    .tl-boss-fill {
      position: relative;
      z-index: 2;
      height: 100%;
      width: 100%;
      background: linear-gradient(180deg, #df4e42 0%, #c9382e 52%, #851c1a 100%);
      box-shadow: inset 0 1px 0 rgba(255, 206, 186, 0.32);
      transition: width 110ms ease-out;
    }
    .tl-boss-ticks {
      position: absolute;
      inset: 0;
      z-index: 3;
      pointer-events: none;
      background: linear-gradient(
        90deg,
        transparent calc(25% - 0.5px),
        rgba(10, 12, 18, 0.55) calc(25% - 0.5px),
        rgba(10, 12, 18, 0.55) calc(25% + 0.5px),
        transparent calc(25% + 0.5px),
        transparent calc(50% - 0.5px),
        rgba(10, 12, 18, 0.65) calc(50% - 0.5px),
        rgba(10, 12, 18, 0.65) calc(50% + 0.5px),
        transparent calc(50% + 0.5px),
        transparent calc(75% - 0.5px),
        rgba(10, 12, 18, 0.55) calc(75% - 0.5px),
        rgba(10, 12, 18, 0.55) calc(75% + 0.5px),
        transparent calc(75% + 0.5px)
      );
    }

    /* Upgraded Depth Descent Banner */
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
      background: linear-gradient(90deg, rgba(7, 10, 16, 0.2) 0%, rgba(8, 12, 20, 0.9) 18%, rgba(8, 12, 20, 0.9) 82%, rgba(7, 10, 16, 0.2) 100%);
      border-top: 2px solid #0a0d14;
      border-bottom: 2px solid #0a0d14;
      box-shadow:
        0 10px 36px rgba(0, 0, 0, 0.78),
        inset 0 1px 0 #8c6e40,
        inset 0 -1px 0 #5a4528;
      padding: 15px 52px 16px;
      min-width: 310px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .tl-banner-emblem {
      margin-bottom: 6px;
      filter: drop-shadow(0 0 8px rgba(255, 162, 54, 0.55));
      animation: tl-torch-flicker 0.65s steps(3, end) infinite;
    }
    @keyframes tl-torch-flicker {
      0%, 100% { transform: scale(1); filter: drop-shadow(0 0 7px rgba(255, 154, 48, 0.52)); }
      33% { transform: scale(1.04, 0.98); filter: drop-shadow(0 0 11px rgba(255, 192, 74, 0.76)); }
      66% { transform: scale(0.98, 1.04); filter: drop-shadow(0 0 8px rgba(255, 138, 38, 0.6)); }
    }
    .tl-banner-rule {
      width: 220px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      margin: 4px 0;
    }
    .tl-banner-rule-line {
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, transparent, #8c6e40 45%, #c9a45e);
    }
    .tl-banner-rule-line.right {
      background: linear-gradient(90deg, #c9a45e, #8c6e40 55%, transparent);
    }
    .tl-banner-rule-gem {
      width: 5px;
      height: 5px;
      background: #e6ba64;
      transform: rotate(45deg);
      box-shadow: 0 0 5px rgba(240, 188, 92, 0.6);
      flex-shrink: 0;
    }
    .tl-banner-depth {
      font-size: 19px;
      font-weight: 700;
      letter-spacing: 5px;
      color: #f6c672;
      text-shadow: 0 2px 0 #070a10, 0 0 14px rgba(246, 198, 114, 0.32);
      margin: 2px 0 3px;
      padding-left: 5px;
    }
    .tl-banner-sub {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 3.2px;
      color: #9cb2d2;
      text-shadow: 0 1px 0 #070a10;
      margin-top: 2px;
      padding-left: 3px;
    }

    /* Bottom-right controls: subtle key hint + sound toggle */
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
      letter-spacing: 1.2px;
      color: rgba(168, 184, 210, 0.72);
      background: rgba(10, 14, 22, 0.56);
      border: 1px solid rgba(76, 94, 124, 0.28);
      padding: 4px 7px;
      text-shadow: 0 1px 0 #080b12;
      opacity: 0.42;
      transition: opacity 240ms ease, color 240ms ease, border-color 240ms ease;
    }
    .tl-key-hint.manual {
      opacity: 0.88;
      color: #dfc088;
      border-color: rgba(140, 110, 64, 0.45);
    }
    .tl-sound-btn {
      position: relative;
      pointer-events: auto;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 9px;
      font-family: inherit;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.9px;
      color: rgba(196, 208, 228, 0.78);
      background: rgba(10, 14, 22, 0.76);
      border: 1px solid #0a0d14;
      box-shadow:
        0 0 0 1px rgba(90, 69, 40, 0.58),
        inset 0 1px 0 rgba(160, 132, 86, 0.16),
        0 2px 8px rgba(0, 0, 0, 0.55);
      transition: color 140ms ease, box-shadow 140ms ease, background 140ms ease;
    }
    .tl-sound-btn:hover {
      color: #f4c878;
      background: rgba(16, 22, 34, 0.9);
      box-shadow:
        0 0 0 1px #8c6e40,
        inset 0 1px 0 rgba(244, 200, 120, 0.24),
        0 2px 10px rgba(0, 0, 0, 0.65);
    }
    .tl-sound-btn.active {
      color: rgba(214, 224, 240, 0.74);
    }
  `;
  document.head.appendChild(style);
}

const VALID_EVENT_KINDS = new Set(['gold', 'combat', 'heal', 'key', 'boss', 'info']);
const MAX_VISIBLE_EVENTS = 3;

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
        ${RIVETS_HTML}
        <div class="tl-row tl-row-header">
          <span class="tl-depth">DEPTH 1</span>
          <span class="tl-mode">AUTO</span>
        </div>
        <div class="tl-row">
          <div class="tl-hearts"></div>
          <span class="tl-hp-num"></span>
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
      ${RIVETS_HTML}
      <div class="tl-boss-title-wrap">
        <div class="tl-boss-name">CRYPT WARDEN</div>
        <div class="tl-boss-subtitle"></div>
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
    </div>
    <div class="tl-minimap">
      ${RIVETS_HTML}
      <div class="tl-minimap-header">MAP</div>
      <div class="tl-minimap-frame">
        <canvas class="tl-minimap-canvas" width="136" height="136"></canvas>
      </div>
    </div>
    <div class="tl-banner">
      <div class="tl-banner-inner">
        <div class="tl-banner-emblem" aria-hidden="true">${SVG_TORCH}</div>
        <div class="tl-banner-rule" aria-hidden="true">
          <span class="tl-banner-rule-line"></span>
          <span class="tl-banner-rule-gem"></span>
          <span class="tl-banner-rule-line right"></span>
        </div>
        <div class="tl-banner-depth">DEPTH 1</div>
        <div class="tl-banner-sub">THE TORCHLIT CATACOMBS</div>
        <div class="tl-banner-rule" aria-hidden="true">
          <span class="tl-banner-rule-line"></span>
          <span class="tl-banner-rule-gem"></span>
          <span class="tl-banner-rule-line right"></span>
        </div>
      </div>
    </div>
    <div class="tl-bottom-right">
      <span class="tl-key-hint">WASD · SPACE</span>
      <button type="button" class="tl-sound-btn" aria-label="Toggle sound">
        <span class="tl-sound-icon">${SVG_SPEAKER_OFF}</span>
        <span class="tl-sound-label">click for sound</span>
      </button>
    </div>
  `;

  (container || document.body).appendChild(root);

  const panelEl = root.querySelector('.tl-panel');
  const depthEl = root.querySelector('.tl-depth');
  const modeEl = root.querySelector('.tl-mode');
  const heartsEl = root.querySelector('.tl-hearts');
  const hpNumEl = root.querySelector('.tl-hp-num');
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

    const isLowHp = safeHp > 0 && safeHp <= 3;
    heartsEl.classList.toggle('low-hp', isLowHp);
    hpNumEl.classList.toggle('low-hp', isLowHp);
    panelEl.classList.toggle('low-hp', isLowHp);

    if (initialized && prevHp !== null) {
      if (safeHp < prevHp) {
        heartsEl.classList.remove('hp-heal');
        triggerAnimClass(heartsEl, 'hp-hurt', 330, animTimers, 'hp');
        triggerAnimClass(panelEl, 'panel-hurt', 290, animTimers, 'panelHurt');
      } else if (safeHp > prevHp) {
        heartsEl.classList.remove('hp-hurt');
        triggerAnimClass(heartsEl, 'hp-heal', 450, animTimers, 'hp');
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

    const isManual = String(stats.controlMode || 'auto').toLowerCase() === 'manual';
    modeEl.textContent = isManual ? 'MANUAL' : 'AUTO';
    modeEl.classList.toggle('manual', isManual);
    keyHintEl.classList.toggle('manual', isManual);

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

    // Boss HP bar (supports stats.boss object or flat bossHp/bossMaxHp fields)
    const boss = stats.boss;
    const bossHp = boss ? boss.hp : stats.bossHp;
    const bossMaxHp = boss ? boss.maxHp : stats.bossMaxHp;
    const bossName = (boss && boss.name) || stats.bossName || 'CRYPT WARDEN';
    const bossSubtitle = (boss && boss.subtitle) || stats.bossSubtitle || '';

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
        triggerAnimClass(bossEl, 'boss-hit', 250, animTimers, 'bossHit');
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

    const pad = 2;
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

    // 1. Clear to transparent first so torchlight glow can mask strictly to explored tiles
    ctx.clearRect(0, 0, cw, ch);

    // 2. Render ONLY explored tiles
    for (let gz = 0; gz < height; gz++) {
      const py = offsetY + gz * tilePx;
      for (let gx = 0; gx < width; gx++) {
        if (!isCellExplored(explored, gx, gz, width, height)) continue;
        const tile = readGridCell(grid, gx, gz, width);
        if (tile === TILE_VOID) continue;

        const px = offsetX + gx * tilePx;
        if (tile === TILE_WALL) {
          ctx.fillStyle = '#384860';
          ctx.fillRect(px, py, tilePx, tilePx);
          if (tilePx >= 4) {
            ctx.fillStyle = '#293549';
            ctx.fillRect(px, py + tilePx - 1, tilePx, 1);
          }
        } else if (tile === TILE_PILLAR) {
          ctx.fillStyle = '#1c2636';
          ctx.fillRect(px, py, tilePx, tilePx);
          ctx.fillStyle = '#475974';
          if (tilePx >= 4) {
            ctx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
          } else {
            ctx.fillRect(px, py, tilePx, tilePx);
          }
        } else if (tile === TILE_CELL_BARS) {
          ctx.fillStyle = '#1c2636';
          ctx.fillRect(px, py, tilePx, tilePx);
          ctx.fillStyle = '#445670';
          ctx.fillRect(px, py, tilePx, Math.max(1, Math.floor(tilePx / 2)));
        } else if (tile === TILE_GRATE) {
          ctx.fillStyle = '#212e42';
          ctx.fillRect(px, py, tilePx, tilePx);
        } else if (tile === TILE_DOOR) {
          ctx.fillStyle = '#283448';
          ctx.fillRect(px, py, tilePx, tilePx);
        } else {
          // FLOOR, STAIRS, or unlocked LOCKED_DOOR
          ctx.fillStyle = '#1c2636';
          ctx.fillRect(px, py, tilePx, tilePx);
        }
      }
    }

    // 3. Subtle warm torchlight glow around hero masked strictly to explored pixels
    let heroPx = 0;
    let heroPy = 0;
    if (hasPlayer) {
      heroPx = Math.round(toPixelX(data.playerGx, !hasFractionalPlayerPos));
      heroPy = Math.round(toPixelY(data.playerGz, !hasFractionalPlayerPos));

      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const glowRadius = Math.max(14, tilePx * 5.2);
      const grad = ctx.createRadialGradient(heroPx, heroPy, 1, heroPx, heroPy, glowRadius);
      grad.addColorStop(0, 'rgba(255, 166, 68, 0.34)');
      grad.addColorStop(0.45, 'rgba(255, 134, 42, 0.14)');
      grad.addColorStop(1, 'rgba(255, 118, 32, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(
        Math.floor(heroPx - glowRadius),
        Math.floor(heroPy - glowRadius),
        Math.ceil(glowRadius * 2),
        Math.ceil(glowRadius * 2)
      );
      ctx.restore();
    }

    // 4. Composite unexplored dark obsidian backdrop behind explored tiles
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#080b12';
    ctx.fillRect(0, 0, cw, ch);
    ctx.restore();

    const pulse = 0.5 + 0.5 * Math.sin((typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.006);

    // 5. Closed locked door (rusted iron bar if tile or adjacent tile is explored)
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
        ctx.fillStyle = '#4b2318';
        ctx.fillRect(dx - 1, dy - 1, tilePx + 2, tilePx + 2);
        ctx.fillStyle = '#b45a34';
        ctx.fillRect(dx, dy, tilePx, tilePx);
        ctx.fillStyle = '#f0be59';
        ctx.fillRect(dx + Math.floor(tilePx / 2), dy + Math.floor(tilePx / 2), 1, 1);
      }
    }

    // 6. Unopened chests (tiny warm gold dots if explored)
    if (Array.isArray(data.chests)) {
      for (let i = 0; i < data.chests.length; i++) {
        const chest = data.chests[i];
        if (!chest || chest.opened) continue;
        const cgx = Math.floor(chest.gx);
        const cgz = Math.floor(chest.gz);
        if (!isCellExplored(explored, cgx, cgz, width, height)) continue;
        const cx = Math.round(toPixelX(cgx, true));
        const cy = Math.round(toPixelY(cgz, true));
        ctx.fillStyle = '#5c380c';
        ctx.fillRect(cx - 2, cy - 2, 4, 4);
        ctx.fillStyle = '#f0be4a';
        ctx.fillRect(cx - 1, cy - 1, 2, 2);
        ctx.fillStyle = '#fff0a6';
        ctx.fillRect(cx - 1, cy - 1, 1, 1);
      }
    }

    // 7. Stairs (cyan-gold pixel icon if explored)
    if (data.stairsPos) {
      const sgx = Math.floor(data.stairsPos.gx);
      const sgz = Math.floor(data.stairsPos.gz);
      if (isCellExplored(explored, sgx, sgz, width, height)) {
        const sx = Math.round(toPixelX(sgx, true));
        const sy = Math.round(toPixelY(sgz, true));
        ctx.fillStyle = '#09111a';
        ctx.fillRect(sx - 3, sy - 3, 7, 7);
        ctx.fillStyle = '#eab954';
        ctx.fillRect(sx - 2, sy - 2, 5, 5);
        ctx.fillStyle = '#52dde8';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
        ctx.fillStyle = '#cffbff';
        ctx.fillRect(sx - 1, sy - 1, 2, 1);
        ctx.fillRect(sx, sy, 1, 1);
      }
    }

    // 8. Uncollected key (pulsing gold pixel if explored)
    if (data.keyPos) {
      const kgx = Math.floor(data.keyPos.gx);
      const kgz = Math.floor(data.keyPos.gz);
      if (isCellExplored(explored, kgx, kgz, width, height)) {
        const kx = Math.round(toPixelX(kgx, true));
        const ky = Math.round(toPixelY(kgz, true));
        ctx.fillStyle = `rgba(255, 212, 82, ${(0.24 + pulse * 0.28).toFixed(2)})`;
        ctx.fillRect(kx - 3, ky - 3, 7, 7);
        ctx.fillStyle = '#523408';
        ctx.fillRect(kx - 2, ky - 2, 5, 5);
        ctx.fillStyle = pulse > 0.5 ? '#ffe785' : '#f2bd46';
        ctx.fillRect(kx - 1, ky - 1, 3, 3);
        ctx.fillStyle = '#fff9cc';
        ctx.fillRect(kx, ky, 1, 1);
      }
    }

    // 9. Nearby enemies & boss (within explored tiles)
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
          // Pulsing crimson/gold pixel skull marker for boss
          ctx.fillStyle = `rgba(220, 52, 46, ${(0.26 + pulse * 0.34).toFixed(2)})`;
          ctx.fillRect(ex - 4, ey - 4, 9, 9);
          ctx.fillStyle = '#18080a';
          ctx.fillRect(ex - 3, ey - 3, 7, 7);
          ctx.fillStyle = pulse > 0.5 ? '#ff5448' : '#d6332c';
          ctx.fillRect(ex - 2, ey - 2, 5, 4);
          ctx.fillStyle = '#ffd166';
          ctx.fillRect(ex - 1, ey - 2, 3, 1);
          ctx.fillRect(ex - 1, ey + 2, 3, 1);
          // Tiny skull eye cutouts
          ctx.fillStyle = '#140608';
          ctx.fillRect(ex - 1, ey - 1, 1, 1);
          ctx.fillRect(ex + 1, ey - 1, 1, 1);
        } else {
          // Faint crimson pip for regular enemy
          ctx.fillStyle = 'rgba(42, 10, 14, 0.9)';
          ctx.fillRect(ex - 2, ey - 2, 4, 4);
          ctx.fillStyle = 'rgba(214, 68, 68, 0.85)';
          ctx.fillRect(ex - 1, ey - 1, 2, 2);
        }
      }
    }

    // 10. Hero: crisp warm amber diamond + facing tick
    if (hasPlayer) {
      const angle = typeof data.playerAngle === 'number' ? data.playerAngle : 0;
      const fwdX = Math.sin(angle);
      const fwdY = Math.cos(angle);

      // Facing tick (3-4px ahead of hero diamond)
      const tipX = Math.round(heroPx + fwdX * 4);
      const tipY = Math.round(heroPy + fwdY * 4);
      const midX = Math.round(heroPx + fwdX * 2.5);
      const midY = Math.round(heroPy + fwdY * 2.5);
      ctx.fillStyle = '#140d06';
      ctx.fillRect(tipX - 1, tipY - 1, 3, 3);
      ctx.fillStyle = '#ffd978';
      ctx.fillRect(midX, midY, 1, 1);
      ctx.fillRect(tipX, tipY, 1, 1);

      // Dark outline diamond
      ctx.fillStyle = '#120b05';
      ctx.fillRect(heroPx - 1, heroPy - 3, 3, 7);
      ctx.fillRect(heroPx - 3, heroPy - 1, 7, 3);
      ctx.fillRect(heroPx - 2, heroPy - 2, 5, 5);

      // Warm amber diamond body
      ctx.fillStyle = '#ffad3b';
      ctx.fillRect(heroPx, heroPy - 2, 1, 5);
      ctx.fillRect(heroPx - 2, heroPy, 5, 1);
      ctx.fillRect(heroPx - 1, heroPy - 1, 3, 3);

      // Bright core pixel
      ctx.fillStyle = '#fff3bf';
      ctx.fillRect(heroPx, heroPy, 1, 1);
    }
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

  function dispose() {
    for (const id of activeTimers) {
      clearTimeout(id);
    }
    activeTimers.clear();
    activeToasts.length = 0;
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  return {
    update,
    updateMinimap,
    pushEvent,
    showDepthBanner,
    setSoundState,
    dispose,
  };
}
