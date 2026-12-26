/* Faults a second look found, played from start to end: trouble that bends round the green, tees that are not where the pin stands, corrections made after the round,
   backups that hold less than the phone does, and half-filled shots that must neither vanish nor turn up somewhere else. Most of it needs no drawing, so the map library is left out. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const GEO = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses, SEED = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'seed.json'), 'utf8')), LS = 'strokeLedger.v1';

// plane geometry of the test's own, in yards, so that the app's is not checked with itself
const YD = 1.0936133, mpd = lat => { const f = lat * Math.PI / 180; return [111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f)]; };
const xy = (o, p) => { const [a, b] = mpd(o[0]); return [(p[1] - o[1]) * b * YD, (p[0] - o[0]) * a * YD]; }, ll = (o, v) => { const [a, b] = mpd(o[0]); return [+(o[0] + v[1] / YD / a).toFixed(6), +(o[1] + v[0] / YD / b).toFixed(6)]; };
function centre(g) { const o = g[0], P = g.map(p => xy(o, p)); let A = 0, x = 0, y = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], k = a[0] * b[1] - b[0] * a[1]; A += k; x += (a[0] + b[0]) * k; y += (a[1] + b[1]) * k; }); return ll(o, [x / 3 / A, y / 3 / A]); }
/** A hole with its own ruler: back(y, right) is y yards short of the middle of the green, fromTee(right, ahead) counts from the tee pin. */
function ruler(cid, i) { const h = GEO[cid].holes[i], v = xy(h.t, centre(h.g)), D = Math.hypot(v[0], v[1]), f = [v[0] / D, v[1] / D], r = [f[1], -f[0]], put = (u, w) => ll(h.t, [r[0] * u + f[0] * w, r[1] * u + f[1] * w]); return { t:h.t, g:h.g, D, fromTee:put, back:(y, u = 0) => put(u, D - y) }; }

const day = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, course = id => SEED.courses.list.find(c => c.id === id);
const hole = (cid, n, extra = {}, tee) => { const c = course(cid), t = c.tees.find(q => q.name === (tee || c.defaultTee)); return Object.assign({ cid, n, par:c.holes[n - 1].par, yards:t.yards[n - 1], shots:[], done:false }, extra); };
const nine = (cid, f = () => ({}), tee) => Array.from({ length:9 }, (_, i) => hole(cid, i + 1, f(i), tee));
const round = (id, holes, over = {}) => Object.assign({ id, date:day(0), createdAt:Date.now() - 6e4, updatedAt:Date.now() - 6e4, notes:'', post:true, segs:[...new Set(holes.map(h => h.cid))].map(cid => ({ courseId:cid, name:course(cid).name, tee:course(cid).defaultTee })), holes }, over);

