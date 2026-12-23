/* How old a GPS position is. A phone can first hand over the last place it remembers: it must never be saved as where the ball is. */
const { start, ROOT } = require('./harness');
const fs = require('fs'), path = require('path');
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'geo.json'), 'utf8')).courses['sdcc-caobas'].holes;
/* a GPS the test drives by hand; like a phone, it answers a new request with the last place it knows, however old */
const STUB = () => {
  const w = new Map(); let id = 0, last = null;
  const mk = (ll, age, acc) => ({ coords: { latitude: ll[0], longitude: ll[1], accuracy: acc || 4 }, timestamp: Date.now() - age });
  window.__gps = {
    n: () => w.size, asks: () => id, remember: (ll, age) => { last = ll && { ll, at: Date.now() - age }; },
    send: (ll, age = 0, acc) => { last = { ll, at: Date.now() - age }; w.forEach(f => f.ok(mk(ll, age, acc))); },
    raw: (ll, timestamp) => w.forEach(f => f.ok(Object.assign(mk(ll, 0), { timestamp }))), fail: code => w.forEach(f => f.err && f.err({ code }))
  };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    watchPosition: (ok, err) => { const k = ++id; w.set(k, { ok, err }); if (last) setTimeout(() => w.has(k) && ok(mk(last.ll, Date.now() - last.at)), 30); return k; },
    clearWatch: k => { w.delete(k); },
    getCurrentPosition: (ok, err, o) => { if (last) setTimeout(() => ok(mk(last.ll, Date.now() - last.at)), 30); else setTimeout(() => err({ code: 3 }), (o && o.timeout) || 1000); }
  } });
};
let fails = 0;
(async () => {
  const t = await start({ pins: true, geo: null }), p = t.page;
  await t.ctx.addInitScript(STUB);
  await t.open('setup'); await p.click('button[data-act=gpsSet][data-v="1"]');
  await p.click('#tabs button[data-view=rounds]'); await p.selectOption('#nr-c1', 'sdcc-caobas'); await p.click('form[data-sub=newRound] button[type=submit]'); await t.mapReady();
  const at = d => p.evaluate(([g, d]) => { const c = SLMap.centroid(g.g); return SLMap.r6(SLMap.dest(c, SLMap.bearing(c, g.t), d)); }, [geo[0], d]);
  const far = await at(378), near = await at(150), mid = await at(200);
  const msg = async () => (await p.locator('#markMsg').textContent()) || '', left = () => p.inputValue('#pad-d');
  const settled = async (re, ms) => { const t0 = Date.now(); await p.waitForFunction(s => new RegExp(s).test((document.querySelector('#markMsg') || {}).textContent || ''), re, { timeout: ms }); return Date.now() - t0; };
  const clear = async () => { if (await p.locator('button[data-act=clearBall]').count()) await p.click('button[data-act=clearBall]'); };

  // ---------- 1. unlocked at the ball: the phone first answers with the tee, 90 seconds old, then with the ball
  await p.evaluate(ll => __gps.send(ll, 90000), far);
  t.ok(await p.evaluate(() => !SLMap.fresh() && !document.querySelector('.mk-me')) && /…/.test(await t.text('#gpsBar')), 'a position 90 seconds old is not shown as where you are', await t.text('#gpsBar'));
  await p.click('button[data-act=markBall]'); await p.waitForTimeout(600);
  t.ok(await left() === '' && /Getting your position/.test(await msg()), 'Mark ball here: an old position is not taken, the app keeps waiting', [await left(), await msg()]);
  await p.evaluate(ll => __gps.send(ll, 0), near);
  await settled('Pin dropped', 3000);
  t.ok(Math.abs(+(await left()) - 150) <= 1, 'and it saves the ball where it is: 150 yards, not 378', await left());
  await clear();

  // ---------- 2. nothing but an old position: no pin
  await p.evaluate(ll => { SLMap.gps.fix = null; __gps.remember(ll, 40000); }, far);
  await p.click('button[data-act=markBall]');
  let ms = await settled('No GPS position yet', 10000);
  t.ok(await left() === '' && ms > 7000 && ms < 9500, 'only a position 40 seconds old for 8 seconds: no pin, and the app says there is no GPS position', [ms, await left()]);

  // ---------- 3. standing still: the phone has nothing new to say
  await p.evaluate(ll => __gps.send(ll, 0), mid); await p.waitForTimeout(2600);
  await p.click('button[data-act=markBall]');
  ms = await settled('seconds old', 6000);
  t.ok(Math.abs(+(await left()) - 200) <= 1 && ms < 4200, 'phone standing still and silent: the last position is used after 3 seconds, not refused after 8', [ms, await left()]);
  t.ok(/The newest GPS position is [5-7] seconds old\. If you have walked since, tap Mark ball here again\./.test(await msg()), 'and the app says how old it is', await msg());
  await clear();

  // ---------- 4. a position from this very second is used at once
  await p.evaluate(ll => __gps.send(ll, 300), near);
  await p.click('button[data-act=markBall]');
  ms = await settled('Pin dropped', 3000);
  t.ok(ms < 600 && Math.abs(+(await left()) - 150) <= 1, 'a position from the last second is used at once', ms);
  await clear();

  // ---------- 5. order, odd clocks, unlocking, a stalled GPS
  const fix = () => p.evaluate(() => SLMap.gps.fix && SLMap.gps.fix.ll);
  await p.evaluate(([a, b]) => { __gps.send(a, 0); __gps.send(b, 8000); }, [near, far]);
  t.ok(JSON.stringify(await fix()) === JSON.stringify(near), 'an older position arriving late does not replace a newer one', await fix());
  await p.evaluate(ll => __gps.raw(ll, 700000000000), mid);
  t.ok(JSON.stringify(await fix()) === JSON.stringify(mid) && await p.evaluate(() => Date.now() - SLMap.gps.fix.t < 1000), 'a phone whose GPS clock is years off is still believed about the place', await fix());
  const wake = () => p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.evaluate(ll => { SLMap.gps.fix = { ll, acc: 4, t: Date.now() - 6000 }; __gps.remember(null); }, far);
  const asks = await p.evaluate(() => __gps.asks()); await wake();
  t.ok(await fix() === null && await p.evaluate(() => __gps.asks()) === asks + 1 && await p.evaluate(() => __gps.n()) === 1, 'unlocking the phone forgets where you were and starts the GPS again, once', await fix());
  await p.evaluate(ll => { __gps.send(ll, 0); }, near);
  t.ok(await p.evaluate(() => !!SLMap.fresh()), 'the next position shows');
  await p.evaluate(() => { SLMap.gps.fix.t = Date.now() - 21000; });
  t.ok(await p.evaluate(() => !SLMap.fresh()), 'Live: a GPS silent for 20 seconds is no longer shown as where you are');

  // ---------- 6. nothing is left running
  await p.evaluate(ll => __gps.send(ll, 0), near); await p.waitForTimeout(2700);
  await p.click('button[data-act=markBall]'); await p.waitForTimeout(100);
  t.ok(await p.evaluate(() => __gps.n()) === 2, 'marking a ball asks for a position of its own');
  await p.evaluate(ll => __gps.send(ll, 0), near); await settled('Pin dropped', 3000);
  t.ok(await p.evaluate(() => __gps.n()) === 1, 'and stops asking once it has one');
  await clear();

  // ---------- 7. battery saver
  await p.click('button[data-act=gpsMode][data-v=tap]');
  t.ok(await p.evaluate(() => __gps.n()) === 0, 'battery saver: no GPS running');
  await p.evaluate(ll => { SLMap.gps.fix = null; __gps.remember(ll, 50000); }, far);
  await p.click('button[data-act=markBall]'); await p.waitForTimeout(500);
  t.ok(await left() === '', 'battery saver: an old position is not taken either', await left());
  await p.evaluate(ll => __gps.send(ll, 0), near); await settled('Pin dropped', 3000);
  t.ok(Math.abs(+(await left()) - 150) <= 1 && await p.evaluate(() => __gps.n()) === 0, 'the ball is saved where it is, and the GPS sleeps again', await left());
  await clear();
  await p.evaluate(() => { SLMap.gps.fix.t = Date.now() - 16000; }); await p.waitForTimeout(100);
  await p.click('#gpsBar button[data-act=gpsFix]'); await p.waitForTimeout(100); await p.evaluate(ll => __gps.send(ll, 0), near); await p.waitForTimeout(300);
  t.ok(/from you$/.test((await t.text('#fcb')).trim()), 'Get GPS: distances from where you stand', await t.text('#fcb'));
  await p.evaluate(() => { SLMap.gps.fix.t -= 21000; }); await p.waitForFunction(() => /from you, 20 s ago/.test(document.querySelector('#fcb').textContent), null, { timeout: 7000 });
  t.ok(true, 'a while later they say how old they are: "from you, 20 s ago"');
  await p.evaluate(() => { SLMap.gps.fix.t -= 40000; }); await p.waitForFunction(() => /from the tee/.test(document.querySelector('#fcb').textContent), null, { timeout: 7000 });
  t.ok(true, 'and after a minute they go back to the ball');

  // ---------- 8. permission refused: said at once, nothing left running
  await p.evaluate(() => { SLMap.gps.fix = null; __gps.remember(null); });
  await p.click('button[data-act=markBall]'); await p.waitForTimeout(100); await p.evaluate(() => __gps.fail(1));
  ms = await settled('Location is blocked', 1500);
  t.ok(ms < 1000 && await p.evaluate(() => __gps.n()) === 0, 'location blocked: the app says so at once', ms);
  await t.end(); fails += t.fails;
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
