/* The game plan: hazards drawn on the photo, the usual miss, the aim search, the plan on each hole and what a round shows of it. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')), geo = G.courses['sdcc-caobas'].holes;
const near = (a, b, tol) => Math.abs(a - b) <= tol;
let fails = 0;
(async () => {
  let t = await start({ pins: true, bare: true, post: true, geo: null }), p = t.page;
  const course = async () => (await t.data()).courses.list.find(c => c.id === 'sdcc-caobas');
  const txt = async sel => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();
  const feats = id => p.evaluate(id => SLMap._map().getSource(id).serialize().data.features.map(f => [f.properties.k, f.geometry.type, f.geometry.coordinates[0].length]), id);
  /* a point on the hole: across (right is plus) and along the line of play, in yards from the middle of the green */
  const at = (i, u, v) => p.evaluate(([h, u, v]) => { const c = SLMap.centroid(h.g), b = SLMap.bearing(h.t, c) * Math.PI / 180; return SLMap.r6(SLMap.toLL(c, [u * Math.cos(b) + v * Math.sin(b), -u * Math.sin(b) + v * Math.cos(b)])); }, [geo[i], u, v]);
  const box = async (i, u0, u1, v0, v1) => [await at(i, u0, v0), await at(i, u1, v0), await at(i, u1, v1), await at(i, u0, v1)];
  await t.open();

  // ---------- 1. the search itself, against 60,000 random shots thrown at the same hole
  const mc = await p.evaluate(h => {
    let s = 5; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const c = SLMap.centroid(h.g), D = SLMap.dist(h.t, c), b = SLMap.bearing(h.t, c) * Math.PI / 180, ll = (u, v) => SLMap.toLL(c, [u * Math.cos(b) + v * Math.sin(b), -u * Math.sin(b) + v * Math.cos(b)]);
    const E = SGE.expected, cost = (l, d) => l === 'grn' ? E('grn', Math.max(1, d * 3), 'h10') : E(l, Math.max(1, d), 'h10'), again = E('tee', D, 'h10');
    const haz = [{ k: 'w', p: [ll(14, -30), ll(50, -30), ll(50, -2), ll(14, -2)] }, { k: 's', p: [ll(-30, -8), ll(-16, -8), ll(-16, 8), ll(-30, 8)] }, { k: 'o', p: [ll(-80, 20), ll(80, 20), ll(80, 60), ll(-80, 60)] }, { k: 't', p: [ll(-80, -30), ll(-34, -30), ll(-34, 18), ll(-80, 18)] }];
    const o = { from: h.t, green: h.g, haz, sx: 15, sy: 12, side: 7, cost, again, tag: 'mc' }, r = SLMap.bestAim(o);
    const brg = SLMap.bearing(h.t, r.pt) * Math.PI / 180, n = 60000; let sum = 0, hit = { w: 0, o: 0, s: 0, t: 0, g: 0 };
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt(-2 * Math.log(1 - rnd())), a = 2 * Math.PI * rnd(), x = q * Math.cos(a) * 15 + 7, y = q * Math.sin(a) * 12, L = SLMap.toLL(r.pt, [x * Math.cos(brg) + y * Math.sin(brg), -x * Math.sin(brg) + y * Math.cos(brg)]), d = SLMap.dist(L, c), z = haz.find(k => SLMap.inPoly(L, k.p));
      if (z && z.k === 'o') { hit.o++; sum += 1 + again; }
      else if (z && z.k === 'w') { hit.w++; let k = 1; while (k > 0 && SLMap.inPoly(SLMap.toLL(h.t, SLMap.toXY(h.t, L).map(v => v * k)), z.p)) k -= 0.002; sum += 1 + cost('rgh', SLMap.dist(SLMap.toLL(h.t, SLMap.toXY(h.t, L).map(v => v * k)), c)); }
      else if (SLMap.inPoly(L, h.g)) { hit.g++; sum += cost('grn', d); }
      else if (z) { hit[z.k]++; sum += cost(z.k === 's' ? 'snd' : 'rec', d); } else sum += cost('rgh', d);
    }
    // and no aim within 25 yards does better
    let better = 0; for (let u = -24; u <= 24; u += 4) for (let v = -24; v <= 24; v += 4) if (r.score(ll(u, v)).v < r.v - 0.012) better++;
    return { v: r.v, mc: sum / n, w: r.p.w, mw: hit.w / n, o: r.p.o, mo: hit.o / n, g: r.p.grn, mg: hit.g / n, s: r.p.snd, ms: hit.s / n, better };
  }, geo[5]);
  t.ok(near(mc.v, mc.mc, 0.015) && near(mc.w, mc.mw, 0.015) && near(mc.o, mc.mo, 0.01) && near(mc.g, mc.mg, 0.015) && near(mc.s, mc.ms, 0.01), 'water, sand, trees and out of bounds round a green: the price of the aim and every share agree with 60,000 random shots', mc);
  t.ok(mc.better === 0, 'and no other aim on or around the green is cheaper', mc);
  const drop = await p.evaluate(h => {
    const c = SLMap.centroid(h.g), b = SLMap.bearing(h.t, c) * Math.PI / 180, ll = (u, v) => SLMap.toLL(c, [u * Math.cos(b) + v * Math.sin(b), -u * Math.sin(b) + v * Math.cos(b)]), cost = (l, d) => l === 'grn' ? SGE.expected('grn', Math.max(1, d * 3), 'h10') : SGE.expected(l, Math.max(1, d), 'h10');
    const r = SLMap.bestAim({ from: h.t, green: h.g, haz: [{ k: 'w', p: [ll(-40, -90), ll(40, -90), ll(40, -26), ll(-40, -26)] }], sx: 2, sy: 2, side: 0, cost, again: 4, tag: 'dr' }), at = r.score(ll(0, -40));
    return { got: at.v, want: 1 + cost('rgh', 90), wrong: 1 + cost('rgh', 40), w: at.p.w };
  }, geo[5]);
  t.ok(drop.w > 0.999 && near(drop.got, drop.want, 0.004) && Math.abs(drop.want - drop.wrong) > 0.05, 'a ball that finishes in a 64-yard pond is dropped where it crossed in, 90 yards out, not where it sank, 40 out', drop);
  const line = await p.evaluate(h => {
    const c = SLMap.centroid(h.g), b = SLMap.bearing(h.t, c), D = SLMap.dist(h.t, c), E = SGE.expected, cost = (l, d) => l === 'grn' ? E('grn', Math.max(1, d * 3), 'h10') : E(l, Math.max(1, d), 'h10');
    const strip = (k, a, z) => { const q = (u, v) => SLMap.toLL(h.t, [u * Math.cos(b * Math.PI / 180) + v * Math.sin(b * Math.PI / 180), -u * Math.sin(b * Math.PI / 180) + v * Math.cos(b * Math.PI / 180)]); return { k, p: [q(a, 0), q(z, 0), q(z, 400), q(a, 400)] }; };
    const go = (haz, side) => { const r = SLMap.bestLine({ from: h.t, green: h.g, haz, d: 250, sx: 22, sy: 15, side, cost, again: E('tee', D, 'h10'), tag: 'ln' }); return { off: r.off, o: r.p.o, v: r.v, plain: r.straight.v, plainO: r.straight.p.o }; };
    const right = strip('o', 25, 120), left = strip('o', -120, -25), fair = strip('f', -16, 16);
    return { none: go([], 0), noneSide: go([], 8), right: go([right, fair], 0), both: go([left, right, fair], 0), rightSide: go([right, fair], 10) };
  }, geo[0]);
  t.ok(line.none.off === 0 && near(line.noneSide.off, -8, 0.3), 'tee shot with nothing drawn: straight at the green, or left of it by a usual miss of 8 right', [line.none.off, line.noneSide.off]);
  t.ok(line.right.off < -8 && line.right.o < line.right.plainO / 2 && line.right.v < line.right.plain, 'out of bounds 25 yards right: aim left of the line, with less than half the risk', line.right);
  t.ok(Math.abs(line.both.off) < 1.5, 'the same out of bounds on both sides: back to the middle', line.both);
  t.ok(near(line.rightSide.off, line.right.off - 10, 2), 'a usual miss of 10 right moves the aim 10 more to the left', [line.rightSide.off, line.right.off]);

  // ---------- 2. drawing hazards
  await p.click('#tabs button[data-view=courses]'); await p.click('.chips button[data-id="sdcc-caobas"]'); await p.click('button[data-act=openHole][data-n="6"]'); await p.click('.detail button[data-act=mapEd]'); await t.mapReady();
  await p.click('button[data-act=mapTool][data-v=haz]');
  const c6 = await at(5, 0, 0); await t.jump(c6, 18.2);
  await t.tapMap(await at(5, 20, -20));
  t.ok(!(await course()).holes[5].geo.h && /Pick what you are outlining first/.test(await txt('#mapNote')), 'a tap before choosing what to outline draws nothing and says so', await txt('#mapNote'));
  await p.click('button[data-act=hazNew][data-v=w]');
  const pond = [[14, -30], [40, -30], [40, -6], [14, -6]];
  for (const q of pond.slice(0, 2)) await t.tapMap(await at(5, ...q));
  t.ok((await feats('sl-haz')).length === 1 && (await feats('sl-haz'))[0][1] === 'LineString', 'two points: a line so far', await feats('sl-haz'));
  for (const q of pond.slice(2)) await t.tapMap(await at(5, ...q));
  let h = (await course()).holes[5].geo;
  t.ok(h.h.length === 1 && h.h[0].k === 'w' && h.h[0].p.length === 4 && JSON.stringify((await feats('sl-haz'))[0]) === '["w","Polygon",5]' && await p.locator('.mk-v').count() >= 4, 'four taps outline a pond, kept in the order tapped', h.h);
  await p.click('button[data-act=mapUndo]');
  t.ok((await course()).holes[5].geo.h[0].p.length === 3, 'Undo takes the last point off');
  await t.tapMap(await at(5, ...pond[3]));
  await p.click('button[data-act=hazNew][data-v=s]'); await t.tapMap(await at(5, -30, 0)); await t.tapMap(await at(5, -20, 0));
  await p.click('button[data-act=hazDone]');
  h = (await course()).holes[5].geo;
  t.ok(h.h.length === 1 && h.t && h.g.length >= 3, 'an outline left with two points is dropped; the pond, the tee and the green stay', h.h.length);
  await p.click('button[data-act=hazPick][data-i="0"]');
  t.ok(await p.locator('button[data-act=hazDel]').count() === 1, 'tapping it in the list picks it up again');
  await p.click('button[data-act=hazDel]');
  t.ok((await course()).holes[5].geo.h === undefined && (await feats('sl-haz')).length === 0, 'Delete this outline removes it');
  await p.click('button[data-act=mapUndo]');
  t.ok((await course()).holes[5].geo.h.length === 1, 'and Undo brings it back');
  await p.click('button[data-act=mapEdClose]');

  // ---------- 3. the usual miss in the bag
  await p.click('#setupBtn');
  const i8 = (await t.data()).settings.bag.findIndex(c => c.id === '8i'), side = async v => { await p.fill(`#bag-side-${i8}`, v); await p.locator(`#bag-side-${i8}`).blur(); await p.waitForTimeout(60); return [(await t.data()).settings.bag[i8].side, await p.inputValue(`#bag-side-${i8}`)]; };
  t.ok(JSON.stringify([await side('9 R'), await side('4 left'), await side('-6'), await side('12'), await side('nonsense'), await side('')]) === JSON.stringify([[9, '9 R'], [-4, '4 L'], [-6, '6 L'], [12, '12 R'], [12, '12 R'], [0, '0']]), 'usual miss: "9 R", "4 left", "-6" and "12" are understood, anything else leaves it as it was, blank is 0');
  const put = (await t.data()).settings.bag.findIndex(c => c.id === 'P');
  await p.fill('#bag-side-all', '7 r'); await p.click('button[data-act=sideAll]'); let sides = (await t.data()).settings.bag.map(c => c.side || 0);
  t.ok(sides.every((v, i) => v === (i === put ? 0 : 7)) && await p.inputValue('#bag-side-0') === '7 R', 'one box sets the same miss for every club but the putter', sides);
  await p.fill('#bag-side-all', '0'); await p.click('button[data-act=sideAll]');
  await side('9 R');

  // ---------- 4. the plan page
  await p.click('#tabs button[data-view=courses]'); await p.click('button[data-act=gpOpen]'); await t.mapReady();
  t.ok(/Game plan · 0 of 9 holes planned/.test(await txt('.rtitle')) && /^HOLE 1\b/i.test(await txt('.holehead')), 'Game plan opens on hole 1', await txt('.rtitle'));
  t.ok(/No water, out of bounds, trees or sand is drawn on this hole/.test(await txt('#view')) && /^Driver, aimed on the straight line to the green, 250 out\. Leaving about 128\.$/.test(await txt('#gpReco')), 'a hole with nothing drawn says what the plan cannot see', await txt('#gpReco'));
  await p.click('.strip button[data-n="6"]'); await p.waitForTimeout(300);
  let reco = await txt('#gpReco');
  t.ok(/^8-iron, aimed \d+ yds left(?: and \d+ yds? (?:long|short))? of the middle of the green\. \d+% in water, \d+% on the green\. That saves 0\.\d+ strokes a play over aiming at the flag \(\d+% in water\)\.$/.test(reco), 'pond short right and a usual miss of 9 right: the 8-iron is aimed left, with the risk and the gain spelled out', reco);
  const m = /(\d+)% in water, .*\((\d+)% in water\)/.exec(reco);
  t.ok(m && +m[1] < +m[2] / 1.8, 'the water risk is cut by about half or more', reco);
  const aim0 = await p.evaluate(() => SLMap._map() && document.querySelectorAll('.mk-aim').length), ring = await p.evaluate(g => { const f = SLMap._map().getSource('sl-pat').serialize().data.features.find(x => x.properties.k === 1), a = SLMap._map().getSource('sl-aim').serialize().data.features[0].geometry.coordinates[1], q = f.geometry.coordinates[0].slice(0, -1).map(z => [z[1], z[0]]); return SLMap.dist(SLMap.centroid(q), [a[1], a[0]]); }, geo[5]);
  t.ok(aim0 === 1 && near(ring, 9, 0.6), 'the rings sit 9 yards right of the cross: aim there, and this is where the shots go', ring);
  await p.click('button[data-act=gpSave]');
  let pl = (await course()).holes[5].plan;
  t.ok(pl.club === '8i' && /^\d+ yds left/.test(pl.aim) && /^water (right|short)/.test(pl.avoid) && Array.isArray(pl.ag) && /1 of 9 holes planned/.test(await txt('.rtitle')) && (await txt('.strip button[data-n="6"]')).includes('✓') && /Saved/.test(await txt('#mapNote')), 'saved: club, aim, what to avoid and the spot on the photo; the hole gets its tick', pl);
  await p.fill('#pl-aim', 'Right edge of the bunker'); await p.locator('#pl-aim').blur();
  t.ok((await course()).holes[5].plan.aim === 'Right edge of the bunker', 'the aim can be put in words the golfer can see from the tee');
  await t.jump(c6, 18.4); await t.tapMap(await at(5, 10, -4));
  reco = await txt('#gpReco');
  t.ok(/It costs 0\.\d+ more than the best aim with this club\./.test(reco) && await p.locator('button[data-act=gpBest]').count() === 1, 'an aim of their own, over the pond: what it costs', reco);
  await p.click('button[data-act=gpBest]');
  t.ok(!/It costs/.test(await txt('#gpReco')), 'Best aim goes back');
  await p.click('button[data-act=gpClub][data-v="7i"]');
  t.ok(/^7-iron, aimed/.test(await txt('#gpReco')), 'another club can be looked at', await txt('#gpReco'));
  const tee2 = await at(5, 0, -180); await t.jump(await at(5, 0, -90), 17); await t.dragMarker('.mk-tee', tee2);
  t.ok(/18\d yds/.test(await txt('.holehead')) && JSON.stringify((await course()).holes[5].geo.t) === JSON.stringify(geo[5].t), "planning from another tee: drag the T, for this plan only", await txt('.holehead'));

  // ---------- 5. a par 4 with out of bounds, and the clubs side by side
  await p.evaluate(b => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); const x = d.courses.list.find(c => c.id === 'sdcc-caobas').holes[0]; x.geo.h = [{ k: 'o', p: b }]; x.geo.u = 1; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }, await box(0, 22, 120, -260, 40));
  await p.reload(); await p.waitForSelector('#tabs button'); await p.click('button[data-act=gpOpen]'); await t.mapReady();
  reco = await txt('#gpReco');
  t.ok(/aimed \d+ yds left of the straight line to the green, \d+ out\. .*out of bounds, leaving about \d+\. That saves 0\.\d+ strokes a play over aiming straight at the green/.test(reco), 'par 4 with the boundary on the right: aim left, and the gain', reco);
  const rows = await p.$$eval('table tbody tr', tr => tr.map(r => [...r.children].map(c => c.innerText.trim())));
  t.ok(rows.length >= 4 && rows.every((r, i) => !i || +r[1] >= +rows[i - 1][1]) && rows[0][0] === reco.split(',')[0], 'the clubs are listed best first, and the first is the one picked', rows);

  // ---------- 6. in a round: the plan, the outlines and the yards to them; no aim search while the round counts
  await p.click('button[data-act=gpClose]'); await p.click('#tabs button[data-view=rounds]'); await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady();
  await p.click('.strip button[data-i="5"]'); await p.waitForTimeout(300);
  const span = await p.evaluate(([h, q]) => { const s = SLMap.span(h.t, q); return [Math.round(s.near), Math.round(s.far)]; }, [geo[5], (await course()).holes[5].geo.h[0].p]);
  t.ok((await txt('#hazLine')) === `Water right ${span[0]}–${span[1]}`, 'the yards to reach the water and to be past it', [await txt('#hazLine'), span]);
  t.ok(/Plan: 8-iron · Right edge of the bunker · avoid water/.test(await txt('.plan')) && (await feats('sl-haz')).length === 1 && await p.locator('.mk-plan').count() === 1, 'the plan in words, its target and the pond on the photo', await txt('.plan'));
  await p.click('.strip button[data-i="0"]'); await p.click('button[data-act=padClub][data-v=D]'); await p.click('button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '140'); await p.click('form[data-sub=addShot] button[type=submit]');
  await p.click('#tabs button[data-view=courses]'); await p.click('button[data-act=gpOpen]');
  t.ok(await p.locator('#aimOff').count() === 1 && await p.locator('#gpReco, #mapSlot').count() === 0, 'while a round that counts is being played the plan page works nothing out');
  await p.click('button[data-act=roundFree]'); await t.mapReady();
  t.ok(await p.locator('#gpReco').count() === 1, 'a round that does not count leaves it on');
  await p.click('button[data-act=gpClose]'); await p.click('#tabs button[data-view=rounds]'); await p.click('.strip button[data-i="5"]'); await t.mapReady(); await p.click('button[data-act=aimToggle]'); await p.waitForSelector('.aimbar');
  t.ok(/in water/.test(await txt('.aimbar')) && /% of your shots finish on the green/.test(await txt('.aimbar')), 'Aim on the photo counts the pond too', await txt('.aimbar'));

  // ---------- 7. the typed-in planner uses the usual miss
  await p.click('#tabs button[data-view=aim]'); await p.click('button[data-act=aimMode][data-v=ap]'); await p.selectOption('#a-club', '8i'); await p.fill('#a-dist', '145'); await p.locator('#a-dist').blur(); await p.waitForTimeout(80);
  t.ok(/Aim \d+ yds left of the flag/.test(await txt('.reco')) && /sitting 9 yds right of the aim/.test(await txt('.cols')), 'flag in the middle of an open green, usual miss 9 right: aim left of the flag', await txt('.reco'));

  // ---------- 8. the map file carries the outlines; an old file does not wipe them
  await p.click('#setupBtn');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button[data-act=saveMapFile]')]); const f = path.join(__dirname, 'out', 't14-map.json'); await dl.saveAs(f);
  const file = JSON.parse(fs.readFileSync(f, 'utf8')), fc = file.courses.find(c => c.id === 'sdcc-caobas');
  t.ok(fc.holes[5].h.length === 1 && fc.holes[5].h[0].k === 'w' && !fc.holes[1].h && !JSON.stringify(file).includes('8i') && !JSON.stringify(file).includes('bunker'), 'the course map file holds the outlines, and nothing of the plan', fc.holes[5].h);
  const old = path.join(__dirname, 'out', 't14-old.json'); fc.holes.forEach(x => { if (x) delete x.h; }); fs.writeFileSync(old, JSON.stringify(file));
  const load = async q => { await p.setInputFiles('#map-file', q); await p.waitForFunction(() => /Loaded|no holes|not a/.test(document.querySelector('#mapFileMsg').textContent)); return txt('#mapFileMsg'); };
  await load(old);
  t.ok((await course()).holes[5].geo.h.length === 1, 'a file without outlines leaves the ones on the phone');
  fc.holes[5].h = [{ k: 'w', p: [[18.4, -69.9], ['x', 1], [18.41, -69.9]] }, { k: 'zz', p: [[1, 1], [1, 2], [2, 2]] }]; fs.writeFileSync(old, JSON.stringify(file)); await load(old);
  t.ok((await course()).holes[5].geo.h.length === 1 && (await course()).holes[5].geo.h[0].p.length === 4, 'broken outlines in a file are ignored');
  const msg = await load(f);
  t.ok(/with 2 outlines of water, sand, trees or boundary/.test(msg), 'loading says how many outlines came along', msg);
  t.ok((await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); return d.courses.list.find(c => c.id === 'sdcc-caobas').holes[5].plan.aim; })) === 'Right edge of the bunker', 'and the plans stay');
  await t.end(); fails += t.fails;

  // ---------- 9. outlines that ship with the app reach a hole nobody has touched
  t = await start({ pins: true, bare: true, geo: null }); p = t.page;
  const g2 = JSON.parse(JSON.stringify(G)); g2.courses['sdcc-caobas'].holes[2].h = [{ k: 'w', p: [[18.4370, -69.9910], [18.4372, -69.9910], [18.4372, -69.9907]] }];
  t.state.files = { 'geo.js': 'window.SL_GEO = ' + JSON.stringify(g2) + ';' };
  await t.open();
  const got = (await t.data()).courses.list.find(c => c.id === 'sdcc-caobas').holes;
  t.ok(got[2].geo.h.length === 1 && !got[2].geo.u && !got[3].geo.h, 'built-in outlines arrive with the pins', got[2].geo.h);
  await t.end(); fails += t.fails;
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