async function boot(geo) {
  const t = await start({ pins:true, post:true, geo:geo || null }), p = t.page; t.state.files = { 'vendor/maplibre-gl.js':'/* these checks need no drawing */' };
  await p.addInitScript(() => { try { ['hint', 'bagHint'].forEach(k => localStorage.setItem('strokeLedger.' + k, '1')); } catch (e) { /* none */ } }); await t.open();
  t.txt = async sel => (await p.locator(sel).count()) ? (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim() : '';
  t.all = sel => p.$$eval(sel, es => es.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  t.home = async () => { await p.click('#tabs button[data-view=rounds]'); if (await p.locator('button[data-act=closeRound]').count()) await p.click('button[data-act=closeRound]'); };
  t.edit = async (fn, arg) => { await p.evaluate(([src, arg, LS]) => { const d = JSON.parse(localStorage.getItem(LS)); (new Function('d', 'arg', 'return (' + src + ')(d, arg)'))(d, arg); localStorage.setItem(LS, JSON.stringify(d)); localStorage.removeItem('strokeLedger.here'); }, [fn.toString(), arg, LS]); await p.reload(); await p.waitForSelector('#tabs button'); await t.home(); };
  t.load = rounds => t.edit((d, rs) => { d.rounds = {}; rs.forEach(r => { d.rounds[r.id] = r; }); d.dirty = { s:false, c:false, r:{} }; d.tomb = {}; }, rounds);
  t.wipe = async () => { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#tabs button'); };
  t.openR = async id => { await t.home(); await p.click(`.rcard[data-id="${id}"]`); }; t.go = async n => { await p.click(`.strip button[data-i="${n - 1}"]`); await p.waitForTimeout(100); }; t.R = async id => (await t.data()).rounds[id];
  t.set = async (sel, v) => { await p.fill(sel, String(v)); await p.locator(sel).blur(); await p.waitForTimeout(50); }; t.card = async id => { await p.click('#tabs button[data-view=courses]'); await p.click(`.chips button[data-id="${id}"]`); if (!await p.locator('#h-y-0-0').count()) await p.click('button[data-act=editCard]'); };
  t.gpsOn = async () => { if (!(await p.evaluate(() => SLMap.gps.want))) await p.click('#gpsBar button'); };
  t.stand = async q => { await t.geo(q); await p.waitForFunction(q => { const f = SLMap.fresh(); return f && Math.abs(f.ll[0] - q[0]) < 2e-6 && Math.abs(f.ll[1] - q[1]) < 2e-6; }, q, { timeout:9000 }); await p.waitForTimeout(120); };
  t.markTee = async at => { await t.gpsOn(); await t.stand(at); await p.click('button[data-act=markTee]'); await p.waitForTimeout(900); return +(await p.inputValue('#pad-d0')); };
  t.backup = () => p.evaluate(LS => { const d = JSON.parse(localStorage.getItem(LS)); return JSON.stringify({ app:'stroke-ledger', v:1, settings:d.settings, courses:d.courses, rounds:d.rounds }); }, LS);
  t.take = async (txt, act) => { await p.click('#setupBtn'); await p.fill('#backup', txt); await p.click('button[data-act=ask][data-v=restore]'); const said = await t.txt('#bkChoice'); await p.click(`button[data-act=${act}]`); await p.waitForTimeout(150); return said; };
  return t;
}
const near = (a, b, d = 2) => Math.abs(a - b) <= d, C1 = ruler('sdcc-caobas', 0), HERE = { latitude:C1.t[0], longitude:C1.t[1], accuracy:4 };
let fails = 0; const end = async t => { await t.end(); fails += t.fails; };

const PARTS = [async () => {
  // ---------- 1. trouble that bends, and trouble you stand in
  const t = await boot(HERE), D = C1.D, X = (u, y) => C1.back(y, u), L = b => [X(-60, D + 10), X(-30, D + 10), X(-30, -b), X(80, -b), X(80, -b - 30), X(-60, -b - 30)];
  await t.load([round('x', nine('sdcc-caobas'))]);
  const see = async (k, poly, at) => { await t.edit((d, a) => { d.courses.list.find(c => c.id === 'sdcc-caobas').holes[0].geo = { t:a.t, g:a.g, h:[{ k:a.k, p:a.poly }], u:1 }; localStorage.setItem('strokeLedger.gps', '1'); }, { t:C1.t, g:C1.g, k, poly }); await t.openR('x'); await t.stand(at); return t.txt('#hazLine'); };
  let s = await see('o', L(30), X(0, D)); t.ok(/^OB left 30–/.test(s), 'a boundary 30 yards left that turns behind the green is on the left, not on the right', s);
  s = await see('o', L(30), X(0, 150)); t.ok(/^OB left 30–/.test(s), 'and still from 150 out', s);
  s = await see('o', L(20), X(0, D)); t.ok(/^OB left 30–\d+ · OB ahead 39\d/.test(s), 'when it also crosses the line behind the green, both parts are told', s);
  s = await see('w', [X(-60, 90), X(-20, 90), X(-20, -30), X(70, -30), X(70, -60), X(-60, -60)], X(0, 150)); t.ok(/^Water left 6\d–/.test(s), 'a lake that goes round behind the green is on the side it begins', s);
  s = await see('w', [X(-10, 50), X(60, 50), X(60, 20), X(-10, 20)], X(0, 150)); t.ok(/^Water ahead (99|100|101)–1(29|30|31)$/.test(s), 'a pond in front is one stretch, straight ahead', s);
  s = await see('w', [X(-60, D), X(-25, D), X(-25, 0), X(-60, 0)], X(-28, 200)); t.ok(/^Water around you 0–/.test(s), 'standing three yards inside the edge of a lake, it is not said that nothing is ahead', s);
  await end(t);
}, async () => {
  // ---------- 2. the yards a hole plays today
  const t = await boot(HERE), p = t.page, P1 = ruler('sdcc-pinos', 0), R1 = ruler('sdcc-robles', 0);
  await t.load([round('p', nine('sdcc-pinos')), round('r', nine('sdcc-robles')), round('c', nine('sdcc-caobas'))]);
  await t.openR('p'); let y = await t.markTee(P1.back(260)); t.ok(near(y, 260, 3), 'Pinos 1 from White: the pin stands on the Blue box, and marking the white tee still says about 260', y);
  await t.openR('r'); y = await t.markTee(R1.back(308)); t.ok(near(y, 308, 3), 'Robles 1 from White, likewise about 308', y);
  await t.openR('c'); y = await t.markTee(C1.back(C1.D - 40)); t.ok(near(y, 351), 'Caobas 1 marked 40 yards up from the pin plays 351', y);
  await t.load([]); await t.edit(d => { d.courses.list[0].defaultTee = 'Blue'; }); await p.click('form[data-sub=newRound] button[type=submit]'); y = await t.markTee(C1.back(C1.D + 23)); t.ok(near(y, 414), 'with Blue as the usual tee, marking the blue box says 414', y);
  // Reset the tee, and a tee shot put aside half filled in
  await t.edit((d, r) => { d.courses.list[0].defaultTee = 'White'; d.rounds = { c:r }; }, round('c', nine('sdcc-caobas'))); await t.openR('c'); y = await t.markTee(C1.back(C1.D - 130)); await p.click('button[data-act=resetTee]'); await p.waitForTimeout(150);
  await p.click('button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '250'); await p.click('form[data-sub=addShot] button[type=submit]'); await p.waitForTimeout(150); let q = (await t.R('c')).holes[0].shots[0].d; t.ok(near(y, 261) && q === 391, 'a tee marked by mistake and reset: the drive is saved from the card, 391', [y, q]);
  await t.load([round('y', nine('sdcc-caobas'))]); await t.openR('y'); await p.click('button[data-act=padClub][data-v="3W"]'); await p.fill('#pad-d', '150'); await p.locator('#pad-d').blur(); await t.card('sdcc-caobas'); await t.set('#h-y-0-0', 341); await p.click('#tabs button[data-view=rounds]');
  let s = [await p.inputValue('#pad-d0'), await p.inputValue('#pad-d'), (await t.all('button[data-act=padClub][aria-pressed=true]'))[0]]; t.ok(s.join() === '341,150,3-wood', 'the card corrected during a half-filled tee shot: new yards, and the club and the number stay', s);
  await t.set('#pad-d0', 333); await t.go(2); await t.go(1); s = await p.inputValue('#pad-d0'); t.ok(s === '333', 'yards typed for today stay when another hole is looked at', s);
  await end(t);
}, async () => {
  // ---------- 3. corrections after the round, dates, names and slips
  const t = await boot(), p = t.page, id = 'cnew1', c = { id, name:'New place', defaultTee:'White', tees:[{ name:'White', yards:Array(9).fill(0) }], holes:Array.from({ length:9 }, () => ({ par:4, hcp:null, plan:{ club:'', aim:'', avoid:'', notes:'' } })) };
  const done = { id:'done', date:day(0), createdAt:Date.now() - 1e7, updatedAt:1, notes:'', post:true, log:'hole', over:1, segs:[{ courseId:id, name:'New place', tee:'White' }], holes:Array.from({ length:9 }, (_, i) => ({ cid:id, n:i + 1, par:4, yards:0, shots:[], done:true, ok:1, card:{ s:i ? 5 : 3, p:2, t:3, pen:'', fp:20 } })) };
  await t.load([done]); await t.edit((d, c) => { d.courses.list.push(c); }, c); await t.card(id); await t.set('#h-par-0', 3); await t.set('#h-y-0-0', 150); await t.set('#h-y-0-1', 380); await t.openR('done'); await t.go(1);
  let s = [await t.txt('.holehead .meta'), await t.txt('#quick .res')]; await t.go(2); s.push(await t.txt('.holehead .meta'), await t.txt('#quick .res')); t.ok(/Par 3 · 150/.test(s[0]) && !/Birdie/.test(s[1]) && /380/.test(s[2]) && !/…/.test(s[3]), 'the card of a new course filled in at home reaches the round just finished', s);
  await t.load([round('y', nine('sdcc-caobas'), { date:day(1), createdAt:Date.now() - 24 * 36e5, updatedAt:1, log:'hole' })]); await t.openR('y'); await p.waitForTimeout(200); s = [await t.txt('#redated'), (await t.R('y')).date]; t.ok(/nothing logged/.test(s[0]) && s[1] === day(0), 'an empty round of yesterday gets today\'s date, and says so', s);
  await p.click('button[data-act=dateBack]'); t.ok((await t.R('y')).date === day(1) && !await t.txt('#redated'), 'and has its own day back with one tap');
  await t.load([round('r', nine('sdcc-caobas', k => k ? {} : { shots:[{ lie:'tee', d:391, c:'5W' }, { lie:'grn', d:12, c:'P' }], done:true }))]); await p.click('#setupBtn'); const i5 = await p.evaluate(() => [...document.querySelectorAll('#bagCard tbody tr')].findIndex(r => r.querySelector('input').value === '5-wood')); await t.set(`#bag-name-${i5}`, 'Heavenwood'); await p.click(`button[data-act=delClub][data-i="${i5}"]`); await p.click('#tabs button[data-view=best]'); s = await t.txt('ol.best li'); t.ok(/Heavenwood/.test(s), 'a club the golfer renamed keeps his name after it leaves the bag', s);
  await t.load([round('a', nine('sdcc-caobas'))]); await t.openR('a'); await p.click('button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '120'); await p.click('#pad-d0'); await p.waitForTimeout(150); await p.keyboard.type('3300'); await p.waitForTimeout(100); await p.click('form[data-sub=addShot] button[type=submit]'); await p.waitForTimeout(200); let h = (await t.R('a')).holes[0]; t.ok(!h.shots.length && /Check the number/.test(await t.txt('#view')), '3300 typed for 330: Save asks first and saves nothing', h.shots);
  await p.click('#pad-d0'); await p.waitForTimeout(150); await p.keyboard.type('33'); await p.evaluate(LS => { const d = JSON.parse(localStorage.getItem(LS)); d.settings.updatedAt = Date.now() + 5; const txt = JSON.stringify(d); localStorage.setItem(LS, txt); window.dispatchEvent(new StorageEvent('storage', { key:LS, newValue:txt })); }, LS); await p.waitForTimeout(100); await p.keyboard.type('0'); s = [await p.inputValue('#pad-d0'), await p.locator('#pad-d0').count(), await p.locator('#pad-d').count()]; t.ok(s.join() === '330,1,1', 'the screen drawn again in the middle of a number: no digit is lost and no box is there twice', s);
  await p.click('form[data-sub=addShot] button[type=submit]'); await p.waitForTimeout(200); h = (await t.R('a')).holes[0]; t.ok(h.shots.length === 1 && h.shots[0].d === 330, 'then 330 is taken', h.shots);
  await t.load([round('g', nine('sdcc-caobas', k => k ? {} : { shots:[{ lie:'tee', d:391, c:'D' }, { lie:'fwy', d:150, c:'7i' }], next:{ lie:'grn', d:30 } }))]); await t.openR('g'); await t.go(1); await p.fill('#pad-d', '300'); await p.click('form.pad button[data-act=putts][data-v="2"]'); await p.waitForTimeout(150); t.ok(!(await t.R('g')).holes[0].done, '300 typed for a 3-foot second putt: 2 putts asks as well');
  await p.fill('#pad-d', '3'); await p.click('form.pad button[data-act=putts][data-v="2"]'); await p.waitForTimeout(150); t.ok((await t.R('g')).holes[0].done, 'and takes 3 feet');
  await t.wipe(); await p.click('#tabs button[data-view=courses]'); await p.fill('#ac-name', 'New place'); await p.click('form[data-sub=addCourse] button[type=submit]'); const nid = (await t.data()).courses.list.at(-1).id; await p.click('#tabs button[data-view=rounds]'); await p.selectOption('#nr-c1', nid); await p.click('form[data-sub=newRound] button[type=submit]'); await t.card(nid); await t.set('#tee-n-0', 'Blue'); await t.set('#h-par-0', 3); await t.set('#h-y-0-0', 150); await p.click('#tabs button[data-view=rounds]'); s = await t.txt('.holehead .meta'); t.ok(/Par 3 · 150/.test(s), 'a tee renamed during the round still brings its yards', s);
  await end(t);
}, async () => {
  // ---------- 4. backups and practice mode
  const t = await boot(), p = t.page, S18 = [5, 4, 5, 4, 5, 3, 6, 5, 4, 4, 5, 4, 5, 5, 4, 5, 6, 5], at = i => [i < 9 ? 'sdcc-caobas' : 'sdcc-pinos', i % 9 + 1];
  const shots = (i, s) => { const h = hole(...at(i)); for (let k = 0; k < s - 2; k++) h.shots.push(k ? { lie:'rgh', d:60, c:'SW' } : { lie:'tee', d:h.yards, c:'D' }); h.shots.push({ lie:'grn', d:20, c:'P' }, { lie:'grn', d:2, c:'P' }); h.done = true; return h; };
  const app = n => round('app', S18.map((s, i) => i < n ? shots(i, s) : hole(...at(i))), { date:day(3) }), card = () => round('sc-x', S18.map((s, i) => hole(...at(i), { card:{ s, p:2, t:3, pen:'' }, done:true })), { date:day(3), src:'card', createdAt:1 });
  for (const n of [9, 18]) {
    await t.load([app(n)]); const phone = await t.backup(); await t.load([card()]); const pc = await t.backup(); await t.take(phone, 'mergeBackup'); await t.home(); let l = await t.all('.rcard');
    t.ok(l.some(x => /through 18 holes 84/.test(x)) && l.length === (n < 18 ? 2 : 1), n < 18 ? 'a scorecard of 18 holes stays when the round in the file has only 9' : 'and gives way when it has all 18', l);
    await t.load([app(n)]); await t.take(pc, 'mergeBackup'); await t.home(); l = await t.all('.rcard'); t.ok(l.some(x => /through 18 holes 84/.test(x)) && l.length === (n < 18 ? 2 : 1), n < 18 ? 'and arrives when the phone has only 9' : 'and is left out when the phone has all 18', l);
  }
  // a plan without a date, in a backup from the older app
  const off = [-22, 18, -14, 10, -6, 2, 6, -10, 14, -18, 22, -2, 8, -8, 12, -12, 4, -4], D = Math.round(C1.D), rs = off.map((o, i) => round('d' + i, [hole('sdcc-caobas', 1, { yards:D, done:true, shots:[{ lie:'tee', d:D, c:'D' }, { lie:'fwy', d:140, c:'8i', g:C1.fromTee(o, 240) }, { lie:'grn', d:12, c:'P' }, { lie:'grn', d:2, c:'P' }] })], { date:day(60 - i), createdAt:Date.now() - (60 - i) * 864e5, updatedAt:1 }));
  const row = async () => { await p.click('#setupBtn'); return p.evaluate(() => { const r = [...document.querySelectorAll('#gpsClubs tbody tr')].find(x => /^Driver/.test(x.innerText.trim())); return r ? r.innerText.replace(/\s+/g, ' ').trim() : ''; }); };
  await t.load(rs); const j = JSON.parse(await t.backup()); j.courses.list[0].holes[0].plan = { club:'D', aim:'x', avoid:'', notes:'', ag:C1.fromTee(-25, 240) }; await t.wipe(); await t.take(JSON.stringify(j), 'restore'); const a = await row(); await p.reload(); await p.waitForSelector('#tabs button'); const b = await row(); t.ok(a && a === b, 'an old backup measures the driver the same before and after a restart', [a, b]);
  // half-filled shots of practice mode and of the real round are kept apart
  await t.load([round('b', nine('sdcc-caobas'))]); await t.openR('b'); await t.go(3); await p.click('button[data-act=padLie][data-v=rgh]'); await t.set('#pad-d', 123); await t.home(); await p.click('#tabs button[data-view=guide]'); await p.click('button[data-act=practiceOn]'); await t.openR('b'); await t.go(1); await p.click('button[data-act=padClub][data-v="LW"]'); await t.set('#pad-d', 77); await t.go(3); await t.go(2);
  await p.click('button[data-act=practiceOff]'); await t.openR('b'); await t.go(1); let s = [await p.inputValue('#pad-d')]; await t.go(3); s.push(await p.inputValue('#pad-d')); t.ok(s.join() === ',123', 'a half-filled shot of practice mode stays there, and the real one comes back', s);
  // rounds the phone did not hand over, then a backup put in their place
  await t.load([round('u', nine('sdcc-caobas', () => ({ card:{ s:4, p:2, t:3, pen:'', fp:20 }, done:true })), { log:'hole', date:day(2) })]); const txt = await t.backup(); await p.evaluate(LS => { localStorage.setItem('strokeLedger.has', '1'); localStorage.removeItem(LS); }, LS); await p.reload(); await p.waitForSelector('#tabs button');
  await t.take(txt, 'mergeBackup'); s = await t.txt('#backupMsg'); t.ok(/have not loaded/.test(s), 'while the rounds have not loaded, a backup is not added to nothing', s);
  await t.take(txt, 'restore'); await p.reload(); await p.waitForSelector('#tabs button'); await t.home(); s = (await t.all('.rcard')).filter(x => !/EXAMPLE/i.test(x)); t.ok(s.length === 1, 'and one put in place of everything is kept', s);
  await end(t);
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
