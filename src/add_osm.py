#!/usr/bin/env python3
"""Makes the map of a course from OpenStreetMap: tee, green, water, sand and fairway, hole by hole.

    python3 src/add_osm.py <answer.json> <course id>            shows what it finds, next to the scorecard
    python3 src/add_osm.py <answer.json> <course id> --write    and puts it in src/geo.json

answer.json is what the Overpass service gives for everything tagged golf=*, leisure=golf_course and natural=water around the club ("out body geom").
The scorecard comes from src/ready.json. A hole is only taken when OpenStreetMap has its line of play and its green, and what it measures is shown next to the card.
A course that is in src/geo.json already keeps its tees and greens: it gets the water that lies along its holes.
The edge of the club in OpenStreetMap is left out on purpose. It is not where out of bounds is: a hole in the middle of the property can have it, and a hole along the fence may not.
The data is (c) OpenStreetMap contributors, under the Open Database License: the app says so on the map and README.md says so too.
"""
import json, math, os, sys
SRC = os.path.dirname(os.path.abspath(__file__)); YD = 1.0936132983; R = 6371008.8 * YD
S = lambda *a: os.path.join(SRC, *a)

# ---------- plane geometry in yards, around a point ----------
class Flat:
    def __init__(self, o): self.o = o; self.k = math.cos(math.radians(o[0]))
    def xy(self, p): return (math.radians(p[1] - self.o[1]) * self.k * R, math.radians(p[0] - self.o[0]) * R)
    def ll(self, q): return [round(self.o[0] + math.degrees(q[1] / R), 6), round(self.o[1] + math.degrees(q[0] / R / self.k), 6)]
dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
def area(P): return sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))) / 2
def centroid(P):
    a = area(P)
    if abs(a) < 1e-6: return (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
    cx = cy = 0
    for i in range(len(P)):
        p, q = P[i], P[(i + 1) % len(P)]; c = p[0] * q[1] - q[0] * p[1]; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c
    return (cx / (6 * a), cy / (6 * a))
def inside(p, P):
    r = False
    for i in range(len(P)):
        a, b = P[i], P[i - 1]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: r = not r
    return r
def near(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]; L = dx * dx + dy * dy; t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) if L else 0
    q = (a[0] + t * dx, a[1] + t * dy); return dist(p, q), t, q
def to_line(p, line):
    """How far p is from a line, and how far along it."""
    best, run = (1e9, 0), 0
    for a, b in zip(line, line[1:]):
        d, t, _ = near(p, a, b)
        if d < best[0]: best = (d, run + t * dist(a, b))
        run += dist(a, b)
    return best
length = lambda line: sum(dist(a, b) for a, b in zip(line, line[1:]))
def thin(P, tol, closed=True):
    """Fewer points, never more than tol yards from the drawn edge."""
    if len(P) < 4: return P
    def dp(Q):
        if len(Q) < 3: return Q
        d, k = max((near(Q[i], Q[0], Q[-1])[0], i) for i in range(1, len(Q) - 1))
        return dp(Q[:k + 1])[:-1] + dp(Q[k:]) if d > tol else [Q[0], Q[-1]]
    if not closed: return dp(P)
    k = max(range(len(P)), key=lambda i: dist(P[0], P[i])); return dp(P[:k + 1])[:-1] + dp(P[k:] + [P[0]])[:-1]
def fit(P, most, tol=0.8):
    Q = thin(P, tol)
    while len(Q) > most: tol *= 1.3; Q = thin(P, tol)
    return Q
