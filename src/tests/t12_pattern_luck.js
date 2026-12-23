/* The shot pattern's rings, the club that fits a distance, and the test that keeps luck off the "Where the strokes go" card. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const setNum = async (p, id, v) => { await p.fill('#' + id, String(v)); await p.locator('#' + id).blur(); await p.waitForTimeout(60); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
let fails = 0;
(async () => {
  let t = await start({ pins: true }), p = t.page;
  await t.open();
  // ---------- 1. the rings hold the share of shots the app says they do
  const share = await p.evaluate(() => {
    let s = 7; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const N = 200000, n = [0, 0]; let one = 0;
    for (let i = 0; i < N; i++) { const r = Math.sqrt(-2 * Math.log(1 - rnd())), a = 2 * Math.PI * rnd(), x = r * Math.cos(a), y = r * Math.sin(a), d = Math.hypot(x, y); if (d <= SLMap.RING[0]) n[0]++; if (d <= SLMap.RING[1]) n[1]++; if (Math.abs(x) <= 1) one++; }
    return [n[0] / N, n[1] / N, one / N];
  });
  t.ok(near(share[0], 2 / 3, 0.005) && near(share[1], 0.95, 0.003) && near(share[2], 0.683, 0.005), 'of 200,000 shots, 2 in 3 finish inside the solid ring and 19 in 20 inside the dashed one', share.map(v => +(100 * v).toFixed(1)));

  await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady();
  const D = (await t.data()).settings.bag.find(c => c.id === 'D');
  await p.click('button[data-act=aimToggle]'); await p.waitForSelector('.aimbar'); await p.waitForTimeout(300);
  const half = () => p.evaluate(g => {          // how far each ring reaches across and along the line of play, in yards
    const fs = SLMap._map().getSource('sl-pat').serialize().data.features, c = SLMap.centroid(g.g), brg = SLMap.bearing(g.t, c) * Math.PI / 180;
    return fs.map(f => { const q = f.geometry.coordinates[0].map(z => [z[1], z[0]]), mid = SLMap.centroid(q.slice(0, -1)); let u = 0, v = 0; q.forEach(z => { const d = SLMap.dist(mid, z), b = SLMap.bearing(mid, z) * Math.PI / 180 - brg; u = Math.max(u, Math.abs(d * Math.sin(b))); v = Math.max(v, Math.abs(d * Math.cos(b))); }); return [f.properties.k, u, v]; });
  }, geo[0]);
  let r = await half(); const R1 = r.find(x => x[0] === 1), R2 = r.find(x => x[0] === 2);
  t.ok(near(R1[1], D.lat * 1.482, 1) && near(R1[2], D.depth * 1.482, 1) && near(R2[1], D.lat * 2.448, 1.5) && near(R2[2], D.depth * 2.448, 1.5), `on the photo: a full drive's rings are 1.48 and 2.45 times the bag's ± ${D.lat} and ± ${D.depth}`, [R1, R2]);
  t.ok(/Solid ring: about 2 shots in 3 finish inside it\. Dashed ring: 19 in 20\./.test(await t.text('.aimbar')), 'and the words under the photo say so');

  // ---------- 2. the club whose total fits
  await p.click('#tabs button[data-view=aim]'); await p.click('button[data-act=aimMode][data-v=ap]');
  const auto = async d => { await setNum(p, 'a-dist', d); return p.$eval('#a-club option', o => o.textContent); };
  t.ok(await auto(150) === 'Auto: 8-iron' && await auto(151) === 'Auto: 7-iron' && await auto(156) === 'Auto: 7-iron' && await auto(195) === 'Auto: 4-hybrid', 'Aim tab: the club whose total is nearest (8-iron 145, 7-iron 156, 4-hybrid 195)', [await auto(150), await auto(151), await auto(156), await auto(195)]);
  await setNum(p, 'a-dist', 156);
  const bag = (await t.data()).settings.bag, S7 = bag.find(c => c.id === '7i');
  t.ok((await t.text('.cols')).includes(`± ${S7.lat} yds left-right and ± ${S7.depth} yds long-short with 7-iron`), "a full 7-iron has the bag's own ± (it was 4% wider before)", (await t.text('.cols')).match(/Pattern used[^.]*/));
  const svg = await p.evaluate(() => { const s = document.querySelector('.gsvg'), vb = s.viewBox.baseVal; return [...s.querySelectorAll('ellipse')].map(e => ({ rx: +e.getAttribute('rx') / 8, ry: +e.getAttribute('ry') / 8, dash: !!e.getAttribute('stroke-dasharray'), inside: +e.getAttribute('cx') - +e.getAttribute('rx') >= 0 && +e.getAttribute('cy') - +e.getAttribute('ry') >= 0 && +e.getAttribute('cx') + +e.getAttribute('rx') <= vb.width && +e.getAttribute('cy') + +e.getAttribute('ry') <= vb.height })); });
  const s1 = svg.find(e => !e.dash), s2 = svg.find(e => e.dash);
  t.ok(near(s1.rx, S7.lat * 1.482, 0.1) && near(s1.ry, S7.depth * 1.482, 0.1) && near(s2.rx, S7.lat * 2.448, 0.1) && near(s2.ry, S7.depth * 2.448, 0.1) && s1.inside && s2.inside, 'the green picture: same rings, and both fit in the picture', svg);

  // ---------- 3. a carry typed in Setup takes the total with it, until a total is typed
  await p.click('#setupBtn');
  const i = bag.findIndex(c => c.id === '7i');
  await setNum(p, `bag-carry-${i}`, 165);
  let c = (await t.data()).settings.bag[i];
  t.ok(c.carry === 165 && c.total === Math.round(156 * 165 / 150), 'carry 150 to 165: the total goes from 156 to 172', c);
  await setNum(p, `bag-total-${i}`, 170); await setNum(p, `bag-carry-${i}`, 160);
  c = (await t.data()).settings.bag[i];
  t.ok(c.carry === 160 && c.total === 170, 'a total typed by the golfer stays when the carry changes', c);
  t.ok(/Total is where the ball finishes: it picks the club the shot pad suggests/.test(await t.text('#bagCard')), 'Setup says which column picks the club');
  await t.end(); fails += t.fails;

  // ---------- 4. "Where the strokes go" names only what luck does not explain
  t = await start({}); p = t.page; await t.open();
  /* rounds of par-3 holes: a tee shot that costs what the benchmark expects, then putts from 5 feet holed at the given rate */
  const load = (holes, rate, seed) => p.evaluate(([holes, rate, seed]) => {
    let s = seed; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const E = SGE.expected, p1 = 2 - E('grn', 5, 'h10'), hs = [];          // from 5 feet it is one putt or two: the share holed that scores exactly the benchmark
    let made = 0;
    for (let i = 0; i < holes; i++) {
      const want = rate == null ? p1 : rate, hit = Math.round(want * (i + 1)) > made; if (hit) made++;
      const y = 150 + Math.floor(rnd() * 20);
      hs.push({ cid: 'sdcc-caobas', n: 2, par: 3, yards: y, done: true, shots: [{ lie: 'tee', d: y, c: '7i' }, { lie: 'grn', d: 5, c: 'P' }].concat(hit ? [] : [{ lie: 'grn', d: 1, c: 'P' }]) });
    }
    const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); d.rounds = {};
    for (let i = 0; i < hs.length; i += 9) d.rounds['r' + i] = { id: 'r' + i, date: '2026-03-0' + (1 + i / 9 % 9), createdAt: i, updatedAt: 1, segs: [{ courseId: 'sdcc-caobas', name: 'SDCC Caobas', tee: 'Blue' }], holes: hs.slice(i, i + 9) };
    d.settings.baseline = 'h10'; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); return p1;
  }, [holes, rate, seed]);
  const card = async () => { await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#tabs button[data-view=stats]'); return p.evaluate(() => { const b = document.querySelector('#standOut'); return { text: b ? b.innerText.replace(/\s+/g, ' ') : '', red: [...b.querySelectorAll('.leak.l')].map(x => x.innerText.replace(/\s+/g, ' ')), blue: [...b.querySelectorAll('.leak.g')].map(x => x.innerText.replace(/\s+/g, ' ')) }; }); };
  const p1 = await load(36, null, 5); let k = await card();
  t.ok(!k.red.some(x => /3 to 6|putt/i.test(x)), `36 holes, 5-foot putts holed at the benchmark's own rate (${Math.round(100 * p1)}%): putting is not called a weak spot`, k);
  await load(9, 0.33, 5); k = await card();
  t.ok(!k.red.length && /No weak spot stands out from luck yet, over 9 holes logged in the app/.test(k.text) && /That could still be luck: about \d+ more shots like these would settle it/.test(k.text), '9 holes with a third of the 5-footers holed: said to be possibly luck, with how many more shots would settle it', k.text);
  await load(54, 0.33, 5); k = await card();
  const m = /([−-]\d\.\d+) per 18 holes, most likely between ([−-]\d\.\d+) and ([−-]\d\.\d+)\. 54 shots/.exec((k.red[0] || '').replace(/−/g, '-'));
  t.ok(k.red.length === 1 && /putt/i.test(k.red[0]) && m && +m[2] < +m[1] && +m[1] < +m[3] && +m[3] < 0, '54 holes of the same: named, with the range the true cost most likely lies in, all of it below zero', k);
  // the numbers on the card, worked out again by hand
  const by = await p.evaluate(() => { const sg = []; Object.values(JSON.parse(localStorage.getItem('strokeLedger.v1')).rounds).forEach(r => r.holes.forEach(h => { const e = SGE.expected('grn', 5, 'h10'); sg.push(h.shots.length === 2 ? e - 1 : e - 1 - SGE.expected('grn', 1, 'h10')); })); const n = sg.length, a = sg.reduce((x, y) => x + y, 0) / n, sd = Math.sqrt(sg.reduce((x, y) => x + (y - a) ** 2, 0) / (n - 1)), se = sd / Math.sqrt(n); return [a * 18, (a - 1.96 * se) * 18, (a + 1.96 * se) * 18, a / se]; });
  t.ok(m && near(+m[1], by[0], 0.006) && near(+m[2], by[1], 0.006) && near(+m[3], by[2], 0.006) && by[3] < -3, 'the cost and its range agree with the same sum done by hand', [m && m.slice(1), by]);
  await load(54, 1, 5); k = await card();
  t.ok(k.blue.some(x => /putt/i.test(x)) && !k.red.length, '54 holes with every 5-footer holed: named as a strength', k);
  await t.end(); fails += t.fails;
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
