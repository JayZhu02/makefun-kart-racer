// Canvas renderer: pseudo-3D chase view, sunset coast, vector karts, HUD.
// Everything is drawn with paths — no image assets, fully offline.
(function () {
  var W = KR.W, H = KR.H;
  var COLORS = {
    light: { road: '#5b5f6e', grass: '#3fae5a', sand: '#f2d492', rumble: '#ffffff', lane: '#f7f3e8' },
    dark: { road: '#535765', grass: '#379e50', sand: '#eac987', rumble: '#ff5a5a', lane: null },
    start: { road: '#4c4f5c', grass: '#3fae5a', sand: '#f2d492', rumble: '#22242e', lane: null }
  };
  var particles = [];
  var minimapCache = null;

  function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
    ctx.closePath(); ctx.fill();
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function project(p, camX, camY, camZ) {
    p.camera.x = (p.world.x || 0) - camX;
    p.camera.y = p.world.y - camY;
    p.camera.z = p.world.z - camZ;
    p.screen.scale = KR.CAM_DEPTH / Math.max(1, p.camera.z);
    p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
    p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
    p.screen.w = Math.round(p.screen.scale * KR.ROAD_W * W / 2);
  }
  function fog(ctx, x, y, w, h, amount) {
    if (amount <= 0.01) return;
    ctx.globalAlpha = amount; ctx.fillStyle = '#ffd9b0'; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  }

  function drawSky(ctx, race, t) {
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    g.addColorStop(0, '#3a6fd8'); g.addColorStop(0.45, '#7fb2ec');
    g.addColorStop(0.78, '#ffc98a'); g.addColorStop(1, '#ffb27d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Sun low over the sea, with glow.
    var sunX = W * 0.72 - race.skyOffset * 160, sunY = H * 0.34;
    var glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 240);
    glow.addColorStop(0, 'rgba(255,236,170,0.95)'); glow.addColorStop(0.25, 'rgba(255,205,120,0.55)');
    glow.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 260, sunY - 260, 520, 520);
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(sunX, sunY, 38, 0, 7); ctx.fill();
    // Clouds drifting with parallax.
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (var i = 0; i < 7; i++) {
      var cx = ((i * 317 + t * 6 - race.skyOffset * 420) % (W + 360) + W + 360) % (W + 360) - 180;
      var cy = 52 + (i * 53) % 150, s = 0.7 + (i % 3) * 0.35;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62 * s, 20 * s, 0, 0, 7);
      ctx.ellipse(cx + 42 * s, cy + 6 * s, 46 * s, 16 * s, 0, 0, 7);
      ctx.ellipse(cx - 44 * s, cy + 8 * s, 40 * s, 14 * s, 0, 0, 7);
      ctx.fill();
    }
    // Far headland + nearer hills, two parallax layers.
    layer(ctx, race.skyOffset, H * 0.46, 74, '#6d7fc4', 0.55);
    layer(ctx, race.hillOffset, H * 0.52, 92, '#3e7d5a', 1);
    // Sea glints on the left horizon.
    ctx.fillStyle = 'rgba(90,170,230,0.5)';
    ctx.fillRect(0, H * 0.47, W * 0.3, H * 0.045);
  }
  function layer(ctx, offset, baseY, amp, color, seedMul) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H * 0.62);
    for (var x = 0; x <= W; x += 32) {
      var u = x / W + offset * seedMul;
      var y = baseY - Math.abs(Math.sin(u * 9.4) * 0.65 + Math.sin(u * 23.7) * 0.35) * amp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * 0.62); ctx.closePath(); ctx.fill();
  }

  function drawSegment(ctx, x1, y1, w1, x2, y2, w2, color) {
    var c = COLORS[color];
    var r1 = w1 / 7.5, r2 = w2 / 7.5, l1 = w1 / 34, l2 = w2 / 34;
    // Grass base, sand shoulder, rumble strips, asphalt.
    ctx.fillStyle = c.grass; ctx.fillRect(0, y2, W, y1 - y2);
    poly(ctx, x1 - w1 - r1 * 2.1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2 * 2.1, y2, c.sand);
    poly(ctx, x1 + w1 + r1 * 2.1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2 * 2.1, y2, c.sand);
    poly(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, c.rumble);
    poly(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, c.rumble);
    poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, c.road);
    if (color === 'start') {
      // Chequered start line across the asphalt.
      var cols = 10;
      for (var i = 0; i < cols; i++) {
        if (i % 2) continue;
        var ax1 = x1 - w1 + (2 * w1) * i / cols, ax2 = x1 - w1 + (2 * w1) * (i + 1) / cols;
        var bx1 = x2 - w2 + (2 * w2) * i / cols, bx2 = x2 - w2 + (2 * w2) * (i + 1) / cols;
        poly(ctx, ax1, y1, ax2, y1, bx2, y2, bx1, y2, '#f5f5f5');
      }
    } else if (c.lane) {
      var lanew1 = w1 * 2 / KR.LANES, lanew2 = w2 * 2 / KR.LANES, lx1 = x1 - w1 + lanew1, lx2 = x2 - w2 + lanew2;
      for (var lane = 1; lane < KR.LANES; lane++) {
        poly(ctx, lx1 - l1 / 2, y1, lx1 + l1 / 2, y1, lx2 + l2 / 2, y2, lx2 - l2 / 2, y2, c.lane);
        lx1 += lanew1; lx2 += lanew2;
      }
    }
  }

  // ---- roadside sprites (vector, rear-facing billboards) ----
  function drawSprite(ctx, type, x, y, scale, clipY) {
    var destW, destH;
    var sizes = { palm: [1050, 1750], pine: [950, 1850], sign: [760, 980], rock: [820, 560],
                  lamp: [360, 1500], house: [1750, 1250], stand: [2400, 1300], banner: [520, 1650], flag: [420, 1350] };
    var s = sizes[type] || sizes.pine;
    destW = s[0] * scale * W / 2; destH = s[1] * scale * W / 2;
    if (destW < 3) return;
    var dx = x - destW / 2, dy = y - destH;
    ctx.save();
    if (clipY < H) { ctx.beginPath(); ctx.rect(0, 0, W, clipY); ctx.clip(); }
    var u = destW / 100; // unit
    if (type === 'palm') {
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 7 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10 * u, y - 55 * u, x + 16 * u, y - 92 * u); ctx.stroke();
      ctx.strokeStyle = '#2e9e4f'; ctx.lineWidth = 6 * u;
      for (var i = 0; i < 6; i++) {
        var a = Math.PI * (0.08 + i * 0.17);
        ctx.beginPath(); ctx.moveTo(x + 16 * u, y - 92 * u);
        ctx.quadraticCurveTo(x + 16 * u + Math.cos(a) * 34 * u, y - 92 * u - Math.sin(a) * 26 * u,
                             x + 16 * u + Math.cos(a) * 48 * u, y - 92 * u - Math.sin(a) * 8 * u + 14 * u);
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4423';
      ctx.beginPath(); ctx.arc(x + 12 * u, y - 88 * u, 5 * u, 0, 7); ctx.arc(x + 21 * u, y - 87 * u, 5 * u, 0, 7); ctx.fill();
    } else if (type === 'pine') {
      ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 4 * u, y - 22 * u, 8 * u, 22 * u);
      var greens = ['#1f7a3d', '#27924a', '#31a856'];
      for (var j = 0; j < 3; j++) {
        var wHalf = (44 - j * 11) * u, base = y - (16 + j * 26) * u, top = base - 42 * u;
        ctx.fillStyle = greens[j];
        ctx.beginPath(); ctx.moveTo(x - wHalf, base); ctx.lineTo(x, top); ctx.lineTo(x + wHalf, base); ctx.closePath(); ctx.fill();
      }
    } else if (type === 'sign') {
      ctx.fillStyle = '#7a7f8c'; ctx.fillRect(x - 3 * u, y - 62 * u, 6 * u, 62 * u);
      rr(ctx, x - 38 * u, y - 98 * u, 76 * u, 40 * u, 7 * u);
      ctx.fillStyle = '#ffcf3f'; ctx.fill(); ctx.lineWidth = 4 * u; ctx.strokeStyle = '#274156'; ctx.stroke();
      ctx.fillStyle = '#274156';
      ctx.beginPath(); ctx.moveTo(x - 20 * u, y - 70 * u); ctx.lineTo(x + 8 * u, y - 70 * u);
      ctx.lineTo(x + 8 * u, y - 80 * u); ctx.lineTo(x + 26 * u, y - 66 * u); ctx.lineTo(x + 8 * u, y - 52 * u);
      ctx.lineTo(x + 8 * u, y - 62 * u); ctx.lineTo(x - 20 * u, y - 62 * u); ctx.closePath(); ctx.fill();
    } else if (type === 'rock') {
      ctx.fillStyle = '#8d93a5';
      ctx.beginPath(); ctx.moveTo(x - 46 * u, y); ctx.lineTo(x - 28 * u, y - 38 * u); ctx.lineTo(x + 4 * u, y - 56 * u);
      ctx.lineTo(x + 36 * u, y - 30 * u); ctx.lineTo(x + 46 * u, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a7adbd';
      ctx.beginPath(); ctx.moveTo(x - 28 * u, y - 38 * u); ctx.lineTo(x + 4 * u, y - 56 * u); ctx.lineTo(x + 14 * u, y - 18 * u);
      ctx.lineTo(x - 12 * u, y - 14 * u); ctx.closePath(); ctx.fill();
    } else if (type === 'lamp') {
      ctx.strokeStyle = '#3c4356'; ctx.lineWidth = 5 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 92 * u); ctx.quadraticCurveTo(x, y - 104 * u, x + 20 * u, y - 104 * u); ctx.stroke();
      var lg = ctx.createRadialGradient(x + 23 * u, y - 102 * u, 2, x + 23 * u, y - 102 * u, 26 * u);
      lg.addColorStop(0, 'rgba(255,240,180,0.95)'); lg.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x + 23 * u, y - 102 * u, 26 * u, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff2bb'; ctx.beginPath(); ctx.arc(x + 23 * u, y - 102 * u, 7 * u, 0, 7); ctx.fill();
    } else if (type === 'house') {
      ctx.fillStyle = '#fff4e0'; ctx.fillRect(x - 42 * u, y - 52 * u, 84 * u, 52 * u);
      ctx.fillStyle = '#e4572e';
      ctx.beginPath(); ctx.moveTo(x - 50 * u, y - 52 * u); ctx.lineTo(x, y - 86 * u); ctx.lineTo(x + 50 * u, y - 52 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7fd4e8'; ctx.fillRect(x - 30 * u, y - 42 * u, 18 * u, 18 * u); ctx.fillRect(x + 12 * u, y - 42 * u, 18 * u, 18 * u);
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(x - 8 * u, y - 30 * u, 16 * u, 30 * u);
    } else if (type === 'stand') {
      ctx.fillStyle = '#e8ecf4'; ctx.fillRect(x - 50 * u, y - 46 * u, 100 * u, 46 * u);
      ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x - 54 * u, y - 58 * u, 108 * u, 12 * u);
      var cols = ['#ff8a1e', '#2e9bff', '#ffd23e', '#58c93c', '#ff4f6d', '#ffffff'];
      for (var r2 = 0; r2 < 3; r2++) for (var c2 = 0; c2 < 12; c2++) {
        ctx.fillStyle = cols[(r2 * 12 + c2) % cols.length];
        ctx.beginPath(); ctx.arc(x - 44 * u + c2 * 8 * u, y - (36 - r2 * 12) * u, 3.1 * u, 0, 7); ctx.fill();
      }
    } else if (type === 'banner') {
      ctx.fillStyle = '#3c4356'; ctx.fillRect(x - 3 * u, y - 100 * u, 6 * u, 100 * u);
      var stripes = ['#ff5a5a', '#ffd23e', '#12c2b2', '#2e9bff'];
      for (var b = 0; b < 4; b++) { ctx.fillStyle = stripes[b]; ctx.fillRect(x + 3 * u, y - (100 - b * 11) * u, 30 * u, 11 * u); }
    } else if (type === 'flag') {
      ctx.fillStyle = '#3c4356'; ctx.fillRect(x - 2.5 * u, y - 96 * u, 5 * u, 96 * u);
      for (var fy = 0; fy < 3; fy++) for (var fx = 0; fx < 4; fx++) {
        ctx.fillStyle = (fx + fy) % 2 ? '#22242e' : '#ffffff';
        ctx.fillRect(x + 2.5 * u + fx * 8 * u, y - 96 * u + fy * 8 * u, 8 * u, 8 * u);
      }
    }
    ctx.restore();
    void dx; void dy;
  }

  // ---- kart (rear view) ----
  function drawKart(ctx, x, yBottom, w, racer, opts) {
    opts = opts || {};
    var def = racer.def, h = w * 0.78, u = w / 100;
    ctx.save();
    ctx.translate(x, yBottom);
    if (racer.spin > 0) ctx.scale(Math.cos(racer.spin * 9), 1);
    ctx.rotate((opts.tilt || 0));
    // Shadow
    ctx.fillStyle = 'rgba(20,24,40,0.35)';
    ctx.beginPath(); ctx.ellipse(0, -2 * u, 52 * u, 9 * u, 0, 0, 7); ctx.fill();
    // Boost flames
    if (racer.boost > 0) {
      var fl = (0.8 + Math.random() * 0.55) * u;
      [-16, 16].forEach(function (ex) {
        var fg = ctx.createLinearGradient(0, -14 * u, 0, -14 * u + 44 * fl);
        fg.addColorStop(0, '#fff6c9'); fg.addColorStop(0.35, '#ffb02e'); fg.addColorStop(1, 'rgba(255,80,40,0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.moveTo((ex - 8) * u, -16 * u); ctx.lineTo((ex + 8) * u, -16 * u);
        ctx.lineTo(ex * u, -16 * u + 46 * fl); ctx.closePath(); ctx.fill();
      });
    }
    // Rear tyres
    [-36, 36].forEach(function (tx) {
      rr(ctx, (tx - 11) * u, -32 * u, 22 * u, 32 * u, 8 * u);
      ctx.fillStyle = '#1d1f26'; ctx.fill();
      ctx.fillStyle = '#343845'; rr(ctx, (tx - 11) * u, -32 * u, 22 * u, 9 * u, 4 * u); ctx.fill();
      ctx.fillStyle = '#c9cedb'; ctx.beginPath(); ctx.arc(tx * u, -13 * u, 7.5 * u, 0, 7); ctx.fill();
      ctx.fillStyle = def.color; ctx.beginPath(); ctx.arc(tx * u, -13 * u, 3.6 * u, 0, 7); ctx.fill();
    });
    // Body
    var bg = ctx.createLinearGradient(0, -58 * u, 0, -8 * u);
    bg.addColorStop(0, def.color); bg.addColorStop(1, def.dark);
    rr(ctx, -37 * u, -50 * u, 74 * u, 40 * u, 12 * u); ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; rr(ctx, -37 * u, -50 * u, 74 * u, 10 * u, 5 * u); ctx.fill();
    // Side pods + front wheels hint
    [-46, 46].forEach(function (tx) {
      rr(ctx, (tx - 8) * u, -40 * u, 16 * u, 24 * u, 6 * u); ctx.fillStyle = '#1d1f26'; ctx.fill();
    });
    // Seat back + driver torso
    rr(ctx, -21 * u, -66 * u, 42 * u, 30 * u, 10 * u); ctx.fillStyle = '#274156'; ctx.fill();
    rr(ctx, -17 * u, -72 * u, 34 * u, 26 * u, 10 * u); ctx.fillStyle = def.dark; ctx.fill();
    ctx.fillStyle = '#ffffff'; rr(ctx, -17 * u, -60 * u, 34 * u, 6 * u, 3 * u); ctx.fill();
    // Arms to the wheel
    ctx.strokeStyle = def.dark; ctx.lineWidth = 8 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-15 * u, -64 * u); ctx.lineTo(-24 * u, -50 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(15 * u, -64 * u); ctx.lineTo(24 * u, -50 * u); ctx.stroke();
    // Helmet
    var hg = ctx.createRadialGradient(-6 * u, -92 * u, 4 * u, 0, -84 * u, 24 * u);
    hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.35, def.helmet); hg.addColorStop(1, def.dark);
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, -82 * u, 16.5 * u, 0, 7); ctx.fill();
    ctx.fillStyle = def.color; rr(ctx, -16.5 * u, -90 * u, 33 * u, 7 * u, 3.5 * u); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-7 * u, -94 * u, 7 * u, 4 * u, -0.5, 0, 7); ctx.fill();
    // Spoiler
    ctx.fillStyle = '#22242e'; ctx.fillRect(-30 * u, -62 * u, 6 * u, 14 * u); ctx.fillRect(24 * u, -62 * u, 6 * u, 14 * u);
    rr(ctx, -40 * u, -68 * u, 80 * u, 8 * u, 4 * u); ctx.fillStyle = def.dark; ctx.fill();
    ctx.fillStyle = def.color; rr(ctx, -40 * u, -68 * u, 80 * u, 3.5 * u, 2 * u); ctx.fill();
    // Exhausts + number plate
    [-16, 16].forEach(function (ex) {
      ctx.fillStyle = '#9aa1b5'; ctx.beginPath(); ctx.arc(ex * u, -15 * u, 6 * u, 0, 7); ctx.fill();
      ctx.fillStyle = '#3c4356'; ctx.beginPath(); ctx.arc(ex * u, -15 * u, 3.6 * u, 0, 7); ctx.fill();
    });
    rr(ctx, -11 * u, -42 * u, 22 * u, 20 * u, 4 * u); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.fillStyle = '#22242e'; ctx.font = 'bold ' + Math.round(15 * u) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(racer.idx + 1), 0, -31 * u);
    // Shield bubble
    if (racer.shield > 0) {
      var sg = ctx.createRadialGradient(-14 * u, -78 * u, 6 * u, 0, -48 * u, 62 * u);
      sg.addColorStop(0, 'rgba(190,240,255,0.10)'); sg.addColorStop(0.8, 'rgba(120,210,255,0.20)');
      sg.addColorStop(1, 'rgba(160,230,255,0.55)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, -48 * u, 60 * u, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(210,245,255,0.85)'; ctx.lineWidth = 2.2 * u; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(-26 * u, -84 * u, 13 * u, 6 * u, -0.6, 0, 7); ctx.fill();
    }
    ctx.restore();
    // Name tag for AI karts close enough to read
    if (opts.name && w > 54) {
      ctx.font = 'bold ' + Math.max(11, Math.round(w * 0.085)) + 'px system-ui, sans-serif';
      var tw = ctx.measureText(def.name).width + 16;
      rr(ctx, x - tw / 2, yBottom - h - 30, tw, 22, 11);
      ctx.fillStyle = 'rgba(18,24,44,0.72)'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(def.name, x, yBottom - h - 18);
    }
  }

  function drawBox(ctx, x, yBottom, w, t, taken) {
    if (taken > 0) return;
    var bob = Math.sin(t * 3.2 + x * 0.01) * w * 0.06;
    var s = w, cx = x, cy = yBottom - s * 0.72 + bob;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 2 + x) * 0.08);
    var g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
    g.addColorStop(0, '#7df0ff'); g.addColorStop(0.5, '#2e9bff'); g.addColorStop(1, '#9b4dff');
    rr(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(2, s * 0.06); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold ' + Math.round(s * 0.62) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, s * 0.03);
    ctx.restore();
    // Glow ring on the road
    ctx.strokeStyle = 'rgba(125,240,255,0.55)'; ctx.lineWidth = Math.max(2, w * 0.05);
    ctx.beginPath(); ctx.ellipse(x, yBottom, w * 0.62, w * 0.16, 0, 0, 7); ctx.stroke();
  }
  function drawPeel(ctx, x, yBottom, w) {
    var u = w / 100;
    ctx.fillStyle = 'rgba(20,24,40,0.3)';
    ctx.beginPath(); ctx.ellipse(x, yBottom, 34 * u, 8 * u, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7ac74f'; ctx.lineWidth = 11 * u; ctx.lineCap = 'round';
    [-1, 0, 1].forEach(function (d) {
      ctx.beginPath(); ctx.moveTo(x, yBottom - 4 * u);
      ctx.quadraticCurveTo(x + d * 26 * u, yBottom - 20 * u, x + d * 38 * u, yBottom - 6 * u); ctx.stroke();
    });
    ctx.strokeStyle = '#a8e063'; ctx.lineWidth = 6 * u;
    ctx.beginPath(); ctx.moveTo(x, yBottom - 6 * u); ctx.lineTo(x, yBottom - 30 * u); ctx.stroke();
    ctx.fillStyle = '#5da23a'; ctx.beginPath(); ctx.arc(x, yBottom - 32 * u, 6 * u, 0, 7); ctx.fill();
  }

  KR.spawnParticles = function (events, race) {
    var px = W / 2 + race.player.offset * 40, py = H - 96;
    events.forEach(function (e) {
      var i, n = 0, colors = [], vx = 0, vy = 0, life = 0.6, size = 4, grav = 0;
      if (e.type === 'spark') { n = 3; colors = e.tier >= 2 ? ['#6ee7ff', '#2e9bff', '#ffffff'] : ['#ffd23e', '#ff9a2e']; vx = 130; vy = -60; life = 0.4; size = 3.5; }
      else if (e.type === 'dust') { n = 2; colors = ['#e8d9ae', '#d9c48f']; vx = 60; vy = -40; life = 0.7; size = 7; }
      else if (e.type === 'pickup' || e.type === 'item') { n = 16; colors = ['#7df0ff', '#ffd23e', '#ff8ad4', '#ffffff']; vx = 190; vy = -190; life = 0.8; size = 4.5; grav = 320; }
      else if (e.type === 'boost' || e.type === 'driftBoost') { n = 14; colors = ['#ffb02e', '#ff5a3c', '#fff3c4']; vx = 90; vy = 160; life = 0.5; size = 5; }
      else if (e.type === 'bump' || e.type === 'spin' || e.type === 'shieldPop') { n = 12; colors = ['#ffffff', '#ffd23e', '#c9cedb']; vx = 220; vy = -160; life = 0.6; size = 4; grav = 380; }
      for (i = 0; i < n; i++) {
        particles.push({
          x: px + (Math.random() - 0.5) * 130, y: py + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 2 * vx, vy: vy * (0.4 + Math.random() * 0.8),
          life: life * (0.6 + Math.random() * 0.7), age: 0, size: size * (0.6 + Math.random()),
          color: colors[i % colors.length], grav: grav
        });
      }
    });
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  };
  function drawParticles(ctx, dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i]; p.age += dt;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.age / p.life; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawConfetti(ctx, t) {
    var cols = ['#ff5a5a', '#ffd23e', '#12c2b2', '#2e9bff', '#ff8ad4', '#58c93c'];
    for (var i = 0; i < 130; i++) {
      var x = (i * 173 + Math.sin(t * 2 + i) * 26) % W;
      var y = ((i * 97 + t * 190 * (0.7 + (i % 5) * 0.12)) % (H + 40)) - 20;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 3 + i);
      ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
    }
  }

  // ---- HUD ----
  function pill(ctx, x, y, w, h, fill) {
    rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = fill || 'rgba(16,22,44,0.78)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function drawHUD(ctx, race, ui, t) {
    var p = race.player;
    ctx.textBaseline = 'middle';
    // Top-left: lap + time
    pill(ctx, 22, 20, 196, 52);
    ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('LAP', 42, 38);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(Math.min(p.lap, KR.TOTAL_LAPS) + ' / ' + KR.TOTAL_LAPS, 42, 62 - 4);
    pill(ctx, 22, 82, 196, 40);
    ctx.fillStyle = '#9fd8ff'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('TIME', 42, 102);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(KR.fmtTime(race.time), 200, 102);
    if (isFinite(race.bestLap)) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('best ' + KR.fmtTime(race.bestLap), 42, 140);
    }
    // Minimap
    if (!minimapCache || minimapCache.seg !== race.segments) {
      minimapCache = { seg: race.segments, pts: KR.minimapPoints(race.segments) };
    }
    var mx = 22, my = 150, mw = 150, mh = 150;
    rr(ctx, mx, my, mw, mh, 16); ctx.fillStyle = 'rgba(16,22,44,0.62)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    var pts = minimapCache.pts;
    ctx.beginPath();
    pts.forEach(function (pt, i) {
      var x = mx + 14 + pt.x * (mw - 28), y = my + 14 + pt.y * (mh - 28);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = '#5b5f6e'; ctx.lineWidth = 2.6; ctx.stroke();
    race.racers.forEach(function (r) {
      var pt = KR.minimapPos(pts, r.z / race.trackLength);
      var x = mx + 14 + pt.x * (mw - 28), y = my + 14 + pt.y * (mh - 28);
      ctx.fillStyle = r.def.color; ctx.beginPath(); ctx.arc(x, y, r.isPlayer ? 6 : 4.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
    });
    // Top-right: position + standings board
    var pos = race.position;
    pill(ctx, W - 218, 20, 196, 64, pos === 1 ? 'rgba(160,105,0,0.88)' : 'rgba(16,22,44,0.78)');
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText(pos + (pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'), W - 142, 54);
    ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('/ 8', W - 62, 58);
    var board = KR.standings(race);
    rr(ctx, W - 218, 94, 196, 8 * 27 + 14, 14); ctx.fillStyle = 'rgba(16,22,44,0.66)'; ctx.fill();
    board.forEach(function (r, i) {
      var y = 94 + 20 + i * 27;
      if (r.isPlayer) { rr(ctx, W - 210, y - 12, 180, 24, 8); ctx.fillStyle = 'rgba(18,194,178,0.4)'; ctx.fill(); }
      ctx.fillStyle = r.def.color; ctx.beginPath(); ctx.arc(W - 192, y, 7, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText((i + 1) + '  ' + r.def.name, W - 176, y);
      ctx.textAlign = 'right'; ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.fillText(r.finished ? KR.fmtTime(r.finishTime) : 'L' + Math.min(r.lap, KR.TOTAL_LAPS), W - 38, y);
    });
    // Bottom-right: speed + item slot (above the touch pedals)
    var kmh = Math.round(p.speed / KR.MAX_SPEED * 118);
    pill(ctx, W - 218, H - 196, 196, 56);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.fillText(String(kmh), W - 92, H - 167);
    ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = '#9fd8ff'; ctx.textAlign = 'left';
    ctx.fillText('km/h', W - 84, H - 160);
    // Item slot
    var ix = W - 218, iy = H - 292, isz = 84;
    rr(ctx, ix, iy, isz, isz, 18);
    ctx.fillStyle = p.item || p.roulette > 0 ? 'rgba(46,90,180,0.88)' : 'rgba(16,22,44,0.62)'; ctx.fill();
    ctx.strokeStyle = p.item ? '#ffd23e' : 'rgba(255,255,255,0.4)'; ctx.lineWidth = p.item ? 3.5 : 1.5; ctx.stroke();
    ctx.textAlign = 'center';
    if (p.roulette > 0) {
      var icons = ['🌶', '🫧', '🍈'];
      ctx.font = '44px system-ui, sans-serif';
      ctx.fillText(icons[Math.floor(t * 14) % 3], ix + isz / 2, iy + isz / 2 + 2);
    } else if (p.item) {
      ctx.font = '46px system-ui, sans-serif';
      ctx.fillText(KR.ITEMS[p.item].icon, ix + isz / 2, iy + isz / 2 - 6);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText({ chili: 'Turbo Chili', shield: 'Shield', peel: 'Melon Peel' }[p.item], ix + isz / 2, iy + isz - 13);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText('?', ix + isz / 2, iy + isz / 2 - 4);
      ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillText('ITEM', ix + isz / 2, iy + isz - 13);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(p.item ? 'SPACE to use' : 'grab a ? box', ix + isz + 10, iy + isz / 2);
    // Drift charge meter
    if (p.driftCharge > 0.05 || p.drift !== 0) {
      var dw = 220, dx0 = W / 2 - dw / 2, dy0 = H - 42;
      rr(ctx, dx0, dy0, dw, 16, 8); ctx.fillStyle = 'rgba(16,22,44,0.7)'; ctx.fill();
      var frac = Math.min(1, p.driftCharge / 1.8);
      rr(ctx, dx0 + 3, dy0 + 3, (dw - 6) * frac, 10, 5);
      ctx.fillStyle = p.driftCharge >= 1.8 ? '#6ee7ff' : p.driftCharge >= 1 ? '#2e9bff' : '#ffd23e'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.driftCharge >= 1 ? 'RELEASE FOR BOOST!' : 'DRIFTING…', W / 2, dy0 - 14);
    }
    // Centre message / countdown
    if (race.phase === 'countdown') {
      var n = Math.ceil(race.countT - 0.6);
      // Start lights
      for (var li = 0; li < 3; li++) {
        var lx = W / 2 + (li - 1) * 74, ly = 118;
        ctx.fillStyle = 'rgba(16,22,44,0.85)'; ctx.beginPath(); ctx.arc(lx, ly, 31, 0, 7); ctx.fill();
        ctx.fillStyle = (3 - li) >= n && n >= 1 ? '#ff4444' : '#5a2b2b';
        ctx.beginPath(); ctx.arc(lx, ly, 23, 0, 7); ctx.fill();
      }
      if (n >= 1 && n <= 3) {
        ctx.font = 'bold 120px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(16,22,44,0.85)';
        ctx.strokeText(String(n), W / 2, H * 0.42);
        ctx.fillStyle = '#ffd23e'; ctx.fillText(String(n), W / 2, H * 0.42);
      }
    } else if (race.messageT > 0 && race.message) {
      var scale = 1 + Math.max(0, race.messageT - 0.85) * 0.5;
      ctx.save(); ctx.translate(W / 2, H * 0.3); ctx.scale(scale, scale);
      ctx.font = 'bold 64px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(16,22,44,0.88)';
      ctx.strokeText(race.message, 0, 0);
      ctx.fillStyle = race.message === 'GO!' ? '#58e05c' : '#ffd23e';
      ctx.fillText(race.message, 0, 0); ctx.restore();
    }
    void ui;
  }

  KR.render = function (ctx, race, ui) {
    var t = ui.time, dt = ui.dt || 0.016;
    var p = race.player;
    var position = ((p.z - KR.PLAYER_Z) % race.trackLength + race.trackLength) % race.trackLength;
    var baseSeg = KR.findSegment(race.segments, position);
    var basePct = (position % KR.SEG) / KR.SEG;
    var playerSeg = KR.findSegment(race.segments, p.z);
    var playerPct = (p.z % KR.SEG) / KR.SEG;
    var playerY = KR.lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
    var maxy = H;
    var x = 0, dx = -(baseSeg.curve * basePct);
    var shakeX = race.shake > 0 ? (Math.random() - 0.5) * 14 * race.shake : 0;
    var shakeY = race.shake > 0 ? (Math.random() - 0.5) * 10 * race.shake : 0;
    ctx.save(); ctx.translate(shakeX, shakeY);
    drawSky(ctx, race, t);
    // Assign karts to segments for this frame.
    race.segments.forEach(function (s) { s.karts.length = 0; });
    race.racers.forEach(function (r) { if (!r.isPlayer) KR.findSegment(race.segments, r.z).karts.push(r); });
    var n, segment;
    for (n = 0; n < KR.DRAW; n++) {
      segment = race.segments[(baseSeg.index + n) % race.segments.length];
      segment.looped = segment.index < baseSeg.index;
      segment.fog = Math.pow(n / KR.DRAW, 2) * 0.92;
      segment.clip = maxy;
      project(segment.p1, p.offset * KR.ROAD_W - x, playerY + KR.CAM_H, position - (segment.looped ? race.trackLength : 0));
      project(segment.p2, p.offset * KR.ROAD_W - x - dx, playerY + KR.CAM_H, position - (segment.looped ? race.trackLength : 0));
      x += dx; dx += segment.curve;
      if (segment.p1.camera.z <= KR.CAM_DEPTH || segment.p2.screen.y >= segment.p1.screen.y || segment.p2.screen.y >= maxy) continue;
      drawSegment(ctx, segment.p1.screen.x, segment.p1.screen.y, segment.p1.screen.w,
                       segment.p2.screen.x, segment.p2.screen.y, segment.p2.screen.w, segment.color);
      fog(ctx, 0, segment.p2.screen.y, W, segment.p1.screen.y - segment.p2.screen.y, segment.fog * 0.55);
      maxy = segment.p1.screen.y;
    }
    // Sprites, boxes, peels, rival karts — far to near.
    for (n = KR.DRAW - 1; n > 0; n--) {
      segment = race.segments[(baseSeg.index + n) % race.segments.length];
      var scale = segment.p1.screen.scale;
      var sx = segment.p1.screen.x, sy = segment.p1.screen.y;
      segment.sprites.forEach(function (spr) {
        var destX = sx + scale * spr.offset * KR.ROAD_W * W / 2;
        drawSprite(ctx, spr.type, destX, sy, scale, segment.clip);
      });
      segment.boxes.forEach(function (box) {
        var bw = 620 * scale * W / 2;
        if (bw > 6) drawBox(ctx, sx + scale * box.offset * KR.ROAD_W * W / 2, sy, bw, t, box.taken);
      });
      segment.peels.forEach(function (peel) {
        var pw = 560 * scale * W / 2;
        if (pw > 6) drawPeel(ctx, sx + scale * peel.offset * KR.ROAD_W * W / 2, sy, pw);
      });
      segment.karts.forEach(function (r) {
        var kartW = 660 * scale * W / 2;
        if (kartW < 8) return;
        var kx = sx + scale * r.offset * KR.ROAD_W * W / 2;
        // Interpolate within the segment so rivals move smoothly.
        var pctIn = ((r.z % KR.SEG) / KR.SEG);
        var ky = KR.lerp(sy, segment.p2.screen.y, pctIn);
        drawKart(ctx, kx, ky, kartW, r, { name: true, tilt: 0 });
      });
    }
    // Player kart, bottom centre, leaning with steering and drift.
    var steer = (ui.input && ui.input.right ? 1 : 0) - (ui.input && ui.input.left ? 1 : 0);
    var bounce = Math.sin(t * 22) * (p.speed / KR.MAX_SPEED) * 2.2;
    var playerW = 330;
    var playerX = W / 2 + steer * 16 + (p.drift ? p.drift * 26 : 0);
    drawKart(ctx, playerX, H - 26 + bounce, playerW, p, {
      tilt: steer * 0.045 + (p.drift ? p.drift * 0.14 : 0)
    });
    // Speed lines while boosting.
    if (p.boost > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var si = 0; si < 14; si++) {
        var ang = (si / 14) * Math.PI * 2 + t * 2;
        var r1 = 300 + Math.random() * 160, r2 = r1 + 60 + Math.random() * 70;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(ang) * r1, H / 2 + Math.sin(ang) * r1 * 0.62);
        ctx.lineTo(W / 2 + Math.cos(ang) * r2, H / 2 + Math.sin(ang) * r2 * 0.62);
        ctx.stroke();
      }
    }
    drawParticles(ctx, dt);
    if (race.confetti > 0) drawConfetti(ctx, t);
    ctx.restore();
    if (ui.hud !== false) drawHUD(ctx, race, ui, t);
  };
})();
