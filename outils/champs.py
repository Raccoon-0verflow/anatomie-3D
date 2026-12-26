"""Champs de distance aux os (empêchent muscles et ligaments d'entrer dans l'os) et glissement de la scapula sur les côtes.
Usage : python champs.py ../tmp/construit.pkl ../models"""
import sys, json, pickle, base64, os, time, collections, numpy as np
from scipy.spatial import cKDTree, ConvexHull, Delaunay
from scipy.ndimage import gaussian_filter
from scipy.optimize import least_squares
import os_rig as R
t0 = time.time(); D = pickle.load(open(sys.argv[1], 'rb')); OUTS, P = D['OUTS'], D['P']; SAT = .012; SATG = dict(thorax=.030)              # au-delà, le champ sature (3 cm pour le thorax : les nappes du dos gardent leur distance)
# groupe -> (os du rig côté gauche ou milieu, pas du champ en m)
GR = collections.OrderedDict(thorax=(['thorax'], .0055), bassin=(['bassin'], .0045), fem=(['fem'], .004), tib=(['tib'], .004), pat=(['pat'], .003), pied=(['pied'], .004), hum=(['hum'], .0036), uln=(['uln'], .003), rad=(['rad'], .003), scap=(['scap'], .0036), clav=(['clav'], .003), main=(['main'], .003))
def subdiv(v, f, L):
    for _ in range(5):
        l = np.linalg.norm(v[f[:, [1, 2, 0]]] - v[f], axis=2).max(1); g = l > L
        if not g.any(): break
        a = f[g]; m = np.stack([(v[a[:, i]] + v[a[:, (i + 1) % 3]]) / 2 for i in range(3)], 1); n = len(v); k = np.arange(len(a) * 3).reshape(-1, 3) + n; v = np.vstack([v, m.reshape(-1, 3)])
        f = np.vstack([f[~g], np.stack([a[:, 0], k[:, 0], k[:, 2]], 1), np.stack([k[:, 0], a[:, 1], k[:, 1]], 1), np.stack([k[:, 2], k[:, 1], a[:, 2]], 1), k])
    return v, f
def nuage(b, sans=None):
    V, N, F = [], [], []; k = 0
    for o in OUTS:
        if o['couche'] != 'os' or R.OS[int(o['bi'][0, 0])].replace('.l', '') != b or (sans and sans(o['nom'])): continue
        for mir in ([1, -1] if o['cote'] == 'l' and b in R.MID else [1]):
            v, f = subdiv(o['v'], o['f'], .0035); v = v * [mir, 1, 1]; f = f if mir > 0 else f[:, ::-1]; n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); a = np.zeros_like(v)
            for i in range(3): np.add.at(a, f[:, i], n)
            V += [v, v[f].mean(1)]; N += [a, n]
    V, N = np.vstack(V), np.vstack(N); return V, N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-20)
def signe(V, N, X):
    k = cKDTree(V); d, i = k.query(X, k=5, distance_upper_bound=SAT * 1.6); out = np.full(len(X), SAT * 1.6); ok = np.isfinite(d[:, 4]); s = ((X[ok][:, None] - V[i[ok]]) * N[i[ok]]).sum(2); si = np.where((s > 0).sum(1) >= 3, 1, -1); out[ok] = d[ok, 0] * si; return out
def coque(V, pas=.008):
    """Volume rempli de la cage thoracique : enveloppe convexe des côtes, tranche par tranche."""
    y0, y1 = V[:, 1].min(), V[:, 1].max(); T = []
    for y in np.arange(y0, y1, pas):
        q = V[np.abs(V[:, 1] - y) < .009][:, [0, 2]]
        if len(q) > 20: T.append((y, q[ConvexHull(q).vertices]))
    return T
def dist_coque(T, X):
    ys = np.array([t[0] for t in T]); i = np.abs(X[:, 1][:, None] - ys).argmin(1); out = np.full(len(X), 1.)
    for j in np.unique(i):
        m = i == j; h = T[j][1]; q = X[m][:, [0, 2]]; a, b = h, np.roll(h, -1, 0); ab = b - a; t = np.clip(((q[:, None] - a) * ab).sum(2) / (ab ** 2).sum(1), 0, 1); d = np.linalg.norm(q[:, None] - (a + t[..., None] * ab), axis=2).min(1); ins = (ab[:, 0] * (q[:, None, 1] - a[:, 1]) - ab[:, 1] * (q[:, None, 0] - a[:, 0]) >= 0).all(1); out[m] = np.where(ins, -d, d)
    e = np.maximum(ys[0] - X[:, 1], X[:, 1] - ys[-1]); return np.where(e > 0, np.hypot(np.maximum(out, 0), e), out)
C, boites, X0 = {}, {}, 0
for g, (bs, h) in GR.items():
    V, N = nuage(bs[0], (lambda n: 'Vertebra' in n) if g == 'thorax' else None); sym = bs[0] in R.MID; sat = SATG.get(g, SAT); lo, hi = V.min(0) - sat, V.max(0) + sat
    if sym: lo[0] = 0 - h
    n = np.ceil((hi - lo) / h).astype(int) + 1; G = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing='ij'), -1).reshape(-1, 3); d = signe(V, N, G)
    if g == 'thorax': T = coque(V); d = np.minimum(d, dist_coque(T, G)); THX = (V, N, T)
    d = gaussian_filter(np.clip(d, -sat * 1.5, sat * 1.5).reshape(n), .6); C[g] = d; boites[g] = (lo, n, h); print(f'{g:7s} {n} {n.prod()/1e3:.0f} k', flush=True)
