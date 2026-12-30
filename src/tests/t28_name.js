/* The app is called WEEK. It was called Stroke Ledger until December 2026, and what a phone saved under that name has to go on working. */
const { start } = require('./harness');
const LS = 'strokeLedger.v1', wait = ms => new Promise(r => setTimeout(r, ms)), OLD_NAME = /stroke\s*ledger/i;
const CARD = { id:'mine', date:'2026-11-09', createdAt:1762700000000, updatedAt:1762700000000, notes:'windy', post:true, log:'hole', over:1, segs:[{ courseId:'sdcc-caobas', name:'SDCC Caobas', tee:'White' }],
  holes:Array.from({ length:9 }, (_, i) => ({ cid:'sdcc-caobas', n:i + 1, par:4, yards:380, shots:[], done:true, card:{ s:5, p:2, t:3, pen:'', fp:20 }, ok:1 })) };
async function boot(before, arg) {
  const t = await start({ pins:true, post:true, geo:null, fast:true }), p = t.page; t.state.files = { 'vendor/maplibre-gl.js':'/* these checks need no drawing */' };
  await p.addInitScript(() => { try { ['hint', 'bagHint'].forEach(k => localStorage.setItem('strokeLedger.' + k, '1')); } catch (e) { /* none */ } });
  if (before) await p.addInitScript(before, arg);
  await t.open(); await t.data();
  t.txt = async s => (await p.locator(s).count()) ? (await p.locator(s).first().innerText()).replace(/\s+/g, ' ').trim() : ''; t.tap = async s => { await p.locator(s).first().click(); await wait(460); };
  t.again = async () => { await p.reload(); await p.waitForSelector('#tabs button'); await wait(200); };
  /** a phone that had the app before the new name: the same data, and nobody has been told */
  t.asBefore = async rounds => { await p.evaluate(([LS, rounds]) => { const d = JSON.parse(localStorage.getItem(LS)); Object.assign(d.rounds, rounds); d.dirty = { s:false, c:false, r:{} }; localStorage.setItem(LS, JSON.stringify(d)); ['named', 'here', 'has'].forEach(k => localStorage.removeItem('strokeLedger.' + k)); }, [LS, rounds]); await t.again(); };
  return t;
}
let fails = 0; const end = async t => { await t.end(); fails += t.fails; };
const PARTS = [async () => {
  // ---------- 1. a new phone: the name everywhere, and no word about the old one
  const t = await boot(), p = t.page, man = JSON.parse(await p.evaluate(async () => (await fetch('manifest.webmanifest')).text())), meta = await p.getAttribute('meta[name="apple-mobile-web-app-title"]', 'content');
  t.ok(await t.txt('.brand h1') === 'WEEK' && await p.title() === 'WEEK Golf', 'the app says WEEK at the top', [await t.txt('.brand h1'), await p.title()]);
  t.ok(man.name === 'WEEK Golf' && man.short_name === 'WEEK' && meta === 'WEEK', 'on the Home Screen it is called WEEK', [man.name, man.short_name, meta]);
  const seen = []; for (const v of ['rounds', 'stats', 'best', 'courses', 'aim', 'expect', 'guide']) { await t.tap(`#tabs button[data-view=${v}]`); await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); if (OLD_NAME.test(await p.locator('body').innerText())) seen.push(v); }
  await t.tap('#setupBtn'); await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); if (OLD_NAME.test(await p.locator('body').innerText())) seen.push('setup');
  t.ok(!seen.length, 'no screen of a new phone shows the old name', seen);
  await t.tap('#tabs button[data-view=rounds]'); await t.again(); t.ok(!await p.locator('#named').count(), 'a new golfer is not told about a name he never saw'); await end(t);
}, async () => {
  // ---------- 2. a phone with rounds saved under the old name
  const t = await boot(), p = t.page; await t.asBefore({ mine:CARD }); const note = await t.txt('#named');
  t.ok(/Stroke Ledger is now called WEEK/.test(note) && !/Home Screen/.test(note), 'a phone that had the app is told about the new name', note);
  const r = (await t.data()).rounds.mine; t.ok(r && r.holes.filter(h => h.done).length === 9 && r.notes === 'windy' && await p.locator('.rcard[data-id="mine"]').count() === 1, 'its rounds are there as they were');
  await t.again(); t.ok(await p.locator('#named').count() === 1, 'the note stays until it has been read'); await t.tap('button[data-act=namedOff]'); const gone = !await p.locator('#named').count(); await t.again(); t.ok(gone && !await p.locator('#named').count(), 'Got it puts it away for good');
  // ---------- old and new files
  await t.tap('#setupBtn'); const [dl] = await Promise.all([p.waitForEvent('download', { timeout:8000 }).catch(() => null), p.click('button[data-act=saveBackupFile]')]), file = dl && JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')); await wait(460);
  t.ok(dl && /^WEEK backup \d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()) && file.app === 'stroke-ledger' && !!file.rounds.mine, 'a backup file is called WEEK, and older copies of the app can still read it', dl && dl.suggestedFilename());
  await p.evaluate(LS => { const d = JSON.parse(localStorage.getItem(LS)); delete d.rounds.mine; localStorage.setItem(LS, JSON.stringify(d)); }, LS); await t.again(); const without = !(await t.data()).rounds.mine; await t.tap('#setupBtn'); await p.fill('#backup', JSON.stringify(file)); await wait(460); await t.tap('button[data-act=ask][data-v=restore]'); await t.tap('button[data-act=mergeBackup]');
  t.ok(without && !!(await t.data()).rounds.mine, 'a backup saved under the old name is taken'); await end(t);
}, async () => {
  // ---------- 3. from the icon on the Home Screen, and in the middle of a round
  const t = await boot(() => { try { Object.defineProperty(Navigator.prototype, 'standalone', { configurable:true, get:() => true }); } catch (e) { /* not an iPhone */ } }), p = t.page; await t.asBefore({ mine:CARD }); const note = await t.txt('#named');
  t.ok(/may keep the old name/.test(note) && /Do not delete it/.test(note), 'from the icon it also says to leave the icon alone, because deleting it deletes the rounds', note);
  await p.click('form[data-sub=newRound] button[type=submit]'); await wait(460); await p.click('form.pad button[data-act=padLie][data-v=fwy]'); await p.fill('#pad-d', '150'); await p.click('form[data-sub=addShot] button[type=submit]'); await wait(460); await p.click('button[data-act=closeRound]'); await wait(460);
  t.ok(await p.locator('#resume').count() === 1 && !await p.locator('#named').count(), 'while a round is being played, Continue comes first and the note waits'); await end(t);
}];
// the parts do not depend on each other: each has its own site and browser, and they run side by side
Promise.all(PARTS.map(f => f())).then(() => process.exit(fails ? 1 : 0), e => { console.error(e); process.exit(1); });
