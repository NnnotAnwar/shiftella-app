// Real-proportion device frames for the promo. Sizes are in points (pt) × scale,
// taken from the devices: iPhone 15 (393×852 pt, 55 pt screen corners, Dynamic
// Island 125×37 pt at 11 pt, status bar 59 pt, home indicator 134×5 pt) and
// iPad 11" (834×1194 pt portrait / 1194×834 pt landscape, 18 pt corners, status
// bar 24 pt). The app under them is recorded with the same safe areas, so
// nothing important sits under a corner or the status bar.
(function () {
  const SPEC = {
    iphone: { w: 393, h: 852, r: 55, bezel: 12, status: 59 },
    ipad: { w: 834, h: 1194, r: 18, bezel: 22, status: 24 },
    ipadL: { w: 1194, h: 834, r: 18, bezel: 22, status: 24 },
  };
  const ICONS = {
    signal: '<svg viewBox="0 0 18 12" width="100%" height="100%"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>',
    wifi: '<svg viewBox="0 0 16 12" width="100%" height="100%"><path d="M8 11.6l2.4-2.9a3.6 3.6 0 0 0-4.8 0z"/><path d="M8 3.9c2 0 3.9.8 5.3 2.1l1.4-1.7A10 10 0 0 0 8 1.6 10 10 0 0 0 1.3 4.3l1.4 1.7A7.7 7.7 0 0 1 8 3.9z" opacity=".95"/><path d="M8 6.6c1.3 0 2.5.5 3.4 1.3l1.5-1.8A7 7 0 0 0 8 4.3a7 7 0 0 0-4.9 1.8l1.5 1.8c.9-.8 2.1-1.3 3.4-1.3z"/></svg>',
    battery: '<svg viewBox="0 0 28 13" width="100%" height="100%"><rect x=".5" y=".5" width="24" height="12" rx="3.6" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="21" height="9" rx="2.2"/><path d="M26 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2z" opacity=".45"/></svg>',
  };
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const easeOut = (v) => 1 - Math.pow(1 - clamp01(v), 3);
  const easeInOut = (v) => { const k = clamp01(v); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };

  class Device {
    // sizePx: the outer height (or the outer width with byWidth), bezel included.
    constructor(kind, sizePx, byWidth = false) {
      const sp = (this.sp = SPEC[kind]);
      this.kind = kind;
      const s = (this.s = sizePx / ((byWidth ? sp.w : sp.h) + 2 * sp.bezel));
      const b = (this.b = sp.bezel * s);
      const W = sp.w * s, H = sp.h * s;
      this.outerW = W + 2 * b; this.outerH = H + 2 * b;
      const root = (this.root = document.createElement('div'));
      root.className = `dev dev-${kind}`;
      Object.assign(root.style, { width: W + 2 * b + 'px', height: H + 2 * b + 'px', borderRadius: sp.r * s + b + 'px', padding: b + 'px' });
      if (kind === 'iphone') {
        // side buttons: action + volume (left), power (right)
        for (const [side, top, len] of [['l', 0.155, 0.04], ['l', 0.215, 0.075], ['l', 0.305, 0.075], ['r', 0.24, 0.12]]) {
          const k = document.createElement('i');
          k.className = 'key';
          Object.assign(k.style, { top: top * (H + 2 * b) + 'px', height: len * (H + 2 * b) + 'px', [side === 'l' ? 'left' : 'right']: -0.012 * W + 'px', width: 0.016 * W + 'px' });
          root.appendChild(k);
        }
      }
      const screen = (this.screen = document.createElement('div'));
      screen.className = 'dev-screen';
      Object.assign(screen.style, { width: W + 'px', height: H + 'px', borderRadius: sp.r * s + 'px' });
      const img = (this.img = document.createElement('img'));
      Object.assign(img.style, { width: W + 'px', height: H + 'px' });
      screen.appendChild(img);

      // status bar
      const bar = document.createElement('div');
      bar.className = 'dev-status';
      bar.style.height = sp.status * s + 'px';
      const clock = (this.clock = document.createElement('span'));
      clock.className = 'dev-clock';
      const icons = document.createElement('span');
      icons.className = 'dev-icons';
      if (kind === 'iphone') {
        Object.assign(clock.style, { left: 0, width: 133 * s + 'px', top: 19 * s + 'px', fontSize: 17 * s + 'px' });
        Object.assign(icons.style, { right: 22 * s + 'px', top: 24.5 * s + 'px', height: 12.5 * s + 'px', gap: 6 * s + 'px' });
        icons.innerHTML = `<i style="width:${18 * s}px">${ICONS.signal}</i><i style="width:${16 * s}px">${ICONS.wifi}</i><i style="width:${28 * s}px">${ICONS.battery}</i>`;
        const island = document.createElement('div');
        island.className = 'dev-island';
        Object.assign(island.style, { width: 125 * s + 'px', height: 37 * s + 'px', top: 11 * s + 'px', marginLeft: -62.5 * s + 'px', borderRadius: 18.5 * s + 'px' });
        bar.appendChild(island);
      } else {
        Object.assign(clock.style, { left: 20 * s + 'px', top: 5 * s + 'px', fontSize: 13 * s + 'px', textAlign: 'left' });
        Object.assign(icons.style, { right: 18 * s + 'px', top: 6.5 * s + 'px', height: 11 * s + 'px', gap: 6 * s + 'px' });
        icons.innerHTML = `<i style="width:${15 * s}px">${ICONS.wifi}</i><b style="font-size:${12 * s}px">100 %</b><i style="width:${25 * s}px">${ICONS.battery}</i>`;
      }
      bar.appendChild(clock);
      bar.appendChild(icons);
      screen.appendChild(bar);

      const home = document.createElement('div');
      home.className = 'dev-home';
      const hw = kind === 'iphone' ? 134 : kind === 'ipadL' ? 280 : 200;
      Object.assign(home.style, { width: hw * s + 'px', height: 5 * s + 'px', bottom: (kind === 'iphone' ? 8 : 7) * s + 'px', marginLeft: (-hw / 2) * s + 'px', borderRadius: 3 * s + 'px' });
      screen.appendChild(home);

      // Tap indicator: a fingertip dot (glides between quick taps) + a press ripple.
      const fs = 40 * s, bw = Math.max(2.5, 3 * s);
      const ripple = (this.rippleEl = document.createElement('div'));
      ripple.className = 'dev-ripple';
      Object.assign(ripple.style, { width: fs + 'px', height: fs + 'px', margin: -fs / 2 + 'px 0 0 ' + -fs / 2 + 'px', borderWidth: bw + 'px' });
      const dot = (this.dotEl = document.createElement('div'));
      dot.className = 'dev-dot';
      Object.assign(dot.style, { width: fs + 'px', height: fs + 'px', margin: -fs / 2 + 'px 0 0 ' + -fs / 2 + 'px', borderWidth: bw + 'px',
        boxShadow: `0 0 0 ${Math.max(1.5, 2 * s)}px rgba(255,255,255,.95), 0 ${4 * s}px ${14 * s}px rgba(20,10,80,.45)` });
      screen.appendChild(ripple);
      screen.appendChild(dot);
      root.appendChild(screen);
    }
    async setSrc(src) {
      if (this.img.dataset.src === src) return;
      this.img.dataset.src = src;
      this.img.src = src;
      try { await this.img.decode(); } catch (e) {}
    }
    setClock(text, date) {
      this.clock.textContent = this.kind !== 'iphone' && date ? `${text}  ${date}` : text;
    }
    zoom(z, origin) {
      this.img.style.transformOrigin = origin || '50% 50%';
      this.img.style.transform = z && z !== 1 ? `scale(${z})` : 'none';
    }
    // Camera on the WHOLE device (frame, status bar and all): the screen point
    // (x, y) in pt comes to the device's centre, at zoom z. pre: a transform in
    // front of it (the entry slide).
    camera(z, x, y, pre = '') {
      const ox = this.b + x * this.s, oy = this.b + y * this.s;
      this.root.style.transformOrigin = `${ox}px ${oy}px`;
      this.root.style.transform = `${pre} translate(${this.outerW / 2 - ox}px, ${this.outerH / 2 - oy}px) scale(${z})`;
    }
    // st = tapState(...): { dot: {x, y, o, sc}, ripple: {x, y, p} } in recorded CSS px.
    tap(st) {
      const d = st && st.dot, r = st && st.ripple;
      const dot = this.dotEl, rip = this.rippleEl;
      if (d && d.o > 0) {
        Object.assign(dot.style, { left: d.x * this.s + 'px', top: d.y * this.s + 'px', opacity: d.o, transform: `scale(${d.sc})` });
      } else dot.style.opacity = 0;
      if (r && r.p >= 0 && r.p < 1) {
        const e = easeOut(r.p);
        Object.assign(rip.style, { left: r.x * this.s + 'px', top: r.y * this.s + 'px', opacity: 0.95 * (1 - e), transform: `scale(${1 + 1.6 * e})` });
      } else rip.style.opacity = 0;
    }
  }

  // Frame of a recorded scene at local time tau.
  function frameAt(scene, name, tau) {
    let pick = scene.frames[0];
    for (const f of scene.frames) { if (f.t <= tau) pick = f; else break; }
    return `scenes/${name}/${pick.file}`;
  }
  // Where the fingertip is at tau. It lands 0.5 s before a tap, presses (the
  // ripple runs 0.7 s), and glides on to the next tap when that one follows
  // within 1.5 s, so the viewer sees where it goes next.
  const APPROACH = 0.5, HOLD = 0.2, FADE = 0.3, GLIDE = 1.5, RIPPLE = 0.7;
  function tapState(scene, tau) {
    const T = scene.taps || [];
    let i = -1;
    for (let k = 0; k < T.length; k++) if (T[k].t <= tau) i = k;
    const prev = i >= 0 ? T[i] : null, next = T[i + 1] || null;
    const st = {};
    const press = (p) => { const dt = tau - p.t; return dt >= 0 && dt < 0.28 ? 1 - 0.2 * Math.sin(Math.PI * dt / 0.28) : 1; };
    if (prev && tau - prev.t < RIPPLE) st.ripple = { x: prev.x, y: prev.y, p: (tau - prev.t) / RIPPLE };
    if (prev && next && next.t - prev.t <= GLIDE) {
      const a = prev.t + 0.25, b = next.t - 0.15;
      const k = easeInOut((tau - a) / Math.max(0.05, b - a));
      st.dot = { x: prev.x + (next.x - prev.x) * k, y: prev.y + (next.y - prev.y) * k, o: 1, sc: press(prev) };
    } else if (next && next.t - tau < APPROACH) {
      const k = easeOut((tau - (next.t - APPROACH)) / APPROACH);
      st.dot = { x: next.x, y: next.y, o: k, sc: 1.45 - 0.45 * k };
    } else if (prev && tau - prev.t < HOLD + FADE) {
      const dt = tau - prev.t;
      st.dot = { x: prev.x, y: prev.y, o: dt < HOLD ? 1 : 1 - (dt - HOLD) / FADE, sc: press(prev) };
    }
    return st;
  }
  // Camera keyframes [[t, z, x, y], ...] (scene-local s, zoom, screen pt), eased between.
  function camAt(cam, t) {
    if (t <= cam[0][0]) return cam[0].slice(1);
    for (let k = 1; k < cam.length; k++) {
      const [t0, ...a] = cam[k - 1], [t1, ...b] = cam[k];
      if (t <= t1) { const e = easeInOut((t - t0) / Math.max(1e-6, t1 - t0)); return a.map((v, j) => v + (b[j] - v) * e); }
    }
    return cam[cam.length - 1].slice(1);
  }
  window.Device = Device;
  window.frameAt = frameAt;
  window.tapState = tapState;
  window.camAt = camAt;
})();