def cut(P, a, b):
    """The parts of an outline on the left of the line a-b. A crooked pond can fall into several pieces."""
    side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); s = [side(p) or 1e-9 for p in P]; N = len(P)
    if all(x > 0 for x in s): return [P]
    if all(x < 0 for x in s): return []
    ways, go = [], next(i for i in range(N) if s[i - 1] < 0 < s[i])          # each stretch on the left, with the points where it comes in and goes out
    for k in range(N):
        i = (go + k) % N; q, r = P[i - 1], P[i]
        if s[i - 1] * s[i] < 0: f = s[i - 1] / (s[i - 1] - s[i]); x = (q[0] + f * (r[0] - q[0]), q[1] + f * (r[1] - q[1]))
        if s[i - 1] < 0 < s[i]: ways.append([x])
        elif s[i] < 0 < s[i - 1]: ways[-1].append(x)
        if s[i] > 0: ways[-1].append(r)
    i = go; q, r = P[i - 1], P[i]          # the first stretch closes where the walk began
    along = lambda x: (x[0] - a[0]) * (b[0] - a[0]) + (x[1] - a[1]) * (b[1] - a[1]); ends = sorted([(along(w[0]), n, 0) for n, w in enumerate(ways)] + [(along(w[-1]), n, 1) for n, w in enumerate(ways)])
    mate = {}
    for k in range(0, len(ends) - 1, 2): mate[ends[k][1:]] = ends[k + 1][1:]; mate[ends[k + 1][1:]] = ends[k][1:]          # along the cut, in and out take turns
    out, left = [], set(range(len(ways)))
    while left:
        n = first = min(left); ring = []
        while n in left:
            left.discard(n); ring += ways[n]; m, end = mate.get((n, 1), (first, 0)); n = m if end == 0 else first
        if len(ring) >= 3: out.append(ring)
    return out
def clip(P, box):
    """The parts of an outline inside a convex box (corners in order)."""
    if area(box) < 0: box = box[::-1]
    out = [P]
    for i in range(len(box)): out = [q for r in out for q in cut(r, box[i], box[(i + 1) % len(box)])]
    return out
def ditch(line, wide):
    """A stream that is only a line in OpenStreetMap, as a strip."""
    L, Rt = [], []
    for i, p in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]; d = dist(a, b) or 1; n = ((b[1] - a[1]) / d * wide / 2, -(b[0] - a[0]) / d * wide / 2); Rt.append((p[0] + n[0], p[1] + n[1])); L.append((p[0] - n[0], p[1] - n[1]))
    return Rt + L[::-1]

def rings(e, F):
    """The outer edges of an area. A relation can hold several, in pieces that have to be joined."""
    g = lambda m: [F.xy((p['lat'], p['lon'])) for p in m['geometry'] if p]
    if e['type'] == 'way': return [g(e)] if e.get('geometry') and len(e['geometry']) > 3 else []
    bits = [g(m) for m in e.get('members', []) if m.get('role') in ('outer', '') and m.get('geometry')]; out = []
    while bits:
        r = bits.pop(0); go = True
        while go and dist(r[0], r[-1]) > 1:
            go = False
            for i, b in enumerate(bits):
                if dist(r[-1], b[0]) < 1: r = r + b[1:]; bits.pop(i); go = True; break
                if dist(r[-1], b[-1]) < 1: r = r + b[::-1][1:]; bits.pop(i); go = True; break
        if len(r) > 3: out.append(r)
    return out
open_ring = lambda P: P[:-1] if dist(P[0], P[-1]) < 0.5 else P

def around(play):
    """A box around a hole, 110 yards to each side and 45 past the ends, and the way down the middle in steps of 6 yards."""
    a = max(((p, q) for p in play for q in play), key=lambda x: dist(*x)); d = dist(*a); u = ((a[1][0] - a[0][0]) / d, (a[1][1] - a[0][1]) / d); v = (-u[1], u[0])
    us = [p[0] * u[0] + p[1] * u[1] for p in play]; vs = [p[0] * v[0] + p[1] * v[1] for p in play]; u0, u1, v0, v1 = min(us) - 45, max(us) + 45, min(vs) - 110, max(vs) + 110
    walk = [play[0]]
    for p, q in zip(play, play[1:]): m = max(1, int(dist(p, q) / 6)); walk += [(p[0] + (q[0] - p[0]) * k / m, p[1] + (q[1] - p[1]) * k / m) for k in range(1, m + 1)]
    return [(x * u[0] + y * v[0], x * u[1] + y * v[1]) for x, y in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))], walk, lambda P: min(min(near(q, P[i], P[i - 1])[0] for i in range(len(P))) if not inside(q, P) else 0 for q in walk)
