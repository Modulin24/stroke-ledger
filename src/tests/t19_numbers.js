/* Numbers that were wrong or got lost: stats for one nine, greens on holes with no putt count, a round given up, water across the line, the yards a hole plays today,
   a plan saved after the drives it was measured by, a corrected lie, a card corrected during the round, and two copies of the data brought together. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const GEO = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses, C1 = GEO['sdcc-caobas'].holes;
const day = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const real = async t => Object.values((await t.data()).rounds).filter(r => !r.example);
/** A phone with these rounds on it, open on the list. */
async function app(rounds, opt = {}, change) {
  const t = await start(Object.assign({ pins: true, geo: null }, opt)), p = t.page; await t.open();
  await p.evaluate(([rs, fn]) => {
    ['hint', 'bagHint'].forEach(k => localStorage.setItem('strokeLedger.' + k, '1')); const d = JSON.parse(localStorage.getItem('strokeLedger.v1')), hole = (cid, n) => { const c = d.courses.list.find(x => x.id === cid); return { cid, n, par: c.holes[n - 1].par, yards: c.tees.find(q => q.name === c.defaultTee).yards[n - 1], shots: [], done: false }; };
    rs.forEach(r => { const holes = r.holes.map(([cid, n, x]) => Object.assign(hole(cid, n), typeof x === 'number' ? {} : x)); r.holes.forEach(([, , x], i) => { if (typeof x === 'number') { holes[i].card = { s: holes[i].par + x, p: 2, t: 3, pen: '', fp: 20 }; holes[i].done = true; holes[i].ok = 1; } });
      d.rounds[r.id] = Object.assign({ createdAt: Date.parse(r.date), updatedAt: Date.parse(r.date), notes: '', post: true }, r, { holes, segs: [...new Set(holes.map(h => h.cid))].map(cid => { const c = d.courses.list.find(x => x.id === cid); return { courseId: cid, name: c.name, tee: c.defaultTee }; }) }); });
    if (fn) new Function('d', fn)(d); localStorage.setItem('strokeLedger.v1', JSON.stringify(d));
  }, [rounds, change || '']);
  await p.reload(); await t.list(); return t;
}
const nine = (cid, x) => Array.from({ length: 9 }, (_, i) => [cid, i + 1, x]);
let fails = 0; const end = async t => { await t.end(); fails += t.fails; };
const PARTS = [async () => {
  // ---------- 1. Stats
  const rs = [1, 2, 3].map(i => ({ id: 'r' + i, date: day(20 + i), log: 'hole', holes: nine('sdcc-caobas', 0).concat(nine('sdcc-pinos', 2)) }));
  rs.push({ id: 'given-up', date: day(2), log: 'hole', holes: [['sdcc-caobas', 1, 4]] });
  rs.push({ id: 'blank', date: day(1), log: 'hole', holes: [1, 2, 3, 4, 5].map(n => ['sdcc-robles', n, 0]).concat([6, 7, 8].map(n => ['sdcc-robles', n, { card: { s: 5, p: null, t: 3, pen: '' }, done: true }])) });
  const t = await app(rs), p = t.page, kv = l => p.evaluate(l => { const s = [...document.querySelectorAll('.kv div')].find(d => d.querySelector('span') && d.querySelector('span').textContent.trim() === l); return s && s.querySelector('b').textContent.trim(); }, l);
  await p.click('#tabs button[data-view=stats]'); await p.click('button[data-act=statRange][data-v=all]');
  const by = {}; for (const c of ['sdcc-caobas', 'sdcc-pinos']) { await p.selectOption('#view select[data-ch=statCourse]', c); by[c] = [await kv('To par per 18'), (await t.text('#view')).match(/over (\d+) rounds? and (\d+) holes/)]; }
  t.ok(by['sdcc-pinos'][0] === '+36.0' && by['sdcc-pinos'][1][2] === '27' && by['sdcc-caobas'][1][2] === '28' && +by['sdcc-caobas'][0] < 4, 'Stats for one nine counts only the holes played on it', by);
  await p.selectOption('#view select[data-ch=statCourse]', 'all');
  t.ok(/1 with fewer than 5 holes is left out here/.test(await t.text('#view')), 'a round given up after a hole does not set the scale of the chart, and the page says so');
  await p.click('#tabs button[data-view=rounds]'); await t.list(); await p.click('.rcard[data-id=blank]'); const greens = (await kv('Greens in regulation')).replace(/\s/g, '');
  t.ok(greens === '5/5', 'greens hit counts the holes whose putts are known', greens);
  await end(t);
}, async () => {
  // ---------- 2. what lies ahead
  const t = await app([{ id: 'x', date: day(0), log: 'shot', holes: nine('sdcc-caobas', { shots: [], done: false }) }], { post: true, geo: { latitude: C1[0].t[0], longitude: C1[0].t[1], accuracy: 4 } }), p = t.page;
  // boxes along the line from the tee to the green: yards from the green back to the tee, and yards right of the line
  const box = (a, b, l, r) => p.evaluate(([g, a, b, l, r]) => { const c = SLMap.centroid(g.g), back = SLMap.bearing(c, g.t), at = (y, x) => SLMap.r6(SLMap.dest(SLMap.dest(c, back, y), back - 90, x)); return [at(a, l), at(b, l), at(b, r), at(a, r)]; }, [C1[0], a, b, l, r]);
  const haz = async list => { const h = []; for (const [k, ...b] of list) h.push({ k, p: await box(...b) }); await p.evaluate(h => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); const x = d.courses.list.find(c => c.id === 'sdcc-caobas').holes[0]; x.geo = Object.assign({}, x.geo, { h, u: 1 }); localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); localStorage.setItem('strokeLedger.gps', '1'); }, h); await p.reload(); await t.list(); await p.click('.rcard[data-id=x]'); await t.mapReady(); };
  const from = async y => { const ll = await p.evaluate(([g, y]) => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), y)); }, [C1[0], y]); await t.geo(ll); await p.waitForTimeout(1300); return t.text('#hazLine'); };
  await haz([['w', 20, 50, -10, 60]]); let s = await from(150);
  t.ok(/^Water ahead (100|99|101)–(130|129|131)$/.test(s), 'water that crosses the line to the green is ahead, though its middle is right of it', s);
  await haz([['w', 5, 370, -60, -25], ['o', -10, 380, 30, 230]]); const seen = []; for (const y of [230, 120]) seen.push(await from(y));
  t.ok(seen.every(q => /Water left/.test(q) && /OB right/.test(q)), 'a lake and a boundary beside you stay listed for as long as they are ahead', seen);
  await haz([['w', 60, 150, -60, -20], ['w', -45, 60, -60, 40]]); s = await from(120); t.ok(/Water/.test(s), 'water beside the green that wraps round behind it is not lost', s);
  const tall = await p.evaluate(() => document.querySelector('#hazLine').getBoundingClientRect().height); t.ok(tall <= 24, 'on one line: the photo and the buttons under it do not move', tall);
  await end(t);
}, async () => {
  // ---------- 3. what the hole plays today
  const t = await app([{ id: 'x', date: day(0), log: 'shot', holes: nine('sdcc-caobas', { shots: [], done: false }) }], { post: true }), p = t.page, plays = () => p.inputValue('#pad-d0');
  await p.click('.rcard[data-id=x]'); await t.mapReady(); await p.click('.strip button[data-i="1"]'); await t.mapReady();
  const up = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), 147)); }, C1[1]); await t.dragMarker('.mk-tee', up);
  t.ok(await plays() === '147' && /147 yds today/.test(await t.text('.holehead')), 'par 3 of 188 yards from a forward tee: 147 today, in the box and in the title', [await plays(), await t.text('.holehead')]);
  await p.click('.strip button[data-i="2"]'); await p.click('.strip button[data-i="1"]'); const a = await plays(); await p.reload(); await p.waitForSelector('#tabs button'); await t.mapReady(); const b = await plays();
  t.ok(a === '147' && b === '147', 'still 147 after a look at another hole, and after the phone has thrown the app out', [a, b]);
  await p.click('button[data-act=padLie][data-v=grn]'); await p.fill('#pad-d', '20'); await p.click('form[data-sub=addShot] button[type=submit]');
  t.ok((await real(t))[0].holes[1].shots[0].d === 147, 'and the tee shot is scored from there', (await real(t))[0].holes[1].shots);
  await p.click('.strip button[data-i="0"]'); await p.fill('#pad-d0', '330'); await p.locator('#pad-d0').blur(); await p.reload(); await p.waitForSelector('#tabs button');
  t.ok(await plays() === '330', 'a length typed by hand is kept as well', await plays());
  await p.fill('#pad-d0', '3910'); await p.locator('#pad-d0').blur(); t.ok(/Check the number/.test(await t.text('form.pad .err')) && await plays() === '330', 'a hole of 3910 yards is questioned', await plays());
  // a corrected lie, and a slip of the thumb
  await p.fill('#pad-d', '1300'); await p.click('form[data-sub=addShot] button[type=submit]'); t.ok(/1300 yards left cannot be right/.test(await t.text('form.pad .err')) && !(await real(t))[0].holes[0].shots.length, '1300 for 130 is questioned, not saved');
  await p.fill('#pad-d', '150'); await p.click('form[data-sub=addShot] button[type=submit]'); await p.click('button[data-act=padLie][data-v=grn]'); await p.fill('#pad-d', '30'); await p.click('form[data-sub=addShot] button[type=submit]');
  await p.click('.shots li:nth-child(2) .shot-main'); await p.click('button[data-act=edLie][data-v=fwy]'); let h = (await real(t))[0].holes[0];
  t.ok(h.next.lie === 'fwy' && h.next.d === 30 && /It was 30 feet, now 30 yards/.test(await t.text('.shots')), 'Green corrected to Fairway: a typed number stays, and the change of unit is pointed out', [h.next, await t.text('.shots')]);
  t.ok(await p.getAttribute('button[data-act=padClub][data-v=P]', 'aria-pressed').catch(() => 'false') !== 'true', 'and the next shot no longer starts with the putter');
  // with a pin the app knows better
  await p.click('.strip button[data-i="2"]'); await t.mapReady(); await p.click('button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '150'); await p.click('form[data-sub=addShot] button[type=submit]');
  const near = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), 6)); }, C1[2]); await p.click('button[data-act=mapView][data-v=green]'); await t.tapMap(near); await p.fill('#pad-d', '18'); await p.click('form[data-sub=addShot] button[type=submit]');
  await p.click('.shots li:nth-child(2) .shot-main'); await p.click('button[data-act=edLie][data-v=rgh]'); h = (await real(t))[0].holes[2]; t.ok(h.next.d === 6 && /By its pin the ball is 6 yards/.test(await t.text('.shots')), 'a ball with a pin: its distance is worked out again in the new unit', [h.next, await t.text('.shots')]);
  // the card is corrected during the round
  await p.click('#tabs button[data-view=courses]'); await p.click('button[data-act=editCard]'); await p.fill('input[data-ch=hPar][data-i="3"]', '5'); await p.locator('input[data-ch=hPar][data-i="3"]').blur(); await p.fill('input[data-ch=hYds][data-t="0"][data-i="3"]', '480'); await p.locator('input[data-ch=hYds][data-t="0"][data-i="3"]').blur();
  h = (await real(t))[0].holes[3]; t.ok(h.par === 5 && (h.yards === 480 || (await real(t))[0].segs[0].tee !== (await t.data()).courses.list[0].tees[0].name), 'a par corrected in Courses reaches the round being played', h);
  await p.click('button[data-act=ask][data-v=delTee]').catch(() => {}); const n = (await t.data()).courses.list[0].tees.length; t.ok(n >= 1 && (await p.locator('button[data-act=delTee]').count()) === (n > 1 ? 1 : 0), 'taking a tee off the card asks first', n);
  await end(t);
}, async () => {
  // ---------- 4. a game plan saved later, the usual miss, and clubs that left the bag
  const put = `const g = ${JSON.stringify(C1[0])}, R = 6371008.8 / 0.9144, rad = Math.PI / 180, c = [g.g.reduce((s, q) => s + q[0], 0) / g.g.length, g.g.reduce((s, q) => s + q[1], 0) / g.g.length], k = Math.cos(g.t[0] * rad), E = (c[1] - g.t[1]) * rad * R * k, N = (c[0] - g.t[0]) * rad * R, L = Math.hypot(E, N), ux = E / L, uy = N / L;
    const at = (f, s) => [+(g.t[0] + (f * uy - s * ux) / R / rad).toFixed(6), +(g.t[1] + (f * ux + s * uy) / R / rad / k).toFixed(6)], off = [-22, 18, -14, 10, -6, 2, 6, -10, 14, -18, 22, -2, 8, -8, 12, -12, 4, -4];
    Object.values(d.rounds).filter(r => /^d/.test(r.id)).forEach((r, i) => { const h = r.holes[0]; h.yards = Math.round(L); h.done = true; h.shots = [{ lie: 'tee', d: Math.round(L), c: i ? 'D' : 'cmine' }, { lie: 'fwy', d: 140, c: '8i', g: at(240, off[i % 18]) }, { lie: 'grn', d: 12, c: 'P' }]; });
    d.settings.bag.push({ id: 'cmine', name: 'Old cleek', carry: 190, total: 200, lat: 15, depth: 12 });`;
  const t = await app(Array.from({ length: 19 }, (_, i) => ({ id: 'd' + i, date: day(40 - i), log: 'shot', holes: [['sdcc-caobas', 1, {}]] })), {}, put), p = t.page;
  const row = async () => { await p.click('#setupBtn'); return p.evaluate(() => { const r = [...document.querySelectorAll('#gpsClubs tbody tr')].find(x => /^Driver/.test(x.textContent.trim())); return r && [...r.children].map(c => c.textContent.trim()).slice(1, 6).join(' | '); }); };
  const before = await row();
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); d.settings.bag.find(c => c.id === 'D').side = 20; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }); await p.reload(); await t.list();
  await p.click('#tabs button[data-view=courses]'); await p.click('button[data-act=gpOpen][data-n="1"]'); await t.mapReady();
  const aim = await p.evaluate(g => { const c = SLMap.centroid(g.g), b = SLMap.bearing(g.t, c); return SLMap.r6(SLMap.dest(SLMap.dest(g.t, b, 240), b - 90, 25)); }, C1[0]); await t.tapMap(aim); await p.click('button[data-act=gpSave]'); await p.click('button[data-act=gpClose]');
  const after = await row(); t.ok(!!before && before === after, 'a plan saved today does not change how far off line the drives before it were', [before, after]);
  await p.click('#gpsClubs button[data-act=useGps][data-c="D"]'); const D = (await t.data()).settings.bag.find(c => c.id === 'D'); t.ok(+D.side === 0, 'eighteen drives with no clear side: Use in bag takes the old usual miss off', D);
  const i = await p.evaluate(() => JSON.parse(localStorage.getItem('strokeLedger.v1')).settings.bag.findIndex(c => c.id === 'cmine')); await p.click(`button[data-act=delClub][data-i="${i}"]`); await p.click('#tabs button[data-view=best]');
  t.ok(!/cmine/.test(await t.text('#view')), 'a club taken out of the bag keeps its name on old shots', (await t.text('#view')).slice(0, 400));
  await end(t);
}, async () => {
  // ---------- 5. two copies of the data
  const mine = [{ id: 'a', date: day(5), log: 'hole', holes: nine('sdcc-caobas', 0) }], t = await app(mine), p = t.page;
  const text = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); return JSON.stringify({ app: 'stroke-ledger', v: 1, settings: d.settings, courses: d.courses, rounds: d.rounds }); });
  const load = async (txt, act) => { await p.click('#setupBtn'); await p.fill('#backup', txt); await p.click('button[data-act=ask][data-v=restore]'); const said = await t.text('#bkChoice'); await p.click(`button[data-act=${act}]`); return said; };
  const old = await text();          // the phone's backup, before a correction
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); d.rounds.a.holes[0].card.s++; d.rounds.a.notes = 'Hole 1 was a bogey'; d.rounds.a.updatedAt = Date.now(); localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }); await p.reload(); await t.list(); const fixed = await text();
  await load(old, 'restore'); await p.waitForFunction(() => /Restored/.test(document.querySelector('#backupMsg').textContent)); const pc = await text();          // on another device: Replace everything with the old file, and a backup from there
  await load(fixed, 'restore'); await p.waitForFunction(() => /Restored/.test(document.querySelector('#backupMsg').textContent));          // back on the phone
  await load(pc, 'mergeBackup'); const r = (await real(t))[0];
  t.ok(r.holes[0].card.s === 5 && r.notes === 'Hole 1 was a bogey', 'a backup made elsewhere from an older file does not undo a later correction', [r.holes[0].card.s, r.notes]);
  // the same round twice: its scorecard here, its shots in the file
  const shots = JSON.parse(fixed), h0 = shots.rounds.a.holes; delete shots.rounds.a; shots.rounds.b = Object.assign({}, r, { id: 'b', notes: '', holes: h0.map((h, i) => ({ cid: h.cid, n: h.n, par: h.par, yards: h.yards, done: true, shots: Array.from({ length: h.par + (i ? 0 : 1) - 2 }, (_, k) => k ? { lie: 'fwy', d: 120, c: '9i' } : { lie: 'tee', d: h.yards, c: 'D' }).concat([{ lie: 'grn', d: 20, c: 'P' }, { lie: 'grn', d: 2, c: 'P' }]) })) }); delete shots.rounds.b.log;
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); d.rounds.a.src = 'card'; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }); await p.reload(); await t.list();
  const said = await load(JSON.stringify(shots), 'mergeBackup'), now = await real(t);
  t.ok(now.length === 1 && now[0].id === 'b' && now[0].holes[0].shots.length === 5 && /in place of the scorecard/.test(said), 'the same round with its shots takes the place of its scorecard, instead of counting twice', [now.map(x => x.id), said]);
  await end(t);
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
