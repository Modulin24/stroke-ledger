/* Keeping the golfer's data safe, and the small wrongs found in the December 2026 review: two open windows, damaged or unreadable data,
   a device that will not save, adding a backup to what is there, the date of a new round, a hole with no yardage, and the suggested club. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const reals = async t => Object.values((await t.data()).rounds).filter(r => !r.example);
const save = async (p, lie, d) => { await p.click(`button[data-act=padLie][data-v=${lie}]`); await p.fill('#pad-d', String(d)); await p.click('form[data-sub=addShot] button[type=submit]'); };
const pressed = p => p.$$eval('button[data-act=padClub][aria-pressed=true]', b => b.map(x => x.dataset.v).join());
const noHint = p => p.evaluate(() => { localStorage.setItem('strokeLedger.hint', '1'); localStorage.setItem('strokeLedger.bagHint', '1'); });
const newRound = async (p, c) => { if (c) await p.selectOption('#nr-c1', c); await p.click('form[data-sub=newRound] button[type=submit]'); };
const card = (id, date, s, up) => ({ id, src: 'grint', date, createdAt: 1, updatedAt: up, notes: '', segs: [{ courseId: 'sdcc-pinos', name: 'SDCC Pinos', tee: 'White' }], holes: [{ cid: 'sdcc-pinos', n: 1, par: 4, yards: 260, shots: [], done: true, card: { s, p: 2, t: 3, pen: '' } }] });
let fails = 0;
(async () => {
  // ---------- 1. two windows of the app on one device
  let t = await start({ geo: null }), p = t.page;
  await t.open(); await noHint(p); await p.reload(); await p.waitForSelector('#nr-date');
  const q = await t.ctx.newPage(); await q.goto(t.base); await q.waitForSelector('#tabs button');
  await newRound(p, 'sdcc-caobas'); await save(p, 'fwy', 150); await q.waitForTimeout(200);
  t.ok(await q.locator('.rcard').count() === 2, 'a round started in one window shows up in the other by itself', await q.locator('.rcard').count());
  await q.click('#setupBtn'); await q.fill('#bag-carry-0', '260'); await q.locator('#bag-carry-0').blur(); await q.waitForTimeout(200);
  let d = await t.data();
  t.ok((await reals(t)).length === 1 && (await reals(t))[0].holes[0].shots.length === 1 && d.settings.bag[0].carry === 260, 'a change in the second window keeps the round logged in the first', Object.keys(d.rounds));
  await save(p, 'grn', 20); d = await t.data();
  t.ok(d.settings.bag[0].carry === 260 && (await reals(t))[0].holes[0].shots.length === 2, 'and the first window keeps the bag changed in the second');
  // practice mode in one window while the other saves
  await q.click('#tabs button[data-view=guide]'); await q.click('button[data-act=practiceOn]');
  await save(p, 'grn', 2); await q.waitForTimeout(200); await q.click('button[data-act=practiceOff]'); await q.waitForTimeout(150);
  t.ok((await reals(t))[0].holes[0].shots.length === 3, 'leaving practice mode in one window does not undo what the other saved meanwhile', (await reals(t))[0].holes[0].shots.length);
  await q.close();

  // ---------- 2. deleting the tee shot, and a re-hit from the tee
  await p.click('button[data-act=editShot][data-i="0"]'); await p.click('button[data-act=delShot][data-i="0"]');
  let h = (await reals(t))[0].holes[0];
  t.ok(h.shots[0].lie === 'tee' && h.shots[0].d === 391 && h.shots.length === 2, 'delete the first shot and the hole still starts on the tee', h.shots);
  await p.click('.strip button[data-i="2"]');
  const first = await pressed(p); await p.click('button[data-act=rehit]');
  t.ok(first === 'D' && await pressed(p) === 'D', 'after OB off the tee the re-hit suggests the tee club again, not the club for 366 yards from the fairway', [first, await pressed(p)]);
  await p.click('button[data-act=closeRound]');
  await t.end(); fails += t.fails;

  // ---------- 3. a hole with no yardage
  t = await start({ geo: null }); p = t.page;
  await t.open(); await noHint(p); await p.reload(); await p.waitForSelector('#nr-date');
  await p.click('#tabs button[data-view=courses]'); await p.fill('#ac-name', 'New place'); await p.click('form[data-sub=addCourse] button[type=submit]');
  await p.click('#tabs button[data-view=rounds]'); await p.selectOption('#nr-c1', { label: 'New place (9)' }); await newRound(p);
  await save(p, 'fwy', 150);
  t.ok(/how many yards the hole plays/.test(await t.text('.err')) && (await reals(t))[0].holes[0].shots.length === 0, 'no yardage on the card: the app asks for it instead of scoring a 0-yard hole');
  await p.fill('#pad-d0', '38'); await save(p, 'fwy', 150);
  await p.click('button[data-act=editShot][data-i="0"]'); await p.fill('#ed-d0', '380'); await p.locator('#ed-d0').blur(); await p.waitForTimeout(80);
  d = await t.data(); h = (await reals(t))[0].holes[0];
  t.ok(h.yards === 380 && h.shots[0].d === 380 && d.courses.list.find(c => c.name === 'New place').tees[0].yards[0] === 380, 'the number typed (and corrected) is kept on the hole and on the course card', [h.yards, h.shots[0].d]);
  const sg = await p.evaluate(h => SGE.analyzeHole(h, 'h10', { argYards: 50, wedgeYards: 150 }).shots[0].sg, h);
  t.ok(sg > -1 && sg < 1, 'the tee shot is scored from 380 yards', sg);
  await p.click('button[data-act=closeRound]'); await p.selectOption('#nr-c1', { label: 'New place (9)' }); await newRound(p);
  t.ok(await p.inputValue('#pad-d0') === '380', 'the next round there starts with that yardage');
  await p.click('button[data-act=closeRound]');

  // ---------- 4. damaged, foreign and unreadable data
  const n0 = (await reals(t)).length;
  await p.click('#setupBtn'); await p.fill('#backup', 'not a backup'); await p.click('button[data-act=ask][data-v=restore]');
  t.ok(/not a WEEK backup\. Nothing was changed/.test(await t.text('#bkCard')) && await p.locator('button[data-act=restore]').count() === 0, 'text that is not a backup is refused before anything is asked');
  await p.click('#bkCard button[data-act=cancel]');
  await p.fill('#backup', '{"app":"stroke-ledger","v":1,"settings":{"bag":[null,{"id":"D","name":"Driver","carry":"240"}]},"courses":{"list":[null,{"id":"z","name":"Z","tees":[null],"holes":[null,{"par":"3"}]}]},"rounds":{"x":null}}');
  await p.click('button[data-act=ask][data-v=restore]'); await p.click('button[data-act=mergeBackup]');
  d = await t.data();
  t.ok((await reals(t)).length === n0 && d.courses.list.some(c => c.id === 'z' && c.holes.length === 1 && c.holes[0].par === 3), 'a backup with damaged parts loads what is good and removes nothing', [(await reals(t)).length, n0]);
  for (const v of ['rounds', 'stats', 'courses', 'aim']) { await p.click(`#tabs button[data-view=${v}]`); }
  t.ok(!/NaN|undefined/.test(await t.text('#view')), 'and every tab still draws');
  await p.click('#setupBtn');
  await p.fill('#backup', JSON.stringify({ app: 'stroke-ledger', v: 1, settings: { bag: [{ id: 'D', name: '<b id=x1>D</b>', carry: '<img src=x onerror="window.__ran=1">', total: 1, lat: 1, depth: 1 }] }, courses: { list: [{ id: 'y', name: '<img src=x onerror="window.__ran=1">', defaultTee: 'W', tees: [{ name: 'W', yards: ['<img src=x onerror="window.__ran=1">'] }], holes: [{ par: '<img src=x onerror="window.__ran=1">', hcp: '<i>' }] }] },
    rounds: { r1: { date: '<img src=x onerror="window.__ran=1">', segs: [], holes: [{ cid: 'y', n: 1, par: 4, yards: '<img src=x onerror="window.__ran=1">', shots: [{ lie: '<img src=x onerror="window.__ran=1">', d: '<img src=x onerror="window.__ran=1">', c: '<img src=x onerror="window.__ran=1">' }], next: { lie: 'grn', d: '<img src=x onerror="window.__ran=1">' } }] } } }));
  await p.click('button[data-act=ask][data-v=restore]'); await p.click('button[data-act=restore]');
  for (const v of ['courses', 'stats', 'best', 'aim', 'rounds']) { await p.click(`#tabs button[data-view=${v}]`); await p.waitForTimeout(40); }
  await p.click('.rcard'); await p.waitForTimeout(150);
  t.ok(!(await p.evaluate(() => window.__ran)), 'code hidden in a backup file never runs');
  await t.end(); fails += t.fails;

  t = await start({ geo: null }); p = t.page;
  await t.open(); await noHint(p);
  await p.evaluate(() => localStorage.setItem('strokeLedger.v1', '{"settings":{"baseline":"h10"},"rounds":{"a":{"id":"a"')); await p.reload(); await t.list();
  t.ok((await p.evaluate(() => localStorage.getItem('strokeLedger.unreadable') || '')).includes('"rounds":{"a"') && /could not be read/.test(await t.text('#badData')), 'saved data that cannot be read is kept aside, and the golfer is told');
  const dl = p.waitForEvent('download'); await p.click('button[data-act=badSave]'); const f = await dl;
  t.ok(/unreadable data/.test(f.suggestedFilename()), 'and it can be saved as a file');
  await p.click('button[data-act=badDrop]');
  t.ok(await p.locator('#badData').count() === 0, 'or thrown away');

  // ---------- 5. a device that refuses to save
  await p.evaluate(() => { const o = Storage.prototype.setItem; window.__set = o; Storage.prototype.setItem = function (k, v) { if (k === 'strokeLedger.v1') throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); }; });
  await newRound(p, 'sdcc-caobas'); await save(p, 'fwy', 150);
  t.ok(/Not saved\. What you enter now is lost/.test(await t.text('#notSaved')), 'when the device does not save, every screen says so, a round included');
  const dl2 = p.waitForEvent('download'); await p.click('button[data-act=rescueSave]'); const f2 = await dl2, txt = fs.readFileSync(await f2.path(), 'utf8');
  t.ok(Object.values(JSON.parse(txt).rounds).some(r => !r.example && r.holes[0].shots.length === 1), 'the backup it offers holds the shots just entered');
  await p.evaluate(() => { Storage.prototype.setItem = window.__set; }); await save(p, 'grn', 20);
  t.ok(await p.locator('#notSaved').count() === 0 && (await reals(t))[0].holes[0].shots.length === 2, 'the warning goes away once saving works again');
  await p.click('button[data-act=closeRound]');

  // ---------- 6. adding a backup to what is on the device
  d = await t.data();
  const mine = (await reals(t))[0], file = { app: 'stroke-ledger', v: 1, settings: { ...d.settings, bag: d.settings.bag.map(c => c.id === 'D' ? { ...c, carry: 260, total: 280 } : c) },
    courses: { list: d.courses.list.map(c => c.id === 'sdcc-pinos' ? { ...c, holes: c.holes.map((x, i) => i ? x : { ...x, plan: { club: '3W', aim: 'Left edge', avoid: '', notes: '' } }) } : c).concat([{ id: 'tg-x', name: 'Newton', defaultTee: 'White', tees: [{ name: 'White', yards: [252] }], holes: [{ par: 4, hcp: 15 }] }]) },
    rounds: { 'example-1': d.rounds['example-1'], g1: card('g1', '2026-09-19', 5, 100), g2: card('g2', '2026-11-08', 6, 200) } };
  await p.click('#setupBtn'); await p.setInputFiles('#bk-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await p.waitForSelector('#bkChoice');
  const say = await t.text('#bkChoice');
  t.ok(/holds 2 rounds \(Sep 19 to Nov 8\)/.test(say) && /This device has 1 round\./.test(say) && /add 2 rounds and 1 course, bring 1 hole plan that is missing or older here, use the bag in the file/.test(say), 'loading a file says what it holds and what adding it will do', say);
  await p.click('button[data-act=mergeBackup]');
  d = await t.data();
  t.ok(d.rounds.g1 && d.rounds.g2 && d.rounds[mine.id] && d.rounds[mine.id].holes[0].shots.length === 2, 'the two rounds come in and the round on the device stays', Object.keys(d.rounds));
  t.ok(d.courses.list.some(c => c.id === 'tg-x') && d.courses.list.find(c => c.id === 'sdcc-pinos').holes[0].plan.aim === 'Left edge', 'the new course and the hole plan come in');
  t.ok(d.settings.bag[0].carry === 260, 'a starting bag is replaced by the bag in the file');
  t.ok(/2 rounds added, 1 course added, 1 hole plan brought in, and the bag in the file is now yours/.test(await t.text('#backupMsg')), 'and it says what it did', await t.text('#backupMsg'));
  // the same round changed in both places: the later version wins, and the golfer's own bag stays
  await p.fill('#bag-carry-0', '255'); await p.locator('#bag-carry-0').blur(); await p.waitForTimeout(80);
  const later = { ...file, rounds: { g1: card('g1', '2026-09-19', 7, 101), g2: card('g2', '2026-11-08', 9, 150) } };
  await p.fill('#backup', JSON.stringify(later)); await p.click('button[data-act=ask][data-v=restore]'); await p.click('button[data-act=mergeBackup]');
  d = await t.data();
  t.ok(d.rounds.g1.holes[0].card.s === 7 && d.rounds.g2.holes[0].card.s === 6 && d.settings.bag[0].carry === 255, 'a round in both keeps the version changed last, and your own bag stays', [d.rounds.g1.holes[0].card.s, d.rounds.g2.holes[0].card.s, d.settings.bag[0].carry]);
  await p.fill('#backup', JSON.stringify(later)); await p.click('button[data-act=ask][data-v=restore]');
  t.ok(/change nothing: one round is different, and the one here stays, because it was changed later or has more finished holes/.test(await t.text('#bkChoice')) && /holds a different bag/.test(await t.text('#bkChoice')), 'loading it a second time changes nothing, and it says what is different', await t.text('#bkChoice'));
  await p.click('button[data-act=restore]');
  d = await t.data();
  t.ok(Object.keys(d.rounds).sort().join() === 'g1,g2' && d.settings.bag[0].carry === 260, 'Replace everything still puts the file in place of what is here', Object.keys(d.rounds));
  await t.end(); fails += t.fails;

  // ---------- 7. the app left open overnight
  t = await start({ geo: null }); p = t.page;
  await p.clock.install({ time: new Date('2026-12-18T21:00:00') });
  await t.open(); await noHint(p); await p.evaluate(() => document.querySelector('#tabs button[data-view=rounds]').click());
  t.ok(await p.inputValue('#nr-date') === '2026-12-18', 'New round starts with today');
  await p.clock.setFixedTime(new Date('2026-12-19T09:00:00'));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  t.ok(await p.inputValue('#nr-date') === '2026-12-19', 'opened again the next morning, it has moved on to the new day');
  await p.clock.setFixedTime(new Date('2026-12-20T09:00:00')); await newRound(p, 'sdcc-caobas');
  t.ok((await reals(t))[0].date === '2026-12-20', 'even if the screen was never redrawn, the round is saved under the right day', (await reals(t))[0].date);
  await p.click('button[data-act=closeRound]'); await p.fill('#nr-date', '2026-12-01'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await newRound(p, 'sdcc-robles');
  t.ok((await reals(t)).some(r => r.date === '2026-12-01'), 'a date typed by hand is respected');
  await p.click('button[data-act=closeRound]');
  t.ok(await p.inputValue('#nr-date') === '2026-12-20', 'and the round after that starts with today again');
  await t.end(); fails += t.fails;

  // ---------- 8. Aim and the shot pad agree on the club
  t = await start({ pins: true, geo: null }); p = t.page;
  await t.open(); await noHint(p); await p.reload(); await p.waitForSelector('#nr-date');
  await newRound(p, 'sdcc-caobas'); await p.click('.strip button[data-i="6"]'); await t.mapReady();
  const g = geo[6], spot = await p.evaluate(([tee, gr]) => { const c = SLMap.centroid(gr); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, tee), 232)); }, [g.t, g.g]);
  await t.tapMap(spot); await p.click('button[data-act=padLie][data-v=fwy]'); await p.click('form[data-sub=addShot] button[type=submit]');
  const pad = await pressed(p); await p.click('button[data-act=aimToggle]'); await p.waitForTimeout(250);
  t.ok(pad === '3W' && await p.inputValue('#aim-club') === '3W', '232 yards out from the fairway: both suggest the 3-wood, not the driver', [pad, await p.inputValue('#aim-club')]);
  await p.click('#tabs button[data-view=aim]').catch(() => {});
  await t.end(); fails += t.fails;

  // ---------- 9. hole numbers on a scorecard that skipped its first hole
  t = await start({ geo: null }); p = t.page;
  await t.open(); await noHint(p); await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('strokeLedger.v1')), hole = (cid, n) => ({ cid, n, par: 4, yards: 380, shots: [], done: true, card: { s: 5, p: 2, t: 0, pen: '' } });
    d.rounds.late = { id: 'late', src: 'grint', date: '2026-09-01', createdAt: 1, updatedAt: 1, notes: '', segs: [{ courseId: 'tg-links-casa-de-campo', name: 'Links', tee: 'White' }], holes: [2, 3, 4].map(n => hole('tg-links-casa-de-campo', n)) };
    d.rounds.nines = { id: 'nines', src: 'grint', date: '2026-09-02', createdAt: 2, updatedAt: 2, notes: '', segs: [{ courseId: 'sdcc-caobas', name: 'SDCC Caobas', tee: 'White' }, { courseId: 'sdcc-pinos', name: 'SDCC Pinos', tee: 'White' }], holes: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => hole('sdcc-caobas', n)).concat([1, 2].map(n => hole('sdcc-pinos', n))) };
    localStorage.setItem('strokeLedger.v1', JSON.stringify(d));
  });
  await p.reload(); await p.waitForSelector('.rcard');
  const nums = async txt => { await p.locator('.rcard', { hasText: txt }).first().click(); const v = await p.$$eval('#view tbody tr td:first-child', q => q.map(x => x.textContent.trim())); await p.click('button[data-act=closeRound]'); return v.join(','); };
  const late = await nums('Links'), nines = await nums('Pinos');
  t.ok(late === '2,3,4', 'a round that started on the 2nd hole lists holes 2, 3 and 4', late);
  t.ok(nines === '1,2,3,4,5,6,7,8,9,10,11', 'with two nines the second still runs from 10', nines);
  // the same cards on the Stats screen: 14 par 4s, a 5 with 2 putts on each
  await p.click('#tabs button[data-view=stats]');
  const split = (await t.text('#cardSplit')).replace(/\s+/g, ' ');
  t.ok(/To the green \+18\.0 .*like a typical 10 handicap/.test(split) && /Putting 36\.0 putts per 18: more than a typical 20 handicap/.test(split), 'scorecards are split into reaching the green and putting, each next to a typical handicap', split);
  const row = await p.$$eval('table tbody tr', q => q.map(r => [...r.children].map(c => c.textContent.trim())).filter(r => r[0] === 'To the green' || r[0] === 'Putts'));
  t.ok(JSON.stringify(row) === JSON.stringify([['To the green', '18.0', '8.1', '13.5', '18.0', '22.5', '25.8'], ['Putts', '36.0', '29.9', '30.3', '31.2', '32.1', '33.4']]), 'and the typical-round table shows both', row);
  const wide = await p.$$eval('.tw, table', q => q.filter(x => x.scrollWidth > x.parentElement.clientWidth + 1 && /typical/i.test((x.closest('section') || x).textContent.slice(0, 40))).length);
  t.ok(wide === 0, 'the typical-round table fits a phone without sideways scrolling', wide);
  await t.end(); fails += t.fails;
  process.exitCode = fails ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
