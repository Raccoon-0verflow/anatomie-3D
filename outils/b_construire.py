"""Étape B : tmp/brut.pkl -> models/*.json (géométrie quantifiée, poids d'animation, fibres).
Usage : python b_construire.py tmp/brut.pkl TA2.csv ../models"""
import sys, re, json, pickle, base64, os, collections, time
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
import os_rig as R
from muscles_os import os_de, RENOMME, NAPPES, MEDIANES
from noms import francais
SRC, TA, OUT = sys.argv[1:4]
S = pickle.load(open(SRC, 'rb')); t0 = time.time()
for s in S: s['nom'] = RENOMME.get(s['nom'], s['nom'])
fr = francais(TA)
nrm = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-20)
def normales(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.zeros_like(v)
    for k in range(3): np.add.at(o, f[:, k], n)
    return nrm(o)
def compact(v, f, *a):
    u = np.unique(f); ix = np.zeros(len(v), int); ix[u] = np.arange(len(u)); return (v[u], ix[f]) + tuple(x[u] for x in a)
def soude(v, f, tol=1e-5):
    _, i, j = np.unique(np.round(v / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True); f = j.ravel()[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; return v[i], f
def subdiv(v, f, L):
    """Coupe toute arête plus longue que L (sans créer de trous)."""
    for _ in range(6):
        e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel()
        lo = np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1) > L
        if not lo.any(): break
        mid = np.full(len(u), -1); mid[lo] = len(v) + np.arange(lo.sum()); v = np.vstack([v, (v[u[lo, 0]] + v[u[lo, 1]]) / 2]); m = mid[inv].reshape(3, -1).T; F = []
        for (a, b, c), (x, y, z) in zip(f, m):
            k = (x >= 0) + (y >= 0) * 2 + (z >= 0) * 4
            if k == 0: F.append((a, b, c))
            elif k == 7: F += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
            else:
                while not ((k == 1) or (k == 3)): a, b, c, x, y, z = b, c, a, y, z, x; k = (x >= 0) + (y >= 0) * 2 + (z >= 0) * 4
                F += [(a, x, c), (x, b, c)] if k == 1 else [(x, b, y), (a, x, y), (a, y, c)]
        f = np.array(F)
    return v, f
def graphe(f, n, w=None):
    i = np.r_[f[:, 0], f[:, 1], f[:, 2]]; j = np.r_[f[:, 1], f[:, 2], f[:, 0]]; A = coo_matrix((np.ones(2 * len(i)), (np.r_[i, j], np.r_[j, i])), (n, n)).tocsr(); A.data[:] = 1; return A
def cotan(v, f):
    n = len(v); I, J, W = [], [], []; M = np.zeros(n); ar = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) / 2 + 1e-14
    for k in range(3):
        a, b, c = f[:, k], f[:, (k + 1) % 3], f[:, (k + 2) % 3]; x, y = v[b] - v[a], v[c] - v[a]; w = np.clip((x * y).sum(1) / (2 * ar) / 2, .02, 20); I += [b, c]; J += [c, b]; W += [w, w]; np.add.at(M, a, ar / 3)
    A = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr(); return diags(np.asarray(A.sum(1)).ravel()) - A, M
# ------------------------------------------------------------------ os et rig
CARTI = ('Cartilage',)
def masque(s, noms):
    d = np.zeros(len(s['v'])); c = np.zeros(len(s['v'])); m = np.isin(np.array(s['noms'])[s['mat']], noms).astype(float)
    for k in range(3): np.add.at(d, s['f'][:, k], m); np.add.at(c, s['f'][:, k], 1)
    return d / np.maximum(c, 1)
osx = [s for s in S if s['couche'] == '1:']; B = {s['nom']: (s['v'], masque(s, CARTI)) for s in osx if s['cote'] in ('l', '')}
J3 = {s['nom']: (s['v'],) for s in S if s['couche'] == '3:' and 'v' in s}
P = R.pivots(B, J3)
cd = dict(centre=[0.22351356843048298, 1.1037531392388564, -0.035715668164690954], axe=[0.9721841221397998, 0.17584943668865277, -0.15470943176015572]); pr = dict(centre=[0.23756074989889114, 1.0893274398304404, -0.028784855333638153], axe=[0.040202634448528174, -0.9807531085280176, 0.19106828176342824])
P['uln'] = (np.array(cd['centre']), np.array(cd['axe'])); P['rad'] = (np.array(pr['centre']), np.array(pr['axe']))
cote = lambda b, x: b if b in R.MID else b + ('.l' if x > 0 else '.r')
pts = collections.defaultdict(list)                       # os du rig -> nuage dense (points, normales)
for s in osx:
    v, f = subdiv(s['v'], s['f'], .006); n = normales(v, f); b = R.rig_de(s['nom'])
    q = np.vstack([v, v[f].mean(1)]); m = np.vstack([n, nrm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))])
    if b in R.MID: pts[b].append((q, m)); continue
    pts[b + ('.r' if s['cote'] == 'r' else '.l')].append((q, m))
    if s['cote'] == 'l': pts[b + '.r'].append((q * [-1, 1, 1], m * [-1, 1, 1]))
