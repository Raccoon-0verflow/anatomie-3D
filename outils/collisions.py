"""Choisit pour chaque sommet les deux os dont il faut l'écarter, et vérifie le résultat dans toutes les poses.
Usage : python collisions.py ../tmp/poses.json ../tmp/construit.pkl [dossier models à compléter]"""
import sys, re, json, pickle, time, collections, numpy as np
from scipy.ndimage import map_coordinates
import os_rig as R
t0 = time.time(); J = json.load(open(sys.argv[1])); D = pickle.load(open(sys.argv[2], 'rb')); OUTS = D['OUTS']; F = pickle.load(open('../tmp/champs.pkl', 'rb')); C, B, SAT, GR = F['C'], F['boites'], F['sat'], F['GR']; G = list(GR)
L = [o for o in OUTS if o['couche'] in ('muscles', 'ligaments', 'fascias')]; n = np.cumsum([0] + [len(o['v']) for o in L]); V = np.vstack([o['v'] for o in L]); CE = np.vstack([o['ce'] if o.get('ce') is not None else o['v'] for o in L]); BI = np.vstack([o['bi'] for o in L]).astype(int); BW = np.vstack([o['bw'] for o in L]) / 255.; BW /= BW.sum(1, keepdims=True)
OSG = [R.IX[(b[0] if b[0] in R.MID else b[0] + '.l')] for b, h in GR.values()]; SYM = [b[0] in R.MID for b, h in GR.values()]
def tourne(q, v): u = q[..., :3]; t = np.cross(u, v) + q[..., 3:] * v; return v + 2 * np.cross(u, t)
def champ(g, l):
    lo, nn, h = B[G[g]]; u = (l - lo) / h; ok = ((u > 0) & (u < np.array(nn) - 1)).all(1); s = SAT[G[g]]; d = np.full(len(l), s); d[ok] = map_coordinates(C[G[g]], u[ok].T, order=1); return np.clip(d, -s, s)
def plie(g, l): return l * np.where(l[:, :1] < 0, [-1, 1, 1], [1, 1, 1]) if SYM[g] else l
NAPPE = re.compile(r'trapezius|^Latissimus|^Rhomboid|^Levator scapulae|^Serratus anterior|^Pectoralis minor|pectoralis major|^Platysma')   # nappes qui glissent sur la cage thoracique : elles gardent leur distance du repos
nap = np.concatenate([np.full(len(o['v']), bool(NAPPE.search(o['nom']))) for o in L])
REP = np.stack([np.minimum(champ(g, plie(g, V)), np.where(nap, .028, .003) if G[g] == 'thorax' else .0012) for g in range(len(G))])   # distance à conserver : celle du repos, au plus ce seuil
def deforme(M):
    q, t = M[BI * 2], M[BI * 2 + 1][..., :3]; r = (q * BW[..., None]).sum(1); r /= np.linalg.norm(r, axis=1, keepdims=True); m = ((tourne(q, CE[:, None].repeat(4, 1)) + t) * BW[..., None]).sum(1); return tourne(r, V - CE) + m
poses = [np.array(p['d']).reshape(-1, 4) for p in J['out']]; idp = [p['id'] for p in J['out']]; besoin = np.zeros((len(G), len(V)), 'f4'); X = []
for M in poses:
    x = deforme(M); X.append(x.astype('f4'))
    for g in range(len(G)):
        k = OSG[g] * 2; l = tourne(M[k] * [-1, -1, -1, 1], x - M[k + 1][:3]); besoin[g] = np.maximum(besoin[g], REP[g] - champ(g, plie(g, l)))
