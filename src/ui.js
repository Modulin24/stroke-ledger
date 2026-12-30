(() => {
'use strict';
const E = SGE;
const $ = s => document.querySelector(s);
let cardWatch = null;
/** One entry per hole: once the questions are on the screen the bar that leads to them would only cover them. */
function watchCard() {
  if (cardWatch) { cardWatch.disconnect(); cardWatch = null; } const q = $('#quick'), bar = $('#dock'); if (!q || !bar || !window.IntersectionObserver) return;
  const see = on => { const b = $('#dock'); if (b) b.classList.toggle('away', on && !b.classList.contains('done')); };
  const r = q.getBoundingClientRect(); see(r.top < window.innerHeight * 0.55 && r.bottom > 0);
  cardWatch = new IntersectionObserver(es => see(es[es.length - 1].isIntersecting), { rootMargin:'0px 0px -45% 0px' }); cardWatch.observe(q);
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const clone = x => JSON.parse(JSON.stringify(x));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = (x, d = 2) => (x == null || isNaN(x)) ? '–' : (x > 0.0049 ? '+' : x < -0.0049 ? '−' : '') + Math.abs(x).toFixed(d);
const num = (x, d = 1) => (x == null || isNaN(x)) ? '–' : (+x).toFixed(d);
const dist = d => Number.isInteger(+d) ? String(+d) : (+d).toFixed(1);
const pf = v => parseFloat(String(v).replace(',', '.'));
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const TABS = [['rounds','Rounds'],['stats','Stats'],['best','Top 10'],['courses','Courses'],['aim','Aim'],['expect','Expect'],['guide','Guide']];
const VIEWS = ['rounds','stats','best','courses','aim','expect','guide','setup'];
const MISS = [['L','Left'],['R','Right'],['S','Short'],['O','Long']];
const ZT = { fwy:'Fairway / fringe', rgh:'Rough', rec:'Trees', snd:'Bunker', pen:'Water', ob:'Out of bounds' };
const CATS = [['ott','Off the tee'],['app','Approach'],['arg','Around green'],['putt','Putting'],['tot','Total']];
const CATS2 = [['green','To the green'],['putt','Putting'],['tot','Total']];          // the split a hole logged in one entry gives
const T5 = o => ['Bogey or worse on a par 5','Double bogey or worse','Three-putt',`Bogey or worse with ${o.wedgeYards} yds or less in`,'Missed easy up-and-down'];
// Every club that can be put in the bag from Setup. Distances are starting points for a mid-handicap golfer and are meant to be replaced.
const CLUBS = [['D','Driver',230,250],['3W','3-wood',210,225],['5W','5-wood',195,205],['7W','7-wood',185,194],['9W','9-wood',175,183],['4H','4-hybrid',185,195],['5H','5-hybrid',175,184],['6H','6-hybrid',165,173],
  ['2i','2-iron',195,207],['3i','3-iron',185,195],['4i','4-iron',178,187],['5i','5-iron',170,178],['6i','6-iron',160,167],['7i','7-iron',150,156],['8i','8-iron',140,145],['9i','9-iron',130,134],
  ['PW','PW',118,121],['GW','GW',105,107],['SW','SW',90,91],['LW','LW',75,76],['P','Putter',0,0]]
  .map(([id, name, carry, total]) => ({ id, name, carry, total, lat: Math.round(carry * 0.085), depth: Math.round(carry * 0.07) }));
const DEF_BAG = ['D','3W','5W','4H','5i','6i','7i','8i','9i','PW','GW','SW','LW','P'].map(id => CLUBS.find(c => c.id === id));   // the bag a new user starts with
const BK = Object.keys(E.BASES), HK = BK.filter(b => b !== 'tour');
const HL = { tour:'Tour', scratch:'Scratch', h5:'5 hcp', h10:'10 hcp', h15:'15 hcp', h20:'20 hcp' }, HS = { scratch:'Scr', h5:'5', h10:'10', h15:'15', h20:'20' };

/* ---------- state ---------- */
const LS = 'strokeLedger.v1';
let practice = null;            // while practice mode is on: a snapshot of the real data, and nothing is saved
const held = {};                // account updates that arrive during practice mode, applied when it ends
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const defSettings = () => ({ baseline:'h10', argYards:50, wedgeYards:150, bag: DEF_BAG.map(c => ({ ...c })), updatedAt:0 });
const S = {
  settings: defSettings(), courses: { list:[], updatedAt:0 }, rounds: {}, dirty: { s:false, c:false, r:{} }, tomb: {},
  sync: { state:'starting', err:null },
  ui: { view:'rounds', roundId:null, hole:0, pad:null, editShot:null, confirm:null, nr:{}, statCourse:'all', statRange:'10', trend:'tot',
    courseId:null, openHole:null, editCard:false, aimMode:'tee', aimCourse:'', aimHole:'',
    tee:{ len:400, fw:30, l1:8, lType:'rec', r1:8, rType:'rec', clubs:null },
    ap:{ dist:150, lie:'fwy', club:'', gw:25, gd:30, px:12, py:15, left:'rgh', right:'rgh', short:'fwy', long:'rgh' },
    calc:{ l0:'fwy', d0:150, l1:'grn', d1:25, holed:false, pen:0 }, expLie:'fwy', backup:'', aim:null, mapEd:null, gp:null, meas:null, adv:null, qAll:false, qMore:false,
    pads:{}, last:null, mark:null, dkClub:false, newer:false, storing:0, pracEnd:false, edNote:null }
};
// Saved data and backup files are tidied before use: numbers are made numbers, so nothing typed into a file can end up in the page as code.
const nz = (v, d = 0) => { const n = +v; return v == null || v === '' || !isFinite(n) ? d : n; };
const objs = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x === 'object');
// The most each number box takes, in yards. Past these it is a slip of the thumb (1300 for 130), and looking for the best aim over ground that size locks the screen.
const MOST = { carry:400, total:400, lat:80, depth:80, side:60, gw:80, gd:80, px:80, py:80, dist:700, len:900, fw:200, l1:200, r1:200 };
/** The number typed in box k, or was (what the box held) when it is not a number that box takes. */
const LEFT = { grn:200, off:700 };          // the most a ball can have left: feet on the green, yards elsewhere
const tooFar = (d, lie) => d > (lie === 'grn' ? LEFT.grn : LEFT.off) ? `${dist(d)} ${lie === 'grn' ? 'feet is longer than any putt. If those are yards, tap where the ball lies.' : 'yards left cannot be right.'} Check the number.` : '';
const typed = (k, t, was) => { const v = pf(t); return v >= 0 && v <= MOST[k] ? v : was; };
const within = (k, v) => Math.max(k === 'side' ? -MOST[k] : 0, Math.min(MOST[k], nz(v)));          // the same limits for a bag that comes from a file
function normSettings(s) {
  const d = defSettings(), b = objs(s && s.bag); s = Object.assign({}, d, s || {});
  s.bag = b.length ? b.map(c => Object.assign({}, c, { id:String(c.id || uid()), name:String(c.name || 'Club'), carry:within('carry', c.carry), total:within('total', c.total), lat:within('lat', c.lat), depth:within('depth', c.depth), side:within('side', c.side) })) : d.bag;
  if (s.gone && typeof s.gone === 'object') { const g = {}; Object.keys(s.gone).slice(0, 200).forEach(id => { g[id] = String(s.gone[id]).slice(0, 60); }); s.gone = g; } else delete s.gone;
  if (!E.BASES[s.baseline]) s.baseline = 'h10';
  s.argYards = +s.argYards || 50; s.wedgeYards = +s.wedgeYards || 150;
  return s;
}
function normCourses(c) {
  c = c && Array.isArray(c.list) ? c : { list:[], updatedAt:0 };
  c.list = objs(c.list);
  c.list.forEach(k => {
    k.id = String(k.id || 'c' + uid()); k.name = String(k.name || 'Course');
    k.holes = objs(k.holes); k.holes.forEach(h => { const g = h.geo; if (g && g.u && !g.hb && !g.hu && Array.isArray(g.h) && g.h.length) g.hu = 1;          /* hazards he drew before December 2026 carry no date: 1 says they are his */ h.par = nz(h.par, 4) || 4; h.hcp = nz(h.hcp) || null; h.plan = Object.assign({ club:'', aim:'', avoid:'', notes:'' }, h.plan || {}); });
    k.tees = objs(k.tees); k.tees.forEach(t => { t.name = String(t.name == null ? '' : t.name); t.yards = (Array.isArray(t.yards) ? t.yards : []).map(y => nz(y)); });
  });
  return c;
}
function normRounds(rs) {
  const out = {};
  Object.keys(rs && typeof rs === 'object' ? rs : {}).forEach(id => { const r = rs[id]; if (r && typeof r === 'object') { r.id = id; out[id] = normRound(r); } });
  return out;
}
const LS_BAD = 'strokeLedger.unreadable';
const NAMED = 'strokeLedger.named'; let renamed = false;          // renamed: this device had the app when it was called Stroke Ledger, and has not been told about the new name yet
let lastText = null;            // the saved copy, as this window last read or wrote it
let notSaved = false;           // true while the device refuses to keep the data
const HAS = 'strokeLedger.has'; let hasMark = false, unread = false, blank = 0;          // blank: nothing was found when the app opened (2 while it is starting). hasMark: a mark that this device holds rounds; unread: it does, but would not hand them over when the app opened
const readLocal = () => { try { return localStorage.getItem(LS); } catch (e) { return null; } };
/** Put a saved copy of the data into the app. A damaged copy throws before anything in the app has changed. */
function takeState(j) {
  const s = normSettings(j.settings), c = normCourses(j.courses), r = normRounds(j.rounds);
  S.settings = s; S.courses = c; S.rounds = r; S.dirty = Object.assign({ s:false, c:false, r:{} }, j.dirty || {}); S.tomb = j.tomb || {};
}
function datePlans(list) { let did = false; list.forEach(c => c.holes.forEach(x => { if (x.plan && x.plan.ag && !x.plan.at) { x.plan.at = Date.now(); did = true; } })); return did; }
function loadLocal() {
  let raw = readLocal(), ok = false, seeded = false;
  if (!raw || raw === 'null') raw = readLocal();          // a phone can fail once to hand over what it holds: ask again before taking it for a new one
  try { hasMark = localStorage.getItem(HAS) === '1'; } catch (e) { /* no storage */ }
  unread = hasMark && (!raw || raw === 'null');          // nothing is written over rounds that are there but could not be read
  if (!raw || raw === 'null') blank = 2;
  try { if (localStorage.getItem(NAMED) !== '1') { if (raw && raw !== 'null') renamed = true; else if (!hasMark) localStorage.setItem(NAMED, '1'); } } catch (e) { /* no storage */ }
  if (raw && raw !== 'null') {
    try { takeState(JSON.parse(raw)); ok = true; lastText = raw; markHas(); }
    catch (e) { try { localStorage.setItem(LS_BAD, raw); } catch (e2) { /* no room for a copy */ } }          // never overwrite data that could not be read: keep it aside
  }
  if (!ok) { try { const el = document.getElementById('seed'); if (el) { takeState(JSON.parse(el.textContent)); seeded = true; } } catch (e) { /* no starter data: start empty */ } }
  const old = datePlans(S.courses.list);          // a plan from an older version carries no time: it counts from now on, not for the drives before it
  if (seeded || (old && !unread)) saveLocal();
  mergeGeo(); if (blank) { blank = 1; setTimeout(() => { saveLocal(); if (notSaved) render(); }, 1500); }
}
function saveLocal() {
  if (practice || unread || blank === 2) return;
  if (blank) { blank = 0; if (takeOther(readLocal())) { if (!S.ui.last && !S.ui.roundId) takePlace(); setTimeout(render, 0); return; } }          // a phone that was slow to hand over the rounds may have them by now: never write over them unseen
  try { const t = JSON.stringify({ settings:S.settings, courses:S.courses, rounds:S.rounds, dirty:S.dirty, tomb:S.tomb }); localStorage.setItem(LS, t); lastText = t; notSaved = false; } catch (e) { notSaved = true; }
  if (!notSaved) markHas();
}
function markHas() { if (hasMark || !Object.values(S.rounds).some(r => !r.example && hasPlay(r))) return; hasMark = true; try { localStorage.setItem(HAS, '1'); } catch (e) { /* marked the next time */ } }
/** Two windows that save in the same instant: the copy that comes in does not hold what was done here a moment ago. That is laid back on top of it, each round by its own time. True when there was something. */
function layBack(j) {
  const t = Date.now() - 3000, up = x => (x && +x.updatedAt) || 0, newer = (a, b) => up(a) > t && up(a) <= Date.now() && up(a) > up(b); let did = false;
  if (newer(S.settings, j.settings)) { j.settings = S.settings; did = true; }
  if (newer(S.courses, j.courses)) { j.courses = S.courses; did = true; }
  j.rounds = j.rounds || {}; j.tomb = j.tomb || {};
  Object.values(S.rounds).forEach(r => { if (newer(r, j.rounds[r.id]) && !(j.tomb[r.id] >= up(r))) { j.rounds[r.id] = r; delete j.tomb[r.id]; did = true; } });
  Object.keys(S.tomb).forEach(id => { if (S.tomb[id] > t && j.rounds[id] && up(j.rounds[id]) <= S.tomb[id]) { delete j.rounds[id]; j.tomb[id] = S.tomb[id]; did = true; } });
  return did;
}
/** Another window of the app on this device saved something: take its copy, so that two open windows never overwrite each other. */
function takeOther(txt, live) {
  if (!txt || txt === lastText) return false;
  let j = null; try { j = JSON.parse(txt); } catch (e) { return false; }
  if (!j || typeof j !== 'object') return false;
  if (practice) { practice = JSON.stringify({ settings:j.settings, courses:j.courses, rounds:j.rounds, pads:JSON.parse(practice).pads }); lastText = txt; unread = false; return false; }
  const late = !!live && !unread && !blank && layBack(j);
  try { takeState(j); } catch (e) { return false; }
  lastText = txt; unread = false; if (late) saveLocal();
  if (S.ui.roundId && !S.rounds[S.ui.roundId]) S.ui.roundId = null;
  return true;
}
/** Back in the app after a while: another window may have saved something, and it may be another day. */
function wake() {
  if (document.hidden) return;
  let txt = null; try { txt = localStorage.getItem(LS); } catch (e) { /* no storage */ }
  const other = takeOther(txt), newDay = S.ui.view === 'rounds' && !curRound() && !!S.ui.nr.auto && S.ui.nr.auto !== today(), moved = playedToday(curRound()), next = S.ui.view === 'rounds' && !!curRound() && drawnOn !== today();
  if (next) { leavePad(); noTips(curRound()); }          // the screen was drawn on an earlier day: a round dated ahead is played today, and the club and the Aim button of the evening before go
  if (other || newDay || moved || next) render();
}
/** A round set up on an earlier day with nothing logged in it is played today: it takes today's date, however it came on the screen, unless the golfer has said when it was played.
    With its old date it would not be known as the round being played, and would give advice while it counts. */
function playedToday(r) {
  if (!r || r.example || isCardRound(r) || hasPlay(r) || r.dated || !(r.date < today()) || !r.createdAt || (ymd(r.createdAt) > r.date && !r.was)) return false;
  r.was = r.date; r.date = today(); noTips(r); touchRound(r.id); return true;
}

/* ---------- where you were: a phone often throws the app out of memory between two shots ---------- */
const HERE = 'strokeLedger.here';
let hereWas = '';
const padWorth = p => !!(p && ((!p.soft && (p.g || p.d)) || p.m || p.p || p.own || p.lieOwn || p.d0t));          // the golfer has put something on the shot pad (soft: a pin the GPS has not confirmed yet)
/** The golfer goes on by hand: the GPS is not waited for any more, and a pin it has not confirmed goes. */
const byHand = p => { S.ui.mark = null; if (p.soft) { delete p.g; delete p.gps; p.gft = p.soft = 0; } };
/** Leave this hole's shot pad. What is half filled in is kept, and is there again when the golfer comes back to the hole. */
function leavePad() { if (S.ui.mark && S.ui.mark.then) { const i = S.ui.hole, t = markNow(); if (t) S.ui.late = `Hole ${i + 1}: ${t.charAt(0).toLowerCase() + t.slice(1)}`; }          // Save shot was tapped and the app said it would save by itself
  const p = S.ui.pad; if (p) { if (p.soft) p.d = ''; byHand(p); } if (padWorth(p)) S.ui.pads[p.key] = p; S.ui.pad = null; S.ui.dkClub = false; }
/** The round counts now, or no longer, or is being played again: what was half entered stays, and a club the app picked by itself is picked again by the rule that holds now. */
const noTips = r => Object.values(S.ui.pads).concat(S.ui.pad || []).forEach(p => { if (!p.cAuto || p.own || !p.key.startsWith(r.id + ':')) return; const h = r.holes[+p.key.slice(r.id.length + 1).split(':')[0]]; p.c = h ? suggestClub(r, h, startPos(h), p.d0, p.after) : ''; p.cAuto = !!p.c; });
/** Write down the round, the hole and what is half filled in, so that the app opens again where it was. */
function keepPlace() {
  if (practice) return;
  const r = curRound(), toPlay = q => !!q && !q.over && q.holes.some(h => !h.done), was = S.ui.last && S.rounds[S.ui.last.r], on = !!r && !r.example && !isCardRound(r) && (r === was || toPlay(r) || !toPlay(was)) && (r.date === today() || !Object.values(S.rounds).some(q => q.date === today() && !q.example && !isCardRound(q) && !q.over && q.holes.some(h => !h.done))); if (on) S.ui.last = { r:r.id, h:S.ui.hole };          // a look at an old round does not take the place of the one being played
  const l = S.ui.last, q = l && S.rounds[l.r]; let t = '';
  if (q && !q.over) {
    const pads = {}, mine = k => k.startsWith(l.r + ':'); Object.keys(S.ui.pads).filter(mine).forEach(k => { pads[k] = S.ui.pads[k]; }); if (padWorth(S.ui.pad) && mine(S.ui.pad.key)) pads[S.ui.pad.key] = S.ui.pad;
    t = JSON.stringify({ r:l.r, h:l.h, shut: on ? 0 : 1, pads });
  }
  if (t === hereWas) return; hereWas = t;
  try { if (t) localStorage.setItem(HERE, t.slice(0, -1) + `,"at":${Date.now()}}`); else localStorage.removeItem(HERE); } catch (e) { /* the app then opens on the list, as before */ }
}
function cleanPad(p, key) {
  if (!p || typeof p !== 'object') return null; const s = (v, k) => String(v == null ? '' : v).slice(0, k), g = MAPS && !p.soft && SLMap.ok(p.g) ? SLMap.r6(p.g) : null;
  return Object.assign({ key, lie: Object.prototype.hasOwnProperty.call(E.LIES, p.lie) ? p.lie : 'fwy', d: p.soft ? '' : s(p.d, 8), d0:s(p.d0, 8), c:s(p.c, 40), cAuto:!!p.cAuto, after:!!p.after, m:s(p.m, 4).replace(/[^LRSO]/g, ''), p:Math.min(2, Math.max(0, nz(p.p) | 0)), err:'', gft: p.soft ? 0 : nz(p.gft) | 0 },
    p.own ? { own:1 } : {}, p.lieOwn ? { lieOwn:1 } : {}, p.lieA ? { lieA:1 } : {}, p.d0t ? { d0t:1 } : {}, g ? { g } : {}, g && p.gps ? { gps:1 } : {}, g && nz(p.gt) > 0 ? { gt:nz(p.gt) } : {});
}
/** When the app opens: back to the hole being played, with what was half filled in. Not when the golfer had gone back to the list, or for a round of another day. */
function takePlace() {
  let j = null; try { j = JSON.parse(localStorage.getItem(HERE) || 'null'); } catch (e) { return; }
  const r = j && typeof j === 'object' && Object.prototype.hasOwnProperty.call(S.rounds, j.r) ? S.rounds[j.r] : null, h = j ? j.h | 0 : 0;
  if (!r || r.over || r.example || isCardRound(r) || h < 0 || h >= r.holes.length) return;
  const ps = j.pads && typeof j.pads === 'object' ? j.pads : {}; Object.keys(ps).slice(0, 40).forEach(k => { const p = k.startsWith(r.id + ':') && cleanPad(ps[k], k); if (p) S.ui.pads[k] = p; });
  S.ui.last = { r:r.id, h };
  if (!j.shut && (r.date === today() || Date.now() - nz(j.at) < 3 * 36e5)) { S.ui.roundId = r.id; S.ui.hole = h; }
}
/** The hole to open a round on: the one left last, or the next one after it that is not finished. */
function holeToPlay(r) {
  const n = r.holes.length, l = S.ui.last, s = l && l.r === r.id && l.h < n ? l.h : 0;
  for (let k = 0; k < n; k++) if (!r.holes[(s + k) % n].done) return (s + k) % n;
  return r.over || r.date !== today() ? 0 : s;
}
/** No club and no aim before the shot: in a round that counts while it is on, and in any older round looked at meanwhile. */
const hush = r => liveRound(r) || (!!r && (r.date !== today() || !!r.over) && !!roundOn());          // in practice mode too: the hole he is really playing stays without advice there, and a round begun in practice mode never counts
/** The round being played, one tap away at the top of the list. */
function resumeCard() {
  const open = q => !!q && !q.example && !isCardRound(q) && !q.over && (q.holes || []).some(h => !h.done), l = S.ui.last, was = l && S.rounds[l.r];
  const r = open(was) && (was.date === today() || hasPlay(was)) ? was : Object.values(S.rounds).find(q => open(q) && q.date === today() && hasPlay(q)); if (!r) return '';
  const a = E.analyzeRound(r, base(), opts());
  return `<section class="card resume" id="resume"><div class="rs-t"><b>${esc(roundName(r))}</b><span>${r.date === today() ? '' : dateLabel(r.date) + ' · '}Hole ${holeToPlay(r) + 1}${a.done ? ` · ${a.score}, ${toPar(a.score - a.par)} thru ${a.done}` : hasPlay(r) ? '' : ' · not started'}</span></div><button type="button" class="btn flag" data-act="openRound" data-id="${esc(r.id)}">Continue ›</button></section>`;
}
/* A redraw that does not come from a tap waits until the finger is off the glass: a button replaced under a finger never gets its tap. */
/* The same goes for a number that was just typed: the tap that ends the typing is on its way when the change is told, so the screen is drawn again after that tap. */
let finger = false, liftT = null, wait = false, due = false; const afterTap = [];
const calm = () => new Promise(res => { if (finger) afterTap.push(res); else res(); });
const lift = () => { finger = false; if (due) render(); afterTap.splice(0).forEach(f => f()); }, press = () => { finger = true; clearTimeout(liftT); liftT = setTimeout(lift, 5000); };          // a press whose end is never told is over after five seconds
['pointerdown', 'mousedown'].forEach(k => document.addEventListener(k, press, true));
['pointerup', 'pointercancel', 'mouseup'].forEach(k => document.addEventListener(k, () => { clearTimeout(liftT); liftT = setTimeout(lift, 40); }, true));          // an iPhone tells the mouse events and the click right after the finger is off
/* Two quick taps on one spot are one tap: after the first one another button may stand under the finger, and an answer tapped twice would be taken off again. The buttons where a
   second tap means something, such as a second penalty stroke or the next hole, still get it. */
const ONCE = /^(finishRound|delClub|rehit|undoShot|editShot|edClub|edMiss|qS|qP|qFp|qT|qC|qOk|padLie|padFt|padClub|padMiss|dk\w+)$/; let tapWas = { t:-1e9, x:0, y:0, k:'' }, swapped = -1e9;          // swapped: when the bar last changed by itself
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act]'), q = b || !e.target.closest ? null : e.target.closest('button,a,summary,select,input,textarea'), k = b ? `${b.dataset.act}:${b.dataset.v || ''}` : q ? 'box:' + (q.id || q.textContent) : 'page', was = tapWas; if (!(e.detail > 0)) return;          // from the keyboard, or from the app itself
  tapWas = { t:e.timeStamp, x:e.clientX, y:e.clientY, k };
  const same = Math.hypot(e.clientX - was.x, e.clientY - was.y) < 24;          // the bar changed by itself: nobody sees that and taps within a third of a second, so such a tap was meant for the button that stood there. On the spot of the last tap it can be a second, impatient one, and then it takes a little longer
  if (e.timeStamp > was.t && ((b && b.closest('#dock') && swapped > was.t && e.timeStamp - swapped < (same ? 600 : 330)) || (e.timeStamp - was.t < 400 && same && (k !== was.k || (b && ONCE.test(b.dataset.act)))))) { e.stopPropagation(); e.preventDefault(); }
}, true);
/* A newer version of the app is on the phone. It opens by itself only if nothing has been touched yet; otherwise the list of rounds offers it. */
let touched = false; ['pointerdown', 'keydown'].forEach(k => document.addEventListener(k, () => { touched = true; }, { capture:true, once:true }));
window.addEventListener('sl-new', () => { if (!touched && !practice && !curRound()) { location.reload(); return; } S.ui.newer = true; if (S.ui.view === 'rounds' && !curRound()) calm().then(render); });
/* Screen on: no unlocking at every ball, and no waiting for the GPS to find the phone again. Only while a round is on screen, and only if asked for. */
const AWAKE = 'strokeLedger.awake'; let lamp = null, lampAsked = false;
const canAwake = () => !!(navigator.wakeLock && navigator.wakeLock.request), wantAwake = () => { try { return localStorage.getItem(AWAKE) === '1'; } catch (e) { return false; } };
async function holdScreen() {
  const r = curRound(), on = canAwake() && wantAwake() && !document.hidden && S.ui.view === 'rounds' && !!r && !isCardRound(r) && r.date === today() && r.holes.some(h => !h.done);
  if (!on) { if (lamp) { const l = lamp; lamp = null; try { await l.release(); } catch (e) { /* already out */ } } return; }
  if (lamp || lampAsked) return; lampAsked = true;
  try { const l = await navigator.wakeLock.request('screen'); l.addEventListener('release', () => { if (lamp === l) lamp = null; }); lamp = l; } catch (e) { /* the phone says no, for example in low power mode */ }
  lampAsked = false; if (lamp) holdScreen();          // the golfer may have left the round, or changed his mind, while the phone was answering
}

/* ---------- account sync (db capability), with this device as the working copy ---------- */
let cloud = null; const timers = {}, wq = {};
const later = (k, fn, ms) => { clearTimeout(timers[k]); timers[k] = setTimeout(fn, ms); };
function touchSettings() { S.settings.updatedAt = Date.now(); if (practice) return; S.dirty.s = true; saveLocal(); later('s', pushSettings, 900); syncUi(); }
function touchCourses() { S.courses.updatedAt = Date.now(); if (practice) return; S.dirty.c = true; saveLocal(); later('c', pushCourses, 900); syncUi(); }
function touchRound(id) { const r = S.rounds[id]; if (!r) return; r.updatedAt = Date.now(); if (practice) return; S.dirty.r[id] = true; saveLocal(); later('r:' + id, () => pushRound(id), 900); syncUi(); }
function pushSettings() { if (!practice && cloud && S.dirty.s) enqueue('s', cloud.settings, clone(S.settings)); }
function pushCourses() { if (!practice && cloud && S.dirty.c) enqueue('c', cloud.courses, clone(S.courses)); }
function pushRound(id) { if (!practice && cloud && S.dirty.r[id] && S.rounds[id]) enqueue('r:' + id, cloud.rounds.doc(id), clone(S.rounds[id])); }
function removeRound(id) {
  if (practice) { delete S.rounds[id]; return; }
  delete S.rounds[id]; delete S.dirty.r[id]; clearTimeout(timers['r:' + id]); S.tomb[id] = Date.now(); saveLocal();
  if (cloud) enqueue('r:' + id, cloud.rounds.doc(id), null);
}
function enqueue(key, ref, data) { const q = wq[key] || (wq[key] = { fail:0 }); q.ref = ref; q.next = { data, at: data ? data.updatedAt : 0 }; pump(key); syncUi(); }
let active = 0; const waiting = [];
async function pump(key) {
  const q = wq[key]; if (!q || q.busy || !q.next) return;
  if (active >= 4) { if (!waiting.includes(key)) waiting.push(key); return; }
  q.busy = true; active++; const job = q.next; q.next = null;
  let retry = 0;
  try {
    if (job.data === null) await q.ref.delete(); else await q.ref.set(job.data);
    q.fail = 0;
    if (key === 's') { if (S.settings.updatedAt === job.at) S.dirty.s = false; }
    else if (key === 'c') { if (S.courses.updatedAt === job.at) S.dirty.c = false; }
    else { const id = key.slice(2); if (job.data === null) delete S.tomb[id]; else if (S.rounds[id] && S.rounds[id].updatedAt === job.at) delete S.dirty.r[id]; }
    saveLocal();
  } catch (e) {
    const code = e && e.code;
    if (['invalid_argument','quota_exceeded','revoked','not_granted','capability_disabled','capability_removed','transform_error'].includes(code)) S.sync.err = code;
    else { q.fail++; if (!q.next) q.next = job; retry = Math.min(60000, 3000 * q.fail); }
  }
  active--;
  if (retry) setTimeout(() => { q.busy = false; pump(key); }, retry); else { q.busy = false; if (q.next) pump(key); }
  const nxt = waiting.shift(); if (nxt) pump(nxt);
  syncUi();
}
const idle = key => !wq[key] || (!wq[key].busy && !wq[key].next);
function mergeDoc(kind, snap) {
  if (practice) { held[kind] = snap; return; }
  if (snap.metadata && snap.metadata.hasPendingWrites) return;
  const key = kind === 's' ? 'settings' : 'courses', push = kind === 's' ? pushSettings : pushCourses;
  if (!snap.exists) { if (!snap.metadata.fromCache && S.dirty[kind] && idle(kind)) push(); return; }
  const remote = snap.data(), local = S[key];
  if (S.dirty[kind] && (local.updatedAt || 0) > (remote.updatedAt || 0)) { if (idle(kind)) push(); return; }
  if ((remote.updatedAt || 0) === (local.updatedAt || 0)) { if (S.dirty[kind]) { S.dirty[kind] = false; saveLocal(); } return; }
  S[key] = kind === 's' ? normSettings(clone(remote)) : normCourses(clone(remote));
  S.dirty[kind] = false; saveLocal(); render();
}
function mergeRounds(snap) {
  if (practice) { held.r = snap; return; }
  let changed = false; const ids = {};
  snap.docs.forEach(d => {
    const id = d.id; ids[id] = 1;
    if (S.tomb[id]) { if (idle('r:' + id)) enqueue('r:' + id, cloud.rounds.doc(id), null); return; }
    if (d.metadata && d.metadata.hasPendingWrites) return;
    const remote = d.data(), local = S.rounds[id];
    if (local && S.dirty.r[id] && (local.updatedAt || 0) > (remote.updatedAt || 0)) { if (idle('r:' + id)) pushRound(id); return; }
    if (!local || (local.updatedAt || 0) !== (remote.updatedAt || 0)) { S.rounds[id] = normRound(clone(remote)); S.rounds[id].id = id; changed = true; }
    if (S.dirty.r[id]) { delete S.dirty.r[id]; changed = true; }
  });
  if (!snap.metadata.fromCache) {
    Object.keys(S.rounds).forEach(id => {
      if (ids[id]) return;
      if (S.dirty.r[id]) { if (idle('r:' + id)) pushRound(id); }
      else { delete S.rounds[id]; changed = true; if (S.ui.roundId === id) S.ui.roundId = null; }
    });
    Object.keys(S.tomb).forEach(id => { if (!ids[id] && idle('r:' + id)) delete S.tomb[id]; });
  }
  if (changed) { saveLocal(); render(); }
}
async function initCloud() {
  let db = null, user = null, id = null;
  try {
    if (window.claude && typeof window.claude.use === 'function') [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    id = user ? await user.id() : null;
  } catch (e) { /* no account storage in this view */ }
  if (!db || !id) { S.sync.state = 'local'; render(); return; }
  try {
    const me = db.collection('data/users/' + id);
    cloud = { settings: me.doc('settings'), courses: me.doc('courses'), rounds: me.doc('ledger').collection('rounds') };
  } catch (e) { cloud = null; S.sync.state = 'local'; syncUi(); return; }
  S.sync.state = 'loading'; syncUi();
  const seen = {}; let got = 0;
  const slow = setTimeout(() => { if (S.sync.state === 'loading') { S.sync.state = 'slow'; syncUi(); } }, 10000);
  const first = (k, snap) => { if (!seen[k] && !snap.metadata.fromCache) { seen[k] = 1; if (++got === 3) { clearTimeout(slow); S.sync.state = 'cloud'; render(); } } };
  const fail = e => { clearTimeout(slow); S.sync.state = 'error'; S.sync.err = e && e.code; syncUi(); };
  cloud.settings.onSnapshot(s => { mergeDoc('s', s); first('s', s); }, fail);
  cloud.courses.onSnapshot(s => { mergeDoc('c', s); first('c', s); }, fail);
  cloud.rounds.onSnapshot(s => { mergeRounds(s); first('r', s); }, fail);
}
function syncUi() {
  const el = $('#sync'), tx = $('#syncText'); if (!el) return;
  if (practice) { el.className = 'sync busy'; tx.textContent = 'Practice mode'; return; }
  const pending = S.dirty.s || S.dirty.c || Object.keys(S.dirty.r).length || Object.keys(wq).some(k => !idle(k));
  let cls = '', t = '';
  const st = S.sync.state;
  if (st === 'local') { t = 'Saved on this device'; cls = 'calm'; }
  else if (st === 'starting' || st === 'loading') { t = 'Loading your data'; cls = 'busy'; }
  else if (st === 'slow') { t = "Can't reach your account yet. Showing this device's copy."; cls = 'bad'; }
  else if (st === 'error' || S.sync.err) { t = 'Sync stopped. Changes stay on this device.'; cls = 'bad'; }
  else if (pending) { t = 'Saving'; cls = 'busy'; }
  else { t = 'Synced to your account'; cls = 'ok'; }
  el.className = 'sync ' + cls; tx.textContent = t;
}

/* ---------- helpers ---------- */
const base = () => S.settings.baseline;
const opts = () => ({ argYards: +S.settings.argYards || 50, wedgeYards: +S.settings.wedgeYards || 150 });
const courseById = id => S.courses.list.find(c => c.id === id);
const club = id => S.settings.bag.find(b => b.id === id);
const clubName = id => { const c = club(id) || (S.settings.gone && S.settings.gone[id] && { name: String(S.settings.gone[id]) }) || CLUBS.find(x => x.id === id); return c ? c.name : (id || ''); };   // a club taken out of the bag keeps its name on old shots
const putterId = () => { const b = S.settings.bag, p = b.find(k => /putt/i.test(k.name)) || b.find(k => k.id === 'P' && !(+k.carry > 0)); return p ? p.id : ''; };          // also when it has been given a name of its own
const allRounds = () => Object.values(S.rounds).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0));
const hasPlay = r => (r.holes || []).some(h => h.done || h.card || (h.shots && h.shots.length));
const statRounds = () => { const all = allRounds(), real = all.filter(r => !r.example && hasPlay(r)); return real.length ? real : all; };
const roundName = r => (r.segs || []).map(s => s.name).filter((n, i, a) => a.indexOf(n) === i).map((n, i, a) => { const w = a[0].split(' ')[0] + ' '; return i && n.startsWith(w) && n.length > w.length ? n.slice(w.length) : n; }).join(' / ') || 'Round';          // SDCC Caobas / Pinos: the club's name once
function dateLabel(d) { const p = String(d || '').split('-'); if (p.length < 3) return d || ''; const y = +p[0]; return `${MON[+p[1] - 1]} ${+p[2]}${y !== new Date().getFullYear() ? ', ' + y : ''}`; }
const toPar = n => n === 0 ? 'E' : (n > 0 ? '+' : '−') + Math.abs(n);
const scoreName = n => ({ '-3':'Albatross', '-2':'Eagle', '-1':'Birdie', '0':'Par', '1':'Bogey', '2':'Double bogey', '3':'Triple bogey' }[n] || (n > 0 ? `+${n}` : `−${-n}`));
const sgChip = (v, d = 2) => v == null ? '<span class="sgc pend">…</span>' : `<span class="sgc ${v > 0.0049 ? 'gain' : v < -0.0049 ? 'loss' : ''}">${fmt(v, d)}</span>`;
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
const seg = (act, cur, items, attrs = '') => `<span class="seg">${items.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${esc(v)}" ${attrs} aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</span>`;
const lieChips = (act, cur, attrs = '', only = null) => (only || Object.keys(E.LIES)).map(l => `<button type="button" class="chip" data-act="${act}" data-v="${l}" ${attrs} aria-pressed="${l === cur}"><span class="liedot z-${l}"></span>${E.LIES[l]}</button>`).join('');
const clubChips = (act, cur, attrs = '') => S.settings.bag.map(c => `<button type="button" class="chip" data-act="${act}" data-v="${esc(c.id)}" ${attrs} aria-pressed="${c.id === cur}">${esc(c.name)}</button>`).join('');
const missChips = (act, cur, attrs = '') => MISS.map(([v, l]) => `<button type="button" class="chip" data-act="${act}" data-v="${v}" ${attrs} aria-pressed="${(cur || '').includes(v)}">${l}</button>`).join('');
const missText = m => MISS.filter(([v]) => (m || '').includes(v)).map(x => x[1].toLowerCase()).join(' ');
const toggleMiss = (m, v) => { m = m || ''; if (m.includes(v)) return m.replace(v, ''); const opp = { L:'R', R:'L', S:'O', O:'S' }[v]; return m.replace(opp, '') + v; };
function tbl(head, rows) { return `<div class="twrap"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
function sgBars(sg, scale, unit, cats = CATS) {
  const val = k => sg[k] * scale, mx = Math.max(1, ...cats.map(c => Math.abs(val(c[0]))));
  return `<div class="bars" role="img" aria-label="Strokes gained by part of the game">` + cats.map(([k, l]) => {
    const v = val(k), w = Math.min(100, Math.abs(v) / mx * 100).toFixed(1);
    return `<div class="bar-row${k === 'tot' ? ' tot' : ''}" title="${l}: ${fmt(v)} ${unit}"><span>${l}</span><span class="bt"><span class="bneg">${v < 0 ? `<i style="width:${w}%"></i>` : ''}</span><span class="bpos">${v > 0 ? `<i style="width:${w}%"></i>` : ''}</span></span><span class="bv num">${fmt(v)}</span></div>`;
  }).join('') + `</div>`;
}

/* ---------- rounds that count for a handicap: no club or aim advice while they are being played ---------- */
/* Rule 4.3a lets a golfer use distances, notes and advice prepared before the round. It does not allow a device to recommend a club or a line of play
   from where the ball lies, and the USGA counts advice on a screen the player can readily see as used. So in such a round the app shows distances and the
   hole plans, and keeps its club suggestion, the Aim tool and today's measured club distances to itself until the round is over. */
const POST_K = 'strokeLedger.post';
const POST_SEG = [['1', 'Counts for handicap'], ['0', "Doesn't count"]];
const POST_ON = 'Distances and your hole plans, but no club or aim advice until the round is over (Rule 4.3a).';
const POST_OFF = 'The app suggests a club and the Aim tool is on. Do not post a score played with them.';
const postPref = () => { try { return localStorage.getItem(POST_K) !== '0'; } catch (e) { return true; } };          // the kind of round chosen last on this device
/** True for a round that counts and is being played today, in practice mode too: advice looked up there would be advice on the hole he is playing. A round from another day, an example and a round begun in practice mode are free to show everything. */
const liveRound = r => !!r && !r.example && !isCardRound(r) && r.post !== false && !r.over && r.date === today() && (r.holes || []).some(h => !h.done);
/** The round that keeps aim advice off elsewhere in the app: one that counts, with shots in it, not finished. */
const roundOn = () => Object.values(S.rounds).find(r => liveRound(r) && hasPlay(r)) || null;
function postRow(r) {
  if (practice || r.example || isCardRound(r) || r.over || r.date !== today() || !r.holes.some(h => !h.done)) return '';
  const on = r.post !== false;
  return `<div class="btnrow" id="postRow"><span class="lbl">This round</span>${seg('roundPost', on ? '1' : '0', POST_SEG)}</div><p class="sub">${on ? POST_ON : POST_OFF}</p>`;
}

/* ---------- Rounds ---------- */
/** The date a new round starts with: today, moving on with the day if the app stays open overnight, unless the golfer typed another date. */
function roundDate(nr) { const t = today(); if (!nr.date || (nr.auto && nr.date === nr.auto && nr.auto !== t)) { nr.date = t; nr.auto = t; } return nr.date; }
const nrPost = () => S.ui.nr.post == null ? postPref() : S.ui.nr.post;
function vRounds() { const r = S.ui.roundId && S.rounds[S.ui.roundId]; return r ? (isCardRound(r) ? vCardRound(r) : vRound(r)) : vRoundList(); }
/** The new name, said once. An iPhone keeps the name an icon was given on the day it was added, and deleting the icon deletes the rounds. */
const namedNote = () => `<div class="note maphint" id="named"><span><b>Stroke Ledger is now called WEEK.</b> It is the same app, and your rounds, bag and courses are as you left them.${STANDALONE ? ' The icon on your Home Screen may keep the old name. Do not delete it to change that: your rounds would be deleted with it.' : ''}</span><button type="button" class="btn ghost sm" data-act="namedOff">Got it</button></div>`;
function vRoundList() {
  const cs = S.courses.list, rs = allRounds().reverse(), nr = S.ui.nr;
  let h = '';
  if (IOS && !STANDALONE && !hintSeen()) h += `<div class="note maphint"><span><b>Put this app on your Home Screen.</b> In Safari, tap the Share button, then Add to Home Screen. Do it before you set up your bag or enter rounds: the Home Screen app keeps its own data. Then open it once from the icon while you have a signal, so it is stored for the course.</span><button type="button" class="btn ghost sm" data-act="hintOff">Got it</button></div>`;
  else h += bagNudge();
  if (S.ui.newer) h += `<div class="note maphint okn" id="newer"><span><b>A new version of the app is ready.</b> Your rounds stay as they are.</span><button type="button" class="btn sm" data-act="newer">Open it</button></div>`;
  if (S.ui.storing) h += `<p class="note" id="storing" role="status">${S.ui.storing === 2 ? '<b>The app is not stored on this phone yet,</b> so it does not open without a signal. Open it again where the signal is good.' : '<b>Storing the app on this phone.</b> Keep it open for a moment while you have a signal. After that it opens without one.'}</p>`;
  const going = resumeCard(); if (renamed && !going && !badText()) h += namedNote();
  h += going + backupNag();
  if (!cs.length) {
    h += `<section class="card"><h2 class="h2">New round</h2><p class="empty">${S.sync.state === 'loading' || S.sync.state === 'starting' ? 'Loading your courses.' : 'Add a course first. Each course needs a par and a yardage for every hole.'}</p><div class="btnrow"><button class="btn" data-act="go" data-view="courses">Go to Courses</button></div></section>`;
  } else {
    roundDate(nr);
    if (!courseById(nr.c1)) nr.c1 = cs[0].id;
    const c1 = courseById(nr.c1); if (!c1.tees.some(t => t.name === nr.t1)) nr.t1 = c1.defaultTee || (c1.tees[0] || {}).name || '';
    const c2 = courseById(nr.c2); if (!c2) nr.c2 = ''; else if (!c2.tees.some(t => t.name === nr.t2)) nr.t2 = c2.defaultTee || (c2.tees[0] || {}).name || '';
    h += `<form class="card" data-sub="newRound"><h2 class="h2">New round</h2><div class="frow">
      <label class="f">Date<input type="date" id="nr-date" data-ch="nr" data-k="date" value="${esc(nr.date)}"></label>
      <label class="f">First nine<select id="nr-c1" data-ch="nr" data-k="c1">${cs.map(c => opt(c.id, `${c.name} (${c.holes.length})`, nr.c1)).join('')}</select></label>
      <label class="f">Tees<select id="nr-t1" data-ch="nr" data-k="t1">${c1.tees.map(t => opt(t.name, t.name, nr.t1)).join('')}</select></label>
      <label class="f">Second nine<select id="nr-c2" data-ch="nr" data-k="c2">${opt('', 'None', nr.c2)}${cs.map(c => opt(c.id, `${c.name} (${c.holes.length})`, nr.c2)).join('')}</select></label>
      ${c2 ? `<label class="f">Tees<select id="nr-t2" data-ch="nr" data-k="t2">${c2.tees.map(t => opt(t.name, t.name, nr.t2)).join('')}</select></label>` : ''}
    </div>${practice ? '' : `<div class="btnrow"><span class="lbl">This round</span>${seg('nrPost', nrPost() ? '1' : '0', POST_SEG)}</div>
    <p class="sub" id="nrPostNote">${nrPost() ? POST_ON : POST_OFF}</p>`}
    <div class="btnrow"><span class="lbl">Log</span>${seg('nrLog', nrLog(), LOG_SEG)}</div>
    <p class="sub">${nrLog() === 'hole' ? 'Once a hole is over: tee result, first putt, putts, score and one question. About seven taps, nothing to type.' : 'Club, lie and distance for each shot.'}</p>
    <div class="btnrow"><button class="btn flag" type="submit">Start round</button></div></form>`;
  }
  h += `<div class="btnrow"><h2 class="h2">Rounds</h2><span class="grow"></span><button class="btn ghost sm" data-act="go" data-view="setup">${CARD ? 'Import scorecards' : 'Import from TheGrint'}</button></div>`;
  if (!rs.length) h += `<p class="empty">No rounds yet. Start one above, then log each shot: the club, where the ball finished and how far it has left.</p>`;
  else h += `<div class="rlist">` + rs.map(r => {
    const a = E.analyzeRound(r, base(), opts());
    return `<button class="rcard" data-act="openRound" data-id="${esc(r.id)}">
      <span class="rc-date">${dateLabel(r.date)}</span>
      <span class="rc-name">${esc(roundName(r))}${r.example ? ' <em class="tag">Example</em>' : ''}${isCardRound(r) ? ` <em class="tag alt">${r.src === 'card' ? 'Scorecard' : 'TheGrint'}</em>` : ''}${r.post === false && !r.example && !isCardRound(r) ? ' <em class="tag alt">Not for handicap</em>' : ''}<small>${a.done ? `${toPar(a.score - a.par)} through ${a.done} hole${a.done > 1 ? 's' : ''}` : hasPlay(r) ? 'No hole finished yet' : 'Not started'}</small></span>
      <span class="rc-score num">${a.done ? a.score : '–'}</span>${sgChip(a.done && a.all.n ? a.all.sg : null)}</button>`;
  }).join('') + `</div><p class="sub">The chip on each round is total strokes gained against the ${esc(E.BASES[base()])} benchmark.</p>`;
  return h;
}
const startPos = h => (h.shots.length && h.next && h.next.d > 0) ? h.next : { lie:'tee', d:+h.ty || +h.yards || 0 };
const posText = (lie, d) => `${E.LIES[lie]} ${dist(d)} ${lie === 'grn' ? 'ft' : 'yd'}`;
const FROM = { tee:'the tee', fwy:'the fairway', rgh:'the rough', snd:'the sand', rec:'the trees', grn:'the green' };
function normRound(r) {
  const lie = l => Object.prototype.hasOwnProperty.call(E.LIES, l) ? l : 'fwy';
  r.date = /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : ''; r.holes = objs(r.holes); r.segs = objs(r.segs); if (!/^\d{4}-\d{2}-\d{2}$/.test(r.was)) delete r.was;
  r.holes.forEach(h => {
    h.n = nz(h.n, 1); h.par = nz(h.par, 4) || 4; h.yards = nz(h.yards); h.shots = objs(h.shots);
    h.shots.forEach(s => { s.lie = lie(s.lie); s.d = s.u ? null : nz(s.d); if (s.p) s.p = nz(s.p); if (s.m) s.m = String(s.m); });
    if (h.next) { if (typeof h.next === 'object') { h.next.lie = lie(h.next.lie); h.next.d = nz(h.next.d); } else delete h.next; }
    if (h.card) {
      const c = h.card; h.card = { s:nz(c.s), p: c.p == null || c.p === '' ? null : nz(c.p), t:nz(c.t), pen:String(c.pen || '') };
      if (nz(c.fp) > 0) h.card.fp = nz(c.fp); if (c.c) h.card.c = String(c.c); if (c.cg) h.card.cg = 1; if (c.tp) h.card.tp = 1;
      if (!h.shots.length) h.done = h.card.s > 0;
    }
    if (h.ok != null) h.ok = +h.ok ? 1 : 0;
    if (h.ty != null) { h.ty = nz(h.ty); if (!(h.ty > 0)) delete h.ty; }
    if (!h.done && h.shots.length && !h.next) { const s = h.shots.pop(); h.next = backTo(s); }          // older saves kept the ball's current spot as an unfinished last shot
  });
  return r;
}
/** The club the shot pad starts on. On the green, the putter. From the tee, the hole plan's club, else the longest club on a par 4 or 5.
    Inside the around-the-green distance, the club used most often from there before. Otherwise the club whose total is nearest the distance: the
    total is where the ball finishes. In a round that counts only the putter and the plan's club are given before the shot (see liveRound); with
    played set the shot has been hit, and the same choice is a guess at what it was hit with. */
const reachOf = k => +k.total || +k.carry;
const nearestClub = (bag, d) => bag.slice().sort((p, q) => Math.abs(reachOf(p) - d) - Math.abs(reachOf(q) - d))[0];
const offDeck = bag => { const b = bag.filter(k => k.id !== 'D' && !/driver/i.test(k.name)); return b.length ? b : bag; };          // the clubs for a shot that is not from a tee
function suggestClub(r, h, st, d0, played) {
  const put = putterId();
  if (st.lie === 'grn') return put;
  if (st.lie === 'rec') return '';                       // a recovery shot is anyone's guess
  const full = S.settings.bag.filter(k => +k.carry > 0 && k.id !== put); if (!full.length) return '';
  const x = holeDef(h), plan = (x && x.plan) || {}, first = st.lie === 'tee';
  if (first && plan.club && full.some(k => k.id === plan.club)) return plan.club;
  if (!played && hush(r)) return '';
  if (first && h.par >= 4) return full.slice().sort((p, q) => reachOf(q) - reachOf(p))[0].id;
  const d = first && pf(d0) > 0 ? pf(d0) : +st.d; if (!(d > 0)) return '';
  const arg = opts().argYards;
  if (!first && d <= arg) {
    const n = {};
    Object.values(S.rounds).forEach(r => { if (!r.example) (r.holes || []).forEach(z => (z.shots || []).forEach(s => { if (s.c && s.lie !== 'grn' && s.lie !== 'tee' && +s.d <= arg && full.some(k => k.id === s.c)) n[s.c] = (n[s.c] || 0) + 1; })); });
    const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    return top || full.slice().sort((p, q) => +p.carry - +q.carry)[0].id;
  }
  return nearestClub(first ? full : offDeck(full), d).id;
}
/** Where the next shot most likely finishes, before anything is known of it. From further out most shots do not finish on the green, and yards typed as feet would go unseen. */
const firstLie = (h, st) => st.lie === 'grn' ? 'grn' : (st.lie === 'tee' && h.par >= 4) ? 'fwy' : st.d <= 200 ? 'grn' : 'fwy';
function padFor(r, hi) {
  const h = r.holes[hi], n = h.shots.length, key = `${r.id}:${hi}:${n}`;
  if (S.ui.pad && S.ui.pad.key === key) return S.ui.pad;
  const st = startPos(h);
  if (S.ui.pads[key]) { const kept = S.ui.pads[key]; delete S.ui.pads[key]; if (!n && !kept.d0t) kept.d0 = String(st.d || ''); return (S.ui.pad = kept); }          // left half filled in: as it was, with the yards the hole has now
  const lie = firstLie(h, st);
  const c = suggestClub(r, h, st, st.d);
  return (S.ui.pad = { key, lie, d:'', d0:String(st.d || ''), c, cAuto: !!c, m:'', p:0, err:'' });
}
/** A shot taken back goes into its pad again with everything that was entered: the club, where it finished, the distance, the pin, the miss and the penalty. was: where it finished. */
function giveBack(s, was) {
  const r = curRound(), h = curHole(); delete S.ui.pads[`${r.id}:${S.ui.hole}:${h.shots.length}`]; S.ui.pad = null;
  const p = padFor(r, S.ui.hole), again = was && s.p && was.lie === s.lie && +was.d === +s.d;          // a ball hit again after out of bounds finished nowhere
  if (s.c) { p.c = s.c; p.cAuto = false; p.own = 1; } if (s.m) p.m = s.m; if (s.p && !again) p.p = Math.min(2, s.p);
  if (!h.shots.length && +s.d > 0) { p.d0 = String(s.d); if (+s.d !== startPos(h).d) p.d0t = 1; }
  if (was && !again && was.d > 0) { p.lie = was.lie; const geo = geoOf(holeDef(h)); if (!SLMapOk(was.g) || (geo && was.lie !== 'grn' && was.lie !== (lieAt(was.g, geo) || 'fwy'))) p.lieOwn = 1; p.d = String(was.d); if (SLMapOk(was.g)) { p.g = was.g; p.gps = 1; } }
}
const SLMapOk = g => typeof SLMap !== 'undefined' && SLMap.ok(g);
/** The next hole with no score, going on past the last one: a round can start on the 10th. -1 when every hole has one. */
const nextOpen = (r, i) => { const n = r.holes.length; for (let k = 1; k < n; k++) if (!r.holes[(i + k) % n].done) return (i + k) % n; return -1; };
const openHoles = r => r.holes.map((h, i) => h.done ? 0 : i + 1).filter(Boolean);
const openText = r => { const o = openHoles(r); return o.length === 1 ? `Hole ${o[0]} has no score.` : o.length <= 4 ? `Holes ${o.slice(0, -1).join(', ')} and ${o[o.length - 1]} have no score.` : `${o.length} holes have no score.`; };
/** Where Next hole leads: to the next hole without a score. In a round that is over, or of another day, simply to the next one. */
const goOn = (r, i) => { const nx = nextOpen(r, i); return nx >= 0 || (!r.over && !r.example && r.date === today()) ? nx : i < r.holes.length - 1 ? i + 1 : -1; };
/** The buttons under a finished hole: on to the next one without a score, or the end of the round. */
function onward(r, hi) {
  const nx = goOn(r, hi); if (S.ui.confirm === 'finish') return `<span>${openText(r)} Finish the round?</span><button class="btn sm ghost" type="button" data-act="finishRound">Finish anyway</button><button class="btn sm" type="button" data-act="cancel">Keep playing</button>`;
  return `${nx < 0 || hi === r.holes.length - 1 ? `<button class="btn ${nx < 0 ? 'flag' : 'ghost'}" type="button" data-act="finishRound">${r.over ? 'Close the round' : 'Finish round'}</button>` : ''}${nx < 0 ? '' : `<button class="btn flag" type="button" data-act="hole" data-i="${nx}">${nx === hi + 1 ? 'Next hole' : `Hole ${nx + 1}`} ›</button>`}`;
}
/** The shot has been played (its ball is marked, or where it finished is tapped): in a round that counts the club is now a note about the past, so the app may guess it. */
/** The ball is marked where this shot starts from: it has not been played yet, and a club would be advice. */
const notYet = (h, p) => { const geo = p.g && geoOf(holeDef(h)); if (!geo) return false; const st = startPos(h), tee = st.lie === 'tee', a = tee ? teeOf(h, geo) : spotOf(h, geo); return (!!a && SLMap.dist(p.g, a) < (tee ? 60 : Math.max(8, Math.min(20, 0.3 * st.d)))) || ((tee || !a) && st.d > 0 && SLMap.dist(p.g, pinOf(h, geo)) > 0.7 * st.d); };
/** The GPS says he still stands where this shot is played from: it has not been hit, wherever he has tapped on the photo. */
const standing = h => { const fx = MAPS && SLMap.fresh(), geo = fx && geoOf(holeDef(h)); if (!geo) return false; const st = startPos(h), a = h.shots.length ? spotOf(h, geo) : teeOf(h, geo); return a ? SLMap.dist(fx.ll, a) < Math.max(8, Math.min(h.shots.length ? 25 : 60, 0.3 * st.d)) : st.d > 0 && Math.abs(SLMap.dist(fx.ll, pinOf(h, geo)) - st.d) < Math.min(20, 0.3 * st.d); };
function guessClub(r, h, p) { if (!p.c && !p.own && liveRound(r) && !notYet(h, p) && !standing(h)) { p.c = suggestClub(r, h, startPos(h), p.d0, true); p.cAuto = p.after = !!p.c; } }
/** A par 3 whose yardage changed (tee or flag moved): pick the club again, unless the golfer already chose one. */
function resuggest(h, p) { if (p && p.cAuto && !p.after && !h.shots.length) { p.c = suggestClub(curRound(), h, startPos(h), p.d0); p.cAuto = !!p.c; } }
/** Where the aim was, if the aim tool is on for this shot: kept with the shot so the GPS can later measure how far off line it finished. */
function aimNow(h) { const r = curRound(); if (hush(r)) return null; const geo = h && geoOf(holeDef(h)); if (!r || !geo || curHole() !== h) return null; const a = aimState(r, S.ui.hole, geo); return a && SLMap.ok(a.pt) ? SLMap.r6(a.pt) : null; }
function mkShot(h, p) {
  S.ui.confirm = null; { const r = curRound(); if (r && r.over && r.date === today()) { delete r.over; if (liveRound(r)) { const c = p.c; noTips(r); p.c = c; } } }          // a shot is entered: the round goes on
  const st = startPos(h), d0 = h.shots.length ? st.d : (pf(p.d0) > 0 ? pf(p.d0) : st.d);
  const s = { lie:st.lie, d:d0, c:p.c || '' };
  const g0 = h.shots.length ? st.g : h.tg; if (g0) s.g = g0;
  if (p.m) s.m = p.m;
  if (p.p) s.p = p.p;
  if (st.lie !== 'grn') { const a = aimNow(h), x = !a && st.lie === 'tee' && h.par >= 4 && holeDef(h); if (a) s.a = a; else if (x && x.plan && SLMap.ok(x.plan.ag)) s.a = SLMap.r6(x.plan.ag); }
  return s;
}
/** A hole with no yardage on the card: the tee shot cannot be scored until the golfer says how long it plays. The number typed is
    kept for this hole, and fills the blank on the course's scorecard so it is there next time. True when it is still missing. */
function needsYards(h, p) {
  if (p.slip) { delete p.slip; render(); return true; }          // the tap that ended the typing was Save: the question comes first
  if (h.shots.length || +h.yards > 0) return false;
  const y = Math.round(pf(p.d0));
  if (!(y > 0)) { p.err = 'Enter how many yards the hole plays, in the Hole plays box above. The tee shot cannot be scored without it.'; render(); return true; }
  h.yt = 1; typedYards(h, y);
  return false;
}
function typedYards(h, y) {
  const was = +h.yards || 0, r = curRound(), c = courseById(h.cid), sg = r && (r.segs || []).find(s => s.courseId === h.cid), t = c && sg && c.tees.find(k => k.name === sg.tee);
  h.yards = y;
  if (t && (+t.yards[h.n - 1] || 0) === was) { t.yards[h.n - 1] = y; touchCourses(); }
}
/** Take the last shot off a hole. Putts logged by "2 putts" or "3 putts" with no length come off together with the putt that
    started them, so the ball goes back to a spot whose distance is known. */
function popShot(h) { let s = h.shots.pop(); while (s && s.u && h.shots.length) s = h.shots.pop(); return s; }
const spotText = x => x.u ? 'Green, length not logged' : posText(x.lie, x.d);
const unloggedAfter = (h, i) => { let k = 0; for (let j = i + 1; h.shots[j] && h.shots[j].u; j++) k++; return k; };
function vRound(r) {
  const o = opts(), a = E.analyzeRound(r, base(), o);
  const hi = S.ui.hole = Math.max(0, Math.min(S.ui.hole | 0, r.holes.length - 1));
  const h = r.holes[hi], ha = a.holes[hi], n = h.shots.length;
  const course = courseById(h.cid), plan = course && course.holes[h.n - 1] ? course.holes[h.n - 1].plan : null;
  const anySg = a.holes.some(x => x.shots.some(s => s.sg != null) || (x.card && x.sgTot != null)), quick = quickOn(r, h), cards = a.holes.some(x => x.card && x.done);
  let out = `<div class="rhead"><button class="btn ghost sm" data-act="closeRound">‹ Rounds</button>
    <div class="rtitle"><b>${esc(roundName(r))}</b><span>${dateLabel(r.date)}${r.example ? ' · <em class="tag">Example</em>' : ''}</span></div>
    <div class="rsum${a.done ? '' : ' none'}"><span class="big num">${a.done ? a.score : '–'}</span><span class="sub">${a.done ? `${toPar(a.score - a.par)}${a.done < r.holes.length ? ` thru ${a.done}` : ''}` : anySg ? '' : 'no holes yet'}</span>${sgChip(anySg ? a.live.tot : null)}</div></div>`;
  out += `<div class="strip${r.holes.length > 9 ? ' two' : ''}" style="grid-template-columns:repeat(${Math.min(9, r.holes.length)},1fr)">` + r.holes.map((x, i) => {
    const xa = a.holes[i]; let cls = 'hb';
    if (i === hi) cls += ' cur';
    if (xa.done) { const dl = xa.score - x.par; cls += dl <= -2 ? ' s-2' : dl === -1 ? ' s-1' : dl === 0 ? '' : dl === 1 ? ' s1' : ' s2'; } else if (x.shots.length || x.card) cls += ' part';
    return `<button class="${cls}" data-act="hole" data-i="${i}" aria-label="Hole ${i + 1}${xa.done ? ', score ' + xa.score : ''}"><i>${i + 1}</i><b class="num">${xa.done ? xa.score : x.shots.length || x.card ? '·' : ''}</b></button>`;
  }).join('') + `</div>` + quickNote(r, hi) + (r.was && !hasPlay(r) ? `<div class="note maphint" id="redated"><span>With nothing logged on ${dateLabel(r.was)}, this round now has today's date.</span><button type="button" class="btn sm" data-act="dateBack">It was played on ${dateLabel(r.was)}</button></div>` : r.dated && !hasPlay(r) ? `<div class="note maphint" id="dated"><span>Kept as a round of ${dateLabel(r.date)}.</span><button type="button" class="btn sm" data-act="dateNow">I am playing it today</button></div>` : '');
  if (r.over && !r.example && !practice && r.date === today() && openHoles(r).length) out += `<section class="card" id="overNote"><p class="sub">This round is marked as finished${r.post === false || hush(r) ? '' : ', so club and aim advice is on'}. ${openText(r)}</p><div class="btnrow"><button class="btn sm ghost" type="button" data-act="playOn">I am still playing it</button></div></section>`;
  out += `<section class="card"><div class="holehead"><h2>Hole ${hi + 1}</h2><span class="meta">Par ${h.par} · ${h.ty ? `${h.ty} yds today` : `${h.yards} yds`}</span>
    <span class="nav"><button class="btn ghost sm" data-act="hole" data-i="${hi - 1}" ${hi ? '' : 'disabled'} aria-label="Previous hole">‹</button><button class="btn ghost sm" data-act="hole" data-i="${hi + 1}" ${hi < r.holes.length - 1 ? '' : 'disabled'} aria-label="Next hole">›</button></span></div>`;
  if (plan && (plan.club || plan.aim || plan.avoid)) out += `<p class="plan"><b>Plan:</b> ${[plan.club && esc(clubName(plan.club)), plan.aim && esc(plan.aim), plan.avoid && 'avoid ' + esc(plan.avoid)].filter(Boolean).join(' · ')}</p>`;
  out += mapPanel(r, hi);
  let list = '';
  if (n) list = `<ul class="shots">` + h.shots.map((s, i) => {
    const x = ha.shots[i], ed = S.ui.editShot === i, nx = h.shots[i + 1] || (!h.done && h.next) || null, holed = !nx && h.done, more = unloggedAfter(h, i);
    const bits = [hitText(h, i), s.m && 'missed ' + missText(s.m), s.p && `+${s.p} penalty`, more && `strokes gained includes the next ${more > 1 ? more + ' putts' : 'putt'}`, s.u && 'counted in the putt before'].filter(Boolean).join(' · ');
    let row = `<li class="shot"><button class="shot-main" data-act="editShot" data-i="${i}" aria-expanded="${ed}"><span class="sn num">${i + 1}</span><span class="liedot ${nx ? 'z-' + nx.lie : 'z-hole'}"></span>
      <span class="sl"><b>${s.c ? esc(clubName(s.c)) : 'Shot ' + (i + 1)}</b><span>${spotText(s)} → ${nx ? spotText(nx) : holed ? 'holed' : '…'}</span>${bits ? `<small>${bits}</small>` : ''}</span>${s.u ? '<span class="sgc pend">–</span>' : sgChip(x.sg)}</button>`;
    if (ed) row += `<div class="shot-ed"><div class="chips"><span class="lbl">Club</span>${clubChips('edClub', s.c, `data-i="${i}"`)}</div>
      ${i === 0 ? `<label class="f inline">Hit from<input id="ed-d0" type="text" inputmode="decimal" autocomplete="off" data-ch="edD0" value="${esc(s.d)}"><span>yards</span></label>` : ''}
      ${nx && !s.u ? `${nx.u ? '' : `<div class="chips"><span class="lbl">Finished</span>${lieChips('edLie', nx.lie, `data-i="${i}"`, ['fwy','rgh','snd','rec','grn'].concat(nx.lie === 'tee' ? ['tee'] : []))}</div>`}
      <label class="f inline">Left to the hole<input id="ed-d" type="text" inputmode="decimal" autocomplete="off" data-ch="edD" data-i="${i}" value="${esc(nx.u ? '' : nx.d)}"${nx.u ? ' placeholder="not logged"' : ''}><span>${nx.lie === 'grn' ? 'feet' : 'yards'}</span></label>${S.ui.edNote && S.ui.edNote.h === h && S.ui.edNote.i === i ? `<p class="sub" role="status">${esc(S.ui.edNote.t)}</p>` : ''}` : ''}
      ${s.u ? '' : `<div class="chips"><span class="lbl">Missed</span>${missChips('edMiss', s.m, `data-i="${i}"`)}</div>
      <div class="chips"><span class="lbl">Penalty strokes</span>${seg('edPen', String(s.p || 0), [['0','None'],['1','+1'],['2','+2']], `data-i="${i}"`)}</div>`}
      <div class="btnrow"><button class="btn ghost sm danger" data-act="delShot" data-i="${i}">${s.u ? 'Delete this putt' : 'Delete shot'}</button><span class="grow"></span><button class="btn sm" data-act="editShot" data-i="${i}">Done</button></div></div>`;
    return row + `</li>`;
  }).join('') + `</ul>`;
  const mapped = MAPS && !!geoOf(holeDef(h));          // with a map, the shot pad sits right under the photo and the list follows it
  if (!mapped || ha.done) out += list;
  if (ha.done && !ha.card) {
    out += `<div class="holed"><div class="res"><span class="big num">${ha.score}</span><span>${scoreName(ha.score - h.par)}</span>${sgChip(ha.sg.tot)}</div>
      <div class="btnrow"><button class="btn ghost sm" data-act="reopen">Reopen hole</button>${onward(r, hi)}</div></div>${okRow(h)}`;
  }
  out += `</section>`;
  if (quick) out += quickCard(r, hi, ha);
  else if (!ha.done) {
    const p = padFor(r, hi), st = startPos(h), live = liveRound(r), onGreen = st.lie === 'grn', put = putterId();
    const b = (act, v, label, on) => `<button type="button" class="qb" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${label}</button>`, row = (t, inner, k) => `<div class="qrow"><span class="lbl">${t}</span><div class="qg" style="--n:${k}">${inner}</div></div>`;
    const few = onGreen && put && !S.ui.qAll && (!p.c || p.c === put), clubs = few ? S.settings.bag.filter(k => k.id === put) : S.settings.bag;          // on the green it is the putter; the rest of the bag is one tap away
    const tip = onGreen ? '' : !(p.cAuto && p.c) ? 'Pick the club you hit.' : !live ? 'The club is picked for you from the hole plan or the distance: tap another if you hit something else.' : p.after ? 'The club is a guess from the distance you had: tap the one you hit.' : 'The club is from your plan for this hole: tap another if you hit something else.';
    out += `<form class="card pad" data-sub="addShot"><div class="padhead"><span class="lbl">Shot ${n + 1}</span><b>${n ? `From ${FROM[st.lie]}, ${dist(st.d)} ${onGreen ? 'feet' : 'yards'} out` : 'From the tee'}</b></div>${markRow(h, p, n)}
      ${n ? '' : `<label class="f inline">Hole plays<input id="pad-d0" type="text" inputmode="numeric" autocomplete="off" data-in="padD0" data-ch="padD0" value="${esc(p.d0)}"><span>yards today</span></label>${geoOf(holeDef(h)) ? '<p class="sub">Tees moved today? Tap the T on the photo, then drag it.</p>' : ''}`}
      ${row('Where did it finish?', ['fwy','rgh','snd','rec','grn'].map(l => b('padLie', l, `<span class="liedot z-${l}"></span>${E.LIES[l]}`, l === p.lie)).join(''), 5)}
      <label class="dist"><input id="pad-d" type="text" inputmode="decimal" autocomplete="off" data-in="padD" data-ch="padD" value="${esc(p.d)}" placeholder="0" aria-label="Distance left to the hole"><span>${p.lie === 'grn' ? 'feet' : 'yards'} left to the hole</span></label>
      ${p.lie === 'grn' ? row('Or tap the nearest length', FEET.map(f => b('padFt', f, f === 60 ? '60+' : f, pf(p.d) === f)).join(''), 7) : ''}
      ${p.err ? `<p class="err" role="alert">${esc(p.err)}</p>` : ''}
      ${p.askH ? `<div class="note" id="askHoled" role="alert"><p><b>Which one went in?</b> ${pf(p.d) > 0 ? `You entered ${esc(p.d)} ${p.lie === 'grn' ? 'feet' : 'yards'} left.` : 'The ball is marked on the photo.'}</p><div class="btnrow"><button type="button" class="btn sm" data-act="holed" data-sure="1">This shot, from ${n ? `${dist(st.d)} ${onGreen ? 'feet' : 'yards'}` : 'the tee'}</button>${p.lie === 'grn' && pf(p.d) > 0 ? `<button type="button" class="btn sm flag" data-act="holedNext">The next one, from ${esc(p.d)} feet</button>` : ''}<button type="button" class="btn ghost sm" data-act="holedNo">Neither</button></div></div>` : ''}
      ${row(`Club${p.cAuto && p.c && !onGreen ? ` <em class="tag alt" id="clubSugg">${!live ? 'Suggested' : p.after ? 'Guess' : 'Your plan'}</em>` : ''}`, clubs.map(k => b('padClub', k.id, esc(k.name), k.id === p.c)).join('') + (few ? '<button type="button" class="qb" data-act="qAll">Other</button>' : ''), 5)}
      ${tip ? `<p class="sub">${tip}</p>` : ''}
      <div class="btnrow savebar"><button class="btn${onGreen ? '' : ' flag'}" type="submit">Save shot</button><button class="btn ${onGreen ? 'flag' : 'ghost'}" type="button" data-act="holed">Holed it</button>${onGreen ? `<button class="btn ghost" type="button" data-act="putts" data-v="2">2 putts</button><button class="btn ghost" type="button" data-act="putts" data-v="3">3 putts</button>` : ''}</div>
      <div class="pad-last">${row('Missed, if you want to note it', MISS.map(([v, l]) => b('padMiss', v, l, (p.m || '').includes(v))).join(''), 4)}${row('Penalty strokes', [['0', 'None'], ['1', '+1'], ['2', '+2']].map(([v, l]) => b('padPen', v, l, String(p.p || 0) === v)).join(''), 3)}</div>
      <div class="btnrow"><button class="btn ghost sm" type="button" data-act="rehit">OB or lost: re-hit</button>${n ? `<button class="btn ghost sm" type="button" data-act="undoShot">Undo last shot</button>` : ''}</div>
      <details class="help"><summary>How this works</summary><p class="sub">Say where the ball finished and how far it has left, then Save shot. ${geoOf(holeDef(h)) ? 'Marking the ball on the map fills in the distance for you. ' : ''}Tap Holed it when the shot goes in. Missed and Penalty are optional.</p>
        ${onGreen ? `<p class="sub">2 putts and 3 putts finish the hole from here. Give the next putt's length first if you know it. Left blank, the app scores your putting from this putt's length and the number of putts.</p>` : ''}${n || !geoOf(holeDef(h)) ? '' : `<p class="sub">Standing on the tee box, Mark the tee here does the same as dragging the T. Both last for this round only.</p>`}</details></form>`;
  }
  if (mapped && !ha.done && n) out += `<section class="card"><h3 class="h3">Shots on this hole</h3>${list}</section>`;
  if (anySg) {
    const t5 = T5(o), only = a.all.n - a.two.n;
    out += `<section class="card" id="roundSum"><h3 class="h3">This round vs ${esc(E.BASES[base()])}</h3>${cards ? sgBars({ green:a.two.green, putt:a.two.putt, tot:a.all.sg }, 1, 'strokes', CATS2) + (Math.abs(a.live.tot - a.all.sg) > 0.005 ? '<p class="sub">Finished holes only. The number at the top also counts the hole in play.</p>' : '') + (only ? `<p class="sub">${only} hole${only > 1 ? 's' : ''} without the first putt's length count${only > 1 ? '' : 's'} in the total only.</p>` : '') : sgBars(a.live, 1, 'strokes')}
      <div class="kv"><div><b>${a.girN ? a.gir : '–'}<small> / ${a.girN}</small></b><span>Greens in regulation</span></div><div><b>${a.firN ? a.fir : '–'}<small> / ${a.firN}</small></b><span>Fairways</span></div>
      <div><b>${a.putts}</b><span>Putts</span></div><div><b>${a.udN ? a.ud : '–'}<small> / ${a.udN}</small></b><span>Up-and-downs</span></div><div><b>${a.pens}</b><span>Penalty strokes</span></div></div>
      <div class="t5"><span class="lbl">Tiger 5 mistakes: ${a.t5.reduce((x, y) => x + y, 0)}</span>${t5.map((l, i) => `<div><span>${l}</span><b class="num">${a.t5[i]}</b></div>`).join('')}</div></section>`;
  }
  const top5 = bestOf(shotsOf(r, a), 5);
  if (top5.length) out += `<section class="card"><h3 class="h3">${top5.length === 5 ? 'Best 5 shots of the round' : 'Best shots of the round so far'}</h3>${shotRows(top5, false)}<p class="sub">Ranked by strokes gained against the ${esc(E.BASES[base()])} benchmark. Tap a shot to go to its hole.</p></section>`;
  { const row = postRow(r), logs = !r.example && !r.over && r.holes.some(q => !q.done), quit = logs && !practice && hasPlay(r) && !ha.done;
    if (row || logs) out += `<section class="card">${row}${logs ? `<div class="btnrow"><span class="lbl">Log</span>${seg('logMode', r.log === 'hole' ? 'hole' : 'shot', LOG_SEG)}</div><p class="sub">It counts for the holes you have not started. What you have entered stays.</p>` : ''}${quit ? `<div class="btnrow">${S.ui.confirm === 'finish' ? onward(r, hi) : '<button class="btn sm ghost" type="button" data-act="finishRound">Stop here and finish the round</button>'}</div>` : ''}</section>`; }
  if (mapped) out += `<section class="card"><div class="btnrow"><span class="lbl">GPS updates</span>${seg('gpsMode', SLMap.gps.mode, [['live','Live'],['tap','Battery saver']])}</div><p class="sub">${SLMap.gps.mode === 'tap' ? 'Battery saver: the GPS wakes only when you tap Mark ball here, Me or the GPS button on the photo.' : 'Live: the GPS follows you while the photo is on screen. Battery saver uses less power.'}</p>
    ${canAwake() && r.date === today() && r.holes.some(q => !q.done) ? `<div class="btnrow"><span class="lbl">Screen</span>${seg('awake', wantAwake() ? '1' : '0', [['0','Locks as usual'],['1','Stays on']])}</div><p class="sub">Stays on: no unlocking at each ball, and the GPS does not have to find you again. It uses more battery.</p>` : ''}</section>`;
  out += `<section class="card">${!r.example && hasPlay(r) && !liveRound(r) ? `<div class="frow"><label class="f">Played on<input type="date" id="r-date" data-ch="rDate" max="${today()}" value="${esc(r.date)}"></label></div>` : ''}<label class="f">Round notes<textarea id="r-notes" data-in="roundNotes" data-ch="roundNotes">${esc(r.notes || '')}</textarea></label>
    <div class="btnrow">${S.ui.confirm === 'delRound' ? `<span>Delete this round for good?</span><button class="btn sm danger ghost" data-act="delRound">Delete</button><button class="btn sm ghost" data-act="cancel">Keep</button>` : `<button class="btn sm ghost danger" data-act="ask" data-v="delRound">Delete round</button>`}</div></section>`;
  return out + dock(r, hi, ha, quick, mapped);
}

/* ---------- the thumb bar: on a phone, what this shot needs is always at the bottom of the screen, so nothing has to be scrolled to ---------- */
/* It does the same things as the buttons on the page. Its own names (dk…) keep the two apart. */
const LIE_S = { fwy:'Fairway', rgh:'Rough', snd:'Sand', rec:'Trees', grn:'Green' };
function dock(r, hi, ha, quick, mapped) {
  const h = r.holes[hi], n = h.shots.length, last = hi === r.holes.length - 1, nx = goOn(r, hi);
  const ready = ha.done && !(ha.card && (!quickFull(h) || quickWrong(h)));          // one entry: while a question is open, or the numbers cannot be right, the bar does not stand over the card
  const bar = (msg, inner, side = '') => `<div class="dock${ready ? ' done' : ''}" id="dock" role="group" aria-label="Buttons for this shot"><div class="dk-t"><p class="dk-m" id="dockMsg">${msg}</p>${side}</div>${inner}</div>`;
  const big = (act, label, v = '', cls = 'flag') => `<button type="button" class="btn ${cls}" data-act="${act}" data-v="${v}">${label}</button>`, line = inner => `<div class="dk-r">${inner}</div>`;
  const b = (act, v, label, on) => `<button type="button" class="qb" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${label}</button>`, grid = (k, inner) => `<div class="qg" style="--n:${k}">${inner}</div>`;
  if (S.ui.confirm === 'finish') return bar(`${openText(r)} Finish the round?`, line(big('dkFinish', 'Finish anyway', '', 'ghost') + big('dkKeep', 'Keep playing')));
  if (ha.done && ha.card && quickWrong(h)) return bar(quickWrong(h), line(big('qGo', `Check hole ${hi + 1}`)));
  if (ha.done) { const sg = ha.card ? ha.sgTot : ha.sg.tot; return bar(`Hole ${hi + 1}: <b>${ha.score}</b>, ${scoreName(ha.score - h.par).toLowerCase()}${sg == null ? '' : `, ${fmt(sg)} strokes gained`}`, (!ha.card && h.ok == null && !r.over && r.date === today() ? `<div class="dk-q"><span>Right target, full commitment?</span>${b('qOk', 1, 'Yes', false)}${b('qOk', 0, 'No', false)}</div>` : '') + line((!openHoles(r).length ? big('toSum', 'Summary', '', 'ghost') : nx >= 0 && last ? big('dkFinish', 'Finish round', '', 'ghost') : '') + big('dkNext', nx < 0 ? (r.over ? 'Close the round' : 'Finish round') : `Hole ${nx + 1} ›`))); }
  if (quick) return bar(h.card ? 'This hole is not finished yet.' : 'When the hole is over:', line(big('qGo', `Log hole ${hi + 1}`)));
  const p = padFor(r, hi), st = startPos(h), d = pf(p.d), green = p.lie === 'grn', ago = p.g && p.gt ? Math.floor((Date.now() - p.gt) / 60000) : 0, noted = (p.p ? `, <b>+${p.p} penalty</b>` : '') + (ago >= 3 ? `, marked ${ago < 120 ? ago + ' minutes' : 'hours'} ago` : '');
  if (!p.g && !p.d) {
    if (st.lie === 'grn') return bar(p.err ? esc(p.err) : `Putting from ${dist(st.d)} feet`, line(big('dkHoled', 'Holed it') + big('dkPutts', '2 putts', 2, 'ghost') + big('dkPutts', '3 putts', 3, 'ghost')));
    const a = mapped ? aimState(r, hi, geoOf(holeDef(h))) : null, risk = a && a.at ? riskText(a.at.p) : '';          // a round that does not count, with Aim on: what the aim gives, in view while the cross is dragged
    return bar(p.err ? esc(p.err) : (a ? `<b>${esc(a.club.name)}</b> aimed ${yds(a.d)} yards out, leaves <b>${yds(a.left)}</b>${risk ? `. ${risk.charAt(0).toUpperCase() + risk.slice(1)}` : ''}` : `Shot ${n + 1}, ${n ? `from ${FROM[st.lie]}, ${dist(st.d)} yards out` : 'from the tee'}`) + noted, line((mapped ? big('dkMark', 'Mark ball here') : big('dkPad', 'Enter this shot')) + (n && st.d <= 60 ? big('dkHoled', 'Holed it', '', 'ghost') : '')));
  }
  const msg = p.err ? esc(p.err) : (green ? (d > 0 ? `On the green, <b>${dist(d)} feet</b> left` : `${p.gft ? `About ${p.gft} feet ${p.gps ? 'by GPS' : 'on the photo'}` : 'On the green'}. How long is the putt, in feet?`) : d > 0 ? `<b>${dist(d)} yards</b> left` : 'Type the yards left in the box above.') + noted;
  return bar(msg, grid(5, Object.keys(LIE_S).map(l => b('dkLie', l, LIE_S[l], l === p.lie)).join('')) + (green ? grid(7, FEET.map(f => b('dkFt', f, f === 60 ? '60+' : f, d === f)).join('')) : '') + (S.ui.dkClub ? grid(5, S.settings.bag.map(k => b('dkClub', k.id, esc(k.name), k.id === p.c)).join('')) : '')
    + line((p.err && green && !(d > 0) ? big('dkHoled', 'Holed it', '', 'ghost') : `<button type="button" class="btn ghost" data-act="dkClubs" aria-expanded="${!!S.ui.dkClub}">${p.c ? esc(clubName(p.c)) : 'Which club?'} ${S.ui.dkClub ? '▾' : '▴'}</button>`) + big('dkSave', `Save shot ${n + 1}`)), `<button type="button" class="dk-x" data-act="dkClear">${p.g ? 'Remove pin' : 'Clear'}</button>`);
}

/* ---------- one entry per hole: the whole hole in a few taps once it is over ---------- */
/* On the round: log = 'hole'. On the hole: card = { s, p, t, pen, fp, c, cg, tp }: score, putts, tee result, penalty letters, first putt in feet, tee
   club, cg 1 when that club is the app's guess, tp 1 when the penalty came off the tee. ok (1 or 0) is the golfer's own verdict on the decisions. */
const LOG_K = 'strokeLedger.log';
const LOG_SEG = [['shot', 'Every shot'], ['hole', 'One entry per hole']];
const logPref = () => { try { return localStorage.getItem(LOG_K) === 'hole' ? 'hole' : 'shot'; } catch (e) { return 'shot'; } };
const setLogPref = v => { try { localStorage.setItem(LOG_K, v); } catch (e) { /* not kept: asked again next time */ } };
const nrLog = () => S.ui.nr.log || logPref();
const FEET = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 60];          // close together where a foot matters, far apart where it does not
const quickOn = (r, h) => !(h.shots || []).length && (!!h.card || r.log === 'hole');
const penCount = c => (String(c.pen || '').match(/[OWDP]/g) || []).length;
/** Numbers that cannot all be true. */
function quickWrong(h) {
  const c = h.card; if (!c || !(c.s > 0) || c.p == null) return '';
  const pen = penCount(c);
  return c.s - c.p - pen < 1 ? `A score of ${c.s} with ${c.p} putt${c.p === 1 ? '' : 's'}${pen ? ` and ${pen} penalty stroke${pen === 1 ? '' : 's'}` : ''} leaves no stroke to reach the green. Check them.` : '';
}
/** Every question answered. */
const quickFull = h => { const c = h.card; return !!c && c.s > 0 && c.t > 0 && c.p != null && (c.p === 0 || c.fp > 0) && h.ok != null; };
const longClubs = () => { const put = putterId(); return S.settings.bag.filter(k => +k.carry > 0 && k.id !== put).sort((a, b) => reachOf(b) - reachOf(a)); };
/** The club this tee shot was most likely hit with: the hole plan's, else the one tapped most on this hole before, else the longest on a par 4 or 5
    and the one whose total fits a par 3. Only asked once the tee shot is over (see liveRound). */
function teeGuess(r, h) {
  const bag = longClubs(); if (!bag.length) return '';
  const x = holeDef(h), plan = (x && x.plan) || {}, n = {};
  if (plan.club && bag.some(k => k.id === plan.club)) return plan.club;
  Object.values(S.rounds).forEach(q => { if (q.example || q === r) return; (q.holes || []).forEach(z => {
    if (z.cid !== h.cid || z.n !== h.n) return;
    const c = z.card ? (z.card.cg ? '' : z.card.c) : z.shots && z.shots[0] && z.shots[0].c;
    if (c && bag.some(k => k.id === c)) n[c] = (n[c] || 0) + 1;
  }); });
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || (h.par >= 4 ? bag[0] : nearestClub(bag, +h.ty || +h.yards || 150)).id;
}
/** One tap on the entry card. Answering the last blank question moves the round on to the next hole; correcting an answer never does. */
function quickEdit(f) {
  const r = curRound(), h = curHole(); if (!r || !h || (h.shots || []).length) return;
  const was = quickFull(h), had = h.done, hi = S.ui.hole, c = h.card || (h.card = { s:0, p:null, t:0, pen:'' });
  f(c, h);
  if (!c.s && c.p == null && !c.t && !c.pen && !c.fp && !c.c && h.ok == null) delete h.card;
  h.done = !!(h.card && h.card.s > 0);
  const top = () => { const q = $('#quick'); return q ? q.getBoundingClientRect().top : null; }, y0 = top();
  S.ui.confirm = null; if (r.over && !had && r.date === today() && openHoles(r).length) { delete r.over; noTips(r); } touchRound(r.id);
  if (!was && quickFull(h) && !quickWrong(h) && nextOpen(r, hi) >= 0) { S.ui.hole = nextOpen(r, hi); S.ui.adv = { id:r.id, i:hi }; S.ui.pad = null; S.ui.qAll = S.ui.qMore = false; render(); window.scrollTo(0, 0); }
  else { render(); const y1 = top(); if (y0 != null && y1 != null && Math.abs(y1 - y0) > 0.5) window.scrollBy(0, y1 - y0);
    const q = !had && h.done && h.ok == null && $('#quick [data-act=qOk]'), over = q ? q.getBoundingClientRect().bottom + 10 - $('#tabs').getBoundingClientRect().top : 0; if (over > 0 && getComputedStyle($('#tabs')).position === 'fixed') window.scrollBy(0, over); }          // the round's header grows a line once a score is in: the buttons stay under the thumb. On the smallest phone the one question left then comes out from behind the tabs
}
const quickPutts = c => c.p === 0 ? 'no putt' : `${c.p} putt${c.p === 1 ? '' : 's'}${c.fp ? ` from ${c.fp} feet` : ''}`;
function quickNote(r, hi) {
  const a = S.ui.adv; if (!a || a.id !== r.id || a.i === hi) return '';
  const h = r.holes[a.i], c = h.card; if (!c) return '';
  return `<div class="note maphint" id="advNote"><span><b>Hole ${a.i + 1} saved:</b> ${c.s}, ${quickPutts(c)}.</span><button type="button" class="btn ghost sm" data-act="hole" data-i="${a.i}">Change it</button></div>`;
}
function quickCard(r, hi, ha) {
  const h = r.holes[hi], c = h.card || {}, p3 = h.par === 3, bag = longClubs(), last = hi === r.holes.length - 1, wrong = quickWrong(h);
  const b = (act, v, label, on, sub = '') => `<button type="button" class="qb" data-act="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
  const row = (t, inner, n) => `<div class="qrow"><span class="lbl">${t}</span><div class="${n ? 'qg' : 'qw'}"${n ? ` style="--n:${n}"` : ''}>${inner}</div></div>`;
  const tee = p3 ? [[1, 'Left'], [3, 'Green'], [2, 'Right'], [4, 'Short'], [6, 'Long']] : [[1, 'Left'], [3, 'Fairway'], [2, 'Right'], [5, 'Other miss']];
  let list = S.ui.qAll ? bag : p3 ? bag.slice().sort((p, q) => Math.abs(reachOf(p) - (h.ty || h.yards)) - Math.abs(reachOf(q) - (h.ty || h.yards))).slice(0, 4).sort((p, q) => reachOf(q) - reachOf(p)) : bag.slice(0, 4);
  if (c.c && !list.some(k => k.id === c.c)) list = list.slice(0, 3).concat(bag.filter(k => k.id === c.c));          // the club in use always shows, in the same row
  const times = v => String(c.pen || '').split(v).length - 1, pen = (v, l) => b('qPen', v, l + (times(v) > 1 ? ` ×${times(v)}` : ''), times(v));
  const nm = d => d === -1 ? 'Birdie' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double' : d === 3 ? 'Triple' : d > 0 ? `+${d}` : `−${-d}`, sc = v => b('qS', v, v, c.s === v, nm(v - h.par));
  const main = [-1, 0, 1, 2, 3, 4].map(d => h.par + d), rest = []; for (let v = 1; v <= h.par + 9; v++) if (!main.includes(v)) rest.push(v);
  const more = S.ui.qMore || rest.includes(c.s);
  let out = `<section class="card pad" id="quick" aria-label="Hole ${hi + 1}, one entry">
    ${+h.yards > 0 && !h.yt ? '' : `<label class="f inline">Hole plays<input id="q-yds" type="text" inputmode="numeric" autocomplete="off" data-ch="qYds" value="${+h.yards || ''}"><span>yards: needed for strokes gained</span></label>${S.ui.yErr && S.ui.yErr.h === h ? `<p class="err" role="alert">${esc(S.ui.yErr.t)}</p>` : ''}`}
    ${row(`Hole ${hi + 1}: tee shot`, tee.map(([v, l]) => b('qT', v, l, c.t === v)).join(''), tee.length)}
    ${row(`Club off the tee${c.c && c.cg ? ' <em class="tag alt" id="qGuess">Guess</em>' : ''}`, list.map(k => b('qC', k.id, esc(k.name), c.c === k.id)).join('') + (S.ui.qAll || bag.length <= list.length ? '' : `<button type="button" class="qb" data-act="qAll">More</button>`), 5)}
    ${row('Penalty, only if there was one', pen('W', 'Water') + pen('O', 'OB, lost') + pen('P', 'Other') + (penCount(c) ? b('qTp', 1, 'Off the tee', c.tp) : ''), 4)}
    <div class="${c.p === 0 ? 'qoff' : ''}">${row(c.p === 0 ? 'First putt: none, holed from off the green' : 'First putt, feet', FEET.map(f => b('qFp', f, f === 60 ? '60+' : f, c.fp === f)).join(''), 7)}</div>
    ${row('Putts', [0, 1, 2, 3, 4, 5].map(v => b('qP', v, v, c.p === v)).join(''), 6)}
    ${row('Score, penalties included', main.map(sc).join('') + (more ? '' : `<button type="button" class="qb" data-act="qMore" aria-label="Other scores">…</button>`) + (more ? rest.map(sc).join('') : ''), more ? 6 : 7)}
    ${row('Right target, full commitment?', b('qOk', 1, 'Yes', h.ok === 1) + b('qOk', 0, 'No', h.ok === 0), 2)}
    ${wrong ? `<p class="err" role="alert">${wrong}</p>` : ''}`;
  if (ha.done) out += `<div class="holed"><div class="res"><span class="big num">${ha.score}</span><span>${scoreName(ha.score - h.par)}</span>${sgChip(ha.sgTot)}</div>
      <div class="btnrow">${onward(r, hi)}</div></div>
      ${ha.two ? `<p class="sub">Strokes gained: ${fmt(ha.two.green)} getting on the green, ${fmt(ha.two.putt)} putting.</p>` : ''}`;
  out += `<div class="btnrow">${h.card ? (S.ui.confirm === 'qClear' ? `<span>Clear this hole?</span><button class="btn sm danger ghost" type="button" data-act="qClear">Clear</button><button class="btn sm ghost" type="button" data-act="cancel">Keep</button>` : `<button class="btn ghost sm" type="button" data-act="ask" data-v="qClear">Clear this hole</button>`) : `<button class="btn ghost sm" type="button" data-act="logMode" data-v="shot">Log every shot instead</button>`}</div>
    <p class="sub">${ha.done ? 'Saved. Tap anything to correct it.' : `Tap in any order. ${last ? '' : 'When everything is answered the app moves to the next hole. '}The last question is about every shot on the hole: judge the decision, not where the ball finished.`}</p></section>`;
  return out;
}
/** The same question for a hole logged shot by shot, once it is holed. */
const okRow = h => `<div class="btnrow" id="okRow"><span class="sub">Right target and full commitment on every shot?</span>${seg('qOk', h.ok == null ? '' : String(h.ok), [['1', 'Yes'], ['0', 'No']])}</div>`;

/* ---------- best shots: the top five of a round and the top ten ever ---------- */
/** Every shot whose strokes gained is known, from finished holes and holes still in play. Scorecard rounds have no shots. */
function shotsOf(r, a) {
  const out = [];
  (r.holes || []).forEach((h, hi) => {
    const ha = a.holes[hi]; if (!ha || ha.card) return;
    (h.shots || []).forEach((s, i) => {
      const sg = ha.shots[i] && ha.shots[i].sg; if (sg == null) return;
      const nx = h.shots[i + 1] || (h.done ? null : h.next), holed = !h.shots[i + 1] && h.done, more = unloggedAfter(h, i);
      out.push({ rid:r.id, date:r.date, cid:h.cid, hn:h.n, hi, par:h.par, i, lie:s.lie, d:+s.d, c:s.c || '', sg, cat:ha.shots[i].cat, nl: holed ? 'holed' : more ? 'putts' : nx ? nx.lie : '', nd: holed || !nx ? 0 : more ? more + 1 : +nx.d });
    });
  });
  return out;
}
const bestOf = (list, n) => list.slice().sort((p, q) => q.sg - p.sg || (p.date < q.date ? -1 : p.date > q.date ? 1 : p.hi - q.hi || p.i - q.i)).slice(0, n);
function shotRows(list, withRound) {
  return `<ol class="best">${list.map((x, i) => { const c = courseById(x.cid);
    return `<li><button type="button" data-act="openShot" data-r="${esc(x.rid)}" data-h="${x.hi}"><span class="sn num">${i + 1}</span>
      <span class="bl"><b>${esc(clubName(x.c) || 'Shot')}</b><span>${posText(x.lie, x.d)} → ${x.nl === 'holed' ? 'holed' : x.nl === 'putts' ? `holed in ${x.nd} putts` : x.nl ? posText(x.nl, x.nd) : ''}</span>
      <small>${withRound ? `${dateLabel(x.date)} · ${esc(c ? c.name : (((S.rounds[x.rid] || {}).segs || []).find(s => s.courseId === x.cid) || {}).name || 'Round')}, hole ${x.hn}` : `Hole ${x.hi + 1}`} · par ${x.par} · ${CATN[x.cat]}</small></span>${sgChip(x.sg)}</button></li>`; }).join('')}</ol>`;
}
function vBest() {
  const rs = statRounds(), b = base(), o = opts(), bn = E.BASES[b]; let all = [], nShot = 0, nCard = 0;
  rs.forEach(r => { if (isCardRound(r)) { nCard++; return; } const list = shotsOf(r, E.analyzeRound(r, b, o)); if (list.length) { nShot++; all = all.concat(list); } });
  const top = bestOf(all, 10), onlyEx = all.length && all.every(x => S.rounds[x.rid] && S.rounds[x.rid].example);
  const cardNote = nCard ? ` Your ${nCard} imported scorecard round${nCard > 1 ? 's have' : ' has'} no shot distances, so ${nCard > 1 ? 'they' : 'it'} cannot appear here.` : '';
  let h = `<section class="card"><h2 class="h2">Top 10 shots</h2><p class="sub">Your ten best shots ever by strokes gained, measured against the ${esc(bn)} benchmark. Tap one to open its hole. Change the benchmark in the header and the list is ranked again.</p>`;
  if (!top.length) return h + `<p class="empty">No shots to rank yet. Log a round shot by shot and its best shots land here.${cardNote}</p></section>`;
  h += shotRows(top, true) + `<p class="sub">From ${all.length} shot${all.length > 1 ? 's' : ''} in ${nShot} round${nShot > 1 ? 's' : ''} logged shot by shot.${cardNote}</p>`;
  if (onlyEx) h += `<p class="note">These shots come from the example round. It drops out when you log or import your first round.</p>`;
  return h + `</section>`;
}

/* ---------- TheGrint scorecard rounds ---------- */
const TEE_TXT = ['–','Left','Right','Fairway','Short','Missed','Long','Far left','Far right'];
const PEN_TXT = { O:'OB', W:'Water', D:'Drop', S:'Greenside bunker', F:'Fairway bunker' };
const penText = pen => { const s = String(pen || ''), n = (s.match(/P/g) || []).length; return [n ? `${n} penalty stroke${n > 1 ? 's' : ''}` : ''].concat(s.replace(/P/g, '').split('').map(p => PEN_TXT[p] || '')).filter(Boolean).join(', ') || '–'; };
/** The number printed on the card: the course's own hole number, also when a round skipped its first holes. With two nines the second runs from 10. */
const holeNo = (r, i) => (r.segs || []).length === 1 && r.holes[i].n ? r.holes[i].n : i + 1;
function vCardRound(r) {
  const a = E.analyzeRound(r, base(), opts());
  let out = `<div class="rhead"><button class="btn ghost sm" data-act="closeRound">‹ Rounds</button>
    <div class="rtitle"><b>${esc(roundName(r))}</b><span>${dateLabel(r.date)} · <em class="tag alt">${r.src === 'card' ? 'Scorecard' : 'TheGrint'}</em></span></div>
    <div class="rsum"><span class="big num">${a.done ? a.score : '–'}</span><span class="sub">${a.done ? `${toPar(a.score - a.par)}${a.done < r.holes.length ? ` thru ${a.done}` : ''}` : ''}</span>${sgChip(a.all.n ? a.all.sg : null)}</div></div>`;
  out += `<section class="card">${tbl(['Hole','Par','Yards','Score','SG','Putts','Tee shot','Trouble'], r.holes.map((h, i) => {
    const x = a.holes[i], c = h.card || {};
    return [holeNo(r, i), h.par, h.yards || '–', `<b class="num">${x.score == null ? '–' : x.score}</b>`, x.sgTot == null ? '–' : sgChip(x.sgTot), c.p == null ? '–' : c.p,
      h.par === 3 ? (c.t === 3 ? 'Green' : TEE_TXT[c.t] || '–') : (TEE_TXT[c.t] || '–'), penText(c.pen)];
  }))}
    <p class="sub">${r.src === 'card' ? 'Imported from a scorecard' : 'Imported from TheGrint'}. It has no shot distances, so it counts toward total strokes gained, greens, fairways, putts, penalties and hole history, but not the strokes gained split by part of the game. SG is the ${esc(E.BASES[base()])} benchmark's expected score from the tee minus your score.</p></section>`;
  out += `<section class="card"><div class="btnrow">${S.ui.confirm === 'delRound' ? `<span>Delete this round for good?</span><button class="btn sm danger ghost" data-act="delRound">Delete</button><button class="btn sm ghost" data-act="cancel">Keep</button>` : `<button class="btn sm ghost danger" data-act="ask" data-v="delRound">Delete round</button>`}</div></section>`;
  return out;
}
let xlsxLoading = null;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxLoading) xlsxLoading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/xlsx.full.min.js';
    s.onload = () => window.XLSX ? res(window.XLSX) : rej(new Error('load'));
    s.onerror = () => { xlsxLoading = null; rej(new Error('load')); };
    document.head.appendChild(s);
  });
  return xlsxLoading;
}
const nk = s => String(s).toLowerCase().replace(/[^a-z0-9%]/g, '');
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const p2 = n => String(n).padStart(2, '0');
function rowsOf(X, wb, name) {
  const sn = wb.SheetNames.find(n => nk(n) === nk(name)); if (!sn) return null;
  return X.utils.sheet_to_json(wb.Sheets[sn], { raw:true, defval:null }).map(r => { const o = {}; for (const k in r) o[nk(k)] = r[k]; return o; });
}
function xlDate(X, v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number') { const d = X.SSF.parse_date_code(v); return d && d.y > 1990 ? `${d.y}-${p2(d.m)}-${p2(d.d)}` : ''; }
  if (v instanceof Date) return `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}`;
  let m = String(v).match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
  m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${p2(m[1])}-${p2(m[2])}` : '';
}
/** A nine by the name in a file: the course with just that name, else one whose name holds it ("Pinos" for "SDCC Pinos"). */
const nineNamed = p => { const l = S.courses.list.filter(c => c.holes.length === 9); return l.find(c => c.name.trim().toLowerCase() === p) || l.find(c => c.name.toLowerCase().includes(p)); };
function buildImport(X, wb) {
  const H = rowsOf(X, wb, 'Holes'), R = rowsOf(X, wb, 'Rounds') || [];
  if (!H || !H.length) throw new Error('This workbook has no "Holes" sheet with rows in it. Choose the TheGrint stats workbook.');
  const miss = ['roundid','hole','par','score'].filter(k => !(k in H[0]));
  if (miss.length) throw new Error(`The Holes sheet is missing these columns: ${miss.join(', ')}.`);
  const meta = {}, by = {};
  R.forEach(r => { if (r.roundid != null) meta[String(r.roundid)] = r; });
  H.forEach(h => { if (h.roundid == null || !(+h.score > 0) || !(+h.hole > 0) || !(+h.par > 0)) return; (by[String(h.roundid)] = by[String(h.roundid)] || []).push(h); });
  const out = { rounds:[], courses:[], holes:0, skipped: R.filter(r => r.roundid != null && !by[String(r.roundid)]).length, fresh:0, changed:0, same:0, noYards:0 };
  const best = {};
  const shortName = c => { const p = c.split('|').map(s => s.trim()); return p[1] && p[0].length < 12 ? `${p[0]}, ${p[1]}` : p[0]; };
  Object.keys(by).forEach(rid => {
    const hs = by[rid].sort((a, b) => a.hole - b.hole), m = meta[rid] || {};
    const date = xlDate(X, m.date) || xlDate(X, hs[0].date) || today();
    const cname = String(m.course || 'TheGrint round').trim(), teeName = m.tee == null ? '' : String(m.tee).trim();
    const parts = cname.split('|')[0].split('/').map(s => s.trim().toLowerCase()).filter(Boolean);
    const nines = parts.map(nineNamed);
    const nineOf = h => nines[+h.hole > 9 ? 1 : 0];
    const linked = parts.length <= 2 && hs.every(h => { const c = +h.hole <= 18 && nineOf(h), x = c && c.holes[(+h.hole - 1) % 9]; return x && +x.par === +h.par; });
    const key = 'tg-' + slug(cname), segs = [];
    const holes = hs.map(h => {
      const c = linked ? nineOf(h) : null, cid = c ? c.id : key, nm = c ? c.name : shortName(cname);
      if (!segs.some(s => s.courseId === cid)) segs.push({ courseId:cid, name:nm, tee:teeName });
      if (!(+h.yards > 0)) out.noYards++;
      const putts = (h.putts == null || h.putts === '' || isNaN(+h.putts)) ? null : +h.putts;
      return { cid, n: c ? ((+h.hole - 1) % 9) + 1 : +h.hole, par:+h.par, yards:+h.yards || 0, shots:[], done:true,
        card:{ s:+h.score, p:putts, t:+h.teeshotcode || 0, pen:String(h.penaltycodes || '').toUpperCase().replace(/[^OWDSF]/g, '') } };
    });
    const id = 'tg-' + slug(rid), r = { id, src:'grint', date, createdAt: Date.parse(date) || 0, updatedAt:0, notes:'', segs, holes };
    const old = S.rounds[id], canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {}) : v, sig = x => JSON.stringify(canon([x.date, x.segs, x.holes]));   // saved rounds can come back with their fields in another order
    r.state = !old ? 'fresh' : sig(old) === sig(r) ? 'same' : 'changed'; out[r.state]++;
    out.rounds.push(r); out.holes += holes.length;
    if (!linked && (!best[key] || hs.length > best[key].hs.length || (hs.length === best[key].hs.length && date > best[key].date))) best[key] = { cname, teeName, hs, date };
  });
  Object.keys(best).forEach(key => {
    if (courseById(key)) return;
    const b = best[key], n = Math.max(...b.hs.map(h => +h.hole)) > 9 ? 18 : 9, at = i => b.hs.find(x => +x.hole === i + 1);
    out.courses.push({ id:key, name:shortName(b.cname), defaultTee:b.teeName || 'Played', tees:[{ name:b.teeName || 'Played', yards:Array.from({ length:n }, (_, i) => { const h = at(i); return h ? +h.yards || 0 : 0; }) }],
      holes:Array.from({ length:n }, (_, i) => { const h = at(i); return { par: h ? +h.par : 4, hcp: h && +h.strokeindex > 0 ? +h.strokeindex : null, plan:{ club:'', aim:'', avoid:'', notes:'' } }; }) });
  });
  out.rounds.sort((a, b) => a.date < b.date ? -1 : 1);
  return out;
}
/* ---------- scorecard template: one row per hole, typed by hand or copied out of any scorecard app ---------- */
const IMPORT_MODE = 'card';            // 'card' in the copy made for sharing, where the import card is built around the template
const TEMPLATE_B64 = '';                // the blank template workbook, filled in when that copy is built
const CARD = IMPORT_MODE === 'card';
const isCardRound = r => r.src === 'grint' || r.src === 'card';
const CARD_COLS = { date:['date','fecha','day'], course:['course','coursename','campo','club'], tee:['tee','tees','teebox','salida'], hole:['hole','holeno','holenumber','hoyo'], par:['par'],
  yards:['yards','yardage','yds','distance','length','yardas'], score:['score','strokes','gross','golpes'], putts:['putts','putt','puts'],
  fairway:['fairway','fw','fir','fairwayhit','teeshot','calle'], pen:['penalties','penalty','penaltystrokes','pen','castigos'] };
const CARD_FW = { hit:3, h:3, y:3, yes:3, si:3, f:3, fw:3, fairway:3, c:3, center:3, centre:3, '1':3, 'true':3, left:1, l:1, izq:1, izquierda:1, right:2, r:2, der:2, derecha:2,
  short:4, corto:4, long:6, largo:6, over:6, miss:5, missed:5, m:5, no:5, n:5, x:5, '0':5, 'false':5 };
const canonV = v => Array.isArray(v) ? v.map(canonV) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => { o[k] = canonV(v[k]); return o; }, {}) : v;
const cardSig = x => JSON.stringify(canonV([x.date, x.segs, x.holes]));
function cardDate(X, v) {
  const ok = (y, m, d) => (y > 1990 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) ? `${y}-${p2(m)}-${p2(d)}` : '';
  if (v == null || v === '') return '';
  if (typeof v === 'number') { const d = X.SSF.parse_date_code(v); return d ? ok(d.y, d.m, d.d) : ''; }
  if (v instanceof Date) return ok(v.getFullYear(), v.getMonth() + 1, v.getDate());
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/); if (m) return ok(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/); if (m) { const a = +m[1], b = +m[2]; return a > 12 ? ok(+m[3], b, a) : ok(+m[3], a, b); }   // day first when it cannot be a month
  return '';
}
/** The sheet holding one row per hole, or null when the file is the TheGrint stats workbook or has no such sheet. */
function findCardSheet(X, wb) {
  const hn = wb.SheetNames.find(n => nk(n) === 'holes');
  if (hn) { const first = X.utils.sheet_to_json(wb.Sheets[hn], { header:1, raw:true, defval:null })[0] || []; if (first.some(c => c != null && nk(c) === 'roundid')) return null; }
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name]; if (!ws || !ws['!ref']) continue;
    const rows = X.utils.sheet_to_json(ws, { header:1, raw:true, defval:null, blankrows:true }), off = X.utils.decode_range(ws['!ref']).s.r;
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const cols = {};
      (rows[i] || []).forEach((c, j) => { if (c == null) return; const k = nk(c); for (const f in CARD_COLS) if (cols[f] == null && CARD_COLS[f].includes(k)) cols[f] = j; });
      if (cols.hole != null && cols.score != null) return { name, rows, cols, hdr:i, off };
    }
  }
  return null;
}
function buildCardImport(X, cs) {
  const { rows, cols, hdr, off } = cs;
  const out = { kind:'card', rounds:[], courses:[], holes:0, skipped:0, fresh:0, changed:0, same:0, noYards:0, problems:[], example:0 };
  const blank = v => v == null || String(v).trim() === '';
  const numOf = v => blank(v) ? null : Number(String(v).trim().replace(',', '.'));
  const txt = v => blank(v) ? '' : String(v).trim().replace(/\s+/g, ' ');
  const say = (rn, msg) => out.problems.push(`Row ${rn}: ${msg}`);
  const teeOf = (c, name) => name ? c.tees.find(t => t.name.trim().toLowerCase() === name.toLowerCase()) : (c.tees.find(t => t.name === c.defaultTee) || c.tees[0]);
  const groups = {}, order = []; let last = { date:'', course:'' };
  for (let i = hdr + 1; i < rows.length; i++) {
    const row = rows[i] || [], rn = off + i + 1, at = k => cols[k] == null ? null : row[cols[k]];
    if (['date','course','hole','par','score','putts'].every(k => blank(at(k)))) continue;
    if (/^example/i.test(txt(at('course')))) { out.example++; continue; }
    let date = last.date, course = last.course;                       // a blank Date or Course takes the value from the row above
    if (!blank(at('date'))) { date = cardDate(X, at('date')); if (!date) { say(rn, `left out. The date "${txt(at('date'))}" was not understood. Type it like 2026-11-25.`); continue; } }
    if (!blank(at('course'))) course = txt(at('course'));
    if (!date) { say(rn, 'left out. The date is missing.'); continue; }
    if (!course) { say(rn, 'left out. The course is missing.'); continue; }
    last = { date, course };
    const hole = numOf(at('hole')), score = numOf(at('score'));
    if (!(Number.isInteger(hole) && hole >= 1 && hole <= 18)) { say(rn, blank(at('hole')) ? 'left out. The hole number is missing.' : `left out. "${txt(at('hole'))}" is not a hole number from 1 to 18.`); continue; }
    if (!(Number.isInteger(score) && score >= 1 && score <= 30)) { say(rn, blank(at('score')) ? 'left out. The score is missing.' : `left out. "${txt(at('score'))}" is not a score.`); continue; }
    const par = numOf(at('par'));
    if (par != null && !(Number.isInteger(par) && par >= 3 && par <= 6)) { say(rn, `left out. "${txt(at('par'))}" is not a par from 3 to 6.`); continue; }
    let yards = numOf(at('yards'));
    if (yards != null && !(yards >= 30 && yards <= 900)) { if (yards !== 0) say(rn, `the yardage "${txt(at('yards'))}" was ignored.`); yards = null; }
    let putts = numOf(at('putts'));
    if (putts != null && !(Number.isInteger(putts) && putts >= 0 && putts <= Math.max(0, score - 1))) { say(rn, `${txt(at('putts'))} putts does not fit a score of ${score}, so putts were left blank.`); putts = null; }
    let t = 0;
    if (!blank(at('fairway'))) {
      const k = String(at('fairway')).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (Object.prototype.hasOwnProperty.call(CARD_FW, k)) t = CARD_FW[k]; else say(rn, `the fairway entry "${txt(at('fairway'))}" was ignored. Use Hit, Left, Right, Short, Long or Missed.`);
    }
    let pen = '';
    if (!blank(at('pen'))) {
      const n = numOf(at('pen')), s = String(at('pen')).toUpperCase().replace(/\s+/g, '');
      if (Number.isInteger(n) && n >= 0 && n <= 9) pen = 'P'.repeat(n); else if (/^[OWD]+$/.test(s)) pen = s; else say(rn, `the penalties entry "${txt(at('pen'))}" was ignored. Type the number of penalty strokes.`);
    }
    const key = date + '|' + course.toLowerCase();
    let g = groups[key]; if (!g) { g = groups[key] = { date, course, list:[[]] }; order.push(key); }
    let cur = g.list[g.list.length - 1];
    if (cur.some(h => h.hole === hole)) {
      if (cur[cur.length - 1].hole === hole) { say(rn, `left out. Hole ${hole} is already on the row above.`); continue; }
      cur = []; g.list.push(cur);                                     // the hole numbers start again: another round that day
    }
    cur.push({ rn, hole, score, par, yards, putts, t, pen, tee: txt(at('tee')) });
  }
  // Where each round's course comes from: two nines in the app ("Caobas / Pinos"), a course in the app by name, or a course this file introduces.
  const plans = {}, seenPar = {}, maxHole = {}, cand = {}, pending = {};
  order.forEach(key => {
    const g = groups[key], cname = g.course, parts = cname.split('/').map(s => s.trim().toLowerCase()).filter(Boolean), all = g.list.reduce((a, b) => a.concat(b), []);
    const nines = parts.map(nineNamed), same = S.courses.list.find(c => c.name.trim().toLowerCase() === cname.toLowerCase());
    const viaNines = !(same && all.every(h => same.holes[h.hole - 1])) && parts.length >= 1 && parts.length <= 2 && nines.every(Boolean) && all.every(h => nines[h.hole > 9 ? 1 : 0]);
    const ckey = 'sc-' + slug(cname);
    let known = viaNines ? null : (S.courses.list.find(c => c.name.trim().toLowerCase() === cname.toLowerCase()) || courseById(ckey) || null);
    if (known && !all.every(h => known.holes[h.hole - 1])) known = null;
    plans[key] = { cname, ckey, viaNines, nines, known };
    if (!viaNines && !known) all.forEach(h => { maxHole[ckey] = Math.max(maxHole[ckey] || 0, h.hole); if (h.par != null) { const m = seenPar[ckey] || (seenPar[ckey] = {}); if (m[h.hole] == null) m[h.hole] = h.par; } });
  });
  // A course the file introduces is described by its fullest round (the latest one on a tie), so a second import of the same file reads the same.
  order.forEach(key => {
    const g = groups[key], p = plans[key]; if (p.viaNines || p.known) return; const sp = seenPar[p.ckey] || {};
    g.list.forEach(raw => {
      const hs = raw.filter(h => h.par != null || sp[h.hole] != null); if (!hs.length) return; const b = cand[p.ckey];
      if (!b || hs.length > b.hs.length || (hs.length === b.hs.length && g.date > b.date)) cand[p.ckey] = { cname:p.cname, teeName:(raw.find(h => h.tee) || {}).tee || '', hs, date:g.date };
    });
  });
  Object.keys(cand).forEach(ckey => {
    if (courseById(ckey)) return;
    const b = cand[ckey], sp = seenPar[ckey] || {}, n = maxHole[ckey] > 9 ? 18 : 9, at = i => b.hs.find(x => x.hole === i + 1);
    pending[ckey] = { id:ckey, name:b.cname, defaultTee:b.teeName || 'Played', tees:[{ name:b.teeName || 'Played', yards:Array.from({ length:n }, (_, i) => { const h = at(i); return h && h.yards ? h.yards : 0; }) }],
      holes:Array.from({ length:n }, (_, i) => ({ par: sp[i + 1] || 4, hcp:null, plan:{ club:'', aim:'', avoid:'', notes:'' } })) };
  });
  order.forEach(key => {
    const g = groups[key], p = plans[key], pend = pending[p.ckey] || null, sp = seenPar[p.ckey] || {};
    g.list.forEach((raw, k) => {
      const teeName = (raw.find(h => h.tee) || {}).tee || '', hs = [];
      raw.slice().sort((a, b) => a.hole - b.hole).forEach(h => {
        const c = p.viaNines ? p.nines[h.hole > 9 ? 1 : 0] : (p.known || pend), n = p.viaNines ? ((h.hole - 1) % 9) + 1 : h.hole;
        const par = h.par != null ? h.par : !c ? null : c === pend ? (sp[h.hole] || null) : (+c.holes[n - 1].par || null);
        if (par == null) { say(h.rn, `left out. Par is missing, and "${p.cname}" is not a course in the app yet.`); return; }
        let yards = h.yards; if (yards == null && c) { const tt = teeOf(c, teeName); yards = tt ? +tt.yards[n - 1] || 0 : 0; }
        hs.push(Object.assign({}, h, { c, n, par, yards: yards || 0 }));
      });
      if (!hs.length) return;
      const segs = [], holes = hs.map(h => {
        const cid = h.c ? h.c.id : p.ckey;
        if (!segs.some(s => s.courseId === cid)) segs.push({ courseId:cid, name: h.c ? h.c.name : p.cname, tee: teeName || (h.c ? (teeOf(h.c, '') || {}).name || '' : '') });
        if (!(h.yards > 0)) out.noYards++;
        return { cid, n:h.n, par:h.par, yards:h.yards, shots:[], done:true, card:{ s:h.score, p:h.putts, t:h.t, pen:h.pen } };
      });
      const id = 'sc-' + slug(`${g.date} ${p.cname}`) + (k ? '-' + (k + 1) : '');
      const r = { id, src:'card', date:g.date, createdAt: Date.parse(g.date) || 0, updatedAt:0, notes:'', segs, holes };
      const old = S.rounds[id]; r.state = !old ? 'fresh' : cardSig(old) === cardSig(r) ? 'same' : 'changed'; out[r.state]++;
      out.rounds.push(r); out.holes += holes.length;
    });
  });
  out.courses = Object.keys(pending).filter(ckey => out.rounds.some(r => r.holes.some(h => h.cid === ckey))).map(ckey => pending[ckey]);
  out.rounds.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  if (!out.rounds.length && !out.problems.length) throw new Error(out.example ? 'Only the example row is filled in. Add your own holes under it, one row per hole.' : `The "${cs.name}" sheet has no holes filled in yet.`);
  return out;
}
/** A round logged in this app that is also in the file being imported: the same day and the same holes, with at least 8 in 10 scores equal. It is left
    out, or every one of its holes would count twice in the stats. */
function twinOf(x) {
  const sc = i => { const h = x.holes[i]; return h.card && !(h.shots || []).length ? +h.card.s : h.done ? h.shots.length + h.shots.reduce((t, s) => t + (s.p || 0), 0) : null; };
  return Object.values(S.rounds).find(r => { if (r.example || r.id === x.id || !hasPlay(r)) return false;
      if (r.date !== x.date) return false;
      const o = opts(), a = E.analyzeRound(r, base(), o), score = {}, order = [];
      r.holes.forEach((h, i) => { const s = a.holes[i].done ? a.holes[i].score : null; score[h.cid + '|' + h.n] = s; order.push(s); });
      const linked = x.holes.some(h => (h.cid + '|' + h.n) in score), got = x.holes.map((h, i) => linked ? score[h.cid + '|' + h.n] : order[i]);
      const known = got.filter((s, i) => s != null && sc(i) != null).length, same = got.filter((s, i) => s != null && s === sc(i)).length;
      return known >= 6 && same >= 0.8 * known;
    });
}
function markTwins(out) {
  out.twin = 0;
  out.rounds.forEach(x => { if (x.state === 'fresh' && twinOf(x)) { x.state = 'twin'; out.fresh--; out.twin++; } });
  return out;
}
const problemsHtml = o => (o.problems && o.problems.length) ? `<div class="note"><b>${o.problems.length} thing${o.problems.length > 1 ? 's' : ''} to check in the file</b><ul class="how">${o.problems.slice(0, 8).map(p => `<li>${esc(p)}</li>`).join('')}</ul>${o.problems.length > 8 ? `<p>And ${o.problems.length - 8} more. Fix these and choose the file again to see the rest.</p>` : ''}</div>` : '';
function vImport() {
  const im = S.ui.imp || { status:'idle' };
  let h = CARD ? `<section class="card"><h2 class="h2">Import scorecards</h2><p class="sub">Have rounds in another scorecard app or on paper? Save the template, fill in one row per hole, then choose the file here. Each round is added as a scorecard round: score, putts, fairway and penalties for each hole. Choosing the file again later only adds new rounds and updates changed ones.</p>
    <div class="btnrow"><a class="btn ghost sm" href="scorecard-template.xlsx" download="WEEK scorecards.xlsx">Save the template</a><span class="sub" id="tplMsg"></span></div>
    <label class="f">Filled-in template<input type="file" id="tg-file" accept=".xlsx,.xlsm,.xls" data-ch="grintFile"></label>`
    : `<section class="card"><h2 class="h2">TheGrint rounds</h2><p class="sub">Choose your TheGrint stats workbook (.xlsx). Every round with a hole-by-hole card is added as a scorecard round: score, putts, tee-shot result and penalties for each hole. Importing a newer workbook later only adds what changed.</p>
    <label class="f">Workbook<input type="file" id="tg-file" accept=".xlsx,.xlsm,.xls" data-ch="grintFile"></label>`;
  if (im.status === 'reading') h += `<p class="sub">Reading the workbook.</p>`;
  if (im.status === 'error') h += `<p class="err" role="alert">${esc(im.msg)}</p>`;
  if (im.status === 'done') h += `<p class="note">${esc(im.msg)}</p>`;
  if (im.status === 'ready') {
    const o = im.out, d0 = o.rounds[0], d1 = o.rounds[o.rounds.length - 1];
    h += `<div class="kv"><div><b>${o.rounds.length}</b><span>${CARD ? 'Rounds' : 'Rounds with hole cards'}</span></div><div><b>${o.holes}</b><span>Holes</span></div><div><b>${o.fresh}</b><span>New</span></div><div><b>${o.changed}</b><span>Changed</span></div><div><b>${o.same}</b><span>Already imported</span></div></div>
      <p class="sub">${esc(im.name)}: ${d0 ? `${dateLabel(d0.date)} to ${dateLabel(d1.date)}` : 'no rounds'}.${o.skipped ? ` ${o.skipped} score${o.skipped > 1 ? 's' : ''} without a hole-by-hole card will be skipped.` : ''}${o.noYards ? ` ${o.noYards} hole${o.noYards > 1 ? 's have' : ' has'} no yardage, so no strokes gained there.` : ''}${o.courses.length ? ` Adds ${o.courses.length} course${o.courses.length > 1 ? 's' : ''} to your list: ${esc(o.courses.map(c => c.name).join(', '))}.` : ''}${o.example ? ' The example row was skipped.' : ''}${o.twin ? ` ${o.twin} round${o.twin > 1 ? 's' : ''} already here ${o.twin > 1 ? 'are' : 'is'} left out, so ${o.twin > 1 ? 'they do' : 'it does'} not count twice.` : ''}</p>${problemsHtml(o)}
      <div class="btnrow">${o.fresh + o.changed ? `<button class="btn flag" data-act="grintImport">Import ${o.fresh + o.changed} round${o.fresh + o.changed > 1 ? 's' : ''}</button>` : `<span class="sub">Nothing new to import.</span>`}<button class="btn ghost sm" data-act="grintCancel">Cancel</button></div>`;
  }
  return h + `</section>`;
}

/* ---------- Stats ---------- */
const chartW = () => Math.max(280, Math.min(980, (($('#view') || {}).clientWidth || 640) - 30));
function divBarsSvg(items) {
  const W = chartW(), H = 190, L = 34, R = 8, T = 10, B = 24, iw = W - L - R, ih = H - T - B;
  const mx = Math.max(0.5, ...items.map(d => Math.abs(d.v)));
  const step = mx <= 1 ? 0.5 : mx <= 2.5 ? 1 : mx <= 5 ? 2 : mx <= 10 ? 4 : mx <= 20 ? 8 : 16, top = Math.ceil(mx / step) * step;
  const y = v => T + ih / 2 - (v / top) * (ih / 2), slot = iw / items.length, bw = Math.min(30, Math.max(3, slot - 3));
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Strokes gained per 18 holes by round">`;
  for (let t = -top; t <= top + 1e-9; t += step) s += `<line class="${Math.abs(t) < 1e-9 ? 'zero-l' : 'grid-l'}" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(t)}</text>`;
  const every = Math.ceil(items.length / Math.max(2, Math.floor(iw / 70)));
  items.forEach((d, i) => {
    const x0 = L + i * slot + (slot - bw) / 2, y0 = y(0), y1 = y(d.v), r = Math.min(4, bw / 2, Math.abs(y1 - y0)), sgn = d.v >= 0 ? 1 : -1;
    if (Math.abs(d.v) > 0.004) s += `<path class="${d.v >= 0 ? 'f-gain' : 'f-loss'}" d="M${x0} ${y0}V${y1 + sgn * r}Q${x0} ${y1} ${x0 + r} ${y1}H${x0 + bw - r}Q${x0 + bw} ${y1} ${x0 + bw} ${y1 + sgn * r}V${y0}Z"><title>${esc(d.tip)}</title></path>`;
    if (i % every === 0) s += `<text x="${x0 + bw / 2}" y="${H - 7}" text-anchor="middle">${esc(d.x)}</text>`;
  });
  return s + `</svg>`;
}
/** Strokes to reach the green beyond regulation, per 18, in a typical round of each handicap: what is left of the score once the putts are taken out. */
const typReach = b => { const t = E.TYPICAL[b]; return t.score - 72 - (t.putts - 36); };
/** Which handicap a number is typical of, read between the published ones. */
function likeHcp(v, of) {
  const hs = [0, 5, 10, 15, 20], y = HK.map(of);
  if (v < y[0] - 0.05) return 'better than a typical scratch golfer';
  if (v > y[4] + 0.05) return 'more than a typical 20 handicap';
  let i = 0; while (i < 3 && v > y[i + 1]) i++;
  const h = Math.round(hs[i] + 5 * Math.min(1, Math.max(0, (v - y[i]) / (y[i + 1] - y[i]))));
  return h ? `like a typical ${h} handicap` : 'like a typical scratch golfer';
}
/** Scorecards give no shot distances, but score and putts still split a round in two: getting to the green, and putting. */
function cardSplit(G) {
  if (G.puttN < 9) return '';
  const r = G.reach / G.puttN * 18, p = G.putts / G.puttN * 18;
  return `<div class="reflist" id="cardSplit"><div class="refrow"><b>To the green</b><span>${r < 0 ? '−' : '+'}${num(Math.abs(r), 1)}</span><p>strokes per 18 beyond regulation before the first putt, penalties included: ${likeHcp(r, typReach)}.</p></div>
    <div class="refrow"><b>Putting</b><span>${num(p, 1)}</span><p>putts per 18: ${likeHcp(p, b => E.TYPICAL[b].putts)}. Putts also count what the approach or chip before them left.</p></div></div>
    <p class="sub">From score and putts on ${G.puttN} holes. Regulation is par minus 2 strokes to reach the green.</p>`;
}
/** Where the strokes go: only what luck alone does not explain is named. all = [{ t: what the shots were, r: their row }]. */
function standOut(all, holes) {
  const js = all.filter(x => x.r.n).map(x => ({ t:x.t, r:x.r, u:x.u || 'shots', j:E.standing(x.r, x.holes, x.u ? E.SURE.zq : E.SURE.z) })).sort((a, b) => a.r.per18 - b.r.per18);
  const leaks = js.filter(x => x.j.sure && x.r.per18 < -0.1).slice(0, 3), strong = js.filter(x => x.j.sure && x.r.per18 > 0.1).slice(-2).reverse();
  const card = (x, c) => `<div class="leak ${c}"><b>${esc(x.t)}</b><span>${fmt(x.r.per18)} per 18 holes, most likely between ${fmt(x.j.lo)} and ${fmt(x.j.hi)}. ${x.r.n} ${x.u}.</span></div>`;
  const next = leaks.length ? null : js.find(x => x.r.n >= 5 && x.r.per18 < -0.1);
  return `<section class="card" id="standOut"><h2 class="h2">Where the strokes go</h2>${leaks.length || strong.length ? `<div class="leaks">${leaks.map(x => card(x, 'l')).join('')}${strong.map(x => card(x, 'g')).join('')}</div>` : ''}
    ${leaks.length ? '' : `<p>No weak spot stands out from luck yet, over ${holes} hole${holes === 1 ? '' : 's'} logged in the app.${next ? ` Costing the most so far: ${esc(next.t.charAt(0).toLowerCase() + next.t.slice(1))}, ${fmt(next.r.per18)} per 18 holes over ${next.r.n} ${next.u}. That could still be luck${next.j.need < 400 ? `: about ${next.j.need} more ${next.u} like these would settle it` : ''}.` : ''}</p>`}
    <p class="sub">A part of your game is named here once it has at least ${E.SURE.n} shots or holes and its average is clearly outside what luck gives. Red edge: it costs you strokes. Blue edge: it gains them.</p></section>`;
}
/** Tee clubs and first putts, from holes logged in one entry (and, for the first putts, from shot-logged holes too). */
function quickTables(G) {
  const pc = (n, d) => num(100 * n / d, 0) + '%', Q = G.hs.filter(x => x.quick && x.par >= 4 && x.c), by = {};
  Q.forEach(x => { const k = by[x.c] || (by[x.c] = { n:0, F:0, L:0, R:0, d:0, tp:0, over:0, sg:0, sgN:0 }); k.n++; if (x.dir) { k.d++; if (x.dir !== 'X') k[x.dir]++; } if (x.tp) k.tp++; k.over += x.over; if (x.sg != null) { k.sg += x.sg; k.sgN++; } });
  const ids = Object.keys(by).sort((a, b) => by[b].n - by[a].n), fp = G.hs.some(x => x.quick && x.fp) ? E.firstPutts(G.hs, base()).filter(f => f.n) : [];
  return `${ids.length ? `<section class="card" id="teeQuick"><h3 class="h3">Tee clubs on par 4s and 5s</h3>${tbl(['Club','N','Fwy','Left','Right','Pen','± par','SG'], ids.map(c => { const k = by[c]; return [esc(clubName(c)), k.n, k.d ? pc(k.F, k.d) : '–', k.d ? pc(k.L, k.d) : '–', k.d ? pc(k.R, k.d) : '–', pc(k.tp, k.n), fmt(k.over / k.n, 1), k.sgN ? sgChip(k.sg / k.sgN) : '–']; }))}<p class="sub">From holes logged in one entry. N: holes. Pen: penalty off the tee. ± par: average score to par. SG: strokes gained on the whole hole, not the tee shot alone.</p></section>` : ''}
    ${fp.length ? `<section class="card" id="fpTable"><h3 class="h3">First putts by length</h3>${tbl(['Feet','N','Putts', HL[base()],'1-putt','3-putt'], fp.map(f => [f.label, f.n, f.putts.toFixed(2), f.exp.toFixed(2), num(f.one, 0) + '%', num(f.three, 0) + '%']))}<p class="sub">N: holes. Putts: your average from there, next to the ${esc(E.BASES[base()])} benchmark's.</p></section>` : ''}`;
}
/** The golfer's own verdict on the decisions, and what those holes cost. */
/** Which holes the penalty strokes come from, worst first, each a tap away from its plan. The letters on a scorecard say what kind it was; a penalty logged with a shot does not. */
function penaltyCard(rs, G) {
  const m = {}, by = Object.fromEntries(rs.map(r => [r.id, r])), w = { n:0, over:0 }, o = { n:0, over:0 };
  G.hs.forEach(x => {
    const q = m[x.cid + ':' + x.hn] || (m[x.cid + ':' + x.hn] = { cid:x.cid, n:x.hn, plays:0, pens:0, O:0, W:0, over:0 }), t = x.pens ? w : o, r = by[x.rid], h = r && r.holes[x.hi], s = x.quick && h && h.card ? String(h.card.pen || '') : '';
    q.plays++; q.pens += x.pens; q.over += x.over; q.O += s.split('O').length - 1; q.W += s.split('W').length - 1; t.n++; t.over += x.over;
  });
  const all = Object.values(m).filter(q => q.pens).sort((a, b) => b.pens - a.pens || a.plays - b.plays), top = all.slice(0, 6); if (!all.length) return '';
  const n = (k, u) => `${k} ${u}${k === 1 ? '' : 's'}`, name = q => `${(courseById(q.cid) || rs.flatMap(r => r.segs || []).find(s => s.courseId === q.cid) || {}).name || 'Course'} ${q.n}`, sum = k => all.reduce((t, q) => t + q[k], 0), other = sum('pens') - sum('O') - sum('W'), part = top.reduce((t, q) => t + q.pens, 0);
  const blind = MAPS && top.find(q => { const c = courseById(q.cid), x = c && c.holes[q.n - 1], g = x && geoOf(x); return q.O >= 2 && g && SLMap.ok(g.t) && !hazOf(g).some(z => z.k === 'o'); }), some = blind && hazOf(courseById(blind.cid).holes[blind.n - 1].geo).length;
  return `<section class="card" id="penCard"><h2 class="h2">Where the penalties come from</h2><p>${n(sum('pens'), 'penalty stroke')} on ${n(all.length, 'different hole')}${all.length > 6 ? `, and ${part} of them on the 6 below` : ''}. A hole with a penalty averages ${fmt(w.over / w.n, 1)} to par${o.n ? `, one without ${fmt(o.over / o.n, 1)}` : ''}.</p>
    ${tbl(['Hole', 'Plays', 'OB', 'Water', 'Other', 'Par'], top.map(q => [!courseById(q.cid) ? esc(name(q)) : `<button type="button" class="chip" data-act="penHole" data-cid="${esc(q.cid)}" data-n="${q.n}">${esc(name(q))}</button>`, q.plays, q.O || '–', q.W || '–', q.pens - q.O - q.W || '–', fmt(q.over / q.plays, 1)]))}
    <p class="sub">Tap a hole to plan it. Par: your average against it.${other ? ' Other: a drop, or a penalty with no kind noted.' : ''}${blind ? ` The app does not know where out of bounds is on ${esc(name(blind))}. Open it, tap ${some ? 'Change the outlines' : 'Draw water, trees, OB'}, then Boundary line: two taps, and the plan takes it into account.` : ''}</p></section>`;
}
function decisionCard(G) {
  const d = G.hs.filter(x => x.ok != null && x.sg != null), y = d.filter(x => x.ok), n = d.filter(x => !x.ok); if (!d.length) return '';
  const g = E.gap(y.map(x => x.sg), n.map(x => x.sg)), few = Math.min(y.length, n.length) < 10;
  return `<section class="card" id="decisions"><h2 class="h2">Decisions</h2><p>Right target and full commitment on <b>${y.length} of ${d.length}</b> holes (${num(100 * y.length / d.length, 0)}%).</p>
    ${few ? `<p class="sub">Once there are 10 holes of each kind, this card compares what they cost.</p>` : `<p>Those holes: ${fmt(g.a.per)} strokes each against the benchmark. The others: ${fmt(g.b.per)}. The difference is ${num(Math.abs(g.d), 2)} a hole ${g.d >= 0 ? 'in favour of good decisions' : 'the other way'}, most likely between ${fmt(g.lo)} and ${fmt(g.hi)}. ${g.lo > 0 || g.hi < 0 ? 'Luck alone does not explain it.' : 'Luck could still explain it.'}</p>
    <p class="sub">Holes are judged after they are played, and a bad result makes a decision look worse than it was, so the real difference is probably smaller.</p>`}</section>`;
}
function vStats() {
  let rs = statRounds();
  const played = rs.filter(hasPlay), onlyEx = played.length && played.every(r => r.example);
  if (S.ui.statCourse !== 'all' && !courseById(S.ui.statCourse)) S.ui.statCourse = 'all';
  if (S.ui.statCourse !== 'all') rs = rs.map(r => Object.assign({}, r, { holes: r.holes.filter(h => h.cid === S.ui.statCourse) })).filter(hasPlay);
  rs = rs.filter(r => (r.holes || []).some(h => h.done)); if (S.ui.statRange !== 'all') rs = rs.slice(-(+S.ui.statRange));          // a round without a finished hole has nothing to count, and takes no place among the last five
  const o = opts(), G = E.aggregate(rs, base(), o), bn = E.BASES[base()];
  let h = `<div class="btnrow"><select id="st-course" data-ch="statCourse" aria-label="Course">${opt('all', 'All courses', S.ui.statCourse)}${S.courses.list.map(c => opt(c.id, c.name, S.ui.statCourse)).join('')}</select>
    ${seg('statRange', S.ui.statRange, [['5','Last 5'],['10','Last 10'],['20','Last 20'],['all','All']])}</div>`;
  if (!G.holes) return h + `<p class="empty">No finished holes for this filter yet. Log a round, or ${CARD ? 'import scorecards' : 'import your TheGrint rounds'} from Setup.</p>`;
  if (onlyEx) h += `<p class="note">These numbers come from the example round. It drops out of your stats when you log or import your first round.</p>`;
  const k = 18 / G.holes, ks = G.shot ? 18 / G.shot : 0, bk = E.buckets(G.recs, G.shot, o), nCard = G.rounds.filter(x => x.src === 'grint' || x.src === 'card').length, anySc = G.rounds.some(x => x.src === 'card');
  const pc = (a, b) => b ? num(100 * a / b, 0) + '%' : '–';
  h += `<section class="card"><h2 class="h2">Strokes gained per 18 holes</h2><p class="sub">Against the ${esc(bn)} benchmark, over ${G.n} round${G.n > 1 ? 's' : ''} and ${G.holes} hole${G.holes > 1 ? 's' : ''}${nCard ? `. ${nCard} of them ${anySc ? (nCard > 1 ? 'are imported scorecards' : 'is an imported scorecard') : 'came from TheGrint'}` : ''}.</p>
    <div class="kv"><div><b>${G.all.n ? fmt(G.all.sg / G.all.n * 18) : '–'}</b><span>Total strokes gained per 18</span></div><div><b>${fmt((G.score - G.par) * k, 1)}</b><span>To par per 18</span></div><div><b>${pc(G.gir, G.girN)}</b><span>Greens in regulation</span></div><div><b>${pc(G.fir, G.firN)}</b><span>Fairways</span></div>
    <div><b>${G.puttN ? num(G.putts / G.puttN * 18, 1) : '–'}</b><span>Putts per 18</span></div><div><b>${num(G.pens * k, 1)}</b><span>Penalty strokes per 18</span></div></div></section>`;
  h += `<section class="card"><h2 class="h2">By part of the game</h2>${G.shot ? `<p class="sub">From the ${G.shotRounds} round${G.shotRounds > 1 ? 's' : ''} logged shot by shot (${G.shot} hole${G.shot > 1 ? 's' : ''}). Bars to the right are strokes gained, bars to the left are strokes lost.</p>${sgBars(G.sg, ks, 'per 18 holes')}` : ''}${G.hs.some(x => x.quick && x.green != null) ? `<p class="sub">From the ${G.two.n} hole${G.two.n > 1 ? 's' : ''} where the length of the first putt is known, scaled to 18:</p>${sgBars(G.two, 18 / G.two.n, 'per 18 holes', CATS2)}` : ''}${cardSplit(G)}${G.shot ? '' : `<p class="${G.puttN < 9 ? 'empty' : 'sub'}">Log a round shot by shot to ${G.puttN < 9 ? 'see where the strokes go' : 'split the strokes before the green into tee shots, approaches and short game'}. ${CARD ? 'Imported scorecards' : 'Rounds imported from TheGrint'} have no shot distances.</p>`}</section>`;
  const all = [], hq = G.hs.filter(x => x.quick && x.green != null), nq = hq.length;
  bk.ott.forEach(r => all.push({ t:`Tee shots with ${clubName(r.club) || 'no club recorded'}`, r }));
  bk.app.forEach(r => all.push({ t:`Approach from ${r.label} yds`, r }));
  bk.arg.forEach(r => all.push({ t:`Around the green from ${r.label.toLowerCase()}`, r }));
  bk.putt.forEach(r => all.push({ t:`Putts from ${r.label} ft`, r }));
  all.forEach(x => { x.holes = G.shot; });
  [3, 4, 5].forEach(p => { const xs = hq.filter(x => x.par === p); if (xs.length) all.push({ t:`Getting on the green on par ${p}s`, r:E.rowOf(xs.map(x => x.green), nq), holes:nq, u:'holes' }); });
  E.firstPutts(hq, base()).forEach(f => { if (f.n) all.push({ t:`Putting from a first putt of ${f.label} feet`, r:E.rowOf(f.xs.map(x => x.putt), nq), holes:nq, u:'holes' }); });
  if (all.some(x => x.r.n)) h += standOut(all, G.shot + nq);
  h += penaltyCard(rs, G) + decisionCard(G);
  const tk = S.ui.trend;
  const nOf = x => tk === 'tot' ? x.a.all.n : tk === 'putt' ? x.a.two.n : x.a.shot, least = G.rounds.some(x => nOf(x) >= 5) ? 5 : 1, few = G.rounds.filter(x => nOf(x) > 0 && nOf(x) < least).length;
  const items = G.rounds.filter(x => nOf(x) >= least).map(x => {
    const v = tk === 'tot' ? x.a.all.sg / x.a.all.n * 18 : tk === 'putt' ? x.a.two.putt / x.a.two.n * 18 : x.a.sg[tk] / x.a.shot * 18;
    return { x: dateLabel(x.date).replace(/, \d+$/, ''), v, tip:`${dateLabel(x.date)}: ${fmt(v)} per 18 holes (${x.a.done} holes${x.src === 'grint' ? ', TheGrint' : x.src === 'card' ? ', scorecard' : ''})` };
  });
  h += `<section class="card"><div class="btnrow"><h2 class="h2">Round by round</h2><span class="grow"></span>${seg('trend', tk, [['tot','Total'],['ott','Tee'],['app','Approach'],['arg','Short'],['putt','Putting']])}</div>
    ${items.length ? `<div class="chartbox">${divBarsSvg(items)}</div><p class="sub">Each bar is one round, scaled to 18 holes, oldest on the left.${few ? ` ${few} with fewer than 5 holes ${few > 1 ? 'are' : 'is'} left out here.` : ''}${tk === 'tot' ? '' : tk === 'putt' ? ' Only holes with the length of the first putt count here.' : ' Only shot-logged rounds have this split.'}</p>` : `<p class="empty">No shot-logged rounds in this filter yet.</p>`}</section>`;
  const mk = E.MAKE[base()], sgc = r => sgChip(r.per), T = G.tee;
  h += `<div class="cols">${T.n ? `<section class="card"><h3 class="h3">Tee shots on par 4s and 5s, all rounds</h3><div class="kv"><div><b>${pc(T.F, T.n)}</b><span>Fairway</span></div><div><b>${pc(T.L, T.n)}</b><span>Missed left</span></div><div><b>${pc(T.R, T.n)}</b><span>Missed right</span></div><div><b>${T.n}</b><span>Tee shots</span></div></div></section>` : ''}
    ${bk.ott.length ? `<section class="card"><h3 class="h3">Off the tee by club</h3>${tbl(['Club','Shots','SG / shot','Fwy','Pen','Left','Right'], bk.ott.map(r => [esc(clubName(r.club) || '–'), r.n, sgc(r), num(r.fw, 0) + '%', num(r.pen, 0) + '%', num(r.left, 0) + '%', num(r.right, 0) + '%']))}</section>` : ''}
    ${quickTables(G)}
    ${bk.app.some(r => r.n) ? `<section class="card"><h3 class="h3">Approach by distance</h3>${tbl(['Yards','Shots','SG / shot','On green','Avg leave'], bk.app.filter(r => r.n).map(r => [r.label, r.n, sgc(r), num(r.green, 0) + '%', num(r.prox, 0) + ' ft']))}</section>` : ''}
    ${bk.arg.length ? `<section class="card"><h3 class="h3">Around the green, inside ${o.argYards} yds</h3>${tbl(['Lie','Shots','SG / shot','Up-and-down','Avg leave'], bk.arg.map(r => [r.label, r.n, sgc(r), num(r.ud, 0) + '%', num(r.prox, 0) + ' ft']))}</section>` : ''}
    ${bk.putt.some(r => r.n) ? `<section class="card"><h3 class="h3">Putting by length</h3>${tbl(['Feet','Putts','SG / putt','Made', bn + ' makes'], bk.putt.filter(r => r.n).map(r => [r.label, r.n, sgc(r), num(r.made, 0) + '%', mk[r.band] + '%']))}</section>` : ''}</div>`;
  const t5 = T5(o), ty = E.TYPICAL, t5v = i => i === 2 ? (G.puttN ? G.t5[2] / G.puttN * 18 : null) : i < 2 ? G.t5[i] * k : (G.shot ? G.t5[i] * ks : null);
  h += `<div class="cols"><section class="card"><h3 class="h3">Tiger 5 mistakes per 18</h3><div class="t5">${t5.map((l, i) => `<div><span>${l}</span><b class="num">${num(t5v(i), 1)}</b></div>`).join('')}</div>${nCard ? `<p class="sub">The first three count every round. The last two need shot distances, so they count shot-logged rounds only.</p>` : ''}</section>
    <section class="card"><h3 class="h3">You vs a typical round</h3>${tbl(['','You'].concat(HK.map(b => HS[b])), [
      ['Score, par 72', num(72 + (G.score - G.par) * k, 1)].concat(HK.map(b => ty[b].score.toFixed(1))),
      ['Greens in reg.', pc(G.gir, G.girN)].concat(HK.map(b => ty[b].gir + '%')),
      ['Fairways', pc(G.fir, G.firN)].concat(HK.map(b => ty[b].fir + '%')),
      ['To the green', G.puttN ? num(G.reach / G.puttN * 18, 1) : '–'].concat(HK.map(b => num(typReach(b), 1))),
      ['Putts', G.puttN ? num(G.putts / G.puttN * 18, 1) : '–'].concat(HK.map(b => ty[b].putts.toFixed(1))),
      ['Three-putts', num(t5v(2), 1)].concat(HK.map(b => ty[b].tp.toFixed(1))),
      ['Up-and-down', pc(G.ud, G.udN)].concat(HK.map(b => ty[b].ud + '%')),
      ['Doubles or worse', num(G.t5[1] * k, 1)].concat(HK.map(b => ty[b].dbl.toFixed(1))),
      ['Penalties', num(G.pens * k, 1)].concat(HK.map(b => ty[b].pens.toFixed(1)))])}<p class="src">Columns are a scratch golfer and 5, 10, 15 and 20 handicaps. Typical figures: Shot Scope data published by Golf Monthly and MyGolfSpy, 2024 to 2026; penalties are a rough guide. Everything is per 18 holes. To the green: strokes used beyond regulation before the first putt. Up-and-down uses shot-logged rounds.</p></section></div>`;
  return h;
}

/* ---------- Courses and hole plans ---------- */
function holeHistory(cid) {
  const m = {};
  statRounds().forEach(r => {
    const a = E.analyzeRound(r, base(), opts());
    r.holes.forEach((h, i) => {
      const ha = a.holes[i]; if (h.cid !== cid || !ha.done) return;
      const x = m[h.n] || (m[h.n] = { n:0, over:0, sg:0, sgN:0, pens:0, t5:0, dbl:0, tee:{ n:0, F:0, L:0, R:0, X:0 }, clubs:{} });
      x.n++; x.over += ha.score - h.par; x.pens += ha.pens; x.t5 += ha.t5.filter(Boolean).length; if (ha.score >= h.par + 2) x.dbl++;
      if (!ha.card || ha.sgTot != null) { x.sg += ha.sg.tot; x.sgN++; }
      if (ha.teeDir) { x.tee.n++; x.tee[ha.teeDir]++; }
      const q = ha.card ? h.card : null, s0 = h.shots[0];
      if (h.par >= 4 && (s0 || (q && q.c))) { const c = (q ? q.c : s0.c) || ''; const k = x.clubs[c] || (x.clubs[c] = { n:0, sg:0, sgN:0, fw:0, pen:0, over:0 }); k.n++; if (s0) { k.sg += ha.shots[0].sg; k.sgN++; } if (ha.fir) k.fw++; if (q ? q.tp : s0.p) k.pen++; k.over += ha.score - h.par; }
    });
  });
  return m;
}
/** Courses that ship with the app, scorecard and map, and are not in the golfer's list yet. */
const readyList = () => ((MAPS && window.SL_GEO && window.SL_GEO.ready) || []).filter(c => !courseById(c.id));
function readyCard() {
  const l = readyList(); if (!l.length) return '';
  return `<section class="card" id="readyCard"><h3 class="h3">Ready to add</h3><p class="sub">Scorecard, tees and greens are in, with water, bunkers and fairways from OpenStreetMap: check them when you play. Out of bounds is not drawn. Add it where you know it.</p>${l.map(c => {
    const on = ((window.SL_GEO.courses[c.id] || {}).holes || []).map((x, i) => x ? i + 1 : 0).filter(Boolean), n = c.holes.length;
    return `<div class="rdy"><span><b>${esc(c.name)}</b><br><span class="sub">${esc(c.place)} · ${n} holes, par ${c.holes.reduce((t, x) => t + x.par, 0)}${on.length < n ? ` · holes ${on[0]} to ${on[on.length - 1]} are on the map` : ''}</span></span><button type="button" class="btn sm" data-act="readyAdd" data-id="${esc(c.id)}" aria-label="Add ${esc(c.name)}">Add</button></div>`;
  }).join('')}</section>`;
}
function vCourses() {
  if (MAPS && S.ui.mapEd) return vMapEd();
  if (MAPS && S.ui.gp) return vPlan();
  const cs = S.courses.list, cur = courseById(S.ui.courseId) || cs[0];
  let h = `<div class="chips">${cs.map(c => `<button class="chip" data-act="course" data-id="${esc(c.id)}" aria-pressed="${cur && c.id === cur.id}">${esc(c.name)}</button>`).join('')}</div>`;
  if (!cur) h += `<p class="empty">${S.sync.state === 'loading' || S.sync.state === 'starting' ? 'Loading your courses.' : 'No courses yet. Add your first one below, then fill in its scorecard.'}</p>`;
  else {
    const tee = cur.tees.find(t => t.name === cur.defaultTee) || cur.tees[0] || { name:'', yards:[] };
    const hist = holeHistory(cur.id), par = cur.holes.reduce((t, x) => t + (+x.par || 0), 0);
    h += `<section class="card"><div class="btnrow"><h2 class="h2">${esc(cur.name)}</h2><span class="sub">Par ${par} · ${tee.yards.reduce((a, b) => a + (+b || 0), 0)} yds from ${esc(tee.name)}</span><span class="grow"></span>
      <button class="btn ghost sm" data-act="editCard">${S.ui.editCard ? 'Done editing' : 'Edit scorecard'}</button></div>`;
    if (S.ui.editCard) {
      h += `<div class="frow"><label class="f">Course name<input id="c-name" type="text" data-ch="cName" value="${esc(cur.name)}"></label>
        <label class="f">Default tees<select id="c-def" data-ch="cDef">${cur.tees.map(t => opt(t.name, t.name, cur.defaultTee)).join('')}</select></label></div>
        ${tbl(['Hole','Par','Hcp', ...cur.tees.map((t, ti) => `<input class="wide" id="tee-n-${ti}" type="text" data-ch="teeName" data-t="${ti}" value="${esc(t.name)}" aria-label="Tee name">`)],
          cur.holes.map((x, i) => [i + 1, `<input id="h-par-${i}" type="text" inputmode="numeric" data-ch="hPar" data-i="${i}" value="${esc(x.par)}" aria-label="Par, hole ${i + 1}">`, `<input id="h-hcp-${i}" type="text" inputmode="numeric" data-ch="hHcp" data-i="${i}" value="${esc(x.hcp == null ? '' : x.hcp)}" aria-label="Handicap, hole ${i + 1}">`,
            ...cur.tees.map((t, ti) => `<input id="h-y-${ti}-${i}" type="text" inputmode="numeric" data-ch="hYds" data-t="${ti}" data-i="${i}" value="${esc(t.yards[i] == null ? '' : t.yards[i])}" aria-label="${esc(t.name)} yards, hole ${i + 1}">`)]))}
        <p class="err" id="cardErr" role="alert">${esc(S.ui.cardErr || '')}</p><div class="btnrow"><button class="btn ghost sm" data-act="addTee">Add a tee</button>${cur.tees.length > 1 ? (S.ui.confirm === 'delTee' ? `<span>Remove ${esc(cur.tees[cur.tees.length - 1].name)} and its yards?</span><button class="btn sm ghost danger" data-act="delTee">Remove</button><button class="btn sm ghost" data-act="cancel">Keep</button>` : `<button class="btn ghost sm" data-act="ask" data-v="delTee">Remove last tee</button>`) : ''}<span class="grow"></span>
        ${S.ui.confirm === 'delCourse' ? `<span>Delete this course and its hole plans?</span><button class="btn sm ghost danger" data-act="delCourse">Delete</button><button class="btn sm ghost" data-act="cancel">Keep</button>` : `<button class="btn sm ghost danger" data-act="ask" data-v="delCourse">Delete course</button>`}</div>`;
    } else {
      h += courseMapRow(cur) + `<p class="sub">Tap a hole for its game plan and your history on it. History is measured against the ${esc(E.BASES[base()])} benchmark.</p><div>` + cur.holes.map((x, i) => {
        const n = i + 1, hs = hist[n], open = S.ui.openHole === n, p = x.plan;
        const snip = [p.club && clubName(p.club), p.aim, p.avoid && 'avoid ' + p.avoid].filter(Boolean).join(' · ');
        let row = `<div class="holerow"><button data-act="openHole" data-n="${n}" aria-expanded="${open}"><span class="hn num">${n}</span><span>Par ${x.par}</span><span class="num">${tee.yards[i] == null ? '–' : tee.yards[i]}</span>
          <span class="pl">${snip ? esc(snip) : '<span class="sub">No plan yet</span>'}</span>${hs && hs.sgN ? sgChip(hs.sg / hs.sgN) : '<span class="sub">–</span>'}</button>`;
        if (open) {
          row += `<div class="detail"><div class="frow"><label class="f">Tee club<select id="pl-club" data-ch="plan" data-n="${n}" data-k="club">${opt('', 'Not set', p.club)}${S.settings.bag.map(c => opt(c.id, c.name, p.club)).join('')}</select></label>
            <label class="f">Aim<input id="pl-aim" type="text" data-ch="plan" data-n="${n}" data-k="aim" value="${esc(p.aim)}" placeholder="Left edge of the right bunker"></label>
            <label class="f">Avoid<input id="pl-avoid" type="text" data-ch="plan" data-n="${n}" data-k="avoid" value="${esc(p.avoid)}" placeholder="OB right"></label></div>
            <label class="f">Notes<textarea id="pl-notes" data-ch="plan" data-n="${n}" data-k="notes">${esc(p.notes)}</textarea></label>`;
          if (hs) {
            const cl = Object.entries(hs.clubs);
            row += `<div class="kv"><div><b>${hs.n}</b><span>Times played</span></div><div><b>${fmt(hs.over / hs.n, 1)}</b><span>Avg to par</span></div><div><b>${hs.sgN ? fmt(hs.sg / hs.sgN) : '–'}</b><span>SG per play</span></div><div><b>${hs.dbl}</b><span>Doubles or worse</span></div><div><b>${hs.pens}</b><span>Penalty strokes</span></div>${hs.tee.n ? `<div><b>${num(100 * hs.tee.F / hs.tee.n, 0)}%</b><span>Fairway</span></div><div><b>${num(100 * hs.tee.L / hs.tee.n, 0)}%</b><span>Missed left</span></div><div><b>${num(100 * hs.tee.R / hs.tee.n, 0)}%</b><span>Missed right</span></div>` : ''}</div>`;
            if (cl.length) row += tbl(['Tee club','Plays','Tee shot SG','Fairway','Penalty','Avg to par'], cl.sort((a, b) => b[1].n - a[1].n).map(([c, k]) => [esc(clubName(c) || '–'), k.n, k.sgN ? sgChip(k.sg / k.sgN) : '–', num(100 * k.fw / k.n, 0) + '%', num(100 * k.pen / k.n, 0) + '%', fmt(k.over / k.n, 1)]));
          } else row += `<p class="sub">No rounds logged on this hole yet.</p>`;
          row += `<div class="btnrow">${geoOf(x) && SLMap.ok(x.geo.t) ? `<button class="btn ghost sm" data-act="gpOpen" data-n="${n}">Plan it on the photo</button>` : `<button class="btn ghost sm" data-act="planHole" data-n="${n}">Work out the aim point</button>`}${MAPS ? `<button class="btn ghost sm" data-act="mapEd" data-cid="${esc(cur.id)}" data-n="${n}">${geoOf(x) ? 'Edit on the map' : 'Put on the map'}</button>` : ''}</div></div>`;
        }
        return row + `</div>`;
      }).join('') + `</div>`;
    }
    h += `</section>`;
  }
  h += readyCard() + `<form class="card" data-sub="addCourse"><h3 class="h3">Add a course by hand</h3><div class="frow"><label class="f">Name<input id="ac-name" type="text" placeholder="Course or nine" required></label>
    <label class="f">Holes<select id="ac-holes"><option value="9">9</option><option value="18">18</option></select></label><label class="f">Tee name<input id="ac-tee" type="text" value="White"></label></div>
    <div class="btnrow"><button class="btn" type="submit">Add course</button></div></form>`;
  return h;
}

/* ---------- the game plan: club, aim and what to avoid on every hole, worked out on the photo before the round ---------- */
const HZ = [['w', 'Water'], ['o', 'Out of bounds'], ['t', 'Trees'], ['s', 'Sand'], ['f', 'Fairway']], HZN = Object.fromEntries(HZ);
const hazOf = geo => (geo && Array.isArray(geo.h) ? geo.h : []).filter(SLMap.okHaz);
/** Strokes still needed from a lie and a distance to the flag, for the aim searches. */
const priceOf = b => (lie, d) => lie === 'grn' ? E.expected('grn', Math.max(1, d * 3), b) : E.expected(lie, Math.max(1, d), b);
/** The pattern of a club for a shot of d yards: the bag's ± and usual miss, smaller for a part shot and wider from a poor lie. */
function patternOf(k, d, mult = 1) {
  const reach = k ? reachOf(k) : 0, s = reach > 0 ? Math.min(2, Math.max(0.6, d / reach)) : 1, size = (v, or) => Math.min(90, Math.max(2, (+v || or) * mult * s));
  return { sx: size(k && k.lat, 10), sy: size(k && k.depth, 9), side: ((k && +k.side) || 0) * s };
}
const sideText = v => !v ? '0' : `${Math.abs(v)} ${v > 0 ? 'R' : 'L'}`;
/** "9 R", "9r", "-9" and "4 left" typed as a usual miss: yards, right is plus. Null for anything else. */
function readSide(t) { t = String(t).replace(/^\s*(right|left|r|l)\s*(\d.*)$/i, '$2$1'); const m = /^\s*([-−]?)\s*(\d+(?:[.,]\d+)?)\s*(r|right|l|left)?\s*$/i.exec(String(t)); if (!m) return String(t).trim() === '' ? 0 : null; const v = Math.min(MOST.side, pf(m[2])), l = /^l/i.test(m[3] || '') || (!m[3] && !!m[1]); return Math.round(l ? -v : v) || 0; }
const pctText = v => v >= 0.005 && v < 0.01 ? 'under 1%' : `${num(100 * v, 0)}%`;
/** What can go wrong from an aim, in words: "8% in water, 2% out of bounds". */
const riskText = p => [[p.w, 'in water'], [p.o, 'out of bounds'], [p.rec, 'in trees'], [p.snd, 'in sand']].filter(x => x[0] >= 0.005).map(x => `${pctText(x[0])} ${x[1]}`).join(', ');
const aimOffCard = on => `<section class="card" id="aimOff"><h2 class="h2">Aim point</h2><p>Aim advice is off: your round at ${esc(roundName(on))} counts for your handicap and is not finished. The Rules of Golf do not allow a device to recommend a club or a line of play during it (Rule 4.3a).</p>
    <p class="sub">The plans you saved before the round are fine to use: they show at the top of each hole.</p>
    <div class="btnrow"><button class="btn sm" data-act="roundOver">That round is over</button><button class="btn sm ghost" data-act="roundFree">It doesn't count for my handicap</button></div></section>`;
/** Everything the plan page shows for one hole: each club at its best aim, the one picked, and what an aim of the golfer's own would cost. */
function planCalc(c, n) {
  const x = c.holes[n - 1], geo = geoOf(x), gp = S.ui.gp, from = !geo ? null : SLMap.ok(gp.tee) ? gp.tee : SLMap.ok(geo.t) ? geo.t : null, bag = longClubs(); if (!from || !bag.length) return null;
  const cen = SLMap.centroid(geo.g), pin = gp.pin || cen, toPin = SLMap.dist(from, pin), b = base(), haz = hazOf(geo), o = { from, green:geo.g, pin, haz, cost:priceOf(b), again:E.expected('tee', toPin, b), tag:b }, tee = x.par >= 4;
  let rows;
  if (tee) {
    const fit = bag.filter(k => reachOf(k) >= 130 && reachOf(k) <= toPin + 5); rows = (fit.length ? fit.slice(0, 6) : bag.slice(0, 3)).map(k => { const d = reachOf(k); return { k, d, r: SLMap.bestLine(Object.assign({ d }, o, patternOf(k, d))) }; });
  } else {
    // the club is the one that reaches the aim, and the aim moves with the club's pattern: settle the two on each other
    const near = d => bag.slice().sort((p, q) => Math.abs(reachOf(p) - d) - Math.abs(reachOf(q) - d)).slice(0, 3), set = {};
    near(toPin).forEach(k => { set[k.id] = k; });
    rows = Object.values(set).map(k => ({ k, d:toPin, r: SLMap.bestAim(Object.assign({}, o, patternOf(k, toPin))) }));
    rows.forEach(w => { w.d = SLMap.dist(from, w.r.pt); w.gap = Math.abs(reachOf(w.k) - w.d); });
  }
  if (!rows.length) return null;
  const best = rows.slice().sort((p, q) => tee ? p.r.v - q.r.v : p.gap - q.gap)[0], cur = rows.find(w => w.k.id === gp.club) || best, own = SLMap.ok(gp.pt) ? gp.pt : null;
  const pt = own || cur.r.pt, at = own ? cur.r.score(own) : cur.r, base0 = tee ? cur.r.straight : cur.r.pin;          // the plain aim: straight at the green, or at the flag
  return { x, geo, from, pin, cen, toPin, haz, tee, rows: tee ? rows.slice().sort((p, q) => p.r.v - q.r.v) : rows.slice().sort((p, q) => reachOf(q.k) - reachOf(p.k)), best, cur, own, pt, at, plain:base0, pat:patternOf(cur.k, SLMap.dist(from, pt)) };
}
/** Where an aim is, in words. On a par 3 from the middle of the green; on a longer hole from the straight line to the green. */
function aimWords(p, pt) {
  const c = p.cen, brg = SLMap.bearing(p.from, c), d = SLMap.dist(p.from, pt), off = (SLMap.bearing(p.from, pt) - brg + 540) % 360 - 180, across = Math.round(d * Math.sin(off * Math.PI / 180)), along = Math.round(d * Math.cos(off * Math.PI / 180) - SLMap.dist(p.from, c));
  const yd = v => `${Math.abs(v)} yd${Math.abs(v) === 1 ? '' : 's'}`;
  if (p.tee) return `${across ? `${yd(across)} ${across < 0 ? 'left' : 'right'} of the straight line to the green` : 'on the straight line to the green'}, ${yds(d)} out`;
  return across || along ? `${[across && `${yd(across)} ${across < 0 ? 'left' : 'right'}`, along && `${yd(along)} ${along < 0 ? 'short' : 'long'}`].filter(Boolean).join(' and ')} of the middle of the green` : 'at the middle of the green';
}
/** What to stay away from: the outlines the plain aim would find most often, with the side they are on. */
function avoidWords(p) {
  const brg = SLMap.bearing(p.from, p.tee ? p.pt : p.cen), far = SLMap.dist(p.from, p.tee ? p.pt : p.cen), out = [];
  [['w', 'w', 'water'], ['o', 'o', 'out of bounds'], ['rec', 't', 'trees'], ['snd', 's', 'sand']].forEach(([share, k, word]) => {
    if (!((p.plain.p[share] || 0) >= 0.02 || (p.at.p[share] || 0) >= 0.02)) return;
    const flat = q => { const w = SLMap.toXY(p.from, q), t = brg * Math.PI / 180; return [w[0] * Math.cos(t) - w[1] * Math.sin(t), w[0] * Math.sin(t) + w[1] * Math.cos(t) - far]; };
    const where = p.haz.filter(h => h.k === k).map(h => { const P = h.p.map(flat); return P.map((a, i) => { const b = P[(i + 1) % P.length], d = [b[0] - a[0], b[1] - a[1]], L = d[0] * d[0] + d[1] * d[1], t = L ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / L)) : 0, u = a[0] + t * d[0], v = a[1] + t * d[1]; return { u, v, gap: Math.hypot(u, v) }; }).sort((q, z) => q.gap - z.gap)[0]; }).sort((q, z) => q.gap - z.gap)[0];
    out.push(word + (where && !p.haz.some(h => h.k === k && SLMap.inPoly(p.pt, h.p)) ? ' ' + (Math.abs(where.u) >= Math.abs(where.v) * 0.7 ? (where.u < 0 ? 'left' : 'right') : where.v < 0 ? 'short' : 'long') : ''));
  });
  return out.join(', ');
}
const planned = x => !!(x && x.plan && (x.plan.club || x.plan.aim));
function vPlan() {
  const gp = S.ui.gp, c = courseById(gp.cid); if (!c) { S.ui.gp = null; return vCourses(); }
  const n = gp.n = Math.max(1, Math.min(c.holes.length, gp.n)), x = c.holes[n - 1], on = roundOn(), done = c.holes.filter(planned).length, last = n === c.holes.length;
  const head = `<div class="rhead"><button class="btn ghost sm" data-act="gpClose">‹ Courses</button><div class="rtitle"><b>${esc(c.name)}</b><span>Game plan · ${done} of ${c.holes.length} holes planned</span></div></div>`;
  if (on) return head + aimOffCard(on);
  const strip = `<div class="strip" style="grid-template-columns:repeat(${Math.min(9, c.holes.length)},1fr)">${c.holes.map((h, i) => `<button class="hb${i + 1 === n ? ' cur' : ''}" data-act="gpHole" data-n="${i + 1}" aria-label="Hole ${i + 1}${planned(h) ? ', planned' : ''}"><i>${i + 1}</i><b class="num">${planned(h) ? '✓' : ''}</b></button>`).join('')}</div>`;
  const p = geoOf(x) ? planCalc(c, n) : null;
  const top = `<div class="holehead"><h2>Hole ${n}</h2><span class="meta">Par ${x.par}${p ? ` · ${yds(p.toPin)} yds` : ''}</span><span class="nav"><button class="btn ghost sm" data-act="gpHole" data-n="${n - 1}" ${n > 1 ? '' : 'disabled'} aria-label="Previous hole">‹</button><button class="btn ghost sm" data-act="gpHole" data-n="${n + 1}" ${last ? 'disabled' : ''} aria-label="Next hole">›</button></span></div>`;
  if (!p) return head + strip + `<section class="card">${top}<p class="empty">${geoOf(x) ? 'This hole has no tee on the map yet.' : 'This hole is not on the map yet.'} Mark its tee and green once, and the plan can be worked out.</p><div class="btnrow"><button class="btn" data-act="mapEd" data-cid="${esc(c.id)}" data-n="${n}" data-back="plan">Put it on the map</button></div></section>`;
  const risk = riskText(p.at.p), plainRisk = riskText(p.plain.p), gain = p.plain.v - p.at.v, worse = p.own ? p.at.v - p.cur.r.v : 0, seen = p.haz.some(q => q.k !== 'f');
  const facts = [risk || (seen ? 'clear of every outline drawn' : ''), p.tee ? `leaving about ${yds(SLMap.dist(p.pt, p.pin))}` : `${pctText(p.at.p.grn)} on the green`].filter(Boolean).join(', ').replace(/^./, s => s.toUpperCase());
  const what = p.tee ? 'straight at the green' : 'at the flag';
  let h = head + strip + `<section class="card">${top}
    <div class="mapwrap"><div class="mapslot" id="mapSlot"></div><div class="maptools"><button type="button" data-act="mapView" data-v="hole">Hole</button><button type="button" data-act="mapView" data-v="green">Green</button><div class="gpsbar" id="gpsBar" hidden></div></div></div>
    <p class="reco" id="gpReco"><b>${esc(p.cur.k.name)}, aimed ${aimWords(p, p.pt)}.</b> ${facts}.${gain > 0.014 ? ` That saves ${gain.toFixed(2)} strokes a play over aiming ${what}${plainRisk && plainRisk !== risk ? ` (${plainRisk})` : ''}.` : ''}${worse > 0.014 ? ` It costs ${worse.toFixed(2)} more than the best aim with this club.` : ''}</p>
    <div class="btnrow">${p.own || (gp.club && gp.club !== p.best.k.id) ? `<button type="button" class="btn ghost sm" data-act="gpBest">Best aim</button>` : ''}<button type="button" class="btn flag" data-act="gpSave">${planned(x) ? 'Save over the plan' : "Save as this hole's plan"}</button>${last ? '' : `<button type="button" class="btn ghost" data-act="gpHole" data-n="${n + 1}">Next hole ›</button>`}</div>
    ${seen ? '' : `<p class="note">No water, out of bounds, trees or sand is drawn on this hole, so the plan sees only ${p.tee ? 'distance' : 'the green'}. Draw them once and it can steer you away from them.</p>`}
    <p class="sub" id="mapNote">${gp.saved ? 'Saved. It shows at the top of this hole in every round.' : 'Drag the cross, or tap the photo, to try an aim of your own. Yards are from the T on the photo: playing another tee, drag it there first. The rings show where your shots finish: 2 in 3 inside the solid one, 19 in 20 inside the dashed one.'}</p></section>`;
  h += `<section class="card"><h3 class="h3">Clubs for this shot</h3>${tbl(p.tee ? ['Club', 'Score', 'Water', 'OB', 'Trees', 'Leaves'] : ['Club', 'Goes', 'Water', 'OB', 'Sand', 'Green'], p.rows.map(w => { const nm = `<button type="button" class="chip" data-act="gpClub" data-v="${esc(w.k.id)}" aria-pressed="${w.k.id === p.cur.k.id}">${esc(w.k.name)}</button>`;
    return p.tee ? [nm, (1 + w.r.v).toFixed(2), pctText(w.r.p.w), pctText(w.r.p.o), pctText(w.r.p.rec), yds(w.r.left)] : [nm, yds(reachOf(w.k)), pctText(w.r.p.w), pctText(w.r.p.o), pctText(w.r.p.snd), pctText(w.r.p.grn)]; }))}
    <p class="sub">Each club at its own best aim. ${p.tee ? `Score is what the ${esc(E.BASES[base()])} benchmark needs for the hole from there. Clubs within 0.05 of each other are as good as equal: take the one you trust.${p.haz.some(q => q.k === 'f') ? '' : ' No fairway is drawn, so everything outside the outlines counts as rough.'}` : 'The first choice is the club whose total fits the aim. Goes: its total in your bag.'}</p></section>`;
  h += `<section class="card"><h3 class="h3">In your own words</h3><p class="sub">What you will read on the tee. Swap the yards for something you can see from there.</p><label class="f">Aim<input id="pl-aim" type="text" data-ch="gpText" data-k="aim" value="${esc(x.plan.aim)}" placeholder="Left edge of the right bunker"></label><label class="f">Avoid<input id="pl-avoid" type="text" data-ch="gpText" data-k="avoid" value="${esc(x.plan.avoid)}" placeholder="Water right"></label>
    <label class="f">Notes<textarea id="pl-notes" data-ch="gpText" data-k="notes">${esc(x.plan.notes)}</textarea></label>
    <div class="btnrow"><button type="button" class="btn ghost sm" data-act="mapEd" data-cid="${esc(c.id)}" data-n="${n}" data-back="plan" data-tool="haz">${p.haz.length ? 'Change the outlines' : 'Draw water, trees, OB'}</button>${planned(x) ? `<button type="button" class="btn ghost sm" data-act="gpClear">Clear this plan</button>` : ''}</div>
    <p class="sub">Worked out before the round, a plan is allowed while you play (Rule 4.3a). It uses your bag's totals, ± and usual miss.</p></section>`;
  return h;
}
function planModel() {
  const gp = S.ui.gp, c = gp && courseById(gp.cid), x = c && c.holes[gp.n - 1], geo = geoOf(x); if (!geo || roundOn()) return null;
  const p = planCalc(c, gp.n); if (!p) return null;
  return { key:`plan:${gp.cid}:${gp.n}`, mode:'play', fit:'hole', tee:p.from, teeDrag:true, green:geo.g, flag:p.pin, flagDrag:true, path:[], dots:[], ball:null, from:p.from, haz:hazOf(geo), aim:{ from:p.from, pt:p.pt, sx:p.pat.sx, sy:p.pat.sy, side:p.pat.side }, planAim:null, center:p.from, gps:false };          // planning at home needs no GPS
}
const PLAN_H = {
  tap: ll => { S.ui.gp.pt = ll; S.ui.gp.saved = 0; render(); }, aimMove: ll => PLAN_H.tap(ll),
  teeMove: ll => { const gp = S.ui.gp, geo = geoOf(courseById(gp.cid).holes[gp.n - 1]), d = SLMap.dist(ll, SLMap.centroid(geo.g)); if (d < 40 || d > 800) { render(); say('The tee has to stay on this hole, off the green.'); return; } gp.tee = ll; gp.pt = null; gp.saved = 0; render(); },          // for this plan only
  flagMove: ll => { const gp = S.ui.gp, geo = geoOf(courseById(gp.cid).holes[gp.n - 1]); if (SLMap.dist(ll, SLMap.centroid(geo.g)) > 45) { render(); say('The flag has to stay on the green.'); return; } gp.pin = ll; gp.saved = 0; render(); },
  note: t => say(t)
};
const gpHoleX = () => { const gp = S.ui.gp, c = gp && courseById(gp.cid); return c && c.holes[gp.n - 1]; };

/* ---------- Aim-point planner ---------- */
let lastTee = null, lastTeeW = 640;
const aimText = a => a === 0 ? 'the centre of the fairway' : `${Math.abs(a)} yds ${a < 0 ? 'left' : 'right'} of the fairway centre`;
function teeClubs() {
  const t = S.ui.tee, far = S.settings.bag.filter(c => (+c.total || +c.carry) >= 140), bag = far.length ? far : longClubs().slice(0, 3);
  if (t.clubs) t.clubs = t.clubs.filter(id => bag.some(c => c.id === id));
  if (!t.clubs || !t.clubs.some(id => bag.some(c => c.id === id))) t.clubs = bag.slice().sort((a, b) => (+b.total || +b.carry) - (+a.total || +a.carry)).slice(0, 3).map(c => c.id);
  return bag;
}
function teeSvg(res, p) {
  const W = lastTeeW = chartW(), H = 250, L = 40, R = 10, T = 10, B = 58, iw = W - L - R, ih = H - T - B;
  const lim = Math.max(...res.map(r => r.plan.lim)), mn = Math.min(...res.map(r => r.plan.best.v)), y0 = Math.floor(mn * 10) / 10, y1 = y0 + 0.8;
  const X = a => L + (a + lim) / (2 * lim) * iw, Y = v => T + (1 - (Math.min(v, y1) - y0) / (y1 - y0)) * ih;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Expected score by aim point for each club">`;
  for (let v = y0; v <= y1 + 1e-9; v += 0.2) s += `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(1)}</text>`;
  const half = p.fw / 2, zs = [[-lim, -(half + p.l1), p.lType], [-(half + p.l1), -half, 'rgh'], [-half, half, 'fwy'], [half, half + p.r1, 'rgh'], [half + p.r1, lim, p.rType]];
  zs.forEach(([a, b, t]) => { if (b > a) s += `<rect class="f-${t}" x="${X(a)}" y="${H - B + 8}" width="${X(b) - X(a)}" height="16"/>`; });
  s += `<text class="halo" x="${X(-lim) + 4}" y="${H - B + 20}">${ZT[p.lType]}</text><text class="halo" x="${X(lim) - 4}" y="${H - B + 20}" text-anchor="end">${ZT[p.rType]}</text><text class="halo" x="${X(0)}" y="${H - B + 20}" text-anchor="middle">Fairway</text>`;
  for (let a = -Math.floor(lim / 10) * 10; a <= lim; a += 10) s += `<text x="${X(a)}" y="${H - B + 38}" text-anchor="middle">${a === 0 ? '0' : Math.abs(a) + (a < 0 ? 'L' : 'R')}</text>`;
  s += `<text x="${X(0)}" y="${H - 4}" text-anchor="middle">Aim point: yards left or right of centre</text>`;
  res.forEach((r, i) => {
    let d = '', pen = false;                                   // leave a gap where the curve runs off the top of the scale
    r.plan.curve.forEach(c => { if (c.v > y1) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(c.a).toFixed(1)} ${Y(c.v).toFixed(1)}`; pen = true; });
    s += `<path class="ln s${i + 1}" d="${d}"/>`;
    s += `<circle class="mk m${i + 1}" cx="${X(r.plan.best.a)}" cy="${Y(r.plan.best.v)}" r="5"/>`;
  });
  return s + `</svg>`;
}
function greenSvg(p, res) {
  const ring = SLMap.RING, bx = res.best.ax + p.side, by = res.best.ay, far = ring[1];
  const m = Math.min(34, Math.max(14, Math.ceil(2 + Math.max(p.sx * far - bx, bx + p.sx * far - p.gw, p.sy * far - by, by + p.sy * far - p.gd)))), k = 8;          // room for the outer ring
  const W = (p.gw + 2 * m) * k, H = (p.gd + 2 * m) * k, X = x => (x + m) * k, Y = y => (p.gd + m - y) * k;
  const gx0 = X(0), gx1 = X(p.gw), gy0 = Y(p.gd), gy1 = Y(0), b = res.best, q = 3 * k;   // q: run each band in under the green's rounded corners
  const fs = Math.round(13 * W / Math.min(480, chartW())); let s = `<svg class="gsvg" style="--fs:${fs}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Green with the flag, the suggested aim point and your shot pattern">
    <polygon class="f-${p.left}" points="0,0 ${gx0 + q},${gy0 + q} ${gx0 + q},${gy1 - q} 0,${H}"/><polygon class="f-${p.right}" points="${W},0 ${gx1 - q},${gy0 + q} ${gx1 - q},${gy1 - q} ${W},${H}"/>
    <polygon class="f-${p.long}" points="0,0 ${W},0 ${gx1 - q},${gy0 + q} ${gx0 + q},${gy0 + q}"/><polygon class="f-${p.short}" points="0,${H} ${W},${H} ${gx1 - q},${gy1 - q} ${gx0 + q},${gy1 - q}"/>
    <rect class="f-grn" x="${gx0}" y="${gy0}" width="${p.gw * k}" height="${p.gd * k}" rx="${3 * k}" stroke="var(--surface)" stroke-width="2"/>
    <text class="halo" x="${W / 2}" y="${fs + 2}" text-anchor="middle">Long: ${ZT[p.long]}</text><text class="halo" x="${W / 2}" y="${H - 7}" text-anchor="middle">Short: ${ZT[p.short]}</text>
    <text class="halo" x="6" y="${H / 2}">${ZT[p.left]}</text><text class="halo" x="${W - 6}" y="${H / 2}" text-anchor="end">${ZT[p.right]}</text>`;
  [2, 1].forEach(z => { s += `<ellipse cx="${X(b.ax + p.side)}" cy="${Y(b.ay)}" rx="${p.sx * ring[z - 1] * k}" ry="${p.sy * ring[z - 1] * k}" fill="none" stroke="var(--ink)" stroke-width="${z === 1 ? 1.5 : 1}" stroke-dasharray="${z === 1 ? '' : '5 4'}" opacity="${z === 1 ? .9 : .6}"/>`; });
  s += `<g stroke="var(--ink)" stroke-width="2" fill="none"><circle cx="${X(b.ax)}" cy="${Y(b.ay)}" r="7"/><path d="M${X(b.ax) - 12} ${Y(b.ay)}h24M${X(b.ax)} ${Y(b.ay) - 12}v24"/></g>
    <g><path d="M${X(p.px)} ${Y(p.py)}v-26" stroke="var(--ink)" stroke-width="2"/><path d="M${X(p.px) + 1} ${Y(p.py) - 26}l15 5-15 6z" fill="var(--flag)" stroke="var(--ink)" stroke-width="1"/><circle cx="${X(p.px)}" cy="${Y(p.py)}" r="3" fill="var(--ink)"/></g>`;
  return s + `</svg>`;
}
function vAim() {
  const on = roundOn();
  if (on) return aimOffCard(on);
  const cs = S.courses.list, ac = courseById(S.ui.aimCourse), mode = S.ui.aimMode, b = base();
  let h = `<section class="card"><div class="btnrow"><h2 class="h2">Aim point</h2><span class="grow"></span>${seg('aimMode', mode, [['tee','Tee shot'],['ap','Approach']])}</div>
    <p class="sub">Finds the aim that costs the fewest strokes across your whole shot pattern, not just your best shot.</p>
    <ol class="how">${mode === 'tee' ? '<li>Pick a hole below, or type its length.</li><li>Describe the landing area: how wide the fairway is, how much rough sits on each side, and what lies beyond it.</li><li>Read the answer: the club and aim line with the lowest expected score.</li>' : '<li>Enter the distance, then the size of the green.</li><li>Place the flag by its distance from the left and front edges, and say what surrounds the green.</li><li>Aim at the cross in the picture. It is often not the flag.</li>'}</ol>
    ${cs.length ? `<div class="frow"><label class="f">Fill from a hole<select id="aim-c" data-ch="aimCourse">${opt('', 'Choose a course', S.ui.aimCourse)}${cs.map(c => opt(c.id, c.name, S.ui.aimCourse)).join('')}</select></label>
      ${ac ? `<label class="f">Hole<select id="aim-h" data-ch="aimHole">${opt('', 'Choose a hole', S.ui.aimHole)}${ac.holes.map((x, i) => opt(i + 1, `${i + 1} · par ${x.par}`, S.ui.aimHole)).join('')}</select></label>` : ''}</div>` : ''}</section>`;
  const ztOpts = (cur, keys) => keys.map(k => opt(k, ZT[k], cur)).join('');
  if (mode === 'tee') {
    const t = S.ui.tee, bag = teeClubs(), chosen = bag.filter(c => t.clubs.includes(c.id)).slice(0, 3);
    const p = { len:+t.len || 0, fw:Math.max(5, +t.fw || 0), l1:Math.max(0, +t.l1 || 0), lType:t.lType, r1:Math.max(0, +t.r1 || 0), rType:t.rType };
    h += `<section class="card"><div class="frow"><label class="f">Hole length, yds<input id="t-len" type="text" inputmode="numeric" data-ch="tee" data-k="len" value="${esc(t.len)}"></label>
      <label class="f">Fairway width, yds<input id="t-fw" type="text" inputmode="numeric" data-ch="tee" data-k="fw" value="${esc(t.fw)}"></label></div>
      <div class="frow"><label class="f">Rough on the left, yds<input id="t-l1" type="text" inputmode="numeric" data-ch="tee" data-k="l1" value="${esc(t.l1)}"></label>
      <label class="f">Then, further left<select id="t-lt" data-ch="tee" data-k="lType">${ztOpts(t.lType, ['rgh','rec','snd','pen','ob'])}</select></label>
      <label class="f">Rough on the right, yds<input id="t-r1" type="text" inputmode="numeric" data-ch="tee" data-k="r1" value="${esc(t.r1)}"></label>
      <label class="f">Then, further right<select id="t-rt" data-ch="tee" data-k="rType">${ztOpts(t.rType, ['rgh','rec','snd','pen','ob'])}</select></label></div>
      <div class="chips"><span class="lbl">Compare up to 3 clubs</span>${bag.map(c => `<button class="chip" data-act="teeClub" data-v="${esc(c.id)}" aria-pressed="${t.clubs.includes(c.id)}">${esc(c.name)}</button>`).join('')}</div></section>`;
    if (p.len < 150 || !chosen.length) { lastTee = null; return h + `<p class="empty">Enter a hole of 150 yards or more and pick at least one club. For a par 3, use Approach.</p>`; }
    const res = chosen.map(c => ({ c, plan: E.teePlan(Object.assign({ total:+c.total || +c.carry, sigma:+c.lat || 15, side:+c.side || 0 }, p), b) })).sort((x, y) => x.plan.best.v - y.plan.best.v);
    lastTee = res;
    const w = res[0], nxt = res[1];
    h += `<section class="card"><p class="reco"><b>${esc(w.c.name)}, aimed at ${aimText(w.plan.best.a)}.</b> Expected score ${w.plan.best.v.toFixed(2)}, leaving about ${Math.round(w.plan.left)} yds.${w.plan.best.a !== 0 ? ` Aiming at the centre instead costs ${(w.plan.center.v - w.plan.best.v).toFixed(2)} strokes.` : ''}${nxt ? ` ${esc(nxt.c.name)} at its best aim is ${(nxt.plan.best.v - w.plan.best.v).toFixed(2)} strokes worse.` : ''}</p>
      <div class="chartbox" id="teeBox">${teeSvg(res, p)}<div class="tip" id="teeTip" hidden></div></div>
      <div class="legend">${res.map((r, i) => `<span><i style="background:var(--c${i + 1})"></i>${esc(r.c.name)}</span>`).join('')}<span>Dot marks each club's best aim. Lower is better.</span></div>
      ${tbl(['Club','Best aim','Expected score','Fairway','Penalty or OB','Leaves','If aimed at centre'], res.map(r => [esc(r.c.name), r.plan.best.a === 0 ? 'Centre' : `${Math.abs(r.plan.best.a)} ${r.plan.best.a < 0 ? 'left' : 'right'}`, r.plan.best.v.toFixed(2), num(100 * r.plan.best.fw, 0) + '%', num(100 * r.plan.best.bad, 0) + '%', Math.round(r.plan.left) + ' yds', r.plan.center.v.toFixed(2)]))}
      <div class="btnrow">${ac && S.ui.aimHole && (ac.holes[+S.ui.aimHole - 1] || {}).par >= 4 ? `<button class="btn sm" data-act="savePlan" data-club="${esc(w.c.id)}" data-aim="${esc('Aim ' + (w.plan.best.a ? '' : 'at ') + aimText(w.plan.best.a))}">Save to hole ${esc(S.ui.aimHole)} plan</button>` : ''}</div>
      <p class="sub">Model: a straight hole, a left-right pattern of ± ${+w.c.lat || 15} yds for ${esc(w.c.name)} (about 2 shots in 3 inside it)${+w.c.side ? `, sitting ${sideText(+w.c.side).replace('R', 'yds right').replace('L', 'yds left')} of the aim` : ''}, water costs one stroke and a drop in the rough 15 yds back, out of bounds is replayed from the tee.</p></section>`;
    return h;
  }
  const a = S.ui.ap, d = +a.dist || 0;
  const bag = S.settings.bag.filter(c => +c.carry > 0);
  const auto = nearestClub(a.lie === 'tee' ? bag : offDeck(bag), d);
  const c = club(a.club) || auto, mult = a.lie === 'rgh' ? 1.25 : a.lie === 'snd' ? 1.4 : 1;
  const p = Object.assign({ gw:Math.max(8, +a.gw || 0), gd:Math.max(8, +a.gd || 0), px:+a.px || 0, py:+a.py || 0, left:a.left, right:a.right, short:a.short, long:a.long }, patternOf(c, d, mult));
  p.px = Math.min(p.gw, Math.max(0, p.px)); p.py = Math.min(p.gd, Math.max(0, p.py));
  h += `<section class="card"><div class="frow"><label class="f">Distance to the flag, yds<input id="a-dist" type="text" inputmode="numeric" data-ch="ap" data-k="dist" value="${esc(a.dist)}"></label>
    <label class="f">Lie<select id="a-lie" data-ch="ap" data-k="lie">${['tee','fwy','rgh','snd'].map(l => opt(l, E.LIES[l], a.lie)).join('')}</select></label>
    <label class="f">Club<select id="a-club" data-ch="ap" data-k="club">${opt('', auto ? `Auto: ${auto.name}` : 'Auto', a.club)}${bag.map(x => opt(x.id, x.name, a.club)).join('')}</select></label></div>
    <div class="frow"><label class="f">Green width, yds<input id="a-gw" type="text" inputmode="numeric" data-ch="ap" data-k="gw" value="${esc(a.gw)}"></label>
    <label class="f">Green depth, yds<input id="a-gd" type="text" inputmode="numeric" data-ch="ap" data-k="gd" value="${esc(a.gd)}"></label>
    <label class="f">Flag from left edge, yds<input id="a-px" type="text" inputmode="numeric" data-ch="ap" data-k="px" value="${esc(a.px)}"></label>
    <label class="f">Flag from front edge, yds<input id="a-py" type="text" inputmode="numeric" data-ch="ap" data-k="py" value="${esc(a.py)}"></label></div>
    <div class="frow">${[['left','Left of the green'],['right','Right'],['short','Short'],['long','Long']].map(([k, l]) => `<label class="f">${l}<select id="a-${k}" data-ch="ap" data-k="${k}">${ztOpts(a[k], ['fwy','rgh','snd','pen','ob'])}</select></label>`).join('')}</div></section>`;
  if (d < 20) return h + `<p class="empty">Enter a distance to the flag of 20 yards or more.</p>`;
  if (c && d > reachOf(c) * 1.1 + 10) return h + `<p class="empty">${esc(c.name)} goes ${yds(reachOf(c))} yards in your bag, so it does not reach a flag ${dist(d)} yards away. Enter the shot you can reach the green with.</p>`;
  const res = E.approachPlan(p, b), bst = res.best, dx = Math.round(bst.ax - p.px), dy = Math.round(bst.ay - p.py);
  const sideways = Math.abs(dx) >= 0.5, yd = v => `${Math.abs(v)} yd${Math.abs(v) === 1 ? '' : 's'}`;
  const where = [sideways && `${yd(dx)} ${dx < 0 ? 'left' : 'right'} of the flag`, Math.abs(dy) >= 0.5 && `${yd(dy)} ${dy < 0 ? 'short of' : 'past'} ${sideways ? 'it' : 'the flag'}`].filter(Boolean).join(' and ') || 'straight at the flag';
  const start = E.expected(a.lie, d, b);
  h += `<div class="cols"><section class="card"><p class="reco"><b>Aim ${where}.</b> Expected ${bst.v.toFixed(2)} strokes to hole out, against ${res.pin.v.toFixed(2)} when you aim at the flag${res.pin.v - bst.v > 0.004 ? `. That saves ${(res.pin.v - bst.v).toFixed(2)} strokes per shot` : ''}.</p>
    ${tbl(['','Suggested aim','At the flag'], [['Expected strokes', bst.v.toFixed(2), res.pin.v.toFixed(2)], ['On the green', num(100 * bst.green, 0) + '%', num(100 * res.pin.green, 0) + '%'], ['In sand', num(100 * bst.sand, 0) + '%', num(100 * res.pin.sand, 0) + '%'], ['Water or OB', num(100 * bst.bad, 0) + '%', num(100 * res.pin.bad, 0) + '%']])}
    <p class="sub">Pattern used: ± ${num(p.sx, 0)} yds left-right and ± ${num(p.sy, 0)} yds long-short with ${c ? esc(c.name) : 'this club'}${Math.abs(p.side) >= 0.5 ? `, sitting ${num(Math.abs(p.side), 0)} yds ${p.side > 0 ? 'right' : 'left'} of the aim` : ''}${mult > 1 ? `, widened ${Math.round((mult - 1) * 100)}% for the ${E.LIES[a.lie].toLowerCase()}` : ''}. The benchmark expects ${start.toFixed(2)} strokes from here.</p>
    <div class="btnrow">${ac && S.ui.aimHole && (ac.holes[+S.ui.aimHole - 1] || {}).par === 3 ? `<button class="btn sm" data-act="savePlan" data-club="${esc(c ? c.id : '')}" data-aim="${esc(`Flag ${dist(p.px)} from left, ${dist(p.py)} on: aim ${where}`)}">Save to hole ${esc(S.ui.aimHole)} plan</button>` : ''}</div></section>
    <section class="card"><div class="chartbox">${greenSvg(p, res)}</div><p class="sub">You are hitting from the bottom of the picture. Cross: suggested aim. Solid ring: about 2 shots in 3 finish inside it. Dashed ring: 19 in 20.</p></section></div>`;
  return h;
}

/* ---------- Expectations ---------- */
function vExpect() {
  const b = base(), bn = E.BASES[b], c = S.ui.calc, lie = S.ui.expLie;
  const e0 = E.expected(c.l0, +c.d0 || 0, b), e1 = c.holed ? 0 : E.expected(c.l1, +c.d1 || 0, b), sg = e0 - e1 - 1 - (+c.pen || 0);
  let h = `<section class="card"><h2 class="h2">Shot calculator</h2><p class="sub">Strokes gained for one shot against the ${esc(bn)} benchmark: expected strokes before, minus expected strokes after, minus the stroke you played.</p>
    <div class="frow"><label class="f">From<select id="k-l0" data-ch="calc" data-k="l0">${Object.keys(E.LIES).map(l => opt(l, E.LIES[l], c.l0)).join('')}</select></label>
    <label class="f">${c.l0 === 'grn' ? 'Feet' : 'Yards'} to the hole<input id="k-d0" type="text" inputmode="decimal" data-ch="calc" data-k="d0" value="${esc(c.d0)}"></label>
    <label class="f">Finished<select id="k-l1" data-ch="calc" data-k="l1">${opt('holed', 'In the hole', c.holed ? 'holed' : c.l1)}${Object.keys(E.LIES).filter(l => l !== 'tee').map(l => opt(l, E.LIES[l], c.holed ? '' : c.l1)).join('')}</select></label>
    ${c.holed ? '' : `<label class="f">${c.l1 === 'grn' ? 'Feet' : 'Yards'} to the hole<input id="k-d1" type="text" inputmode="decimal" data-ch="calc" data-k="d1" value="${esc(c.d1)}"></label>`}
    <label class="f">Penalty strokes<select id="k-pen" data-ch="calc" data-k="pen">${[0, 1, 2].map(x => opt(x, x, c.pen)).join('')}</select></label></div>
    <div class="kv"><div><b>${e0.toFixed(2)}</b><span>Expected before</span></div><div><b>${e1.toFixed(2)}</b><span>Expected after</span></div><div><b>${fmt(sg)}</b><span>Strokes gained</span></div></div></section>`;
  const pr = [3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 60];
  h += `<div class="cols"><section class="card"><h3 class="h3">Putting: average putts to hole out</h3>${tbl(['Feet'].concat(BK.map(b => HL[b])), pr.map(f => [f, ...BK.map(k => E.expected('grn', f, k).toFixed(2))]))}</section>
    <section class="card"><h3 class="h3">Putting: share of putts made</h3>${tbl(['Feet'].concat(BK.map(b => HL[b])), E.BANDS.map(([lo, hi], i) => [hi > 900 ? `${lo}+` : `${lo}–${hi}`, ...BK.map(k => E.MAKE[k][i] + '%')]))}<p class="src">Amateur columns: Shot Scope. Tour column is approximate.</p></section></div>`;
  const ds = lie === 'tee' ? [120, 140, 160, 180, 200, 220, 320, 360, 400, 440, 480, 520, 560] : [10, 20, 30, 50, 75, 100, 125, 150, 175, 200, 225, 250];
  h += `<section class="card"><div class="btnrow"><h3 class="h3">Expected strokes to hole out</h3><span class="grow"></span>${seg('expLie', lie, [['tee','Tee'],['fwy','Fairway'],['rgh','Rough'],['snd','Sand'],['rec','Trees']])}</div>
    ${tbl(['Yards'].concat(BK.map(b => HL[b]), [`Break-even vs ${bn}`]), ds.map(d => { const be = E.breakEven(lie, d, b); return [d, ...BK.map(k => E.expected(lie, d, k).toFixed(2)), be.any ? 'Anywhere on the green' : be.ft < 1 ? 'Hole it' : `Inside ${num(be.ft, 0)} ft`]; }))}
    <p class="sub">Break-even is the result that gains exactly zero strokes. Leave it closer than that and the shot beat the benchmark. From long range the answer is often anywhere on the green, which is why the middle of the green is a good target.</p></section>`;
  h += `<section class="card"><h3 class="h3">Where these numbers come from</h3><p class="sub">Tour column: Mark Broadie's published PGA Tour baseline (Every Shot Counts, 2004 to 2012 ShotLink data). The handicap columns are estimates: the Tour value plus an offset by lie and distance, fitted to Shot Scope's published amateur data (make percentage by putt length, strokes to finish from 100 yards, up-and-down rate and average score by par). The 5 and 20 handicap columns are built from the scratch, 10 and 15 ones and checked against Shot Scope's 2026 average scores on par 3s, 4s and 5s. Treat amateur values as good to about a tenth of a stroke. Comparing two of your own options on the same hole is less sensitive to the benchmark than the totals are.</p></section>`;
  return h;
}

/* ---------- Guide: sandboxes and practice mode ---------- */
const LAB_FIN = ['fwy','rgh','snd','rec','grn'];
const CATN = { ott:'Off the tee', app:'Approach', arg:'Around green', putt:'Putting' };
const labRange = l => l === 'grn' ? { min:1, max:90, unit:'ft' } : l === 'tee' ? { min:100, max:600, unit:'yds' } : { min:1, max:350, unit:'yds' };
const labFit = (lie, d, was) => { const r = labRange(lie); if ((lie === 'grn') !== (was === 'grn')) return lie === 'grn' ? 30 : lie === 'tee' ? 400 : 20; return Math.max(r.min, Math.min(r.max, +d || r.min)); };
const AB = [
  { t:'Driver in the rough or 3-wood in the fairway', par:4, yards:391, an:'Driver into the rough', bn:'3-wood into the fairway',
    A:[['rgh',121],['grn',35],['grn',4],['holed']], B:[['fwy',148],['grn',35],['grn',4],['holed']] },
  { t:'Out of bounds or a safe miss', par:4, yards:409, an:'Tee shot out of bounds', bn:'Tee shot into the trees',
    A:[['ob'],['fwy',150],['grn',25],['grn',2],['holed']], B:[['rec',170],['fwy',60],['grn',12],['grn',2],['holed']] },
  { t:'At the flag or the middle of the green', par:4, yards:366, an:'At the flag, into the bunker', bn:'Middle of the green',
    A:[['fwy',128],['snd',12],['grn',15],['grn',2],['holed']], B:[['fwy',128],['grn',35],['grn',3],['holed']] },
  { t:'Two putts or three', par:3, yards:155, an:'Lag to 3 feet', bn:'Lag to 9 feet',
    A:[['grn',40],['grn',3],['holed']], B:[['grn',40],['grn',9],['grn',2],['holed']] },
  { t:'Lay up or go for it', par:5, yards:500, an:'Lay up to 85 yards', bn:'Go for it, miss the green',
    A:[['fwy',240],['fwy',85],['grn',18],['grn',2],['holed']], B:[['fwy',240],['rgh',25],['grn',10],['holed']] }
];
function loadAb(i) {
  const p = AB[i] || AB[0], rows = xs => xs.map(([l, d]) => ({ l, d: d || 0, p: l === 'ob' ? 1 : 0 }));
  S.ui.lab.ab = { i, par:p.par, yards:p.yards, A:rows(p.A), B:rows(p.B) };
}
S.ui.lab = { one:{ l0:'fwy', d0:141, l1:'grn', d1:42, pen:0 }, aim:{ sigma:22, fw:30, rough:8, lType:'rec', rType:'ob', len:400, total:270 }, ab:null };
loadAb(0);

const PRAC = 'strokeLedger.practice';          // set while practice mode is on: a phone that throws the app out of memory ends it without a word
function practiceOn() {
  if (practice) return;
  leavePad(); practice = JSON.stringify({ settings:S.settings, courses:S.courses, rounds:S.rounds, pads:S.ui.pads });
  try { localStorage.setItem(PRAC, '1'); } catch (e) { /* no note afterwards */ }
  S.ui.confirm = null; S.ui.pracEnd = false; render();
}
function practiceOff() {
  if (!practice) return;
  const j = JSON.parse(practice); practice = null; try { localStorage.removeItem(PRAC); } catch (e) { /* ignore */ }
  S.settings = j.settings; S.courses = j.courses; S.rounds = j.rounds;
  Object.assign(S.ui, { roundId:null, pad:null, pads:j.pads || {}, editShot:null, confirm:null, imp:null, backup:'', openHole:null, editCard:false, nr:{} });
  if (!courseById(S.ui.statCourse)) S.ui.statCourse = 'all';
  if (!courseById(S.ui.courseId)) S.ui.courseId = null;
  if (!courseById(S.ui.aimCourse)) { S.ui.aimCourse = ''; S.ui.aimHole = ''; }
  ['s','c','r'].forEach(k => { const sn = held[k]; delete held[k]; if (sn) { try { if (k === 'r') mergeRounds(sn); else mergeDoc(k, sn); } catch (e) { /* the next account update brings this in line */ } } });
  saveLocal();
  if (S.dirty.s) pushSettings();
  if (S.dirty.c) pushCourses();
  Object.keys(S.dirty.r).forEach(pushRound);
  render();
}

function lab1Svg() {
  const o = S.ui.lab.one, b = base(), holed = o.l1 === 'holed', fl = holed ? 'grn' : o.l1, r = labRange(fl);
  const e0 = E.expected(o.l0, o.d0, b), f = d => e0 - E.expected(fl, d, b) - 1 - o.pen, top = e0 - 1 - o.pen;
  const W = chartW(), H = 220, L = 46, R = 14, T = 14, B = 42, iw = W - L - R, ih = H - T - B, N = 90, pts = [];
  for (let i = 0; i <= N; i++) { const d = r.min + (r.max - r.min) * i / N; pts.push([d, f(d)]); }
  let lo = Math.min(0, ...pts.map(p => p[1])), hi = Math.max(0, top, ...pts.map(p => p[1]));
  const step = hi - lo <= 1.3 ? 0.25 : hi - lo <= 2.6 ? 0.5 : 1;
  lo = Math.floor(lo / step - 1e-9) * step; hi = Math.ceil(hi / step + 1e-9) * step;
  const X = d => L + (d - r.min) / (r.max - r.min) * iw, Y = v => T + (hi - v) / (hi - lo) * ih;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Strokes gained by how far the shot finishes from the hole">`;
  for (let v = lo; v <= hi + 1e-9; v += step) s += `<line class="${Math.abs(v) < 1e-9 ? 'zero-l' : 'grid-l'}" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${fmt(v, step < 0.5 ? 2 : 1)}</text>`;
  (fl === 'grn' ? [1, 15, 30, 45, 60, 75, 90] : [1, 50, 100, 150, 200, 250, 300, 350]).forEach(d => { s += `<text x="${X(d).toFixed(1)}" y="${H - B + 16}" text-anchor="middle">${d}</text>`; });
  s += `<text x="${L + iw / 2}" y="${H - 6}" text-anchor="middle">${fl === 'grn' ? 'Feet' : 'Yards'} left to the hole, finishing ${fl === 'grn' ? 'on the green' : 'in ' + FROM[fl]}</text>`;
  s += `<path class="ln sn-line" d="${pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('')}"/>`;
  const cx = holed ? X(r.min) : X(Math.max(r.min, Math.min(r.max, o.d1))), v = holed ? top : f(o.d1), right = cx > W - 110;
  s += `<circle class="mk ${v >= 0 ? 'f-gain' : 'f-loss'}" cx="${cx.toFixed(1)}" cy="${Y(v).toFixed(1)}" r="6"/><text class="halo" x="${(right ? cx - 11 : cx + 11).toFixed(1)}" y="${(Y(v) + (Y(v) < T + 16 ? 16 : -9)).toFixed(1)}" text-anchor="${right ? 'end' : 'start'}">${holed ? 'Holed ' : ''}${fmt(v)}</text>`;
  return s + `</svg>`;
}
function lab1Out() {
  const o = S.ui.lab.one, b = base(), holed = o.l1 === 'holed';
  const row = k => { const e0 = E.expected(o.l0, o.d0, k), e1 = holed ? 0 : E.expected(o.l1, o.d1, k); return { e0, e1, sg: e0 - e1 - 1 - o.pen }; };
  const me = row(b), fl = holed ? 'grn' : o.l1;
  return `<p class="eq"><span><b>${me.e0.toFixed(2)}</b> expected before</span> <span>− <b>${me.e1.toFixed(2)}</b> expected after</span> <span>− <b>1</b> stroke played</span>${o.pen ? ` <span>−</span> <b>${o.pen}</b> penalty` : ''} <span>=</span> ${sgChip(me.sg)}</p>
    ${tbl(['Benchmark','Before','After','Gained'], Object.keys(E.BASES).map(k => { const x = row(k); return [k === b ? `<b>${E.BASES[k]}</b>` : E.BASES[k], x.e0.toFixed(2), x.e1.toFixed(2), sgChip(x.sg)]; }))}
    <div class="chartbox">${lab1Svg()}</div>
    <p class="sub">The line is this shot's strokes gained for every distance it could finish at ${fl === 'grn' ? 'on the green' : 'in ' + FROM[fl]}. The dot is the result you set. Where the line crosses zero is the break-even result. The table scores the same shot against each benchmark, with yours in bold: expected strokes before, expected strokes after, and strokes gained.</p>`;
}
function lab3Out() {
  const a = S.ui.lab.aim, p = { fw:a.fw, l1:a.rough, r1:a.rough, lType:a.lType, rType:a.rType };
  const plan = E.teePlan(Object.assign({ len:a.len, total:a.total, sigma:a.sigma }, p), base()), b = plan.best;
  return `<p class="reco"><b>Aim at ${aimText(b.a)}.</b> Expected score ${b.v.toFixed(2)}. ${b.a !== 0 ? `Aiming at the centre instead costs ${(plan.center.v - b.v).toFixed(2)} strokes.` : 'Nothing is gained by aiming away from the centre.'}</p>
    <div class="kv"><div><b>${num(100 * b.fw, 0)}%</b><span>Fairways hit</span></div><div><b>${num(100 * b.bad, 0)}%</b><span>Water or out of bounds</span></div><div><b>${Math.round(plan.left)}</b><span>Yards left</span></div><div><b>${num(100 * plan.center.bad, 0)}%</b><span>Water or OB if aimed at centre</span></div></div>
    <div class="chartbox">${teeSvg([{ c:{ name:'Tee shot', lat:a.sigma }, plan }], p)}</div>
    <p class="sub">The line is the expected score for each aim point, and the dot is the lowest. The strip under it shows what lies across the hole.</p>`;
}
function labHole(par, yards, rows) {
  const shots = []; let cur = { lie:'tee', d:yards }, done = false;
  for (const r of rows) {
    if (done) break;
    const s = { lie:cur.lie, d:cur.d }, p = r.l === 'ob' ? Math.max(1, +r.p || 0) : (+r.p || 0);
    if (p) s.p = p;
    shots.push(s);
    if (r.l === 'holed') done = true; else if (r.l !== 'ob') cur = { lie:r.l, d: +r.d > 0 ? +r.d : 1 };
  }
  const h = { par, yards, shots, done };
  if (!done) h.next = { lie:cur.lie, d:cur.d };
  return h;
}
function abSide(key, name) {
  const a = S.ui.lab.ab, rows = a[key], h = labHole(a.par, a.yards, rows), x = E.analyzeHole(h, base(), opts());
  const body = h.shots.map((s, i) => {
    const r = rows[i], sx = x.shots[i], at = `data-ch="abRow" data-s="${key}" data-i="${i}"`, off = r.l === 'holed' || r.l === 'ob', e1 = sx.e1 == null ? '–' : sx.e1.toFixed(2);
    return `<div class="abrow"><span class="ab-n num">${i + 1}</span><span class="ab-from">${posText(s.lie, s.d)}</span>
      <div class="ab-fin"><span class="cap">Finished</span><select id="ab-${key}-l-${i}" ${at} data-k="l" aria-label="Where shot ${i + 1} finished">${LAB_FIN.map(l => opt(l, E.LIES[l], r.l)).join('')}${opt('holed', 'In the hole', r.l)}${opt('ob', 'Out of bounds, replay', r.l)}</select></div>
      <div class="ab-left"><span class="cap">Left</span>${off ? '<span class="ab-na">–</span>' : `<span class="ab-in"><input id="ab-${key}-d-${i}" type="text" inputmode="decimal" ${at} data-k="d" value="${esc(r.d)}" aria-label="Distance left after shot ${i + 1}"><i>${r.l === 'grn' ? 'ft' : 'yd'}</i></span>`}</div>
      <div class="ab-pen"><span class="cap">Penalty</span>${r.l === 'holed' ? '<span class="ab-na">–</span>' : `<select id="ab-${key}-p-${i}" ${at} data-k="p" aria-label="Penalty strokes on shot ${i + 1}">${[0, 1, 2].map(n => opt(n, n ? '+' + n : 'None', s.p || 0)).join('')}</select>`}</div>
      <span class="ab-exp num">${e1}</span><span class="ab-cat">${CATN[sx.cat]}</span><span class="ab-sg">${sgChip(sx.sg)}</span>
      <span class="ab-meta">${CATN[sx.cat]}${sx.e1 == null ? '' : ` · benchmark needs ${e1} from there`}</span></div>`;
  }).join('');
  const flags = [];
  if (x.done) {
    if (a.par >= 4) flags.push(x.fir ? 'Fairway hit' : 'Fairway missed');
    flags.push(x.gir ? 'Green in regulation' : 'Green missed');
    const t5 = T5(opts()).filter((_, i) => x.t5[i]);
    flags.push(t5.length ? 'Tiger 5 mistake: ' + t5.join(', ').toLowerCase() : 'No Tiger 5 mistake');
  }
  const html = `<h3 class="h3">Plan ${key}: ${esc(name)}</h3>
    <div class="ablist"><div class="abhead"><span>Shot</span><span>Hit from</span><span>Finished</span><span>Left</span><span>Penalty</span><span class="r">Expected from there</span><span>Counts as</span><span class="r">Strokes gained</span></div>${body}</div>
    <div class="kv"><div><b>${x.done ? x.score : '–'}</b><span>Score</span></div><div><b>${fmt(x.sg.tot)}</b><span>Strokes gained</span></div><div><b>${fmt(x.sg.ott)}</b><span>Off the tee</span></div><div><b>${fmt(x.sg.app)}</b><span>Approach</span></div><div><b>${fmt(x.sg.arg)}</b><span>Around green</span></div><div><b>${fmt(x.sg.putt)}</b><span>Putting</span></div></div>
    ${x.done ? `<p class="sub">${flags.join(' · ')}</p>` : `<p class="note">This plan isn't finished. Set its last shot to In the hole, or add the shot that goes in.</p>`}
    <div class="btnrow"><button class="btn ghost sm" data-act="abAdd" data-s="${key}">Add a shot</button><button class="btn ghost sm" data-act="abDel" data-s="${key}">Remove a shot</button>${x.done ? '' : `<button class="btn sm" data-act="abHole" data-s="${key}">Add the shot that goes in</button>`}</div>`;
  return { html, x };
}
function abDiff(A, B) {
  if (!A.done || !B.done) return '';
  const ds = B.score - A.score, n = Math.abs(ds);
  const parts = [['ott','off the tee'],['app','approach'],['arg','around the green'],['putt','putting']].map(([k, t]) => ({ t, v: B.sg[k] - A.sg[k] })).filter(p => Math.abs(p.v) > 0.004).sort((p, q) => Math.abs(q.v) - Math.abs(p.v));
  return `<p class="reco"><b>${ds === 0 ? 'Both plans make the same score, so the totals match.' : `Plan ${ds < 0 ? 'B' : 'A'} is ${n} stroke${n > 1 ? 's' : ''} better, and gains exactly ${n}.00 more.`}</b> ${parts.length ? `Plan B minus Plan A by part of the game: ${parts.map(p => `${p.t} ${fmt(p.v)}`).join(', ')}.` : ''}</p>
    <p class="sub">A hole's total is always the benchmark's expected score from the tee minus your score. What differs between two plans is which shots take the credit or the blame, and that is what the stats tables add up.</p>`;
}
/** The Guide is long: buttons in its first card lead to the others. */
function guideJumps(h) {
  const names = []; h = h.replace(/<h2 class="h2">([^<]+)<\/h2>/g, (m, t) => `<h2 class="h2" id="gd-${names.push(t) - 1}">${t}</h2>`);
  return h.replace('</section>', `<div class="chips">${names.slice(1).map((t, i) => `<button type="button" class="chip" data-act="jump" data-v="gd-${i + 1}">${t}</button>`).join('')}</div></section>`);
}
function vGuide() {
  const L = S.ui.lab, o = L.one, a = L.aim, ab = L.ab, bn = E.BASES[base()], holed = o.l1 === 'holed', r0 = labRange(o.l0), r1 = labRange(holed ? 'grn' : o.l1);
  const rng = (lab, k, label, v, r, unit) => `<label class="rng"><span>${label}</span><input type="range" id="${lab}-${k}" min="${r.min}" max="${r.max}" step="1" value="${v}" data-in="${lab}" data-k="${k}"><output id="${lab}-${k}v">${v} ${unit}</output></label>`;
  const zt = cur => ['rgh','rec','snd','pen','ob'].map(k => opt(k, ZT[k], cur)).join('');
  const preset = AB[ab.i] || AB[0], A = abSide('A', preset.an), B = abSide('B', preset.bn);
  let h = `<section class="card"><h2 class="h2">Guide</h2><p class="sub">Three sandboxes for seeing how each input moves the numbers, then a practice mode for trying things in the rest of the app. Nothing on this page touches your rounds. Everything here is measured against the ${esc(bn)} benchmark: change it in the header and every number moves with it.</p></section>`;

  h += `<section class="card"><h2 class="h2">Two ways to log a round</h2>
    <ul class="how"><li><b>One entry per hole.</b> Once the hole is over, about seven taps: where the tee shot finished, the first putt's length, putts, score, and whether you picked the right target and committed. The app fills in the tee club as a guess for you to correct, and moves to the next hole when everything is answered.</li>
    <li><b>Every shot.</b> Club, lie and distance for each shot. More taps, and it shows which part of your game before the green costs the strokes.</li>
    <li>You choose when you start a round, and can switch on any hole you have not touched yet. One round can hold both.</li></ul></section>`;
  h += `<section class="card"><h2 class="h2">On the course</h2>
    <ul class="how"><li><b>The bar at the bottom</b> always holds the next step: Mark ball here, then where it lies and the club, then Save shot. Nothing has to be scrolled to.</li>
    <li><b>Put the phone away at any time.</b> The app opens again on the hole you left, with what you had half filled in.</li>
    <li><b>No signal:</b> the app opens and the distances work. The photo comes back by itself, and the next hole's photo is fetched while you play this one.</li>
    <li><b>Faint numbers</b> mean the GPS is still finding you, or knows only roughly where you are. The words beside them say which, and how old the position is.</li>
    <li><b>To move the T, the flag or the ball</b>, tap its pin first, then drag it.</li>
    <li><b>On the photo</b>, one finger scrolls the page and two fingers move or zoom the photo. Once zoomed in, one finger moves it.</li></ul></section>`;
  h += mapGuide();
  h += `<section class="card"><h2 class="h2">One shot</h2>
    <p class="sub">A shot's strokes gained is what the benchmark expected before it, minus what it expects after, minus the stroke you played. Set a shot and drag the sliders.</p>
    <div class="chips"><span class="lbl">Hit from</span>${lieChips('lab1L0', o.l0)}</div>
    ${rng('lab1', 'd0', 'Distance to the hole', o.d0, r0, r0.unit)}
    <div class="chips"><span class="lbl">Finished</span><button type="button" class="chip" data-act="lab1L1" data-v="holed" aria-pressed="${holed}"><span class="liedot z-hole"></span>In the hole</button>${lieChips('lab1L1', o.l1, '', LAB_FIN)}</div>
    ${holed ? '' : rng('lab1', 'd1', 'Distance left', o.d1, r1, r1.unit)}
    <div class="chips"><span class="lbl">Penalty strokes</span>${seg('lab1Pen', String(o.pen), [['0','None'],['1','+1'],['2','+2']])}</div>
    <div id="lab1-out">${lab1Out()}</div>
    <ul class="how"><li>Keep the same result and switch Hit from between Fairway and Rough. The shot is worth more from the rough, because less was expected of it.</li>
    <li>Switch Finished from Green to Sand at a short distance. The gap is what the bunker costs.</li>
    <li>Add a penalty stroke. The result drops by exactly 1.</li></ul></section>`;

  h += `<section class="card"><h2 class="h2">Two ways to play a hole</h2>
    <p class="sub">Each row is one shot: where it finished and how far it had left, the same things you enter in a round. Pick a starting pair, then change anything. Expected from there is how many strokes the benchmark needs from that spot, which is the fair way to compare two positions.</p>
    <div class="chips">${AB.map((p, i) => `<button type="button" class="chip" data-act="abPreset" data-i="${i}" aria-pressed="${ab.i === i}">${esc(p.t)}</button>`).join('')}</div>
    <div class="frow"><label class="f">Par<select id="ab-par" data-ch="abHole" data-k="par">${[3, 4, 5].map(n => opt(n, n, ab.par)).join('')}</select></label>
    <label class="f">Hole length, yds<input id="ab-yards" type="text" inputmode="numeric" data-ch="abHole" data-k="yards" value="${esc(ab.yards)}"></label></div>
    ${A.html}${B.html}${abDiff(A.x, B.x)}</section>`;

  h += `<section class="card"><h2 class="h2">Your pattern and the aim</h2>
    <p class="sub">The wider your shots scatter, the further from trouble the best aim sits. Drag the first slider and watch the aim move. The hole has ${a.rough} yards of rough on each side of the fairway.</p>
    ${rng('lab3', 'sigma', 'Left-right pattern, ±', a.sigma, { min:8, max:40 }, 'yds')}
    ${rng('lab3', 'fw', 'Fairway width', a.fw, { min:15, max:60 }, 'yds')}
    ${rng('lab3', 'total', 'Tee shot distance', a.total, { min:150, max:320 }, 'yds')}
    ${rng('lab3', 'len', 'Hole length', a.len, { min:340, max:600 }, 'yds')}
    <div class="frow"><label class="f">Beyond the rough on the left<select id="lab3-lt" data-ch="lab3Sel" data-k="lType">${zt(a.lType)}</select></label>
    <label class="f">Beyond the rough on the right<select id="lab3-rt" data-ch="lab3Sel" data-k="rType">${zt(a.rType)}</select></label></div>
    <div id="lab3-out">${lab3Out()}</div>
    <ul class="how"><li>Widen the pattern from 15 to 35 yards. The aim moves away from the out of bounds and the expected score climbs.</li>
    <li>Change the right side from Out of bounds to Trees. The aim comes back toward the centre, because a miss there costs less.</li>
    <li>Shorten the tee shot to 3-wood distance. Compare the expected score with the driver's before you decide a shorter club is safer.</li></ul></section>`;

  h += `<section class="card"><h2 class="h2">Practice mode</h2>
    <p class="sub">For trying things in the rest of the app with your real data. While it is on, nothing you change is saved: log shots, edit old rounds, delete rounds, change your bag, import a workbook. Turn it off, or close the app, and your data is exactly as you left it.</p>
    <div class="btnrow">${practice ? `<button class="btn" data-act="practiceOff">Leave practice mode</button><span class="sub">Practice mode is on. Your changes will be discarded.</span>` : `<button class="btn flag" data-act="practiceOn">Start practice mode</button>`}</div>
    <h3 class="h3">Things to try while it is on</h3>
    <ul class="how"><li>In Rounds, open a round you logged shot by shot, tap a shot and change where it finished. That shot's number and the next shot's move in opposite directions.</li>
    <li>Add a penalty to any shot. Its number drops by exactly 1.00, and so does the round total.</li>
    <li>Switch the benchmark in the header from 10 handicap to PGA Tour. Your total strokes gained gets lower, because more is expected of a Tour player. Your score, greens, fairways and putts stay the same.</li>
    <li>In Setup, raise "Around the green starts inside" from 50 to 80. In Stats, shots from 50 to 80 yards move from Approach to Around green.</li>
    <li>In Setup, widen the Driver's ± left-right. In Aim, set Out of bounds on one side only: the suggested aim moves further from it.</li>
    <li>Delete a round, then look at Stats and at that course's holes in Courses. Leave practice mode and the round is back.</li></ul></section>`;

  const ref = [
    ['Where the shot finished', 'Shot pad', 'Strokes gained for that shot and the next one, the fairway and green counts, and which part of the game the next shot belongs to.'],
    ['Distance left', 'Shot pad', 'Strokes gained for that shot and the next one. Yards off the green, feet on it.'],
    ['Club', 'Shot pad', 'Which row the shot lands in on the by-club tables in Stats, the From your rounds column and the Measured on the course table in Setup. It never changes strokes gained. In a round that does not count for your handicap the pad starts on a suggested club (the hole plan, else the distance), so change it whenever you hit something else.'],
    ['Missed left, right, short, long', 'Shot pad', "The miss percentages for tee shots. It never changes strokes gained."],
    ['Penalty', 'Shot pad', "One stroke off that shot's strokes gained for each penalty stroke, plus your score and the penalty count."],
    ['Holed it', 'Shot pad', 'Ends the hole. Sets the score and scores the last shot against zero strokes left.'],
    ['2 putts, 3 putts', 'Shot pad, on the green', "Ends the hole with that many putts from here. If the next putt's length is typed it is used; a putt with no length counts in the score and the putts, and its strokes gained is added to the putt before it. It has no row in Putting by length."],
    ['Hole plays X yards today', 'First shot of a hole', "The tee shot's strokes gained and the hole's total."],
    ['OB or lost: re-hit', 'Shot pad', 'Adds a penalty stroke and puts the ball back where it was, so that shot scores −2.00.'],
    ['One entry per hole', 'New round, or the foot of the hole screen', "After the hole: tee result, club, first putt's length, putts, score and one question. It gives total strokes gained, split into getting on the green and putting, plus tee clubs, first putts, greens, fairways, penalties and hole history. It cannot split approaches from the short game: that needs every shot."],
    ["First putt's length", 'One entry per hole', 'Your putting is measured against what the benchmark needs from that length, so a long first putt counts against the shots before it and not against your putting. Tap the nearest length.'],
    ['Right target and full commitment', 'After each hole', 'The Decisions card in Stats: how often you say yes, and what those holes cost next to the others. It never changes strokes gained.'],
    ['Hazards on the map', 'Courses, Edit the map', 'Out of bounds takes two taps: pick Boundary line, then tap the line where the hole begins and where it ends. Water, sand, trees and fairways are outlined. The water that comes with the app is a help, not a promise: look before you trust it. The game plan and the Aim tool steer away from them, and a round shows how far each one is. Water costs a penalty stroke and a drop where the ball crossed in; out of bounds costs a penalty stroke and the shot again.'],
    ['Benchmark', 'Header', 'Every strokes-gained number. Scores, greens, fairways and putts do not change.'],
    ['Around the green starts inside', 'Setup', 'Which shots count as Approach and which as Around green.'],
    ['Tiger 5 scoring-club distance', 'Setup', 'Which bogeys count as a mistake with a scoring club in hand.'],
    ["Counts for handicap, or doesn't", 'New round, and the foot of the hole screen', 'Whether the app gives club and aim advice while you play. The Rules of Golf do not allow it in a round you post (Rule 4.3a), so there you get distances and the plans you saved before the round. After the round everything is back.'],
    ['Bag distances, ± pattern and usual miss', 'Setup', 'The club the shot pad suggests (total), the Aim tools and the game plan (total, ± and usual miss). Strokes gained and the stats do not use them. Saved on this device until you change them.'],
    ['What counts as a putt', 'Shot pad', 'Only a stroke played from the green. A stroke with the putter from the fringe or anywhere else off the green is logged from Fairway or Rough: it counts as around the green, not in your putts.'],
    [CARD ? 'Imported scorecards' : 'TheGrint rounds', 'Setup', 'Totals, greens, fairways, putts, penalties, hole history, and a split into reaching the green and putting. They have no shot distances, so no finer split.']
  ];
  h += `<section class="card"><h2 class="h2">What each input changes</h2><div class="reflist">${ref.map(r => `<div class="refrow"><b>${r[0]}</b><span>${r[1]}</span><p>${r[2]}</p></div>`).join('')}</div></section>`;
  if (S.sync.state === 'local') h += `<section class="card"><h2 class="h2">Where your data lives</h2><p class="sub">Everything you enter stays on this device, inside this app. Nothing is sent anywhere and nothing syncs between devices. In Setup, save a backup file now and then: it is the only copy outside this device. Load it on another device to add your rounds to what is there. Rounds shows a reminder whenever something has changed since the last backup file.</p></section>`;
  return guideJumps(h);
}

/* ---------- Setup ---------- */
function vSetup() {
  const st = S.settings, o = opts(), G = E.aggregate(statRounds(), base(), o), px = E.clubProx(G.recs.filter(x => { const k = club(x.c); return !k || x.d <= reachOf(k) * 1.1 + 10; }), o);
  let h = vImport() + mapSetup() + `<section class="card" id="bagCard"><h2 class="h2">Your bag</h2><p class="sub">Your clubs and how far you hit them, in yards. Total is where the ball finishes: it picks the club the shot pad suggests. The ± columns describe your shot pattern, one direction at a time: about 2 shots in 3 finish within that many yards left or right of where you aimed, and 2 in 3 within that many long or short. Usual miss is where the middle of your shots sits next to your aim, like 8 R for 8 yards right. Leave it at 0 if you don't know it. The aim tools use them all.</p>
    ${S.ui.boxNo ? `<p class="err" role="alert">${esc(S.ui.boxNo)}</p>` : ''}<p class="sub" id="bagSaved">Each change is saved on this device as soon as you leave the box, and stays for every round until you change it again. Change a carry and the total moves with it, until you type a total yourself.</p>
    ${st.bagEstimated ? `<p class="note">These distances are estimates worked out from a 105 mph driver swing. Replace them with your simulator carries.</p>` : ''}
    ${tbl(['Club','Carry','Total','± left-right','± long-short','Usual miss','From your rounds',''], st.bag.map((c, i) => [`<input class="wide" id="bag-name-${i}" type="text" data-ch="bag" data-id="${esc(c.id)}" data-k="name" value="${esc(c.name)}" aria-label="Club name">`,
      ...['carry','total','lat','depth'].map(k => `<input id="bag-${k}-${i}" type="text" inputmode="numeric" data-ch="bag" data-id="${esc(c.id)}" data-k="${k}" value="${esc(c[k])}" aria-label="${k}, ${esc(c.name)}">`),
      `<input id="bag-side-${i}" type="text" autocomplete="off" autocapitalize="characters" data-ch="bag" data-id="${esc(c.id)}" data-k="side" value="${sideText(+c.side || 0)}" aria-label="usual miss, ${esc(c.name)}">`,
      px[c.id] && px[c.id].n >= 3 ? `± ${num(px[c.id].avg / 1.25, 0)} (${px[c.id].n} shots)` : '–',
      st.bag.length > 1 ? `<button type="button" class="btn ghost sm" data-act="delClub" data-i="${i}" aria-label="Remove ${esc(c.name)} from the bag">Remove</button>` : '']))}
    <div class="btnrow"><label class="f inline">The same usual miss for every club<input id="bag-side-all" type="text" autocomplete="off" autocapitalize="characters" placeholder="8 R" aria-label="usual miss for every club"></label><button type="button" class="btn ghost sm" data-act="sideAll">Set</button></div>
    <div class="chips"><span class="lbl">Add a club</span>${CLUBS.filter(c => !st.bag.some(b => b.id === c.id)).map(c => `<button type="button" class="chip" data-act="addClub" data-v="${c.id}">+ ${esc(c.name)}</button>`).join('')}<button type="button" class="chip" data-act="addClub" data-v="">+ Custom club</button></div>
    <p class="sub">The shot pad shows the clubs in your bag, so keep it to the ones you carry. A club from this list comes with starting distances for you to replace.</p>
    <p class="sub">"From your rounds" turns the average distance your logged approach shots finish from the hole into a ± figure, once a club has 3 or more shots. Lay-ups, from further out than the club reaches, are left out.</p></section>${gpsClubCard()}
    <section class="card"><h2 class="h2">Rules</h2><div class="frow"><label class="f">Around the green starts inside, yds<input id="set-arg" type="text" inputmode="numeric" data-ch="setNum" data-k="argYards" value="${esc(st.argYards)}"></label>
    <label class="f">Tiger 5 scoring-club distance, yds<input id="set-wedge" type="text" inputmode="numeric" data-ch="setNum" data-k="wedgeYards" value="${esc(st.wedgeYards)}"></label></div>
    <p class="sub">Shots from the tee on par 4s and 5s count as off the tee. Shots inside the first distance that are not on the green count as around the green. Everything else off the green, par-3 tee shots included, is approach.</p></section>
    <section class="card" id="bkCard"><h2 class="h2">Backup</h2><p class="sub">Save a backup file and keep it somewhere safe. Load one to bring rounds over from another device: they are added to what is here. You can also copy everything as text, and paste a backup into the box.</p>${backupFacts()}
    <textarea id="backup" data-in="backup" placeholder="Paste a backup here to load it">${esc(S.ui.backup)}</textarea>
    ${S.ui.confirm === 'restore' ? restoreChoice() : ''}
    <div class="btnrow"><button class="btn sm" data-act="copyBackup">Copy my data</button>${S.ui.confirm === 'restore' ? '' : `<button class="btn sm ghost" data-act="ask" data-v="restore">Load the pasted text</button>`}<span class="sub" id="backupMsg"></span></div>
    ${S.sync.state === 'local' && !(window.claude && typeof window.claude.use === 'function') ? `<div class="btnrow"><button class="btn sm ghost" data-act="saveBackupFile">Save a backup file</button><label class="f inline">Load a backup file<input type="file" id="bk-file" accept=".json,.txt,application/json,text/plain" data-ch="backupFile"></label></div>` : ''}</section>`;
  return h;
}

/* ---------- loading a backup: add it to what is on this device, or put it in its place ---------- */
/** Read a backup. Throws when it is not one, before anything on the device has been touched. */
function readBackup(txt) {
  const j = JSON.parse(txt); if (!j || j.app !== 'stroke-ledger') throw new Error('x');
  const c = normCourses(j.courses); datePlans(c.list); return { settings:normSettings(j.settings), courses:c, rounds:normRounds(j.rounds) };
}
const roundSig = r => JSON.stringify(canonV([r.date, r.segs, r.holes, r.notes || '']));
const planEmpty = p => !p || !(p.club || p.aim || p.avoid || p.notes || p.ag);
/** What a backup knows about the courses on this device that is missing here, or was changed later there. Each comes with the change itself, so that what is announced and what is done cannot differ.
    up is when a plan or a map was last edited by hand. Plans and maps from before December 2026 carry none, and never win over one that is here. */
function courseNews(b) {
  const o = { plans:0, maps:0, lines:0, tees:0, nums:0, other:0, card:[], act:[] }, drawn = g => (g && g.hu) || 0, PL = ['club', 'aim', 'avoid', 'notes', 'ag'], later = (y, x) => ((y && y.up) || 0) > ((x && x.up) || 0), has = g => !!g && !!(g.t || (g.g || []).length), hz = g => ((g && g.h) || []).length;
  const differ = (y, x, ks) => ks.some(k => JSON.stringify(y[k] || '') !== JSON.stringify(x[k] || ''));
  b.courses.list.forEach(c => {
    const m = courseById(c.id); if (!m) return;
    if (MAPS && SLMap.ok(c.loc) && !SLMap.ok(m.loc)) o.act.push(() => { m.loc = c.loc; });
    let other = m.name !== c.name;          // where both have a number the one here stays, and the course is named in card
    c.tees.forEach(t => {
      const k = m.tees.find(z => z.name === t.name); if (!k && t.yards.some(y => y > 0) && m.tees.some(z => JSON.stringify(z.yards) === JSON.stringify(t.yards))) return;          // the same tee under another name
      if (!k) { o.tees++; o.act.push(() => { m.tees.push(t); }); return; }
      t.yards.slice(0, m.holes.length).forEach((y, i) => { const v = +k.yards[i] || 0; if (!(y > 0) || v === y) return; if (v) other = true; else { o.nums++; o.act.push(() => { k.yards[i] = y; }); } });
    });
    m.holes.forEach((x, i) => { const y = c.holes[i]; if (!y) return; if (x.par !== y.par || (x.hcp && y.hcp && x.hcp !== y.hcp)) other = true; if (!x.hcp && y.hcp) { o.nums++; o.act.push(() => { x.hcp = y.hcp; }); } });
    if (other) o.card.push(m.name);
    m.holes.forEach((x, i) => {
      const y = c.holes[i]; if (!y) return; const gx = x.geo, gy = y.geo;
      // a hole he mapped himself on the other device goes before the pins that come with the app
      // tee and green go by when they were changed last (up), the hazards by when they were drawn last (hu): a pin moved later there does not take away what was drawn later here
      if (has(gy)) {
        const mine = has(gx) && drawn(gx) > drawn(gy), more = drawn(gx) === 1 ? objs(gx.h).filter(z => !objs(gy.h).some(q => q.k === z.k)) : [];          // more: drawn here before there were dates, and of a kind the file does not have. Whether it was taken off there or never known there cannot be told: it stays
        const h = more.length ? objs(gy.h).concat(more) : mine ? gx.h : gy.h, gz = mine || more.length ? Object.assign({}, gy, { h, u:1, hb:1 }, mine ? { hu:gx.hu } : {}) : gy;
        if (!has(gx) || ((later(gy, gx) || (gy.u && !gx.u)) && differ(gz, gx, ['t', 'g', 'h']))) { o.maps++; o.act.push(() => { x.geo = gz === gy ? gy : Object.assign(gz, { up:Date.now() }); }); }
        else if (differ(gz, gx, ['h']) && (drawn(gy) > drawn(gx) || (hz(gy) && !hz(gx) && drawn(gy) === drawn(gx)))) { o.lines++; o.act.push(() => { x.geo = Object.assign({}, gx, { h, hu:gy.hu, u:1, hb:1, up:Date.now() }); }); }          // his own: the map that comes with the app must not take the place of a hole he has drawn on
      }
      if (planEmpty(x.plan) ? !planEmpty(y.plan) && !later(x.plan, y.plan) : later(y.plan, x.plan) && differ(y.plan, x.plan, PL)) { o.plans++; o.act.push(() => { const own = (x.plan || {}).notes; x.plan = y.plan; if (own && !x.plan.notes) { x.plan.notes = own; x.plan.up = Date.now(); } }); }          // a plan cleared later there is cleared here too; notes written here are never lost
      else if (!planEmpty(y.plan) && !planEmpty(x.plan) && differ(y.plan, x.plan, PL)) o.other++;
    });
  });
  return o;
}
/** What loading a backup would do here, worked out before it is done. */
function backupPlan(b) {
  const o = { file:Object.values(b.rounds).filter(r => !r.example && hasPlay(r)), here:Object.values(S.rounds).filter(r => !r.example && hasPlay(r)), add:[], newer:[], swap:[], fuller:[], keep:0, same:0,
    courses:b.courses.list.filter(c => !courseById(c.id)), bag:(bagIsStandard() || !!S.settings.bagEstimated) && !bagIsStandard(b.settings.bag) && !b.settings.bagEstimated };
  const fin = r => r.holes.filter(h => h.done).length, onDay = (rs, d) => rs.filter(r => r.date === d).reduce((n, r) => n + fin(r), 0);          // finished holes, and those of one day
  o.file.forEach(r => {
    const m = S.rounds[r.id], t = m ? null : twinOf(r);
    if (t && isCardRound(t) && !isCardRound(r)) { o.add.push(r); o.swap.push(t.id); }          // the same round with its shots says more than its scorecard: it takes its place
    else if (t && onDay(o.here, r.date) >= fin(r)) o.same++;
    else if (!m) o.add.push(r); else if (roundSig(m) === roundSig(r)) o.same++; else if ((r.updatedAt || 0) > (m.updatedAt || 0) && fin(r) >= fin(m)) o.newer.push(r); else { o.keep++; if (fin(r) > fin(m)) o.fuller.push([m.date, fin(r), fin(m)]); }
  });
  o.news = courseNews(b); o.bags = !o.bag && !bagIsStandard(b.settings.bag) && JSON.stringify(b.settings.bag) !== JSON.stringify(normSettings({ bag:S.settings.bag }).bag);          // bags: the file has another bag than this device
  o.swap = o.swap.filter((id, i) => o.swap.indexOf(id) === i && onDay(o.add.filter(r => !isCardRound(r)), S.rounds[id].date) >= fin(S.rounds[id]));          // never a hole less: a scorecard goes only when what takes its place has all its holes
  return o;
}
function restoreChoice() {
  let b = null; try { b = readBackup(S.ui.backup); } catch (e) { return `<div class="note"><p class="err" role="alert">That is not a WEEK backup. Nothing was changed.</p><div class="btnrow"><button class="btn sm ghost" data-act="cancel">OK</button></div></div>`; }
  const o = backupPlan(b), lost = o.here.filter(r => !b.rounds[r.id]).length, n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`, ds = o.file.map(r => r.date).filter(Boolean).sort();
  const adds = [o.add.length && n(o.add.length, 'round'), o.courses.length && n(o.courses.length, 'course')].filter(Boolean);
  const w = o.news, brings = [w.plans && n(w.plans, 'hole plan'), w.maps && `the map of ${n(w.maps, 'hole')}`, w.lines && `the hazards drawn on ${n(w.lines, 'hole')}`, w.tees && n(w.tees, 'tee')].filter(Boolean);
  const will = [adds.length && `add ${adds.join(' and ')}`, brings.length && `bring ${brings.join(', ').replace(/, ([^,]*)$/, ' and $1')} that ${w.plans + w.maps + w.lines + w.tees === 1 ? 'is' : 'are'} missing or older here`, w.nums && `fill in ${n(w.nums, 'blank number')} on your scorecards`, o.swap.length && `put the shots of ${n(o.swap.length, 'round')} in place of the scorecard`, o.newer.length && `update ${n(o.newer.length, 'round')} with a later version`, o.bag && 'use the bag in the file, because yours is still the starting one'].filter(Boolean);
  return `<div class="note bknag" id="bkChoice"><p>The backup holds <b>${n(o.file.length, 'round')}</b>${ds.length ? ` (${dateLabel(ds[0])} to ${dateLabel(ds[ds.length - 1])})` : ''} and ${n(b.courses.list.length, 'course')}. This device has ${n(o.here.length, 'round')}.</p>
    <p><b>Add to what is here</b> will ${will.length ? will.join(', ') : `change nothing: ${o.keep ? `${o.keep === 1 ? 'one round is different, and the one here stays, because it was changed later or has more finished holes' : `${o.keep} rounds are different, and the ones here stay, because they were changed later or have more finished holes`}` : w.other ? 'nothing in it is newer than what is here' : 'everything in it is already here'}`}. ${o.fuller.map(f => `The round of ${dateLabel(f[0])} has ${n(f[1], 'finished hole')} in the file and ${f[2]} here. To take the one in the file, delete it here first. `).join('')}${w.other ? `${n(w.other, 'hole plan')} in the file ${w.other === 1 ? 'is' : 'are'} not the same as here: yours ${w.other === 1 ? 'stays' : 'stay'}. ` : ''}${o.swap.length ? 'No other round' : 'No round'} or course on this device is removed${o.bag ? '' : ', and your bag stays as it is'}.${w.card.length ? ` The scorecard of ${esc(w.card.join(', '))} is different in the file. The one here stays.` : ''}${o.bags ? ' The file holds a different bag. To take that one too, tap <b>Add, and use its bag</b>.' : ''}</p>
    <p><b>Replace everything</b> puts the backup in place of the courses, rounds, bag and settings on this device.${lost ? ` <b>${n(lost, 'round')} on this device ${lost === 1 ? 'is' : 'are'} not in the file and will be deleted for good.</b>` : ''}</p>
    <div class="btnrow"><button class="btn sm" data-act="mergeBackup">Add to what is here</button>${o.bags ? '<button class="btn sm ghost" data-act="mergeBackup" data-bag="1">Add, and use its bag</button>' : ''}<button class="btn sm ghost danger" data-act="restore">Replace everything</button><button class="btn sm ghost" data-act="cancel">Cancel</button></div></div>`;
}
/** Add a backup to this device. Rounds, plans and maps that are missing here come in; of one that is in both, the version changed last stays. The bag here stays, unless he asks for the one in the file. */
function mergeBackup(b, itsBag) {
  const o = backupPlan(b), rs = o.add.concat(o.newer); let ch = o.news.act.length > 0; o.swap.forEach(removeRound); if (itsBag && o.bags) o.bag = true;
  { const nm = Object.assign({}, b.settings.gone), was = S.settings.gone || {}, more = {}; b.settings.bag.forEach(k => { nm[k.id] = k.name; }); Object.keys(nm).forEach(id => { if (!club(id) && !was[id] && !CLUBS.some(x => x.id === id)) more[id] = nm[id]; }); if (Object.keys(more).length) { S.settings.gone = Object.assign({}, was, more); touchSettings(); } }          // the names of clubs this bag does not have
  rs.forEach(r => { S.rounds[r.id] = r; if (!practice) { delete S.tomb[r.id]; S.dirty.r[r.id] = true; } });
  o.news.act.forEach(f => f());
  o.courses.forEach(c => { S.courses.list.push(c); ch = true; });
  mergeGeo();
  if (o.bag) { S.settings.bag = b.settings.bag; S.settings.bagEstimated = false; touchSettings(); }
  if (ch) touchCourses(); else saveLocal();
  if (!practice) rs.forEach(r => pushRound(r.id));
  return o;
}

/* ---------- map, GPS and hole mapping ---------- */
const MAPS = typeof SLMap !== 'undefined';
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
const yds = n => String(Math.round(n));
const holeDef = h => { const c = courseById(h.cid); return c && c.holes[h.n - 1]; };
const geoOf = x => (MAPS && x && x.geo && SLMap.okPoly(x.geo.g)) ? x.geo : null;          // a hole is on the map once its green is outlined
const teeOf = (h, geo) => (h.tg && SLMap.ok(h.tg)) ? h.tg : (geo && SLMap.ok(geo.t) ? geo.t : null);
const pinOf = (h, geo) => (h.pin && SLMap.ok(h.pin)) ? h.pin : SLMap.centroid(geo.g);
const backTo = s => Object.assign({ lie:s.lie, d:s.d }, s.g ? { g:s.g } : {});          // the ball goes back to where a removed shot was hit from
/** Where the ball lies now, if the map knows: the last pin dropped, or the tee before the first shot. */
function spotOf(h, geo) { if (!h.shots.length) return teeOf(h, geo); const st = startPos(h); return st.g && SLMap.ok(st.g) ? st.g : null; }
/** A line of news about the map, wherever the golfer is looking: next to the button on the page, and in the bar at the bottom of the screen. */
const say = t => { [$('#markMsg') || $('#mapNote'), $('#dockMsg')].forEach(m => { if (m) m.textContent = t; }); tell(t); };
/** For VoiceOver: a line that is never drawn again, so what is written in it is read out. */
const tell = t => { let e = $('#live'); if (!e) { e = document.createElement('p'); e.id = 'live'; e.className = 'sr'; e.setAttribute('role', 'status'); document.body.appendChild(e); } if (t && e.textContent !== t) e.textContent = t; };
/** Write a piece of the page only when it says something new: a button that is replaced for nothing can lose the tap that was on it. */
const put = (el, html) => { if (el && el._was !== html) { el._was = html; el.innerHTML = html; } };
/** Courses that come with the app can bring their tee and green pins. A hole the golfer mapped is never overwritten: it only gets the outlines that ship with the app, once, when it has none (hb: it has had them, or he has edited the hole since). */
function mergeGeo() {
  const G = window.SL_GEO; if (!MAPS || !G || !G.courses) return;
  let ch = false;
  S.courses.list.forEach(c => {
    const b = G.courses[c.id]; if (!b) return;
    if (SLMap.ok(b.loc) && !SLMap.ok(c.loc)) { c.loc = b.loc; ch = true; }
    (b.holes || []).forEach((bg, i) => {
      const x = c.holes[i]; if (!x || !bg || !SLMap.okPoly(bg.g)) return;
      const bh = cleanHaz(bg.h);
      if (x.geo && x.geo.u) { if (bh.length && !x.geo.hb && !(x.geo.h || []).length && SLMap.okPoly(x.geo.g) && SLMap.dist(SLMap.centroid(x.geo.g), SLMap.centroid(bg.g)) < 25) { x.geo.h = bh; x.geo.hb = 1; ch = true; } return; }
      if (JSON.stringify(x.geo ? [x.geo.t, x.geo.g, x.geo.h || []] : null) !== JSON.stringify([bg.t || null, bg.g, bh])) { x.geo = Object.assign({ t:bg.t || null, g:bg.g }, bh.length ? { h:bh } : {}); ch = true; }
    });
  });
  if (ch) saveLocal();
}
/** The aim point and shot pattern for the shot about to be played. */
function aimState(r, hi, geo) {
  const a = S.ui.aim, h = r.holes[hi];
  if (hush(r)) return null;
  if (!a || !a.on || a.key !== `${r.id}:${hi}:${h.shots.length}` || h.done || !SLMap.ok(a.from)) return null;
  const x = holeDef(h), plan = (x && x.plan) || {}, pin = pinOf(h, geo), c = SLMap.centroid(geo.g), from = a.from, toPin = SLMap.dist(from, pin);
  const lie = h.shots.length ? startPos(h).lie : 'tee', teeShot = lie === 'tee' && h.par >= 4;
  const bag = S.settings.bag.filter(k => +k.carry > 0); if (!bag.length) return null;
  const reach = reachOf, haz = hazOf(geo);
  const auto = teeShot ? (bag.find(k => k.id === plan.club) || bag.slice().sort((p, q) => reach(q) - reach(p))[0]) : nearestClub(lie === 'tee' ? bag : offDeck(bag), toPin);
  const k = bag.find(q => q.id === a.club) || auto, mult = lie === 'rgh' ? 1.25 : lie === 'snd' ? 1.4 : lie === 'rec' ? 1.5 : 1;
  const inReach = reach(k) >= toPin - 12, b = base();
  const o = { from, green:geo.g, pin, haz, cost:priceOf(b), again:E.expected(lie, toPin, b), tag:b };
  let pt = SLMap.ok(a.pt) ? a.pt : null, res = null;
  if (inReach) {
    res = SLMap.bestAim(Object.assign(o, patternOf(k, toPin, mult)));
    if (!pt) pt = res.pt;
  } else {
    const d = Math.min(reach(k), Math.max(20, toPin - 20));
    if (haz.length) res = SLMap.bestLine(Object.assign(o, { d }, patternOf(k, d, mult)));          // with outlines drawn, a shot that cannot reach the green has a best line too
    if (!pt) pt = (teeShot && SLMap.ok(plan.ag) && (!plan.club || plan.club === k.id)) ? plan.ag : res ? res.pt : SLMap.r6(SLMap.dest(from, SLMap.bearing(from, c), d));
  }
  const { sx, sy, side } = patternOf(k, SLMap.dist(from, pt), mult), at = res ? res.score(pt) : null;
  return { from, pt, sx, sy, side, club:k, auto, lie, teeShot, inReach, d:SLMap.dist(from, pt), left:SLMap.dist(pt, pin), toPin, res, at, isBest: !!res && SLMap.dist(pt, res.pt) < 1.5, moved: SLMap.ok(a.pt) };
}
function aimBar(a) {
  const bag = S.settings.bag.filter(k => +k.carry > 0);
  let t = `<b>${esc(a.club.name)}</b> aimed ${yds(a.d)} yds away, leaving ${yds(a.left)} to the flag.`;
  const risk = a.at ? riskText(a.at.p) : '';
  if (risk) t += ` ${risk.charAt(0).toUpperCase() + risk.slice(1)}.`;
  if (a.res && a.at && a.inReach) t += ` ${num(100 * a.at.green, 0)}% of your shots finish on the green from this aim${a.isBest ? '' : `, against ${num(100 * a.res.green, 0)}% at the best spot`}.${a.isBest && a.res.pin.v - a.res.v > 0.004 ? ` It saves ${(a.res.pin.v - a.res.v).toFixed(2)} strokes a shot over aiming at the flag.` : ''}`;
  else t += ` Pattern: ± ${num(a.sx, 0)} yds left-right, ± ${num(a.sy, 0)} long-short${Math.abs(a.side) >= 0.5 ? `, sitting ${yds(Math.abs(a.side))} ${a.side > 0 ? 'right' : 'left'} of the aim` : ''}.`;
  return `<div class="aimbar"><p class="reco">${t}</p>
    <div class="btnrow"><label class="f inline">Club<select id="aim-club" data-ch="aimClub">${bag.map(k => opt(k.id, k.name + (k.id === a.auto.id ? ' (suggested)' : ''), a.club.id)).join('')}</select></label>
    ${a.moved ? `<button type="button" class="btn ghost sm" data-act="aimBest">${a.inReach ? 'Best spot' : 'Reset aim'}</button>` : ''}${a.teeShot ? `<button type="button" class="btn ghost sm" data-act="aimSave">${planEmpty((holeDef(curHole()) || {}).plan) ? "Save as this hole's plan" : 'Save over the plan'}</button>` : ''}</div>
    <p class="sub" id="mapNote">Drag the cross, or tap the photo, to move the aim. Solid ring: about 2 shots in 3 finish inside it. Dashed ring: 19 in 20. Turn Aim off to mark the ball.</p></div>`;
}
/** One entry per hole: a tap on the photo measures to that spot. Nothing is saved. */
const measOf = (r, hi) => S.ui.meas && S.ui.meas.key === `${r.id}:${hi}` ? S.ui.meas : null;
function playModel(r, hi) {
  const h = r.holes[hi], x = holeDef(h), geo = geoOf(x); if (!geo) return null;
  const tee = teeOf(h, geo), pin = pinOf(h, geo), p = S.ui.pad, a = aimState(r, hi, geo), good = q => q && SLMap.ok(q) ? q : null;
  // The ball's journey: tee, then where each shot finished. A putt nobody marked is skipped, so the line still runs to the flag.
  const quick = quickOn(r, h), meas = quick && measOf(r, hi);
  const pts = [tee], lab = [0], add = (q, lie, n) => { q = good(q); if (q || lie !== 'grn') { pts.push(q); lab.push(n); } };
  h.shots.forEach((s, i) => { if (i) add(s.g, s.lie, i); });
  if (h.done) { pts.push(pin); lab.push(0); } else if (h.shots.length && h.next) add(h.next.g, h.next.lie, h.shots.length);
  const dots = pts.map((q, k) => q && lab[k] > 0 ? [q, lab[k]] : null).filter(Boolean);
  return { key:`play:${r.id}:${hi}:${h.shots.length}:${h.done ? 1 : 0}`, mode:'play', fit: h.shots.length && !h.done ? 'shot' : 'hole', lift:true, ballDrag:!h.done, tee, teeDrag:!h.done, green:geo.g, flag:pin, flagDrag:!h.done, path:pts, dots,
    ball: quick ? meas && good(meas.ll) : !h.done && p && good(p.g), from: h.done ? null : spotOf(h, geo), haz: hazOf(geo), aim: a ? { from:a.from, pt:a.pt, sx:a.sx, sy:a.sy, side:a.side } : null, planAim: !h.shots.length && x.plan ? good(x.plan.ag) : null, center: tee || pin,
    ahead: [1, 2].map(k => r.holes[hi + k] && geoOf(holeDef(r.holes[hi + k]))).filter(q => q && SLMap.ok(q.t)).map(q => ({ t:q.t, g:q.g })) };          // the photo of the holes to come is fetched while this one is played
}
function mapPanel(r, hi) {
  if (!MAPS) return '';
  const h = r.holes[hi], geo = geoOf(holeDef(h));
  if (!geo) return `<div class="note maphint"><span>Hole ${h.n} is not on the map yet. Mark its tee and green once to get distances and shot pins.</span><button type="button" class="btn ghost sm" data-act="mapEd" data-cid="${esc(h.cid)}" data-n="${h.n}" data-back="1">Map this hole</button></div>`;
  const a = aimState(r, hi, geo);
  return `<div class="fcb" id="fcb"></div><p class="sub" id="hazLine" hidden></p><div class="mapwrap"><div class="mapslot" id="mapSlot"></div>
    <div class="maptools"><button type="button" data-act="mapView" data-v="hole">Hole</button><button type="button" data-act="mapView" data-v="green">Green</button><button type="button" data-act="mapView" data-v="me">Me</button>${h.done || hush(r) ? '' : `<button type="button" class="aimb" data-act="aimToggle" aria-pressed="${!!a}">Aim</button>`}${quickOn(r, h) && !h.done ? '<button type="button" class="logb" data-act="qGo">Log</button>' : ''}<div class="gpsbar" id="gpsBar"></div></div></div>${a ? aimBar(a) : quickOn(r, h) && !h.done ? `<p class="note" id="measMsg" hidden></p><p class="sub" id="mapNote">Tap the photo to measure to any spot. Tees moved today? Tap the T, then drag it.</p>${h.tg ? '<div class="btnrow"><button type="button" class="btn ghost sm" data-act="resetTee">Reset the tee</button></div>' : ''}` : ''}`;
}
/** What lies ahead between here and the green, nearest first: "Water right 118 to 171" is how far to reach it, and to be past all of it. */
function hazAhead(from, geo) {
  const c = SLMap.centroid(geo.g), th = SLMap.bearing(from, c) * Math.PI / 180, co = Math.cos(th), si = Math.sin(th), past = SLMap.dist(from, c) + 25;
  const flat = p => { const v = SLMap.toXY(from, p); return [v[0] * co - v[1] * si, v[0] * si + v[1] * co]; };          // yards right of the line to the green, and yards ahead
  const at = (a, b, x, y) => { const t = x / (x - y); return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; };
  const cut = (S, f) => S.map(([a, b]) => { const x = f(a), y = f(b); return x < 0 && y < 0 ? null : x >= 0 && y >= 0 ? [a, b] : x >= 0 ? [a, at(a, b, x, y)] : [at(a, b, x, y), b]; }).filter(Boolean);          // the edges, or what is left of them, on one side of a line
  const reach = S => ({ near: Math.min(...S.map(([a, b]) => { const d = [b[0] - a[0], b[1] - a[1]], L = d[0] * d[0] + d[1] * d[1], t = L ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / L)) : 0; return Math.hypot(a[0] + t * d[0], a[1] + t * d[1]); })), far: Math.max(...S.flat().map(q => Math.hypot(q[0], q[1]))) });
  return hazOf(geo).filter(z => z.k !== 'f').flatMap(z => {
    const P = (z.ln || z.p).map(flat), all = P.map((a, i) => [a, P[(i + 1) % P.length]]).slice(0, z.ln ? -1 : undefined), S = cut(all, q => q[1] - 2), out = []; if (!S.length) return out;          // only what is still ahead. A boundary is measured to the line, not to the ground shaded beyond it
    if (SLMap.inPoly(from, z.p)) return [{ z, side:'around you', s:{ near:0, far:reach(S).far } }];          // drawn with a thumb and read by a GPS a few yards off: an edge you stand on is not gone
    let v = all.filter(([a, b]) => (a[0] < 0) !== (b[0] < 0)).map(([a, b]) => at(a, b, a[0], b[0])[1]).filter(y => y > 0);          // where the line to the green crosses it
    if (!v.length) { v = cut(cut(S, q => q[0] + 5), q => 5 - q[0]).flat().map(q => q[1]); if (v.length && Math.min(...v) < 15) v = []; }          // within 5 yards of the line counts too, unless it runs beside the golfer
    const on = v.length ? Math.min(...v) : Infinity; if (on < past) out.push({ z, side:'on your line', s:{ near:on, far:Math.max(...v) } });
    [['left', -1], ['right', 1]].forEach(([side, k]) => {          // one outline can run beside the hole and turn across it further on: the part beside you is told as well when it comes clearly sooner
      const T = cut(S, q => k * q[0]); if (!T.length) return; const s = reach(T);
      if (s.near < past && Math.min(...T.flat().map(q => Math.abs(q[0]))) < 90 && !(on < past && s.near > on - 25)) out.push({ z, side, s });
    });
    return out;
  }).sort((a, b) => a.s.near - b.s.near).filter((q, i, l) => q.z.k !== 's' || l.filter((x, j) => x.z.k !== 's' || j < i).length < 4).slice(0, 4).map(q => `${q.z.k === 'o' ? 'OB' : HZN[q.z.k]} ${q.side === 'on your line' ? 'ahead' : q.side} ${yds(q.s.near)}${q.s.far - q.s.near < 1 ? '+' : '–' + yds(q.s.far)}`).join(' · ');
}
/** The numbers that move as you walk: written straight into the page on every GPS fix, without redrawing the screen. */
function liveMap() {
  const bar = $('#gpsBar'), g = MAPS && SLMap.gps; if (!bar || !g) return;
  const fx = SLMap.fresh();
  const tap = g.mode === 'tap', acc = fx ? `GPS<b>± ${yds(fx.acc * SLMap.YD)} yd</b>` : '';
  put(bar, !g.want ? `<button type="button" class="off" data-act="gpsOn">GPS off</button>` : g.err && !fx ? `<button type="button" class="bad" data-act="${tap ? 'gpsFix' : 'gpsOn'}" title="${esc(g.err)}">No GPS</button>`
    : tap ? `<button type="button" data-act="gpsFix" title="Battery saver: tap for a GPS position">${fx ? acc : 'Get GPS'}</button>` : fx ? `<span>${acc}</span>` : `<span>GPS<b>…</b></span>`);
  const box = $('#fcb'), r = curRound(), h = curHole(), geo = h && geoOf(holeDef(h)); if (!box || !geo) return;
  const c = SLMap.centroid(geo.g), near = fx && SLMap.dist(fx.ll, c) < 900, p = S.ui.pad;
  const mm = $('#measMsg'), ms = mm && measOf(r, S.ui.hole);
  if (mm) {
    const a = near ? fx.ll : teeOf(h, geo); if (mm.hidden !== !(ms && a)) mm.hidden = !(ms && a);
    if (ms && a) (t => { mm.textContent = t; const dm = $('#dockMsg'); if (dm && dm.textContent !== t) dm.textContent = t; })(`The pin is ${yds(SLMap.dist(a, ms.ll))} yards from ${near ? 'you' : 'the tee'} and ${yds(SLMap.dist(ms.ll, pinOf(h, geo)))} from ${h.pin ? 'the flag' : 'the middle of the green'}.`);
  }
  const from = near ? fx.ll : (!h.done && p && p.g) || (h.done ? null : spotOf(h, geo)), hl = $('#hazLine');
  if (hl) { const has = hazOf(geo).some(z => z.k !== 'f'), t = (from && hazAhead(from, geo)) || (has && !h.done ? 'Nothing drawn on this hole is ahead of you.' : ''); if (hl.textContent !== t) hl.textContent = t; if (hl.hidden !== !t) hl.hidden = !t; }          // the line stays while the hole has outlines: one that comes and goes moves everything under it
  const bare = !box.firstChild, fill = html => { put(box, html); const slot = $('#mapSlot'); if (slot && bare !== !box.firstChild) sizePhoto(slot); };          // the numbers come or go: the photo gives them the room at once
  if (!from) { fill(''); return; }
  // Just unlocked: until the GPS answers, the numbers are from the tee or the last ball. They go faint and say so, or a golfer at 150 reads the 378 of the tee.
  const age = near ? Math.floor((Date.now() - fx.t) / 10000) * 10 : 0, off = near ? fx.acc * SLMap.YD : 0, find = !near && !h.done && SLMap.finding();
  box.classList.toggle('wait', find || off > 25);
  const d = SLMap.fcb(from, geo.g), src = (near ? (age ? `from you, ${age} s ago` : off > 25 ? `from you, give or take ${yds(off)}` : 'from you') : (!h.done && p && p.g) ? 'from the pin' : h.shots.length ? 'from the ball' : 'from the tee') + (find ? '<b>finding you…</b>' : '');
  const cell = (l, v, cls) => `<span class="${cls || ''}"><i>${l}</i><b class="num">${v == null ? '–' : yds(v)}</b></span>`;
  fill(`<div class="nums">${d.inside ? `<span class="on"><b>On the green</b></span>` : cell('Front', d.f) + cell('Centre', d.c, 'c') + cell('Back', d.b)}${h.pin && !d.inside ? cell('Flag', SLMap.dist(from, pinOf(h, geo)), 'fl') : ''}</div><em>${src}</em>`);
}
/** The newest position, when the GPS did not get clearly better while it was waited for. */
const newest = fx => { const f = SLMap.gps.fix; return f && f.t > fx.t && f.acc <= fx.acc * 1.2 ? f : fx; };
const ageOf = fx => { const s = Math.round((Date.now() - fx.t) / 1000); return s >= 4 ? s : 0; };          // seconds, or 0 for a position that is as good as now
/** Battery saver: one position shows for a minute. The distances say how old it is, so a walk in between is not mistaken for standing still. */
function tapTick() { clearInterval(timers.fix); timers.fix = setInterval(() => { if (SLMap.gps.mode !== 'tap' || !SLMap.fresh()) clearInterval(timers.fix); liveMap(); }, 5000); }
/** Drop the pin for where the ball finished and fill in what the map can tell: the distance left, and whether it is on the green. soft: not confirmed by the GPS yet. */
/** The lie the outlines of the hole give a spot: sand, trees, fairway, or rough beside a drawn fairway. Nothing for water and out of bounds, where a ball is not played from, and nothing right beside the green, where it may be fringe. */
function lieAt(ll, geo) {
  const hz = hazOf(geo), on = k => hz.some(z => z.k === k && SLMap.inPoly(ll, z.p));
  if (on('w') || on('o')) return ''; if (on('s')) return 'snd'; if (on('f')) return 'fwy'; if (on('t')) return 'rec';
  return hz.some(z => z.k === 'f') && SLMap.span(ll, geo.g).near > 8 ? 'rgh' : '';
}
function setBall(ll, soft, gps) {
  const r = curRound(), h = curHole(); if (!r || !h || h.done) return;
  const geo = geoOf(holeDef(h)), p = padFor(r, S.ui.hole); if (!geo) return;
  p.g = ll; p.err = ''; p.soft = soft ? 1 : 0; p.gps = gps ? 1 : 0; p.gt = Date.now(); if (!gps) delete p.askH;
  const d = SLMap.dist(ll, pinOf(h, geo));
  if (p.lieOwn ? p.lie === 'grn' : SLMap.inPoly(ll, geo.g)) { p.lie = 'grn'; p.d = ''; p.gft = Math.max(1, Math.round(d * 3)); }          // the lie the golfer tapped is his word: a position a few yards off never changes it
  else { const z = p.lieOwn ? '' : lieAt(ll, geo); if (z) p.lie = z; else if (p.lie === 'grn' || p.lieA) p.lie = 'fwy'; p.lieA = z ? 1 : 0; p.d = String(Math.max(1, Math.round(d))); p.gft = 0; }
  if (gps || (h.shots.length && SLMap.fresh())) guessClub(r, h, p);          // a tap on the photo without a GPS position does not say that the ball has been hit, and on the tee he may stand far from the T: the club is then filled in when the shot is saved
  render(); const box = $('#pad-d'); if (box && box === document.activeElement) box.select();          // the cursor was in the box: what is typed next takes the place of this number
}
/** The phone goes away while a pin is still being checked. Waiting on would mark the place where it wakes up, so the position it had is taken, and the app says how old it was. */
function markNow() {
  const job = S.ui.mark, p = S.ui.pad, h = curHole(); if (!job) return; S.ui.mark = null; if (!p || !h || p.key !== job.key) return; if (!p.soft) { render(); return; }
  const old = Math.round((Date.now() - (SLMap.gps.fix || { t:Date.now() }).t) / 1000), n = h.shots.length; p.soft = 0; if (job.then) SUB[job.then](); else render(); const saved = h.shots.length > n;
  const t = `${saved ? 'Saved' : 'Marked'} with a GPS position ${old} seconds old. If you had walked since, ${saved ? 'undo the shot' : 'remove the pin'} and mark the ball again.`; say(t); return t;
}
/** Today's tee for this hole, in this round only: where the drive is measured from. On a par 3 it also sets what the hole plays. */
function setTee(r, h, geo, ll) {
  h.tg = ll;
  const a = S.ui.aim; if (a && a.on && a.src === 'spot' && !h.shots.length) { a.from = ll; a.pt = null; }
  if (h.shots.length) return `Tee moved for this round. Shot 1 still counts from ${dist(h.shots[0].d)} yards: to change that, tap it in the list.`;
  const y = h.par === 3 ? Math.round(SLMap.dist(ll, pinOf(h, geo))) : playsFrom(r, h, geo, ll);
  if (y) { h.ty = y; if (!quickOn(r, h)) { const p = padFor(r, S.ui.hole); p.d0 = String(y); delete p.d0t; resuggest(h, p); } return `Tee moved for this round. The hole now plays ${y} yards.`; }
  return quickOn(r, h) ? `Tee moved for this round. The score still counts from ${h.ty || h.yards} yards.` : 'Tee moved for this round. If the hole plays longer or shorter today, change Hole plays below.';
}
/** What a par 4 or 5 plays from today's tee: the card's yards, less what the tee moved towards the green. Only when the hole's tee pin stands on the tee this round is played from. */
function playsFrom(r, h, geo, ll) {
  const c = courseById(h.cid); if (!c || !(+h.yards > 0) || !SLMap.ok(geo.t)) return 0;
  const cen = SLMap.centroid(geo.g), was = SLMap.dist(geo.t, cen), y = Math.round(pinYards(c, h.n, was) - (was - SLMap.dist(ll, cen)));
  return y >= 100 && Math.abs(y - h.yards) <= 150 ? y : 0;
}
/** The card's yards of the tee box this hole's pin stands on. The pins of a course fit one of its tees best: a straight line can be shorter than the card, never longer. */
function pinYards(c, n, was) {
  const miss = t => c.holes.reduce((s, x, i) => { const g = geoOf(x), y = +t.yards[i] || 0, d = g && SLMap.ok(g.t) ? SLMap.dist(g.t, SLMap.centroid(g.g)) : 0; return d && y ? s + (y >= d - 10 ? Math.abs(y - d) : 3 * (d - y)) : s; }, 0);
  const ts = c.tees.filter(t => +t.yards[n - 1] > 0).sort((a, b) => miss(a) - miss(b)); if (!ts.length) return 0;
  const y = +ts[0].yards[n - 1]; if (y >= was - 10) return y; const k = ts.find(t => Math.abs(t.yards[n - 1] - was) <= 10); return k ? +k.yards[n - 1] : 0;          // this one pin may stand on another box than the rest
}
const PLAY_H = {
  teeMove: ll => {
    const r = curRound(), h = curHole(), geo = h && geoOf(holeDef(h)); if (!geo || h.done) { render(); return; }
    const d = SLMap.dist(ll, SLMap.centroid(geo.g));
    if (d < 40 || d > 800) { render(); say('The tee has to stay on this hole, off the green.'); return; }
    const note = setTee(r, h, geo, ll); touchRound(S.ui.roundId); render(); say(note);
  },
  tap: ll => { const r = curRound(), h = curHole(); if (!r || !h || h.done) return; const a = S.ui.aim; if (a && a.on && a.key === `${r.id}:${S.ui.hole}:${h.shots.length}`) { a.pt = ll; render(); } else if (quickOn(r, h)) PLAY_H.ballMove(ll); else if (S.ui.pad && S.ui.pad.g && S.ui.pad.gps && !S.ui.pad.soft) say('The ball is marked by GPS. To move it, tap its pin and then drag it, or tap Remove pin.'); else { S.ui.mark = null; setBall(ll); } },          // a stray touch does not move it
  ballMove: ll => { const r = curRound(), h = curHole(); if (r && h && quickOn(r, h)) { S.ui.meas = { key:`${r.id}:${S.ui.hole}`, ll }; render(); } else { const own = S.ui.pad && S.ui.pad.gps; S.ui.mark = null; setBall(ll, 0, own); } },
  aimMove: ll => { if (S.ui.aim) { S.ui.aim.pt = ll; render(); } },
  flagMove: ll => {
    const h = curHole(), geo = h && geoOf(holeDef(h)); if (!geo) return;
    if (SLMap.dist(ll, SLMap.centroid(geo.g)) > 45) { render(); say('The flag has to stay on the green.'); return; }
    const was = pinOf(h, geo), own = h.shots.slice(1).concat(h.shots.length && h.next ? [h.next] : []).filter(x => x.lie !== 'grn' && x.lie !== 'tee' && SLMap.ok(x.g) && Math.round(SLMap.dist(x.g, was)) === +x.d); h.pin = ll;
    own.forEach(x => { x.d = Math.max(1, Math.round(SLMap.dist(x.g, ll))); }); if (own.includes(h.next)) { const p = S.ui.pad; if (p && p.cAuto && !p.own) { p.c = suggestClub(curRound(), h, startPos(h), p.d0, p.after); p.cAuto = !!p.c; } }          // the ball was measured to the old flag: it is measured again. A number that was typed stays
    if (quickOn(curRound(), h)) { if (h.par === 3 && h.tg) h.ty = Math.round(SLMap.dist(h.tg, ll)); }
    else if (!h.shots.length && h.par === 3 && h.tg) { const p = padFor(curRound(), S.ui.hole); p.d0 = yds(SLMap.dist(h.tg, ll)); h.ty = +p.d0; resuggest(h, p); }          // a par 3 with today's tee marked plays tee to flag
    touchRound(S.ui.roundId);
    const p = S.ui.pad; if (p && p.g) setBall(p.g, 0, p.gps); else render();
  },
  note: t => { if (t) say(t); else render(); }
};
function editHole() { const ed = S.ui.mapEd, c = ed && courseById(ed.cid); return c && c.holes[ed.n - 1] ? { ed, c, x:c.holes[ed.n - 1] } : null; }
function editModel() {
  const e = editHole(); if (!e) return null;
  const { ed, c, x } = e, geo = x.geo || {}, prev = geoOf(c.holes[ed.n - 2]), any = c.holes.map(geoOf).find(Boolean), built = (window.SL_GEO && window.SL_GEO.courses && window.SL_GEO.courses[c.id]) || {};
  const center = (SLMap.ok(geo.t) && geo.t) || (prev && SLMap.centroid(prev.g)) || (any && SLMap.centroid(any.g)) || (SLMap.ok(c.loc) && c.loc) || (SLMap.ok(built.loc) && built.loc) || null;
  return { key:`edit:${c.id}:${ed.n}`, mode:'edit', tee: SLMap.ok(geo.t) ? geo.t : null, green: (geo.g || []).filter(SLMap.ok), haz: geo.h || [], hz: ed.tool === 'haz' ? (ed.hz == null ? null : ed.hz) : undefined, center, centerZoom: prev ? 17.4 : 16.2 };
}
function editChange(fn) {
  const e = editHole(); if (!e) return;
  const geo = e.x.geo = Object.assign({ t:null, g:[] }, e.x.geo || {}), h0 = JSON.stringify(hazOf(geo)); geo.g = geo.g || [];
  (e.ed.hist = e.ed.hist || []).push(JSON.stringify([geo.t, geo.g, geo.h || null, e.ed.hz == null ? null : e.ed.hz, geo.u || 0, geo.up || 0, geo.hu || 0])); if (e.ed.hist.length > 40) e.ed.hist.shift();
  fn(geo, e); geo.u = geo.hb = 1; geo.up = Date.now(); if (JSON.stringify(hazOf(geo)) !== h0) geo.hu = geo.up;          // up: when the hole was changed last. hu: when its hazards were
  if (!SLMap.ok(e.c.loc)) e.c.loc = geo.t || geo.g[0] || null;
  touchCourses(); render();
}
/** An outline left with fewer than three points is not one: it goes when the golfer moves on. */
function dropBits() {
  const e = editHole(), h = e && e.x.geo && e.x.geo.h; if (!h) return;
  const keep = h.filter(z => z && z.p && z.p.length >= 3); if (keep.length === h.length) return;
  if (keep.length) e.x.geo.h = keep; else delete e.x.geo.h; touchCourses();
}
/** A boundary: the golfer taps the line (ln), and the ground beyond it (p) is out of bounds. Everything that reads outlines reads p. */
const beyond = (z, geo, ln) => { z.ln = ln.map(SLMap.r6); z.p = SLMap.band(z.ln, geo.t, geo.g, z.fl); };
const EDIT_H = {
  tap: ll => { const e0 = editHole(); if (e0 && e0.ed.tool === 'haz' && e0.ed.hz == null) { say('Pick what you are outlining first: water, out of bounds, trees, sand or the fairway.'); return; } editChange((geo, e) => {
    if (e.ed.tool === 'haz') { const z = (geo.h || [])[e.ed.hz]; if (z && z.ln) { if (z.ln.length < 30) beyond(z, geo, z.ln.concat([ll])); } else if (z && z.p.length < 60) z.p = z.p.concat([ll]); }
    else if (e.ed.tool === 'tee') { geo.t = ll; if (geo.g.length < 3) e.ed.tool = 'green'; }
    else if (geo.g.length < 24) geo.g = SLMap.ringSort(geo.g.concat([ll]));
  }); },
  teeMove: ll => editChange(geo => { geo.t = ll; }),
  vertMove: (i, ll) => editChange((geo, e) => { if (e.ed.tool === 'haz') { const z = (geo.h || [])[e.ed.hz]; if (z && z.ln) { if (z.ln[i]) beyond(z, geo, z.ln.map((q, n) => n === i ? ll : q)); } else if (z && z.p[i]) { z.p = z.p.slice(); z.p[i] = ll; } } else if (geo.g[i]) { geo.g[i] = ll; geo.g = SLMap.ringSort(geo.g); } })
};
function vMapEd() {
  const e = editHole(); if (!e) { S.ui.mapEd = null; return vCourses(); }
  const { ed, c, x } = e, geo = x.geo || {}, g = (geo.g || []).filter(SLMap.ok), tee = SLMap.ok(geo.t) ? geo.t : null, okG = g.length >= 3;
  const hz = geo.h || [], hazTool = ed.tool === 'haz', cur = hazTool && ed.hz != null ? hz[ed.hz] : null;
  const card = c.tees.find(t => t.name === c.defaultTee) || c.tees[0] || { yards:[] }, yd0 = +card.yards[ed.n - 1] || 0, done = c.holes.filter(geoOf).length;
  let facts = '';
  if (okG) {
    const P = g.map(q => SLMap.toXY(g[0], q)), th = tee ? SLMap.bearing(tee, SLMap.centroid(g)) * Math.PI / 180 : 0, co = Math.cos(th), si = Math.sin(th);
    const ax = P.map(q => q[0] * co - q[1] * si), ay = P.map(q => q[0] * si + q[1] * co);
    facts = `The green measures about ${yds(Math.max(...ay) - Math.min(...ay))} yds deep and ${yds(Math.max(...ax) - Math.min(...ax))} wide.`;
    if (tee) { const line = SLMap.dist(tee, SLMap.centroid(g)); facts += ` Tee to the middle of the green is ${yds(line)} yds in a straight line${yd0 ? `; the card says ${yd0}` : ''}.${yd0 && (line > yd0 * 1.12 || line < yd0 * 0.7) ? ' That is far from the card: check that both pins are on the right hole.' : ''}`; }
  }
  return `<div class="rhead"><button class="btn ghost sm" data-act="mapEdClose">‹ ${ed.back === 'plan' ? 'Game plan' : ed.back ? 'Back to the round' : 'Courses'}</button>
    <div class="rtitle"><b>${esc(c.name)}</b><span>${done} of ${c.holes.length} holes on the map</span></div></div>
    <section class="card"><div class="holehead"><h2>Hole ${ed.n}</h2><span class="meta">Par ${x.par}${yd0 ? ` · ${yd0} yds` : ''}</span>
      <span class="nav"><button class="btn ghost sm" data-act="mapEdHole" data-n="${ed.n - 1}" ${ed.n > 1 ? '' : 'disabled'} aria-label="Previous hole">‹</button><button class="btn ghost sm" data-act="mapEdHole" data-n="${ed.n + 1}" ${ed.n < c.holes.length ? '' : 'disabled'} aria-label="Next hole">›</button></span></div>
    <div class="btnrow"><span class="lbl">Tapping the photo sets</span>${seg('mapTool', ed.tool, [['tee', tee ? 'Tee ✓' : 'Tee'], ['green', okG ? `Green edge ✓` : `Green edge${g.length ? ` (${g.length})` : ''}`], ['haz', `Hazards${hz.length ? ` (${hz.length})` : ''}`]])}</div>
    ${hazTool ? `<div class="chips"><span class="lbl">New outline</span>${[['l', 'Boundary line']].concat(HZ.map(([k, l]) => [k, k === 'o' ? 'Out of bounds area' : l])).map(([k, l]) => `<button type="button" class="chip" data-act="hazNew" data-v="${k}"><span class="liedot z-h${k === 'l' ? 'o' : k}"></span>${l}</button>`).join('')}</div>
    ${hz.length ? `<div class="chips"><span class="lbl">On this hole</span>${hz.map((z, i) => `<button type="button" class="chip" data-act="hazPick" data-i="${i}" aria-pressed="${i === ed.hz}"><span class="liedot z-h${esc(z.k)}"></span>${z.ln ? 'Boundary line' : HZN[z.k] || ''} · ${(z.ln || z.p).length} point${(z.ln || z.p).length === 1 ? '' : 's'}</button>`).join('')}</div>` : ''}` : ''}
    <div class="mapwrap tall"><div class="mapslot" id="mapSlot"></div>
      <div class="maptools"><button type="button" data-act="mapView" data-v="hole">Hole</button>${okG ? '<button type="button" data-act="mapView" data-v="green">Green</button>' : ''}<button type="button" data-act="mapView" data-v="me">Me</button><div class="gpsbar" id="gpsBar"></div></div></div>
    <p class="sub" id="mapNote">${hazTool ? (cur && cur.ln ? (cur.ln.length < 2 ? 'Tap two or more spots along the boundary: the white stakes, the fence, the road. The ground beyond it is out of bounds.' : 'The shaded side is out of bounds. Tap again to follow a bend, or drag a dot. Shaded on the wrong side? Tap Other side.') : cur ? (cur.p.length < 3 ? `Tap around the edge of the ${cur.k === 'o' ? 'out of bounds area' : (HZN[cur.k] || '').toLowerCase()}, in order. Three points close it; more make it closer to the real shape.` : 'Drag any dot to adjust it, or tap to add the next point after the last one.') : 'Pick what to outline. Only what can cost you a stroke matters: the water, the boundary, the trees you find.') : ed.tool === 'tee' ? 'Find the hole on the photo, then tap its tee box. Drag the T to adjust.' : okG ? 'Drag any dot to adjust the outline, or tap to add a point.' : 'Zoom in on the green and tap around its edge: 6 to 10 points, in any order.'}</p>
    ${facts ? `<p class="note">${facts}</p>` : ''}
    <div class="btnrow">${(ed.hist || []).length ? `<button class="btn ghost sm" data-act="mapUndo">Undo</button>` : ''}${hazTool ? (cur ? `<button class="btn ghost sm" data-act="hazDone">Outline done</button>${cur.ln && cur.ln.length > 1 ? '<button class="btn ghost sm" data-act="hazFlip">Other side</button>' : ''}<button class="btn ghost sm danger" data-act="hazDel">Delete this outline</button>` : '') : g.length ? `<button class="btn ghost sm" data-act="mapClearGreen">Clear the green</button>` : ''}
      <button class="btn ghost sm" data-act="mapHere" data-v="tee">Tee is where I stand</button><button class="btn ghost sm" data-act="mapHere" data-v="green">Green is where I stand</button><span class="grow"></span>
      ${ed.n < c.holes.length ? `<button class="btn flag" data-act="mapEdHole" data-n="${ed.n + 1}">Next hole ›</button>` : `<button class="btn flag" data-act="mapEdClose">Done</button>`}</div>
    <p class="sub">On the course, the two "where I stand" buttons use GPS: one on the tee box, one in the middle of the green, which draws a rough circle you can tidy up at home.</p></section>`;
}
function liveEd() { const bar = $('#gpsBar'); if (bar && S.ui.mapEd) liveMap(); }
function mountMap() {
  if (!MAPS) return;
  const slot = $('#mapSlot'); if (!slot) { SLMap.hide(); return; }
  const ed = S.ui.view === 'courses' && S.ui.mapEd, gp = !ed && S.ui.view === 'courses' && S.ui.gp, r = curRound();
  const m = ed ? editModel() : gp ? planModel() : (r ? playModel(r, S.ui.hole) : null);
  if (!m) { SLMap.hide(); return; }
  if (!ed && !gp) { liveMap(); sizePhoto(slot); }          // the numbers first: they take room above the photo
  SLMap.show(slot, m, ed ? EDIT_H : gp ? PLAN_H : PLAY_H); if (!gp) liveMap();
}
/** On a phone the photo of the hole being played takes the room that is left between what stands above it and the bar at the bottom: the tee is never hidden behind the bar. */
function sizePhoto(slot) {
  const wrap = slot.parentNode, bar = $('#dock'), tabs = $('#tabs'); if (!bar || getComputedStyle(bar).position !== 'fixed') return;
  const top = wrap.getBoundingClientRect().top + window.scrollY, room = window.innerHeight - tabs.offsetHeight - 96 - top - 6;          // 96: the bar with one row of buttons
  wrap.style.height = `${Math.round(Math.max(156, Math.min(480, room)))}px`; wrap.style.height = `clamp(156px, calc(100svh - ${Math.round(tabs.offsetHeight + 102 + top)}px), 480px)`;          // svh: the height while Safari's bars show. It stays the same when they fold away, so the page does not move under the thumb. A phone that does not know it keeps the first line
}
if (MAPS) SLMap.onGps(() => liveMap());
const hintSeen = () => { try { return localStorage.getItem('strokeLedger.hint') === '1'; } catch (e) { return true; } };
/** How far a shot went, when the map knows both where it was hit from and where it finished. */
function hitText(h, i) {
  const geo = geoOf(holeDef(h)); if (!geo) return '';
  const s = h.shots[i], nx = h.shots[i + 1] || (!h.done && h.next) || null; if (s.lie === 'grn') return '';
  const a = i === 0 ? teeOf(h, geo) : s.g, b = nx ? nx.g : (h.done ? pinOf(h, geo) : null);
  if (!a || !b || !SLMap.ok(a) || !SLMap.ok(b)) return '';
  const d = SLMap.dist(a, b);
  return d >= 15 ? `${i === 0 && !h.tg ? 'about ' : ''}${yds(d)} yd shot` : '';
}
/** Club distances and shot patterns measured on the map. A shot counts when it was hit from the tee or the fairway, with a club,
    no penalty, from outside the around-the-green distance, and both where it was hit from and where it finished are pinned.
    The drive starts at the tee marked for that round, or at the hole's tee pin when that pin is within 10 yards of what the hole
    played that day (otherwise the pin may sit on another tee box). Off line is measured against the aim saved with the shot,
    else the hole plan's tee aim, else, on a straight hole (tee to green within 10 yards of the yardage), the line to the green.
    A shot from within reach of the green is measured against the flag, which also gives long and short. */
function measuredClubs() {
  if (!MAPS) return {};
  const o = opts(), raw = {}, add = (c, k, v) => { const m = raw[c] || (raw[c] = { d:[], lat:[], dep:[], td:[] }); m[k].push(v); };
  Object.values(S.rounds).forEach(r => {
    if (r.example || liveRound(r)) return;          // club distances worked out from the round being played are advice too: they join when it is over
    (r.holes || []).forEach(h => {
      const x = holeDef(h), geo = geoOf(x); if (!geo || !(h.shots || []).length) return;
      const pin = pinOf(h, geo), cen = SLMap.centroid(geo.g), plan = (x && x.plan) || {};
      h.shots.forEach((s, i) => {
        if (!s.c || s.u || s.p || (s.lie !== 'tee' && s.lie !== 'fwy') || (s.lie !== 'tee' && +s.d <= o.argYards)) return;
        const k = club(s.c); if (k && !(+k.carry > 0)) return;          // the putter
        const nx = h.shots[i + 1] || (!h.done && h.next) || null; if (!nx || nx.u || !SLMap.ok(nx.g)) return;
        let a = i === 0 ? teeOf(h, geo) : (SLMap.ok(s.g) ? s.g : null); if (!a) return;
        const straight = Math.abs(SLMap.dist(a, cen) - +s.d) <= 10;
        if (i === 0 && !h.tg && !straight) return;
        const b = nx.g, d = SLMap.dist(a, b); if (d < 20) return;
        const teeShot = i === 0 && h.par >= 4;
        add(s.c, 'd', d); if (teeShot) add(s.c, 'td', d);
        let tgt = SLMap.ok(s.a) ? s.a : null, atFlag = false;
        if (!tgt && teeShot && SLMap.ok(plan.ag) && (r.createdAt || 0) >= (plan.at || 0)) tgt = plan.ag;
        if (!tgt && teeShot && straight) tgt = cen;
        if (!tgt && !teeShot && SLMap.dist(a, pin) <= (k ? (+k.total || +k.carry) : 0) * 1.1 + 10) { tgt = pin; atFlag = true; }
        if (!tgt) return;
        const off = (SLMap.bearing(a, b) - SLMap.bearing(a, tgt)) * Math.PI / 180;
        add(s.c, 'lat', d * Math.sin(off));
        if (atFlag) add(s.c, 'dep', d * Math.cos(off) - SLMap.dist(a, tgt));
      });
    });
  });
  const med = xs => { const v = xs.slice().sort((p, q) => p - q), n = v.length; return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2; };
  const spread = xs => { const a = xs.reduce((t, v) => t + v, 0) / xs.length; return xs.length > 1 ? Math.sqrt(xs.reduce((t, v) => t + (v - a) ** 2, 0) / (xs.length - 1)) : Math.abs(xs[0]); };          // around their own average
  const rms = xs => Math.sqrt(xs.reduce((t, v) => t + v * v, 0) / xs.length);
  const out = {};
  for (const c in raw) {
    const m = raw[c], md = med(m.d), full = m.d.filter(v => v >= 0.8 * md);           // a mishit well short of the usual distance does not set it
    const tf = m.td.filter(v => v >= 0.8 * md), tm = tf.length ? med(tf) : 0, dep = m.dep.concat(tf.map(v => v - tm));
    out[c] = { n: m.d.length, nFull: full.length, typ: med(full), lo: Math.min(...m.d), hi: Math.max(...m.d),
      nLat: m.lat.length, lat: m.lat.length ? rms(m.lat) : null, sd: m.lat.length ? spread(m.lat) : null, bias: m.lat.length ? m.lat.reduce((t, v) => t + v, 0) / m.lat.length : null,
      nDep: dep.length, dep: dep.length ? rms(dep) : null };
  }
  return out;
}
const GPS_MIN = { d:3, pat:5, side:15 };          // shots needed before a measured number can replace the one in the bag
function gpsClubCard() {
  if (!MAPS) return '';
  const M = measuredClubs(), bag = S.settings.bag.filter(c => M[c.id]);
  let h = `<section class="card" id="gpsClubs"><h2 class="h2">Measured on the course</h2><p class="sub">Each club's distance and shot pattern from shots pinned on the map, by GPS or by tapping the photo. Distance is the total, roll included: GPS cannot see carry.</p>`;
  if (!bag.length) return h + `<p class="empty">No measured shots yet. On the course, tap Mark ball here at each ball. A shot from the tee or the fairway counts once both ends of it are pinned.</p></section>`;
  const side = v => v == null ? '–' : Math.abs(v) < 0.5 ? 'on line' : `${yds(Math.abs(v))} ${v > 0 ? 'right' : 'left'}`;
  h += tbl(['Club','Shots','Typical','Shortest–longest','± left-right','Average miss','± long-short'], bag.map(c => { const m = M[c.id];
    return [esc(c.name), m.n, m.nFull >= GPS_MIN.d ? `<b>${yds(m.typ)}</b>` : `${yds(m.typ)}<small> (needs ${GPS_MIN.d})</small>`, `${yds(m.lo)}–${yds(m.hi)}`,
      m.nLat ? `± ${yds(m.lat)}<small> (${m.nLat})</small>` : '–', side(m.bias), m.nDep ? `± ${yds(m.dep)}<small> (${m.nDep})</small>` : '–'];
  }));
  const ready = bag.filter(c => M[c.id].nFull >= GPS_MIN.d);
  if (ready.length) h += `<div class="chips"><span class="lbl">Use in bag</span>${ready.map(c => `<button type="button" class="chip" data-act="useGps" data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>` + (S.ui.bagSaid ? `<p class="note okn" role="status">${esc(S.ui.bagSaid)}</p>` : '');
  return h + `<p class="sub">Typical is the middle shot once mishits under 80% of it are left out. ± left-right is measured against the aim you set with Aim, the hole plan's tee aim, or on a straight hole the line to the green; shots hit from within reach of the green are measured against the flag, which also gives ± long-short. Shots with a penalty are left out, because where they finished is not on the map.</p>
    <p class="sub">Use in bag sets the club's total to Typical and moves its carry by the same share. The ± figures change only once they rest on ${GPS_MIN.pat} shots or more, and the usual miss once it rests on ${GPS_MIN.side} and is clearly to one side: from then on the ± left-right is the spread around that miss. Your bag numbers drive the suggested club, the Aim tools and the game plan; strokes gained does not use them.</p></section>`;
}
function markRow(h, p, n) {
  if (!geoOf(holeDef(h))) return '';
  return `<div class="markrow"><button class="btn flag" type="button" data-act="markBall">Mark ball here</button>${n ? '' : `<button class="btn ghost sm" type="button" data-act="markTee">Mark the tee here</button>${h.tg ? `<button class="btn ghost sm" type="button" data-act="resetTee">Reset the tee</button>` : ''}`}${p.g ? `<button class="btn ghost sm" type="button" data-act="clearBall">Remove pin</button>` : ''}</div>
    <p class="sub" id="markMsg">${p.g ? (p.lie === 'grn' ? `Pin dropped on the green${p.gft ? `, about ${p.gft} feet from the flag ${p.gps ? 'by GPS' : 'on the photo'}. Pace it off and type the feet below` : ''}.` : `Pin dropped ${esc(p.d)} yards from the flag. To adjust it, tap the pin and then drag it. Then pick the club and the lie.`) : 'At the ball, tap Mark ball here. Away from the course, tap the photo where the ball finished.'}</p>`;
}
function courseMapRow(c) {
  if (!MAPS) return '';
  const n = c.holes.filter(geoOf).length, all = n === c.holes.length;
  return `<div class="btnrow maprow"><span>${n ? `${n} of ${c.holes.length} holes on the map.` : 'Not on the map yet.'}</span><span class="grow"></span>${n ? `<button class="btn sm flag" data-act="gpOpen" data-n="1">Game plan</button>` : ''}<button class="btn sm ${all || n ? 'ghost' : 'flag'}" data-act="mapEd" data-cid="${esc(c.id)}">${all ? 'Edit the map' : n ? 'Keep mapping' : 'Map the holes'}</button></div>`;
}
function mapSetup() {
  if (!MAPS) return '';
  const g = SLMap.gps, fx = SLMap.fresh(), n = S.courses.list.reduce((t, c) => t + c.holes.filter(geoOf).length, 0);
  return `<section class="card"><h2 class="h2">Map and GPS</h2>
    <p class="sub">${SLMap.hasKey() ? 'Satellite photo: on.' : 'Satellite photo: off until the map key is added to the site. Pins and distances work without it.'} ${n} hole${n === 1 ? ' is' : 's are'} on the map. Add holes from Courses, or from a round.</p>
    <div class="btnrow"><span class="lbl">GPS</span>${seg('gpsSet', g.want ? '1' : '0', [['1','On'],['0','Off']])}<span class="sub">${!g.want ? 'Off. Shots can still be marked by tapping the photo.' : g.err && !fx ? esc(g.err) : fx ? `Working, good to about ${yds(fx.acc * SLMap.YD)} yards.` : g.mode === 'tap' ? 'On, in battery saver.' : 'On. It runs while a map is on screen.'}</span></div>
    <div class="btnrow"><span class="lbl">GPS updates</span>${seg('gpsMode', g.mode, [['live','Live'],['tap','Battery saver']])}<span class="sub" id="gpsModeNote">${g.mode === 'tap' ? 'The GPS wakes only when you tap Mark ball here, Me, or the GPS button on the photo. Distances from where you stand then show for a minute.' : 'The GPS follows you the whole time a map is on screen, so the distances change as you walk. This uses the most battery.'}</span></div>
    <p class="sub">If an iPhone never asks for your location: open Settings, Privacy &amp; Security, Location Services, Safari Websites. Choose While Using the App and turn on Precise Location.</p>
    <div class="btnrow"><button class="btn sm ghost" data-act="saveMapFile">Save the course map file</button><label class="f inline">Load a course map file<input type="file" id="map-file" accept=".json,.txt,application/json,text/plain" data-ch="mapFile"></label><span class="sub" id="mapFileMsg"></span></div>
    <p class="sub">The map file holds the tee and green pins of every hole you have mapped, and the hazards you have outlined. Send it to a friend and they load it here.</p></section>`;
}
function mapGuide() {
  if (!MAPS) return '';
  return `<section class="card"><h2 class="h2">The map</h2>
    <ol class="how"><li><b>Map a hole once.</b> In Courses, open a course and tap Map the holes. Tap the tee box, then tap 6 to 10 points around the edge of the green. Two minutes a hole.</li>
    <li><b>Read your distance.</b> In a round, the photo shows front, centre and back of the green from where you stand. Tap the flag, drag it to today's pin, and a fourth number appears. If the tees have moved, do the same with the T. Both changes last for that round only.</li>
    <li><b>Pick an aim, in a round that does not count for your handicap.</b> Tap Aim to draw your shot pattern for the club. Drag the cross until the rings sit clear of trouble. Inside reach of the green, the app starts you on the spot with the lowest expected score.</li>
    <li><b>Mark each shot.</b> Walk to the ball and tap Mark ball here. The distance left fills in by itself. Pick the club and the lie, then Save shot. On the green, type the feet.</li>
    <li><b>Entering a round afterwards?</b> Tap the photo where each shot finished instead.</li></ol>
    <p class="sub"><b>Plan before you play.</b> In Courses, open Game plan. On each hole the app tries your clubs from the tee, finds the aim with the lowest expected score for your shot pattern, and saves it as that hole's plan. Outline the water, the boundary and the trees first, in Edit the map under Hazards: without them it only knows the green. In a round the outlines show on the photo, with the yards to reach each one and to be past it.</p>
    <p class="sub"><b>Logging one entry per hole?</b> The photo and its distances work the same, and a tap on it measures to that spot. There is nothing to mark.</p>
    <p class="sub">GPS on a phone is good to about 5 yards in the open and worse under trees. Putts are too short for it, which is why the green asks for feet.</p>
    <p class="sub">Battery running low? Set GPS updates to Battery saver, at the bottom of the hole screen or in Setup: the GPS then wakes only when you tap Mark ball here, Me or the GPS button on the photo.</p></section>`;
}
/* ---------- files in and out: the share sheet on an iPhone, a download elsewhere ---------- */
async function saveFile(name, text, type) {
  const blob = new Blob([text], { type });
  if (IOS && navigator.canShare) {
    for (const ty of [type, 'text/plain']) {
      try { const f = new File([blob], name, { type:ty }); if (navigator.canShare({ files:[f] })) { await navigator.share({ files:[f] }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  return 'saved';
}
/* ---------- your bag: a new golfer starts with a standard bag and is asked once, before the first round, to make it their own ---------- */
const BAG_HINT = 'strokeLedger.bagHint';
const bagHintSeen = () => { try { return localStorage.getItem(BAG_HINT) === '1'; } catch (e) { return true; } };
/** True while the bag is still exactly the standard one a new golfer starts with. */
const bagIsStandard = (b = S.settings.bag) => { return b.length === DEF_BAG.length && b.every((c, i) => { const d = DEF_BAG[i]; return c.id === d.id && c.name === d.name && +c.carry === d.carry && +c.total === d.total && +c.lat === d.lat && +c.depth === d.depth; }); };
function bagNudge() {
  if (practice || bagHintSeen() || !(bagIsStandard() || S.settings.bagEstimated)) return '';
  const why = S.settings.bagEstimated ? 'Your bag still holds estimated distances.' : 'The app starts with a standard set of 14 clubs and typical distances.';
  return `<div class="note maphint bknag" id="bagNudge"><span><b>Set up your bag.</b> ${why} Put in the clubs you carry and how far you hit them, so the suggested club and the aim tools fit your game. It is saved on this device for every round, and you can change it whenever you like.</span><span class="btnrow"><button type="button" class="btn sm" data-act="bagSetup">Set up my bag</button><button type="button" class="btn ghost sm" data-act="bagKeep">Keep this bag</button></span></div>`;
}
/* ---------- backup reminders: the rounds live only on this device until a backup file is saved somewhere else ---------- */
const BK_AT = 'strokeLedger.backupAt';
const backupAt = () => { try { return +localStorage.getItem(BK_AT) || 0; } catch (e) { return 0; } };
const markBackedUp = () => { try { localStorage.setItem(BK_AT, String(Date.now())); } catch (e) { /* ignore */ } };
const localOnly = () => S.sync.state === 'local' && !(window.claude && typeof window.claude.use === 'function');
/** What has changed on this device since the last backup file: rounds with play in them, and course changes once a backup exists. */
function unsaved() {
  const t = backupAt(), rs = Object.values(S.rounds).filter(r => !r.example && hasPlay(r) && (r.updatedAt || 0) > t);
  const cs = t > 0 && (S.courses.updatedAt || 0) > t;
  return { t, rs, cs, any: rs.length > 0 || cs };
}
const ymd = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function agoText(t) { const n = Math.floor((Date.now() - t) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; }
function backupNag() {
  if (practice || !localOnly()) return '';
  if (S.ui.bkOk) return `<p class="note okn" role="status">${esc(S.ui.bkOk)}</p>`;
  const u = unsaved(); if (!u.any || S.ui.bkLater) return '';
  const what = u.t ? `Last backup file: ${agoText(u.t)}. Since then ${u.rs.length ? `${u.rs.length} round${u.rs.length > 1 ? 's have' : ' has'} changed${u.cs ? ' and so have your courses' : ''}` : 'your courses have changed'}.`
    : 'No backup file has been saved from this device yet, so your rounds exist only here.';
  return `<div class="note maphint bknag" id="bkNag"><span><b>Save a backup.</b> ${what}</span><span class="btnrow"><button type="button" class="btn sm" data-act="nagBackup">Save a backup file</button><button type="button" class="btn ghost sm" data-act="nagLater">Not now</button></span><span class="sub" id="nagMsg"></span></div>`;
}
const NOT_YET = 'Your rounds have not loaded, so a backup would not hold them. Tap Try again at the top first.', NEW_ONLY = ' It holds only what you entered since the app opened, not the rounds that did not load.';
const noneYet = () => unread && !Object.values(S.rounds).some(r => !r.example && hasPlay(r));          // rounds that did not load, and nothing logged since: a backup would be empty. What was logged since is not saved anywhere else, so that goes into a file
/** Save the backup file. On an iPhone this opens the share sheet: Save to Files or AirDrop puts the copy somewhere safe. */
async function doBackup(msg) {
  if (practice || noneYet()) { msg.textContent = practice ? 'Leave practice mode first, so the backup holds your real data.' : NOT_YET; return ''; }
  try {
    const r = await saveFile(`WEEK backup ${today()}.json`, backupText(), 'application/json');
    if (!unread && (r === 'saved' || r === 'shared')) { markBackedUp(); askPersist(); }
    msg.textContent = (r === 'saved' ? 'Backup file saved. Look in your Downloads folder.' : r === 'shared' ? 'Backup saved.' : '') + (unread && (r === 'saved' || r === 'shared') ? NEW_ONLY : '');
    return r;
  } catch (e) { msg.textContent = "Couldn't save a file here. Use Copy my data in Setup instead."; return ''; }
}
/** Ask the browser to keep this site's data even when the device runs short of space. Browsers decide by their own rules. */
let persistState = '';
async function askPersist() {
  try {
    const st = navigator.storage; if (!st || !st.persist) { persistState = 'na'; return persistState; }
    persistState = ((await st.persisted()) || (await st.persist())) ? 'yes' : 'no';
  } catch (e) { persistState = 'na'; }
  return persistState;
}
try { if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(v => { persistState = v ? 'yes' : 'no'; if (!v && STANDALONE) askPersist(); }, () => {}); } catch (e) { /* not offered */ }
/** The app's own files are put on the phone after its very first opening. Until they are there it does not open on a course without a signal, so the list of rounds says so. */
async function storedYet() {
  const sw = navigator.serviceWorker; if (!sw || sw.controller || !window.isSecureContext) return;
  const say = v => { if (S.ui.storing === v) return; S.ui.storing = v; if (S.ui.view === 'rounds' && !curRound()) calm().then(render); };
  const soon = setTimeout(() => say(1), 2500), late = setTimeout(() => say(2), 90000);          // on a good signal it is done before anyone would read this; some browsers never do it, and never say so
  try { await sw.ready; } catch (e) { return; }
  clearTimeout(soon); clearTimeout(late); say(0);
}
function backupFacts() {
  if (!localOnly()) return '';
  const t = backupAt();
  const st = persistState === 'yes' ? "This device has agreed to keep the app's data, so it will not clear it to make room. Deleting the app from the Home Screen still deletes it."
    : persistState === 'no' ? "This device may clear the app's data if it runs short of space. A backup file is the only copy that survives that." : '';
  return `<p class="sub" id="bkFacts">${t ? `Last backup file from this device: ${dateLabel(ymd(t))} (${agoText(t)}).` : 'No backup file saved from this device yet.'} ${st}</p>`;
}
const mapText = () => JSON.stringify({ app:'stroke-ledger-map', v:2, courses: S.courses.list.filter(c => c.holes.some(x => x.geo && (x.geo.t || (x.geo.g || []).length))).map(c => ({ id:c.id, name:c.name, loc:c.loc || null, holes:c.holes.map(x => x.geo ? Object.assign({ t:x.geo.t || null, g:x.geo.g || [] }, x.geo.u ? { u:1 } : {}, x.geo.up ? { up:x.geo.up } : {}, x.geo.hu ? { hu:x.geo.hu } : {}, hazOf(x.geo).length ? { h:hazOf(x.geo) } : {}) : null) })) });
const cleanHaz = h => objs(h).map(z => { const pts = (a, n) => (Array.isArray(a) ? a : []).filter(SLMap.ok).slice(0, n).map(SLMap.r6), ln = pts(z.ln, 30); return Object.assign({ k:String(z.k), p:pts(z.p, 62) }, ln.length > 1 ? { ln } : {}, z.fl ? { fl:1 } : {}); }).filter(SLMap.okHaz);
function loadMapText(txt) {
  const j = JSON.parse(txt); if (!j || j.app !== 'stroke-ledger-map' || !Array.isArray(j.courses)) throw new Error('x');
  let holes = 0, cs = 0, hz = 0, over = 0;
  j.courses.forEach(fc => {
    const c = courseById(fc.id) || S.courses.list.find(k => nk(k.name) === nk(fc.name || '')); if (!c) return;
    let n = 0;
    (fc.holes || []).forEach((g, i) => { const x = c.holes[i]; if (!x || !g) return; const t = SLMap.ok(g.t) ? SLMap.r6(g.t) : null, gg = (g.g || []).filter(SLMap.ok).map(SLMap.r6); if (!t && !gg.length) return;
      const b0 = (((window.SL_GEO || {}).courses || {})[c.id] || { holes:[] }).holes[i], theirs = j.v >= 2 ? !!g.u : !b0 || JSON.stringify([t, gg]) !== JSON.stringify([b0.t || null, b0.g]) || cleanHaz(g.h).length > cleanHaz(b0.h).length; if (!theirs && geoOf(x)) return;          // the pins that come with the app are here already, and never go over a hole the golfer mapped
      const h = cleanHaz(g.h), old = x.geo || {}, use = h.length ? h : old.h || [], t1 = t || (SLMap.ok(old.t) ? old.t : null), g1 = gg.length >= 3 || !(old.g || []).length ? gg : old.g; hz += h.length; n++;          // a file without outlines leaves the ones already drawn
      if (old.u && JSON.stringify([old.t || null, old.g || [], cleanHaz(old.h)]) === JSON.stringify([t1, g1, cleanHaz(use)])) return;          // the same here: it keeps its date, or it would win over a later one on another device
      if (old.u && geoOf(x)) over++; const at = nz(g.up) || Date.now(), hu = h.length ? nz(g.hu) || at : old.hu || 0; x.geo = Object.assign({ t:t1, g:g1, u:1, hb:1, up:at }, hu ? { hu } : {}, use.length ? { h:use } : {}); });
    if (n) { cs++; holes += n; if (SLMap.ok(fc.loc) && !SLMap.ok(c.loc)) c.loc = fc.loc; }
  });
  if (holes) touchCourses();
  return { holes, cs, hz, over };
}

/* ---------- when the device does not keep the data ---------- */
const badText = () => { try { return localStorage.getItem(LS_BAD) || ''; } catch (e) { return ''; } };
function saveTrouble() {
  if (S.ui.late) { const t = S.ui.late; S.ui.late = ''; return `<p class="note" id="lateNote" role="status">${esc(t)}</p>` + saveTrouble(); }
  let h = '';
  if (unread && !practice) h += `<div class="note maphint bknag" role="alert" id="unread"><span><b>Your rounds did not load.</b> They are on this device, but it did not hand them over when the app opened. Nothing you enter now is saved. Start without them clears them from this device for good.</span><span class="btnrow">${S.ui.confirm === 'unreadDrop' ? '<span>Clear them for good?</span><button type="button" class="btn sm ghost danger" data-act="unreadDrop">Clear</button><button type="button" class="btn sm ghost" data-act="cancel">Keep</button>' : '<button type="button" class="btn sm flag" data-act="newer">Try again</button><button type="button" class="btn ghost sm" data-act="ask" data-v="unreadDrop">Start without them</button>'}</span></div>`;
  if (S.ui.pracEnd && !practice) h += `<div class="note maphint" id="pracEnd"><span><b>Practice mode has ended,</b> because the app was closed. What you change now is saved.</span><button type="button" class="btn sm" data-act="pracOk">OK</button></div>`;
  if (notSaved && !practice) h += `<div class="note maphint bknag" role="alert" id="notSaved"><span><b>Not saved.</b> <span class="long">This device is not keeping the app's data: its storage is full or blocked. </span>What you enter now is lost when the app closes.<span class="long"> Save a backup file before you close it.</span></span><span class="btnrow"><button type="button" class="btn sm" data-act="rescueSave">Save a backup file</button></span><span class="sub" id="rescueMsg"></span></div>`;
  if (S.ui.view === 'rounds' && !curRound() && badText()) h += `<div class="note maphint bknag" role="alert" id="badData"><span><b>The data saved on this device could not be read.</b> The app started fresh and kept the unreadable copy. If you have a backup file, load it in Setup.</span><span class="btnrow"><button type="button" class="btn sm" data-act="badSave">Save that copy as a file</button><button type="button" class="btn ghost sm" data-act="badDrop">Throw it away</button></span><span class="sub" id="badMsg"></span></div>`;
  return h;
}

/* ---------- render and events ---------- */
const VIEW = { rounds:vRounds, stats:vStats, best:vBest, courses:vCourses, aim:vAim, expect:vExpect, guide:vGuide, setup:vSetup };
/** Put a freshly drawn screen in place. The box that holds the photo stays where it is and everything around it is replaced: a photo taken out of the page, even
    for a moment, goes blank and has to be painted again, and that happened at every tap. */
function swapIn(view, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  const was = view.querySelector('#mapSlot'), now = t.content.querySelector('#mapSlot'), path = (n, root) => { const a = []; for (; n && n !== root; n = n.parentNode) a.unshift(n); return a; };
  const A = was ? path(was, view) : [], B = now ? path(now, t.content) : [];
  if (!A.length || A.length !== B.length || A.some((x, i) => x.tagName !== B[i].tagName)) { view.replaceChildren(t.content); return; }
  let at = view, like = t.content;
  A.forEach((keep, i) => {
    const me = B[i], kids = [...like.childNodes], k = kids.indexOf(me);
    const old = [...at.childNodes].filter(c => c !== keep); keep.before(...kids.slice(0, k)); keep.after(...kids.slice(k + 1)); old.forEach(c => c.remove());          // the new first: a page that is short for a moment loses its place
    [...keep.attributes].forEach(a => { if (!me.hasAttribute(a.name)) keep.removeAttribute(a.name); });
    [...me.attributes].forEach(a => { if (keep.getAttribute(a.name) !== a.value) keep.setAttribute(a.name, a.value); });
    at = keep; like = me;
  });
}
/** While the screen is being drawn again. Some browsers tell a change when a box with a half-typed number is taken out of the page: that is dealt with once the new screen stands. */
let drawing = false, drawnOn = '', drawnView = ''; const told = [];          // drawnOn: the day the screen was last drawn
function render() {
  if (wait) { due = true; return; } due = false;
  const outer = !drawing; drawing = true; try { draw(); } finally { if (outer) drawing = false; }
  if (outer && told.length) { told.splice(0).forEach(f => f()); drawing = true; try { draw(); } finally { drawing = false; } }          // the boxes show what was just told
}
function draw() {
  drawnOn = today();
  const ae = document.activeElement, was = ae && ae.dataset && ae.dataset.act ? { ...ae.dataset } : null, inDock = was && !!ae.closest('#dock'), aid = ae && ae.id, sel = aid && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
  put($('#tabs'), TABS.map(([v, l]) => `<button class="tab" data-act="go" data-view="${v}" ${S.ui.view === v ? 'aria-current="page"' : ''}>${l}</button>`).join(''));
  $('#setupBtn').setAttribute('aria-pressed', S.ui.view === 'setup');
  put($('#baseSel'), Object.keys(E.BASES).map(k => opt(k, E.BASES[k], base())).join(''));
  const wide = drawnView === S.ui.view ? [...$('#view').querySelectorAll('.twrap')].map(e => e.scrollLeft) : []; drawnView = S.ui.view;
  swapIn($('#view'), saveTrouble() + (practice ? `<div class="pbanner" role="status"><span><b>Practice mode.</b> Nothing you change is being saved.</span><button class="btn sm" data-act="practiceOff">Leave practice mode</button></div>` : '') + VIEW[S.ui.view]());
  { const now = $('#view').querySelectorAll('.twrap'); if (now.length === wide.length) now.forEach((e, i) => { if (wide[i]) e.scrollLeft = wide[i]; }); }          // a table pushed sideways stays where the thumb left it
  syncUi();
  { const app = $('.app'); if (app) app.classList.toggle('focus', (S.ui.view === 'rounds' && !!curRound()) || (S.ui.view === 'courses' && !!(S.ui.mapEd || S.ui.gp))); }
  { const s = $('.strip.two'), c = s && s.querySelector('.cur'); if (c && s.scrollWidth > s.clientWidth + 4) s.scrollLeft = c.offsetLeft - s.offsetLeft - (s.clientWidth - c.offsetWidth) / 2; }          // one row on a low screen: the hole being played is in view
  mountMap(); watchCard(); keepPlace(); holdScreen();
  if (aid) { const el = document.getElementById(aid); if (el && el !== document.activeElement) { el.focus({ preventScroll:true }); try { if (sel) el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ } } }
  else if (was && !ae.isConnected) {          // the button that was used has been drawn again: the focus goes to the new one, not back to the top of the page
    const same = [...document.querySelectorAll(`[data-act="${CSS.escape(was.act)}"]`)].filter(b => !!b.closest('#dock') === inDock), to = same.find(b => ['v', 'i', 'n', 'id'].every(k => (b.dataset[k] || '') === (was[k] || ''))) || (inDock ? $('#dock .btn.flag') || $('#dock button') : same[0]);
    if (to) to.focus({ preventScroll:true });
  }
}
const curRound = () => S.rounds[S.ui.roundId];
const curHole = () => { const r = curRound(); return r && r.holes[S.ui.hole]; };
const finishRef = i => { const h = curHole(); return h ? (h.shots[i + 1] || (!h.done && h.next) || null) : null; };
const backupText = () => JSON.stringify({ app:'stroke-ledger', v:1, settings:S.settings, courses:S.courses, rounds:S.rounds });
const curCourse = () => courseById(S.ui.courseId) || S.courses.list[0];
function go(v) { if (!VIEWS.includes(v)) v = 'rounds'; S.ui.view = v; S.ui.confirm = null; S.ui.bkOk = ''; S.ui.boxNo = S.ui.bagSaid = ''; try { if (location.hash.slice(1) !== v) location.hash = v; } catch (e) { /* ignore */ } render(); window.scrollTo(0, 0); }
const ACT = {
  toSum: () => { const e = $('#roundSum'); if (e) e.scrollIntoView({ block:'start' }); },
  go: el => go(el.dataset.view),
  openRound: el => { const r = S.rounds[el.dataset.id]; if (!r) return; playedToday(r); S.ui.bkOk = ''; leavePad(); S.ui.roundId = r.id; S.ui.hole = holeToPlay(r); S.ui.editShot = null; render(); window.scrollTo(0, 0); },
  newer: () => location.reload(), pracOk: () => { S.ui.pracEnd = false; render(); }, unreadDrop: () => { S.ui.confirm = null; if (!takeOther(readLocal())) { unread = false; saveLocal(); } render(); },
  awake: el => { try { localStorage.setItem(AWAKE, el.dataset.v); } catch (e) { /* not kept */ } render(); },
  nrLog: el => { S.ui.nr.log = el.dataset.v; setLogPref(el.dataset.v); render(); },
  logMode: el => { const r = curRound(), h = curHole(); if (!r) return; if (el.dataset.v === 'hole') r.log = 'hole'; else delete r.log; setLogPref(el.dataset.v); leavePad(); S.ui.meas = null; touchRound(r.id); render(); },
  qT: el => quickEdit((c, h) => { const v = +el.dataset.v; c.t = c.t === v ? 0 : v; if (c.t && !c.c) { c.c = teeGuess(curRound(), h); if (c.c) c.cg = 1; } else if (!c.t && c.cg) { delete c.c; delete c.cg; } }),
  qC: el => quickEdit(c => { const v = el.dataset.v; if (c.c === v && !c.cg) delete c.c; else c.c = v; delete c.cg; }),
  qPen: el => quickEdit(c => { const v = el.dataset.v, all = String(c.pen || ''), n = all.split(v).length - 1; c.pen = all.split(v).join('') + v.repeat((n + 1) % 3); if (!c.pen) delete c.tp; }),
  qTp: () => quickEdit(c => { if (c.tp) delete c.tp; else c.tp = 1; }),
  qFp: el => quickEdit(c => { const v = +el.dataset.v; if (c.fp === v) delete c.fp; else { c.fp = v; if (c.p === 0) c.p = null; } }),
  qP: el => quickEdit(c => { const v = +el.dataset.v; c.p = c.p === v ? null : v; if (c.p === 0) delete c.fp; }),
  qS: el => quickEdit(c => { const v = +el.dataset.v; c.s = c.s === v ? 0 : v; }),
  qOk: el => { const h = curHole(), v = +el.dataset.v; if (!h) return; const set = () => { if (h.ok === v) delete h.ok; else h.ok = v; }; if ((h.shots || []).length) { set(); touchRound(S.ui.roundId); render(); } else quickEdit(set); },
  qGo: () => { const q = $('#quick'); if (q) q.scrollIntoView({ block:'start' }); },
  qAll: () => { S.ui.qAll = true; render(); }, qMore: () => { S.ui.qMore = true; render(); },
  qClear: () => { const h = curHole(); if (!h || !h.card) return; delete h.card; delete h.ok; h.done = false; S.ui.confirm = null; touchRound(S.ui.roundId); render(); },
  nrPost: el => { S.ui.nr.post = el.dataset.v === '1'; try { localStorage.setItem(POST_K, el.dataset.v); } catch (e) { /* not kept: asked again next time */ } render(); },
  roundPost: el => { const r = curRound(); if (!r) return; r.post = el.dataset.v === '1'; leavePad(); noTips(r); S.ui.aim = null; touchRound(r.id); render(); },
  dateBack: () => { const r = curRound(); if (!r || !r.was) return; r.date = r.was; delete r.was; r.dated = 1; touchRound(r.id); render(); },
  dateNow: () => { const r = curRound(); if (!r || !r.dated || hasPlay(r)) return; delete r.dated; r.was = r.date; r.date = today(); leavePad(); noTips(r); S.ui.aim = null; touchRound(r.id); render(); },
  playOn: () => { const r = curRound(); if (!r) return; delete r.over; leavePad(); noTips(r); S.ui.aim = null; touchRound(r.id); render(); window.scrollTo(0, 0); },
  roundOver: () => { const r = roundOn(); if (r) { r.over = 1; touchRound(r.id); } render(); },
  roundFree: () => { const r = roundOn(); if (r) { r.post = false; S.ui.pad = null; touchRound(r.id); } render(); },
  closeRound: () => { leavePad(); S.ui.roundId = null; S.ui.confirm = null; render(); window.scrollTo(0, 0); },
  hole: el => {
    const r = curRound(), i = +el.dataset.i, from = el.closest('#advNote') ? 'note' : el.closest('#quick') ? 'card' : ''; if (!r || i < 0 || i >= r.holes.length) return;
    leavePad(); S.ui.hole = i; S.ui.editShot = null; S.ui.adv = null; S.ui.confirm = null; S.ui.qAll = S.ui.qMore = false; render();
    if (from === 'card') window.scrollTo(0, 0); else if (from === 'note' && $('#quick')) $('#quick').scrollIntoView({ block:'start' });
  },
  padLie: el => {
    const p = S.ui.pad; if (!p) return; const was = p.lie; p.lie = el.dataset.v; p.lieOwn = 1; p.err = '';
    guessClub(curRound(), curHole(), p);
    if (p.g && (was === 'grn') !== (p.lie === 'grn')) { const h = curHole(), geo = geoOf(holeDef(h)); p.d = p.lie === 'grn' || !geo ? '' : String(Math.max(1, Math.round(SLMap.dist(p.g, pinOf(h, geo))))); }
    render();
  },
  padClub: el => {                        // tapping the suggested club confirms it; tapping a club you picked yourself clears it
    const p = S.ui.pad; if (!p) return; const v = el.dataset.v;
    if (!(p.cAuto && p.c === v)) p.c = p.c === v ? '' : v;
    p.cAuto = false; p.own = 1; render();
  },
  putts: el => {                          // finish the hole with 2 or 3 putts from here; a putt without a typed length is kept with no length
    const h = curHole(), p = S.ui.pad, k = +el.dataset.v; if (!h || !p || !(k >= 2) || h.done) return;
    if (startPos(h).lie !== 'grn') return;
    const put = p.c || putterId(), leave = p.lie === 'grn' ? pf(p.d) : NaN;
    if (tooFar(leave, 'grn')) { p.err = tooFar(leave, 'grn'); render(); return; }
    const s = mkShot(h, p); s.c = put; h.shots.push(s);
    for (let i = 1; i < k; i++) h.shots.push(i === 1 && leave > 0 ? Object.assign({ lie:'grn', d:leave, c:put }, p.g ? { g:p.g } : {}) : { lie:'grn', d:null, c:put, u:1 });
    h.done = true; delete h.next; S.ui.pad = null; S.ui.editShot = null; touchRound(S.ui.roundId); render();
  },
  padFt: el => { const p = S.ui.pad; if (!p) return; byHand(p); p.sure = +el.dataset.v; p.d = pf(p.d) === +el.dataset.v ? '' : el.dataset.v; p.err = ''; render(); },
  dkMark: () => ACT.markBall(), dkHoled: () => ACT.holed(), dkPutts: el => ACT.putts(el), dkLie: el => ACT.padLie(el), dkFt: el => ACT.padFt(el),
  dkSave: () => SUB.addShot(), dkClubs: () => { S.ui.dkClub = !S.ui.dkClub; render(); }, dkClub: el => { S.ui.dkClub = false; ACT.padClub(el); },
  dkPad: () => { const q = $('form.pad'); if (q) q.scrollIntoView({ block:'start' }); }, dkClear: () => ACT.clearBall(), dkFinish: () => ACT.finishRound(), dkKeep: () => ACT.cancel(),
  dkNext: () => { const r = curRound(), nx = r ? goOn(r, S.ui.hole) : -1; if (!r) return; if (nx < 0) { ACT.finishRound(); return; } leavePad(); S.ui.hole = nx; S.ui.editShot = null; S.ui.adv = null; S.ui.confirm = null; S.ui.qAll = S.ui.qMore = false; render(); window.scrollTo(0, 0); },
  padMiss: el => { const p = S.ui.pad; if (!p) return; p.m = toggleMiss(p.m, el.dataset.v); render(); },
  padPen: el => { const p = S.ui.pad; if (!p) return; p.p = +el.dataset.v; render(); },
  holed: el => {
    const h = curHole(), p = S.ui.pad; if (!h || !p || needsYards(h, p)) return;
    if ((pf(p.d) > 0 || p.g) && !(el && el.dataset.sure)) { p.askH = 1; render(); const q = $('#askHoled'); if (q) q.scrollIntoView({ block:'start' }); return; }          // a number is in the box: was it this shot that went in, or the next one?
    h.shots.push(mkShot(h, p)); h.done = true; delete h.next; S.ui.pad = null; S.ui.editShot = null; touchRound(S.ui.roundId); render(); },
  holedNo: () => { const p = S.ui.pad; if (p) delete p.askH; render(); },
  holedNext: () => { const h = curHole(), p = S.ui.pad, d = p ? pf(p.d) : 0; if (!h || !(d > 0) || p.lie !== 'grn') return; if (tooFar(d, 'grn')) { delete p.askH; p.err = tooFar(d, 'grn'); render(); return; } h.shots.push(mkShot(h, p)); h.shots.push(Object.assign({ lie:'grn', d, c:putterId() }, p.g ? { g:p.g } : {})); h.done = true; delete h.next; S.ui.pad = null; S.ui.editShot = null; touchRound(S.ui.roundId); render(); },
  reopen: () => { const h = curHole(); if (!h || !h.shots.length) return; const s = popShot(h); h.next = backTo(s); h.done = false; giveBack(s, null); S.ui.confirm = null; S.ui.editShot = null; touchRound(S.ui.roundId); render(); },
  rehit: () => { const h = curHole(), p = S.ui.pad; if (!h || !p || needsYards(h, p)) return; const s = mkShot(h, p); s.p = Math.max(1, s.p || 0); h.shots.push(s); h.next = backTo(s); S.ui.pad = null; touchRound(S.ui.roundId); render(); },
  undoShot: () => { const h = curHole(); if (!h || !h.shots.length) return; const was = h.done ? null : h.next, s = popShot(h); h.next = backTo(s); giveBack(s, was); S.ui.editShot = null; touchRound(S.ui.roundId); render(); },
  editShot: el => { const i = +el.dataset.i; S.ui.edNote = null; S.ui.editShot = S.ui.editShot === i ? null : i; render(); },
  edLie: el => {
    const i = +el.dataset.i, t = finishRef(i), v = el.dataset.v, h = curHole(); if (!t || t.lie === v) return;
    if (!t.u && (t.lie === 'grn') !== (v === 'grn')) {          // feet on the green, yards everywhere else
      const geo = geoOf(holeDef(h)), pin = geo && t.g ? SLMap.dist(t.g, pinOf(h, geo)) : 0, was = `${dist(t.d)} ${t.lie === 'grn' ? 'feet' : 'yards'}`, unit = v === 'grn' ? 'feet' : 'yards';
      if (pin) t.d = Math.max(1, Math.round(v === 'grn' ? Math.min(LEFT.grn, pin * 3) : pin));
      S.ui.edNote = { h, i, t: pin ? `It was ${was}. By its pin the ball is ${t.d} ${unit} from the flag.` : `It was ${was}, now ${t.d} ${unit}. Change the number if that is not right.` };          // a number that was typed stays: it may have been in yards all along
    }
    t.lie = v; const p = S.ui.pad; if (t === h.next && p) { if (!padWorth(p)) S.ui.pad = null; else if (p.cAuto && !p.own) { p.c = suggestClub(curRound(), h, startPos(h), p.d0, p.after); p.cAuto = !!p.c; } }          // the shot from there: its pad was made for the other lie
    touchRound(S.ui.roundId); render();
  },
  edClub: el => { const s = curHole().shots[+el.dataset.i]; s.c = s.c === el.dataset.v ? '' : el.dataset.v; touchRound(S.ui.roundId); render(); },
  edMiss: el => { const s = curHole().shots[+el.dataset.i]; s.m = toggleMiss(s.m, el.dataset.v); touchRound(S.ui.roundId); render(); },
  edPen: el => { const s = curHole().shots[+el.dataset.i]; s.p = +el.dataset.v; touchRound(S.ui.roundId); render(); },
  delShot: el => {
    const h = curHole(), i = +el.dataset.i, s = h.shots[i]; if (!s) return;
    if (s.u) h.shots.splice(i, 1);                     // one putt fewer; the hole stays holed
    else {
      const k = 1 + unloggedAfter(h, i);                // putts with no length go with the putt they followed
      if (i + k === h.shots.length) { h.next = backTo(s); h.done = false; }
      h.shots.splice(i, k);
      const f = h.shots[0]; if (i === 0 && f) { f.lie = s.lie; f.d = s.d; if (s.g) f.g = s.g; else delete f.g; }          // the hole still starts on the tee
    }
    const keep = !h.done && padWorth(S.ui.pad) ? S.ui.pad : null; if (keep) { const k0 = keep.key; keep.key = `${S.ui.roundId}:${S.ui.hole}:${h.shots.length}`; if (S.ui.mark && S.ui.mark.key === k0) S.ui.mark.key = keep.key; if (!h.shots.length) { keep.d0 = String(startPos(h).d || ''); delete keep.d0t; } }
    S.ui.editShot = null; S.ui.pad = keep; touchRound(S.ui.roundId); render();
  },
  ask: el => { S.ui.confirm = el.dataset.v; render(); },
  cancel: () => { S.ui.confirm = null; render(); },
  delRound: () => { const id = S.ui.roundId; S.ui.roundId = null; S.ui.confirm = null; removeRound(id); render(); },
  statRange: el => { S.ui.statRange = el.dataset.v; render(); },
  trend: el => { S.ui.trend = el.dataset.v; render(); },
  course: el => { S.ui.courseId = el.dataset.id; S.ui.openHole = null; S.ui.editCard = false; S.ui.confirm = null; render(); },
  editCard: () => { S.ui.cardErr = ''; S.ui.editCard = !S.ui.editCard; S.ui.confirm = null; render(); },
  openHole: el => { const n = +el.dataset.n; S.ui.openHole = S.ui.openHole === n ? null : n; render(); },
  addTee: () => { const c = curCourse(); c.tees.push({ name:freeTee(c, 'Tee ' + (c.tees.length + 1)), yards: c.holes.map(() => 0) }); touchCourses(); render(); },
  delTee: () => { const c = curCourse(); if (c.tees.length > 1) { const t = c.tees.pop(); if (c.defaultTee === t.name) c.defaultTee = c.tees[0].name; S.ui.confirm = null; touchCourses(); render(); } },
  delCourse: () => { const c = curCourse(); S.courses.list = S.courses.list.filter(x => x !== c); S.ui.courseId = null; S.ui.confirm = null; S.ui.editCard = false; touchCourses(); render(); },
  gpOpen: el => { const c = curCourse(); if (!c) return; S.ui.courseId = c.id; S.ui.gp = { cid:c.id, n:+el.dataset.n || 1 }; S.ui.openHole = null; render(); window.scrollTo(0, 0); },
  gpClose: () => { S.ui.gp = null; render(); window.scrollTo(0, 0); },
  gpHole: el => { const gp = S.ui.gp, c = gp && courseById(gp.cid), n = +el.dataset.n; if (!c || n < 1 || n > c.holes.length) return; S.ui.gp = { cid:gp.cid, n }; render(); window.scrollTo(0, 0); },
  gpClub: el => { const gp = S.ui.gp; if (!gp) return; gp.club = el.dataset.v; gp.pt = null; gp.saved = 0; render(); },
  gpBest: () => { const gp = S.ui.gp; if (!gp) return; gp.club = ''; gp.pt = null; gp.saved = 0; render(); },
  gpSave: () => {
    const gp = S.ui.gp, c = gp && courseById(gp.cid), x = gpHoleX(), p = x && !roundOn() && planCalc(c, gp.n); if (!p) return;
    x.plan.club = p.cur.k.id; x.plan.ag = SLMap.r6(p.pt); x.plan.at = Date.now(); x.plan.aim = aimWords(p, p.pt).replace(/^at /, '').replace(/^./, s => s.toUpperCase()); x.plan.avoid = avoidWords(p); x.plan.up = Date.now(); gp.saved = 1; touchCourses(); render();
  },
  gpClear: () => { const x = gpHoleX(); if (!x) return; x.plan = { club:'', aim:'', avoid:'', notes:x.plan.notes || '', up:Date.now() }; S.ui.gp.saved = 0; touchCourses(); render(); },
  planHole: el => { const c = curCourse(), n = +el.dataset.n; S.ui.aimCourse = c.id; S.ui.aimHole = String(n); fillAim(); go('aim'); },
  aimMode: el => { S.ui.aimMode = el.dataset.v; render(); },
  teeClub: el => { const t = S.ui.tee, v = el.dataset.v; if (t.clubs.includes(v)) { if (t.clubs.length > 1) t.clubs = t.clubs.filter(x => x !== v); } else { t.clubs.push(v); if (t.clubs.length > 3) t.clubs.shift(); } render(); },
  savePlan: el => { const c = courseById(S.ui.aimCourse), x = c && c.holes[+S.ui.aimHole - 1]; if (!x) return; if (el.dataset.club) x.plan.club = el.dataset.club; x.plan.aim = el.dataset.aim; delete x.plan.ag; delete x.plan.at; x.plan.up = Date.now(); touchCourses(); el.textContent = 'Saved to the plan'; el.disabled = true; },
  expLie: el => { S.ui.expLie = el.dataset.v; render(); },
  practiceOn: () => practiceOn(),
  practiceOff: () => practiceOff(),
  lab1L0: el => { const o = S.ui.lab.one, was = o.l0; o.l0 = el.dataset.v; o.d0 = labFit(o.l0, o.d0, was); render(); },
  lab1L1: el => { const o = S.ui.lab.one, was = o.l1; o.l1 = el.dataset.v; if (o.l1 !== 'holed') o.d1 = labFit(o.l1, o.d1, was === 'holed' ? o.l1 : was); render(); },
  lab1Pen: el => { S.ui.lab.one.pen = +el.dataset.v; render(); },
  abPreset: el => { loadAb(+el.dataset.i); render(); },
  abAdd: el => { const rows = S.ui.lab.ab[el.dataset.s], n = rows.length, row = { l:'grn', d:10, p:0 }; if (n && rows[n - 1].l === 'holed') rows.splice(n - 1, 0, row); else rows.push(row); render(); },
  abDel: el => { const rows = S.ui.lab.ab[el.dataset.s], n = rows.length; if (n <= 1) return; if (rows[n - 1].l === 'holed') rows.splice(n - 2, 1); else rows.pop(); render(); },
  abHole: el => { S.ui.lab.ab[el.dataset.s].push({ l:'holed', d:0, p:0 }); render(); },
  saveBackupFile: async () => {
    const msg = $('#backupMsg'), r = await doBackup(msg);
    if (r === 'saved' || r === 'shared') { const f = $('#bkFacts'); if (f) f.outerHTML = backupFacts(); }
  },
  nagBackup: async () => {
    const msg = $('#nagMsg'), r = await doBackup(msg);
    if (r === 'saved' || r === 'shared') { S.ui.bkOk = msg.textContent || 'Backup saved.'; render(); }
  },
  nagLater: () => { S.ui.bkLater = true; render(); },
  finishRound: () => { const r = curRound(); if (r && !r.over && !r.example && openHoles(r).length && S.ui.confirm !== 'finish') { S.ui.confirm = 'finish'; render(); return; } leavePad(); if (r && !r.over && !r.example && !practice) { r.over = 1; touchRound(r.id); } S.ui.roundId = null; S.ui.confirm = null; S.ui.bkLater = false; S.ui.bkOk = ''; render(); window.scrollTo(0, 0); },
  saveTemplate: () => {
    const msg = $('#tplMsg');
    try {
      const bin = atob(TEMPLATE_B64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.href = url; a.download = 'WEEK scorecards.xlsx'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (msg) msg.textContent = 'Template saved. Look in your Downloads folder.';
    } catch (e) { if (msg) msg.textContent = "Couldn't save the template here."; }
  },
  grintCancel: () => { S.ui.imp = null; render(); },
  grintImport: () => {
    const im = S.ui.imp; if (!im || im.status !== 'ready') return;
    const o = im.out; let n = 0;
    if (o.courses.length) { o.courses.forEach(c => { if (!courseById(c.id)) S.courses.list.push(c); }); touchCourses(); }
    o.rounds.forEach(r => { if (r.state === 'same' || r.state === 'twin') return; const x = Object.assign({}, r, { updatedAt:Date.now() }); delete x.state; S.rounds[x.id] = x; if (!practice) S.dirty.r[x.id] = true; n++; }); saveLocal(); if (!practice) o.rounds.forEach(r => pushRound(r.id));
    S.ui.imp = { status:'done', msg:`Imported ${n} round${n === 1 ? '' : 's'}${o.kind === 'card' ? '' : ' from TheGrint'}${o.courses.length ? ` and added ${o.courses.length} course${o.courses.length > 1 ? 's' : ''}` : ''}. They are in Rounds, Stats and each hole's history in Courses.` };
    render();
  },
  addClub: el => {
    const bag = S.settings.bag, id = el.dataset.v, src = CLUBS.find(c => c.id === id);
    if (src) {                                   // from the list: placed where it belongs between the clubs already there
      if (bag.some(b => b.id === id)) return;
      const rank = b => CLUBS.findIndex(c => c.id === b.id), at = bag.findIndex(b => rank(b) > rank(src));
      const o = (S.settings.out || {})[id]; bag.splice(at < 0 ? bag.length : at, 0, o && typeof o === 'object' ? normSettings({ bag:[Object.assign({}, o, { id })] }).bag[0] : Object.assign({}, src));          // back in with the numbers it left with
    } else {                                     // a custom club goes in just ahead of the putter
      const p = bag.findIndex(b => b.id === 'P' || /putt/i.test(b.name));
      bag.splice(p < 0 ? bag.length : p, 0, { id:'c' + uid(), name:'New club', carry:100, total:102, lat:9, depth:7 });
    }
    touchSettings(); render();
  },
  delClub: el => { const bag = S.settings.bag, i = +el.dataset.i; if (bag.length > 1 && bag[i]) { const c = bag.splice(i, 1)[0]; S.settings.gone = Object.assign({}, S.settings.gone, { [c.id]: c.name }); if (CLUBS.some(k => k.id === c.id)) S.settings.out = Object.assign({}, S.settings.out, { [c.id]: c }); touchSettings(); render(); } },
  openShot: el => { const r = S.rounds[el.dataset.r]; if (!r) return; leavePad(); S.ui.roundId = r.id; S.ui.hole = Math.max(0, Math.min(r.holes.length - 1, +el.dataset.h || 0)); S.ui.pad = null; S.ui.editShot = null; go('rounds'); },
  copyBackup: async () => {
    const box = $('#backup'), msg = $('#backupMsg');
    if (practice || noneYet()) { msg.textContent = practice ? 'Leave practice mode first, so the backup holds your real data.' : NOT_YET; return; }
    const txt = backupText();
    try { await navigator.clipboard.writeText(txt); msg.textContent = 'Copied.'; } catch (e) { S.ui.backup = txt; box.value = txt; box.focus(); box.select(); msg.textContent = 'Select all of the text in the box and copy it.'; }
  },
  restore: () => {
    const msg = () => $('#backupMsg'); let b = null;
    try { b = readBackup(S.ui.backup); } catch (e) { S.ui.confirm = null; render(); msg().textContent = 'That text is not a WEEK backup.'; return; }          // checked before anything here is removed
    if (unread && !practice && takeOther(readLocal())) { S.ui.confirm = 'restore'; render(); msg().textContent = 'Your own rounds have loaded now. Look again before you replace them.'; return; }
    if (!practice) { unread = false; blank = 0; } Object.keys(S.rounds).forEach(id => { if (!b.rounds[id]) removeRound(id); });          // Replace everything: also what could not be read
    S.settings = b.settings; S.courses = b.courses; S.rounds = b.rounds; mergeGeo();
    S.ui.confirm = null; S.ui.backup = ''; touchSettings(); touchCourses();
    // each round keeps the time it was really changed, or an old copy would later win over a newer one
    if (!practice) { if (cloud) Object.keys(S.rounds).forEach(touchRound); else { Object.keys(S.rounds).forEach(id => { S.dirty.r[id] = true; }); saveLocal(); } markBackedUp(); }
 render(); msg().textContent = 'Restored.';
  },
  mergeBackup: el => {
    const msg = () => $('#backupMsg'); let b = null;
    try { b = readBackup(S.ui.backup); } catch (e) { S.ui.confirm = null; render(); msg().textContent = 'That text is not a WEEK backup.'; return; }
    if (unread && !practice) { S.ui.confirm = null; render(); msg().textContent = 'Your rounds have not loaded yet, so nothing can be added to them. Tap Try again at the top first.'; return; }
    const o = mergeBackup(b, el.dataset.bag === '1'), n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`, w = o.news;
    S.ui.confirm = null; S.ui.backup = ''; render();
    msg().textContent = `Done: ${n(o.add.length, 'round')} added${o.newer.length ? `, ${o.newer.length} updated` : ''}${o.same + o.keep ? `, ${o.same + o.keep} already here` : ''}${o.courses.length ? `, ${n(o.courses.length, 'course')} added` : ''}${w.plans ? `, ${n(w.plans, 'hole plan')} brought in` : ''}${w.maps + w.lines ? `, ${n(w.maps + w.lines, 'hole')} with a newer map` : ''}${o.bag ? ', and the bag in the file is now yours' : ''}.`;
  }
};
/** A tee name no other tee of the course has: a round finds its tee by name, so a second "Blue" becomes "Blue 2". */
const freeTee = (c, nm, t) => { let v = nm; for (let k = 2; v && c.tees.some(q => q !== t && q.name.trim().toLowerCase() === v.toLowerCase()); k++) v = `${nm} ${k}`; return v; };
function fillAim() {
  const c = courseById(S.ui.aimCourse), n = +S.ui.aimHole, x = c && c.holes[n - 1]; if (!x) return;
  const tee = c.tees.find(t => t.name === c.defaultTee) || c.tees[0], y = tee ? +tee.yards[n - 1] || 0 : 0;
  if (x.par === 3) { S.ui.aimMode = 'ap'; S.ui.ap.dist = y; S.ui.ap.lie = 'tee'; S.ui.ap.club = ''; } else { S.ui.aimMode = 'tee'; S.ui.tee.len = y; }
}
/** A card corrected while a round is on: the same hole in every round that still has holes to play. */
function inPlay(c, n, f, blank) { const week = ymd(Date.now() - 7 * 864e5); Object.values(S.rounds).forEach(r => { if (r.example || isCardRound(r)) return; const old = r.date < week && (r.over || !r.holes.some(h => !h.done)); let ch = false; r.holes.forEach(h => { if (h.cid === c.id && h.n === n && (!old || (blank && blank(h))) && f(h, r)) ch = true; }); if (ch) { leavePad(); touchRound(r.id); } }); }
const CH = {
  baseline: el => { S.settings.baseline = el.value; touchSettings(); render(); },
  abHole: el => { const a = S.ui.lab.ab, k = el.dataset.k, v = Math.round(pf(el.value)); if (k === 'par' ? (v >= 3 && v <= 5) : (v >= 60 && v <= 700)) a[k] = v; render(); },
  abRow: el => {
    const rows = S.ui.lab.ab[el.dataset.s], i = +el.dataset.i, r = rows[i], k = el.dataset.k; if (!r) return;
    if (k === 'l') {
      const was = r.l; r.l = el.value;
      if (r.l === 'holed') { rows.length = i + 1; r.p = Math.min(+r.p || 0, was === 'ob' ? 0 : 2); }
      else if (r.l === 'ob') r.p = Math.max(1, +r.p || 0);
      else { if (was === 'ob') r.p = 0; if (!(r.d > 0) || (r.l === 'grn') !== (was === 'grn')) r.d = r.l === 'grn' ? 20 : 30; }
    } else if (k === 'd') { const v = pf(el.value); if (v > 0) r.d = v; }
    else r.p = r.l === 'ob' ? Math.max(1, +el.value || 0) : (+el.value || 0);
    render();
  },
  lab3Sel: el => { S.ui.lab.aim[el.dataset.k] = el.value; render(); },
  backupFile: async el => {
    const f = el.files && el.files[0]; if (!f) return;
    try { S.ui.backup = await f.text(); S.ui.confirm = 'restore'; } catch (e) { S.ui.backup = ''; }
    render();
  },
  grintFile: async el => {
    const f = el.files && el.files[0]; if (!f) return;
    S.ui.imp = { status:'reading' }; render();
    try {
      const X = await loadXlsx(), raw = await f.arrayBuffer(); let wb; try { wb = X.read(raw, { type:'array' }); } catch (e) { throw new Error('That file could not be read. It is damaged, or it is not a spreadsheet. Save it again as an Excel file (.xlsx) and choose it here.'); }
      const cs = findCardSheet(X, wb);
      if (!cs && CARD && !wb.SheetNames.some(n => nk(n) === 'holes')) throw new Error('This file has no sheet with Hole and Score columns. Save the template, fill it in and choose it here.');
      S.ui.imp = { status:'ready', out: markTwins(cs ? buildCardImport(X, cs) : buildImport(X, wb)), name:f.name };
    } catch (e) {
      S.ui.imp = { status:'error', msg: e && e.message === 'load' ? "Couldn't load the spreadsheet reader. Check your connection and choose the file again." : (e && e.message) || 'That file could not be read.' };
    }
    render();
  },
  nr: el => { S.ui.nr[el.dataset.k] = el.value; if (el.dataset.k === 'date') S.ui.nr.auto = ''; render(); },
  qYds: el => { const h = curHole(), v = Math.round(pf(el.value)); if (h && v > 0 && v <= MOST.len) { h.yt = 1; typedYards(h, v); touchRound(S.ui.roundId); } S.ui.yErr = h && v > MOST.len ? { h, t:`A hole of ${v} yards? Check the number.` } : null; render(); },
  padD: () => render(),          // the bar at the bottom goes from Mark ball here to Save shot
  padD0: () => { const h = curHole(), p = S.ui.pad; if (!h || !p || h.shots.length) return; const v = Math.round(pf(p.d0)); if (v > MOST.len) { p.err = `A hole of ${v} yards? Check the number in Hole plays.`; p.d0 = String(startPos(h).d || ''); if (wait) { p.slip = 1; setTimeout(() => { delete p.slip; }, 300); } render(); return; } delete p.slip; if (v > 0 && +h.yards > 0) { if (v === +h.yards) delete h.ty; else h.ty = v; touchRound(S.ui.roundId); } if (h.par === 3 && p.cAuto) resuggest(h, p); render(); },
  edD: el => { const i = +el.dataset.i, v = pf(el.value), t = finishRef(i), bad = t && tooFar(v, t.lie); S.ui.edNote = bad ? { h:curHole(), i, t:bad } : null; if (t && v > 0 && !bad) { t.d = v; delete t.u; const h = curHole(), p = S.ui.pad; if (t === h.next && p) { if (!padWorth(p)) S.ui.pad = null; else if (p.cAuto && !p.own) { p.c = suggestClub(curRound(), h, startPos(h), p.d0, p.after); p.cAuto = !!p.c; } } touchRound(S.ui.roundId); } render(); },
  edD0: el => { const v = pf(el.value), h = curHole(), s = h.shots[0]; if (s && v > 0 && v <= MOST.len) { s.d = v; if (h.yt) typedYards(h, Math.round(v)); else if (+h.yards > 0) { if (Math.round(v) === +h.yards) delete h.ty; else h.ty = Math.round(v); } touchRound(S.ui.roundId); } render(); },
  roundNotes: el => { const r = curRound(); if (r) { r.notes = el.value; touchRound(r.id); } },
  rDate: el => { const r = curRound(), v = el.value; if (r && !liveRound(r) && /^\d{4}-\d\d-\d\d$/.test(v) && v <= today()) { r.date = v; r.dated = 1; noTips(r); S.ui.aim = null; touchRound(r.id); } render(); },          // not while a round that counts is being played: another date would switch the advice on
  statCourse: el => { S.ui.statCourse = el.value; render(); },
  cName: el => { const c = curCourse(); c.name = el.value.trim() || c.name; touchCourses(); render(); },
  cDef: el => { curCourse().defaultTee = el.value; touchCourses(); render(); },
  teeName: el => { const c = curCourse(), t = c.tees[+el.dataset.t], nm = freeTee(c, el.value.trim(), t); if (!nm) return render(); const was = t.name; if (c.defaultTee === was) c.defaultTee = nm; t.name = nm; touchCourses(); Object.values(S.rounds).forEach(r => { if (r.example || isCardRound(r) || c.tees.some(q => q !== t && q.name === was)) return; const s = r.segs.filter(q => q.courseId === c.id && q.tee === was); if (s.length) { const at = r.updatedAt, end = r.over || r.holes.every(h => h.done); s.forEach(q => { q.tee = nm; }); touchRound(r.id); if (end) { r.updatedAt = at; saveLocal(); } } }); render(); },          // a new name for a tee is no later version of a finished round: it must not win over one put right on another device
  hPar: el => { const v = Math.round(pf(el.value)), c = curCourse(), x = c.holes[+el.dataset.i], was = x.par; if (v >= 3 && v <= 6) { x.par = v; touchCourses(); inPlay(c, +el.dataset.i + 1, (h, r) => { if (h.par !== was) return false; h.par = v; return true; }); } render(); },
  hHcp: el => { const v = Math.round(pf(el.value)); curCourse().holes[+el.dataset.i].hcp = v > 0 ? v : null; touchCourses(); },
  hYds: el => { const v = Math.round(pf(el.value)); S.ui.cardErr = v > MOST.len ? `A hole of ${v} yards? The old number stays: check it.` : ''; if (v > MOST.len) { render(); return; } if ($('#cardErr')) $('#cardErr').textContent = ''; const c = curCourse(), t = c.tees[+el.dataset.t], was = +t.yards[+el.dataset.i] || 0; t.yards[+el.dataset.i] = v > 0 ? v : 0; touchCourses(); inPlay(c, +el.dataset.i + 1, (h, r) => { if (h.shots.length || +h.yards !== was || !r.segs.some(s => s.courseId === c.id && s.tee === t.name)) return false; h.yards = v > 0 ? v : 0; if (!was) h.yc = Date.now(); return true; }, h => !was || Date.now() - nz(h.yc) < 7 * 864e5); },          // yc: when the card filled in the yards of a hole already played. A slip put right within a week reaches those rounds too
  gpText: el => { const x = gpHoleX(); if (!x) return; x.plan[el.dataset.k] = el.value; x.plan.up = Date.now(); touchCourses(); render(); },
  plan: el => { const x = curCourse().holes[+el.dataset.n - 1]; x.plan[el.dataset.k] = el.value; if (el.dataset.k === 'club') { delete x.plan.ag; delete x.plan.at; } x.plan.up = Date.now(); touchCourses(); if (el.dataset.k === 'club') render(); },          // the spot on the photo was worked out for the other club
  aimCourse: el => { S.ui.aimCourse = el.value; S.ui.aimHole = ''; render(); },
  aimHole: el => { S.ui.aimHole = el.value; fillAim(); render(); },
  tee: el => { const k = el.dataset.k; S.ui.tee[k] = (k === 'lType' || k === 'rType') ? el.value : typed(k, el.value, S.ui.tee[k]); render(); },
  ap: el => { const k = el.dataset.k; S.ui.ap[k] = ['lie','club','left','right','short','long'].includes(k) ? el.value : typed(k, el.value, S.ui.ap[k]); render(); },
  calc: el => { const k = el.dataset.k, c = S.ui.calc; if (k === 'l1') { c.holed = el.value === 'holed'; if (!c.holed) c.l1 = el.value; } else if (k === 'l0') c.l0 = el.value; else { const v = pf(el.value); if (v >= 0 && !tooFar(v, k === 'd0' ? c.l0 : k === 'd1' ? c.l1 : 'fwy')) c[k] = v; } render(); },
  bag: el => { const c = club(el.dataset.id), k = el.dataset.k; if (!c) return; if (k === 'name') c.name = el.value.trim() || c.name; else if (k === 'side') { const v = readSide(el.value); if (v != null) c.side = v; } else { const v = typed(k, el.value, null), was = +c.carry; if (v == null) { S.ui.boxNo = `${c.name}: "${el.value}" is not a number this box takes (0 to ${MOST[k]}). It went back to ${c[k]}.`; render(); return; } if (v != null) { c[k] = v; if (k === 'total') { c.tt = 1; delete c.roll; } else if (k === 'carry' && !c.tt) { if (!(+c.roll > 0) && was > 0 && +c.total > 0) c.roll = c.total / was; if (v > 0 && +c.roll > 0) c.total = Math.min(MOST.total, Math.round(v * c.roll)); } } } S.settings.bagEstimated = false; S.ui.boxNo = ''; touchSettings(); render(); },
  setNum: el => { const v = pf(el.value); if (v > 0 && v <= (el.dataset.k === 'argYards' ? 100 : 250)) { S.settings[el.dataset.k] = v; touchSettings(); } render(); }
};
const IN = {
  lab1: el => { const o = S.ui.lab.one, k = el.dataset.k; o[k] = +el.value; const out = $('#lab1-' + k + 'v'), box = $('#lab1-out'); if (out) out.textContent = `${o[k]} ${labRange(k === 'd0' ? o.l0 : o.l1).unit}`; if (box) box.innerHTML = lab1Out(); },
  lab3: el => { const a = S.ui.lab.aim, k = el.dataset.k; a[k] = +el.value; const out = $('#lab3-' + k + 'v'), box = $('#lab3-out'); if (out) out.textContent = `${a[k]} yds`; if (box) box.innerHTML = lab3Out(); },
  padD: el => { const p = S.ui.pad; if (p) { const had = p.soft && p.g; p.d = el.value; p.err = ''; byHand(p); if (had) mountMap(); keepPlace(); } }, padD0: el => { const p = S.ui.pad; if (p) { p.d0 = el.value; p.d0t = 1; p.err = ''; keepPlace(); } }, backup: el => { S.ui.backup = el.value; }, roundNotes: el => { const r = curRound(); if (r) { r.notes = el.value; later('notes', () => touchRound(r.id), 300); } } };
const SUB = {
  newRound: () => {
    const nr = S.ui.nr, segs = [[nr.c1, nr.t1], [nr.c2, nr.t2]].filter(x => courseById(x[0]));
    if (!segs.length) return;
    const r = { id:uid(), date:roundDate(nr), createdAt:Date.now(), updatedAt:0, notes:'', post:practice ? false : nrPost(), segs:[], holes:[] }; if (nrLog() === 'hole') r.log = 'hole';
    segs.forEach(([cid, tn]) => {
      const c = courseById(cid), tee = c.tees.find(t => t.name === tn) || c.tees[0] || { name:'', yards:[] };
      r.segs.push({ courseId:cid, name:c.name, tee:tee.name });
      c.holes.forEach((x, i) => r.holes.push({ cid, n:i + 1, par:+x.par || 4, yards:+tee.yards[i] || 0, shots:[], done:false }));
    });
    S.rounds[r.id] = r; S.ui.roundId = r.id; S.ui.hole = 0; S.ui.pad = null; S.ui.editShot = null; nr.date = ''; touchRound(r.id); render(); window.scrollTo(0, 0);
    if (persistState !== 'yes' && !practice) askPersist();
  },
  addShot: () => {
    const h = curHole(), p = S.ui.pad; if (!h || !p) return;
    if (p.soft && S.ui.mark) { S.ui.mark.then = 'addShot'; say('Finishing the GPS reading. The shot saves by itself.'); return; }          // never saved at a position the GPS has not confirmed
    if (needsYards(h, p)) return;
    const d = pf(p.d);
    if (!(d > 0)) { p.err = `Enter how far the ball has left to the hole, in ${p.lie === 'grn' ? 'feet' : 'yards'}. If it went in, tap Holed it.`; render(); return; }
    if (tooFar(d, p.lie)) { p.err = tooFar(d, p.lie); render(); return; }
    if (p.lie === 'grn' && d > 40 && !p.lieOwn && !p.g && p.sure !== d && startPos(h).lie !== 'grn') { p.sure = d; p.err = `On the green, ${dist(d)} feet from the hole? Then tap Save shot again. If the ball is ${dist(d)} yards short, tap where it lies first.`; render(); return; }          // the pad starts on Green from 200 yards in, and a number typed there could mean either
    if (p.g || p.lieOwn) guessClub(curRound(), h, p); h.shots.push(mkShot(h, p)); h.next = Object.assign({ lie:p.lie, d }, p.g ? { g:p.g } : {}); S.ui.pad = null; S.ui.editShot = null; S.ui.qAll = S.ui.dkClub = false; touchRound(S.ui.roundId); render();
    if ($('#mapSlot') && window.scrollY > 150) window.scrollTo(0, 0);          // the next thing needed is the distance, at the top
  },
  addCourse: f => {
    const name = f.querySelector('#ac-name').value.trim(), n = +f.querySelector('#ac-holes').value || 9, tn = f.querySelector('#ac-tee').value.trim() || 'White';
    if (!name) return;
    const c = { id:'c' + uid(), name, defaultTee:tn, tees:[{ name:tn, yards:Array(n).fill(0) }], holes:Array.from({ length:n }, () => ({ par:4, hcp:null, plan:{ club:'', aim:'', avoid:'', notes:'' } })) };
    S.courses.list.push(c); S.ui.courseId = c.id; S.ui.editCard = true; touchCourses(); render(); window.scrollTo(0, 0);
  }
};
Object.assign(ACT, {
  gpsOn: () => { SLMap.gpsSet(true); if (SLMap.gps.mode === 'tap') { ACT.gpsFix(); return; } liveMap(); if (SLMap.gps.err) say(SLMap.gps.err); },
  gpsSet: el => { SLMap.gpsSet(el.dataset.v === '1'); render(); },
  gpsMode: el => { SLMap.gpsMode(el.dataset.v); render(); },
  /** Battery saver: take one position now. The distances show from where you stand for a minute, then go back to the ball. */
  gpsFix: async () => {
    if (!SLMap.gps.want) SLMap.gpsSet(true);
    put($('#gpsBar'), '<span>GPS<b>…</b></span>');
    const fx = await SLMap.locate(8000); liveMap();
    if (!fx) say(SLMap.gps.err || 'No GPS position yet. Step into the open and try again.');
    tapTick();
  },
  mapView: async el => {
    const v = el.dataset.v, g = SLMap.gps;
    if (v === 'me' && g.mode === 'tap') {
      if (!g.want) SLMap.gpsSet(true);
      if (!SLMap.fresh() || Date.now() - g.fix.t > 5000) { say('Getting your position…'); await SLMap.locate(8000); await calm(); render(); tapTick(); }
      SLMap.view('me'); return;
    }
    if (v === 'me' && !g.want) { SLMap.gpsSet(true); liveMap(); say('Allow location when the phone asks, then tap Me again.'); return; }
    SLMap.view(v);
  },
  markBall: async () => {
    const r = curRound(), h = curHole(), geo = h && geoOf(holeDef(h)); if (!geo || h.done) return;
    if (!SLMap.gps.want) { SLMap.gpsSet(true); liveMap(); }
    delete padFor(r, S.ui.hole).askH; const job = S.ui.mark = { key:padFor(r, S.ui.hole).key, then:'' }, cen = SLMap.centroid(geo.g), away = f => SLMap.dist(f.ll, cen), off = f => f.acc * SLMap.YD;
    const on = () => S.ui.mark === job && curHole() === h && !h.done && !!S.ui.pad && S.ui.pad.key === job.key;          // false once anything was done by hand: a pin placed, a distance typed, the shot saved
    say('Getting your position…');
    // A position a few seconds old shows at once, as a pin still being checked. It is saved only when the GPS has confirmed it, or the app has said how old it is.
    const was = SLMap.gps.fix, age = was ? Date.now() - was.t : Infinity;
    if (age >= 1500 && age < 8000 && away(was) <= 900) { setBall(was.ll, true, true); say('Checking the position…'); }
    const fx = await SLMap.locate(8000); await calm(); if (!on()) return;
    const far = fx ? away(fx) : 0;
    if (!fx || far > 900) {
      if (S.ui.pad.soft) ACT.clearBall();
      S.ui.mark = null;
      say(!fx ? SLMap.gps.err || 'No GPS position yet. Step into the open and try again, or tap the photo where the ball is.' : off(fx) > 550 ? 'Your phone is sharing only a rough location. Turn on Precise Location for this app in the phone\'s settings, or tap the photo where the ball is.'
        : `GPS puts you ${far > 3000 ? Math.round(far / 1760) + ' miles' : yds(far) + ' yards'} from this green. Tap the photo where the ball finished instead.`);
      return;
    }
    const lie0 = S.ui.pad.g ? S.ui.pad.lie : ''; setBall(fx.ll, false, true); if (job.then || S.ui.pad.lie !== lie0) swapped = performance.now(); { const m = $('#dockMsg') || $('#markMsg'); if (m) tell(m.textContent); }
    if (job.then) { const old = ageOf(fx), wide = off(fx) > 18, n = h.shots.length; S.ui.mark = null; SUB[job.then](); if ((old || wide) && h.shots.length > n) say(old ? `Saved with a GPS position ${old} seconds old. If you had walked since, undo the shot and mark the ball again.` : `Saved with a GPS position good to only about ${yds(off(fx))} yards. If that is too rough, undo the shot and mark the ball again.`); return; }          // Save shot was tapped while the pin was still being checked
    const old = ageOf(fx), poor = off(fx) > 18 ? `GPS is only good to about ${yds(off(fx))} yards right now. If the pin looks off, tap it and then drag it.` : '';
    if (old || poor) say([old ? `The newest GPS position is ${old} seconds old. If you have walked since, remove the pin and mark again.` : '', poor].filter(Boolean).join(' '));
    if (off(fx) > 12 || old) {          // the first position after unlocking is often a poor one: take a clearly better one if it comes while nothing else has been done
      const b = await SLMap.better(old ? { t:Date.now() - 2500, acc:Math.max(fx.acc, 11) / 0.6 } : fx, 6000); await calm();
      if (b && on() && away(b) <= 900) { const lie1 = S.ui.pad.lie; setBall(b.ll, false, true); if (S.ui.pad.lie !== lie1) swapped = performance.now(); say(`Pin moved to a better position, good to about ${yds(off(b))} yards.`); }
    }
    if (S.ui.mark === job) S.ui.mark = null;
  },
  clearBall: () => { const p = S.ui.pad; if (!p) return; S.ui.mark = null; delete p.g; delete p.gps; delete p.askH; if (!p.lieOwn) { const h = curHole(); p.lie = firstLie(h, startPos(h)); } delete p.lieOwn; p.err = ''; p.gft = p.soft = 0; p.d = ''; if (p.after && p.cAuto) { p.c = ''; p.cAuto = p.after = false; } render(); },
  markTee: async () => {
    const h = curHole(), geo = h && geoOf(holeDef(h)); if (!geo || h.shots.length) return;
    if (!SLMap.gps.want) { SLMap.gpsSet(true); liveMap(); }
    say('Getting your position…'); const box = $('#pad-d0'), typed0 = box ? box.value : '';
    let fx = await SLMap.locate(8000); if (curHole() !== h || h.shots.length) return; if (fx && fx.acc * SLMap.YD > 12) { say('The GPS is still rough. Stand still for a moment…'); fx = await SLMap.better(fx, 6000) || newest(fx); } await calm();
    if (curHole() !== h || h.shots.length) return; const now0 = $('#pad-d0'), own = now0 && now0.value !== typed0 ? now0.value : '';
    if (!fx) { say(SLMap.gps.err || 'No GPS position yet. Try again in a moment.'); return; }
    if (SLMap.dist(fx.ll, SLMap.centroid(geo.g)) > 900) { say('GPS puts you too far from this hole to be on its tee.'); return; }
    const ty = h.ty; let note = setTee(curRound(), h, geo, fx.ll); const old = ageOf(fx);
    if (own && S.ui.pad) { S.ui.pad.d0 = own; if (ty) h.ty = ty; else delete h.ty; CH.padD0(); note = 'Tee marked for this round. The yards you typed stay.'; } touchRound(S.ui.roundId); render(); say([note, old ? `The newest GPS position is ${old} seconds old: if you have walked since, tap it again.` : '', fx.acc * SLMap.YD > 12 ? `GPS is only good to about ${yds(fx.acc * SLMap.YD)} yards right now: check Hole plays.` : ''].filter(Boolean).join(' '));
  },
  resetTee: () => {
    const r = curRound(), h = curHole(), geo = h && geoOf(holeDef(h)); if (!geo || !h.tg) return;
    delete h.tg; delete h.ty;
    const a = S.ui.aim; if (a && a.on && a.src === 'spot' && !h.shots.length) { a.from = teeOf(h, geo); a.pt = null; }
    if (!quickOn(r, h) && !h.shots.length) { const p = padFor(r, S.ui.hole); p.d0 = String(startPos(h).d || ''); delete p.d0t; resuggest(h, p); }
    touchRound(S.ui.roundId); render();
  },
  aimToggle: () => {
    const r = curRound(), h = curHole(), geo = h && geoOf(holeDef(h)); if (!geo || h.done || hush(r)) return;
    const key = `${r.id}:${S.ui.hole}:${h.shots.length}`, a = S.ui.aim;
    if (a && a.on && a.key === key) { S.ui.aim = null; render(); return; }
    const fx = SLMap.fresh(), near = fx && SLMap.dist(fx.ll, SLMap.centroid(geo.g)) < 900, from = near ? fx.ll : spotOf(h, geo);
    if (!from) { say('The map does not know where the ball is. Turn on GPS, or mark the last shot on the photo first.'); return; }
    S.ui.aim = { on:true, key, from, src: near ? 'gps' : 'spot', club:'', pt:null }; render(); SLMap.view('shot');
  },
  aimBest: () => { if (S.ui.aim) { S.ui.aim.pt = null; render(); } },
  aimSave: el => {
    const r = curRound(), h = curHole(), x = h && holeDef(h), geo = geoOf(x), a = geo && aimState(r, S.ui.hole, geo); if (!a) return;
    x.plan.club = a.club.id; x.plan.ag = a.pt; x.plan.at = Date.now(); x.plan.up = Date.now(); x.plan.aim = aimWords({ tee:true, from:a.from, cen:SLMap.centroid(geo.g) }, a.pt).replace(/^./, s => s.toUpperCase());
    touchCourses(); el.textContent = 'Saved to the plan'; el.disabled = true;
  },
  mapEd: el => {
    const c = courseById(el.dataset.cid) || curCourse(); if (!c) return;
    const first = c.holes.findIndex(x => !geoOf(x)), n = +el.dataset.n || (first < 0 ? 1 : first + 1), x = c.holes[n - 1];
    S.ui.courseId = c.id; S.ui.mapEd = { cid:c.id, n, tool: el.dataset.tool || (x && x.geo && SLMap.ok(x.geo.t) ? 'green' : 'tee'), hz:null, back: el.dataset.back === 'plan' ? 'plan' : el.dataset.back ? 1 : 0, hist:[] };
    go('courses');
  },
  mapEdClose: () => { const ed = S.ui.mapEd; dropBits(); S.ui.mapEd = null; if (ed && ed.back === 'plan') { S.ui.gp = { cid:ed.cid, n:ed.n }; render(); window.scrollTo(0, 0); return; } if (ed && ed.back && curRound()) go('rounds'); else { render(); window.scrollTo(0, 0); } },
  mapEdHole: el => { const e = editHole(), n = +el.dataset.n; if (!e || !e.c.holes[n - 1]) return; dropBits(); const x = e.c.holes[n - 1]; e.ed.n = n; e.ed.hz = null; e.ed.hist = []; if (e.ed.tool !== 'haz' || !geoOf(x)) e.ed.tool = x.geo && SLMap.ok(x.geo.t) ? 'green' : 'tee'; render(); },
  mapTool: el => { if (S.ui.mapEd) { dropBits(); S.ui.mapEd.tool = el.dataset.v; S.ui.mapEd.hz = null; render(); } },
  /** Undo. A hole that had the pins that come with the app has them again, and is not taken for one the golfer mapped (u). */
  mapUndo: () => { const e = editHole(); if (!e || !(e.ed.hist || []).length) return; const [t, g, h, k, u, up, hu] = JSON.parse(e.ed.hist.pop()), x = e.x.geo = Object.assign(e.x.geo || {}, { t, g, u, up, hu }); ['u', 'up', 'hu'].forEach(k => { if (!x[k]) delete x[k]; }); if (h) e.x.geo.h = h; else delete e.x.geo.h; e.ed.hz = k; touchCourses(); render(); },
  hazNew: el => { const v = el.dataset.v, e0 = editHole(); if (v === 'l' && !(e0 && geoOf(e0.x))) { say('Outline the green first. The app needs it to know which side of the line is out of bounds.'); return; } dropBits(); editChange((geo, e) => { geo.h = (geo.h || []).concat([v === 'l' ? { k:'o', p:[], ln:[] } : { k:v, p:[] }]); e.ed.hz = geo.h.length - 1; }); },
  hazFlip: () => editChange((geo, e) => { const z = (geo.h || [])[e.ed.hz]; if (!z || !z.ln) return; if (z.fl) delete z.fl; else z.fl = 1; beyond(z, geo, z.ln); }),
  hazPick: el => { const e = editHole(), i = +el.dataset.i; if (!e) return; const z = (e.x.geo.h || [])[i]; dropBits(); const at = (e.x.geo.h || []).indexOf(z); e.ed.hz = e.ed.hz === at || at < 0 ? null : at; render(); },
  hazDone: () => { const e = editHole(); if (!e) return; dropBits(); e.ed.hz = null; render(); },
  hazDel: () => editChange((geo, e) => { if (e.ed.hz == null) return; geo.h = (geo.h || []).filter((z, i) => i !== e.ed.hz); if (!geo.h.length) delete geo.h; e.ed.hz = null; }),
  mapClearGreen: () => editChange(geo => { geo.g = []; }),
  mapHere: async el => {
    const e = editHole(); if (!e) return; const n0 = e.ed.n;
    if (!SLMap.gps.want) { SLMap.gpsSet(true); liveMap(); }
    say('Getting your position…');
    let fx = await SLMap.locate(8000); if (S.ui.mapEd !== e.ed || e.ed.n !== n0) return; if (fx && fx.acc * SLMap.YD > 12) { say('The GPS is still rough. Stand still for a moment…'); fx = await SLMap.better(fx, 6000) || newest(fx); } await calm();
    if (S.ui.mapEd !== e.ed || e.ed.n !== n0) return;
    if (!fx) { say(SLMap.gps.err || 'No GPS position yet. Try again in a moment.'); return; }
    const old = ageOf(fx);
    if (el.dataset.v === 'tee') editChange(geo => { geo.t = fx.ll; }); else editChange(geo => { geo.g = SLMap.circle(fx.ll, 13, 10); });
    SLMap.view('hole');
    const wide = fx.acc * SLMap.YD > 12 ? `GPS is only good to about ${yds(fx.acc * SLMap.YD)} yards right now. Tap it again when it is better.` : ''; if (old || wide) say([old ? `The newest GPS position is ${old} seconds old. If you have walked since, tap it again.` : '', wide].filter(Boolean).join(' '));
  },
  saveMapFile: async () => {
    const msg = $('#mapFileMsg');
    try { const r = await saveFile(`WEEK course map ${today()}.json`, mapText(), 'application/json'); if (msg) msg.textContent = r === 'saved' ? 'Map file saved. Look in your Downloads folder.' : r === 'shared' ? 'Done.' : ''; }
    catch (e) { if (msg) msg.textContent = "Couldn't save a file here."; }
  },
  namedOff: () => { renamed = false; try { localStorage.setItem(NAMED, '1'); } catch (e) { /* said again the next time */ } render(); },
  penHole: el => {
    const c = courseById(el.dataset.cid), n = +el.dataset.n, x = c && c.holes[n - 1]; if (!x) return; const g = geoOf(x);
    S.ui.courseId = c.id; S.ui.mapEd = null; S.ui.editCard = false; S.ui.gp = g && SLMap.ok(g.t) ? { cid:c.id, n } : null; S.ui.openHole = S.ui.gp ? null : n; go('courses');
  },
  jump: el => { const e = document.getElementById(el.dataset.v); if (e) e.scrollIntoView({ block:'start' }); },
  readyAdd: el => {
    const c = readyList().find(x => x.id === el.dataset.id); if (!c) return;
    S.courses.list.push({ id:c.id, name:c.name, defaultTee:c.defaultTee, tees:c.tees.map(t => ({ name:t.name, yards:t.yards.slice() })), holes:c.holes.map(x => ({ par:x.par, hcp:x.hcp, plan:{ club:'', aim:'', avoid:'', notes:'' } })) });
    S.ui.courseId = c.id; S.ui.editCard = false; S.ui.openHole = null; S.ui.confirm = null; mergeGeo(); touchCourses(); render(); window.scrollTo(0, 0); tell(`${c.name} is in your courses.`);
  },
  hintOff: () => { try { localStorage.setItem('strokeLedger.hint', '1'); } catch (e) { /* ignore */ } render(); },
  rescueSave: async () => { await doBackup($('#rescueMsg')); },
  badSave: async () => { const m = $('#badMsg'); try { const r = await saveFile(`WEEK unreadable data ${today()}.txt`, badText(), 'text/plain'); if (m) m.textContent = r === 'cancelled' ? '' : 'Saved.'; } catch (e) { if (m) m.textContent = "Couldn't save a file here."; } },
  badDrop: () => { try { localStorage.removeItem(LS_BAD); } catch (e) { /* ignore */ } render(); },
  bagSetup: () => { go('setup'); const el = $('#bagCard'); if (el) el.scrollIntoView({ block:'start' }); },
  bagKeep: () => { try { localStorage.setItem(BAG_HINT, '1'); } catch (e) { /* ignore */ } render(); },
  sideAll: () => { const v = readSide(($('#bag-side-all') || {}).value || ''); if (v == null) return; S.settings.bag.forEach(c => { if (+c.carry > 0 && c.id !== putterId()) c.side = v; }); touchSettings(); render(); },
  useGps: el => {
    const m = measuredClubs()[el.dataset.c], k = club(el.dataset.c); if (!m || !k || m.nFull < GPS_MIN.d) return;
    const ratio = +k.total > 0 && +k.carry > 0 ? +k.carry / +k.total : 0.94, old = `carry ${k.carry}, total ${k.total}, ± ${k.lat} and ± ${k.depth}`;
    k.total = Math.round(m.typ); k.carry = Math.round(m.typ * ratio); delete k.roll;
    if (m.nLat >= GPS_MIN.side) k.side = Math.abs(m.bias) > 2 * m.sd / Math.sqrt(m.nLat) ? Math.round(m.bias) : 0;          // a side only when the numbers show it clearly; with that many shots and no clear side there is none
    if (m.nLat >= GPS_MIN.pat) k.lat = Math.max(2, Math.round(+k.side ? m.sd : m.lat));          // with a usual miss in the bag the ± is the spread around it, not around the aim
    if (m.nDep >= GPS_MIN.pat) k.depth = Math.max(2, Math.round(m.dep));
    S.settings.bagEstimated = false; S.ui.bagSaid = `${k.name} in your bag is now carry ${k.carry}, total ${k.total}, ± ${k.lat} and ± ${k.depth}. It was ${old}.`; touchSettings(); render();
  }
});
Object.assign(CH, {
  aimClub: el => { if (S.ui.aim) { S.ui.aim.club = el.value; S.ui.aim.pt = null; render(); } },
  mapFile: async el => {
    const f = el.files && el.files[0]; if (!f) return;
    let t = '';
    try { const r = loadMapText(await f.text()); t = r.holes ? `Loaded ${r.holes} hole${r.holes > 1 ? 's' : ''} on ${r.cs} course${r.cs > 1 ? 's' : ''}${r.hz ? `, with ${r.hz} outline${r.hz > 1 ? 's' : ''} of water, sand, trees or boundary` : ''}.${r.over ? ` ${r.over} of them took the place of pins you had set yourself.` : ''}` : 'That file has nothing new for the courses in this app.'; }
    catch (e) { t = 'That file is not a WEEK course map.'; }
    render(); const msg = $('#mapFileMsg'); if (msg) msg.textContent = t;
  }
});
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && !el.disabled && ACT[el.dataset.act]) ACT[el.dataset.act](el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-ch]'); if (!el || !CH[el.dataset.ch]) return;
  if (el.tagName === 'SELECT') finger = false;          // its list took the end of the press with it: nothing is on its way
  if (drawing) { told.push(() => CH[el.dataset.ch](el, e)); return; }
  wait = finger; try { CH[el.dataset.ch](el, e); } finally { wait = false; } });
document.addEventListener('focusin', e => { const b = e.target; if (drawing) return;          // the app put the cursor back itself: what is typed next goes on where it was
  if (b.matches && b.matches('#pad-d,#pad-d0,#ed-d,#ed-d0,#q-yds') && b.value) setTimeout(() => { if (document.activeElement === b) try { b.setSelectionRange(0, b.value.length); } catch (x) { /* not a text field */ } }, 0); });
document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && IN[el.dataset.in]) IN[el.dataset.in](el, e); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'pad-d') { e.preventDefault(); SUB.addShot(); } });          // the change of the number redraws the form in the middle of being sent
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target.closest('[data-sub]'); if (f && SUB[f.dataset.sub]) SUB[f.dataset.sub](f); });
document.addEventListener('pointermove', e => {
  const box = e.target.closest && e.target.closest('#teeBox'), tip = $('#teeTip'); if (!tip) return;
  if (!box || !lastTee) { tip.hidden = true; return; }
  const svg = box.querySelector('svg'), rc = svg.getBoundingClientRect(), lim = Math.max(...lastTee.map(r => r.plan.lim));
  const fx = (e.clientX - rc.left) / rc.width * lastTeeW, a = Math.round((fx - 40) / (lastTeeW - 50) * 2 * lim - lim);
  if (a < -lim || a > lim) { tip.hidden = true; return; }
  tip.hidden = false;
  tip.innerHTML = `<b>Aim ${a === 0 ? 'centre' : Math.abs(a) + (a < 0 ? ' left' : ' right')}</b><br>` + lastTee.map(r => { const c = r.plan.curve.find(x => x.a === a); return c ? `${esc(r.c.name)} ${c.v.toFixed(2)}` : ''; }).filter(Boolean).join('<br>');
});
{ let lastW = window.innerWidth; window.addEventListener('resize', () => { const slot = $('#mapSlot'); if (slot && curRound() && S.ui.view === 'rounds') sizePhoto(slot); if (window.innerWidth === lastW) return; lastW = window.innerWidth; later('rz', () => { if (S.ui.view === 'stats' || S.ui.view === 'aim' || S.ui.view === 'guide') render(); }, 200); }); }
window.addEventListener('storage', e => { if (e.key === LS && takeOther(e.newValue, true)) calm().then(render); });
document.addEventListener('visibilitychange', wake); window.addEventListener('pageshow', wake); window.addEventListener('focus', wake);
document.addEventListener('visibilitychange', () => { if (document.hidden) { markNow(); keepPlace(); const e = document.activeElement; if (e && e.matches('#r-notes,#pl-notes,#pl-aim,#pl-avoid') && CH[e.dataset.ch]) CH[e.dataset.ch](e); } holdScreen(); }); window.addEventListener('pagehide', keepPlace);
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS.includes(v) && v !== S.ui.view) { S.ui.view = v; S.ui.confirm = null; render(); } });

loadLocal(); takePlace();
try { if (localStorage.getItem(PRAC)) { localStorage.removeItem(PRAC); S.ui.pracEnd = true; } } catch (e) { /* no storage */ }
{ const v = location.hash.slice(1); if (VIEWS.includes(v)) S.ui.view = v; }
render();
if (MAPS) setTimeout(() => SLMap.lib().catch(() => {}), 0);          // the first screen is up: now the map library, so that it is there when a round is opened
storedYet();
initCloud();
})();
