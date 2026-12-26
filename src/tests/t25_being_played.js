/* A round that is not known as the one being played: set up the evening before, dated by hand, finished by mistake. And positions that get better slowly. */
const { start, ROOT, GPS_STUB } = require('./harness');
const fs = require('fs'), path = require('path');
const C1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes, SEED = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'seed.json'), 'utf8')), LS = 'strokeLedger.v1', wait = ms => new Promise(r => setTimeout(r, ms));
const day = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const C = SEED.courses.list.find(c => c.id === 'sdcc-caobas'), nine = () => { const t = C.tees.find(q => q.name === C.defaultTee); return C.holes.map((h, i) => ({ cid:C.id, n:i + 1, par:h.par, yards:t.yards[i], shots:[], done:false })); };
const round = (id, n, x = {}) => Object.assign({ id, date:day(n), createdAt:Date.now() - n * 864e5, updatedAt:Date.now() - n * 864e5, notes:'', post:true, segs:[{ courseId:C.id, name:C.name, tee:C.defaultTee }], holes:nine() }, x);
async function boot(o = {}) {
  const t = await start({ pins:true, post:true, geo:null, fast:true }), p = t.page; if (o.stub) await t.ctx.addInitScript(GPS_STUB); t.state.files = { 'vendor/maplibre-gl.js':'/* these checks need no drawing */' };
  await p.addInitScript(gps => { try { ['hint', 'bagHint'].concat(gps ? ['gps'] : []).forEach(k => localStorage.setItem('strokeLedger.' + k, '1')); } catch (e) { /* none */ } }, !!o.stub); await t.open(); await t.data();
  t.txt = async s => (await p.locator(s).count()) ? (await p.locator(s).first().innerText()).replace(/\s+/g, ' ').trim() : ''; t.R = async id => (await t.data()).rounds[id]; t.tap = async s => { await p.locator(s).first().click(); await wait(460); };
  t.load = async (rs, here) => { await p.evaluate(([rs, here, LS]) => { const d = JSON.parse(localStorage.getItem(LS)); d.rounds = {}; rs.forEach(r => { d.rounds[r.id] = r; }); d.dirty = { s:false, c:false, r:{} }; localStorage.setItem(LS, JSON.stringify(d)); if (here) localStorage.setItem('strokeLedger.here', JSON.stringify(here)); else localStorage.removeItem('strokeLedger.here'); }, [rs, here || null, LS]); await p.reload(); await p.waitForSelector('#tabs button'); await wait(150); };
  t.save = async (lie, d) => { await t.tap(`form.pad button[data-act=padLie][data-v=${lie}]`); await p.fill('#pad-d', String(d)); await t.tap('form[data-sub=addShot] button[type=submit]'); };
  t.advice = async () => [await p.locator('.aimb').count(), await t.txt('#clubSugg')]; return t;
}
let fails = 0; const end = async t => { await t.end(); fails += t.fails; };

