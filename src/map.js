/* WEEK: course geometry, GPS and the satellite map.
   Points are [latitude, longitude]. Distances are in yards. The map itself is drawn by MapLibre GL JS; the photo comes
   from Esri's World Imagery through the ArcGIS Basemap Styles service, using the key in config.js. */
const SLMap = (() => {
  'use strict';
  const YD = 1.0936133, R = 6371008.8, rad = Math.PI / 180;
  const CFG = () => window.STROKE_LEDGER || {};
  const r6 = p => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];
  const ok = p => Array.isArray(p) && p.length === 2 && isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && !(p[0] === 0 && p[1] === 0);
  const okPoly = g => Array.isArray(g) && g.length >= 3 && g.every(ok);

  /* ---------- geometry ---------- */
  // The earth is not a ball: a degree north-south and a degree east-west have their own radius at each latitude (WGS 84, the GPS's own model).
  // Treating it as a ball read up to 2 yards long on a 500-yard hole that runs north-south.
  const radii = lat => { const s = Math.sin(lat * rad), w = 1 - 0.00669437999014 * s * s; return [6335439.327 / (w * Math.sqrt(w)), 6378137 / Math.sqrt(w) * Math.cos(lat * rad)]; };
  function dist(a, b) {
    if (Math.abs(a[0] - b[0]) < 0.2 && Math.abs(a[1] - b[1]) < 0.2) { const [m, p] = radii((a[0] + b[0]) / 2); return Math.hypot((b[0] - a[0]) * rad * m, (b[1] - a[1]) * rad * p) * YD; }
    const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))) * YD;
  }
  // A flat frame around an origin: x east, y north, in yards. Accurate to a few centimetres over a golf hole.
  const toXY = (o, p) => { const [m, q] = radii(o[0]); return [(p[1] - o[1]) * rad * q * YD, (p[0] - o[0]) * rad * m * YD]; };
  const toLL = (o, v) => { const [m, q] = radii(o[0]); return [o[0] + v[1] / YD / m / rad, o[1] + v[0] / YD / q / rad]; };
  const bearing = (a, b) => { const v = toXY(a, b); return (Math.atan2(v[0], v[1]) / rad + 360) % 360; };   // degrees clockwise from north
  const dest = (a, brg, yd) => toLL(a, [Math.sin(brg * rad) * yd, Math.cos(brg * rad) * yd]);
  function centroid(poly) {
    const o = poly[0], P = poly.map(p => toXY(o, p));
    let A = 0, cx = 0, cy = 0;
    for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n], k = a[0] * b[1] - b[0] * a[1]; A += k; cx += (a[0] + b[0]) * k; cy += (a[1] + b[1]) * k; }
    if (Math.abs(A) < 1e-6) return toLL(o, [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length]);
    return toLL(o, [cx / (3 * A), cy / (3 * A)]);
  }
  const inXY = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const inPoly = (p, poly) => inXY([0, 0], poly.map(q => toXY(p, q)));
  /** Order a green's edge points around their middle, so they can be tapped in any order. */
  function ringSort(poly) {
    if (poly.length < 3) return poly.slice();
    const o = poly[0], P = poly.map(p => toXY(o, p)), cx = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length;
    return poly.map((p, i) => [p, Math.atan2(P[i][1] - cy, P[i][0] - cx)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  }
  /** Front, centre and back of the green along the line from a spot through the middle of the green. */
  function fcb(from, poly) {
    const c = centroid(poly), C = toXY(from, c), dc = Math.hypot(C[0], C[1]), P = poly.map(p => toXY(from, p));
    if (inXY([0, 0], P) || dc < 0.5) return { c: dc, f: null, b: null, inside: true };
    const u = [C[0] / dc, C[1] / dc], ts = [];
    for (let i = 0, n = P.length; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], den = u[0] * d[1] - u[1] * d[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = (a[0] * d[1] - a[1] * d[0]) / den, s = (a[0] * u[1] - a[1] * u[0]) / den;
      if (t >= 0 && s >= -1e-9 && s <= 1 + 1e-9) ts.push(t);
    }
    if (ts.length < 2) return { c: dc, f: null, b: null, inside: false };
    return { c: dc, f: Math.min(...ts), b: Math.max(...ts), inside: false };
  }
  /** How far away an outline starts and ends, from a spot: what it takes to reach it, and to be past all of it. */
  function span(from, poly) {
    const P = poly.map(p => toXY(from, p)); if (inXY([0, 0], P)) return { near: 0, far: Math.max(...P.map(p => Math.hypot(p[0], p[1]))) };
    let near = Infinity;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], d = [b[0] - a[0], b[1] - a[1]], L = d[0] * d[0] + d[1] * d[1], t = L ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / L)) : 0; near = Math.min(near, Math.hypot(a[0] + t * d[0], a[1] + t * d[1])); });
    return { near, far: Math.max(...P.map(p => Math.hypot(p[0], p[1]))) };
  }
  /** Out of bounds behind a boundary line of two points or more: the ground up to 100 yards beyond it, on the side away from the hole. fl: on the other side after all. */
  function band(ln, tee, green, fl) {
    const P = (ln || []).filter(ok); if (P.length < 2) return [];
    const len = v => Math.hypot(v[0], v[1]), q = P.map(p => toXY(P[0], p)), end = q[q.length - 1], e = len(end) < 1 ? q.reduce((a, b) => len(b) > len(a) ? b : a) : end, L = len(e); if (L < 1) return [];          // a line that comes back to where it began: across its widest reach
    let n = [e[1] / L, -e[0] / L]; const hole = [ok(tee) ? tee : null, okPoly(green) ? centroid(green) : null].filter(Boolean).map(p => toXY(P[0], p));
    const s = hole.reduce((t, h) => t + (h[0] - e[0] / 2) * n[0] + (h[1] - e[1] / 2) * n[1], 0);
    if ((s > 0) !== !!fl) n = [-n[0], -n[1]];          // the hole is on that side: out of bounds is on the other
    // A line that goes round the hole, beside it and behind the green: every point moves straight away from the line between tee and green. Those ways never cross. Not for the other side, nor when the boundary cuts across that line.
    if (!fl && hole.length === 2) {
      const [a, b] = hole, d = [b[0] - a[0], b[1] - a[1]], dd = d[0] * d[0] + d[1] * d[1], off = v => { const t = dd ? Math.max(0, Math.min(1, ((v[0] - a[0]) * d[0] + (v[1] - a[1]) * d[1]) / dd)) : 0; return [v[0] - a[0] - t * d[0], v[1] - a[1] - t * d[1]]; };
      const sd = (p, r, v) => (r[0] - p[0]) * (v[1] - p[1]) - (r[1] - p[1]) * (v[0] - p[0]), cuts = q.some((v, i) => i && sd(a, b, q[i - 1]) * sd(a, b, v) < 0 && sd(q[i - 1], v, a) * sd(q[i - 1], v, b) < 0);
      if (!cuts && q.every(v => len(off(v)) > 1)) return P.concat(q.reverse().map(v => { const o = off(v), k = 100 / len(o); return toLL(P[0], [v[0] + o[0] * k, v[1] + o[1] * k]); })).map(r6);
    }
    return P.concat(q.reverse().map(v => toLL(P[0], [v[0] + 100 * n[0], v[1] + 100 * n[1]]))).map(r6);
  }
  /** A ring around a centre: sx yards either side of the line of play, sy yards short and long of it. */
  function ellipse(c, brg, sx, sy, n = 56) {
    const co = Math.cos(brg * rad), si = Math.sin(brg * rad), out = [];
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, lx = Math.cos(a) * sx, ly = Math.sin(a) * sy; out.push(toLL(c, [lx * co + ly * si, -lx * si + ly * co])); }
    return out;
  }
  const circle = (c, r, n = 14) => ellipse(c, 0, r, r, n).map(r6);

  /* ---------- the best aim ---------- */
  // Outlines drawn on a hole: w water, o out of bounds, t trees, s sand, f fairway. In the search they carry the lie a ball there has.
  const HAZ = { w:'w', o:'o', t:'rec', s:'snd', f:'fwy' };
  const okHaz = h => !!h && !!HAZ[h.k] && okPoly(h.p);
  /** A hole as the aim search sees it: a flat frame with the shot at [0, 0] and the middle of the green straight up, the outlines in that frame, and
      the price of every finishing spot. cost(lie, yards to the flag) is the strokes still needed from there. again is what the hole costs from the
      spot being hit from: out of bounds costs a penalty stroke and that. Water costs a penalty stroke and a drop in the rough where the ball last crossed in. */
  function field(o) {
    const c = centroid(o.green), th = bearing(o.from, c) * rad, co = Math.cos(th), si = Math.sin(th);
    const uv = p => { const v = toXY(o.from, p); return [v[0] * co - v[1] * si, v[0] * si + v[1] * co]; };
    const back = q => toLL(o.from, [q[0] * co + q[1] * si, -q[0] * si + q[1] * co]);
    const shape = (k, pts) => { const P = pts.map(uv), us = P.map(q => q[0]), vs = P.map(q => q[1]); return { k, P, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) }; };
    const G = shape('grn', o.green), Z = (o.haz || []).filter(okHaz).map(h => shape(HAZ[h.k], h.p)), pin = uv(o.pin || c);
    const inside = (L, z) => L[0] >= z.u0 && L[0] <= z.u1 && L[1] >= z.v0 && L[1] <= z.v1 && inXY(L, z.P);
    const find = (L, k) => Z.find(z => z.k === k && inside(L, z));
    const toPin = L => Math.hypot(L[0] - pin[0], L[1] - pin[1]);
    /** Where a ball on its way to L last crossed into the water it finished in. */
    const crossing = (L, z) => {
      let t = -1;
      for (let i = 0, n = z.P.length; i < n; i++) {
        const a = z.P[i], b = z.P[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], den = L[0] * d[1] - L[1] * d[0]; if (Math.abs(den) < 1e-9) continue;
        const q = (a[0] * d[1] - a[1] * d[0]) / den, r = (a[0] * L[1] - a[1] * L[0]) / den;
        if (q > t && q < 1 && r >= 0 && r <= 1) t = q;
      }
      return t > 0 ? [L[0] * t, L[1] * t] : L;
    };
    const spot = L => {
      if (find(L, 'o')) return ['o', 1 + o.again];
      if (inside(L, G)) return ['grn', o.cost('grn', toPin(L))];          // before the water: an outline of a pond can lie a few yards over the edge of the green
      const w = find(L, 'w'); if (w) return ['w', 1 + o.cost('rgh', toPin(crossing(L, w)))];
      for (const k of ['snd', 'fwy', 'rec']) if (find(L, k)) return [k, o.cost(k, toPin(L))];
      return ['rgh', o.cost('rgh', toPin(L))];
    };
    return { uv, back, spot, G, Z, pin, c: uv(c) };
  }
  const LIE = ['rgh', 'fwy', 'grn', 'snd', 'rec', 'w', 'o'], FAR = 3.2;          // a pattern is followed out to 3.2 times its ±: 99.9% of the shots
  const shares = (v, n) => ({ v, green: n[2], p: { rgh: n[0], fwy: n[1], grn: n[2], snd: n[3], rec: n[4], w: n[5], o: n[6] } });
  /** The price of every square yard in a box of aims and the ground a pattern aimed there can reach. price(A): the average over the whole pattern of a
      shot aimed at A. all(): that average for every aim in the box, a yard apart, as [u, v, average].
      s: { sx, sy, side } in yards: the ± left-right and long-short, and how far right of the aim the pattern sits. */
  function patch(F, box, s) {
    const px = FAR * s.sx + Math.abs(s.side) + 2, py = FAR * s.sy + 2, u0 = box[0] - px, v0 = box[2] - py, W = Math.ceil(box[1] + px - u0) + 1, H = Math.ceil(box[3] + py - v0) + 1;
    const C = new Float64Array(W * H), T = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const z = F.spot([u0 + x, v0 + y]), k = y * W + x; C[k] = z[1]; T[k] = LIE.indexOf(z[0]); }
    const bell = (from, n, mid, sd) => { const w = new Float64Array(n); let t = 0; for (let i = 0; i < n; i++) { const z = (from + i - mid) / sd; if (z > -FAR && z < FAR) t += w[i] = Math.exp(-z * z / 2); } for (let i = 0; i < n; i++) w[i] /= t; return w; };
    const price = A => {
      const wx = bell(u0, W, A[0] + s.side, s.sx), wy = bell(v0, H, A[1], s.sy), n = new Float64Array(7); let v = 0;
      for (let y = 0; y < H; y++) if (wy[y]) for (let x = 0; x < W; x++) if (wx[x]) { const w = wx[x] * wy[y], k = y * W + x; v += w * C[k]; n[T[k]] += w; }
      return shares(v, n);
    };
    const all = () => {          // the same average, worked out for every aim at once: first across the line of play, then along it
      const x0 = Math.round(px), nx = Math.floor(box[1] - box[0]) + 1, y0 = Math.round(py), ny = Math.floor(box[3] - box[2]) + 1, rx = Math.ceil(px), ry = Math.ceil(py);
      const kx = bell(-rx, 2 * rx + 1, s.side, s.sx), ky = bell(-ry, 2 * ry + 1, 0, s.sy), A = new Float64Array(nx * H), out = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < nx; x++) { let t = 0; for (let i = -rx; i <= rx; i++) { const w = kx[i + rx], c = x0 + x + i; if (w && c >= 0 && c < W) t += w * C[y * W + c]; } A[y * nx + x] = t; }
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let t = 0; for (let i = -ry; i <= ry; i++) { const w = ky[i + ry], r = y0 + y + i; if (w && r >= 0 && r < H) t += w * A[r * nx + x]; } out.push([u0 + x0 + x, v0 + y0 + y, t]); }
      return out;
    };
    return { price, all };
  }
  // The same question comes back at every redraw of the screen: the last answers are kept. tag names the cost function, which cannot be compared.
  const asked = new Map();
  function once(kind, o, work) {
    const k = kind + JSON.stringify([o.tag, o.from, o.green, o.pin, o.haz, o.sx, o.sy, o.side, o.d, o.again]); let r = asked.get(k);
    if (!r) { r = work(); asked.set(k, r); if (asked.size > 60) asked.delete(asked.keys().next().value); }
    return r;
  }
  /** The aim point with the lowest expected score for a shot at the green, given its outline, the flag, the hazards and the golfer's pattern.
      o: { from, green, pin, haz, sx, sy, side, cost, again }. Every spot on and around the green is tried, a yard apart. */
  const bestAim = o => once('aim', o, () => {
    const F = field(o), s = { sx:o.sx, sy:o.sy, side:o.side || 0 }, G = F.G, wide = F.Z.length || s.side ? 14 : 3;
    const P = patch(F, [G.u0 - wide - Math.max(0, s.side), G.u1 + wide - Math.min(0, s.side), G.v0 - wide, G.v1 + wide], s);          // a pattern that sits right needs room on the left
    const top = P.all().reduce((a, b) => b[2] < a[2] ? b : a), atPin = P.price(F.pin), mid = [F.pin[0] - s.side, F.pin[1]], atMid = s.side ? P.price(mid) : atPin;
    let best = Object.assign(P.price(top), { a: [top[0], top[1]] });
    if (atMid.v <= best.v + 0.01) best = Object.assign({}, atMid, { a: mid });      // no real gain from aiming away: put the middle of the pattern on the flag
    return { pt: r6(F.back(best.a)), v: best.v, green: best.green, p: best.p, pin: atPin, off: [best.a[0] - F.pin[0], best.a[1] - F.pin[1]],
      score: q => { const A = F.uv(q); return patch(F, [A[0], A[0], A[1], A[1]], s).price(A); } };          // an aim the golfer picked, anywhere on the photo
  });
  /** The best line for a tee shot on a par 4 or 5: for one club, every direction within 35 degrees of the green, half a degree apart, then finer.
      o: { from, green, pin, haz, d, sx, sy, side, cost, again }, d being how far the club goes. The pattern turns with the line. */
  const bestLine = o => once('line', o, () => {
    const F = field(o), side = o.side || 0, memo = new Map();
    // the pattern as a grid of spots: a coarse one to scan with, a fine one for the answer
    const spots = m => { const N = []; let sum = 0; for (let i = -32; i <= 32; i += m) for (let j = -32; j <= 32; j += m) { const w = Math.exp(-(i * i + j * j) / 200); sum += w; N.push([i / 10 * o.sx + side, j / 10 * o.sy, w]); } N.forEach(n => { n[2] /= sum; }); return N; }, rough = spots(3), fine = spots(1);
    const spot = (u, v) => { const x = Math.round(u / 2), y = Math.round(v / 2), k = (x + 1000) * 4000 + y + 500; let r = memo.get(k); if (!r) { const z = F.spot([2 * x, 2 * y]); r = [LIE.indexOf(z[0]), z[1]]; memo.set(k, r); } return r; };
    const price = (A, N = fine) => { const len = Math.hypot(A[0], A[1]) || 1, sn = A[0] / len, cs = A[1] / len, n = new Float64Array(7); let v = 0; for (const q of N) { const w = q[2], r = spot(A[0] + q[0] * cs + q[1] * sn, A[1] - q[0] * sn + q[1] * cs); v += w * r[1]; n[r[0]] += w; } return shares(v, n); };
    const at = a => [Math.sin(a * rad) * o.d, Math.cos(a * rad) * o.d], straight = price(at(0));
    let best = null; const look = (a, N) => { const r = price(at(a), N); if (!best || r.v < best.v) best = Object.assign(r, { deg: a }); };
    for (let a = -35; a <= 35; a += 1) look(a, rough);
    const mid = best.deg; best = null; for (let a = mid - 1.5; a <= mid + 1.51; a += 0.5) look(a, fine);
    const deg0 = -Math.asin(Math.max(-0.5, Math.min(0.5, side / o.d))) / rad, onLine = side ? price(at(deg0)) : straight;
    if (onLine.v <= best.v + 0.005) best = Object.assign({}, onLine, { deg: deg0 });          // no real gain from turning away: put the middle of the pattern on the line to the green
    const A = at(best.deg);
    return { pt: r6(F.back(A)), v: best.v, green: best.green, p: best.p, deg: best.deg, off: A[0], left: Math.hypot(A[0] - F.pin[0], A[1] - F.pin[1]), straight, score: q => price(F.uv(q)) };
  });

  /* ---------- GPS ---------- */
  const GK = 'strokeLedger.gps';
  const MK = 'strokeLedger.gpsMode';
  // mode 'live': the GPS follows you while a map is on screen. 'tap' (battery saver): a position is taken only when asked for.
  const gps = { want: false, fix: null, err: '', id: null, mode: 'live' };
  const subs = new Set();
  const tell = () => { drawMe(); subs.forEach(f => { try { f(gps); } catch (e) { /* a listener failed: keep going */ } }); };
  try { gps.want = localStorage.getItem(GK) === '1'; gps.mode = localStorage.getItem(MK) === 'tap' ? 'tap' : 'live'; } catch (e) { /* no storage */ }
  /** When the position was measured. A phone can first hand over the last place it remembers, so the time it arrived says nothing about its age.
      A clock that is plainly not ours (more than a year off) is not believed. */
  const stamp = p => { const n = Date.now(), t = +p.timestamp; return t > n - 365 * 864e5 && t < n + 60000 ? Math.min(t, n) : n; };
  function take(p) {
    const f = { ll: r6([p.coords.latitude, p.coords.longitude]), acc: p.coords.accuracy, t: stamp(p) };
    if (!gps.fix || f.t >= gps.fix.t) gps.fix = f;          // an older position never replaces a newer one
    gps.err = ''; tell();
  }
  function gpsRun() {
    if (gps.id != null || !gps.want || gps.mode === 'tap') return;
    if (!navigator.geolocation) { gps.err = 'This browser has no GPS.'; tell(); return; }
    gps.err = '';
    gps.id = navigator.geolocation.watchPosition(take, e => {
      gps.err = e.code === 1 ? 'Location is blocked for this site.' : e.code === 2 ? 'No GPS signal yet.' : 'Still looking for GPS.';
      if (e.code === 1) { gpsPause(); gps.fix = null; }
      tell();
    }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  }
  function gpsPause() { if (gps.id != null && navigator.geolocation) navigator.geolocation.clearWatch(gps.id); gps.id = null; }
  function gpsSet(on) { gps.want = !!on; try { localStorage.setItem(GK, on ? '1' : '0'); } catch (e) { /* ignore */ } if (on) gpsRun(); else { gpsPause(); gps.fix = null; gps.err = ''; } tell(); }
  function gpsMode(m) { gps.mode = m === 'tap' ? 'tap' : 'live'; try { localStorage.setItem(MK, gps.mode); } catch (e) { /* ignore */ } if (gps.mode === 'tap') gpsPause(); else if (model && model.gps !== false) gpsRun(); tell(); }
  // Live, the GPS sends a position every second or so: one 20 seconds old means it has stalled. In battery saver a position is asked for and shows for a minute.
  const fresh = () => gps.fix && Date.now() - gps.fix.t < (gps.mode === 'tap' ? 60000 : 20000) ? gps.fix : null;
  // Coming back to the app (phone unlocked at the next shot): where you were is forgotten, and the GPS starts again.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (gps.fix && Date.now() - gps.fix.t > 5000) { gps.fix = null; tell(); }
    if (gps.want && gps.mode !== 'tap' && model && model.gps !== false) { gpsPause(); gpsRun(); }
  });
  // A GPS that goes quiet does not say so: no position comes and no error either. Its silence is looked for, so the numbers say how old they are instead of
  // standing still as if you did. A phone that lies still may just have nothing new to say, so it is asked again before its position is let go.
  let poked = 0;
  setInterval(() => {
    if (!model || document.hidden || !gps.want || !gps.fix) return; const age = Date.now() - gps.fix.t; if (age < 8000 || age > 90000) return;
    if (gps.mode !== 'tap' && model.gps !== false && (age >= 20000 || poked !== gps.fix.t)) { poked = gps.fix.t; if (age >= 20000) gps.fix = null; gpsPause(); gpsRun(); }
    tell();
  }, 4000);
  /** A position taken now, for marking a spot. It waits for one measured in the last seconds and is not fooled by an older one the phone sends first.
      A phone that is standing still may send nothing new: then a position under 15 seconds old will do. Resolves with null when there is none in time. */
  function locate(ms) {
    const young = lim => gps.fix && Date.now() - gps.fix.t < lim ? gps.fix : null;
    return new Promise(res => {
      if (young(1500)) return res(gps.fix);          // anything older is where you were: five seconds is eight yards at a walk
      if (!navigator.geolocation) return res(null);
      let done = false, id = null, t1 = null, t2 = null;
      const fin = v => { if (done) return; done = true; clearTimeout(t1); clearTimeout(t2); subs.delete(look); if (id != null) navigator.geolocation.clearWatch(id); if (!v && !gps.err) gps.err = 'No GPS position yet.'; res(v); };
      const look = () => { const f = young(2500); if (f) fin(f); };
      subs.add(look);                                 // whichever comes first: the GPS already running, or the request below
      id = navigator.geolocation.watchPosition(take, e => { if (done) return; gps.err = e.code === 1 ? 'Location is blocked for this site.' : 'No GPS position yet.'; tell(); if (e.code === 1) fin(null); }, { enableHighAccuracy: true, maximumAge: 0, timeout: ms });
      if (done) navigator.geolocation.clearWatch(id);
      t1 = setTimeout(() => { const f = young(15000); if (f) fin(f); }, 3000);
      t2 = setTimeout(() => fin(young(15000)), ms);
    });
  }

  /** A phone that was just unlocked can be 20 yards out at first. Wait a little for a position clearly better than the one it gave; null when none comes. */
  function better(than, ms) {
    return new Promise(res => {
      if (!navigator.geolocation) return res(null);
      let done = false, id = null, t = null;
      const fin = v => { if (done) return; done = true; clearTimeout(t); subs.delete(look); if (id != null) navigator.geolocation.clearWatch(id); res(v); };
      const look = () => { const f = gps.fix; if (f && f.t > than.t && f.acc <= than.acc * 0.6) fin(f); };
      subs.add(look);
      if (gps.id == null) { id = navigator.geolocation.watchPosition(take, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: ms }); if (done) navigator.geolocation.clearWatch(id); }
      t = setTimeout(() => fin(null), ms);
    });
  }
  /** The GPS is on and has not said yet where the phone is: just unlocked, or just switched on. */
  const finding = () => gps.want && gps.mode !== 'tap' && gps.id != null && !fresh();

  /* ---------- the photo ---------- */
  const BLANK = { version: 8, sources: {}, layers: [{ id: 'sl-bg', type: 'background', paint: { 'background-color': '#16251d' } }] };
  const photo = { state: 'none', max: 18, credit: '' };          // none | ok | nokey | offline | denied
  // Every tile of the photo goes through here. One that the signal drops is asked for again. The ones seen lately stay in memory while the app is open (they
  // are never stored), and those of the next holes are fetched while nothing else is loading, so the photo is there when you reach the tee.
  const PROTO = 'slphoto', TILES = new Map(), KEEP = 320;
  /** One try at an address, given up when nothing has come for ms: on a bad signal a request can hang without ever failing. A piece that is still coming in is never thrown away, however slowly it comes. */
  function pull(url, sig, ms) {
    const c = new AbortController(), stop = () => c.abort(); let t = null; const wait = () => { clearTimeout(t); t = setTimeout(stop, ms); }; wait(); sig.addEventListener('abort', stop, { once: true });
    return fetch(url, { signal: c.signal }).then(async r => {
      if (!r.ok) { const e = new Error('photo tile ' + r.status); e.status = r.status; throw e; }
      if (/json|text/.test(r.headers.get('content-type') || '')) { const j = await r.json().catch(() => null), e = new Error('not a picture'), k = j && j.error && +j.error.code; if (k >= 400) e.status = k; throw e; }          // some errors come with status 200 and say in words what they are: a key that is not accepted is not asked for again and again
      if (!r.body) return r.arrayBuffer();
      const got = [], from = r.body.getReader(); for (;;) { wait(); const x = await from.read(); if (x.done) return new Blob(got).arrayBuffer(); got.push(x.value); }
    }).finally(() => { clearTimeout(t); sig.removeEventListener('abort', stop); });
  }
  async function pullHard(url, sig) {
    for (let i = 0; ; i++) {
      try { return await pull(url, sig, 12000); } catch (e) {
        if (sig.aborted || i >= 2 || (e.status && e.status < 500 && e.status !== 429)) throw e;
        await new Promise(res => { const t = setTimeout(res, 700 * (i + 1) * (i + 1)); sig.addEventListener('abort', () => { clearTimeout(t); res(); }, { once: true }); });
        if (sig.aborted) throw e;
      }
    }
  }
  const missing = new Set();          // pieces of the photo on screen that never arrived
  /** The bytes of a tile. Asking for one that is already on its way joins that request; it is dropped once nobody wants it any more. early: for a hole not reached yet. */
  function tile(url, sig, early) {
    let k = TILES.get(url);
    if (k) { TILES.delete(url); TILES.set(url, k); }          // seen last, thrown out last
    else {
      const c = new AbortController(); k = { n: 0, done: false, early: true, stop: () => c.abort() }; const me = k;
      k.p = pullHard(url, c.signal).then(b => { me.done = true; missing.delete(url); if (msgEl && !msgEl.hidden) tellPhoto(); return b; }, e => { if (TILES.get(url) === me) TILES.delete(url); if (!me.early && !c.signal.aborted && !(e.status && e.status < 500)) { missing.add(url); tellPhoto(); } throw e; });
      TILES.set(url, k);
      if (TILES.size > KEEP) for (const [u, o] of TILES) { if (o.done) TILES.delete(u); if (TILES.size <= KEEP) break; }
    }
    const mine = k; mine.n++; if (!early) mine.early = false;
    if (sig) sig.addEventListener('abort', () => { if (--mine.n <= 0 && !mine.done) { if (TILES.get(url) === mine) TILES.delete(url); mine.stop(); } }, { once: true });
    return mine.p;
  }
  const PK = 'strokeLedger.photoZoom';
  const tileXY = (ll, z) => { const n = 2 ** z; return [Math.floor((ll[1] + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(ll[0] * rad)) / Math.PI) / 2 * n)]; };
  const timed = (url, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, { signal: c.signal }).then(r => r.text().then(b => ({ status: r.status, json: () => JSON.parse(b) }))).finally(() => clearTimeout(t)); };          // the time counts until the whole answer is here: it can stop half way
  /** The sharpest photo level that exists at a spot. It differs by region, and asking for more returns a "no data" picture. */
  async function photoMax(ll, tmpl) {
    const cell = ll.map(v => v.toFixed(2)).join(',');
    let memo = {}; try { memo = JSON.parse(localStorage.getItem(PK) || '{}') || {}; } catch (e) { memo = {}; }
    const known = c => { const m = memo[c]; return m && m.z >= 16 && Date.now() - m.t < 30 * 864e5 ? m.z : 0; };
    if (known(cell)) return known(cell);
    const by = Object.keys(memo).find(c => { const p = c.split(','); return known(c) && Math.abs(p[0] - ll[0]) < 0.025 && Math.abs(p[1] - ll[1]) < 0.025; });          // the next hole of the same course: no need to ask again
    if (by) return known(by);
    const m = /^(.*\/MapServer)\/tile\/\{z\}\/\{y\}\/\{x\}(\?.*)?$/.exec(tmpl || '');
    const roots = [];
    if (m) roots.push([m[1], (m[2] || '').replace(/^\?/, '')]);
    roots.push(['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer', '']);
    for (const [root, q] of roots) {
      try {
        const zs = [20, 19, 18, 17];
        const res = await Promise.all(zs.map(async z => { const [x, y] = tileXY(ll, z), r = await timed(`${root}/tilemap/${z}/${y}/${x}/1/1?f=json${q ? '&' + q : ''}`, 3500); const j = await r.json(); if (!j || !Array.isArray(j.data)) throw new Error('shape'); return j.data[0] ? z : 0; }));
        const z = Math.max(16, ...res);
        memo[cell] = { z, t: Date.now() }; try { localStorage.setItem(PK, JSON.stringify(memo)); } catch (e) { /* ignore */ }
        return z;
      } catch (e) { /* try the next source */ }
    }
    return 18;
  }
  const SK = 'strokeLedger.photoStyle';
  /** What Esri says the photo is made of. It changes a few times a year at most, so the last answer is kept for a week: on a weak signal that is one long wait less. */
  async function askStyle(key) {
    const r = await timed('https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery/standard?token=' + encodeURIComponent(key), 9000);
    const no = () => { const e = new Error('denied'); e.denied = true; return e; };
    if (r.status === 401 || r.status === 403 || r.status === 498 || r.status === 499) throw no();
    const st = await r.json();
    if (st && st.error) throw no();
    if (!st || !st.sources || !Array.isArray(st.layers)) throw new Error('shape');
    try { localStorage.setItem(SK, JSON.stringify({ t: Date.now(), key, st })); } catch (e) { /* asked again next time */ }
    return st;
  }
  function keptStyle(key) {
    try { const j = JSON.parse(localStorage.getItem(SK) || 'null'); if (j && j.key === key && Date.now() - j.t < 7 * 864e5 && j.st && j.st.sources && Array.isArray(j.st.layers)) return j.st; } catch (e) { /* ask for it */ }
    return null;
  }
  const forgetStyle = () => { try { localStorage.removeItem(SK); } catch (e) { /* ignore */ } };
  const PHOTO_MSG = { nokey: 'Satellite photo is off: the map key has not been added yet. Pins and distances still work.', denied: 'The map key was not accepted, so there is no satellite photo. Pins and distances still work.', offline: 'No connection for the satellite photo. Pins and distances still work.', wait: 'Getting the satellite photo. Pins and distances work without it.' };
  let job = false, again = null, pause = 2500, slow = null, mending = false, raster = null, laid = null;
  let opened = 0;          // when this hole was opened
  function tellPhoto() {
    const late = photo.state === 'none' && job && Date.now() - job > 1500, see = photo.state === 'ok' && laid && ready && map && Date.now() - Math.max(laid.t, opened) > 1500 ? [...inView()] : [], bare = see.length > 0 && !see.some(u => (TILES.get(u) || {}).done);          // bare: a second and a half, and not one piece of the view on screen has come
    const t = PHOTO_MSG[late ? 'wait' : bare ? (missing.size || mending ? 'offline' : 'wait') : photo.state] || '';
    const put = (e, k, v) => { if (e && e[k] !== v) e[k] = v; }; put(msgEl, 'textContent', t); put(msgEl, 'hidden', !t);
    if (attrEl) { put(attrEl, 'hidden', photo.state !== 'ok'); put(attrEl.lastChild, 'textContent', (photo.credit || 'Esri') + '. Map drawn with MapLibre. Water, bunkers and fairways that come with the app: © OpenStreetMap contributors.'); }
  }
  /** Lay the photo under the pins that are already there. */
  function layPhoto(st, max, at) {
    photo.max = max; raster = null; laid = { st, max, at, t: Date.now() };
    photo.credit = [...new Set(Object.values(st.sources).map(s => String((s && s.attribution) || '').replace(/<[^>]*>/g, '').trim()).filter(Boolean))].join('; ');
    if (st.glyphs) map.setGlyphs(st.glyphs);
    if (st.sprite && typeof st.sprite === 'string') map.setSprite(st.sprite);
    Object.keys(st.sources).forEach(id => {
      if (map.getSource(id)) return; const s = Object.assign({}, st.sources[id]);
      if (s.type === 'raster') { s.maxzoom = Math.min(s.maxzoom == null ? 22 : s.maxzoom, max); if (Array.isArray(s.tiles)) { if (!raster) raster = { id, tiles: s.tiles, size: s.tileSize || 512, max: s.maxzoom }; s.tiles = s.tiles.map(u => PROTO + '://' + u); } }
      map.addSource(id, s);
    });
    st.layers.forEach(l => { if (!map.getLayer(l.id)) map.addLayer(l, 'sl-haz-f'); });
    map.setMaxZoom(Math.min(21.5, max + 2.6));
  }
  /** Fetch the photo. The map is up without it, so the hole, the distances and marking a ball never wait for a signal; when there is none it is tried again. */
  async function getPhoto() {
    clearTimeout(again); const mine = map;
    const key = String(CFG().esriKey || '').trim(); if (!key) { photo.state = 'nokey'; tellPhoto(); return; }
    if (job || !ready || photo.state === 'ok' || photo.state === 'denied') return;
    job = Date.now(); clearTimeout(slow); slow = setTimeout(tellPhoto, 1600);
    try {
      const kept = keptStyle(key), st = kept || await askStyle(key), ras = Object.values(st.sources).find(s => s && s.type === 'raster');
      const at = lastCenter || (model && (model.center || model.tee)) || [map.getCenter().lat, map.getCenter().lng], max = await photoMax(at, ras && ras.tiles && ras.tiles[0]);
      if (map !== mine) return;          // this map has been replaced meanwhile; the new one asks for itself
      layPhoto(st, max, at); photo.state = 'ok'; pause = 2500;
      if (kept) askStyle(key).catch(e => { if (e.denied) forgetStyle(); });          // the kept answer opened the photo; it is brought up to date behind it
    } catch (e) { if (map !== mine) return; photo.state = e && e.denied ? 'denied' : 'offline'; if (e && e.denied) forgetStyle(); }
    job = false; clearTimeout(slow); tellPhoto(); if (photo.state === 'ok') slow = setTimeout(tellPhoto, 1600);
    if (photo.state === 'offline') { again = setTimeout(getPhoto, pause); pause = Math.min(30000, pause * 2); }
  }
  /** Pieces of the photo that never arrived are asked for again, when there is a signal or a few seconds later. The photo is laid anew only once they are here:
      told to load a missing piece again, the map library tries to draw it at once and fails. */
  async function mend() {
    if (mending || !missing.size || !ready || !model || !laid || photo.state !== 'ok' || document.hidden || navigator.onLine === false) return;
    const urls = [...inView()].filter(u => missing.has(u)); missing.clear(); if (!urls.length) return;          // a hole that was left asks for its own pieces when it is opened again
    mending = true; const mine = map; let got = 0;
    await Promise.all(urls.map(u => tile(u).then(() => { got++; }, () => {})));
    mending = false; if (map !== mine || !ready || !laid) return;
    if (got) relay(laid.max, laid.at);
    if (missing.size) setTimeout(mend, 8000);
  }
  /** Take the photo off and lay it again. */
  function relay(max, at) {
    laid.st.layers.forEach(l => { if (map.getLayer(l.id)) map.removeLayer(l.id); }); Object.keys(laid.st.sources).forEach(id => { if (map.getSource(id)) map.removeSource(id); });
    layPhoto(laid.st, max, at);
  }
  /** How sharp the photo gets differs by region, and pieces past that level do not exist. On a course somewhere else the level is asked again. */
  async function otherPlace() {
    const at = model && (model.mode === 'edit' && lastCenter || model.center || model.tee), was = laid; if (!was || !at || !ok(at) || !was.at || photo.state !== 'ok' || dist(at, was.at) < 16000) return;
    const mine = map, max = await photoMax(at, raster && raster.tiles[0]); if (map !== mine || laid !== was || !ready) return;
    if (max === was.max) was.at = at; else relay(max, at);
  }
  const signal = () => { if (document.hidden || navigator.onLine === false) return; if (photo.state === 'offline') { pause = 2500; getPhoto(); } mend(); };
  window.addEventListener('online', signal); document.addEventListener('visibilitychange', signal);

  /* ---------- the next holes' photo ---------- */
  /** Every tile that a view of the photo needs. v: { center, zoom, bearing } in a box of W by H pixels. */
  function cover(v, W, H) {
    const out = new Set(); if (!raster) return out;
    const world = 512 * 2 ** v.zoom, z = Math.max(0, Math.min(raster.max, Math.round(v.zoom + Math.log2(512 / raster.size)))), n = 2 ** z, co = Math.cos(v.bearing * rad), si = Math.sin(v.bearing * rad);
    const mx = (v.center[1] + 180) / 360, my = (1 - Math.asinh(Math.tan(v.center[0] * rad)) / Math.PI) / 2, nx = Math.ceil(W / 14), ny = Math.ceil(H / 14);          // close together: a piece of which only a corner shows is needed too
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const sx = (i / nx - 0.5) * (W + 12), sy = (j / ny - 0.5) * (H + 12), x = Math.floor((mx + (sx * co - sy * si) / world) * n), y = Math.floor((my + (sx * si + sy * co) / world) * n);
      if (y >= 0 && y < n) out.add(raster.tiles[(((x % n) + n) % n + y) % raster.tiles.length].replace('{z}', z).replace('{x}', ((x % n) + n) % n).replace('{y}', y));
    }
    return out;
  }
  const inView = () => { const c = map.getCenter(); return cover({ center: [c.lat, c.lng], zoom: map.getZoom(), bearing: map.getBearing() }, boxW, boxH); };
  let early = null, earlyFor = '';
  /** While the golfer plays this hole and its photo is in, fetch the next one's: the whole hole, its green, and the hole after that. */
  function lookAhead() {
    const list = model && model.mode === 'play' && model.ahead; if (!list || !raster || photo.state !== 'ok' || document.hidden || navigator.onLine === false) return;
    const key = JSON.stringify(list); if (key === earlyFor) return; earlyFor = key; if (early) early.abort();
    const c = early = new AbortController(), box = host.getBoundingClientRect(), W = box.width, Hh = box.height, urls = new Set(); if (W < 100 || Hh < 100) return;
    list.forEach((g, i) => {
      if (!g || !ok(g.t) || !okPoly(g.g)) return; const cen = centroid(g.g), brg = bearing(g.t, cen), top = map.getMaxZoom();
      [fit([g.t].concat(g.g), brg, null, 20, W, Hh)].concat(i ? [] : [fit(g.g, brg, GREEN, 21, W, Hh)]).forEach(v => { v.zoom = Math.min(v.zoom, top); cover(v, W, Hh).forEach(u => urls.add(u)); });
    });
    const q = [...urls].filter(u => !TILES.has(u)), next = () => { const u = q.shift(); if (u && !c.signal.aborted) tile(u, c.signal, true).then(next, () => { if (!c.signal.aborted) earlyFor = ''; }); };          // a dead signal ends it; it is tried again on the next hole
    for (let i = 0; i < 3; i++) next();
  }

  /* ---------- the map ---------- */
  let map = null, host = null, msgEl = null, attrEl = null, ready = false, model = null, H = {}, lastKey = null, lastCenter = null, boxW = 0, boxH = 0, back = null;
  const LK = 'strokeLedger.mapAt';
  let mk = {}; const lists = { dot: [], vert: [] };
  const fc = feats => ({ type: 'FeatureCollection', features: feats });
  const lngs = pts => pts.map(p => [p[1], p[0]]);
  const poly = (ring, props) => ({ type: 'Feature', properties: props || {}, geometry: { type: 'Polygon', coordinates: [lngs(ring.concat([ring[0]]))] } });
  const line = (pts, props) => ({ type: 'Feature', properties: props || {}, geometry: { type: 'LineString', coordinates: lngs(pts) } });
  const NAMES = { tee:'Tee', flag:'Flag', ball:'Your ball', me:'You', aim:'Aim point', plan:'Aim point of the plan', dot:'Where a shot finished', v:'Point of the outline' };
  const el = (cls, html) => { const d = document.createElement('div'), nm = NAMES[cls.replace('mk-', '')]; d.className = 'mk ' + cls; d.innerHTML = html || ''; if (nm) d.setAttribute('aria-label', nm); d.addEventListener('click', e => e.stopPropagation()); return d; };
  const ICON = {
    tee: '<b>T</b>',
    flag: '<svg width="26" height="34" viewBox="0 0 26 34" aria-hidden="true"><path d="M5 2v30" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><path d="M5 2v30" stroke="#14201c" stroke-width="2.2" stroke-linecap="round"/><path d="M6.2 3 24 9 6.2 15.5z" fill="#f5c518" stroke="#14201c" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    aim: '<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="11" fill="none" stroke="#14201c" stroke-width="5"/><path d="M22 4v36M4 22h36" stroke="#14201c" stroke-width="5" stroke-linecap="round"/><circle cx="22" cy="22" r="11" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M22 4v36M4 22h36" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    plan: '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="8" fill="none" stroke="#14201c" stroke-width="4"/><circle cx="11" cy="11" r="8" fill="none" stroke="#f5c518" stroke-width="2"/><circle cx="11" cy="11" r="2.2" fill="#f5c518" stroke="#14201c"/></svg>'
  };
  function marker(id, cls, html, opt) {
    if (!mk[id]) { mk[id] = new maplibregl.Marker(Object.assign({ element: el(cls, html) }, opt || {})); mk[id]._on = false; }
    return mk[id];
  }
  function place(m, ll) {
    if (!ll || !ok(ll)) { if (m._on) { m.remove(); m._on = false; } return; }
    m.setLngLat([ll[1], ll[0]]); if (!m._on) { m.addTo(map); m._on = true; }
  }
  const at = m => { const p = m.getLngLat(); return r6([p.lat, p.lng]); };
  function addOverlays() {
    const src = id => map.addSource(id, { type: 'geojson', data: fc([]) });
    ['sl-acc', 'sl-haz', 'sl-green', 'sl-path', 'sl-aim', 'sl-pat'].forEach(src);
    const tint = ['match', ['get', 'k'], 'w', '#3f9bff', 'o', '#ff5a52', 't', '#0d5a2c', 's', '#ffe08a', 'f', '#a6ff9e', '#ffffff'];
    map.addLayer({ id: 'sl-haz-f', type: 'fill', source: 'sl-haz', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': tint, 'fill-opacity': ['case', ['==', ['get', 'k'], 'f'], 0.12, 0.3] } });
    map.addLayer({ id: 'sl-haz-l', type: 'line', source: 'sl-haz', filter: ['!=', ['get', 'nl'], 1], paint: { 'line-color': tint, 'line-width': ['case', ['boolean', ['get', 'on'], false], 3, 1.6], 'line-opacity': 0.95 } });
    map.addLayer({ id: 'sl-acc', type: 'fill', source: 'sl-acc', paint: { 'fill-color': '#3987e5', 'fill-opacity': 0.16 } });
    map.addLayer({ id: 'sl-green-f', type: 'fill', source: 'sl-green', paint: { 'fill-color': '#7dffb5', 'fill-opacity': ['case', ['boolean', ['get', 'edit'], false], 0.28, 0.1] } });
    map.addLayer({ id: 'sl-green-l', type: 'line', source: 'sl-green', paint: { 'line-color': '#ffffff', 'line-width': ['case', ['boolean', ['get', 'edit'], false], 2.5, 1.6], 'line-opacity': 0.95 } });
    map.addLayer({ id: 'sl-path-c', type: 'line', source: 'sl-path', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#14201c', 'line-width': 5, 'line-opacity': 0.55 } });
    map.addLayer({ id: 'sl-path-l', type: 'line', source: 'sl-path', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 2.2 } });
    map.addLayer({ id: 'sl-aim-c', type: 'line', source: 'sl-aim', paint: { 'line-color': '#14201c', 'line-width': 4, 'line-opacity': 0.5 } });
    map.addLayer({ id: 'sl-aim-l', type: 'line', source: 'sl-aim', paint: { 'line-color': '#f5c518', 'line-width': 2, 'line-dasharray': [2, 1.6] } });
    map.addLayer({ id: 'sl-pat-f', type: 'fill', source: 'sl-pat', filter: ['==', ['get', 'k'], 2], paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.13 } });
    map.addLayer({ id: 'sl-pat-c', type: 'line', source: 'sl-pat', paint: { 'line-color': '#14201c', 'line-width': 4, 'line-opacity': 0.45 } });
    map.addLayer({ id: 'sl-pat-2', type: 'line', source: 'sl-pat', filter: ['==', ['get', 'k'], 2], paint: { 'line-color': '#ffffff', 'line-width': 1.6, 'line-dasharray': [2.5, 2] } });
    map.addLayer({ id: 'sl-pat-1', type: 'line', source: 'sl-pat', filter: ['==', ['get', 'k'], 1], paint: { 'line-color': '#ffffff', 'line-width': 2.2 } });
  }
  // Drawing the same thing again wakes the graphics chip for nothing, and a GPS fix comes every second: a source is written only when its content has changed.
  const drawn = {};
  const setData = (id, feats) => { const s = map && map.getSource(id); if (!s) return; const k = JSON.stringify(feats); if (drawn[id] === k) return; drawn[id] = k; s.setData(fc(feats)); };
  function drawMe() {
    if (!ready) return;
    const f = model && fresh() ? gps.fix : null;
    place(marker('me', 'mk-me', '<i></i>'), f && f.ll);
    const near = v => Math.round(v * 1e5) / 1e5, acc = f ? Math.round(f.acc) : 0;          // to about a yard: a phone that stands still draws nothing new
    setData('sl-acc', f && f.acc > 4 && f.acc < 150 ? [poly(ellipse(f.ll.map(near), 0, acc * YD, acc * YD, 40))] : []);
  }
  // The ± figures are one direction at a time. A ring has to hold both at once, so it is drawn larger: 1.48 times holds 2 shots in 3, 2.45 times holds 19 in 20.
  const RING = [Math.sqrt(-2 * Math.log(1 / 3)), Math.sqrt(-2 * Math.log(0.05))];
  function drawAim(a) {
    if (!a || !ok(a.pt) || !ok(a.from)) { setData('sl-aim', []); setData('sl-pat', []); return; }
    const brg = bearing(a.from, a.pt);
    setData('sl-aim', [line([a.from, a.pt])]);
    const mid = a.side ? dest(a.pt, brg + 90, a.side) : a.pt;          // the usual miss: aim at the cross, and this is where the shots finish
    setData('sl-pat', [poly(ellipse(mid, brg, a.sx * RING[1], a.sy * RING[1]), { k: 2 }), poly(ellipse(mid, brg, a.sx * RING[0], a.sy * RING[0]), { k: 1 })]);
  }
  function many(kind, n, make) {
    const L = lists[kind];
    while (L.length < n) L.push(make(L.length));
    L.forEach((m, i) => { if (i >= n && m._on) { m.remove(); m._on = false; } });
    return L;
  }
  /** The hole's outlines: water, out of bounds, trees, sand, fairway. on: the one being drawn, which may not be closed yet. */
  function drawHaz(hz, on) {
    setData('sl-haz', (hz || []).flatMap((h, i) => { const p = (h && h.p || []).filter(ok), ln = (h && h.ln || []).filter(ok), q = { k: h && h.k, on: i === on }; return ln.length > 1 ? [p.length > 2 && poly(p, Object.assign({ nl: 1 }, q)), line(ln, Object.assign(q, { on: true }))] : p.length >= 3 ? poly(p, q) : p.length === 2 ? line(p, q) : null; }).filter(Boolean));          // a boundary line is drawn as the line itself, with the ground beyond it shaded
  }
  // In a round the T, the flag and the ball stay put until they are tapped. Moving one changes the numbers, and a thumb that starts a scroll on it must not do that.
  let up = '';
  function lifted(id, m, can, note) {
    const e = m.getElement(), free = can && (!model.lift || up === id); m.setDraggable(free); e.classList.toggle('up', !!(can && model.lift && up === id)); e.classList.toggle('stay', !free);
    if (m._tap) return; m._tap = 1;
    m.on('dragstart', () => { m._gone = true; }); m.on('dragend', () => { setTimeout(() => { m._gone = false; }, 60); });          // with a mouse a drag ends in a click as well
    e.addEventListener('click', () => { if (m._gone || !model || !model.lift || !model[id + 'Drag']) return; up = up === id ? '' : id; sync(); if (H.note) H.note(up ? note : ''); });
  }
  function sync() {
    if (!ready || !model) return;
    const m = model, ed = m.mode === 'edit'; if (m.key !== lastKey || (up === 'ball' && !m.ball)) up = '';
    drawHaz(m.haz, ed ? m.hz : null);
    setData('sl-green', m.green && m.green.length >= 3 ? [poly(m.green, { edit: ed })] : m.green && m.green.length === 2 ? [line(m.green, { edit: ed })] : []);
    // the ball's journey: a line through every known spot, broken where a spot is unknown
    const segs = []; let run = [];
    (m.path || []).forEach(p => { if (p && ok(p)) run.push(p); else { if (run.length > 1) segs.push(line(run)); run = []; } });
    if (run.length > 1) segs.push(line(run));
    setData('sl-path', segs);
    const dots = (m.dots || []).filter(x => x && ok(x[0]));               // numbered spots: where each shot finished
    const D = many('dot', dots.length, () => { const k = new maplibregl.Marker({ element: el('mk-dot', '') }); k._on = false; return k; });
    dots.forEach(([p, label], j) => { D[j].getElement().textContent = String(label); place(D[j], p); });
    const tee = marker('tee', 'mk-tee', ICON.tee, { draggable: true });
    lifted('tee', tee, ed || !!m.teeDrag, 'Now drag the T to today\'s tee.'); place(tee, m.tee);
    if (!tee._w) { tee._w = 1; tee.on('dragend', () => { up = ''; if (H.teeMove) H.teeMove(at(tee)); }); }
    const flag = marker('flag', 'mk-flag', ICON.flag, { draggable: true, anchor: 'bottom', offset: [8, 2] });
    lifted('flag', flag, !!m.flagDrag, 'Now drag the flag to where the hole is cut.'); place(flag, ed ? null : m.flag);
    if (!flag._w) { flag._w = 1; flag.on('dragend', () => { up = ''; if (H.flagMove) H.flagMove(at(flag)); }); }
    const ball = marker('ball', 'mk-ball', '<i></i>', { draggable: true });
    lifted('ball', ball, !m.lift || !!m.ballDrag, 'Now drag the pin to the right spot.'); place(ball, ed ? null : m.ball);
    if (!ball._w) { ball._w = 1; ball.on('dragend', () => { up = ''; if (H.ballMove) H.ballMove(at(ball)); }); }
    place(marker('plan', 'mk-plan', ICON.plan), !ed && !m.aim ? m.planAim : null);
    const aim = marker('aim', 'mk-aim', ICON.aim, { draggable: true });
    place(aim, !ed && m.aim ? m.aim.pt : null);
    if (!aim._w) { aim._w = 1; aim.on('drag', () => model && model.aim && drawAim(Object.assign({}, model.aim, { pt: at(aim) }))); aim.on('dragend', () => H.aimMove && H.aimMove(at(aim))); }
    drawAim(ed ? null : m.aim);
    const one = ed && m.hz != null && m.haz && m.haz[m.hz], vs = !ed ? [] : m.hz === undefined ? m.green || [] : one ? one.ln || one.p : [];          // the dots to drag: the green's, or those of the outline picked
    const V = many('vert', vs.length, i => {
      const k = new maplibregl.Marker({ element: el('mk-v', '<i></i>'), draggable: true }); k._on = false;
      k.on('drag', () => {
        if (!model) return;
        if (model.hz !== undefined) { const moved = l => l.map((q, n) => n === i ? at(k) : q), hz = (model.haz || []).map((h, j) => j !== model.hz ? h : h.ln ? { k: h.k, ln: moved(h.ln), p: band(moved(h.ln), model.tee, model.green, h.fl) } : { k: h.k, p: moved(h.p) }); drawHaz(hz, model.hz); return; }
        if (!model.green) return; const g = model.green.slice(); g[i] = at(k); setData('sl-green', g.length >= 3 ? [poly(g, { edit: true })] : []);
      });
      k.on('dragend', () => H.vertMove && H.vertMove(i, at(k)));
      return k;
    });
    vs.forEach((p, i) => place(V[i], p));
    drawMe();
    tellPhoto();
    if (m.key !== lastKey) { lastKey = m.key; opened = Date.now(); setTimeout(tellPhoto, 1600); view(m.fit || 'hole', true); if (photo.state === 'offline') { pause = 2500; getPhoto(); } mend(); otherPlace(); }          // another hole or shot: a good moment to look for the photo again
    oneFinger();
  }
  /** In a round one finger scrolls the page as long as the whole hole is in view, as a picture in any page does. Zoomed in, it moves the photo. Two fingers always do. */
  let framed = 99, shown = null, lastView = 'hole';          // shown: the view the photo was put in last, to tell whether the golfer has moved it since
  function oneFinger() {
    if (!map || !map.cooperativeGestures) return; const page = !!model && model.lift && window.matchMedia && window.matchMedia('(pointer:coarse)').matches && map.getZoom() < framed + 0.35;
    if (page !== map.cooperativeGestures.isEnabled()) map.cooperativeGestures[page ? 'enable' : 'disable']();
  }
  const GREEN = { t: 48, b: 26, l: 34, r: 78 };          // room around a green: the flag stands above it, the buttons are on its right
  /** The view that shows a set of points in a box of W by Hh pixels, with a given direction pointing up the screen. */
  function fit(pts, brg, pad, maxZ, W, Hh) {
    const o = pts[0], th = brg * rad, co = Math.cos(th), si = Math.sin(th);
    const rot = pts.map(p => { const v = toXY(o, p); return [v[0] * co - v[1] * si, v[0] * si + v[1] * co]; });     // x across the screen, y up it
    const xs = rot.map(p => p[0]), ys = rot.map(p => p[1]);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const P = Object.assign({ t: 38, b: Hh < 420 ? 30 : 44, l: 34, r: 70 }, pad || {});
    const ydPerPx = Math.max((x1 - x0) / Math.max(40, W - P.l - P.r), (y1 - y0) / Math.max(40, Hh - P.t - P.b), 0.02);
    x0 -= P.l * ydPerPx; x1 += P.r * ydPerPx; y0 -= P.b * ydPerPx; y1 += P.t * ydPerPx;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, c = toLL(o, [cx * co + cy * si, -cx * si + cy * co]);
    return { center: c, zoom: Math.min(Math.log2(78271.517 * Math.cos(c[0] * rad) / (ydPerPx / YD)), maxZ || 20.5), bearing: brg };
  }
  /** Frame a set of points on the map. */
  function frame(pts, brg, pad, maxZ) {
    pts = pts.filter(p => p && ok(p)); if (!map || !pts.length) return;
    const box = host.getBoundingClientRect(), v = fit(pts, brg, pad, maxZ, Math.max(120, box.width), Math.max(120, box.height));
    framed = Math.min(v.zoom, map.getMaxZoom()); map.jumpTo({ center: [v.center[1], v.center[0]], zoom: v.zoom, bearing: v.bearing }); const k = map.getCenter(); shown = { lng: k.lng, lat: k.lat, z: map.getZoom() }; oneFinger();
  }
  function view(kind, quiet) {
    if (!ready || !model) return; lastView = kind;
    const m = model, g = m.green && m.green.length >= 3 ? m.green : null, c = g ? centroid(g) : null, me = fresh() ? gps.fix.ll : null;
    if (m.mode === 'edit') {
      if (kind === 'me') { if (me) map.jumpTo({ center: [me[1], me[0]], zoom: Math.max(map.getZoom(), 17.5) }); return; }
      if (kind === 'green' && g) { frame(g, 0, { t: 44, b: 50, l: 44, r: 84 }, 21); return; }
      const pts = [m.tee].concat(m.green || []).filter(p => p && ok(p));
      if (pts.length >= 2) frame(pts, 0, { t: 44, b: 50, l: 44, r: 84 }, 19.5);
      else { const p = pts[0] || m.center; if (p && ok(p)) map.jumpTo({ center: [p[1], p[0]], zoom: pts[0] ? 18 : m.centerZoom || 16.3, bearing: 0 }); }
      return;
    }
    if (!g) { const p = m.tee || m.center; if (p && ok(p)) map.jumpTo({ center: [p[1], p[0]], zoom: 17, bearing: 0 }); return; }
    const near = me && dist(me, c) < 900 ? me : null;
    if (kind === 'green') { const from = near || m.from || m.tee || c; frame(g, from === c ? 0 : bearing(from, c), GREEN, 21); return; }
    if (kind === 'me' && !near) { if (!quiet && H.note) H.note(me ? 'You are too far from this hole to show on its map.' : 'No GPS position yet.'); return; }
    const from = kind === 'me' ? near : kind === 'shot' ? (m.from || m.tee) : (m.tee || m.from);
    if (!from) { frame(g, 0, null, 20); return; }
    const pts = kind === 'hole' ? [m.tee, m.from].concat(m.path || [], g, [m.ball]) : [from].concat(g, [m.ball, m.aim && m.aim.pt]);
    frame(pts, bearing(from, c), null, 20);
  }
  /** Build the map, once. It starts on a plain ground and is ready at once; the photo is laid under the pins when it comes. */
  function make() {
    if (map || !window.maplibregl) return;
    let c = (model && (model.center || model.tee || (model.green && model.green[0]))) || null;
    if (!c || !ok(c)) { try { c = JSON.parse(localStorage.getItem(LK) || 'null'); } catch (e) { c = null; } }
    if (!c || !ok(c)) c = fresh() ? gps.fix.ll : [18.43733, -69.99003];
    try {
      if (!make.proto) { maplibregl.addProtocol(PROTO, (q, a) => tile(q.url.slice(PROTO.length + 3), a && a.signal).then(data => ({ data }))); make.proto = true; }
      map = new maplibregl.Map({ container: host, style: BLANK, center: [c[1], c[0]], zoom: 16, attributionControl: false, maxZoom: Math.min(21.5, photo.max + 2.6), minZoom: 3,
        maxPitch: 0, pitchWithRotate: false, touchPitch: false, dragRotate: false, fadeDuration: 0, clickTolerance: 6,
        trackResize: false, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });          // the photo has no more detail than this: a third fewer dots a side to paint keeps the phone cooler
    } catch (e) { map = null; host.innerHTML = '<p class="mapfail">The map could not start on this device. Shots can still be entered by hand.</p>'; return; }
    boxW = host.clientWidth; boxH = host.clientHeight;
    map.touchZoomRotate.enable(); map.touchZoomRotate.disableRotation(); map.doubleClickZoom.disable(); map.keyboard.disable();       // two fingers zoom; quick taps never zoom or turn the photo
    const mine = map, start = () => { if (ready || map !== mine) return; try { addOverlays(); } catch (e) { return; } ready = true; lastKey = null; sync(); if (back && model && back.key === model.key) map.jumpTo(back.at); back = null; getPhoto(); };
    map.once('style.load', start); map.once('load', start);
    map.on('click', e => { if (H.tap) H.tap(r6([e.lngLat.lat, e.lngLat.lng])); });
    map.on('moveend', () => { const k = map.getCenter(); lastCenter = r6([k.lat, k.lng]); clearTimeout(make.t); make.t = setTimeout(() => { try { localStorage.setItem(LK, JSON.stringify(lastCenter)); } catch (e) { /* ignore */ } }, 400); });
    map.on('idle', () => { lookAhead(); if (model && model.mode === 'edit') otherPlace(); }); map.on('zoomend', oneFinger);
    let soon = null; map.on('error', () => { if (missing.size && !soon) soon = setTimeout(() => { soon = null; mend(); }, 6000); });          // a tile that did not arrive is not worth stopping for: it is asked for again
    // A phone takes the graphics away from an app in the background. What it gives back is empty, and drawing on with it fails at every frame: start a new map.
    map.on('webglcontextlost', () => { lost = true; ready = false; mine.triggerRepaint = () => {}; setTimeout(revive, 1200); });          // this map draws no more: it has nothing left to draw with
    if (!make.eyes) { make.eyes = true; host.addEventListener('webglcontextrestored', e => { e.stopPropagation(); if (lost) setTimeout(revive, 0); }, true);          // caught on its way in: the map library would go on with tiles that are no longer there
      if (window.ResizeObserver) new ResizeObserver(fitBox).observe(host); else window.addEventListener('resize', fitBox); document.addEventListener('visibilitychange', () => setTimeout(revive, 60)); }
  }
  let lost = false;
  /** A new map in place of one that lost its graphics. The tiles are still in memory, so the photo is back at once. */
  function revive() {
    if (!lost || !map || document.hidden) return; lost = false;
    const was = map, c = was.getCenter(), at = { center: [c.lng, c.lat], zoom: was.getZoom(), bearing: was.getBearing() }, key = lastKey;
    clearTimeout(again); map = null; ready = false; job = false; raster = null; laid = null; missing.clear(); photo.state = 'none'; earlyFor = '';
    Object.keys(mk).forEach(k => { delete mk[k]; }); lists.dot = []; lists.vert = []; Object.keys(drawn).forEach(k => { delete drawn[k]; });
    try { was.remove(); } catch (e) { /* it had nothing left to give back */ }
    host.textContent = ''; back = { key, at }; if (model) make();
  }
  /** Tell the map its box has another size. Only then: it clears the photo and paints it again. */
  function fitBox() { if (!map || !host.isConnected) return; const w = host.clientWidth, h = host.clientHeight; if (w && h && (w !== boxW || h !== boxH)) { const k = map.getCenter(), same = shown && Math.abs(k.lng - shown.lng) < 1e-7 && Math.abs(k.lat - shown.lat) < 1e-7 && Math.abs(map.getZoom() - shown.z) < 0.01; boxW = w; boxH = h; map.resize(); if (same && model) view(lastView, true); } }
  // With a mouse, letting go of a pin outside the photo would leave it stuck to the pointer: the map never hears the release.
  // End the drag where the pin last was. (A finger does not have this problem: its release always reaches the pin.)
  document.addEventListener('mouseup', e => {
    if (!map || map.getCanvasContainer().contains(e.target)) return;
    Object.values(mk).concat(lists.dot, lists.vert).forEach(k => { if (k._state && k._state !== 'inactive' && typeof k._onUp === 'function') k._onUp(); });
  }, true);
  /** The map library is the largest thing the app loads. It is fetched once the first screen is up, so on a thin signal the app opens without waiting for it. */
  let libJob = null;
  function lib() {
    if (window.maplibregl) return Promise.resolve();
    if (!libJob) libJob = new Promise((res, rej) => {
      const css = document.createElement('link'), js = document.createElement('script');
      const no = () => { css.remove(); js.remove(); libJob = null; rej(new Error('map library')); };
      css.rel = 'stylesheet'; css.href = 'vendor/maplibre-gl.css'; css.onload = () => document.head.append(js); css.onerror = no; js.src = 'vendor/maplibre-gl.js'; js.onload = () => res(); js.onerror = no;          // the sheet first: without it every pin stands in the wrong place
      document.head.insertBefore(css, document.head.querySelector('style'));          // before the app's own styles, which have the last word
    });
    return libJob;
  }
  const FAIL = '<p class="mapfail">The map could not load. It is tried again when there is a signal. Distances and shots can still be entered by hand.</p>';
  let libWait = false;
  function getLib() {
    if (libWait) return; libWait = true; if (!host.firstChild) host.innerHTML = '<p class="mapfail">Getting the map…</p>';
    lib().then(() => { libWait = false; host.textContent = ''; if (model) { make(); subs.forEach(f => { try { f(gps); } catch (e) { /* a listener failed: keep going */ } }); } }, () => { libWait = false; host.innerHTML = FAIL; clearTimeout(getLib.t); if (model) getLib.t = setTimeout(() => { if (model && !map) getLib(); }, 8000); });
  }
  window.addEventListener('online', () => { if (model && !map && !window.maplibregl) getLib(); });
  /** Put the map in a slot of the page and draw the model. Called after every render; the map itself is built once and moved. */
  function show(slot, m, handlers) {
    model = m; H = handlers || {};
    if (!host) {
      host = document.createElement('div'); host.className = 'maphost';
      msgEl = document.createElement('div'); msgEl.className = 'mapmsg'; msgEl.hidden = true;
      // Credit for the photo: always on screen, with the full list of sources one tap away.
      attrEl = document.createElement('div'); attrEl.className = 'mapattr'; attrEl.hidden = true;
      attrEl.innerHTML = '<button type="button" aria-expanded="false">Powered by Esri <i>i</i></button><p hidden></p>';
      attrEl.firstChild.addEventListener('click', () => { const p = attrEl.lastChild; p.hidden = !p.hidden; attrEl.firstChild.setAttribute('aria-expanded', String(!p.hidden)); });
    }
    if (host.parentNode !== slot) { slot.appendChild(host); slot.appendChild(msgEl); slot.appendChild(attrEl); }
    if (gps.want && m.gps !== false) gpsRun(); else if (m.gps === false) gpsPause();
    if (!window.maplibregl) { getLib(); return; }
    if (!map) make(); else { fitBox(); sync(); }
  }
  /** The page no longer shows a map: stop the GPS so it does not drain the battery. */
  function hide() { model = null; if (early) { early.abort(); earlyFor = ''; } if (host && host.parentNode) { host.parentNode.removeChild(host); [msgEl, attrEl].forEach(x => x.parentNode && x.parentNode.removeChild(x)); } gpsPause(); }

  return { YD, RING, HAZ, okHaz, band, bestLine, r6, ok, okPoly, dist, bearing, dest, centroid, inPoly, ringSort, fcb, span, ellipse, circle, bestAim, toXY, toLL,
    gps, fresh, finding, locate, better, gpsSet, gpsMode, onGps: f => { subs.add(f); return () => subs.delete(f); }, show, hide, view, photo, hasKey: () => !!String(CFG().esriKey || '').trim(), lib,
    mapCenter: () => lastCenter, redraw: sync, _map: () => map, _ready: () => ready, _photoDone: () => ready && !job && photo.state !== 'none', _tiles: TILES };
})();
