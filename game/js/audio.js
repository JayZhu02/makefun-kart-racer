// Synthesized sound: engine hum, countdown beeps, item jingles, cheerful loop.
// WebAudio only, no audio files, nothing fetched. Starts on first user gesture.
KR.audio = (function () {
  var ctx = null, master = null, engine = null, engineGain = null, musicTimer = null, step = 0;
  var enabled = true;
  function ensure() {
    if (ctx || !enabled) return ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensure()) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, freq) {
    if (!ensure()) return;
    var n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900;
    var g = ctx.createGain(); g.gain.value = vol || 0.15;
    src.connect(f); f.connect(g); g.connect(master); src.start();
  }
  // Sunny little loop in C major pentatonic, square lead + triangle bass.
  var LEAD = [523, 0, 659, 784, 0, 659, 880, 784, 659, 0, 587, 659, 523, 0, 0, 0,
              523, 0, 659, 784, 1047, 0, 880, 784, 659, 587, 659, 0, 523, 0, 0, 0];
  var BASS = [131, 196, 147, 196, 165, 196, 147, 196];
  function musicTick() {
    if (!ctx || !enabled) return;
    var note = LEAD[step % LEAD.length];
    if (note) tone(note, 0.16, 'square', 0.045);
    if (step % 4 === 0) tone(BASS[(step / 4 | 0) % BASS.length], 0.34, 'triangle', 0.09);
    step++;
  }
  return {
    get enabled() { return enabled; },
    toggle: function () {
      enabled = !enabled;
      if (!enabled) { this.stopEngine(); this.stopMusic(); }
      return enabled;
    },
    unlock: function () { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    startEngine: function () {
      if (!ensure() || engine) return;
      engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 55;
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
      engine.connect(f); f.connect(engineGain); engineGain.connect(master); engine.start();
    },
    setEngine: function (speedPct, boosting) {
      if (!engine) return;
      engine.frequency.value = 52 + speedPct * 165 + (boosting ? 38 : 0);
      engineGain.gain.value = enabled ? 0.028 + speedPct * 0.035 : 0;
    },
    stopEngine: function () { if (engine) { try { engine.stop(); } catch (e) {} engine = null; } },
    startMusic: function () { if (ensure() && !musicTimer) musicTimer = setInterval(musicTick, 168); },
    stopMusic: function () { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } },
    count: function () { tone(440, 0.16, 'square', 0.14); },
    go: function () { tone(880, 0.42, 'square', 0.16); tone(1320, 0.42, 'square', 0.08, null, 0.02); },
    pickup: function () { tone(988, 0.09, 'square', 0.11); tone(1319, 0.14, 'square', 0.11, null, 0.08); },
    item: function () { [784, 988, 1175].forEach(function (f, i) { tone(f, 0.12, 'square', 0.1, null, i * 0.07); }); },
    boost: function () { noise(0.5, 0.16, 1400); tone(320, 0.5, 'sawtooth', 0.07, 980); },
    shield: function () { tone(660, 0.3, 'sine', 0.14, 990); },
    shieldPop: function () { noise(0.18, 0.14, 2200); tone(990, 0.2, 'sine', 0.1, 440); },
    peel: function () { tone(520, 0.16, 'sine', 0.1, 260); },
    spin: function () { tone(900, 0.7, 'square', 0.11, 180); noise(0.4, 0.1, 700); },
    bump: function () { noise(0.14, 0.2, 300); tone(110, 0.16, 'sine', 0.16, 60); },
    driftBoost: function () { tone(587, 0.28, 'sawtooth', 0.08, 1175); noise(0.3, 0.1, 1800); },
    lap: function () { [659, 880].forEach(function (f, i) { tone(f, 0.16, 'square', 0.11, null, i * 0.11); }); },
    finalLap: function () { [659, 880, 1047, 1319].forEach(function (f, i) { tone(f, 0.18, 'square', 0.12, null, i * 0.1); }); },
    finish: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.26, 'square', 0.12, null, i * 0.14); }); },
    click: function () { tone(740, 0.06, 'square', 0.08); }
  };
})();
