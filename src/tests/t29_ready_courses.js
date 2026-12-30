/* Courses that come ready to add, the water that ships with the app, the boundary line, and the lie the map gives a ball. */
const { start, ROOT } = require('./harness'), fs = require('fs'), path = require('path');
const LS = 'strokeLedger.v1', wait = ms => new Promise(r => setTimeout(r, ms)), json = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'));
const GEO = json('geo.json').courses, READY = json('ready.json').courses, NEWTON = 'tg-newton-commonwealth-golf-course', SDCC = 'sdcc-caobas', NOMAP = { 'vendor/maplibre-gl.js':'/* these checks need no drawing */' };
async function boot(o = {}) {
  const t = await start({ pins:true, post:true, geo:null, fast:true }), p = t.page; if (!o.map) t.state.files = NOMAP;
  await p.addInitScript(() => { try { ['hint', 'bagHint'].forEach(k => localStorage.setItem('strokeLedger.' + k, '1')); } catch (e) { /* none */ } }); await t.open(); await t.data();
  t.txt = async s => (await p.locator(s).count()) ? (await p.locator(s).first().innerText()).replace(/\s+/g, ' ').trim() : ''; t.tap = async s => { await p.locator(s).first().click(); await wait(460); };
  t.course = async id => (await t.data()).courses.list.find(c => c.id === id);
  t.edit = async (fn, arg) => { await p.evaluate(([src, arg, LS]) => { const d = JSON.parse(localStorage.getItem(LS)); (new Function('d', 'arg', 'return (' + src + ')(d, arg)'))(d, arg); d.dirty = { s:false, c:false, r:{} }; localStorage.setItem(LS, JSON.stringify(d)); localStorage.removeItem('strokeLedger.here'); }, [fn.toString(), arg, LS]); await p.reload(); await p.waitForSelector('#tabs button'); await wait(200); };
  /** a spot on a hole: yards right of the line of play, and yards from the tee towards the green */
  t.at = (h, u, v) => p.evaluate(([h, u, v]) => { const b = SLMap.bearing(h.t, SLMap.centroid(h.g)); return SLMap.r6(SLMap.dest(SLMap.dest(h.t, b, v), b + 90, u)); }, [h, u, v]);
  t.inside = (ll, poly) => p.evaluate(([a, b]) => SLMap.inPoly(a, b), [ll, poly]);
  return t;
}
let fails = 0; const end = async t => { await t.end(); fails += t.fails; };
const PARTS = [async () => {
  // ---------- 1. a course is added with one tap, scorecard and map
  const t = await boot(), p = t.page; await t.tap('#tabs button[data-view=courses]'); const names = await p.locator('.rdy b').allInnerTexts();
  t.ok(names.length === READY.length && READY.every(c => names.includes(c.name)), 'Courses lists the courses that are ready to add', names);
  t.ok(/holes 10 to 18 are on the map/.test(await p.locator('.rdy', { hasText:'Red Tail' }).innerText()), 'a course that is mapped in part says which holes');
  await t.tap(`button[data-act=readyAdd][data-id="${NEWTON}"]`); const c = await t.course(NEWTON), r = READY.find(x => x.id === NEWTON), sum = a => a.reduce((x, y) => x + y, 0);
  t.ok(c && c.holes.length === 18 && sum(c.holes.map(h => h.par)) === 70 && sum(c.tees[0].yards) === 4992 && c.holes.every((h, i) => h.hcp === r.holes[i].hcp), 'its card is in: 18 holes, par 70, 4,992 yards');
  t.ok(c.holes.every(h => h.geo && h.geo.t && h.geo.g.length >= 3) && c.holes.some(h => (h.geo.h || []).some(z => z.k === 'w')) && !c.holes.some(h => (h.geo.h || []).some(z => z.k === 'o')), 'every hole has its tee and green, water is drawn, and no out of bounds is claimed');
  t.ok(await t.txt('.card h2') === c.name.toUpperCase() || (await t.txt('.card h2')).toLowerCase() === c.name.toLowerCase(), 'the course is on the screen', await t.txt('.card h2')); t.ok(await p.locator('.rdy').count() === READY.length - 1, 'and it is not offered again');
  await p.reload(); await p.waitForSelector('#tabs button'); await wait(300); t.ok((await t.data()).courses.list.filter(x => x.id === NEWTON).length === 1, 'it is still there the next time, once');
  await end(t);
}, async () => {
  // ---------- 2. the map agrees with the card, and with itself
  const t = await boot(), p = t.page, off = await p.evaluate(ready => { const bad = []; ready.forEach(c => { const y = c.tees.find(t => t.name === c.defaultTee).yards; SL_GEO.courses[c.id].holes.forEach((h, i) => { if (!h) return; const m = SLMap.centroid(h.g), d = SLMap.dist(h.t, m); if (d > y[i] * 1.12 + 6 || d < y[i] * 0.78 - 6) bad.push([c.name, i + 1, Math.round(d), y[i]]); if (!(h.h || []).every(SLMap.okHaz)) bad.push([c.name, i + 1, 'outline']); if (SLMap.dist(c.loc || h.t, h.t) > 3000) bad.push([c.name, i + 1, 'far']); }); }); return bad; }, READY);
  t.ok(!off.length, 'on every hole the tee and the green are about as far apart as the card says', off);
  const wet = await p.evaluate(() => Object.entries(SL_GEO.courses).flatMap(([id, c]) => (c.holes || []).flatMap((h, i) => h && (h.h || []).some(z => z.k === 'w' && (SLMap.inPoly(h.t, z.p) || SLMap.inPoly(SLMap.centroid(h.g), z.p))) ? [id + ' ' + (i + 1)] : []))); t.ok(!wet.length, 'no tee and no green stands in water', wet);
  // a course the golfer has already, without a map, gets it by itself
  const fp = READY.find(c => c.id === 'tg-fresh-pond-golf-course'); await t.edit((d, c) => { d.courses.list.push({ id:c.id, name:'Fresh Pond', defaultTee:'Blue', tees:[{ name:'Blue', yards:Array(9).fill(300) }], holes:c.holes.map(h => ({ par:h.par, hcp:h.hcp, plan:{ club:'', aim:'mine', avoid:'', notes:'' } })) }); }, fp);
  const c = await t.course(fp.id); t.ok(c.holes.every(h => h.geo && h.geo.g.length >= 3) && c.tees.length === 1 && c.tees[0].name === 'Blue' && c.name === 'Fresh Pond' && c.holes[0].plan.aim === 'mine', 'a course that was in his list gets the map; its card, name and plans stay his', [c.name, c.tees.length]);
  await end(t);
}, async () => {
  // ---------- 3. holes he mapped himself: the water that ships with the app, once, and nothing else
  const t = await boot(), p = t.page, i = GEO[SDCC].holes.findIndex(h => (h.h || []).some(z => z.k === 'w')), h = GEO[SDCC].holes[i], tee = await t.at(h, 6, -9), far = await t.at(h, 300, 0);
  await t.edit((d, a) => { const c = d.courses.list.find(c => c.id === 'sdcc-caobas'); c.holes[a.i].geo = { t:a.tee, g:a.g, u:1 }; c.holes[0].geo = { t:c.holes[0].geo.t, g:c.holes[0].geo.g, u:1, h:[{ k:'t', p:a.g }] }; }, { i, tee, g:h.g });
  let x = (await t.course(SDCC)).holes[i].geo; t.ok(x.u === 1 && JSON.stringify(x.t) === JSON.stringify(tee) && JSON.stringify(x.g) === JSON.stringify(h.g) && (x.h || []).length === h.h.length, 'a hole he mapped himself gets the water, and keeps his own tee and green', x.h && x.h.length);
  await t.edit((d, i) => { const g = d.courses.list.find(c => c.id === 'sdcc-caobas').holes[i].geo; delete g.h; }, i); x = (await t.course(SDCC)).holes[i].geo; t.ok(!(x.h || []).length, 'water he has deleted does not come back');
  await t.edit((d, a) => { d.courses.list.find(c => c.id === 'sdcc-caobas').holes[a.i].geo = { t:a.tee, g:a.g, u:1 }; }, { i, tee, g:h.g.map(q => [q[0] + 0.004, q[1]]) }); x = (await t.course(SDCC)).holes[i].geo; t.ok(!(x.h || []).length, 'a green he put somewhere else gets no water that does not belong to it', far && x.h);
  await end(t);
}, async () => {
  // ---------- 4. a boundary line: two taps, and the ground beyond it is out of bounds
  const t = await boot({ map:true }), p = t.page, h = GEO[SDCC].holes[4]; await t.tap('#tabs button[data-view=courses]'); await t.tap(`.chips button[data-id="${SDCC}"]`); await t.tap('.holerow button[data-n="5"]'); await t.tap('button[data-act=mapEd][data-n="5"]'); await t.mapReady(); await t.tap('button[data-act=mapTool][data-v=haz]');
  const z = async () => { const g = (await t.course(SDCC)).holes[4].geo; return (g.h || []).slice(-1)[0]; }, a = await t.at(h, -34, 60), b = await t.at(h, -34, 290), L = await t.at(h, -60, 180), R = await t.at(h, 30, 180), beyondR = await t.at(h, -10, 180);
  await t.tap('button[data-act=hazNew][data-v=l]'); await t.tapMap(a); await wait(450); t.ok(/two or more spots/.test(await t.txt('#mapNote')), 'after one tap it asks for the next'); await t.tapMap(b); await wait(450);
  let q = await z(); t.ok(q.k === 'o' && q.ln.length === 2 && await t.inside(L, q.p) && !await t.inside(R, q.p) && !await t.inside(beyondR, q.p), 'two taps on the left: the ground to the left of them is out of bounds, the hole is not', q.ln);
  t.ok(/Boundary line · 2 points/.test(await t.txt('#view')) && await p.locator('.mk-v').count() === 2, 'it is a line with two dots to drag');
  await t.tap('button[data-act=hazFlip]'); q = await z(); t.ok(!await t.inside(L, q.p) && await t.inside(beyondR, q.p), 'Other side shades the other side'); await t.tap('button[data-act=mapUndo]'); q = await z(); t.ok(await t.inside(L, q.p), 'Undo takes that back');
  const c2 = await t.at(h, -44, 290); await t.dragMarker('.mk-v >> nth=1', c2); await wait(300); q = await z(); t.ok(q.ln.length === 2 && await p.evaluate(([a, b]) => SLMap.dist(a, b) < 4, [q.ln[1], c2]) && await t.inside(L, q.p), 'a dot can be dragged, and the shaded ground follows', q.ln[1]);
  const line = q; await t.tap('button[data-act=hazDone]'); await p.reload(); await p.waitForSelector('#tabs button'); await wait(400); q = await z(); t.ok(JSON.stringify(q) === JSON.stringify(line), 'it is there the next time the app opens');
  // the plan sees it, and so does the line of distances in a round
  await t.tap('#tabs button[data-view=courses]'); await t.tap(`.chips button[data-id="${SDCC}"]`); await t.tap('.holerow button[data-n="5"]'); await t.tap('button[data-act=gpOpen][data-n="5"]'); await wait(700); const say = await t.txt('#view'), way = /(\d+) yds right of the straight line/i.exec(say); t.ok(way && +way[1] >= 2, 'the game plan aims away from it', say.slice(80, 420));
  await t.tap('button[data-act=gpClose]'); await t.tap('#tabs button[data-view=rounds]'); await p.selectOption('#nr-c1', SDCC); await t.tap('form[data-sub=newRound] button[type=submit]'); await t.tap('.strip button[data-i="4"]'); await wait(500); const hl = await t.txt('#hazLine'), m = /OB left (\d+)–(\d+)/.exec(hl), d = await p.evaluate(([t, b]) => SLMap.dist(t, b), [h.t, line.ln[1]]); t.ok(m && Math.abs(+m[2] - d) <= 2, 'in a round: OB left, from where it starts to where the line ends, not to the far side of the shading', [hl, Math.round(d)]);
  // it goes along in a map file
  await t.tap('button[data-act=closeRound]'); await t.tap('#setupBtn'); const [dl] = await Promise.all([p.waitForEvent('download', { timeout:8000 }), p.click('button[data-act=saveMapFile]')]), back = JSON.parse(fs.readFileSync(await dl.path(), 'utf8')).courses.find(c => c.id === SDCC).holes[4].h.slice(-1)[0]; t.ok(back.ln && back.ln.length === 2, 'the map file holds the line'); await end(t);
}, async () => {
  // ---------- 4b. boundaries of every shape: along the hole, round the green, all the way round, tapped in either direction
  const t = await boot(), p = t.page, h = GEO[SDCC].holes[0], L = await p.evaluate(h => SLMap.dist(h.t, SLMap.centroid(h.g)), h), pt = q => t.at(h, ...q), shape = async (ln, out, inn) => { const l = await Promise.all(ln.map(pt)), res = []; for (const k of [l, l.slice().reverse()]) { const b = await p.evaluate(([l, h]) => SLMap.band(l, h.t, h.g), [k, h]); for (const q of out) if (!await t.inside(await pt(q), b)) res.push(['should be out', q]); for (const q of inn) if (await t.inside(await pt(q), b)) res.push(['should be in play', q]); } return res; };
  const play = [[0, 60], [0, 200], [0, L], [20, 250]];
  let r = await shape([[-35, 40], [-35, L + 25], [35, L + 25]], [[-60, 200], [0, L + 60], [-60, L]], play); t.ok(!r.length, 'left of the hole and round behind the green: the ground beyond both is out, the hole is not', r);
  r = await shape([[-35, 20], [-35, L + 25], [35, L + 25], [35, 20]], [[-60, 200], [60, 200], [0, L + 60]], play); t.ok(!r.length, 'on three sides of the hole', r);
  r = await shape([[-30, 40], [-55, 150], [-30, 300]], [[-90, 150], [-60, 280]], play.concat([[-40, 150]])); t.ok(!r.length, 'a line that bends away and comes back', r);
  r = await p.evaluate(h => [SLMap.band([h.t], h.t, h.g), SLMap.band([h.t, h.t], h.t, h.g), SLMap.band([], h.t, h.g)].map(b => b.length), h); t.ok(r.join() === '0,0,0', 'one point, or the same point twice, is no boundary', r); await end(t);
}, async () => {
  // ---------- 5. the lie comes from the map. Large areas, far apart: a tap close to the ball that is marked already would pick it up
  const t = await boot({ map:true }), p = t.page, h = GEO[SDCC].holes[0], area = async (u0, u1, v0, v1) => Promise.all([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(q => t.at(h, ...q)));
  await t.edit((d, a) => { const g = d.courses.list.find(c => c.id === 'sdcc-caobas').holes[0].geo; g.u = 1; g.h = a; }, [{ k:'f', p:await area(-30, 30, 60, 330) }, { k:'s', p:await area(45, 105, 120, 200) }, { k:'t', p:await area(-110, -50, 60, 140) }]);
  await p.selectOption('#nr-c1', SDCC); await t.tap('form[data-sub=newRound] button[type=submit]'); await t.mapReady(); const now = () => p.locator('form.pad button[data-act=padLie][aria-pressed=true]').getAttribute('data-v'), off = async () => { if (await p.locator('#dock button[data-act=dkClear]').count()) await t.tap('#dock button[data-act=dkClear]'); };
  const lie = async (u, v) => { await off(); await t.tapMap(await t.at(h, u, v)); await wait(460); return now(); }, got = [await lie(75, 160), await lie(0, 180), await lie(-80, 260), await lie(-80, 100), await lie(75, 160)];
  t.ok(got.join() === 'snd,fwy,rgh,rec,snd', 'a ball put in a bunker, on the fairway, beside it, among the trees and in the bunker again gets that lie', got);
  await off(); await p.locator('form.pad button[data-act=padLie][data-v=fwy]').click(); await wait(460); await t.tapMap(await t.at(h, 75, 160)); await wait(460); t.ok(await now() === 'fwy' && +(await p.inputValue('#pad-d')) > 100, 'a lie he picked himself is never changed', [await now(), await p.inputValue('#pad-d')]);
  await end(t);
}, async () => {
  // ---------- 6. many bunkers never push the water or the boundary off the line of distances
  const t = await boot(), p = t.page, h = GEO[SDCC].holes[0], sq = async (u, v) => Promise.all([[u - 4, v - 4], [u + 4, v - 4], [u + 4, v + 4], [u - 4, v + 4]].map(q => t.at(h, ...q)));
  const hz = []; for (const [u, v] of [[20, 90], [-22, 120], [24, 150], [-20, 180], [22, 210], [-24, 240]]) hz.push({ k:'s', p:await sq(u, v) }); hz.push({ k:'w', p:await sq(30, 300) }, { k:'o', p:await sq(-40, 330) });
  await t.edit((d, a) => { const g = d.courses.list.find(c => c.id === 'sdcc-caobas').holes[0].geo; g.u = 1; g.h = a; }, hz); await p.selectOption('#nr-c1', SDCC); await t.tap('form[data-sub=newRound] button[type=submit]'); const s = await t.txt('#hazLine'); t.ok((s.match(/·/g) || []).length === 3 && /Water right/.test(s) && /OB left/.test(s) && /^Sand right/.test(s), 'six bunkers, water and out of bounds: four are shown, the water and the boundary among them', s); await end(t);
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