o = np.argsort(-besoin, 0); ch = o[:2].T.copy() + 1; v = np.take_along_axis(besoin, o[:2], 0).T; ch[v < .0004] = 0; ch = np.c_[ch, nap.astype(int)]; print('sommets', len(V), ' concernés', int((ch[:, 0] > 0).sum()), ' par deux os', int((ch[:, 1] > 0).sum()), ' 3e os en plus de 2 mm', int((np.take_along_axis(besoin, o[2:3], 0) > .002).sum()), round(time.time() - t0), 's')
def pousse(M, x, ch, tours=2):
    x = x.astype('f8').copy()
    for _ in range(tours):
        for c in (0, 1):
            for g in range(len(G)):
                i = np.where(ch[:, c] == g + 1)[0]
                if not len(i): continue
                k = OSG[g] * 2; q, t = M[k], M[k + 1][:3]; l = tourne(q * [-1, -1, -1, 1], x[i] - t); s = np.where(l[:, :1] < 0, [-1, 1, 1], [1, 1, 1]) if SYM[g] else np.ones((len(l), 3)); l = l * s; d = champ(g, l); m = REP[g][i] - d; a = m > 0
                if not a.any(): continue
                p = l[a]; e = B[G[g]][2]; gr = np.stack([champ(g, p + np.eye(3)[z] * e) - champ(g, p - np.eye(3)[z] * e) for z in range(3)], 1); gr /= np.linalg.norm(gr, axis=1, keepdims=True) + 1e-9; p = p + gr * m[a][:, None]; x[i[a]] = tourne(q, p * s[a]) + t
    return x
av = collections.Counter(); ap = collections.Counter(); res = np.zeros(len(V)); resav = np.zeros(len(V)); ou = np.zeros(len(V), int); bouge = np.zeros(len(V))
for ip, (M, x) in enumerate(zip(poses, X)):
    y = pousse(M, x, ch[:, :2]); bouge = np.maximum(bouge, np.linalg.norm(y - x, axis=1))
    for g in range(len(G)):
        k = OSG[g] * 2; f = lambda z: np.minimum(REP[g], 0) - champ(g, plie(g, tourne(M[k] * [-1, -1, -1, 1], z - M[k + 1][:3]))); a, b = f(x), f(y); av[idp[ip]] += int((a > .002).sum()); ap[idp[ip]] += int((b > .002).sum()); resav = np.maximum(resav, a); u = b > res; res[u] = b[u]; ou[u] = ip
print('enfoncés de plus de 2 mm avant', dict(av)); print('après', dict(ap)); print('déplacement maxi', (bouge.max() * 1e3).round(1), 'mm ; plus de 8 mm :', int((bouge > .008).sum()))
T = sorted([(int((res[n[i]:n[i + 1]] > .002).sum()), L[i]['nom'], res[n[i]:n[i + 1]].max() * 1e3, idp[ou[n[i] + res[n[i]:n[i + 1]].argmax()]], G[int(ch[n[i] + res[n[i]:n[i + 1]].argmax(), 0]) - 1]) for i in range(len(L))], reverse=True)[:16]
print('--- restent :'); [print(f'{a:4d} {b[:52]:52s} {c:5.1f} mm {d} {e}') for a, b, c, d, e in T]
pickle.dump(dict(ch=ch, noms=[(o['couche'], o['nom'], o['cote']) for o in L], n=n), open('../tmp/chocs.pkl', 'wb')); 
if len(sys.argv) > 3:                                          # écriture dans les fichiers de la page, dans l'ordre de construction
    import base64
    par = {(o['couche'], o['nom'], o['cote']): ch[n[i]:n[i + 1]].astype('u1') for i, o in enumerate(L)}
    for g, cs in dict(muscles=['muscles'], liens=['ligaments', 'fascias', 'insertions']).items():
        p = f'{sys.argv[3]}/{g}.json'; d = json.load(open(p)); a = [par.get((o['couche'], o['nom'], o['cote']), np.zeros((len(o['v']), 3), 'u1')) for o in OUTS if o['couche'] in cs]; assert sum(map(len, a)) == d[0]['nv'], (sum(map(len, a)), d[0]['nv'])
        d[0]['ch'] = base64.b64encode(np.concatenate(a).tobytes()).decode(); json.dump(d, open(p, 'w'), ensure_ascii=False, separators=(',', ':')); print(p, 'mis à jour')
print(round(time.time() - t0), 's')