# les côtes et vertèbres thoraciques droites (miroir) existent aussi pour les os du milieu
for s in osx:
    b = R.rig_de(s['nom'])
    if b in R.MID and s['cote'] == 'l': v = s['v'] * [-1, 1, 1]; f = s['f'][:, ::-1]; v, f = subdiv(v, f, .006); pts[b].append((np.vstack([v, v[f].mean(1)]), np.vstack([normales(v, f), nrm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))])))
pts = {k: (np.vstack([a for a, _ in x]), np.vstack([b for _, b in x])) for k, x in pts.items()}
KD = {k: cKDTree(x[0]) for k, x in pts.items()}
AQ = np.vstack([pts[k][0] for k in pts]); AN = np.vstack([pts[k][1] for k in pts]); AK = cKDTree(AQ)
print('os prêts', len(KD), round(time.time() - t0, 1), 's')
def dehors(v, marge=.0004, maxi=.009, ray=.0035):
    """Repousse hors de l'os tout point enfoncé, en entraînant ses voisins : une bande garde son épaisseur au lieu de se plisser."""
    v = v.copy(); tot = 0
    for _ in range(4):
        d, i = AK.query(v, k=4); s = np.median(((v[:, None] - AQ[i]) * AN[i]).sum(2), 1); besoin = np.where(d[:, 0] < maxi, np.clip(marge - s, 0, maxi), 0); bad = np.flatnonzero(besoin > marge * .15)
        if not len(bad): break
        tot = max(tot, len(bad)); D = AN[i[:, 0]] * besoin[:, None]; dd, j = cKDTree(v[bad]).query(v, k=6, distance_upper_bound=ray); ok = np.isfinite(dd); jj = np.where(ok, np.minimum(j, len(bad) - 1), 0)
        w = np.where(ok, 1 - (np.where(ok, dd, 0) / ray) ** 2, 0); q = w * besoin[bad][jj]; k = q.argmax(1); r = np.arange(len(v)); f = q[r, k]; dirn = AN[i[bad, 0]][jj[r, k]]
        v += dirn * f[:, None]
    return v, tot
# ------------------------------------------------------------------ peau : régions soudées en une seule enveloppe
def peau():
    V, F, L = [], [], []; k = 0
    for s in S:
        if s['couche'] != '9:' or s['nom'].startswith(('Nail', 'Perionyx', 'Eyebrow')): continue
        V.append(s['v']); F.append(s['f'] + k); k += len(s['v']); L += [s['nom']] * len(s['v'])
        if s['cote'] == 'l': V.append(s['v'] * [-1, 1, 1]); F.append(s['f'][:, ::-1] + k); k += len(s['v']); L += [s['nom']] * len(s['v'])
    return np.vstack(V), np.vstack(F), np.array(L)
pv, pf, pl = peau()
def membre(n):
    n = n.lower()
    if re.search(r'foot|leg\b|knee|thigh|ankle|malleol|heel|hallucial|sole|metatars|poplit|femoral tri', n): return 2
    if re.search(r'hand|forearm|\barm|elbow|wrist|palm|bicipital|cubital|radial fov|nail plate$|perionyx$', n): return 1
    if re.search(r'neck|carotid|auric|head|face|front|pariet|occip|tempor|orbit|nas|oral|lip|ment|bucc|zygom|helix|trag|conch|mastoid|eye|masset|supraclav|sternocl|submand|muscular tri|philtrum|scapha|lobule|fossa anti|triangular|eminentia|cymba|mouth|labial', n): return 3
    return 0
PL = np.array([membre(x) for x in pl]); PK = cKDTree(pv)
def zone(v): return PL[PK.query(v, k=3)[1][:, 0]]
def permis(z, x, y):
    s = '.l' if x > 0 else '.r'; o = '.r' if x > 0 else '.l'
    if z == 1: return [c + s for c in R.COTE[:R.COTE.index('fem')]] + ['thorax']
    if z == 2: return [c + s for c in ('fem', 'pat', 'tib', 'pied', 'ort1', 'ort')] + ['bassin']
    if z == 3: return ['C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1', 'crane', 'machoire', 'larynx', 'thorax', 'clav' + s, 'scap' + s]
    return ['bassin', 'L5', 'L4', 'L3', 'L2', 'L1', 'thorax', 'C7', 'clav' + s, 'scap' + s, 'hum' + s, 'fem' + s]
