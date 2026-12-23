/* One entry per hole: a whole hole in about seven taps, what it saves, what it scores, and where it shows up. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.min.js'));
const real = async t => Object.values((await t.data()).rounds).filter(r => !r.example).sort((a, b) => b.createdAt - a.createdAt);
const near = (a, b, tol = 0.006) => Math.abs(a - b) <= tol;
let fails = 0;
(async () => {
  let t = await start({ pins: true, post: true }), p = t.page, taps = 0;
  const tap = async sel => { taps++; await p.click(sel); };
  const q = (act, v) => tap(`#quick button[data-act=${act}][data-v="${v}"]`);
  const on = act => p.$$eval(`#quick button[data-act=${act}][aria-pressed=true]`, b => b.map(x => x.dataset.v).join());
  const top = () => p.evaluate(() => Math.round(document.querySelector('#quick').getBoundingClientRect().top));
  const E = (lie, d) => p.evaluate(([l, d]) => SGE.expected(l, d, 'h10'), [lie, d]);
  const hole = async i => (await real(t))[0].holes[i];
  const chip = s => +String(s).replace('−', '-').replace('+', '');
  await t.open();

  // ---------- 1. choosing it
  t.ok(await p.getAttribute('button[data-act=nrLog][data-v=shot]', 'aria-pressed') === 'true', 'a new round logs every shot unless the golfer chooses otherwise');
  await p.click('button[data-act=nrLog][data-v=hole]'); await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady();
  t.ok((await real(t))[0].log === 'hole' && await p.locator('#quick').count() === 1 && await p.locator('form.pad').count() === 0, 'one entry per hole: the entry card takes the place of the shot pad');
  await p.click('button[data-act=qGo]');
  const fit = await p.evaluate(() => [document.querySelector('#quick').getBoundingClientRect().top, document.querySelector('#quick button[data-act=qOk]').getBoundingClientRect().bottom, document.querySelector('#tabs').getBoundingClientRect().top, Math.min(...[...document.querySelectorAll('#quick .qb')].map(b => b.getBoundingClientRect().height)), Math.min(...[...document.querySelectorAll('#quick .qb')].map(b => b.getBoundingClientRect().width))]);
  t.ok(fit[0] >= 0 && fit[1] < fit[2], 'Log on the photo jumps to the card, and all its questions fit on an iPhone screen in Safari', fit.map(Math.round));
  t.ok(fit[3] >= 40 && fit[4] >= 40, 'every button is at least 40 by 40', fit.slice(3).map(Math.round));

  // ---------- 2. a hole, tap by tap: par 4, right rough, water, on in 4, two putts from 25 feet, double
  t.ok(await on('qC') === '' && await p.locator('#qGuess').count() === 0, 'before the tee shot is answered no club is picked out');
  const y0 = await top();
  await q('qT', 2);
  t.ok(await on('qC') === 'D' && await p.locator('#qGuess').count() === 1, 'tee shot answered: the club is filled in and marked as a guess');
  let h = await hole(0);
  t.ok(h.card.t === 2 && h.card.c === 'D' && h.card.cg === 1 && !h.done, 'each tap is saved at once; the hole is not finished yet', h);
  t.ok((await t.text('.strip .hb.cur')).includes('·'), 'the hole strip shows it has been started');
  await q('qC', '3W'); h = await hole(0);
  t.ok(h.card.c === '3W' && !h.card.cg && await p.locator('#qGuess').count() === 0, 'tapping the real club replaces the guess');
  await q('qPen', 'W'); await q('qTp', 1); await q('qFp', 25); await q('qP', 2); await q('qS', 6);
  t.ok(await top() === y0, 'the buttons never move under the thumb', [y0, await top()]);
  h = await hole(0);
  t.ok(h.done && JSON.stringify(h.card) === JSON.stringify({ s: 6, p: 2, t: 2, pen: 'W', c: '3W', tp: 1, fp: 25 }) || (h.card.s === 6 && h.card.p === 2 && h.card.t === 2 && h.card.pen === 'W' && h.card.tp === 1 && h.card.fp === 25), 'saved: score 6, two putts from 25 feet, tee shot right, water off the tee', h.card);
  const eT = await E('tee', h.yards), e25 = await E('grn', 25);
  let line = await p.locator('#quick .sub').first().textContent();
  let m = /Strokes gained: (\S+) getting on the green, (\S+) putting/.exec(line);
  t.ok(m && near(chip(m[1]), eT - 6 - (e25 - 2)) && near(chip(m[2]), e25 - 2) && near(chip(await t.text('#quick .sgc')), eT - 6), `strokes gained by hand: total ${(eT - 6).toFixed(2)}, putting ${(e25 - 2).toFixed(2)}, the rest getting on the green`, [line, await t.text('#quick .sgc')]);
  t.ok(await p.evaluate(() => S === undefined, null).catch(() => true) && (await p.locator('.strip .hb.cur').getAttribute('data-i')) === '0', 'one question left: still on hole 1');
  await q('qOk', 0);
  t.ok((await p.locator('.strip .hb.cur').getAttribute('data-i')) === '1' && /Hole 1 saved: 6, 2 putts from 25 feet\./.test(await t.text('#advNote')) && await p.evaluate(() => scrollY) === 0, 'the last answer moves on to hole 2, at its photo, and says what was saved', await t.text('#advNote'));

  // ---------- 3. corrections
  await p.click('#advNote button');
  t.ok((await p.locator('.strip .hb.cur').getAttribute('data-i')) === '0' && Math.abs(await top()) < 60, 'Change it goes back to the hole, at its card', await top());
  await q('qS', 5); h = await hole(0);
  t.ok(h.card.s === 5 && (await p.locator('.strip .hb.cur').getAttribute('data-i')) === '0', 'a corrected score is saved and the app stays on the hole');
  await q('qPen', 'W'); await q('qPen', 'O'); h = await hole(0);
  t.ok(h.card.pen === 'WWO' && /leaves no stroke to reach the green/.test(await t.text('#quick .err')), 'a score that cannot be: 5 with two putts and three penalty strokes', [h.card, await t.text('#quick')]);
  await q('qPen', 'W'); await q('qPen', 'O'); await q('qPen', 'O'); h = await hole(0);
  t.ok(h.card.pen === '' && !h.card.tp && await p.locator('#quick .err').count() === 0, 'a third tap on a penalty clears it', h.card);
  await q('qS', 5); h = await hole(0);
  t.ok(!h.done && h.card.s === 0, 'tapping the score again takes it off: the hole is open again');
  await q('qS', 5); await p.click('.strip button[data-i="0"]'); await p.click('#quick button[data-act=hole]');
  t.ok((await p.locator('.strip .hb.cur').getAttribute('data-i')) === '1' && await p.evaluate(() => scrollY) === 0, 'Next hole goes on, to the top of the next hole');

  // ---------- 4. par 3, holed from off the green, and a high score
  t.ok((await p.$$eval('#quick button[data-act=qT]', b => b.map(x => x.textContent))).join() === 'Left,Green,Right,Short,Long', 'a par 3 asks where the tee shot finished around the green');
  await q('qT', 4);
  t.ok(await on('qC') === '4H', 'par 3 of 188 yards: the club guess is the one whose total fits');
  await q('qP', 0); h = await hole(1);
  t.ok(h.card.p === 0 && await p.locator('#quick .qoff').count() === 1, 'no putt: the first putt is not asked');
  await q('qS', 2); await q('qOk', 1);
  h = await hole(1);
  let a = await p.evaluate(h => SGE.analyzeHole(h, 'h10', { argYards: 50, wedgeYards: 150 }), h);
  t.ok(a.done && a.two.putt === 0 && near(a.two.green, await E('tee', h.yards) - 2, 1e-9) && a.gir === false && (await p.locator('.strip .hb.cur').getAttribute('data-i')) === '2', 'chipped in for 2: putting 0, all the gain in getting on the green, and on to hole 3', a);
  await q('qT', 3); await q('qFp', 60); await q('qP', 3); await tap('#quick button[data-act=qMore]'); await q('qS', 10); await q('qOk', 0);
  t.ok((await hole(2)).card.s === 10, 'scores beyond +4 are behind the … button');

  // ---------- 5. clearing, switching to every shot and back
  await p.click('.strip button[data-i="3"]'); await q('qT', 1); await p.click('button[data-act=ask][data-v=qClear]'); await p.click('button[data-act=qClear]'); h = await hole(3);
  t.ok(!h.card && !h.done && h.ok == null && await on('qT') === '', 'Clear this hole empties it');
  await p.click('#quick button[data-act=logMode]');
  t.ok(await p.locator('form.pad').count() === 1 && await p.locator('#quick').count() === 0 && (await real(t))[0].log === undefined, 'an untouched hole can be logged shot by shot instead');
  const shot = async (club, lie, d) => { await p.click(`button[data-act=padClub][data-v="${club}"]`); await p.click(`button[data-act=padLie][data-v=${lie}]`); await p.fill('#pad-d', String(d)); await p.click('form[data-sub=addShot] button[type=submit]'); };
  await shot('D', 'fwy', 140); await shot('8i', 'grn', 20); await p.click('button[data-act=putts][data-v="2"]');
  await p.click('#okRow button[data-v="1"]'); h = await hole(3);
  t.ok(h.shots.length === 4 && h.ok === 1 && !h.card, 'a hole logged shot by shot is asked the same question once it is holed', h.ok);
  await p.click('.strip button[data-i="0"]');
  t.ok(await p.locator('#quick').count() === 1 && await p.locator('form.pad').count() === 0, 'holes logged in one entry keep their card');
  await p.click('.strip button[data-i="4"]'); await p.click('button[data-act=logMode][data-v=hole]');
  t.ok(await p.locator('#quick').count() === 1, 'and back to one entry per hole');

  // ---------- 6. the round's numbers: both kinds of hole together
  const all = await p.evaluate(r => { const o = { argYards: 50, wedgeYards: 150 }, a = SGE.analyzeRound(r, 'h10', o); return { score: a.score, done: a.done, two: a.two, all: a.all, putts: a.putts, gir: a.gir, hs: a.hs.map(x => [x.quick, x.c, x.fp, x.putts, x.ok, x.dir]) }; }, (await real(t))[0]);
  t.ok(all.done === 4 && all.score === 5 + 2 + 10 + 4 && all.two.n === 4 && near(all.two.tot, all.all.sg, 1e-9), 'four holes, 21 strokes, and the two-way split adds up to the total', all);
  const bars = await p.$$eval('.bars .bar-row', b => b.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  t.ok(bars.length === 3 && /^To the green/.test(bars[0]) && /^Putting/.test(bars[1]) && near(chip(bars[0].split(' ').pop()), all.two.green) && near(chip(bars[1].split(' ').pop()), all.two.putt), 'This round: getting to the green, putting, total', bars);

  // ---------- 7. the photo measures, and saves nothing
  const spot = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(g.t, SLMap.bearing(g.t, c), 200)); }, geo[4]);
  const want = await p.evaluate(([g, s]) => [Math.round(SLMap.dist(g.t, s)), Math.round(SLMap.dist(s, SLMap.centroid(g.g)))], [geo[4], spot]);
  await t.tapMap(spot);
  t.ok(await p.locator('#measMsg').isVisible() && new RegExp(`The pin is (${want[0] - 1}|${want[0]}|${want[0] + 1}) yards from the tee and (${want[1] - 1}|${want[1]}|${want[1] + 1}) from the middle of the green`).test(await t.text('#measMsg')) && !(await hole(4)).card, 'a tap on the photo measures from the tee and to the green, and saves nothing', [await t.text('#measMsg'), want]);
  await p.click('.strip button[data-i="6"]');
  t.ok(!await p.locator('#measMsg').isVisible(), 'the pin stays with its hole');

  // ---------- 8. today's tee on a par 3 counts
  const p3 = geo.findIndex((g, i) => i > 4 && [3].includes([4, 3, 4, 4, 5, 3, 4, 5, 4][i]));
  await p.click(`.strip button[data-i="${p3 < 0 ? 5 : p3}"]`); await t.mapReady();
  const i3 = p3 < 0 ? 5 : p3, h3 = await hole(i3);
  if (h3.par === 3) {
    const tee2 = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(g.t, SLMap.bearing(g.t, c), 25)); }, geo[i3]);
    await t.dragMarker('.mk-tee', tee2); h = await hole(i3);
    const straight = await p.evaluate(([g, a]) => Math.round(SLMap.dist(a, SLMap.centroid(g.g))), [geo[i3], tee2]);
    t.ok(Math.abs(h.ty - straight) <= 4 && await p.locator('button[data-act=resetTee]').count() === 1, 'par 3 with its tee moved up 25 yards: the hole plays shorter today', [h.ty, straight, h3.yards]);
    await q('qT', 3); await q('qFp', 10); await q('qP', 1); await q('qS', 2); h = await hole(i3);
    a = await p.evaluate(h => SGE.analyzeHole(h, 'h10', { argYards: 50, wedgeYards: 150 }), h);
    t.ok(near(a.sgTot, await E('tee', h.ty) - 2, 1e-9), "and strokes gained use today's yardage");
  }
  await t.end(); fails += t.fails;

  // ---------- 9. stats from rounds logged in one entry, against sums done here
  t = await start({ post: true }); p = t.page; await t.open();
  const mk = (n, seed) => { let s = seed; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
    const Y = [391, 188, 520, 402, 385, 172, 410, 530, 366], P = [4, 3, 5, 4, 4, 3, 4, 5, 4], FP = [3, 5, 8, 12, 15, 20, 25, 30, 40], hs = [];
    for (let i = 0; i < n; i++) { const k = i % 9, par = P[k], fp = FP[Math.floor(rnd() * 9)], putts = rnd() < (fp < 7 ? .6 : fp < 13 ? .3 : .08) ? 1 : rnd() < (fp > 24 ? .3 : .1) ? 3 : 2, reach = par - 2 + (rnd() < .35 ? 0 : rnd() < .7 ? 1 : 2), ok = rnd() < .6 ? 1 : 0, dir = [1, 2, 3, 3, 5][Math.floor(rnd() * 5)];
      hs.push({ cid: 'sdcc-caobas', n: k + 1, par, yards: Y[k], shots: [], done: true, ok, card: { s: reach + putts + (ok ? 0 : rnd() < .5 ? 1 : 0), p: putts, t: dir, pen: '', fp, c: rnd() < .7 ? 'D' : '3W', ...(rnd() < .1 ? { tp: 1, pen: 'W' } : {}) } }); }
    hs.forEach(h => { if (h.card.pen) h.card.s += 1; }); return hs; };
  const load = hs => p.evaluate(hs => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); d.rounds = {}; for (let i = 0; i < hs.length; i += 9) d.rounds['r' + i] = { id: 'r' + i, date: '2026-0' + (3 + Math.floor(i / 81)) + '-0' + (1 + i / 9 % 9), createdAt: i, updatedAt: 1, log: 'hole', segs: [{ courseId: 'sdcc-caobas', name: 'SDCC Caobas', tee: 'Blue' }], holes: hs.slice(i, i + 9) }; d.settings.baseline = 'h10'; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }, hs);
  const H = mk(72, 11); await load(H); await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#tabs button[data-view=stats]'); await p.click('button[data-act=statRange][data-v=all]');
  const exp = await p.evaluate(hs => hs.map(h => ({ tee: SGE.expected('tee', h.yards, 'h10'), fp: SGE.expected('grn', h.card.fp, 'h10') })), H);
  const rec = H.map((h, i) => ({ par: h.par, c: h.card.c, t: h.card.t, tp: h.card.tp, ok: h.ok, over: h.card.s - h.par, fp: h.card.fp, putts: h.card.p, sg: exp[i].tee - h.card.s, putt: exp[i].fp - h.card.p })).map(x => Object.assign(x, { green: x.sg - x.putt }));
  const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0), avg = (xs, f) => sum(xs, f) / xs.length;
  const rows = async sel => p.$$eval(sel + ' tbody tr', tr => tr.map(r => [...r.children].map(c => c.innerText.trim())));
  const b2 = await p.$$eval('.bars .bar-row', b => b.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  t.ok(b2.length === 3 && near(chip(b2[0].split(' ').pop()), sum(rec, x => x.green) / 72 * 18) && near(chip(b2[1].split(' ').pop()), sum(rec, x => x.putt) / 72 * 18) && near(chip(b2[2].split(' ').pop()), sum(rec, x => x.sg) / 72 * 18), 'Stats, 72 holes: to the green, putting and total per 18 agree with the sums done here', b2);
  const tq = await rows('#teeQuick'), D = rec.filter(x => x.par >= 4 && x.c === 'D'), rD = tq.find(r => r[0] === 'Driver');
  t.ok(rD && +rD[1] === D.length && rD[2] === Math.round(100 * D.filter(x => x.t === 3).length / D.length) + '%' && rD[4] === Math.round(100 * D.filter(x => x.t === 2).length / D.length) + '%' && rD[5] === Math.round(100 * D.filter(x => x.tp).length / D.length) + '%' && near(chip(rD[6]), avg(D, x => x.over), 0.051) && near(chip(rD[7]), avg(D, x => x.sg)), 'Tee clubs: holes, fairways, misses, penalties, score and strokes gained with the driver', [rD, D.length]);
  const fp = await rows('#fpTable'), long = rec.filter(x => x.fp > 20 && x.fp <= 30), rL = fp.find(r => r[0] === '20–30');
  t.ok(rL && +rL[1] === long.length && near(+rL[2], avg(long, x => x.putts)) && rL[5] === Math.round(100 * long.filter(x => x.putts > 2).length / long.length) + '%', 'First putts by length: 20 to 30 feet', [rL, long.length]);
  const Y = rec.filter(x => x.ok), N = rec.filter(x => !x.ok), sd = xs => { const a = avg(xs, x => x.sg); return Math.sqrt(sum(xs, x => (x.sg - a) ** 2) / (xs.length - 1)); }, d = avg(Y, x => x.sg) - avg(N, x => x.sg), se = Math.sqrt(sd(Y) ** 2 / Y.length + sd(N) ** 2 / N.length);
  const dec = (await t.text('#decisions')).replace(/\s+/g, ' ').replace(/−/g, '-');
  t.ok(dec.includes(`${Y.length} of 72`) && dec.includes(`The difference is ${Math.abs(d).toFixed(2)} a hole`) && dec.includes(`between ${(d - 1.96 * se > 0 ? '+' : '') + (d - 1.96 * se).toFixed(2)} and ${(d + 1.96 * se > 0 ? '+' : '') + (d + 1.96 * se).toFixed(2)}`), 'Decisions: the share, the difference a hole and its likely range', [dec, d, d - 1.96 * se, d + 1.96 * se]);
  t.ok(await p.locator('#standOut').count() === 1 && /72 holes logged in the app|per 18 holes/.test(await t.text('#standOut')), 'Where the strokes go works from one-entry rounds too', await t.text('#standOut'));
  await p.click('button[data-act=trend][data-v=putt]');
  t.ok(/length of the first putt/.test(await t.text('#view')) && await p.locator('.chartbox svg path').count() > 0, 'Round by round: putting has bars from one-entry rounds');
  await p.click('button[data-act=trend][data-v=ott]');
  t.ok(/No shot-logged rounds in this filter yet/.test(await t.text('#view')), 'and the tee shots honestly have none');
  await load(H.slice(0, 9)); await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#tabs button[data-view=stats]');
  t.ok(/Once there are 10 holes of each kind/.test(await t.text('#decisions')), 'nine holes: no comparison of decisions yet');
  await p.click('#tabs button[data-view=courses]'); await p.click('.chips button[data-id="sdcc-caobas"]'); await p.click('button[data-act=openHole][data-n="1"]');
  t.ok(/Tee club/i.test(await t.text('.detail')) && (await t.text('.detail')).includes(H[0].card.c === 'D' ? 'Driver' : '3-wood'), "a hole's history lists the tee clubs from one-entry rounds", await t.text('.detail'));

  // ---------- 10. files: a backup keeps it all, odd values are tidied, a scorecard of the same round is left out
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); Object.assign(d.rounds.r0.holes[0].card, { fp: '<img src=x onerror=alert(1)>', c: '<b>x</b>', s: '5' }); d.rounds.r0.holes[0].ok = 'yes'; localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); });
  await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#tabs button[data-view=rounds]'); await p.click('.rcard[data-id="r0"]');
  t.ok(await p.locator('#view img, #view b b').count() === 0 && (await p.locator('#quick').count()) === 1, 'odd values in a file never reach the page as code');
  await load(H.slice(0, 9)); await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#setupBtn');
  const book = (rows, name) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Scorecards'); const f = path.join(__dirname, 'out', name); fs.writeFileSync(f, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })); return f; };
  const card = (date, f) => H.slice(0, 9).map((h, i) => ({ Date: date, Course: 'SDCC Caobas', Tee: 'Blue', Hole: i + 1, Par: h.par, Yards: h.yards, Score: f(h.card.s, i), Putts: h.card.p }));
  const pick = async f => { await p.setInputFiles('#tg-file', f); await p.waitForFunction(() => /Import \d+ round|Nothing new to import/.test(document.querySelector('#tg-file').closest('section').textContent), null, { timeout: 20000 }); return (await p.locator('#tg-file').evaluate(el => el.closest('section').innerText)).replace(/\s+/g, ' '); };
  let s = await pick(book(card('2026-03-01', x => x), 't13-same.xlsx'));
  t.ok(/Nothing new to import/.test(s) && /1 round you logged in this app is left out, so it does not count twice/.test(s), 'a scorecard file with a round already logged here: left out, and said so', s);
  await p.click('button[data-act=grintCancel]');
  s = await pick(book(card('2026-03-01', (x, i) => i === 2 ? x + 1 : x), 't13-one-off.xlsx'));
  t.ok(/Nothing new to import/.test(s), 'also when one score was corrected in the other app');
  await p.click('button[data-act=grintCancel]');
  s = await pick(book(card('2026-03-02', x => x), 't13-other-day.xlsx'));
  t.ok(/Import 1 round/.test(s), 'the same scores on another day are another round', s);
  await p.click('button[data-act=grintCancel]');
  s = await pick(book(card('2026-03-01', (x, i) => i % 2 ? x + 1 : x), 't13-second-round.xlsx'));
  t.ok(/Import 1 round/.test(s), 'and so is a second round that day with other scores', s);
  await t.end(); fails += t.fails;
  console.log('taps on hole 1 to 3 with every correction above:', taps);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
