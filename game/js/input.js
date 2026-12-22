// Keyboard + mouse + touch input. Buttons are DOM (see index.html) so they are
// clickable, focusable and labelled; keys mirror them.
KR.input = (function () {
  var state = { left: false, right: false, up: false, down: false, drift: false, item: false };
  var handlers = { pause: null, any: null };
  var KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ShiftLeft: 'drift', ShiftRight: 'drift', KeyX: 'drift', KeyK: 'drift'
  };
  function isItemKey(code) { return code === 'Space' || code === 'KeyE' || code === 'KeyJ' || code === 'Enter'; }
  document.addEventListener('keydown', function (e) {
    if (handlers.any) handlers.any();
    if (KEYMAP[e.code]) { state[KEYMAP[e.code]] = true; e.preventDefault(); }
    else if (isItemKey(e.code)) { if (!e.repeat) state.item = true; e.preventDefault(); }
    else if (e.code === 'Escape' || e.code === 'KeyP') { if (handlers.pause) handlers.pause(); }
    else if (e.code === 'KeyM') { if (handlers.mute) handlers.mute(); }
    else if (e.code === 'KeyR') { if (handlers.restart) handlers.restart(); }
  });
  document.addEventListener('keyup', function (e) {
    if (KEYMAP[e.code]) state[KEYMAP[e.code]] = false;
  });
  window.addEventListener('blur', function () {
    state.left = state.right = state.up = state.down = state.drift = false;
  });
  // Hold-to-press on-screen pedals / steering (mouse and touch alike).
  function bindHold(id, prop) {
    var el = document.getElementById(id);
    if (!el) return;
    var on = function (e) { e.preventDefault(); if (handlers.any) handlers.any(); state[prop] = true; el.classList.add('held'); };
    var off = function () { state[prop] = false; el.classList.remove('held'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  return {
    state: state, handlers: handlers,
    initButtons: function () {
      bindHold('btnLeft', 'left'); bindHold('btnRight', 'right');
      bindHold('btnGas', 'up'); bindHold('btnBrake', 'down');
      bindHold('btnDrift', 'drift');
      var item = document.getElementById('btnItem');
      if (item) item.addEventListener('pointerdown', function (e) {
        e.preventDefault(); if (handlers.any) handlers.any(); state.item = true;
      });
    },
    // One-shot item flag, consumed by the simulation each frame.
    consumeItem: function () { var v = state.item; state.item = false; return v; }
  };
})();
