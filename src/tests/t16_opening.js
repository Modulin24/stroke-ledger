/* Opening the app on a course: a signal that hangs, none at all, a host that answers with an error page; a new version arriving, also half published;
   and coming back to the hole, with what was half filled in, after the phone threw the app out of memory. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const read = f => fs.readFileSync(path.join(ROOT, f));
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const quiet = p => p.evaluate(() => { localStorage.setItem('strokeLedger.hint', '1'); localStorage.setItem('strokeLedger.bagHint', '1'); });
const ready = async t => { await t.page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }); await t.page.waitForFunction(async () => { const k = (await caches.keys()).filter(x => x.startsWith('stroke-ledger-')); return k.length === 1 && (await (await caches.open(k[0])).keys()).length > 15; }, null, { timeout: 15000 }); };
const real = async t => Object.values((await t.data()).rounds).filter(r => !r.example);
const holeOn = async p => await p.locator('.holehead h2').count() ? (await p.locator('.holehead h2').innerText()).trim().toUpperCase() : 'LIST';
let fails = 0;
const PARTS = [async () => {
  // ---------- 1. the signal
  let t = await start({ pins: true, post: true, geo: null }), p = t.page;
  await t.open(); await quiet(p); await p.reload(); await ready(t);
  const opens = async () => { const t0 = Date.now(); await p.goto(t.base, { waitUntil: 'commit', timeout: 20000 }); await p.waitForSelector('#tabs button', { timeout: 20000 }); await p.waitForFunction(() => typeof SLMap === 'object', null, { timeout: 5000 }); return Date.now() - t0; };
  for (const [site, what] of [['hang', 'bars on the phone but nothing comes back'], ['down', 'no signal'], ['error', 'the host answers with an error page']]) {
    t.state.site = site; let ms = 0; try { ms = await opens(); } catch (e) { ms = 99999; }
    t.ok(ms < 3000 && /New round/i.test(await t.text('#view')), `${what}: the app opens from the phone, without waiting`, ms);
    t.state.site = 'ok'; t.unstick();
  }
  t.state.asked.length = 0; await opens(); await p.waitForTimeout(700);
  t.ok(!t.state.asked.some(f => /index\.html|maplibre/.test(f)) && t.state.asked.includes('config.js'), 'with a good signal nothing is downloaded again but the small settings file, behind the scenes', t.state.asked);

  // ---------- 2. back to the hole
  await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady();
  await p.click('.strip button[data-i="4"]'); await t.mapReady();
  const spot = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), 140)); }, geo[4]);
  await t.tapMap(spot); await p.click('button[data-act=padLie][data-v=rgh]'); await p.click('button[data-act=padClub][data-v="3W"]');
  const d5 = await p.inputValue('#pad-d'); t.ok(Math.abs(d5 - 140) <= 1, 'hole 5: a pin dropped 140 yards out, in the rough, with the 3-wood; not saved yet', await p.inputValue('#pad-d'));
  await p.reload(); await p.waitForSelector('#tabs button');
  const pad = () => p.evaluate(() => { const on = a => [...document.querySelectorAll(`form.pad button[data-act=${a}][aria-pressed=true]`)].map(b => b.dataset.v).join(); return { d: (document.querySelector('#pad-d') || {}).value, lie: on('padLie'), club: on('padClub'), pin: !!document.querySelector('button[data-act=clearBall]') }; });
  let v = await pad();
  t.ok(await holeOn(p) === 'HOLE 5' && v.d === d5 && v.lie === 'rgh' && v.club === '3W' && v.pin, 'thrown out of memory: the app opens on hole 5 with the pin, the lie and the club as they were', [await holeOn(p), v]);
  await t.mapReady(); t.ok(await p.locator('.mk-ball').count() === 1, 'and the pin is on the photo');
  await p.fill('#pad-d', '137'); await p.reload(); await p.waitForSelector('#tabs button');
  t.ok((await pad()).d === '137', 'a distance being typed is kept too, without leaving the box', (await pad()).d);
  await p.click('.strip button[data-i="5"]'); await p.click('.strip button[data-i="4"]');
  t.ok((await pad()).d === '137' && (await pad()).lie === 'rgh', 'a look at the next hole and back: the half-filled shot is still there', await pad());
  await p.click('form[data-sub=addShot] button[type=submit]');
  let h = (await real(t))[0].holes[4];
  t.ok(h.shots.length === 1 && h.shots[0].c === '3W' && h.next.d === 137 && h.next.lie === 'rgh' && (await pad()).d === '', 'saved once, and the next shot starts empty', [h, await pad()]);
  await p.click('button[data-act=undoShot]'); v = await pad(); t.ok(v.d === '137' && v.lie === 'rgh' && v.club === '3W' && v.pin && (await real(t))[0].holes[4].shots.length === 0, 'undone: the shot is back in its pad, with everything that was entered, to be corrected', v);

  // ---------- 3. the list, on purpose
  await p.fill('#pad-d', '99'); await p.click('button[data-act=closeRound]');
  t.ok(/Hole 5/.test(await t.text('#resume')) && await p.locator('#resume .btn').count() === 1, 'back on the list, the round being played is one tap away at the top', await t.text('#resume'));
  await p.reload(); await p.waitForSelector('#tabs button');
  t.ok(await holeOn(p) === 'LIST' && await p.locator('#resume').count() === 1, 'a golfer who went to the list finds the list again');
  await p.click('#resume .btn');
  t.ok(await holeOn(p) === 'HOLE 5' && (await pad()).d === '99', 'Continue goes to hole 5, not hole 1, and what was typed is there', [await holeOn(p), await pad()]);
  // started on the back: the round goes on after the hole played last
  await p.click('.strip button[data-i="6"]'); await p.click('button[data-act=holed]'); await p.click('button[data-act=closeRound]');
  t.ok(/Hole 8/.test(await t.text('#resume')), 'after hole 7 comes hole 8, although holes 1 to 6 are open', await t.text('#resume'));
  await p.click('#resume .btn'); t.ok(await holeOn(p) === 'HOLE 8', 'and that is where it opens', await holeOn(p));

  // ---------- 4. what must not come back
  await p.click('button[data-act=closeRound]'); await p.click('#tabs button[data-view=guide]'); await p.click('button[data-act=practiceOn]'); await p.click('#tabs button[data-view=rounds]');
  await p.click('form[data-sub=newRound] button[type=submit]'); await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#tabs button[data-view=rounds]');
  t.ok(await holeOn(p) === 'LIST' && (await real(t)).length === 1 && /Hole 8/.test(await t.text('#resume')), 'a practice round is gone after a reload, and does not take the place of the real one');
  await p.click('#resume .btn');
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); Object.values(d.rounds).filter(r => !r.example).forEach(r => { r.date = '2026-01-02'; }); localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); const h = JSON.parse(localStorage.getItem('strokeLedger.here')); h.at = Date.now() - 4 * 36e5; localStorage.setItem('strokeLedger.here', JSON.stringify(h)); });
  await p.evaluate(() => { window.addEventListener('pagehide', e => e.stopImmediatePropagation(), true); }); const here = await p.evaluate(() => localStorage.getItem('strokeLedger.here')), all = await p.evaluate(() => localStorage.getItem('strokeLedger.v1'));
  await t.ctx.addInitScript(([a, b]) => { if (sessionStorage.getItem('once')) return; sessionStorage.setItem('once', '1'); localStorage.setItem('strokeLedger.here', a); localStorage.setItem('strokeLedger.v1', b); }, [here, all]);
  await p.reload(); await p.waitForSelector('#tabs button');
  t.ok(await holeOn(p) === 'LIST', 'a round of another day, left alone for hours, does not open by itself', await holeOn(p));
  for (const bad of ['{', '{"r":"__proto__","h":3}', '{"r":"nope","h":-4,"pads":7}', '[]', '{"r":' + JSON.stringify((await real(t))[0].id) + ',"h":99}']) {
    await p.evaluate(b => { localStorage.setItem('strokeLedger.here', b); }, bad); await p.reload(); await p.waitForSelector('#tabs button');
  }
  t.ok(await p.locator('form[data-sub=newRound]').count() === 1, 'a damaged note of where you were is ignored');
  await t.end(); fails += t.fails;
}, async () => {
  // ---------- 5. a new version
  let t = await start({ pins: true, post: true, geo: null }), p = t.page;
  await t.open(); await quiet(p); await p.reload(); await ready(t);
  const sha = b => crypto.createHash('sha256').update(b).digest('hex'), oldPage = read('index.html'), oldSw = read('sw.js').toString();
  const version = n => { const page = Buffer.from(oldPage.toString().replace('<title>Stroke Ledger</title>', `<title>Stroke Ledger ${n}</title>`)); return { page, sw: oldSw.replace(/const V = '[^']+'/, `const V = 'stroke-ledger-test${n}'`).replace(sha(oldPage), sha(page)) }; };
  t.ok(oldSw.includes(sha(oldPage)), 'the service worker knows the page it was built with');
  const title = () => p.title(), shows = async (want, ms = 12000) => { try { await p.waitForFunction(w => document.title === w, want, { timeout: ms }); return true; } catch (e) { return false; } };
  const v2 = version(2);
  // half published: the new service worker is out, the page is still the old one
  t.state.files = { 'sw.js': v2.sw }; t.state.asked.length = 0; await p.goto(t.base); await p.waitForSelector('#tabs button');
  for (let i = 0; i < 100 && !(t.state.asked.includes('sw.js') && t.state.asked.includes('fonts/barlow-condensed-latin-700-normal.woff2')); i++) await p.waitForTimeout(100);          // the whole of the new version has been asked for
  const halves = () => p.evaluate(async () => (await caches.keys()).filter(k => /test2/.test(k)).length); let left2 = 1; for (let i = 0; i < 60 && left2; i++) { await p.waitForTimeout(150); left2 = await halves(); }
  t.ok(await title() === 'Stroke Ledger' && left2 === 0 && t.state.asked.includes('index.html'), 'a half-published update is not taken: the app stays on the version it has', [await title(), left2]);
  t.state.files = { 'sw.js': v2.sw, 'index.html': v2.page }; await p.goto(t.base); await p.waitForSelector('#tabs button');
  t.ok(await shows('Stroke Ledger 2'), 'once it is complete the app opens the new version by itself, if nothing has been touched yet', await title());
  await ready(t);
  // in the middle of a round nothing moves
  await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady(); await p.fill('#pad-d', '88');
  const v3 = version(3); t.state.files = { 'sw.js': v3.sw, 'index.html': v3.page };
  await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForFunction(async () => (await caches.keys()).some(k => /test3/.test(k)), null, { timeout: 12000 }); await p.waitForTimeout(800);
  t.ok(await title() === 'Stroke Ledger 2' && await holeOn(p) === 'HOLE 1' && await p.inputValue('#pad-d') === '88', 'an update that arrives during a round changes nothing on the screen', [await title(), await holeOn(p)]);
  await p.click('button[data-act=closeRound]');
  t.ok(/new version of the app is ready/i.test(await t.text('#newer')), 'the list offers it', await p.locator('#newer').count());
  await p.click('button[data-act=newer]');
  t.ok(await shows('Stroke Ledger 3') && (await real(t)).length === 1 && await p.locator('#resume').count() === 1, 'one tap opens it, with the round as it was', await title());
  await p.click('#resume .btn'); t.ok(await p.inputValue('#pad-d') === '88', 'down to the distance that was being typed', await p.inputValue('#pad-d'));
  await t.end(); fails += t.fails;
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
