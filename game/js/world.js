// Track building, race simulation, AI, items, laps and positions.
// No DOM access here: test.mjs loads this file in Node and drives it directly.
(function () {
  var SEG = KR.SEG;

  function lastY(seg) { return seg.length === 0 ? 0 : seg[seg.length - 1].p2.world.y; }
  function addSegment(seg, curve, y) {
    var n = seg.length;
    seg.push({
      index: n, curve: curve,
      p1: { world: { y: lastY(seg), z: n * SEG }, camera: {}, screen: {} },
      p2: { world: { y: y, z: (n + 1) * SEG }, camera: {}, screen: {} },
      sprites: [], karts: [], boxes: [], peels: [],
      color: Math.floor(n / KR.RUMBLE) % 2 ? 'dark' : 'light', fog: 0, clip: 0, looped: false
    });
  }
  function addRoad(seg, enter, hold, leave, curve, y) {
    enter = Math.round(enter * 2.2); hold = Math.round(hold * 2.2); leave = Math.round(leave * 2.2);
    curve *= 0.66;
    var startY = lastY(seg), endY = startY + y * SEG, total = enter + hold + leave, n;
    for (n = 0; n < enter; n++) addSegment(seg, KR.easeIn(0, curve, n / enter), KR.easeInOut(startY, endY, n / total));
    for (n = 0; n < hold; n++) addSegment(seg, curve, KR.easeInOut(startY, endY, (enter + n) / total));
    for (n = 0; n < leave; n++) addSegment(seg, KR.easeInOut(curve, 0, n / leave), KR.easeInOut(startY, endY, (enter + hold + n) / total));
  }
  function addSprite(seg, n, type, offset) { seg[n % seg.length].sprites.push({ type: type, offset: offset }); }

  KR.buildTrack = function () {
    var seg = [];
    // Coral Coast circuit: harbour straight, lighthouse sweeper, dune esses,
    // cliff climb, village hairpin, beach straight back to the gantry.
    addRoad(seg, 25, 25, 25, 0, 0);          // start / harbour straight
    addRoad(seg, 30, 30, 30, 2.2, 6);        // lighthouse sweeper right, climbing
    addRoad(seg, 25, 25, 25, -3.4, -4);      // dune esses left
    addRoad(seg, 25, 25, 25, 3.8, 8);        // esses right, up the cliff
    addRoad(seg, 20, 20, 20, 0, -10);        // cliff-top drop
    addRoad(seg, 28, 28, 28, -4.6, 2);       // village hairpin left
    addRoad(seg, 22, 22, 22, 1.6, -2);       // beach kink
    addRoad(seg, 30, 30, 30, 0, 0);          // beach straight home
    // Close the loop smoothly back to height 0.
    var dy = -lastY(seg) / SEG;
    addRoad(seg, 16, 16, 16, -1.2, dy);

    var trackLength = seg.length * SEG;
    // Roadside dressing (deterministic): palms, pines, signs, rocks, lamps, houses.
    var rand = KR.rng(20261223);
    for (var n = 10; n < seg.length; n += 2) {
      var r = rand();
      if (n % 46 === 0) { addSprite(seg, n, 'banner', -2.6); addSprite(seg, n, 'banner', 2.6); }
      else if (n % 17 === 0) addSprite(seg, n, 'sign', (n % 34 === 0 ? -1 : 1) * 1.9);
      else if (r < 0.42) addSprite(seg, n, 'palm', -(1.7 + rand() * 2.4));
      else if (r < 0.72) addSprite(seg, n, 'pine', 1.7 + rand() * 2.6);
      else if (r < 0.84) addSprite(seg, n, 'rock', (rand() < 0.5 ? -1 : 1) * (1.6 + rand() * 1.6));
      else if (r < 0.94) addSprite(seg, n, 'lamp', (n % 4 === 0 ? -1.45 : 1.45));
      else addSprite(seg, n, 'house', (rand() < 0.5 ? -1 : 1) * (2.6 + rand() * 1.4));
    }
    // Grandstands + gantry dressing around the start.
    for (var g = -18; g < 30; g++) {
      var gi = (g + seg.length) % seg.length;
      if (g % 3 === 0) { addSprite(seg, gi, 'stand', -3.1); addSprite(seg, gi, 'stand', 3.1); }
      if (g % 4 === 0) addSprite(seg, gi, 'flag', g % 8 === 0 ? -1.5 : 1.5);
    }
    seg[2].color = 'start'; seg[3].color = 'start';
    // Item box rows: three across the road, five rows per lap.
    var rows = [0.10, 0.30, 0.52, 0.72, 0.90];
    rows.forEach(function (f) {
      var idx = Math.floor(seg.length * f);
      [-0.55, 0, 0.55].forEach(function (off) {
        seg[idx].boxes.push({ offset: off, taken: 0 });
      });
    });
    return { segments: seg, trackLength: trackLength };
  };

  KR.findSegment = function (segments, z) {
    return segments[Math.floor(z / SEG) % segments.length];
  };

  KR.newRace = function (seed) {
    var track = KR.buildTrack();
    var rand = KR.rng(seed || 7);
    var racers = KR.RACERS.map(function (def, i) {
      return {
        def: def, idx: i, isPlayer: i === 0,
        // Grid: two columns, player at the back (8th) so the field is ahead.
        gridSlot: i === 0 ? 7 : i - 1,
        offset: 0, z: 0, speed: 0, lap: 1, progress: 0,
        item: null, roulette: 0, boost: 0, shield: 0, spin: 0,
        finished: false, finishTime: 0, started: false, wobble: rand() * Math.PI * 2,
        skill: def.ai || 1, drift: 0, driftCharge: 0
      };
    });
    racers.forEach(function (r) {
      var row = Math.floor(r.gridSlot / 2), col = r.gridSlot % 2;
      r.offset = col === 0 ? -0.42 : 0.42;
      // Grid sits just before the line; progress is negative until crossing.
      r.z = track.trackLength - (row * 6 + col * 3 + 4) * SEG;
      r.progress = -(row * 6 + col * 3 + 4) * SEG;
    });
    return {
      segments: track.segments, trackLength: track.trackLength,
      racers: racers, player: racers[0],
      phase: 'countdown', countT: 3.6, time: 0, lapTime: 0, bestLap: Infinity,
      message: '', messageT: 0, position: 8, rand: rand,
      events: [], confetti: 0, shake: 0, skyOffset: 0, hillOffset: 0
    };
  };

  KR.standings = function (race) {
    return race.racers.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  };

  function grantItem(race, r) {
    var pos = KR.standings(race).indexOf(r) + 1, roll = race.rand(), item;
    if (pos <= 2) item = roll < 0.55 ? 'shield' : roll < 0.85 ? 'peel' : 'chili';
    else if (pos <= 5) item = roll < 0.45 ? 'chili' : roll < 0.75 ? 'shield' : 'peel';
    else item = roll < 0.65 ? 'chili' : roll < 0.85 ? 'shield' : 'peel';
    r.item = item;
    if (r.isPlayer) race.events.push({ type: 'item', item: item });
  }

  KR.useItem = function (race, r) {
    if (!r.item || r.roulette > 0 || r.spin > 0) return false;
    var item = r.item; r.item = null;
    if (item === 'chili') { r.boost = Math.max(r.boost, 2.3); if (r.isPlayer) race.events.push({ type: 'boost' }); }
    if (item === 'shield') { r.shield = 9; if (r.isPlayer) race.events.push({ type: 'shield' }); }
    if (item === 'peel') {
      var seg = KR.findSegment(race.segments, (r.z - 2 * SEG + race.trackLength) % race.trackLength);
      seg.peels.push({ offset: r.offset, owner: r.idx, age: 0 });
      if (r.isPlayer) race.events.push({ type: 'peel' });
    }
    return true;
  };

  function hitPeel(race, r, seg) {
    for (var i = 0; i < seg.peels.length; i++) {
      var p = seg.peels[i];
      if (p.owner === r.idx && p.age < 1.2) continue;
      if (KR.overlap(r.offset, 0.42, p.offset, 0.34, 1)) {
        seg.peels.splice(i, 1);
        if (r.shield > 0) { r.shield = 0; if (r.isPlayer) race.events.push({ type: 'shieldPop' }); }
        else { r.spin = 1.25; r.boost = 0; if (r.isPlayer) { race.events.push({ type: 'spin' }); race.shake = 0.5; } }
        return;
      }
    }
  }

  // input: {left,right,up,down,drift,item} booleans (player only)
  KR.stepRace = function (race, input, dt) {
    var p = race.player, i, r, seg;
    race.events.length = 0;
    if (race.messageT > 0) race.messageT -= dt;

    if (race.phase === 'countdown') {
      race.countT -= dt;
      var shown = Math.ceil(race.countT - 0.6);
      if (shown >= 1 && shown <= 3 && race._lastCount !== shown) {
        race._lastCount = shown; race.events.push({ type: 'count', n: shown });
      }
      if (race.countT <= 0.6 && !race._go) {
        race._go = true; race.phase = 'race';
        race.message = 'GO!'; race.messageT = 1.1;
        race.events.push({ type: 'go' });
      }
      return race;
    }
    if (race.phase !== 'race' && race.phase !== 'finished') return race;

    race.time += dt; race.lapTime += dt;
    var playerSeg = KR.findSegment(race.segments, p.z);
    var speedPct = p.speed / KR.MAX_SPEED;
    var dx = dt * 2.05 * speedPct;
    var startZ = p.z;

    // --- player steering / drift ---
    var steering = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    var drifting = input.drift && (steering !== 0 || p.drift !== 0) && p.speed > KR.MAX_SPEED * 0.36 && p.spin <= 0;
    if (p.spin > 0) {
      p.spin -= dt; p.speed = Math.max(0, p.speed - KR.MAX_SPEED * 1.4 * dt);
    } else {
      if (drifting) {
        if (steering !== 0) p.drift = steering;
        p.driftCharge = Math.min(2, p.driftCharge + dt * (p.driftCharge > 1 ? 0.8 : 1.15));
        p.offset += p.drift * dx * 1.28;
        if (race.rand() < 0.75) race.events.push({ type: 'spark', tier: p.driftCharge >= 1 ? 2 : 1 });
      } else {
        if (p.drift !== 0) { // released: cash in the charge
          if (p.driftCharge >= 1) { p.boost = Math.max(p.boost, p.driftCharge >= 1.8 ? 1.5 : 0.9); race.events.push({ type: 'driftBoost', tier: p.driftCharge >= 1.8 ? 2 : 1 }); }
          p.drift = 0; p.driftCharge = 0;
        }
        p.offset += steering * dx;
      }
      p.offset -= dx * speedPct * playerSeg.curve * KR.CENTRIFUGAL;
    }
    var boosting = p.boost > 0;
    if (boosting) p.boost -= dt;
    if (p.shield > 0) p.shield -= dt;
    if (p.roulette > 0) { p.roulette -= dt; if (p.roulette <= 0) grantItem(race, p); }

    var topSpeed = KR.MAX_SPEED * (boosting ? 1.42 : 1);
    if (input.up && p.spin <= 0) p.speed += (boosting ? KR.ACCEL * 1.9 : KR.ACCEL) * dt;
    else if (input.down) p.speed += KR.BRAKE * dt;
    else p.speed += KR.DECEL * dt;
    if (boosting && p.speed < KR.MAX_SPEED * 1.18) p.speed += KR.ACCEL * 2.2 * dt;
    if (Math.abs(p.offset) > 1 && p.speed > KR.OFFROAD_LIMIT) {
      p.speed += KR.OFFROAD_DECEL * dt;
      if (race.rand() < 0.5) race.events.push({ type: 'dust' });
    }
    p.speed = KR.clamp(p.speed, 0, topSpeed);
    p.offset = KR.clamp(p.offset, -2.4, 2.4);
    p.z += p.speed * dt;

    // --- AI racers ---
    for (i = 1; i < race.racers.length; i++) {
      r = race.racers[i];
      seg = KR.findSegment(race.segments, r.z);
      if (r.boost > 0) r.boost -= dt;
      if (r.shield > 0) r.shield -= dt;
      if (r.roulette > 0) { r.roulette -= dt; if (r.roulette <= 0) grantItem(race, r); }
      // Mild rubber-banding keeps the pack honest but beatable.
      var gap = (p.progress - r.progress) / race.trackLength;
      var target = KR.MAX_SPEED * r.skill * KR.clamp(1 + gap * 0.55, 0.94, 1.07);
      if (r.boost > 0) target *= 1.38;
      if (r.spin > 0) { r.spin -= dt; target = KR.MAX_SPEED * 0.12; }
      // Ease off for the sharpest curves, like a driver would.
      target *= 1 - Math.min(0.10, Math.abs(seg.curve) * 0.02);
      r.speed += KR.clamp(target - r.speed, -KR.MAX_SPEED * 1.2 * dt, KR.ACCEL * 0.92 * dt);
      r.speed = KR.clamp(r.speed, 0, KR.MAX_SPEED * 1.45);
      // Racing line: drift toward the inside, wander a little, dodge peels.
      r.wobble += dt * 0.55;
      var want = KR.clamp(-seg.curve * 0.16 + Math.sin(r.wobble + r.idx * 2.1) * 0.34, -0.78, 0.78);
      for (var q = 0; q < seg.peels.length; q++) {
        if (Math.abs(seg.peels[q].offset - r.offset) < 0.5) want = seg.peels[q].offset > 0 ? -0.7 : 0.7;
      }
      r.offset += KR.clamp(want - r.offset, -dt * 0.85, dt * 0.85);
      r.z += r.speed * dt;
      // AI uses items on a simple timer once granted.
      if (r.item && r.roulette <= 0) {
        r._itemT = (r._itemT || 0) + dt;
        if (r._itemT > 1.6 + r.idx * 0.35) { r._itemT = 0; KR.useItem(race, r); }
      } else r._itemT = 0;
    }

    // --- shared: laps, boxes, peels, collisions ---
    for (i = 0; i < race.racers.length; i++) {
      r = race.racers[i];
      if (r.z >= race.trackLength) {
        r.z -= race.trackLength;
        if (!r.started) r.started = true; // crossing the line from the grid
        else if (r.progress > race.trackLength * 0.5 || r.lap > 1) {
          r.lap++;
          if (r.isPlayer && race.phase === 'race') {
            race.bestLap = Math.min(race.bestLap, race.lapTime); race.lapTime = 0;
            if (r.lap === KR.TOTAL_LAPS) { race.message = 'FINAL LAP!'; race.messageT = 2; race.events.push({ type: 'finalLap' }); }
            else if (r.lap <= KR.TOTAL_LAPS) { race.message = 'LAP ' + r.lap + ' / ' + KR.TOTAL_LAPS; race.messageT = 1.6; race.events.push({ type: 'lap' }); }
          }
          if (r.lap > KR.TOTAL_LAPS && !r.finished) {
            r.finished = true; r.finishTime = race.time; r.lap = KR.TOTAL_LAPS;
            if (r.isPlayer) {
              race.phase = 'finished'; race.confetti = 3.2;
              race.message = 'FINISH!'; race.messageT = 3;
              race.events.push({ type: 'finish' });
            }
          }
        }
      }
      r.progress = (r.lap - 1) * race.trackLength + (r.started ? r.z : r.z - race.trackLength);
      if (r.finished) r.progress = KR.TOTAL_LAPS * race.trackLength - r.finishTime; // order by time
      seg = KR.findSegment(race.segments, r.z);
      hitPeel(race, r, seg);
      if (!r.item && r.roulette <= 0) {
        for (var b = 0; b < seg.boxes.length; b++) {
          var box = seg.boxes[b];
          if (box.taken <= 0 && KR.overlap(r.offset, 0.46, box.offset, 0.4, 1)) {
            box.taken = 6; r.roulette = 0.85;
            if (r.isPlayer) race.events.push({ type: 'pickup' });
            break;
          }
        }
      }
    }
    // Item boxes respawn; peels age out.
    for (i = 0; i < race.segments.length; i++) {
      seg = race.segments[i];
      for (var b2 = 0; b2 < seg.boxes.length; b2++) if (seg.boxes[b2].taken > 0) seg.boxes[b2].taken -= dt;
      for (var p2 = seg.peels.length - 1; p2 >= 0; p2--) { seg.peels[p2].age += dt; if (seg.peels[p2].age > 45) seg.peels.splice(p2, 1); }
    }
    // Player <-> AI contact: bump, lose speed (shield shrugs it off).
    if (p.spin <= 0) {
      for (i = 1; i < race.racers.length; i++) {
        r = race.racers[i];
        var dz = r.progress - p.progress;
        if (Math.abs(dz) < SEG * 0.9 && KR.overlap(p.offset, 0.5, r.offset, 0.5, 0.82)) {
          if (p.shield > 0) { r.offset += (r.offset >= p.offset ? 1 : -1) * dt * 2.4; }
          else if (p.speed > r.speed) {
            p.speed = r.speed * 0.86; race.shake = Math.max(race.shake, 0.28);
            p.offset += (p.offset >= r.offset ? 1 : -1) * dt * 1.6;
            race.events.push({ type: 'bump' });
          }
        }
      }
    }
    if (input.item) KR.useItem(race, p);
    race.position = KR.standings(race).indexOf(p) + 1;
    race.skyOffset = (race.skyOffset + playerSeg.curve * speedPct * dt * 0.9) % 1;
    race.hillOffset = (race.hillOffset + playerSeg.curve * speedPct * dt * 2.1) % 1;
    if (race.shake > 0) race.shake -= dt;
    if (race.confetti > 0) race.confetti -= dt;
    void startZ;
    return race;
  };

  // Schematic top-down outline of the Coral Coast circuit for the minimap.
  // Racers are placed by lap-progress fraction along its arc length.
  KR.minimapPoints = function () {
    var ctrl = [[0.18,0.88],[0.55,0.90],[0.82,0.82],[0.90,0.62],[0.78,0.45],[0.86,0.28],
                [0.70,0.14],[0.48,0.20],[0.34,0.10],[0.16,0.18],[0.10,0.38],[0.24,0.52],[0.12,0.68]];
    var pts = [], n = ctrl.length;
    for (var i = 0; i < n; i++) {
      var p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
      for (var j = 0; j < 8; j++) {
        var t = j / 8, t2 = t * t, t3 = t2 * t;
        pts.push({
          x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        });
      }
    }
    return pts;
  };
  KR.minimapPos = function (pts, frac) {
    var lens = [], total = 0, i;
    for (i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var d = Math.hypot(b.x - a.x, b.y - a.y); lens.push(d); total += d;
    }
    var want = (((frac % 1) + 1) % 1) * total;
    for (i = 0; i < pts.length; i++) {
      if (want <= lens[i]) {
        var t = lens[i] ? want / lens[i] : 0, a2 = pts[i], b2 = pts[(i + 1) % pts.length];
        return { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t };
      }
      want -= lens[i];
    }
    return pts[0];
  };
})();