def poids(v, f, allowed=None, c=1.0, dmin=.0008, z=None, median=False, liens=None):
    """Équilibre de chaleur : chaque os chauffe les sommets proches, la surface diffuse le reste."""
    n = len(v); K = len(R.OS); D = np.full((n, K), 9.)
    if allowed is not None:
        for b in allowed: D[:, R.IX[b]] = KD[b].query(v)[0]
        if median:
            mi = [R.IX[b] for b in allowed if b in R.MID]; k = D[:, mi].argmin(1); D[np.arange(n), np.array(mi)[k]] = np.minimum(D[:, mi].min(1), .0012 + .45 * np.abs(v[:, 0]))
    else:
        z = zone(v) if z is None else z; sg = v[:, 0] > 0
        for zz in range(4):
            for g in (True, False):
                m = (z == zz) & (sg == g)
                if m.any():
                    for b in permis(zz, 1 if g else -1, 0): D[m, R.IX[b]] = KD[b].query(v[m])[0]
    near = D.argmin(1); d = np.maximum(D[np.arange(n), near], dmin); used = np.unique(near)
    if len(used) == 1: W = np.zeros((n, K)); W[:, used[0]] = 1
    else:
        L, M = cotan(v, f)
        if liens is not None: a, b_ = liens.T; J = coo_matrix((np.full(2 * len(a), 3.), (np.r_[a, b_], np.r_[b_, a])), (n, n)).tocsr(); L = L + diags(np.asarray(J.sum(1)).ravel()) - J
        h = M * c / d ** 2; lu = splu((L + diags(h + 1e-12)).tocsc()); W = np.zeros((n, K))
        for b in used: W[:, b] = lu.solve(h * (near == b))
    W = np.nan_to_num(np.clip(W, 0, 1)); vide = W.sum(1) < .05; W[vide] = 0; W[vide, near[vide]] = 1; i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); i[q == 0] = 0
    return i.astype('u1'), q.astype('u1')
def centres(v, bi, bw, pose_=None, brut=False):
    """Centre de rotation de chaque sommet : milieu des points de la même pièce qui ont le même partage entre deux os (la pièce reste tendue, sans se pincer ni gonfler)."""
    w = bw / 255.; C = v.copy(); num = np.zeros_like(v); den = np.zeros(len(v)); G = np.linspace(0, 1, 33); paires = set()
    for a in range(4):
        for b in range(a + 1, 4):
            m = (w[:, a] > .004) & (w[:, b] > .004); paires |= {tuple(sorted(x)) for x in np.unique(np.stack([bi[m, a], bi[m, b]], 1), axis=0).tolist()}
    for x, y in paires:
        if pose_ and not pose_(R.OS[x], R.OS[y]): continue
        wx, wy = (w * (bi == x)).sum(1), (w * (bi == y)).sum(1); p = wx * wy; m = p > 1e-5
        if m.sum() < 3: continue
        t = wx[m] / (wx[m] + wy[m]); K = p[m][:, None] * np.exp(-((t[:, None] - G) / .06) ** 2) + 1e-12; c = (K.T @ v[m]) / K.sum(0)[:, None]
        num[m] += p[m][:, None] * np.stack([np.interp(t, G, c[:, k]) for k in range(3)], 1); den[m] += p[m]
    if brut: return num, den
    k = den > 0; C[k] = num[k] / den[k][:, None]; return C
def articul(v, bi, bw, pose_=None, brut=False):
    """Centre de rotation = articulation la plus proche entre les os qui se partagent le sommet."""
    w = bw / 255.; num = np.zeros_like(v); den = np.zeros(len(v)); pv = lambda b: P[re.sub(r'\.[lr]$', '', b)][0] * ([-1, 1, 1] if b.endswith('.r') else [1, 1, 1])
    for a in range(4):
        for b in range(a + 1, 4):
            m = (w[:, a] > .004) & (w[:, b] > .004)
            for x, y in np.unique(np.stack([bi[m, a], bi[m, b]], 1), axis=0):
                if pose_ and not pose_(R.OS[x], R.OS[y]): continue
                A, B_ = R.chaine(R.OS[x]), R.chaine(R.OS[y]); k = next(q for q in A if q in B_); J = np.array([pv(q) for q in A[:A.index(k)] + B_[:B_.index(k)]])
                i = np.flatnonzero(m & (bi[:, a] == x) & (bi[:, b] == y)); q = w[i, a] * w[i, b]; num[i] += q[:, None] * J[np.linalg.norm(v[i][:, None] - J, axis=2).argmin(1)]; den[i] += q
    if brut: return num, den
    C = v.copy(); k = den > 0; C[k] = num[k] / den[k][:, None]; return C
# cordes : points d'attache pris sur les muscles eux-mêmes
def bouts():
    M_ = {k: np.vstack([s['v'] for s in S if s['couche'] == '4:' and 'v' in s and s['cote'] == 'l' and re.search(r, s['nom'])]) for k, r in (('ij', r'^(Semi(tend|memb)|Long head of biceps fem)'), ('gr', r'^Gracilis'), ('tl', r'^Long head of triceps'))}
    haut = lambda v, h: v[v[:, 1] > v[:, 1].max() - h].mean(0); a_y = lambda v, y: v[np.abs(v[:, 1] - y) < .008].mean(0); g = P['tib'][0][1]; h, u = P['hum'][0][1], P['uln'][0][1]
    return {'ij': (haut(M_['ij'], .02), a_y(M_['ij'], g - .012)), 'gr': (haut(M_['gr'], .015), a_y(M_['gr'], g - .03)), 'tl': (haut(M_['tl'], .012), a_y(M_['tl'], u + .24 * (h - u)))}