FIX = json.load(open(S('osm_fixes.json'), encoding='utf-8')); ident = lambda e: f"{e['type']}/{e['id']}"
def all_water(ans, F):
    """Ponds, rivers, marshes, and the streams and ditches that are drawn as a line."""
    out = []
    for e in ans:
        g = e.get('tags') or {}; me = ident(e); by = FIX['move'].get(me, [0, 0])[:2]
        if me in FIX['gone']: continue
        if 'water' in str(g.get('golf')) or g.get('natural') in ('water', 'wetland'): out += [(me, [(p[0] + by[0], p[1] + by[1]) for p in open_ring(r)]) for r in rings(e, F)]
        elif g.get('waterway') in ('stream', 'ditch', 'drain', 'canal') and not g.get('tunnel') and e.get('geometry'): out.append((me, ditch(thin([F.xy((p['lat'], p['lon'])) for p in e['geometry'] if p], 1.5, False), 4)))
    return sorted(out, key=lambda x: -abs(area(x[1])))
def ponds(water, play, F, cid, n):
    """The water within 70 yards of a hole, cut to the box around it. The same pond can be in OpenStreetMap twice, as water and as a water hazard, and a stream runs through its ponds."""
    box, _, edge_near = around(play); kept, out = [], []
    for me, P in water:
        if f'{cid} {n}' in FIX['not_on'].get(me, []): continue
        for Q in clip(P, box):
            if len(Q) < 3 or abs(area(Q)) < 25 or edge_near(Q) > 70: continue
            if sum(any(inside(q, K) for K in kept) for q in Q) > 0.7 * len(Q): continue          # it lies in water that is there already
            kept.append(Q); out.append(('w', fit(Q, 40), me))
    for a in FIX['add'].get(cid, {}).get(str(n), []):
        c = F.xy(a['at']); out.append((a['k'], [(c[0] + a['r'] * math.cos(k * math.pi / 5), c[1] + a['r'] * math.sin(k * math.pi / 5)) for k in range(10)], 'by hand'))
    return out

def add_water(ans, geo, cid):
    c = geo['courses'][cid]; F = Flat(c['loc']); water = all_water(ans, F); n = 0
    for i, h in enumerate(c['holes']):
        if not h or not h.get('t'): continue
        w = [{'k': 'w', 'p': [F.ll(p) for p in P]} for _, P, _ in ponds(water, [F.xy(h['t']), centroid([F.xy(p) for p in h['g']])], F, cid, i + 1)]; rest = [z for z in h.get('h', []) if z['k'] != 'w']
        h.pop('h', None)
        if w or rest: h['h'] = w + rest
        n += len(w); print(f"  {i + 1}: {len(w)} water") if w else None
    print(f'{cid}: {n} outlines of water')

