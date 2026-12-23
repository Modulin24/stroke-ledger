/* Rounds that count for a handicap: no club or aim advice while they are played (Rule 4.3a), everything back when they are over. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const real = async t => Object.values((await t.data()).rounds).filter(r => !r.example).sort((a, b) => b.createdAt - a.createdAt);
let fails = 0;
(async () => {
  let t = await start({ pins: true, post: true }), p = t.page;
  const pressed = () => p.$$eval('button[data-act=padClub][aria-pressed=true]', b => b.map(x => x.dataset.v));
  const tag = async () => await p.locator('#clubSugg').count() ? (await p.locator('#clubSugg').textContent()).trim() : '';
  const aimBtn = () => p.locator('button[data-act=aimToggle]').count();
  const save = async (lie, d) => { await p.click(`button[data-act=padLie][data-v=${lie}]`); await p.fill('#pad-d', String(d)); await p.click('form[data-sub=addShot] button[type=submit]'); };
  const begin = async c => { await p.click('#tabs button[data-view=rounds]'); if (await p.locator('button[data-act=closeRound]').count()) await p.click('button[data-act=closeRound]'); await p.selectOption('#nr-c1', c); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady(); };
  await t.open();
  t.ok(await p.getAttribute('button[data-act=nrPost][data-v="1"]', 'aria-pressed') === 'true' && /no club or aim advice until the round is over/.test(await t.text('#nrPostNote')), 'a new round counts for the handicap unless the golfer says otherwise, and the form says what that means');

  // ---------- 1. planning on the first tee is fine, advice during the round is not
  await begin('sdcc-caobas');
  t.ok((await real(t))[0].post === true, 'the round is saved as one that counts');
  t.ok((await pressed()).length === 0 && await tag() === '' && /Pick the club you hit/.test(await t.text('form[data-sub=addShot]')), 'tee shot with no plan: no club is suggested', await pressed());
  t.ok(await aimBtn() === 0, 'no Aim button on the photo');
  t.ok((await p.$$eval('#fcb .nums b', b => b.map(x => x.textContent))).length >= 3, 'distances to the green are there: they are allowed');
  await p.click('#tabs button[data-view=aim]');
  t.ok(await p.locator('#aimOff').count() === 0 && await p.locator('#aim-c').count() === 1, 'before the first shot the Aim tab still works, for planning');
  await p.click('#tabs button[data-view=rounds]'); await t.mapReady();

  // ---------- 2. after the shot, the club is a note about the past
  await p.click('button[data-act=padLie][data-v=rgh]');
  t.ok((await pressed()).join() === 'D' && await tag() === 'Guess' && /The club is a guess/.test(await t.text('form[data-sub=addShot]')), 'once the golfer says where the tee shot finished, the longest club is filled in as a guess', [await pressed(), await tag()]);
  await p.click('button[data-act=padClub][data-v=D]'); await p.click('button[data-act=padClub][data-v=D]');
  t.ok((await pressed()).length === 0, 'the guess can be cleared');
  await p.click('button[data-act=padLie][data-v=fwy]');
  t.ok((await pressed()).length === 0, 'and it does not come back');
  await p.click('button[data-act=padClub][data-v="3W"]'); await save('fwy', 150);
  t.ok((await pressed()).length === 0 && await tag() === '' && await aimBtn() === 0, 'from 150 yards: no club suggested, no Aim', await pressed());
  const back = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), 30)); }, geo[0]);
  await t.tapMap(back);
  t.ok((await pressed()).join() === '8i' && await tag() === 'Guess', 'ball marked on the photo: the club is guessed from the distance it was hit from (150: 8-iron)', [await pressed(), await tag()]);
  await p.click('button[data-act=clearBall]');
  t.ok((await pressed()).length === 0, 'taking the mark away takes the guess away');
  await t.tapMap(back); await p.click('button[data-act=padClub][data-v="7i"]');
  t.ok((await pressed()).join() === '7i' && await tag() === '', 'tapping the club really hit replaces the guess');
  await p.click('button[data-act=padLie][data-v=rgh]'); await p.click('form[data-sub=addShot] button[type=submit]');
  let r = (await real(t))[0];
  t.ok(r.holes[0].shots.map(s => s.c).join() === '3W,7i' && !r.holes[0].shots.some(s => s.a), 'both clubs are saved as tapped, with no aim point', r.holes[0].shots);
  await save('grn', 12);
  t.ok((await pressed()).join() === 'P' && await tag() === '', 'on the green the putter is filled in');
  await p.click('button[data-act=putts][data-v="2"]');

  // ---------- 3. a plan saved before the round shows
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); Object.assign(d.courses.list.find(c => c.id === 'sdcc-caobas').holes[1].plan, { club: '5i', aim: 'Left half', avoid: 'the pond' }); localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); });
  await p.reload(); await p.waitForSelector('#tabs button');
  await p.click(`.rcard[data-id="${r.id}"]`); await t.mapReady();
  t.ok((await pressed()).join() === '5i' && await tag() === 'Your plan' && /Plan: 5-iron · Left half · avoid the pond/.test(await t.text('.plan')), "hole with a plan: the plan's club, labelled as the golfer's plan", [await pressed(), await tag()]);

  // ---------- 4. the Aim tab during the round, and the ways out
  await p.click('#tabs button[data-view=aim]');
  t.ok(await p.locator('#aimOff').count() === 1 && await p.locator('#aim-c, .reco, .gsvg').count() === 0 && /Rule 4\.3a/.test(await t.text('#aimOff')), 'the Aim tab gives no advice while the round is on, and says why');
  await p.click('#tabs button[data-view=courses]');
  const plan = p.locator('button[data-act=planHole]').first();
  if (await plan.count()) { await plan.click(); t.ok(await p.locator('#aimOff').count() === 1, 'nor does the way in from a course hole'); }
  await p.click('#tabs button[data-view=aim]'); await p.click('button[data-act=roundFree]');
  t.ok(await p.locator('#aimOff').count() === 0 && (await real(t))[0].post === false, 'saying the round does not count brings the Aim tab back');
  await p.click('#tabs button[data-view=rounds]'); await t.mapReady();
  t.ok(await aimBtn() === 1 && await tag() === 'Suggested', 'and the club suggestion and Aim on the photo');
  await p.click('button[data-act=aimToggle]'); await p.waitForSelector('.aimbar');
  t.ok(true, 'the aim tool opens');
  await p.click('button[data-act=roundPost][data-v="1"]');
  t.ok(await aimBtn() === 0 && await p.locator('.aimbar').count() === 0 && (await real(t))[0].post === true, 'switched back at the foot of the hole screen: advice is off again');
  await p.click('button[data-act=closeRound]');
  t.ok(!/Not for handicap/.test(await t.text(`.rcard[data-id="${r.id}"]`)), 'a round that counts has no extra label in the list');

  // ---------- 5. the round is over
  await p.click('#tabs button[data-view=aim]'); await p.click('button[data-act=roundOver]');
  t.ok(await p.locator('#aimOff').count() === 0 && (await real(t))[0].over === 1, '"That round is over" brings the Aim tab back and keeps the round as one that counts', (await real(t))[0].post);
  await p.click('#tabs button[data-view=rounds]'); await p.click(`.rcard[data-id="${r.id}"]`); await t.mapReady();
  t.ok(await aimBtn() === 1 && await p.locator('#postRow').count() === 0, 'an unfinished round that is over shows its aim tools, and no longer asks');

  // ---------- 6. the choice is remembered, a casual round is free from the first tee, and it is labelled
  await p.click('button[data-act=closeRound]'); await p.click('button[data-act=nrPost][data-v="0"]');
  await p.reload(); await p.waitForSelector('#tabs button');
  t.ok(await p.getAttribute('button[data-act=nrPost][data-v="0"]', 'aria-pressed') === 'true' && /Do not post a score/.test(await t.text('#nrPostNote')), 'the last choice is offered for the next round');
  await begin('sdcc-pinos');
  t.ok((await real(t))[0].post === false && (await pressed()).join() === 'D' && await tag() === 'Suggested' && await aimBtn() === 1, 'a round that does not count: club suggested, Aim on the photo');
  await p.click('button[data-act=closeRound]');
  const casual = (await real(t))[0].id;
  t.ok(/Not for handicap/i.test(await t.text(`.rcard[data-id="${casual}"]`)), 'and it says so in the list of rounds');

  // ---------- 7. which rounds are "being played now"
  const put = rounds => p.evaluate(rs => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); rs.forEach(r => { d.rounds[r.id] = Object.assign({ createdAt: 1, updatedAt: 1, segs: [{ courseId: 'sdcc-caobas', name: 'SDCC Caobas', tee: 'Blue' }] }, r); }); localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }, rounds);
  const drop = ids => p.evaluate(ids => { const d = JSON.parse(localStorage.getItem('strokeLedger.v1')); ids.forEach(i => delete d.rounds[i]); localStorage.setItem('strokeLedger.v1', JSON.stringify(d)); }, ids);
  const now = await p.evaluate(() => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; });
  const H = (n, done) => ({ cid: 'sdcc-caobas', n, par: 4, yards: 400, shots: done ? [{ lie: 'tee', d: 400, c: 'D' }] : [], done: !!done });
  const kinds = { counts: { post: true }, old: {}, casual: { post: false }, over: { post: true, over: 1 }, yesterday: { post: true, date: '2026-01-05' }, example: { example: true } };
  await put(Object.keys(kinds).map(k => Object.assign({ id: 'k-' + k, date: now, holes: [H(1), H(2)] }, kinds[k])));
  await p.reload(); await p.waitForSelector('#tabs button');
  const advice = {};
  for (const k of Object.keys(kinds)) { await p.click(`.rcard[data-id="k-${k}"]`); await t.mapReady(); advice[k] = await aimBtn() + (await tag() ? 1 : 0); await p.click('button[data-act=closeRound]'); }
  t.ok(JSON.stringify(advice) === JSON.stringify({ counts: 0, old: 0, casual: 2, over: 2, yesterday: 2, example: 2 }), 'advice is off only in a round that counts, from today, not over (a round saved by an older version counts)', advice);
  await drop(Object.keys(kinds).map(k => 'k-' + k));

  // ---------- 8. club distances from the round being played wait until it is over
  const spot = await p.evaluate(g => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(g.t, SLMap.bearing(g.t, c), 240)); }, geo[0]);
  const rowsFor = async o => {
    await put([Object.assign({ id: 'gps1', date: now, holes: [{ cid: 'sdcc-caobas', n: 1, par: 4, yards: 400, tg: geo[0].t, shots: [{ lie: 'tee', d: 400, c: 'D', g: geo[0].t }], next: { lie: 'fwy', d: 150, g: spot }, done: false }, { cid: 'sdcc-caobas', n: 2, par: 3, yards: 188, shots: [], done: false }] }, o)]);
    await p.reload(); await p.waitForSelector('#tabs button'); await p.click('#setupBtn');
    const s = await t.text('#gpsClubs'); await drop(['gps1']); await p.click('#tabs button[data-view=rounds]'); return /Driver/.test(s) && /240/.test(s);
  };
  const m = [await rowsFor({ post: true }), await rowsFor({ post: false }), await rowsFor({ post: true, over: 1 })];
  await p.reload(); await p.waitForSelector('#tabs button');
  t.ok(!m[0] && m[1] && m[2], "Measured on the course leaves out today's round until it is over", m);

  // ---------- 9. finishing a round, and a backup keeps the kind of round
  await p.click('button[data-act=nrPost][data-v="1"]'); await begin('sdcc-robles');
  for (let i = 0; i < 9; i++) { await p.click(`.strip button[data-i="${i}"]`); if (i < 8) await p.click('button[data-act=holed]'); }
  await p.click('#tabs button[data-view=aim]');
  t.ok(await p.locator('#aimOff').count() === 1, 'eight of nine holes finished: still being played');
  await p.click('#tabs button[data-view=rounds]'); await p.click('button[data-act=holed]');
  await p.click('#tabs button[data-view=aim]');
  t.ok(await p.locator('#aimOff').count() === 0, 'the last hole holed out: the round is over by itself');
  await p.click('#tabs button[data-view=rounds]'); await p.click('button[data-act=finishRound]');
  r = (await real(t))[0];
  t.ok(r.over === 1 && r.post === true, 'Finish round marks it as over');
  await p.click('#setupBtn');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button[data-act=saveBackupFile]')]);
  const file = path.join(__dirname, 'out', 't10-backup.json'); await dl.saveAs(file);
  const kept = Object.values(JSON.parse(fs.readFileSync(file, 'utf8')).rounds).filter(x => !x.example).map(x => [x.post, x.over || 0].join()).sort().join('|');
  t.ok(kept === 'false,0|true,1|true,1', 'a backup file keeps which rounds count', kept);
  await p.click('#tabs button[data-view=guide]'); await p.click('button[data-act=practiceOn]'); await p.click('#tabs button[data-view=rounds]');
  t.ok(await p.locator('button[data-act=nrPost]').count() === 0, 'practice mode does not ask: nothing is saved there');
  await begin('sdcc-caobas');
  t.ok(await tag() === 'Suggested' && await aimBtn() === 1, 'and it shows everything');
  await t.end(); fails += t.fails;
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