BOUTS = bouts()
for k_, (o_, i_) in BOUTS.items(): P[k_ + '1'] = (o_, np.array([1., 0, 0])); P[k_ + '2'] = (i_, np.array([1., 0, 0])); print('corde', k_, o_.round(3), i_.round(3))
def corde_droite(v, f, k, base):
    """Poids et centres d'un muscle tendu : extrémités fixées aux os, ventre porté par les deux os virtuels."""
    o, i = BOUTS[k]; A, B_, _ = R.CORDES[k]; d = i - o; t = (v - o) @ d / (d @ d); ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); wa = 1 - ss((t - .0) / .10); wb = ss((t - .86) / .14); m = np.clip(1 - wa - wb, 0, 1); q = np.clip(t, 0, 1)
    W = np.zeros((len(v), len(R.OS))); np.add.at(W, (np.repeat(np.arange(len(v)), 4), base[0].ravel().astype(int)), (base[1] / 255. * wb[:, None]).ravel()); W[:, R.IX[cote(A, 1)]] += wa; W[:, R.IX[k + '1.l']] += m * (1 - q); W[:, R.IX[k + '2.l']] += m * q
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w[w < .012] = 0; w /= w.sum(1, keepdims=True); e = np.round(w * 255).astype(int); e[:, 0] += 255 - e.sum(1); j[e == 0] = 0; bi, bw = j.astype('u1'), e.astype('u1')
    C = articul(v, *base); C[t < .5] = o; z = (t >= .5) & (wb < .999); C[z] = i; return (bi, bw), C
JOINT = {}
def joints(motif, cote_, x0):
    """Poids et centres communs aux parties d'un même muscle."""
    M_ = [q for q in S if q['couche'] == '4:' and 'v' in q and re.search(motif, q['nom']) and q['cote'] == cote_]; V_ = [dehors(q['v'].copy(), .0003)[0] for q in M_]; b0 = np.cumsum([0] + [len(x) for x in V_]); v = np.vstack(V_); f = np.vstack([q['f'] + b for q, b in zip(M_, b0)]); al = []
    for q in M_: al += [cote(b, x0) for b in os_de(q['nom'])[0] if cote(b, x0) not in al]
    L_ = []
    for i in range(len(V_)):
        for j in range(i + 1, len(V_)): d, k = cKDTree(V_[j]).query(V_[i]); m = d < .009; L_ += [(b0[i] + a, b0[j] + k[a]) for a in np.flatnonzero(m)]
    W = poids(v, f, al, c=.3, median=bool(re.search(MEDIANES, M_[0]['nom'])), liens=np.array(L_)); C = centres(v, *W)
    for q, a, b in zip(M_, b0[:-1], b0[1:]): JOINT[q['nom'], cote_] = ((W[0][a:b], W[1][a:b]), C[a:b])
    print('parties réunies', [q['nom'] for q in M_], len(L_), 'liens')
def rigide(n, b): i = np.zeros((n, 4), 'u1'); i[:, 0] = R.IX[b]; w = np.zeros((n, 4), 'u1'); w[:, 0] = 255; return i, w
# ------------------------------------------------------------------ insertions
ins = collections.defaultdict(lambda: dict(o=[], e=[]))
for s in S:
    if s['couche'] == 'insertion': ins[s['nom']][s['type']].append(s)
ALIAS = [(r'^(Long|Short) head of biceps brachii', 'Biceps brachii muscle'), (r'head of triceps brachii', 'Triceps brachii muscle'), (r'head of (gastrocnemius|biceps femoris)', None)]
def insertions(nom):
    r = {k: list(ins[nom][k]) if nom in ins else [] for k in 'oe'}
    if r['o'] and r['e']: return r
    mots = lambda t: set(re.findall(r'[a-z]{4,}', t.lower())) - {'muscle', 'muscles', 'part', 'head', 'tendon', 'hand', 'foot'}
    a = mots(nom)
    for k in 'oe':
        if r[k]: continue
        c = [n for n in ins if ins[n][k] and mots(n) and mots(n) < a]
        if c: r[k] = ins[max(c, key=lambda n: len(mots(n)))][k]
    return r