# rangement dans une seule texture 3D : volumes empilés en z, chacun dans un coin
nx, ny = max(c.shape[0] for c in C.values()), max(c.shape[1] for c in C.values())
# rangement simple par étagères (x puis y) sur des tranches z
etag, z = [], 0; reste = sorted(C, key=lambda g: -C[g].shape[2]); place = {}
while reste:
    prof = C[reste[0]].shape[2]; occ = np.zeros((nx, ny), bool); pris = []
    for g in reste:
        s = C[g].shape; ok = False
        for y in range(0, ny - s[1] + 1, 2):
            for x in range(0, nx - s[0] + 1, 2):
                if not occ[x:x + s[0], y:y + s[1]].any(): occ[x:x + s[0], y:y + s[1]] = True; place[g] = (x, y, z); pris.append(g); ok = True; break
            if ok: break
    reste = [g for g in reste if g not in pris]; z += prof
A = np.full((nx, ny, z), 255, 'u1')
for g, (x, y, k) in place.items(): s = C[g].shape; sat = SATG.get(g, SAT); A[x:x + s[0], y:y + s[1], k:k + s[2]] = np.round((np.clip(C[g], -sat, sat) / sat * .5 + .5) * 255)
print('atlas', A.shape, round(A.size / 1e6, 2), 'Mo', round(time.time() - t0), 's')
# ------------------------------------------------------------------ scapula : rotation vers le haut imposée, le reste s'ajuste pour glisser sur les côtes
sc = nuage('scap')[0]; SC, AC = P['clav'][0], P['scap'][0]; ds = dist_coque(THX[2], sc); costal = sc[(ds < .03) & (sc[:, 1] < AC[1] - .02)]; costal = costal[::max(1, len(costal) // 400)]; d0 = dist_coque(THX[2], costal)
c = costal - costal.mean(0); n = np.linalg.svd(c, full_matrices=False)[2][2]; n = n if n[2] < 0 else -n       # normale du plan de la scapula, vers l'arrière
def rot(a, t): a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
inf = sc[sc[:, 1].argmin()]; sens = 1 if ((rot(n, .3) @ (inf - AC))[0] > (inf - AC)[0]) else -1; axb = np.cross([0, 1, 0], n); axb /= np.linalg.norm(axb); r = np.radians
def scapula(p, phi): el, av, bas, inte = p; Rc = rot(np.array([0, 1., 0]), -r(av)) @ rot(np.array([0, 0, 1.]), r(el)); Rs = rot(np.array([0, 1., 0]), -r(inte)) @ rot(axb, r(bas)) @ rot(n, sens * r(phi)); return Rc @ (AC - SC) + SC, Rs
PHI, PRO = [-15, 0, 15, 30, 45, 60], [-16, -8, 0, 8, 16, 24]; tab = np.zeros((len(PHI), len(PRO), 4))
mini = np.minimum(d0, .006)                                    # la scapula ne s'approche jamais des côtes à moins de 6 mm (ou de son écart au repos)
for i, phi in enumerate(PHI):
    for j, pro in enumerate(PRO):
        pri = np.array([.22 * phi, pro - .28 * max(phi, 0), 0., .5 * pro]); ec = np.array([4., 3., 6., 8.])
        def res(p):
            c_, Rs = scapula(p, phi); q = (costal - AC) @ Rs.T + c_; d = dist_coque(THX[2], q); return np.r_[np.minimum(0, d - mini) / .0012 / np.sqrt(len(costal)) * 4, (d - d0) / .010 / np.sqrt(len(costal)) * 2.2, (p - pri) / ec * .8]
        m = None
        for dep in (pri, pri + [2, -4, 5, 8], pri + [0, 4, -4, -6]):
            s = least_squares(res, dep, diff_step=.02, max_nfev=40)
            if m is None or s.cost < m.cost: m = s
        tab[i, j] = m.x; c_, Rs = scapula(m.x, phi); d = dist_coque(THX[2], (costal - AC) @ Rs.T + c_)
        if pro in (-16, 0, 16): print(f'scapula φ={phi:3d} protraction={pro:3d} -> clavicule {m.x[0]:6.1f} {m.x[1]:6.1f}, bascule {m.x[2]:6.1f}, interne {m.x[3]:6.1f}  écart aux côtes : repos {d0.mean()*1e3:.0f} mm -> {d.mean()*1e3:.0f} mm, plus proche {d0.min()*1e3:.0f} -> {d.min()*1e3:.0f}, enfoncés {int((d < mini - .003).sum())}/{len(d)}')
tab -= tab[1, 2]                                               # repos = pose d'origine
out = dict(taille=list(A.shape), sat=SAT, champs={g: dict(o=list(map(int, place[g])), n=boites[g][1].tolist(), lo=np.round(boites[g][0], 5).tolist(), h=boites[g][2], sat=SATG.get(g, SAT), sym=GR[g][0][0] in R.MID) for g in GR}, data=base64.b64encode(A.transpose(2, 1, 0).tobytes()).decode())
json.dump(out, open(os.path.join(sys.argv[2], 'champs.json'), 'w'), separators=(',', ':'))
f = os.path.join(sys.argv[2], 'rig.json'); rig = json.load(open(f)); rig['scapula'] = dict(phi=PHI, pro=PRO, n=np.round(n * sens, 5).tolist(), b=np.round(axb, 5).tolist(), t=np.round(tab, 2).tolist()); json.dump(rig, open(f, 'w'), separators=(',', ':'))
pickle.dump(dict(C=C, boites=boites, sat={g: SATG.get(g, SAT) for g in GR}, GR=GR), open('../tmp/champs.pkl', 'wb')); print('champs.json', round(os.path.getsize(os.path.join(sys.argv[2], 'champs.json')) / 1e6, 2), 'Mo', round(time.time() - t0), 's')
