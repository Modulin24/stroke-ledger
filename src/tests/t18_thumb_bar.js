/* The bar at the bottom of the phone: a hole played with the thumb alone, no scrolling and no keyboard; what it shows on a hole without a map, with one entry per
   hole and on the last hole; nothing hidden behind it; and no trace of it on a computer. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
const quiet = p => p.evaluate(() => { localStorage.setItem('strokeLedger.hint', '1'); localStorage.setItem('strokeLedger.bagHint', '1'); localStorage.setItem('strokeLedger.gps', '1'); });
const real = async t => Object.values((await t.data()).rounds).filter(r => !r.example);
let fails = 0;
const PARTS = [[390, 797], [390, 664], [375, 647]].map(([w, hh]) => async () => {
    const g = geo[0], t = await start({ pins: true, post: true, geo: { latitude: g.t[0], longitude: g.t[1], accuracy: 4 } }), p = t.page; await p.setViewportSize({ width: w, height: hh });
    await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.selectOption('#nr-c2', 'sdcc-pinos'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady(); await p.waitForTimeout(1200);
    const at = d => p.evaluate(([g, d]) => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), d)); }, [g, d]), say = async () => (await t.text('#dockMsg')).trim();
    let taps = 0; const tap = async s => { taps++; const ago = await p.evaluate(() => performance.now() - (window.__self || -1e9)); if (ago < 640) await p.waitForTimeout(640 - ago);          /* the bar has just changed by itself: a golfer looks first */ const b = await p.locator('#dock ' + s).boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(150); };
    const lay = await p.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), hit = (x, y, s) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(s)); }, f = q('#fcb'), c = q('.mapattr button'), m = q('.mapwrap'), d = q('#dock'), tb = q('#tabs'); return { fcb: f.top >= 0 && f.bottom <= d.top, credit: hit(c.left + 10, c.top + c.height / 2, '.mapattr'), photo: Math.round(m.bottom - d.top), dock: Math.round(d.bottom - tb.top), wide: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#dock button')].filter(b => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length }; });
    t.ok(lay.fcb && lay.credit && lay.photo <= (hh < 700 ? 60 : 2) && lay.dock === 0 && lay.wide <= 0 && !lay.small, `${w} x ${hh}, 18 holes: distances, photo, its credit and the button on one screen`, lay);
    t.ok(/Shot 1, from the tee/.test(await say()), 'it says which shot is next', await say());
    await t.geo(await at(150)); await p.waitForTimeout(1200);
    await tap('button[data-act=dkMark]'); await p.waitForSelector('#dock button[data-act=dkSave]', { timeout: 6000 }); await p.waitForTimeout(150);
    t.ok(/150 yards left/.test(await say()) && await p.getAttribute('#dock button[data-act=dkLie][data-v=fwy]', 'aria-pressed') === 'true', 'marked: 150 yards left, fairway', await say());
    await tap('button[data-act=dkLie][data-v=rgh]'); await tap('button[data-act=dkClubs]'); await tap('button[data-act=dkClub][data-v="3W"]');
    t.ok(/3-wood/.test(await t.text('#dock button[data-act=dkClubs]')) && await p.locator('#dock button[data-act=dkClub]').count() === 0, 'lie and club changed in the bar; the clubs fold away');
    await tap('button[data-act=dkSave]'); t.ok(/Shot 2, from the rough, 150 yards out/.test(await say()), 'saved: on to shot 2', await say());
    await t.geo(await at(4)); await p.waitForTimeout(1200); await tap('button[data-act=dkMark]'); await p.waitForSelector('#dock button[data-act=dkFt]', { timeout: 6000 }); await p.waitForTimeout(150);
    t.ok(/feet by GPS\. How long is the putt/.test(await say()), 'on the green it asks for the length of the putt', await say());
    await tap('button[data-act=dkSave]'); t.ok(/Enter how far/.test(await say()) && (await real(t))[0].holes[0].shots.length === 1, 'and does not save without it', await say());
    await tap('button[data-act=dkFt][data-v="20"]'); await tap('button[data-act=dkSave]'); t.ok(/Putting from 20 feet/.test(await say()), 'one tap for 20 feet', await say());
    await tap('button[data-act=dkPutts][data-v="2"]');
    const h = (await real(t))[0].holes[0];
    t.ok(h.done && h.shots.length === 4 && h.shots.map(s => s.lie).join() === 'tee,rgh,grn,grn' && h.shots[0].c === '3W' && h.shots[2].d === 20 && h.shots[3].u === 1 && h.shots[1].g, 'a 4, stored shot by shot with the places from the GPS', h.shots);
    t.ok(await p.evaluate(() => scrollY) === 0 && taps <= 11, 'without scrolling or typing', [await p.evaluate(() => scrollY), taps]);
    t.ok(/Hole 1: 4, par/.test(await say()), 'the bar sums the hole up', await say());
    await tap('button[data-act=dkNext]'); t.ok((await t.text('.holehead h2')).trim().toUpperCase() === 'HOLE 2', 'and goes on to hole 2');
    await t.end(); fails += t.fails;
}).concat([async () => {
  // ---------- a hole that is not on the map, one entry per hole, the last hole
  let t = await start({ post: true, geo: null }), p = t.page;
  await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]');
  t.ok(await p.locator('#dock button[data-act=dkMark]').count() === 0 && await p.locator('#dock button[data-act=dkPad]').count() === 1, 'no map: no Mark ball here, but a way to the shot');
  await p.click('#dock button[data-act=dkPad]'); await p.fill('#pad-d', '145'); await p.locator('#pad-d').blur(); await p.click('form.pad button[data-act=padLie][data-v=fwy]');
  t.ok(/145 yards left/.test(await t.text('#dockMsg')), 'a distance typed on the page shows in the bar', await t.text('#dockMsg'));
  await p.click('#dock button[data-act=dkSave]'); t.ok((await real(t))[0].holes[0].next.d === 145, 'and is saved from it');
  await p.click('.strip button[data-i="8"]'); await p.click('button[data-act=holed]');
  t.ok(/Hole 1 ›/.test(await t.text('#dock button[data-act=dkNext]')), 'after the last hole it goes on to the first one without a score: a round can start on the 10th', await t.text('#dock'));
  await p.click('#dock button[data-act=dkFinish]'); t.ok(/8 holes have no score/.test(await t.text('#dockMsg')) && !(await real(t))[0].over, 'Finish round says how many holes have no score, and asks', await t.text('#dockMsg'));
  await p.click('#dock button[data-act=dkKeep]'); t.ok(await p.locator('#dock button[data-act=dkNext]').count() === 1 && !(await real(t))[0].over, 'Keep playing goes back');
  await p.click('#dock button[data-act=dkFinish]'); await p.click('#dock button[data-act=dkFinish]');
  t.ok(await p.locator('form[data-sub=newRound]').count() === 1 && (await real(t))[0].over === 1, 'and the second time it finishes the round');
  await p.click('button[data-act=nrLog][data-v=hole]'); await p.click('form[data-sub=newRound] button[type=submit]');
  t.ok(await p.locator('#quick').isVisible() && await p.locator('#dock').isHidden(), 'one entry per hole without a map: the questions are on the screen already, so there is no bar over them');
  await t.end(); fails += t.fails;
}, async () => {
  let t = await start({ pins: true, post: true, geo: null }), p = t.page;
  await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('button[data-act=nrLog][data-v=hole]'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady();
  t.ok(/Log hole 1/.test(await t.text('#dock')) && await p.locator('#dock').isVisible(), 'with the photo on screen it leads to the questions');
  await p.click('#dock button[data-act=qGo]'); await p.waitForTimeout(150);
  t.ok(await p.evaluate(() => { const q = document.querySelector('#quick').getBoundingClientRect(); return q.top >= 0 && q.top < 40; }) && await p.locator('#dock').isHidden(), 'and gets out of the way while they are answered', await p.evaluate(() => document.querySelector('#quick').getBoundingClientRect().top));
  await t.end(); fails += t.fails;
}, async () => {
  // ---------- a computer has no bar
  let t = await start({ pins: true, post: true, geo: null, device: 'Desktop Chrome' }), p = t.page;
  await t.open(); await quiet(p); await p.reload(); await p.waitForSelector('#nr-c1'); await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady();
  t.ok(await p.locator('#dock').isHidden() && await p.locator('form.pad button[data-act=markBall]').isVisible(), 'on a computer the page is as it was');
  await t.end(); fails += t.fails;
}]);
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