# ------------------------------------------------------------------ fibres
NS = 40
def fibres(v, f, pin):
    """Par composante : t harmonique origine->terminaison, puis décalages normalisés autour de la ligne centrale."""
    n = len(v); A = graphe(f, n); nc, lab = connected_components(A); F = np.zeros((n, 3)); rad = np.zeros(n); Lm = 0
    ko, ke = (cKDTree(np.vstack([s['v'] for s in pin[k]])) if pin[k] else None for k in 'oe')
    for c in range(nc):
        ix = np.flatnonzero(lab == c); m = len(ix)
        if m < 8: continue
        p = v[ix]; q = p - p.mean(0); ax = np.linalg.svd(q, full_matrices=False)[2][0]; ax = -ax if ax[1] > 0 else ax; x = q @ ax; H = np.ptp(x)
        do = ko.query(p)[0] if ko else None; de = ke.query(p)[0] if ke else None; tol = max(.004, .04 * H)
        o = (do < do.min() + tol * .5) & (do < tol * 1.5) if ko else np.zeros(m, bool); e = (de < de.min() + tol * .5) & (de < tol * 1.5) if ke else np.zeros(m, bool)
        o &= ~e | (do < de) if ko and ke else True; e &= ~o
        if o.sum() < 2 and e.sum() < 2: o, e = x < x.min() + .04 * H, x > x.max() - .04 * H
        elif o.sum() < 2: d = np.linalg.norm(p - p[e].mean(0), axis=1); o = d > d.max() - .06 * H; e &= ~o
        elif e.sum() < 2: d = np.linalg.norm(p - p[o].mean(0), axis=1); e = d > d.max() - .06 * H; o &= ~e
        L, _ = cotan(v[ix], np.searchsorted(ix, f[lab[f[:, 0]] == c])) ; fix = o | e; b = np.where(e, 1., 0.); fr_ = ~fix; t = b.copy()
        if fr_.sum() > 1:
            Lc = L.tocsr(); t[fr_] = splu((Lc[fr_][:, fr_] + diags(np.full(fr_.sum(), 1e-9))).tocsc()).solve(-(Lc[fr_][:, fix] @ b[fix]))
        rk = np.empty(m); rk[np.argsort(t, kind='stable')] = np.linspace(0, 1, m)
        G = np.exp(-((rk[:, None] - np.linspace(0, 1, NS)) / .05) ** 2) + 1e-12; C = (G.T @ p) / G.sum(0)[:, None]
        for _ in range(3): C[1:-1] = .25 * C[:-2] + .5 * C[1:-1] + .25 * C[2:]
        sg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; T = nrm(np.gradient(C, axis=0)); N = np.zeros_like(C); a = np.cross(T[0], [1, .1, .2]); N[0] = a / (np.linalg.norm(a) + 1e-12)
        for i in range(1, NS): N[i] = N[i - 1] - T[i] * (N[i - 1] @ T[i]); N[i] /= np.linalg.norm(N[i]) + 1e-12
        Bn = np.cross(T, N); ip = lambda X: np.stack([np.interp(rk, np.linspace(0, 1, NS), X[:, k]) for k in range(3)], 1)
        of = p - ip(C); a_, b_ = (of * ip(N)).sum(1), (of * ip(Bn)).sum(1); s = np.interp(rk, np.linspace(0, 1, NS), sg) + (of * ip(T)).sum(1) * .8
        sa = np.sqrt((G.T @ a_ ** 2) / G.sum(0)); sb = np.sqrt((G.T @ b_ ** 2) / G.sum(0)); ra = np.interp(rk, np.linspace(0, 1, NS), sa); rb = np.interp(rk, np.linspace(0, 1, NS), sb)
        F[ix, 0] = a_ / np.maximum(ra, sa.max() * .22) * sa.max(); F[ix, 1] = b_ / np.maximum(rb, sb.max() * .22) * sb.max(); F[ix, 2] = s
        rad[ix] = np.minimum(np.minimum(ra, rb) * 1.4, .03); Lm = max(Lm, sg[-1])
    return F, rad, Lm
def tube(fils, seg, rmin, rmax=.02, pas=.007):
    V, F = [], []; base = 0
    for p, r in fils:
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        if s[-1] < .003: continue
        r = np.clip(r, rmin, rmax); m = max(3, int(s[-1] / max(pas, np.median(r) * 1.2))); q = np.linspace(0, s[-1], m); p = np.stack([np.interp(q, s, p[:, i]) for i in range(3)], 1); r = np.interp(q, s, r)
        p = sortir_axe(p, r); p[1:-1] = .25 * p[:-2] + .5 * p[1:-1] + .25 * p[2:]
        T = nrm(np.gradient(p, axis=0)); N = np.cross(T[0], [.3, .1, 1]); N /= np.linalg.norm(N); an = np.arange(seg) / seg * 2 * np.pi
        for i in range(m):
            N = N - T[i] * (N @ T[i]); N /= np.linalg.norm(N); Bb = np.cross(T[i], N); e = r[i] * (.25 if i in (0, m - 1) else 1); V.append(p[i] + e * (np.cos(an)[:, None] * N + np.sin(an)[:, None] * Bb))
        i, j = np.meshgrid(np.arange(m - 1), np.arange(seg), indexing='ij'); a, b, c, d = base + i * seg + j, base + i * seg + (j + 1) % seg, base + (i + 1) * seg + j, base + (i + 1) * seg + (j + 1) % seg
        F += [np.stack([a, b, d], -1).reshape(-1, 3), np.stack([a, d, c], -1).reshape(-1, 3)]; base += m * seg
    return (np.concatenate(V), np.concatenate(F)) if V else (None, None)
