// Local logic test: loads config.js + world.js in Node (no DOM) and simulates races.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

globalThis.window = globalThis;
for (const f of ['config', 'world']) {
  vm.runInThisContext(readFileSync(new URL(`./game/js/${f}.js`, import.meta.url), 'utf8'), { filename: `${f}.js` });
}
// Every shipped script must at least parse.
for (const f of ['config', 'world', 'audio', 'input', 'render', 'main']) {
  new vm.Script(readFileSync(new URL(`./game/js/${f}.js`, import.meta.url), 'utf8'), { filename: `${f}.js` });
}
const KR = globalThis.KR;
const STEP = 1 / 60;
let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
}
function run(race, seconds, inputFn) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) {
    KR.stepRace(race, inputFn ? inputFn(race) : {}, STEP);
    events.push(...race.events);
  }
  return events;
}

// 1. Track shape
{
  const t = KR.buildTrack();
  const boxes = t.segments.reduce((n, s) => n + s.boxes.length, 0);
  const sprites = t.segments.reduce((n, s) => n + s.sprites.length, 0);
  check('track built with curves, scenery, item boxes',
    t.segments.length > 400 && boxes === 15 && sprites > 150 &&
    t.segments.some(s => Math.abs(s.curve) > 2.8) && t.segments[2].color === 'start',
    `${t.segments.length} segments, ${boxes} boxes, ${sprites} sprites`);
  const pts = KR.minimapPoints();
  const mid = KR.minimapPos(pts, 0.5);
  check('minimap outline computed', pts.length > 60 &&
    pts.every(p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) &&
    mid.x >= 0 && mid.x <= 1 && mid.y >= 0 && mid.y <= 1);
}

// 2. Grid + countdown
const race = KR.newRace(7);
check('8 karts on grid, player starts 8th',
  race.racers.length === 8 && KR.standings(race)[7].isPlayer && race.position === 8);
{
  const ev = run(race, 5, () => ({}));
  check('countdown 3-2-1 then GO', race.phase === 'race' &&
    ev.filter(e => e.type === 'count').length === 3 && ev.some(e => e.type === 'go'));
}

// 3. Driving: accelerate, steer, offroad, drift boost
{
  run(race, 6, () => ({ up: true }));
  check('player accelerates toward top speed', race.player.speed > KR.MAX_SPEED * 0.8,
    `${Math.round(race.player.speed / KR.MAX_SPEED * 118)} km/h`);
  const before = race.player.offset;
  run(race, 0.5, () => ({ up: true, right: true }));
  check('steering moves the kart', race.player.offset > before);
  race.player.offset = 1.6; // onto the grass
  const fast = race.player.speed;
  run(race, 1.5, () => ({ up: true }));
  check('offroad slows the kart', race.player.speed < fast);
  race.player.offset = 0; race.player.speed = KR.MAX_SPEED * 0.95;
  run(race, 1.3, () => ({ up: true, left: true, drift: true }));
  const charged = race.player.driftCharge;
  const ev = run(race, 0.2, () => ({ up: true }));
  check('drift charges then releases a boost', charged >= 1 && race.player.boost > 0 &&
    ev.some(e => e.type === 'driftBoost'), `charge ${charged.toFixed(2)}`);
}

// 4. Items: pickup from a ? box, then each item's effect
{
  const r = KR.newRace(11);
  run(r, 4, () => ({}));
  const boxSeg = r.segments.findIndex(s => s.boxes.length);
  r.player.z = (boxSeg - 2) * KR.SEG; r.player.offset = 0; r.player.started = true;
  r.player.speed = KR.MAX_SPEED * 0.9; r.player.progress = r.player.z;
  const ev = run(r, 3, () => ({ up: true }));
  check('driving through a ? box grants an item',
    ev.some(e => e.type === 'pickup') && (r.player.item !== null || ev.some(e => e.type === 'item')),
    `item=${r.player.item}`);
  r.player.item = 'chili'; r.player.roulette = 0;
  check('turbo chili boosts', KR.useItem(r, r.player) && r.player.boost > 0);
  r.player.item = 'shield'; KR.useItem(r, r.player);
  check('bubble shield arms', r.player.shield > 0);
  r.player.item = 'peel'; KR.useItem(r, r.player);
  const peelSeg = r.segments.find(s => s.peels.length);
  check('melon peel drops behind', !!peelSeg);
  // A rival driving over the peel spins (shield would save them).
  const rival = r.racers[1];
  rival.z = peelSeg.index * KR.SEG + 10; rival.offset = peelSeg.peels[0].offset;
  rival.started = true; rival.speed = KR.MAX_SPEED * 0.8; rival.shield = 0;
  run(r, 0.4, () => ({ up: true }));
  check('rival spins on the peel', rival.spin > 0);
}

// 5. Full race: simple autopilot (gas, centre the kart, hunt boxes, use items)
{
  const r = KR.newRace(23);
  let itemTimer = 0, pickups = 0, lapsSeen = new Set();
  const input = () => {
    const p = r.player;
    // Steer toward the nearest item box ahead, else hold the racing line.
    let target = 0;
    const here = Math.floor(p.z / KR.SEG);
    for (let d = 0; d < 40; d++) {
      const seg = r.segments[(here + d) % r.segments.length];
      const box = seg.boxes.find(b => b.taken <= 0);
      if (box && !p.item && p.roulette <= 0) { target = box.offset; break; }
    }
    itemTimer += STEP;
    const use = !!p.item && itemTimer > 1.2;
    if (use) itemTimer = 0;
    return { up: true, left: p.offset > target + 0.06, right: p.offset < target - 0.06, item: use };
  };
  let t = 0;
  while (r.phase !== 'finished' && t < 60 * 12) {
    KR.stepRace(r, input(), STEP);
    pickups += r.events.filter(e => e.type === 'pickup').length;
    lapsSeen.add(Math.min(r.player.lap, KR.TOTAL_LAPS));
    t += STEP;
  }
  check('full 3-lap race finishes', r.phase === 'finished' && r.player.finished,
    `time ${KR.fmtTime(r.player.finishTime)}, position ${r.position}/8`);
  check('lap counter advanced 1→2→3', lapsSeen.has(1) && lapsSeen.has(2) && lapsSeen.has(3));
  check('autopilot picked up items en route', pickups >= 2, `${pickups} pickups`);
  check('standings cover all 8 racers in order',
    KR.standings(r).length === 8 && r.position >= 1 && r.position <= 8);
  check('best lap recorded', isFinite(r.bestLap) && r.bestLap > 20, KR.fmtTime(r.bestLap));
  // Let the AI run on: everyone should eventually finish or be deep into lap 3.
  run(r, 90, () => ({ up: true }));
  const done = r.racers.filter(x => x.finished).length;
  check('AI field finishes the race too', done >= 6, `${done}/8 finished`);
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL TESTS PASS');
process.exit(failures ? 1 : 0);
