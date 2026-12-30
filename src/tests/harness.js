/* Test harness: serves the built site like GitHub Pages would, stands in for Esri, and emulates an iPhone with a GPS. */
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png', '.woff2':'font/woff2', '.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
function png(w, h, f) {
  const tb = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tb[n] = c >>> 0; }
  const crc = b => { let r = 0xffffffff; for (const x of b) r = tb[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const c = f(x, y), o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// a grass-like tile: mottled green with a faint edge so scale and rotation are visible in screenshots
const TILE = png(256, 256, (x, y) => { const e = x === 0 || y === 0, n = ((x * 37 + y * 91 + ((x >> 3) * (y >> 3)) % 7 * 5) % 23); return e ? [38, 70, 44] : [52 + n, 104 + n, 58 + (n >> 1)]; });
const STYLE = key => ({ version: 8, name: 'test imagery', sources: { 'esri-imagery': { type: 'raster', tiles: [`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${key}`], tileSize: 256, maxzoom: 23, attribution: 'Esri, Vantor, Earthstar Geographics, and the GIS User Community' } }, layers: [{ id: 'esri-imagery', type: 'raster', source: 'esri-imagery' }] });

async function start(opt = {}) {
  const state = { key: opt.key === undefined ? 'TESTKEY' : opt.key, tiles: 0, styles: 0, tilemaps: 0, badTiles: 0, maxPhoto: opt.maxPhoto || 19, styleStatus: 200, site: 'ok', asked: [] };
  const stuck = new Set();
  const srv = http.createServer((q, s) => {
    let u = decodeURIComponent(q.url.split('?')[0]);
    if (!u.startsWith('/stroke-ledger/')) { s.writeHead(404); return s.end(); }
    u = u.slice('/stroke-ledger/'.length) || 'index.html'; state.asked.push(u);
    // The signal between the phone and the site: 'ok', 'hang' (bars on the phone, nothing comes back), 'down' (no signal), 'error' (the host answers with its own error page)
    if (state.site === 'hang') { stuck.add(s); return; }
    if (state.site === 'down') { q.socket.destroy(); return; }
    if (state.site === 'error') { s.writeHead(503, { 'content-type': 'text/html' }); return s.end('<h1>503</h1>'); }
    if (state.files && Object.prototype.hasOwnProperty.call(state.files, u)) { s.writeHead(200, { 'content-type': TYPES[path.extname(u)] || 'application/octet-stream' }); return s.end(state.files[u]); }   // a test can stand in its own copy of a file, to play an older version of the app
    if (u === 'config.js') { s.writeHead(200, { 'content-type': TYPES['.js'] }); return s.end(`window.STROKE_LEDGER = { esriKey: ${JSON.stringify(state.key)} };`); }
    if (u === 'geo.js' && opt.bare) {          // the built-in pins without the water that ships with them, for a test that draws its own
      const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')); Object.values(g.courses).forEach(c => (c.holes || []).forEach(x => { if (x) delete x.h; }));
      s.writeHead(200, { 'content-type': TYPES['.js'] }); return s.end('window.SL_GEO = ' + JSON.stringify(g) + ';');
    }
    if (u === 'geo.js' && !opt.pins) {          // most tests start from unmapped courses: keep the club locations, drop the built-in pins
      const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')); Object.values(g.courses).forEach(c => { c.holes = []; });
      s.writeHead(200, { 'content-type': TYPES['.js'] }); return s.end('window.SL_GEO = ' + JSON.stringify(g) + ';');
    }
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT) || u.startsWith('.git')) { s.writeHead(403); return s.end(); }
    fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); } else { s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(d); } });
  });
  await new Promise(r => srv.listen(0, r));
  const base = `http://localhost:${srv.address().port}/stroke-ledger/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices[opt.device || 'iPhone 14'], geolocation: opt.geo || undefined, permissions: opt.geo === null ? [] : ['geolocation'], acceptDownloads: true });
  await ctx.route('https://basemapstyles-api.arcgis.com/**', r => { if (state.offline) return r.abort('internetdisconnected'); state.styles++; const k = new URL(r.request().url()).searchParams.get('token'); if (state.styleStatus !== 200) return r.fulfill({ status: state.styleStatus, body: '{}' }); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(k === 'TESTKEY' ? STYLE(k) : { error: { code: 498, message: 'Invalid token.' } }) }); });
  const esri = async r => {
    if (state.offline) return r.abort('internetdisconnected');
    if (state.slow) await new Promise(x => setTimeout(x, state.slow));
    const u = r.request().url(), tm = /\/tilemap\/(\d+)\//.exec(u), t = /\/tile\/(\d+)\//.exec(u);
    if (tm) { state.tilemaps++; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ valid: true, data: [+tm[1] <= state.maxPhoto ? 1 : 0] }) }); }
    if (t) { state.tiles++; if (state.seen) state.seen.push(u); if (+t[1] > state.maxPhoto) state.badTiles++; return r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: TILE }); }
    r.fulfill({ status: 404, body: '' });
  };
  await ctx.route('https://ibasemaps-api.arcgis.com/**', esri);
  await ctx.route('https://server.arcgisonline.com/**', esri);
  // Rounds start as practice rounds here, with club and aim advice on. A test of rounds that count for a handicap (the app's own default) passes post: true.
  if (!opt.post) await ctx.addInitScript(() => { try { if (localStorage.getItem('strokeLedger.post') === null) localStorage.setItem('strokeLedger.post', '0'); } catch (e) { /* no storage in this test */ } });
  // A phone's GPS measures again every second, also when it stands still. The test browser reports a place once and lets it grow old, so it is sent again each second.
  const gps = { at: opt.geo || null, beat: null };
  const send = async () => { if (gps.at) try { await ctx.setGeolocation(gps.at); } catch (e) { /* the browser is closing */ } };
  if (opt.geo !== null) gps.beat = setInterval(send, 1000);
  const page = await ctx.newPage();
  // The app takes two taps on one spot within 0.4 seconds for one. A golfer cannot read a new button and tap it that fast; a test can, so it waits like he would.
  // opt.fast: the test is about quick taps and looks after its own timing.
  if (!opt.fast) {
    await page.addInitScript(() => { document.addEventListener('click', e => { window.__at = [e.clientX, e.clientY, ((e.target.closest && e.target.closest('[data-act]') || {}).dataset || {}).act || '']; window.__tapped = performance.now(); }, true); new MutationObserver(l => { if ((performance.now() - (window.__tapped || 0) > 150 || /^(dkMark|markBall)$/.test((window.__at || [])[2] || '')) && l.some(m => [...m.addedNodes].some(a => a.id === 'dock' || (a.querySelector && a.querySelector('#dock'))))) window.__self = performance.now(); }).observe(document, { childList:true, subtree:true }); });          // where the last press really was: a button is often scrolled into view first. And when the bar last changed by itself
    let last = 0; const spot = async (loc, act) => {
      const wait = 430 - (Date.now() - last);
      if (wait > 0) { const [b, at, act0] = await Promise.all([loc.boundingBox({ timeout:200 }).catch(() => null), page.evaluate(() => window.__at).catch(() => null), loc.evaluate(e => ((e.closest('[data-act]') || {}).dataset || {}).act || '', null, { timeout:200 }).catch(() => '')]), v = page.viewportSize(), still = b && v && b.y >= 0 && b.y + b.height <= v.height - 230; if (!still || !at || (act0 && act0 === at[2]) || Math.hypot(b.x + b.width / 2 - at[0], b.y + b.height / 2 - at[1]) < 30) await page.waitForTimeout(wait); }
      const ago = await page.evaluate(() => performance.now() - (window.__self || -1e9)).catch(() => 1e9); if (ago < 640 && await loc.evaluate(e => !!e.closest('#dock'), null, { timeout:200 }).catch(() => false)) await page.waitForTimeout(640 - ago);          // the bar has just changed by itself, because the GPS answered: a golfer looks at it first
      await act(); last = Date.now();
    };
    const click = page.click.bind(page); page.click = (sel, o) => spot(page.locator(sel).first(), () => click(sel, o));
    const L = Object.getPrototypeOf(page.locator('body')); if (!L._raw) { L._raw = L.click; L.click = function (o) { const f = this.page()._spot; return f ? f(this, () => L._raw.call(this, o)) : L._raw.call(this, o); }; } page._spot = spot;
  }
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/GL Driver|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  const t = {
    base, page, ctx, browser, state, errors, n: 0, fails: 0,
    ok(cond, what, extra) { t.n++; if (cond) console.log('  ok  ' + what); else { t.fails++; console.log('  FAIL ' + what + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } },
    async open(hash = '') { await page.goto(base + (hash ? '#' + hash : '')); await page.waitForSelector('#tabs button'); await page.waitForFunction(() => { try { return !!localStorage.getItem('strokeLedger.v1'); } catch (e) { return true; } }, null, { timeout: 4000 }).catch(() => {}); },          // on a new phone the starter data is written a moment later
    text: sel => page.locator(sel).first().innerText(),
    /** The map is up, the photo has come or has been given up on, and every tile is drawn. */
    async mapReady() { await page.waitForFunction(() => SLMap._ready() && SLMap._photoDone() && SLMap._map().loaded(), null, { timeout: 20000 }); await page.waitForTimeout(250); },
    /** The list of rounds. The app opens on the hole being played, so after a reload a test that needs the list has to go there. */
    async list() { await page.waitForSelector('#tabs button'); if (await page.locator('button[data-act=closeRound]').count()) await page.click('button[data-act=closeRound]'); },
    /** Requests left hanging by state.site = 'hang' are cut off. */
    unstick: () => { stuck.forEach(s => { try { s.destroy(); } catch (e) { /* gone */ } }); stuck.clear(); },
    /** screen position of a map coordinate */
    px: ll => page.evaluate(([lat, lng]) => { const m = SLMap._map(), p = m.project([lng, lat]), r = m.getContainer().getBoundingClientRect(); return [r.left + p.x, r.top + p.y, r.width, r.height, p.x, p.y]; }, ll),
    async tapMap(ll) { const [x, y, w, h, px, py] = await t.px(ll); if (px < 4 || py < 4 || px > w - 4 || py > h - 4) throw new Error('point is off the map: ' + ll); await page.evaluate(() => document.querySelector('#mapSlot').scrollIntoView({ block: 'center' })); const [x2, y2] = await t.px(ll); await page.touchscreen.tap(x2, y2); await page.waitForTimeout(120); },
    jump: (ll, zoom, bearing = 0) => page.evaluate(([ll, zoom, bearing]) => SLMap._map().jumpTo({ center: [ll[1], ll[0]], zoom, bearing }), [ll, zoom, bearing]),
    async dragMarker(sel, toLL) { await page.evaluate(() => document.querySelector('#mapSlot').scrollIntoView({ block: 'center' })); const pin = page.locator(sel).first(); if (await pin.evaluate(e => e.classList.contains('stay'))) { await pin.click(); await page.waitForTimeout(60); } /* in a round the T and the flag are lifted by a tap */ const b = await page.locator(sel).first().boundingBox(); const [tx, ty] = await t.px(toLL); const sx = b.x + b.width / 2, sy = b.y + b.height / 2, foot = sel === '.mk-flag' ? [-8, b.height / 2 - 2] : [0, 0], x = tx - foot[0], y = ty - foot[1]; await page.mouse.move(sx, sy); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(sx + (x - sx) * i / 6, sy + (y - sy) * i / 6); await page.mouse.up(); await page.waitForTimeout(150); },
    geo: (ll, acc = 4) => { gps.at = { latitude: ll[0], longitude: ll[1], accuracy: acc }; return send(); },
    /** stop the GPS from measuring again: the last place grows old, as it does when a phone loses its signal */
    gpsStall: () => { clearInterval(gps.beat); gps.beat = null; },
    data: async () => { await page.waitForFunction(() => { try { return !!localStorage.getItem('strokeLedger.v1'); } catch (e) { return true; } }, null, { timeout: 4000 }).catch(() => {}); return page.evaluate(() => JSON.parse(localStorage.getItem('strokeLedger.v1'))); },
    shot: async (name, full) => { await page.waitForTimeout(350); await page.screenshot({ path: path.join(__dirname, 'out', name + '.png'), fullPage: !!full }); },
    async end() { clearInterval(gps.beat); t.unstick(); t.ok(!errors.length, 'no page errors', errors.slice(0, 5)); await browser.close(); srv.close(); console.log(t.fails ? `\n${t.fails} of ${t.n} checks FAILED` : `\nall ${t.n} checks passed`); process.exitCode = t.fails ? 1 : 0; }
  };
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  return t;
}
/** A GPS the test drives by hand, put in the page before the app starts. Like a phone, it answers a new request with the last place it knows, however old. */
const GPS_STUB = () => {
  const w = new Map(); let id = 0, last = null;
  const mk = (ll, age, acc) => ({ coords: { latitude: ll[0], longitude: ll[1], accuracy: acc || 4 }, timestamp: Date.now() - age });
  window.__gps = {
    n: () => w.size, asks: () => id, remember: (ll, age) => { last = ll && { ll, at: Date.now() - age }; },
    send: (ll, age = 0, acc) => { last = { ll, at: Date.now() - age }; w.forEach(f => f.ok(mk(ll, age, acc))); },
    raw: (ll, timestamp) => w.forEach(f => f.ok(Object.assign(mk(ll, 0), { timestamp }))), fail: code => w.forEach(f => f.err && f.err({ code }))
  };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    watchPosition: (ok, err) => { const k = ++id; w.set(k, { ok, err }); if (last) setTimeout(() => w.has(k) && ok(mk(last.ll, Date.now() - last.at)), 30); return k; },
    clearWatch: k => { w.delete(k); },
    getCurrentPosition: (ok, err, o) => { if (last) setTimeout(() => ok(mk(last.ll, Date.now() - last.at)), 30); else setTimeout(() => err({ code: 3 }), (o && o.timeout) || 1000); }
  } });
};
module.exports = { start, ROOT, GPS_STUB, TILE };