SORTI = 0
def sortir_axe(p, r):
    """Vaisseaux et nerfs : l'axe reste à un rayon de l'os (sauf dans le crâne et les canaux vertébraux, vrais passages osseux)."""
    global SORTI
    ok = p[:, 1] < 1.40
    d, i = AK.query(p, k=3); s = np.median(((p[:, None] - AQ[i]) * AN[i]).sum(2), 1); bad = ok & (s < r + .0003) & (d[:, 0] < .006) & (np.abs(p[:, 0]) > .03)
    SORTI += bad.sum(); p = p.copy(); p[bad] += AN[i[bad, 0]] * (np.minimum(r[bad] + .0004 - s[bad], .008))[:, None]; return p
# ------------------------------------------------------------------ rien ne dépasse de la peau
import peau as PE
skv, skf = PE.enveloppe(S); _v, _f = subdiv(skv, skf, .007); SQ = np.vstack([_v, _v[_f].mean(1)]); SN = np.vstack([normales(_v, _f), nrm(np.cross(_v[_f[:, 1]] - _v[_f[:, 0]], _v[_f[:, 2]] - _v[_f[:, 0]]))]); SK = cKDTree(SQ)
from mathutils.bvhtree import BVHTree; from mathutils import Vector
BV = BVHTree.FromPolygons([Vector(x) for x in skv.tolist()], [tuple(x) for x in skf.tolist()]); RAYONS = [Vector(x).normalized() for x in ((.31, .87, .38), (-.42, .79, -.44), (.12, -.91, .39), (.93, .21, -.31), (-.88, .13, .46))]
def interieur(p):
    """Vrai si p est dans le corps : parité des traversées de la peau, vote sur cinq rayons."""
    oui = 0
    for r in RAYONS:
        o, n = p, 0
        while n < 60:
            q = BV.ray_cast(o, r)[0]
            if q is None: break
            n += 1; o = q + r * 1e-6
        oui += n & 1
    return oui >= 3
RETIRE = collections.Counter()
def dedans(v, f, marge=.002, coupe=.005):
    d, i = SK.query(v, k=3); s = np.median(((v[:, None] - SQ[i]) * SN[i]).sum(2), 1)
    # au-dessus d'un pli (aisselle, aine), la normale de la peau la plus proche se trompe de côté : on vérifie par lancer de rayons, sinon des muscles bien rangés sous la peau sont troués
    for k in np.flatnonzero(s > -marge):
        p = Vector(v[k]); e = BV.find_nearest(p)[3]
        if (s[k] > 0 or e > marge) and interieur(p): RETIRE['faux dehors'] += s[k] > coupe; s[k] = -e
    hors = s > coupe
    v = v.copy(); m = (s > -marge) & ~hors; v[m] -= SN[i[m, 0]] * (s[m] + marge)[:, None]; g = ~hors[f].any(1); return v, f, g, hors.sum(), m.sum()
# ------------------------------------------------------------------ assemblage
OUTS = []; warn = []; stat = collections.Counter()
FASC = re.compile(r'Palmar aponeurosis|Plantar aponeurosis|fascia|septum of|septum$|intermuscular sept|retinacul|sheath|layer of thoraco|bursa|iliopectineal arch|Pleura|omentum|Mesocolon$|Spinal dura|Falx|Tentorium|tarsus$|common tendinous|frenula|articular capsule', re.I)
TOUT_TENDON = re.compile(r'Linea alba|Calcaneal tendon|Inguinal lig|Epicranial aponeurosis|Tendon of extensor|Intermediate tendon|Tendinous arch|Iliotibial tract|transverse meta', re.I)
CERV_NON = re.compile(r'ciliary|nucle(us|i)|tract\b|fasciculus|horn of|substance|zonular|reticular process|white matter of spinal|central canal|habenula|vitreous|suspensory|chamber|sinus|retina', re.I)
def pose(s, couche, v, f, W, mask=None, fib=None, rad=None, L=0, extra=None, ce=None):
    n = len(v); i, w = W
    if couche not in ('os', 'peau', 'cerveau', 'insertions') and not (abs(v[:, 0]).max() < .07 and v[:, 1].min() > 1.5):
        v, f, g, h, k = dedans(v, f); RETIRE['coupés'] += h; RETIRE['rentrés'] += k
        if not g.all():
            if g.sum() < 4: RETIRE['structures retirées'] += 1; return
            u = np.unique(f[g]); ix = np.zeros(n, int); ix[u] = np.arange(len(u)); v, f, i, w = v[u], ix[f[g]], i[u], w[u]; n = len(u); mask, fib, rad, ce = (None if x is None else x[u] for x in (mask, fib, rad, ce))
    OUTS.append(dict(nom=s['nom'], fr=fr(s['nom']), cote=s['cote'], couche=couche, v=v, f=f, bi=i, bw=w, m=np.zeros(n) if mask is None else mask, fib=fib, rad=rad, L=L, extra=extra or {}, ce=ce)); stat[couche] += len(f)
