"""Genou : la peau d'origine passe à 3 cm devant la rotule. On la resserre sur les plans profonds (rotule, tendons, fascia) et les
vaisseaux et nerfs sous-cutanés suivent. affine(OUTS) modifie les sommets de la peau et des réseaux sur place ; seul : corrige construit.pkl et models."""
import numpy as np, pickle, json, base64, sys, os
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
BAS, HAUT = .285, .660
def normales(v, f):
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
def nuage(O, couches):
    Q = []
    for o in O:
        if o['couche'] not in couches: continue
        v, f = np.asarray(o['v'], float), np.asarray(o['f'])
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; g = (np.minimum(np.minimum(a[:, 1], b[:, 1]), c[:, 1]) < HAUT + .02) & (np.maximum(np.maximum(a[:, 1], b[:, 1]), c[:, 1]) > BAS - .02); a, b, c = a[g], b[g], c[g]
        n = np.ceil(np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1)) / .003).astype(int).clip(1, 12)
        for k in np.unique(n):
            m = n == k
            for i in range(k + 1):
                for j in range(k + 1 - i): Q.append(a[m] * (1 - (i + j) / k) + b[m] * (i / k) + c[m] * (j / k))
    Q = np.concatenate(Q); return np.concatenate([Q, Q * [-1, 1, 1]])
def affine(O, dire=print):
    P = next(o for o in O if o['couche'] == 'peau' and o['nom'] == 'Peau'); v0 = np.asarray(P['v'], float); f = np.asarray(P['f']); v = v0.copy()
    zone = np.where((v[:, 1] > BAS) & (v[:, 1] < HAUT) & (np.abs(v[:, 0]) < .2))[0]; K = cKDTree(nuage(O, ('os', 'muscles', 'ligaments', 'fascias')))
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); n = len(v); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = ((A + A.T) > 0).astype(float); A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    y = v0[:, 1]; n0 = normales(v0, f)
    for _ in range(6): n0 = A @ n0
    n0 /= np.maximum(np.linalg.norm(n0, axis=1), 1e-9)[:, None]
    w = ss(.300, .370, y) * (1 - ss(.54, .66, y)) * ss(-.05, .70, n0[:, 2]) * (np.abs(v0[:, 0]) < .2)
    R_ = next(np.asarray(o['v'], float) for o in O if o['couche'] == 'os' and o['nom'] == 'Patella'); cr = (R_.min(0) + R_.max(0)) / 2        # la rotule se devine : 4,5 mm dessus, un peu plus autour
    rr = np.hypot(np.abs(v0[:, 0]) - cr[0], y - cr[1]); but = np.interp(y, [.30, .34, .40, .46, .48, .50, .54, .60], [.0070, .0062, .0070, .0085, .0105, .0125, .0135, .0130]); but = but - (but - .0042) * np.exp(-(rr / .021) ** 4)
    for it in range(26):
        nn = normales(v, f); nn = A @ (A @ nn); nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]
        d = np.zeros(n); d[zone] = K.query(v[zone], workers=4)[0]; pas = np.clip(d - but, -.0015, .0035) * w
        for _ in range(5): pas = .4 * pas + .6 * (A @ pas)
        v = v - nn * pas[:, None]; L = A @ v - v; v = v + L * (.30 * w)[:, None]
    d = np.zeros(n); d[zone] = K.query(v[zone], workers=4)[0]; dep = np.linalg.norm(v - v0, axis=1)
    m = (np.abs(y - .445) < .02) & (n0[:, 2] > .7) & (np.abs(v0[:, 0]) < .2); d0 = K.query(v0[m])[0]
    dire(f'genou : peau devant la rotule {np.median(d0)*1000:.1f} → {np.median(d[m])*1000:.1f} mm, déplacement max {dep.max()*1000:.1f} mm, écart mini {d[w > .3].min()*1000:.1f} mm, {int((dep > 1e-4).sum())} sommets')
    # vaisseaux et nerfs entre le plan profond et la peau : déplacés dans la même proportion
    i = np.where(dep > 1e-4)[0]; KP = cKDTree(v0[i]); D = v - v0; nb = 0
    for o in O:
        if o['couche'] not in ('arteres', 'veines', 'nerfs'): continue
        q = np.asarray(o['v'], float); g = (q[:, 1] > BAS) & (q[:, 1] < HAUT)
        if not g.any(): continue
        x = q[g]; dp = K.query(x)[0]; ds, j = KP.query(x, k=6); ok = ds[:, 0] < .040; r = np.exp(-(ds / .012) ** 2) + 1e-9; mv = (D[i][j] * r[:, :, None]).sum(1) / r.sum(1)[:, None]
        t = np.clip((dp - .0008) / np.maximum(dp + ds[:, 0] - .0008, 1e-6), 0, 1) * ok; x2 = x + mv * t[:, None]; q = q.copy(); q[g] = x2; o['v'] = q; nb += int((t * np.linalg.norm(mv, axis=1) > 2e-4).sum())
        if o.get('ce') is not None: c = np.asarray(o['ce'], float).copy(); c[g] += mv * t[:, None]; o['ce'] = c
    dire(f'genou : {nb} sommets de vaisseaux et nerfs déplacés avec la peau'); P['v'] = v; return v0
if __name__ == '__main__':
    B = sys.argv[1]; D = pickle.load(open(B + '/tmp/construit.pkl', 'rb')); O = D['OUTS']; avant = {id(o): np.asarray(o['v']).copy() for o in O}
    affine(O)
    for g, cs in (('peau', ('peau',)), ('reseaux', ('arteres', 'veines', 'nerfs'))):
        p = f'{B}/models/{g}.json'; J = json.load(open(p)); d = J[0]; lo, hi = np.array(d['lo']), np.array(d['hi']); st = [o for o in O if o['couche'] in cs]; assert len(st) == len(d['st']) and all(len(o['v']) == s['v'] for o, s in zip(st, d['st']))
        q = np.frombuffer(base64.b64decode(d['pos']), '<u2').reshape(-1, 3).copy(); k = 0; ch = 0
        for o in st:
            n = len(o['v']); a = np.round((avant[id(o)] - lo) / (hi - lo) * 65535).astype('<u2'); assert np.abs(a.astype(int) - q[k:k + n].astype(int)).max() <= 1, o['nom']; b = np.round((np.asarray(o['v']) - lo) / (hi - lo) * 65535).astype('<u2'); ch += int((np.abs(b.astype(int) - a.astype(int)).max(1) > 0).sum()); q[k:k + n] = np.where(b == a, q[k:k + n], b); k += n
        d['pos'] = base64.b64encode(q.tobytes()).decode(); json.dump(J, open(p, 'w'), ensure_ascii=False, separators=(',', ':')); print(g, ch, 'sommets modifiés', os.path.getsize(p))
    pickle.dump(D, open(B + '/tmp/construit.pkl', 'wb'))
