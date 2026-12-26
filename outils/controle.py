"""Contrôle hors ligne : déforme muscles et ligaments dans toutes les poses et mesure ce qui entre dans les os et ce qui s'étire trop.
Usage : python controle.py ../tmp/poses.json ../tmp/construit.pkl [couche] [filtre d'exercice]"""
import sys, json, pickle, re, collections, numpy as np
from scipy.spatial import cKDTree
import os_rig as R
J = json.load(open(sys.argv[1])); D = pickle.load(open(sys.argv[2], 'rb')); OUTS = D['OUTS']; P = D['P']; couche = sys.argv[3] if len(sys.argv) > 3 else 'muscles'; fil = sys.argv[4] if len(sys.argv) > 4 else ''
def tourne(q, v): return v + 2 * np.cross(q[..., :3], np.cross(q[..., :3], v) + q[..., 3:] * v)
def normales(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.zeros_like(v)
    for k in range(3): np.add.at(o, f[:, k], n)
    return o / (np.linalg.norm(o, axis=1, keepdims=True) + 1e-20)
def deforme(o, M, mir=False):
    v, c = o['v'], o['ce'] if o.get('ce') is not None else o['v']; i, w = o['bi'].astype(int), o['bw'] / 255.
    if mir: v, c = v * [-1, 1, 1], c * [-1, 1, 1]; i = MIR[i]
    q, t = M[i * 2], M[i * 2 + 1][..., :3]; r = (q * w[..., None]).sum(1); r /= np.linalg.norm(r, axis=1, keepdims=True); m = ((tourne(q, c[:, None].repeat(4, 1)) + t) * w[..., None]).sum(1); return tourne(r, v - c) + m
MIR = np.array([R.IX[n.replace('.l', '.r')] if n.endswith('.l') else R.IX[n.replace('.r', '.l')] if n.endswith('.r') else k for k, n in enumerate(R.OS)])
if __name__ == '__main__':
    os_ = collections.defaultdict(lambda: ([], []))
    for o in OUTS:
        if o['couche'] != 'os': continue
        b = int(o['bi'][0, 0]); n = normales(o['v'], o['f'])
        os_[b][0].append(o['v']); os_[b][1].append(n)
        if o['cote'] == 'l': os_[MIR[b]][0].append(o['v'] * [-1, 1, 1]); os_[MIR[b]][1].append(n * [-1, 1, 1])
    os_ = {b: (np.vstack(a), np.vstack(n)) for b, (a, n) in os_.items()}; KD = {b: cKDTree(a) for b, (a, n) in os_.items()}
    L = [o for o in OUTS if o['couche'] == couche and o['cote'] in ('l', '') and not (abs(o['v'][:, 0]).max() < .07 and o['v'][:, 1].min() > 1.5)]
    poses = [p for p in J['out'] if fil in p['id']]; res = collections.defaultdict(lambda: [0, 0, '', 0., '']); tot = 0; par = collections.Counter()
    for p in poses:
        M = np.array(p['d']).reshape(-1, 4)
        for o in L:
            x = deforme(o, M); bs = np.unique(o['bi'][o['bw'] > 12]); d = np.full(len(x), 0.); r = res[o['nom']]
            e = o['f'][:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); l0 = np.linalg.norm(o['v'][e[:, 0]] - o['v'][e[:, 1]], axis=1); l1 = np.linalg.norm(x[e[:, 0]] - x[e[:, 1]], axis=1); et = np.percentile(l1[l0 > .001] / l0[l0 > .001], 99.5) if (l0 > .001).any() else 1
            if et > r[3]: r[3] = et; r[4] = f"{p['id']} {p['u']:.2f}"
            for b in bs:
                q = M[b * 2] * [-1, -1, -1, 1]; y = tourne(q[None], x - M[b * 2 + 1][:3]); k = KD[b]; g, i = k.query(y, k=3, distance_upper_bound=.02); ok = np.isfinite(g[:, 2]); s = np.median(((y[ok][:, None] - os_[b][0][i[ok]]) * os_[b][1][i[ok]]).sum(2), 1); z = np.zeros(len(x)); z[ok] = np.where(s < 0, -s, 0); d = np.maximum(d, z)
            n = int((d > .002).sum()); par[p['id']] += n; tot += n
            if d.max() > r[0]: r[0] = d.max(); r[2] = f"{p['id']} {p['u']:.2f}"
            r[1] = max(r[1], n)
    print(couche, 'total de sommets enfoncés de plus de 2 mm, par exercice :', dict(par))
    print('--- pires pénétrations'); [print(f"{n[:48]:48s} {r[0]*1e3:5.1f} mm  {r[1]:4d} sommets  {r[2]}") for n, r in sorted(res.items(), key=lambda x: -x[1][1])[:28]]
    print('--- pires étirements'); [print(f"{n[:48]:48s} x{r[3]:4.1f}  {r[4]}") for n, r in sorted(res.items(), key=lambda x: -x[1][3])[:22]]
