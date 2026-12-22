// Coral Coast Grand Prix — original kart racer. Shared constants and roster.
// Plain script (no modules) so the game runs offline straight from file://.
var KR = window.KR || (window.KR = {});

KR.W = 1280; KR.H = 720;
KR.SEG = 200;               // segment length (world units)
KR.RUMBLE = 3;              // segments per rumble stripe
KR.ROAD_W = 2150;           // half road width
KR.LANES = 3;
KR.CAM_H = 1150;            // camera height
KR.CAM_DEPTH = 0.84;        // 1 / tan(fov/2)
KR.DRAW = 84;               // segments drawn ahead
KR.PLAYER_Z = KR.CAM_H * KR.CAM_DEPTH;
KR.MAX_SPEED = KR.SEG * 38;              // 7600 units/s, ~44s laps
KR.ACCEL = KR.MAX_SPEED / 4.2;
KR.BRAKE = -KR.MAX_SPEED * 0.95;
KR.DECEL = -KR.MAX_SPEED / 6;
KR.OFFROAD_DECEL = -KR.MAX_SPEED / 1.15;
KR.OFFROAD_LIMIT = KR.MAX_SPEED / 4;
KR.CENTRIFUGAL = 0.42;
KR.TOTAL_LAPS = 3;
KR.FOG = 5.2;

// Eight original racers. Player is YOU (teal). Colours drive kart + board + minimap.
KR.RACERS = [
  { name: 'YOU',   color: '#12c2b2', dark: '#0a7d74', helmet: '#ffd23e', ai: 0 },
  { name: 'MANGO', color: '#ff8a1e', dark: '#c25e08', helmet: '#fff3e0', ai: 0.972 },
  { name: 'PLUM',  color: '#9b4dff', dark: '#6d2fc0', helmet: '#ffd7f2', ai: 0.965 },
  { name: 'KIWI',  color: '#58c93c', dark: '#37931f', helmet: '#123d0a', ai: 0.957 },
  { name: 'CORAL', color: '#ff4f6d', dark: '#c42a45', helmet: '#ffffff', ai: 0.950 },
  { name: 'SKY',   color: '#2e9bff', dark: '#1769b8', helmet: '#ffe14d', ai: 0.943 },
  { name: 'LEMON', color: '#ffd23e', dark: '#d9a80e', helmet: '#274156', ai: 0.936 },
  { name: 'GRAPE', color: '#5b5bd6', dark: '#3a3a9e', helmet: '#ffb3c8', ai: 0.928 }
];

// Item roulette table. Weighted by position: leaders get defence, tail gets speed.
KR.ITEMS = {
  chili:  { label: 'Turbo Chili',  icon: '🌶', blurb: 'Boost!' },
  shield: { label: 'Bubble Shield', icon: '🫧', blurb: 'Protected' },
  peel:   { label: 'Melon Peel',   icon: '🍈', blurb: 'Trap dropped' }
};

KR.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
KR.lerp = function (a, b, t) { return a + (b - a) * t; };
KR.pct = function (done, total) { return done / total; };
KR.easeIn = function (a, b, t) { return a + (b - a) * t * t; };
KR.easeInOut = function (a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); };
KR.overlap = function (x1, w1, x2, w2, pct) {
  var h1 = w1 * (pct || 1) / 2, h2 = w2 * (pct || 1) / 2;
  return !(x1 + h1 < x2 - h2 || x1 - h1 > x2 + h2);
};
KR.fmtTime = function (s) {
  if (!isFinite(s)) return '--:--.-';
  var m = Math.floor(s / 60), sec = s - m * 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1);
};
// Deterministic RNG so ?shot= scenes and tests are reproducible.
KR.rng = function (seed) {
  var s = (seed >>> 0) || 1;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};
