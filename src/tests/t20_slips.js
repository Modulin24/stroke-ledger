/* What a thumb does by accident, and what a phone does without saying: double taps, a scroll that starts on the T, a stray touch on the photo, Holed it with a number in the box,
   a GPS that goes quiet, saved rounds the phone does not hand over, and practice mode that ends because the app was closed. */
const { start, ROOT, GPS_STUB } = require('./harness');
const fs = require('fs'), path = require('path');
const GEO = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses, C1 = GEO['sdcc-caobas'].holes;
const real = async t => Object.values((await t.data()).rounds).filter(r => !r.example), wait = ms => new Promise(r => setTimeout(r, ms));
const quiet = p => p.evaluate(() => { localStorage.setItem('strokeLedger.hint', '1'); localStorage.setItem('strokeLedger.bagHint', '1'); });
const begin = async (t, c = 'sdcc-caobas', log = '') => { const p = t.page; await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await p.selectOption('#nr-c1', c); if (log) await p.click(`button[data-act=nrLog][data-v=${log}]`); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady().catch(() => {}); };
const at = (p, g, d, side = 0) => p.evaluate(([g, d, side]) => { const c = SLMap.centroid(g.g), b = SLMap.bearing(c, g.t); return SLMap.r6(SLMap.dest(SLMap.dest(c, b, d), b + 90, side)); }, [g, d, side]);
let fails = 0; const end = async t => { await t.end(); fails += t.fails; };
/** Two taps on one spot, a tenth of a second apart, timed inside the page: from outside, a busy computer makes them slower than a thumb. */
const twice = (p, sel) => p.evaluate(async sel => { const b = document.querySelector(sel).getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, tap = () => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y })); tap(); await new Promise(r => setTimeout(r, 90)); tap(); await new Promise(r => setTimeout(r, 500)); }, sel);
const PARTS = [async () => {
  // ---------- 1. double taps
  let t = await start({ pins: true, post: true, geo: null, fast: true }), p = t.page; await begin(t, 'sdcc-caobas', 'hole'); const h = async i => (await real(t))[0].holes[i], view = s => p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), s);
  await view('button[data-act=qS][data-v="5"]'); await twice(p, 'button[data-act=qS][data-v="5"]'); t.ok((await h(0)).card.s === 5, 'a double tap on the score is one tap: it stays', (await h(0)).card);
  await view('button[data-act=qPen][data-v=O]'); const x0 = await p.locator('button[data-act=qPen]').evaluateAll(b => b.map(q => Math.round(q.getBoundingClientRect().left))); await twice(p, 'button[data-act=qPen][data-v=O]');
  const x1 = await p.locator('button[data-act=qPen]').evaluateAll(b => b.map(q => Math.round(q.getBoundingClientRect().left))); t.ok((await h(0)).card.pen === 'OO' && x0.join() === x1.join(), 'out of bounds tapped twice is two of them, and the buttons do not move', [(await h(0)).card.pen, x0, x1]);
  await p.click('button[data-act=logMode][data-v=shot]'); await wait(450); await p.click('.strip button[data-i="1"]'); await wait(450);
  await p.click('form.pad button[data-act=padLie][data-v=rgh]'); await wait(450); await p.fill('#pad-d', '60'); await p.locator('#pad-d').blur(); await wait(450); t.ok(/60 yards left/.test(await t.text('#dockMsg')), 'a distance typed on the page shows in the bar as soon as the box is left', await t.text('#dockMsg')); await twice(p, '#dock button[data-act=dkSave]');
  t.ok((await h(1)).shots.length === 1 && (await h(1)).next.d === 60 && await p.locator('#dock button[data-act=dkMark]').count() === 1 && !/position/.test(await t.text('#dockMsg')), 'a double tap on Save shot saves one shot and does not start marking the next', [(await h(1)).shots.length, await t.text('#dockMsg')]);
  await view('button[data-act=rehit]'); await twice(p, 'button[data-act=rehit]'); t.ok((await h(1)).shots.length === 2, 'a double tap on re-hit logs one ball out of bounds', (await h(1)).shots);
  await p.click('button[data-act=closeRound]'); await wait(450); await p.selectOption('#nr-c1', 'sdcc-pinos'); await view('form[data-sub=newRound] button[type=submit]'); await twice(p, 'form[data-sub=newRound] button[type=submit]'); await wait(800);
  const last = (await real(t)).sort((a, b) => b.createdAt - a.createdAt)[0]; await t.mapReady(); t.ok((await real(t)).length === 2 && !last.holes[0].shots.length && await p.locator('.mk-ball').count() === 0, 'a double tap on Start round does not drop a ball on the photo', [(await real(t)).length, await p.locator('.mk-ball').count()]);
  await end(t);
}, async () => {
  // ---------- 2. swipes
  let t = await start({ pins: true, post: true, geo: null }), p = t.page; await begin(t); await p.evaluate(() => scrollTo(0, 0)); const c = await t.ctx.newCDPSession(p);
  const swipe = async (x, y, dx, dy) => { await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); for (let i = 1; i <= 10; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 10, y: y + dy * i / 10, id: 1 }] }); await wait(16); } await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(500); };
  const Y = () => p.evaluate(() => Math.round(scrollY)), top = () => p.evaluate(() => scrollTo(0, 0)), cen = () => p.evaluate(() => { const k = SLMap._map().getCenter(); return [+k.lat.toFixed(5), +k.lng.toFixed(5)].join(); }), hole = async () => (await real(t))[0].holes[0];
  let T = await p.locator('.mk-tee').boundingBox(); await swipe(T.x + 19, T.y + 19, 0, -130); t.ok(!(await hole()).tg && await Y() > 50, 'a scroll that starts on the T scrolls the page and leaves the tee alone', [(await hole()).tg, await Y()]);
  await top(); await wait(200); const F = await p.locator('.mk-flag').boundingBox(); await swipe(F.x + 8, F.y + 20, 0, 60); t.ok(!(await hole()).pin, 'the flag stays too');
  await top(); await wait(200); const box = await p.locator('#mapSlot').boundingBox(), before = await cen(); await swipe(box.x + 50, box.y + box.height - 30, 0, -120); t.ok(await Y() > 50 && await cen() === before, 'one finger on the photo scrolls the page while the whole hole is in view', [await Y(), before, await cen()]);
  await top(); await wait(200); await p.evaluate(() => { const m = SLMap._map(); m.jumpTo({ zoom: m.getZoom() + 1.5 }); }); await wait(300); const near = await cen(); await swipe(box.x + 60, box.y + box.height / 2, 40, -80); t.ok(await cen() !== near && await Y() === 0, 'zoomed in, it moves the photo', [near, await cen(), await Y()]);
  await p.click('button[data-act=mapView][data-v=hole]'); await wait(450); T = await p.locator('.mk-tee').boundingBox(); await p.touchscreen.tap(T.x + 19, T.y + 19); await wait(300);
  t.ok(await p.locator('.mk-tee.up').count() === 1 && /Now drag the T/.test(await t.text('#dockMsg')), 'a tap on the T lifts it, and the bar says what to do', await t.text('#dockMsg'));
  await swipe(T.x + 19, T.y + 19, 0, -40); t.ok(!!(await hole()).tg && await p.locator('.mk-tee.up').count() === 0, 'and then it can be dragged, once', (await hole()).tg);
  await end(t);
}, async () => {
  // ---------- 3. the GPS
  let t = await start({ pins: true, post: true, geo: null }), p = t.page; await t.ctx.addInitScript(GPS_STUB); await t.open(); await p.evaluate(() => localStorage.setItem('strokeLedger.gps', '1')); await begin(t);
  const send = (ll, acc = 4) => p.evaluate(([ll, a]) => __gps.send(ll, 0, a), [ll, acc]), fcb = async () => (await t.text('#fcb')).replace(/\s+/g, ' '), ball = await at(p, C1[0], 150);
  await send(ball); await p.click('#dock button[data-act=dkMark]'); await wait(300); const d = await p.inputValue('#pad-d'), spot = await at(p, C1[0], 250, 20); await t.tapMap(spot);
  t.ok(d === '150' && await p.inputValue('#pad-d') === '150' && /marked by GPS/.test(await t.text('#dockMsg')), 'a stray touch on the photo does not move a ball marked by GPS, and says why', [d, await p.inputValue('#pad-d'), await t.text('#dockMsg')]);
  await p.click('#dock button[data-act=dkClear]'); t.ok(await p.inputValue('#pad-d') === '' && await p.locator('#dock button[data-act=dkMark]').count() === 1, 'Remove pin is in the bar, and Mark ball here comes back');
  await t.tapMap(spot); t.ok(+await p.inputValue('#pad-d') > 240, 'then a tap on the photo marks the ball', await p.inputValue('#pad-d')); await p.click('#dock button[data-act=dkClear]');
  // it goes quiet: no position and no error
  await send(ball); const asks = await p.evaluate(() => __gps.asks()); await p.evaluate(() => { __gps.remember(null); SLMap.gps.fix.t = Date.now() - 11000; }); await wait(4300); const old = await fcb();
  t.ok(/from you, 10 s ago/.test(old), 'a GPS that goes quiet: the number says how old it is, by itself', old);
  await p.evaluate(() => { SLMap.gps.fix.t = Date.now() - 21000; }); await wait(4300); t.ok(/from the tee ?finding you/.test(await fcb()) && await p.evaluate(() => __gps.asks()) > asks, 'after 20 seconds it no longer claims to be from you, and the GPS is started again', [await fcb(), asks, await p.evaluate(() => __gps.asks())]);
  // planning at home
  await p.click('button[data-act=closeRound]'); await p.click('#tabs button[data-view=courses]'); await p.click('button[data-act=gpOpen][data-n="1"]'); await t.mapReady(); await wait(200); t.ok(await p.evaluate(() => __gps.n()) === 0, 'the game plan does not run the GPS', await p.evaluate(() => __gps.n()));
  // a course in a region with a coarser photo
  t.state.maxPhoto = 18; const max0 = await p.evaluate(() => SLMap.photo.max); await p.evaluate(g => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); const c = d.courses.list.find(x => /Links/.test(x.name)), dy = 0.0, sh = q => [+(q[0] - dy).toFixed(6), +(q[1] + 1.05).toFixed(6)]; c.holes[0].geo = { t: sh(g.t), g: g.g.map(sh), u: 1 }; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); window.dispatchEvent(new StorageEvent('storage', { key: 'strokeLedger.v1', newValue: JSON.stringify(d) })); }, C1[0]); await wait(300);
  await p.click('button[data-act=gpClose]'); await p.locator('#view button[data-act=course]').filter({ hasText: 'Links' }).click(); await p.click('button[data-act=gpOpen][data-n="1"]'); await wait(2500);
  t.ok(max0 === 19 && await p.evaluate(() => SLMap.photo.max) === 18, 'on a course somewhere else the sharpest level of the photo is asked again', [max0, await p.evaluate(() => SLMap.photo.max)]);
  await end(t);
}, async () => {
  // ---------- 4. finishing a hole, and taking a shot back
  let t = await start({ pins: true, post: true, geo: null }), p = t.page; await begin(t); const h = async i => (await real(t))[0].holes[i], save = 'form[data-sub=addShot] button[type=submit]';
  await p.click('button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '150'); await p.click(save); await p.click('button[data-act=padLie][data-v=grn]'); await p.fill('#pad-d', '20'); await p.click(save);
  await p.fill('#pad-d', '3'); await p.click('form.pad button[data-act=holed]'); t.ok(/Which one went in\?/.test(await t.text('#askHoled')) && !(await h(0)).done, 'Holed it with 3 feet in the box asks which putt went in', await t.text('#askHoled'));
  await p.click('button[data-act=holedNext]'); const a = await h(0); t.ok(a.done && a.shots.length === 4 && a.shots[3].d === 3, 'the next one: two putts, the second from 3 feet', a.shots);
  await p.click('.strip button[data-i="1"]'); await p.click('button[data-act=padClub][data-v="4H"]'); await p.click('button[data-act=padLie][data-v=snd]'); await p.fill('#pad-d', '25'); await p.click('button[data-act=padMiss][data-v=R]'); await p.click(save); await p.click('button[data-act=undoShot]');
  const pad = await p.evaluate(() => { const on = a => [...document.querySelectorAll(`form.pad button[data-act=${a}][aria-pressed=true]`)].map(b => b.dataset.v).join(); return [on('padClub'), on('padLie'), document.querySelector('#pad-d').value, on('padMiss')].join(' '); });
  t.ok(pad === '4H snd 25 R' && !(await h(1)).shots.length, 'Undo gives the shot back with everything that was entered', pad);
  await p.click(save); await p.click('.shots .shot-main'); await p.fill('#ed-d', '28'); await p.click('button[data-act=edLie][data-v=rgh]'); await wait(200); const b = await h(1); t.ok(b.next.d === 28 && b.next.lie === 'rgh', 'the first tap after typing a number counts', b.next);
  // one entry per hole: a forgotten hole filled in later leads back to the one being played
  await p.click('.strip button[data-i="8"]'); await p.click('form.pad button[data-act=holed]'); t.ok(await p.locator('#view .holed button[data-act=hole]').innerText() === 'Hole 2 ›', 'after the last hole the round goes on with the first one that has no score', await p.locator('#view .holed').innerText());
  await p.click('#view .holed button[data-act=finishRound]'); await p.click('#view .holed button[data-act=finishRound]'); await p.locator('.rcard').filter({ hasNotText: 'Example' }).first().click(); t.ok((await real(t))[0].over === 1 && /Hole 2 ›|Next hole ›/.test(await t.text('#dock')) || await p.locator('button[data-act=playOn]').count() === 1, 'a round finished by mistake offers a way back', await t.text('#dock'));
  await p.click('button[data-act=playOn]'); t.ok(!(await real(t))[0].over, 'and goes on, without advice again');
  // a number typed over the one the GPS put in, and what the bar says of a shot that was taken back
  await p.click('.strip button[data-i="3"]'); await t.mapReady(); await t.tapMap(await at(p, C1[3], 152)); await p.click('#pad-d'); await wait(60); await p.keyboard.type('148'); t.ok(await p.inputValue('#pad-d') === '148', 'touching the box and typing takes the place of the number in it', await p.inputValue('#pad-d'));
  await p.click('button[data-act=padPen][data-v="1"]'); t.ok(/\+1 penalty/.test(await t.text('#dockMsg')), 'the bar says that a penalty is noted on this shot', await t.text('#dockMsg'));
  await end(t);
}, async () => {
  // ---------- 5. what the phone does without saying
  for (const how of ['throws', 'comes back empty']) {
    let t = await start({ geo: null }), p = t.page; await begin(t); await p.fill('#pad-d', '150'); await p.click('button[data-act=padLie][data-v=fwy]'); await p.click('form[data-sub=addShot] button[type=submit]');
    await p.addInitScript(how => { const get = Storage.prototype.getItem; let n = 0; Storage.prototype.getItem = function (k) { if (k === 'strokeLedger.v1' && n++ === 0 && !sessionStorage.getItem('calm')) { if (how === 'throws') throw new DOMException('x', 'SecurityError'); return null; } return get.call(this, k); }; }, how);
    await p.reload(); await p.waitForSelector('#tabs button'); t.ok((await real(t)).length === 1 && (await real(t))[0].holes[0].shots.length === 1, `the first read of the saved rounds ${how}: they are still there`, (await real(t)).length);
    if (how === 'throws') {          // and when it goes on failing
      await p.addInitScript(() => { const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { if (k === 'strokeLedger.v1' && !sessionStorage.getItem('calm')) return null; return get.call(this, k); }; });
      await p.reload(); await p.waitForSelector('#tabs button'); t.ok(/Your rounds did not load/.test(await t.text('#unread')), 'a phone that does not hand them over at all: the app says so instead of starting afresh');
      await p.click('#tabs button[data-view=rounds]'); await p.click('form[data-sub=newRound] button[type=submit]'); await p.evaluate(() => sessionStorage.setItem('calm', '1')); t.ok((await real(t)).length === 1 && (await real(t))[0].holes[0].shots.length === 1, 'and writes nothing over them', (await real(t)).length);
      await p.click('#unread button[data-act=newer]'); await p.waitForSelector('#tabs button'); await wait(300); t.ok(await p.locator('#unread').count() === 0 && (await real(t)).length === 1, 'Try again brings them back');
    }
    await end(t);
  }
  let t = await start({ pins: true, geo: null }), p = t.page; await begin(t); await p.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'strokeLedger.v1') throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); }; });
  await p.click('button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '150'); await p.click('form[data-sub=addShot] button[type=submit]'); await p.evaluate(() => scrollTo(0, 500)); await wait(200);
  const r = await p.evaluate(() => { const q = document.querySelector('#notSaved').getBoundingClientRect(); return [Math.round(q.top), Math.round(q.bottom), scrollY]; }); t.ok(r[0] >= 0 && r[0] < 60 && r[2] > 200, 'a phone that stops saving: the warning stays in view while shots are entered', r);
  await p.goto(t.base + '#guide'); await p.reload(); await p.click('button[data-act=practiceOn]'); await p.goto(t.base + '#rounds'); await p.reload(); await p.waitForSelector('#tabs button');
  t.ok(/Practice mode has ended/.test(await t.text('#pracEnd')), 'practice mode ended because the app was closed: it says so once'); await p.click('button[data-act=pracOk]'); await p.reload(); await p.waitForSelector('#tabs button'); t.ok(await p.locator('#pracEnd').count() === 0, 'and only once');
  await end(t);
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