const PARTS = [async () => {
  // ---------- 1. set up the evening before
  const t = await boot(), p = t.page; let x;
  // left on the screen over night: the clock of the page goes on by a day while the phone sleeps
  await t.tap('form[data-sub=newRound] button[type=submit]'); const id = Object.values((await t.data()).rounds).find(r => !r.example).id, eve = (await t.R(id)).date;
  await p.evaluate(() => { const now = Date.now.bind(Date), D = Date, off = 14 * 36e5 + (24 - new Date().getHours()) * 36e5; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(now() + off); } static now() { return now() + off; } }; window.dispatchEvent(new Event('focus')); }); await wait(200);
  x = [await t.txt('#redated'), await t.advice(), (await t.R(id)).date]; await t.save('fwy', 150); x.push(await t.advice()); t.ok(x[2] > eve && /nothing logged/.test(x[0]) && !x[1][0] && !x[3][0] && !x[3][1], 'a round set up in the evening and left on the screen: in the morning it has that day\'s date, says so, and gives no advice', x);
  // looked at on the day after, played on the day after that
  await t.load([round('two', 2, { date:day(1), was:day(2) })]); await t.tap('.rcard[data-id=two]'); x = [(await t.R('two')).date, await t.advice(), await t.txt('#redated')]; await t.save('fwy', 150); x.push(await t.advice()); t.ok(x[0] === day(0) && !x[1][0] && !x[3][0] && !x[3][1], 'nor when it was looked at on a day in between', x);
  // the golfer says the day
  await t.load([round('y', 1)]); await t.tap('.rcard[data-id=y]'); await t.tap('button[data-act=dateBack]'); await t.tap('button[data-act=closeRound]'); await t.tap('.rcard[data-id=y]'); await t.save('fwy', 150); x = await t.R('y'); t.ok(x.date === day(1) && x.holes[0].shots.length === 1, 'the day the golfer gave stays, also when the round is opened again', x.date);
  await end(t);
}, async () => {
  // ---------- 2. finished, and then put right or played on
  let t = await boot(), p = t.page, x; const done = i => ({ card:{ s:5, p:2, t:3, pen:'', fp:20 }, done:true, ok:1 }), r = round('e', 0, { log:'hole', over:1 }); r.holes = r.holes.map((h, i) => i < 2 ? Object.assign(h, done()) : h);
  await t.load([r]); await t.tap('.rcard[data-id=e]'); await t.tap('.strip button[data-i="0"]'); await t.tap('#quick button[data-act=qP][data-v="3"]'); x = await t.R('e'); t.ok(x.over === 1 && x.holes[0].card.p === 3, 'one entry: an answer put right leaves a finished round finished', [x.over, x.holes[0].card]);
  await t.tap('.strip button[data-i="2"]'); await t.tap('#quick button[data-act=qS][data-v="4"]'); x = await t.R('e'); t.ok(!x.over && x.holes[2].card.s === 4, 'a score on a hole that had none takes it up again', [x.over, x.holes[2].card]);
  await t.load([round('s', 0, { over:1 })]); await t.tap('.rcard[data-id=s]'); await t.tap('form.pad button[data-act=padLie][data-v=rgh]'); await p.fill('#pad-d', '45'); await p.locator('#pad-d').blur(); await wait(460); await t.tap('form.pad button[data-act=padClub][data-v="PW"]'); await t.tap('button[data-act=playOn]');
  x = [await p.inputValue('#pad-d'), await t.txt('form.pad button[data-act=padLie][aria-pressed=true]'), await t.txt('form.pad button[data-act=padClub][aria-pressed=true]')]; t.ok(x.join() === '45,Rough,PW', 'I am still playing it: the shot half entered stays', x);
  const s2 = round('g', 0, { over:1 }); s2.holes[0].shots = [{ lie:'tee', d:391, c:'D' }]; s2.holes[0].next = { lie:'fwy', d:150 }; await t.load([s2]); await t.tap('.rcard[data-id=g]'); await t.tap('.strip button[data-i="0"]'); const sug = await t.txt('#clubSugg'); await t.tap('form.pad button[data-act=padLie][data-v=grn]'); await t.tap('.strip button[data-i="5"]'); await t.save('fwy', 150); await t.tap('.strip button[data-i="0"]');
  x = [sug, await t.txt('#clubSugg'), await t.txt('form.pad button[data-act=padClub][aria-pressed=true]')]; t.ok(/Suggested/i.test(x[0]) && !x[1] && !x[2], 'played on after a mistaken finish: a club the app had picked is gone, and not called your plan', x); await end(t);
}, async () => {
  // ---------- 3. a position that gets better slowly, and a wait that was left behind
  const t = await boot({ stub:true }), p = t.page; let x; const tee = (cut, side = 0) => p.evaluate(([g, cut, side]) => { const c = SLMap.centroid(g.g), b = SLMap.bearing(c, g.t), d = SLMap.dist(c, g.t); return SLMap.r6(SLMap.dest(SLMap.dest(c, b, d - cut), b + 90, side)); }, [C1[0], cut, side]), fix = (ll, acc) => p.evaluate(([ll, a]) => __gps.send(ll, 0, a), [ll, acc]);
  await t.tap('form[data-sub=newRound] button[type=submit]'); await p.evaluate(() => { SLMap.gps.fix = null; }); await p.locator('button[data-act=markTee]').click(); await wait(100); for (const [cut, acc] of [[11, 15], [8, 14], [6, 13], [4, 12], [2, 11], [0, 10], [0, 9.5]]) { await fix(await tee(cut), acc); await wait(950); } await wait(700);
  x = await p.evaluate(LS => Object.values(JSON.parse(localStorage.getItem(LS)).rounds).find(r => !r.example).holes[0].tg, LS); const off = await p.evaluate(([a, b]) => a ? SLMap.dist(a, b) : 99, [x, await tee(0)]), said = await t.txt('#markMsg'); t.ok(off < 3 && !/seconds old/.test(said), 'the GPS gets better step by step: the newest position is the tee, and it is not called old', [off, said]);
  await t.tap('.strip button[data-i="1"]'); await p.evaluate(() => { SLMap.gps.fix = null; __gps.remember(null); }); await p.locator('button[data-act=markTee]').click(); await wait(100); await p.locator('.strip button[data-i="2"]').click(); await wait(200); await fix(await tee(0), 25); await wait(700); x = await t.txt('#dockMsg'); t.ok(!/still rough/.test(x), 'gone on to the next hole meanwhile: nothing is said there about a wait', x); await end(t);
}, async () => {
  // ---------- 4. a backup put in place of rounds that had not loaded, while the phone finds them again
  const t = await boot(), p = t.page; await t.load([round('f1', 20), round('f2', 21)]); const file = await p.evaluate(LS => { const d = JSON.parse(localStorage.getItem(LS)), seed = JSON.parse(document.getElementById('seed').textContent); return JSON.stringify({ app:'stroke-ledger', v:1, settings:d.settings, courses:d.courses, rounds:Object.assign({}, seed.rounds, d.rounds) }); }, LS);
  await t.load([round('h1', 5), round('h2', 6), round('h3', 7)]); await p.evaluate(() => localStorage.setItem('strokeLedger.has', '1')); await p.addInitScript(() => { const t0 = performance.now(), get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return performance.now() - t0 < 500 && k === 'strokeLedger.v1' ? null : get.call(this, k); }; }); await p.reload(); await p.waitForSelector('#unread'); await wait(700);
  await p.click('#setupBtn'); await p.fill('#backup', file); await wait(460); await p.click('button[data-act=ask][data-v=restore]'); await wait(460); await p.click('button[data-act=restore]'); await wait(300); const ids = Object.values((await t.data()).rounds).filter(r => !r.example).map(r => r.id).sort().join(); t.ok(ids === 'f1,f2', 'Replace everything puts the backup in place, also when the phone hands its own rounds over at that moment', ids); await end(t);
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
