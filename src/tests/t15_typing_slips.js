/* A slip of the thumb: numbers nobody means to type. Every box keeps its old number, and no screen locks up over a green a thousand yards wide. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const SOON = 2500;          // ms for one redraw. It takes a tenth of that; the search used to run for half a minute
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let fails = 0;
(async () => {
  let t, p;
  /** Run something on the page and say how long it took. A page that has locked up does not answer: then null. */
  const timed = (f, arg) => Promise.race([p.evaluate(`(() => { const t0 = performance.now(), r = (${f})(${JSON.stringify(arg === undefined ? null : arg)}); return { ms: performance.now() - t0, r }; })()`), new Promise(z => setTimeout(() => z(null), 8000))]);
  const type = (id, v) => timed(`([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); return document.getElementById(id).value; }`, [id, v]);
  const press = sels => timed(`sels => sels.forEach(s => { const e = document.querySelector(s); if (e) e.click(); })`, sels);
  const quick = x => !!x && x.ms < SOON;
  const SLIPS = ['3000', '1e9', '-5', 'abc', ''];

  // ---------- 1. the Aim tab
  t = await start({ geo: null }); p = t.page; await t.open();
  for (const [mode, ids] of [['ap', ['a-gw', 'a-gd', 'a-px', 'a-py', 'a-dist']], ['tee', ['t-len', 't-fw', 't-l1', 't-r1']]]) {
    await press(['#tabs button[data-view=aim]', `button[data-act=aimMode][data-v=${mode}]`]);
    const bad = []; let locked = false;
    for (const id of ids) { const was = await p.inputValue('#' + id); for (const v of SLIPS) { const x = await type(id, v); if (!x) { locked = id + ' ' + v; break; } if (x.r !== was || !quick(x)) bad.push([id, v, x]); } if (locked) break; }
    t.ok(!locked && !bad.length, `${mode === 'ap' ? 'approach' : 'tee shot'}: ${SLIPS.length} slips in each of ${ids.length} boxes, and every box keeps its number`, locked || bad);
    if (locked) { console.log('  the page is locked: the rest is skipped'); fails += t.fails + 1; process.exit(1); }
  }
  await press(['button[data-act=aimMode][data-v=ap]']);
  const real = []; for (const [id, v] of [['a-gw', '45'], ['a-gd', '52,5'], ['a-px', '0'], ['a-py', '9'], ['a-dist', '212']]) real.push((await type(id, v)).r);
  t.ok(same(real, ['45', '52.5', '0', '9', '212']), 'real numbers still go in, a decimal comma and a zero included', real);
  const big = [await type('a-gw', '80'), await type('a-gd', '80')];
  t.ok(big.every(quick) && big.every(x => x.r === '80'), 'the largest green a box takes is worked out at once', big);
  t.ok(/^Aim /.test(await t.text('.reco')), 'and gets its answer', await t.text('.reco'));
  await t.end(); fails += t.fails;

  // ---------- 2. out of bounds everywhere, and shots that sit 60 yards right: no aim stays in play, and the answer is still a number
  t = await start({ geo: null }); p = t.page; await t.open(); await p.click('#setupBtn');
  for (let i = 0; i < (await t.data()).settings.bag.length - 1; i++) { await type(`bag-lat-${i}`, '2'); await type(`bag-depth-${i}`, '2'); await type(`bag-side-${i}`, '60 R'); }
  const words = async () => (await p.innerText('#view')).match(/.{0,30}\b(NaN|Infinity|undefined)\b.{0,30}/);
  await press(['#tabs button[data-view=aim]', 'button[data-act=aimMode][data-v=tee]']);
  for (const [id, v] of [['t-fw', '5'], ['t-l1', '0'], ['t-r1', '0'], ['t-lt', 'ob'], ['t-rt', 'ob']]) await type(id, v);
  t.ok(!(await words()) && /Expected score \d/.test(await t.text('.reco')), 'tee shot: a score for every club, however bad', [await words(), await t.text('.reco')]);
  await press(['button[data-act=aimMode][data-v=ap]']);
  for (const [id, v] of [['a-gw', '8'], ['a-gd', '8'], ['a-left', 'ob'], ['a-right', 'ob'], ['a-short', 'ob'], ['a-long', 'ob']]) await type(id, v);
  t.ok(!(await words()) && /Expected \d/.test(await t.text('.reco')), 'approach: the same', [await words(), await t.text('.reco')]);
  await t.end(); fails += t.fails;

  // ---------- 3. the bag, and the screens that use it
  t = await start({ pins: true, geo: null }); p = t.page; await t.open(); await p.click('#setupBtn');
  const n = (await t.data()).settings.bag.findIndex(c => c.id === 'PW'), D = (await t.data()).settings.bag.findIndex(c => c.id === 'D'), club = async i => (await t.data()).settings.bag[i];
  await type(`bag-carry-${n}`, '111'); const before = await club(n), bad = [];
  for (const k of ['carry', 'total', 'lat', 'depth']) for (const v of SLIPS) { const x = await type(`bag-${k}-${n}`, v); if (!x || +x.r !== before[k]) bad.push([k, v, x]); }
  t.ok(!bad.length && same(await club(n), before), 'in the bag too: the club stays as it was', bad);
  const own = []; for (const [k, v] of [['carry', '305'], ['total', '330'], ['lat', '42'], ['depth', '38']]) own.push((await type(`bag-${k}-${D}`, v)).r);
  t.ok(same(own, ['305', '330', '42', '38']), 'a long hitter, and a wild one, can type the truth', own);
  const plan6 = ['#tabs button[data-view=courses]', '.chips button[data-id="sdcc-caobas"]', 'button[data-act=gpOpen]', '.strip button[data-n="6"]'];
  /** Water beside the green of Caobas 6, so that the search has the most to do. */
  const water = () => p.evaluate(h => { const c = SLMap.centroid(h.g), d = JSON.parse(localStorage.getItem('strokeLedger.v1')), x = d.courses.list.find(k => k.id === 'sdcc-caobas').holes[5], q = (u, v) => SLMap.r6(SLMap.toLL(c, [u, v])); x.geo = { t: h.t, g: h.g, u: 1, h: [{ k: 'w', p: [q(14, -40), q(50, -40), q(50, 20), q(14, 20)] }] }; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }, geo[5]);
  await water(); await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#setupBtn');
  for (let i = 0; i < (await t.data()).settings.bag.length - 1; i++) await type(`bag-total-${i}`, '1');          // every club one yard long, as when a 6 or a 0 gets lost: the pattern was stretched 143 times
  let x = await press(plan6);
  t.ok(quick(x) && /Game plan/i.test(await t.text('#view')), 'clubs that go one yard do not lock the game plan', x);
  await t.end(); fails += t.fails;

  // ---------- 4. a file with such numbers in it
  t = await start({ pins: true, geo: null }); p = t.page; await t.open(); await p.click('#setupBtn'); await type(`bag-carry-${n}`, '112'); await water();
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); d.settings.bag.forEach(c => { if (c.id === 'P') return; Object.assign(c, { lat: 99999, depth: 1e300, side: -500 }); }); d.settings.bag[0].carry = 1e9; d.settings.bag[0].total = 5e5; d.settings.bag[1].carry = -40; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); });
  await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#setupBtn');
  const got = await p.evaluate(() => ['carry-0', 'total-0', 'lat-0', 'depth-0', 'side-0', 'carry-1'].map(k => document.getElementById('bag-' + k).value));
  t.ok(same(got, ['400', '400', '80', '80', '60 L', '0']), 'a saved bag with impossible numbers is brought back inside the limits', got);
  x = await press(plan6);
  t.ok(quick(x) && /%/.test(await t.text('#gpReco')), 'and the game plan still opens', x);
  x = await press(['button[data-act=gpClose]', '#tabs button[data-view=aim]', 'button[data-act=aimMode][data-v=ap]']);
  t.ok(quick(x) && /^Aim /.test(await t.text('.reco')), 'and so does Aim', x);
  await t.end(); fails += t.fails;
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