def osn(n): return re.sub(r'\.(l|r)$', '', n)
enfonce = collections.Counter()
for s in S:
    c, nom = s['couche'], s['nom']
    if c in ('insertion', '9:') or '?' in nom: continue
    if 'v' in s:
        v, f = s['v'].copy(), s['f'].copy()
        if len(f) < 4: v, f = subdiv(v, f, .01)
    x0 = 1 if s['cote'] == 'l' else (-1 if s['cote'] == 'r' else 0)
    if c == '1:':
        b = R.rig_de(nom); m = masque(s, CARTI); dent = bool(re.search(r'incisor|canine|molar', nom))
        pose(s, 'os', v, f, rigide(len(v), cote(b, x0 or 1)), np.where(m > .5, .5, 0) if not dent else np.ones(len(v))); continue
    if c == '3:':
        if re.search(r'Nucleus pulposus|Triradiate|Interpubic', nom): continue
        disc = bool(re.search(r'disc|meniscus$|labrum|symphysis|cartilage', nom, re.I))
        if not disc: v, f = soude(v, f); v, f = subdiv(v, f, .005); v, k = dehors(v, .0008); enfonce['ligaments'] += k
        W = poids(v, f, None if s['cote'] == '' else None)
        pose(s, 'fascias' if re.search('capsule|frenula', nom, re.I) else 'ligaments', v, f, W, np.full(len(v), .5 if disc else 0.), ce=centres(v, *W)); continue
    if c == '4:':
        fa = bool(FASC.search(nom)) and not TOUT_TENDON.search(nom) and not nom.startswith('Tensor')
        if re.search('bursa', nom, re.I): continue
        if nom == 'Pectoral fascia' or re.search('masseteric|temporal fascia', nom, re.I): fa = True
        v, k = dehors(v, .0003); enfonce['muscles'] += k; pin = insertions(nom); al = None
        al, corde = os_de(nom)
        if al and x0: al = [cote(b, x0) for b in al]
        elif al: al = [b for b in al if b in R.MID]
        W = poids(v, f, al, c=.3 if corde == 1 else 1.3, median=bool(re.search(MEDIANES, nom))); ce_ = None
        if isinstance(corde, str): W, ce_ = corde_droite(v, f, corde, W)
        for mo in NAPPES:
            if re.search(mo, nom) and s['cote'] == 'l':
                if (nom, 'l') not in JOINT: joints(mo, 'l', 1)
                W, ce_ = JOINT[nom, 'l']
        if fa: pose(s, 'fascias', v, f, W); continue
        m = masque(dict(s, v=v), ('Tendon', 'Ligament', 'Fascia')); A = graphe(f, len(v)); dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
        for _ in range(3): m = .5 * m + .5 * (A @ m) / dg
        if TOUT_TENDON.search(nom): m[:] = 1
        F, rad, L = fibres(v, f, pin); ex = {}
        for k_, t in (('o', 'origine'), ('e', 'terminaison')):
            z = sorted({fr(osn(q['os'])) for q in pin[k_] if q['os']})
            if z: ex[t] = z
        pose(s, 'muscles', v, f, W, m, F, rad, L, ex, ce_ if ce_ is not None else centres(v, *W) if corde else articul(v, *W)); continue
    mats = s.get('noms') or ['']; col = s['col']
    if c == '5:':
        art = not re.search(r'\bvein|veins|venous|vena|sinus|bifurcation of pulm|plexus', nom, re.I) or nom == 'Bifurcation of pulmonary trunk'
        if 'fils' in s:
            pet = re.search(r'segmental|cerebr|cerebell|pontine|striate|ciliary|retinal|septal|intrarenal|temporal branch|insular|callos|basal vein|gyrus|sulcus|lung', nom, re.I)
            v, f = tube(s['fils'], 6 if pet else 8, .0006, pas=.009 if pet else .006)
            if v is None: continue
            pose(s, 'arteres' if art else 'veines', v, f, poids(v, f)); continue
        if re.search('ventricle$|atrium$', nom): cc = 'organes'
        elif re.search('leaflet|papillary', nom): cc = 'organes'
        else: cc = 'arteres' if art else 'veines'
        pose(s, cc, v, f, poids(v, f), extra=dict(coeur=1) if cc == 'organes' else None); continue
    if c == '7:':
        if CERV_NON.search(nom): continue
        if 'fils' in s:
            v, f = tube(s['fils'], 6, .0006, pas=.006)
            if v is None: continue
            pose(s, 'nerfs', v, f, poids(v, f)); continue
        cc = 'fascias' if FASC.search(nom) else 'cerveau'
        if re.search('ganglia|ganglion', nom, re.I): cc = 'nerfs'
        pose(s, cc, v, f, poids(v, f, ['crane'] if cc == 'cerveau' and v[:, 1].min() > 1.48 else None)); continue
    if c in ('8:', '6:'):
        if re.search(r'segment of liver', nom): continue
        if 'fils' in s:
            v, f = tube(s['fils'], 6, .0008, pas=.006)
            if v is None: continue
        pose(s, 'fascias' if FASC.search(nom) else 'organes', v, f, poids(v, f, ['bassin', 'L5', 'L4', 'L3', 'L2', 'L1', 'thorax', 'C7'] if v[:, 1].max() < 1.38 else None)); continue
