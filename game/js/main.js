// Boot, state machine (title / countdown / race / pause / results), fixed-step loop.
// ?shot=grid|race|drift|finish stages a deterministic frozen scene (used for screenshots).
// ?autotest=1 runs logic checks in-page and prints PASS/FAIL lines.
(function () {
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var params = new URLSearchParams(location.search);
  var shot = params.get('shot');
  var race = KR.newRace(7);
  var mode = 'title'; // title | how | race | pause | results
  var clock = 0, last = performance.now(), acc = 0, finishTimer = 0, resultsShown = false;
  var STEP = 1 / 60;

  var screens = {
    title: document.getElementById('titleScreen'),
    how: document.getElementById('howScreen'),
    pause: document.getElementById('pauseScreen'),
    results: document.getElementById('resultsScreen')
  };
  function show(name) {
    Object.keys(screens).forEach(function (k) { screens[k].hidden = k !== name; });
  }
  function setMode(m) {
    mode = m;
    show(m === 'race' ? 'none' : m);
    if (m !== 'race') KR.audio.setEngine(0, false);
  }
  function startRace() {
    KR.audio.unlock(); KR.audio.click();
    race = KR.newRace((Math.random() * 1e9) | 0);
    finishTimer = 0; resultsShown = false;
    KR.audio.startEngine(); KR.audio.startMusic();
    setMode('race');
  }
  function toTitle() {
    race = KR.newRace(7);
    KR.audio.stopEngine(); KR.audio.stopMusic();
    setMode('title');
  }
  function togglePause() {
    if (mode === 'race' && race.phase !== 'finished') setMode('pause');
    else if (mode === 'pause') setMode('race');
  }
  function fillResults() {
    var board = KR.standings(race);
    var pos = board.indexOf(race.player) + 1;
    var titles = { 1: '🏆 You win!', 2: '🥈 So close — 2nd!', 3: '🥉 Podium finish — 3rd!' };
    document.getElementById('resultsTitle').textContent =
      titles[pos] || ('🏁 Finished ' + pos + (pos === 4 ? 'th' : 'th') + ' of 8');
    document.getElementById('resultsSub').textContent =
      'Your time ' + KR.fmtTime(race.player.finishTime) +
      (isFinite(race.bestLap) ? ' · best lap ' + KR.fmtTime(race.bestLap) : '') +
      (pos === 1 ? ' · Coral Coast champion! 🌅' : ' · drift earlier, boost harder, go again.');
    document.getElementById('resultsTable').innerHTML = board.map(function (r, i) {
      return '<tr class="' + (r.isPlayer ? 'you' : '') + '"><td class="pos">' + (i + 1) + '</td>' +
        '<td><span class="dot" style="background:' + r.def.color + '"></span>' + r.def.name + '</td>' +
        '<td class="time">' + (r.finished ? KR.fmtTime(r.finishTime) : 'L' + Math.min(r.lap, KR.TOTAL_LAPS) + ' · racing') + '</td></tr>';
    }).join('');
  }

  // ---- deterministic screenshot staging ----
  function stageShot(name) {
    race = KR.newRace(7);
    var p = race.player, seg = race.segments.length;
    function place(r, segIdx, offset, lap, speedPct) {
      r.z = ((segIdx % seg) + seg) % seg * KR.SEG;
      r.offset = offset; r.lap = lap; r.started = true;
      r.speed = KR.MAX_SPEED * speedPct;
      r.progress = (lap - 1) * race.trackLength + r.z;
    }
    if (name === 'grid') {
      race.phase = 'countdown'; race.countT = 3.4; race.position = 8; p.offset = 0.02;
    } else if (name === 'race') {
      race.phase = 'race'; race.time = 83.4; race.lapTime = 41.2; race.bestLap = 42.1;
      var boxSeg = Math.floor(seg * 0.30);
      place(p, boxSeg - 13, -0.18, 2, 0.94); p.item = 'chili';
      place(race.racers[1], boxSeg - 5, 0.30, 2, 0.95);
      place(race.racers[2], boxSeg - 8, -0.45, 2, 0.93); race.racers[2].shield = 6;
      place(race.racers[3], boxSeg - 17, 0.48, 2, 0.92);
      place(race.racers[4], boxSeg - 21, -0.4, 2, 0.9);
      place(race.racers[5], boxSeg - 26, 0.1, 2, 0.89);
      place(race.racers[6], boxSeg - 32, -0.62, 2, 0.87);
      place(race.racers[7], boxSeg - 38, 0.58, 2, 0.85);
      race.segments[boxSeg - 7].peels.push({ offset: 0.38, owner: 1, age: 3 });
      race.position = KR.standings(race).indexOf(p) + 1;
      race.message = ''; race.messageT = 0;
    } else if (name === 'drift') {
      race.phase = 'race'; race.time = 118.7; race.lapTime = 35.5; race.bestLap = 41.8;
      var curveSeg = Math.floor(seg * 0.62);
      place(p, curveSeg, 0.22, 2, 0.97);
      p.drift = -1; p.driftCharge = 1.45; p.item = 'shield';
      place(race.racers[1], curveSeg + 7, -0.3, 2, 0.95);
      place(race.racers[2], curveSeg + 12, 0.42, 2, 0.94);
      place(race.racers[3], curveSeg - 8, -0.5, 2, 0.92);
      place(race.racers[4], curveSeg - 14, 0.36, 2, 0.9);
      place(race.racers[5], curveSeg - 20, -0.12, 2, 0.89);
      place(race.racers[6], curveSeg - 27, 0.6, 2, 0.87);
      place(race.racers[7], curveSeg - 34, -0.58, 2, 0.85);
      race.position = KR.standings(race).indexOf(p) + 1;
      KR.spawnParticles([{ type: 'spark', tier: 2 }, { type: 'spark', tier: 2 }, { type: 'spark', tier: 1 }], race);
    } else if (name === 'finish') {
      race.phase = 'finished'; race.time = 128.6; race.bestLap = 41.8; race.confetti = 3;
      race.message = 'FINISH!'; race.messageT = 2.6;
      place(p, 6, 0.05, 3, 0.9);
      p.finished = true; p.finishTime = 128.6; p.progress = KR.TOTAL_LAPS * race.trackLength - 128.6;
      var times = [131.2, 133.9, 136.4, 139.1, 142.8, 146.3, 150.7];
      for (var i = 1; i < 8; i++) {
        var r = race.racers[i];
        place(r, 6 - i * 5, (i % 2 ? -0.45 : 0.45), 3, 0.88);
        r.finished = true; r.finishTime = times[i - 1];
        r.progress = KR.TOTAL_LAPS * race.trackLength - times[i - 1];
      }
      race.position = 1;
      fillResults();
      setMode('results');
      return;
    }
    setMode('race');
  }

  // ---- wiring ----
  KR.input.initButtons();
  KR.input.handlers.any = function () { KR.audio.unlock(); };
  KR.input.handlers.pause = togglePause;
  KR.input.handlers.restart = function () { if (mode === 'race' || mode === 'pause' || mode === 'results') startRace(); };
  KR.input.handlers.mute = function () { syncSoundBtn(KR.audio.toggle()); };
  function syncSoundBtn(on) {
    document.getElementById('btnSound').textContent = on ? '🔊 Sound on' : '🔇 Sound off';
  }
  document.getElementById('btnStart').addEventListener('click', startRace);
  document.getElementById('btnHowStart').addEventListener('click', startRace);
  document.getElementById('btnAgain').addEventListener('click', startRace);
  document.getElementById('btnRestart').addEventListener('click', startRace);
  document.getElementById('btnHow').addEventListener('click', function () { KR.audio.click(); setMode('how'); });
  document.getElementById('btnHowBack').addEventListener('click', function () { setMode('title'); });
  document.getElementById('btnResume').addEventListener('click', togglePause);
  document.getElementById('btnQuit').addEventListener('click', toTitle);
  document.getElementById('btnResultsTitle').addEventListener('click', toTitle);
  document.getElementById('btnSound').addEventListener('click', function () {
    KR.audio.unlock(); syncSoundBtn(KR.audio.toggle());
  });
  canvas.addEventListener('pointerdown', function () { KR.audio.unlock(); });

  function handleEvents(events) {
    if (!events.length) return;
    KR.spawnParticles(events, race);
    events.forEach(function (e) {
      if (KR.audio[e.type]) KR.audio[e.type]();
      if (e.type === 'driftBoost') KR.audio.driftBoost();
      if (e.type === 'finalLap') KR.audio.finalLap();
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (shot) { // frozen staged scene, still redrawn (clouds/confetti settle)
      KR.render(ctx, race, { time: 12.5, dt: 0.016, hud: true, input: KR.input.state });
      return;
    }
    clock += dt;
    if (mode === 'race') {
      acc += dt;
      var steps = 0;
      while (acc >= STEP && steps < 5) {
        var inp = {
          left: KR.input.state.left, right: KR.input.state.right,
          up: KR.input.state.up, down: KR.input.state.down,
          drift: KR.input.state.drift, item: KR.input.consumeItem()
        };
        KR.stepRace(race, inp, STEP);
        handleEvents(race.events.slice());
        acc -= STEP; steps++;
      }
      if (steps === 5) acc = 0;
      KR.audio.setEngine(race.player.speed / KR.MAX_SPEED, race.player.boost > 0);
      if (race.phase === 'finished' && !resultsShown) {
        finishTimer += dt;
        if (finishTimer > 1.6) { resultsShown = true; fillResults(); setMode('results'); }
      }
    }
    KR.render(ctx, race, {
      time: clock, dt: dt, hud: mode === 'race' || mode === 'pause' || mode === 'results',
      input: KR.input.state
    });
  }

  if (params.get('autotest')) {
    var lines = [];
    function check(name, ok) { lines.push((ok ? 'PASS ' : 'FAIL ') + name); }
    var r0 = KR.newRace(7);
    check('grid has 8 racers, player 8th', r0.racers.length === 8 && KR.standings(r0)[7].isPlayer);
    var guard = 0;
    while (r0.phase === 'countdown' && guard++ < 600) KR.stepRace(r0, {}, STEP);
    check('countdown reaches GO', r0.phase === 'race');
    for (var i = 0; i < 60 * 20; i++) KR.stepRace(r0, { up: true }, STEP);
    check('player accelerates and moves', r0.player.speed > KR.MAX_SPEED * 0.5 && r0.player.progress > 0);
    r0.player.item = 'chili'; KR.useItem(r0, r0.player);
    check('turbo chili boosts', r0.player.boost > 0);
    var pre = document.createElement('pre'); pre.id = 'autotest';
    pre.textContent = lines.join('\n');
    document.body.appendChild(pre);
    document.title = lines.every(function (l) { return l.indexOf('PASS') === 0; }) ? 'AUTOTEST PASS' : 'AUTOTEST FAIL';
  }

  if (shot) stageShot(shot); else setMode('title');
  requestAnimationFrame(frame);
})();
