/* Waiting for the photo and for the GPS: a photo server that hangs, a signal that goes and comes back, the next hole's photo, a photo that stays put when a
   button is tapped, the numbers right after unlocking, and Mark ball here when the position is old, poor, or overtaken by the golfer's own hand. */
const { start, ROOT, GPS_STUB } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const quiet = p => p.evaluate(() => { localStorage.setItem('strokeLedger.hint', '1'); localStorage.setItem('strokeLedger.bagHint', '1'); });
const go = async (p, c = 'sdcc-caobas') => { await p.selectOption('#nr-c1', c); await p.click('form[data-sub=newRound] button[type=submit]'); };
const real = async t => Object.values((await t.data()).rounds).filter(r => !r.example);
const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return Date.now() - t0; await new Promise(r => setTimeout(r, 60)); } return null; };
let fails = 0;
const PARTS = [async () => {
  // ---------- 1. the photo server does not answer
  let t = await start({ pins: true, post: true, geo: null }), p = t.page;
  t.state.slow = 60000;          // as good as never
  await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await go(p);
  let ms = await until(() => p.evaluate(() => SLMap._ready() && !!document.querySelector('.mk-flag') && !!document.querySelector('.mk-tee')), 8000);
  t.ok(ms != null && ms < 2500, 'a photo server that hangs: the hole and its pins are up at once', ms);
  await p.evaluate(() => document.querySelector('#mapSlot').scrollIntoView({ block: 'center' }));
  const spot = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), 150)); }, geo[0]); await t.tapMap(spot);
  t.ok(Math.abs(+(await p.inputValue('#pad-d')) - 150) <= 2, 'and a tap on it marks the ball', await p.inputValue('#pad-d'));
  await p.waitForTimeout(1500);
  t.ok(/Getting the satellite photo/.test(await t.text('.mapmsg')), 'the golfer is told the photo is on its way', await t.text('.mapmsg'));
  await t.end(); fails += t.fails;
}, async () => {
  // ---------- 2. no signal, and then there is
  let ms, t = await start({ pins: true, post: true, geo: null }), p = t.page; t.state.offline = true;
  await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await go(p); await t.mapReady();
  t.ok(await p.evaluate(() => SLMap.photo.state) === 'offline' && t.state.tiles === 0, 'no signal on the first tee: no photo');
  t.state.offline = false;
  ms = await until(async () => await p.evaluate(() => SLMap.photo.state) === 'ok' && t.state.tiles > 3, 9000);
  t.ok(ms != null, 'the signal is back: the photo comes by itself', [ms, t.state.tiles]);
  await t.mapReady(); t.ok(await p.locator('.mapmsg').isHidden() && await p.locator('.mapattr').isVisible(), 'the message goes and the credit for the photo shows');
  // the signal drops while the next pieces are being fetched
  const errs = () => p.evaluate(() => { const c = SLMap._map().style.tileManagers['esri-imagery']; return c ? c.getIds().filter(i => c.getTileByID(i).state === 'errored').length : -1; });
  t.state.offline = true; await p.evaluate(() => { SLMap._tiles.clear(); }); await p.click('.strip button[data-i="7"]');
  const broke = await until(async () => (await errs()) > 0, 9000);
  t.state.offline = false; await p.evaluate(() => window.dispatchEvent(new Event('online')));
  ms = await until(async () => (await errs()) === 0 && await p.evaluate(() => SLMap._map().areTilesLoaded()), 12000);
  t.ok(broke != null && ms != null, 'holes in the photo left by a lost signal are filled when it returns', [broke, ms]);
  await t.end(); fails += t.fails;
}, async () => {
  // ---------- 3. the next hole is fetched while this one is played; the photo stays put
  let ms, t = await start({ pins: true, post: true, geo: null }), p = t.page; t.state.seen = [];
  await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await go(p); await t.mapReady(); await p.waitForTimeout(1500);
  const n1 = t.state.tiles; t.state.seen.length = 0; t.state.slow = 1500;
  await p.click('.strip button[data-i="1"]'); ms = await until(() => p.evaluate(() => SLMap._map().areTilesLoaded() && !SLMap._map().isMoving()), 5000);
  const cover = () => p.evaluate(() => { const c = SLMap._map().style.tileManagers['esri-imagery']; return c.getIds().map(i => { const k = c.getTileByID(i).tileID.canonical; return `${k.z}/${k.y}/${k.x}`; }); }), again2 = keys => keys.filter(k => t.state.seen.some(u => u.includes('/tile/' + k + '?')));   // the pieces on the screen that were asked for since the list was emptied
  const two = await cover();
  t.ok(ms != null && ms < 700 && two.length > 0 && !again2(two).length, 'hole 2: its photo is there at once, every piece fetched before', [ms, n1, two.length, again2(two)]);
  await p.click('button[data-act=mapView][data-v=green]'); ms = await until(() => p.evaluate(() => SLMap._map().areTilesLoaded()), 5000);
  t.ok(ms != null && ms < 700, 'and so is the close-up of its green', ms);
  t.state.slow = 0; await t.mapReady();
  const still = await p.evaluate(async () => {
    const m = SLMap._map(), slot = document.querySelector('#mapSlot'), cv = m.getCanvas(); let sized = 0, gone = 0, frames = 0; const o = m.resize.bind(m); m.resize = (...a) => { sized++; return o(...a); };
    m.on('render', () => frames++); const mo = new MutationObserver(r => r.forEach(x => x.removedNodes.forEach(n => { if (n === slot || (n.contains && n.contains(cv))) gone++; }))); mo.observe(document.querySelector('#view'), { childList: true, subtree: true });
    for (const s of ['button[data-act=padLie][data-v=rgh]', 'button[data-act=padClub][data-v="5W"]', 'button[data-act=padPen][data-v="1"]', 'button[data-act=padPen][data-v="0"]', 'button[data-act=padLie][data-v=fwy]']) { document.querySelector(s).click(); await new Promise(r => setTimeout(r, 120)); }
    mo.disconnect(); return { sized, gone, frames, same: slot === document.querySelector('#mapSlot') && cv.isConnected };
  });
  t.ok(still.same && !still.sized && !still.gone && still.frames === 0, 'five taps on the shot pad: the photo is neither taken out, nor resized, nor painted again', still);
  await p.click('#tabs button[data-view=stats]'); await p.click('#tabs button[data-view=rounds]'); await t.mapReady();
  t.ok(await p.evaluate(() => { const c = SLMap._map().getCanvas(), b = document.querySelector('#mapSlot').getBoundingClientRect(); return c.isConnected && Math.abs(c.clientWidth - b.width) < 1 && Math.abs(c.clientHeight - b.height) < 1; }), 'leaving for Stats and coming back: the photo fills its box');
  // the phone takes the graphics away from an app in the background, and gives them back (or does not)
  const green = () => p.evaluate(() => new Promise(res => { const m = SLMap._map(); if (!m) return res(null); m.once('render', () => { const g = m.getCanvas().getContext('webgl2') || m.getCanvas().getContext('webgl'), a = new Uint8Array(4), c = m.getCanvas(); let n = 0; for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { g.readPixels(Math.floor(c.width * i / 6), Math.floor(c.height * j / 6), 1, 1, g.RGBA, g.UNSIGNED_BYTE, a); if (a[1] > 80 && a[1] > a[0] && a[1] > a[2]) n++; } res(n); }); m.triggerRepaint(); }));
  const n0 = await green(), before = await p.evaluate(() => { const c = SLMap._map().getCenter(); return [c.lng, c.lat, SLMap._map().getZoom()].map(v => +v.toFixed(5)).join(); }); t.state.seen.length = 0;
  for (const [again, what] of [[true, 'given back'], [false, 'not given back']]) {
    await p.evaluate(async again => { const m = SLMap._map(), gl = m.getCanvas().getContext('webgl2') || m.getCanvas().getContext('webgl'), x = gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(r => setTimeout(r, 300)); if (again) x.restoreContext(); }, again);
    await p.waitForTimeout(again ? 500 : 1600); await t.mapReady();
    const after = await p.evaluate(() => { const c = SLMap._map().getCenter(); return [c.lng, c.lat, SLMap._map().getZoom()].map(v => +v.toFixed(5)).join(); });
    const shown = await cover();
    t.ok(n0 >= 20 && await green() >= 20 && await p.locator('.mk-flag').count() === 1 && await p.locator('.mk-tee').count() === 1 && after === before && shown.length > 0 && !again2(shown).length, `graphics lost in the background and ${what}: the photo is drawn again where it was, from memory`, [n0, await green(), before, after, shown.length, again2(shown)]);
  }
  // the answer about the photo is remembered for the next time the app opens
  const styles = t.state.styles; t.state.styleStatus = 500; await p.reload(); await p.waitForSelector('#tabs button'); await t.mapReady();
  t.ok(await p.evaluate(() => SLMap.photo.state) === 'ok' && styles >= 1, 'opened again: the photo does not wait for the photo server to say what it is made of', await p.evaluate(() => SLMap.photo.state));
  await t.end(); fails += t.fails;
}, async () => {
  // ---------- 4. the numbers right after unlocking
  let ms, t = await start({ pins: true, post: true, geo: null }), p = t.page; await t.ctx.addInitScript(GPS_STUB);
  await t.open(); await quiet(p); await p.evaluate(() => localStorage.setItem('strokeLedger.gps', '1')); await p.reload(); await p.waitForSelector('#nr-c1'); await go(p); await t.mapReady();
  const at = d => p.evaluate(([g, d]) => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), d)); }, [geo[0], d]), send = (ll, age = 0, acc = 4) => p.evaluate(([ll, a, c]) => __gps.send(ll, a, c), [ll, age, acc]);
  const fcb = async () => (await t.text('#fcb')).replace(/\s+/g, ' ').trim(), faint = () => p.evaluate(() => document.querySelector('#fcb').classList.contains('wait'));
  const ball = await at(150), near = await at(144), tee = await at(300);
  await send(ball); t.ok(/Centre 150/i.test(await fcb()) && /from you$/.test(await fcb()) && !(await faint()), 'at the ball: 150 from you', await fcb());
  await p.evaluate(() => { SLMap.gps.fix.t = Date.now() - 60000; __gps.remember(null); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  t.ok(await faint() && /from the tee ?finding you/.test(await fcb()), 'just unlocked: the numbers of the tee are faint and say the GPS is still looking', await fcb());
  await send(ball); t.ok(!(await faint()) && /Centre 150/i.test(await fcb()), 'the first position brings the numbers back', await fcb());
  await send(ball, 0, 40); t.ok(await faint() && /give or take 44/.test(await fcb()), 'a poor position says how poor', await fcb());
  const quietly = await p.evaluate(async ll => { const m = SLMap._map(); let frames = 0, muts = 0; __gps.send(ll, 0, 6); await new Promise(r => setTimeout(r, 400)); m.on('render', () => frames++); const mo = new MutationObserver(r => { muts += r.length; }); mo.observe(document.querySelector('#view'), { childList: true, subtree: true, characterData: true, attributes: true }); for (let i = 0; i < 8; i++) { __gps.send(ll, 0, 6 + (i % 2) * 0.3); await new Promise(r => setTimeout(r, 60)); } mo.disconnect(); return { frames, muts }; }, ball);
  t.ok(quietly.frames === 0 && quietly.muts === 0, 'standing still, the GPS reports every second and nothing is drawn again', quietly);

  // ---------- 5. Mark ball here
  const mark = () => p.click('form.pad button[data-act=markBall]'), left = () => p.inputValue('#pad-d'), msg = async () => (await p.locator('#markMsg').textContent()) || '', clear = async () => { if (await p.locator('button[data-act=clearBall]').count()) await p.click('button[data-act=clearBall]'); };
  const age = ms => p.evaluate(ms => { SLMap.gps.fix.t = Date.now() - ms; __gps.remember(null); }, ms);
  await send(ball); await age(3000); await mark(); await p.waitForTimeout(150);
  t.ok(await left() === '150' && /Checking the position/.test(await msg()), 'a position three seconds old shows at once, as a pin still being checked', [await left(), await msg()]);
  await p.click('form[data-sub=addShot] button[type=submit]');
  t.ok((await real(t))[0].holes[0].shots.length === 0 && /Finishing the GPS reading/.test(await msg()), 'Save shot does not save a position that has not been confirmed', await msg());
  await send(near); ms = await until(async () => (await real(t))[0].holes[0].shots.length === 1, 3000);
  let h = (await real(t))[0].holes[0];
  t.ok(ms != null && h.next.d === 144, 'it saves by itself the moment the GPS has answered, with the confirmed distance: 144, not 150', [ms, h.next]);
  await p.click('button[data-act=undoShot]');
  // his own hand comes first
  await send(ball); await age(3000); await mark(); await p.waitForTimeout(80); await p.fill('#pad-d', '133'); await send(near); await p.waitForTimeout(400);
  t.ok(await left() === '133', 'a distance typed while the GPS is looking is not overwritten', await left());
  await clear(); await p.evaluate(() => { SLMap.gps.fix = null; __gps.remember(null); }); await mark(); await p.waitForTimeout(60);
  await p.click('button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '120'); await p.click('form[data-sub=addShot] button[type=submit]'); await send(near); await p.waitForTimeout(500);
  h = (await real(t))[0].holes[0];
  t.ok(h.shots.length === 1 && h.next.d === 120 && await p.locator('button[data-act=clearBall]').count() === 0 && await left() === '', 'a shot saved by hand meanwhile: the late position does not land on the next shot', [h.shots.length, await left()]);
  await p.click('button[data-act=undoShot]');
  const forget = () => p.evaluate(() => { SLMap.gps.fix = null; __gps.remember(null); });
  await forget(); await mark(); await mark(); await send(ball); await p.waitForTimeout(300);
  t.ok(await left() === '150' && await p.evaluate(() => __gps.n()) === 1, 'tapped twice: one pin, and nothing left running', [await left(), await p.evaluate(() => __gps.n())]);
  await clear();
  // a poor first position is replaced by a clearly better one, unless the golfer has moved on
  await forget(); await mark(); await send(await at(170), 0, 25); await p.waitForTimeout(250);
  const first = await left(); await p.waitForTimeout(100); await send(ball, 0, 5); await p.waitForTimeout(300);
  t.ok(first === '170' && await left() === '150' && /Pin moved to a better position/.test(await msg()), 'just unlocked: the pin moves from a poor position to a good one', [first, await left(), await msg()]);
  await clear();
  // the lie he tapped is his word
  const edge = await at(18); await p.click('button[data-act=padLie][data-v=grn]'); await send(edge); await mark(); await p.waitForTimeout(300);
  t.ok(await p.getAttribute('button[data-act=padLie][data-v=grn]', 'aria-pressed') === 'true' && await left() === '', 'the golfer says he is on the green: a position a few yards off does not put him in the fairway', [await left()]);
  await clear();
  await send(await at(60000), 0, 3000); await mark(); await p.waitForTimeout(300);
  t.ok(/only a rough location\. Turn on Precise Location/.test(await msg()) && await left() === '', 'a phone that shares only a rough location: the app says what to switch on', await msg());
  await t.end(); fails += t.fails;
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