def main():
    ans = json.load(open(sys.argv[1], encoding='utf-8'))['elements']; cid = sys.argv[2]
    card = next((c for c in json.load(open(S('ready.json'), encoding='utf-8'))['courses'] if c['id'] == cid), None); geo = json.load(open(S('geo.json'), encoding='utf-8'))
    def save(): json.dump(geo, open(S('geo.json'), 'w', encoding='utf-8', newline='\n'), indent=1); print('  wrote src/geo.json; now run src/build.py')
    if not card:
        add_water(ans, geo, cid); return save() if '--write' in sys.argv else None
    F = Flat(card['loc'])
    tag = lambda e, k: (e.get('tags') or {}).get(k)
    of = lambda *kinds: [(ident(e), open_ring(r)) for e in ans if tag(e, 'golf') in kinds and ident(e) not in FIX['gone'] for r in rings(e, F)]
    greens, bunkers, fairways = [r for _, r in of('green')], of('bunker'), [r for _, r in of('fairway')]
    water = all_water(ans, F)
    tees = [(centroid(r), str(tag(e, 'ref') or '')) for e in ans if tag(e, 'golf') == 'tee' for r in (rings(e, F) or ([[F.xy((e['lat'], e['lon']))]] if e['type'] == 'node' else []))]
    yards = next(t for t in card['tees'] if t['name'] == card['defaultTee'])['yards']; holes = [None] * len(card['holes']); bad = 0; used = []
    print(f"{card['name']}: greens {len(greens)}, tees {len(tees)}, water {len(water)}, sand {len(bunkers)}, fairways {len(fairways)}")
    todo = []; order = sorted((e for e in ans if tag(e, 'golf') == 'hole'), key=lambda e: int(tag(e, 'ref') or 0))
    for late, e in [(False, e) for e in order] + [(True, e) for e in order]:
        if late and e not in todo: continue
        n = int(tag(e, 'ref') or 0)
        if not 1 <= n <= len(holes) or not e.get('geometry'): continue
        line = [F.xy((p['lat'], p['lon'])) for p in e['geometry']]
        g = min(greens, key=lambda P: 0 if inside(line[-1], P) else min(near(line[-1], P[i], P[i - 1])[0] for i in range(len(P))), default=None)
        if g is None or not (inside(line[-1], g) or dist(centroid(g), line[-1]) < 30): print(f'  {n}: no green'); bad += 1; continue
        c = centroid(g); body = line[:-1] + [c]
        # the tee: of all the boxes behind the line of play, the one that measures nearest to the card
        def plays(t):
            d, along = to_line(t, body); L = length(body)
            return dist(t, body[1]) + L - dist(body[0], body[1]) if along <= 0.5 else L - along          # behind the start of the line, or beside it
        w = ((body[1][0] - body[0][0]) / dist(body[0], body[1]), (body[1][1] - body[0][1]) / dist(body[0], body[1]))
        def box_of(t, wide=28):          # a tee of this hole: beside the first part of the line, or up to 130 yards straight behind its start
            d, along = to_line(t, body); r = (t[0] - body[0][0], t[1] - body[0][1]); back, across = -(r[0] * w[0] + r[1] * w[1]), abs(r[0] * w[1] - r[1] * w[0])
            return (across < wide and back < 130) if along <= 0.5 else (d < 30 and along < 0.45 * length(body))
        mine = [t for t, r in tees if dist(t, c) > 60 and r in ('', str(n))]; fits = lambda b: abs(b[1] - yards[n - 1]); slack = max(12, 0.06 * yards[n - 1])
        boxes = [(t, plays(t)) for t in mine if box_of(t)] or [(body[0], length(body))]
        if min(map(fits, boxes)) > slack:
            if not late: todo.append(e); continue
            boxes += [(t, plays(t)) for t in mine if box_of(t, 90) and all(dist(t, q) > 3 for q in used)]
        t, L = min(boxes, key=fits); used.append(t); play = [t] + [p for i, p in enumerate(body) if i and to_line(p, body)[1] > to_line(t, body)[1] + 1]
        off = L - yards[n - 1]; flag = '' if abs(off) <= slack else '   <-- not the card'
        box, walk, edge_near = around(play); haz = ponds(water, play, F, cid, n)
        for me, P in bunkers:
            if f'{cid} {n}' not in FIX['not_on'].get(me, []) and (edge_near(P) < 40 or dist(centroid(P), c) < 45): haz.append(('s', fit(P, 9 if abs(area(P)) < 400 else 40, 1), me))
        for P in fairways:
            for Q in clip(P, box):
                if sum(inside(w, Q) for w in walk) >= max(4, len(walk) * 0.06): haz.append(('f', fit(Q, 36), ''))
        holes[n - 1] = {'t': F.ll(t), 'g': FIX['green'].get(f'{cid} {n}') or [F.ll(p) for p in fit(g, 16, 0.5)]}
        h = [{'k': k, 'p': [F.ll(p) for p in P]} for k, P, _ in haz if len(P) >= 3]
        if h: holes[n - 1]['h'] = h
        cnt = {k: sum(1 for z in haz if z[0] == k) for k in 'wsf'}; bad += bool(flag)
        print(f"  {n:2}: par {card['holes'][n - 1]['par']} card {yards[n - 1]}  plays {L:.0f} ({off:+.0f}) of {sorted(round(b[1]) for b in boxes)}  straight {dist(t, c):.0f}  green {abs(area(g)):.0f} sq yd  {cnt}{flag}")
        if '--ids' in sys.argv: print('       ', ' '.join(f"{k}{sum(1 for y in haz[:i + 1] if y[0] == k)}={me}" for i, (k, _, me) in enumerate(haz) if me))
    got = sum(1 for h in holes if h); size = len(json.dumps(holes, separators=(',', ':')))
    print(f"  {got} of {len(holes)} holes, {bad} to look at, {size} characters")
    if '--write' in sys.argv: geo['courses'][cid] = {'loc': card['loc'], 'holes': holes}; save()
main()