print('structures', len(OUTS), dict(stat), 'sommets repoussés hors des os', dict(enfonce), 'axes de vaisseaux/nerfs', SORTI, round(time.time() - t0), 's')
# insertions : une pièce par muscle et par type, plaquée sur l'os
idx = {(o['nom'], o['cote']): k for k, o in enumerate(OUTS) if o['couche'] == 'muscles'}
for (nom, ct) in list(idx):
    pin = insertions(nom)
    for k_ in 'oe':
        for q in pin[k_]:
            if q.get('fait'): q['pour'].add(nom); continue
            q['fait'] = True; q['pour'] = {nom}
for s in S:
    if s['couche'] != 'insertion' or not s.get('fait'): continue
    b = R.rig_de(osn(s['os'])) if s['os'] else None
    if not b: continue
    v, f = subdiv(s['v'], s['f'], .007); k = KD[cote(b, v[:, 0].mean())]; q, n = pts[cote(b, v[:, 0].mean())]; d, i = k.query(v); h = ((v - q[i]) * n[i]).sum(1); v = v + n[i] * np.clip(.0007 - h, 0, .004)[:, None]
    pose(dict(s, nom=s['nom'] + ('#o' if s['type'] == 'o' else '#e')), 'insertions', v, f, rigide(len(v), cote(b, v[:, 0].mean())), np.full(len(v), 0. if s['type'] == 'o' else 1.), extra=dict(pour=sorted(s['pour'])))
# peau
pv, pf = skv, skf; z = PL[PK.query(pv)[1]]
pose(dict(nom='Peau', cote=''), 'peau', pv, pf, poids(pv, pf, None, c=.6, z=z))
for s in S:
    if s['couche'] == '9:' and s['nom'].startswith('Nail'): pose(dict(s, nom='Ongles des orteils' if 'foot' in s['nom'] else 'Ongles de la main'), 'peau', s['v'], s['f'], poids(s['v'], s['f']), np.ones(len(s['v'])))
print('peau', len(pf), 'triangles', dict(RETIRE))
import genou; genou.affine(OUTS)                          # peau du genou resserrée sur la rotule
pickle.dump(dict(OUTS=OUTS, P=P), open('../tmp/construit.pkl', 'wb'))
# ------------------------------------------------------------------ écriture
LO, HI = np.array([-.42, -.02, -.25]), np.array([.42, 1.72, .25])
GROUPES = dict(os=['os'], muscles=['muscles'], liens=['ligaments', 'fascias', 'insertions'], reseaux=['arteres', 'veines', 'nerfs'], organes=['organes', 'cerveau'], peau=['peau'])
os.makedirs(OUT, exist_ok=True)
for g, cs in GROUPES.items():
    st = [o for o in OUTS if o['couche'] in cs]; meta = []; bufs = collections.defaultdict(list); nv = nf = 0
    for o in st:
        v, f = o['v'], o['f']; n = len(v); assert n < 65536, o['nom']; assert v.min(0)[1] > LO[1] and (v > LO).all() and (v < HI).all(), (o['nom'], v.min(0), v.max(0))
        bufs['pos'].append(np.round((v - LO) / (HI - LO) * 65535).astype('<u2')); bufs['bi'].append(o['bi']); bufs['bw'].append(o['bw'])
        bufs['aux'].append(np.stack([np.round(np.clip(o['m'], 0, 1) * 255), np.round(np.clip(o['rad'] if o['rad'] is not None else np.zeros(n), 0, .03) / .03 * 255)], 1).astype('u1'))
        if g in ('muscles', 'liens'): bufs['ce'].append(np.round((np.clip(o['ce'] if o.get('ce') is not None else v, LO, HI) - LO) / (HI - LO) * 65535).astype('<u2'))
        if g == 'muscles': bufs['fib'].append(np.clip(np.round(o['fib'] * 2e4), -32767, 32767).astype('<i2'))
        bufs['idx'].append(f.astype('<u2')); meta.append(dict(n=o['fr'], en=o['nom'], c=o['couche'], s=o['cote'], v=n, f=len(f), **({'L': round(o['L'], 3)} if o['L'] else {}), **o['extra'])); nv += n; nf += len(f)
    d = dict(lo=LO.tolist(), hi=HI.tolist(), nv=nv, nf=nf, st=meta); 
    for k, a in bufs.items(): d[k] = base64.b64encode(np.concatenate(a).tobytes()).decode()
    p = os.path.join(OUT, g + '.json'); json.dump([d], open(p, 'w'), ensure_ascii=False, separators=(',', ':')); print(f'{g:9s} {len(st):4d} structures {nv:7d} sommets {nf:7d} triangles {os.path.getsize(p)/1e6:.1f} Mo')
json.dump(dict(cordes=R.CORDES, os=R.OS, parents=[R.IX.get(R.PAR[o], -1) for o in R.OS], pivots={k: dict(c=np.round(c, 5).tolist(), a=np.round(a, 5).tolist()) for k, (c, a) in P.items()}), open(os.path.join(OUT, 'rig.json'), 'w'))
