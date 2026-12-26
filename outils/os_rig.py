"""Squelette d'animation : os anatomiques -> os du rig, centres et axes des articulations."""
import re, numpy as np
from scipy.optimize import least_squares
COTE = ['clav', 'scap', 'hum', 'uln', 'rad', 'main', 'p1m', 'p1p', 'p1d'] + [f'p{i}{k}' for i in range(2, 6) for k in 'pmd'] + ['fem', 'pat', 'tib', 'pied', 'ort1', 'ort']
MID = ['bassin', 'L5', 'L4', 'L3', 'L2', 'L1', 'thorax', 'C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1', 'crane', 'machoire', 'larynx']
OS = MID + [c + '.l' for c in COTE] + [c + '.r' for c in COTE]
IX = {n: i for i, n in enumerate(OS)}
PAR = {'bassin': None, 'L5': 'bassin', 'L4': 'L5', 'L3': 'L4', 'L2': 'L3', 'L1': 'L2', 'thorax': 'L1', 'C7': 'thorax', 'C6': 'C7', 'C5': 'C6', 'C4': 'C5', 'C3': 'C4', 'C2': 'C3', 'C1': 'C2', 'crane': 'C1', 'machoire': 'crane', 'larynx': 'C4'}
P1 = {'clav': 'thorax', 'scap': 'clav', 'hum': 'scap', 'uln': 'hum', 'rad': 'uln', 'main': 'rad', 'p1m': 'main', 'p1p': 'p1m', 'p1d': 'p1p', 'fem': 'bassin', 'pat': 'fem', 'tib': 'fem', 'pied': 'tib', 'ort1': 'pied', 'ort': 'pied'}
for i in range(2, 6): P1 |= {f'p{i}p': 'main', f'p{i}m': f'p{i}p', f'p{i}d': f'p{i}m'}
for c in COTE:
    for s in '.l', '.r': PAR[c + s] = P1[c] if P1[c] in MID else P1[c] + s
# cordes : muscles tendus en ligne droite entre deux os, sans suivre celui du milieu. Deux os virtuels par corde (un par extrémité), calculés dans squelette.js : origine, terminaison, os qui donne l'orientation
CORDES = {'ij': ('bassin', 'tib', 'fem'), 'gr': ('bassin', 'tib', 'fem'), 'tl': ('scap', 'hum', 'hum')}
VIRT = [c + e for c in CORDES for e in '12']
for s in '.l', '.r':
    for v in VIRT: OS.append(v + s); IX[v + s] = len(OS) - 1; PAR[v + s] = CORDES[v[:2]][2] + s
def chaine(n):
    r = []
    while n: r.append(n); n = PAR[n]
    return r
def ferme(E):
    """Ajoute tous les os situés sur les chemins qui relient les os de E."""
    E = list(E); R = set(E)
    for a in E:
        for b in E:
            A, B = chaine(a), chaine(b); k = next(x for x in A if x in B); R |= set(A[:A.index(k) + 1]) | set(B[:B.index(k) + 1])
    return R
D = dict(first=1, second=2, third=3, fourth=4, fifth=5)
def rig_de(nom):
    """Nom Z-Anatomy (sans suffixe de côté) -> os du rig sans côté."""
    n = nom.lower()
    if m := re.match(r'vertebra ([cl]\d)', n): return m[1].upper()
    if n.startswith('atlas'): return 'C1'
    if n.startswith('axis'): return 'C2'
    if re.search(r'mandible|lower .*(tooth|molar|canine|incisor|premolar)', n): return 'machoire'
    if re.search(r'hyoid bone|thyroid cart|cricoid|arytenoid|corniculate', n): return 'larynx'
    if re.search(r'vertebra t|rib|sternum|xiphoid', n): return 'thorax'
    if re.search(r'sacrum|coccyx|hip bone|ilium|pubi|ischi', n): return 'bassin'
    if m := re.match(r'(proximal|middle|distal) phalanx of (\w+) finger of (hand|foot)', n):
        i = D[m[2]]
        if m[3] == 'foot': return 'ort1' if i == 1 else 'ort'
        return f'p{i}' + m[1][0]
    if 'metacarpal' in n: return 'p1m' if n.startswith('first') else 'main'
    if re.search(r'metatarsal|talus|calcaneus|navicular|cuboid|cuneiform|sesamoid', n): return 'pied'
    if re.search(r'scaphoid|lunate|triquetrum|pisiform|trapezi|trapezoid|capitate|hamate', n): return 'main'
    for k, v in dict(clavicle='clav', scapula='scap', humerus='hum', ulna='uln', radius='rad', femur='fem', patella='pat', tibia='tib', fibula='tib').items():
        if n.startswith(k): return v
    return 'crane'
unit = lambda a: np.asarray(a, float) / np.linalg.norm(a)
def sphere(p):
    A = np.c_[2 * p, np.ones(len(p))]; x = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None)[0]; return x[:3], np.sqrt(x[3] + x[:3] @ x[:3])
def axe_cylindre(p, c0):
    def res(q):
        d = unit([1, q[2], q[3]]); c = np.array([c0[0], q[0], q[1]]); w = p - c; a = w @ d; r = np.linalg.norm(w - a[:, None] * d, axis=1); X = np.vander(a / .02, 5)
        return r - X @ np.linalg.lstsq(X, r, rcond=None)[0]
    s = least_squares(res, [c0[1], c0[2], 0, 0], x_scale=[.01, .01, .1, .1], loss='soft_l1', f_scale=.001, bounds=([c0[1] - .02, c0[2] - .02, -.2, -.2], [c0[1] + .02, c0[2] + .02, .2, .2]))
    return np.array([c0[0], s.x[0], s.x[1]]), unit([1, s.x[2], s.x[3]]), np.abs(res(s.x)).mean()
def pivots(B, J):
    """B : nom -> (sommets, masque cartilage) des os gauches et du milieu ; J : idem ligaments (disques). Renvoie os -> (centre, axe principal)."""
    P = {}; X = np.array([1., 0, 0]); g = lambda n: B[n][0]; k = lambda n: B[n][1]
    # hanche, épaule : sphères ajustées sur la tête
    f = g('Femur'); h = f[(f[:, 1] > f[:, 1].max() - .045) & (f[:, 0] < f[:, 0].min() + .03)]; c, r = sphere(h); P['fem'] = (c, X); print('hanche', c.round(4), 'r', r.round(4))
    f2 = g('Humerus'); h = f2[(f2[:, 1] > f2[:, 1].max() - .03) & (f2[:, 0] < f2[:, 0].min() + .028)]; c, r = sphere(h); P['hum'] = (c, X); print('épaule', c.round(4), 'r', r.round(4))
    # genou
    d = f[(k('Femur') > .5) & (f[:, 1] < f[:, 1].min() + .05)]; d = d if len(d) > 60 else f[f[:, 1] < f[:, 1].min() + .035]
    c0 = d.mean(0) + [0, .012, -.008]; c, a, e = axe_cylindre(d[d[:, 2] < d[:, 2].max() - .012], c0); print('genou', c.round(4), a.round(3), 'résidu mm', (e * 1e3).round(2)); P['tib'] = (c, a); P['pat'] = (c, a)
    # cheville : ligne des malléoles
    fi, ti = g('Fibula'), g('Tibia'); ml = fi[fi[:, 1].argmin()]; tm = ti[ti[:, 0] < ti[ti[:, 1] < ti[:, 1].min() + .03][:, 0].min() + .012]; mm = tm[tm[:, 1].argmin()]
    ta = g('Talus'); a = unit(ml - mm); P['pied'] = (np.array([(ml[0] + mm[0]) / 2, ta[:, 1].max() - .017, (ml[2] + mm[2]) / 2]), a); print('cheville', P['pied'][0].round(4), a.round(3))
    # orteils
    m1, m5 = g('First metatarsal bone'), g('Fifth metatarsal bone'); m2 = g('Second metatarsal bone')
    tete = lambda v: v[v[:, 2] > v[:, 2].max() - .012].mean(0)
    P['ort1'] = (tete(m1), X); P['ort'] = ((tete(m2) + tete(m5)) / 2, unit(tete(m5) - tete(m2)))
    # coude et avant-bras : axes déjà validés sur la première version
    P['uln'] = (np.array([0.215, 0, 0]), X)
    # poignet et doigts
    cap = g('Capitate bone'); P['main'] = (cap[cap[:, 1] > cap[:, 1].max() - .006].mean(0), X)
    from scipy.spatial import cKDTree
    def joint(a, b, r=.0035):
        A, C = g(a), g(b); dd = cKDTree(C).query(A)[0]; q = A[dd < dd.min() + .0035].mean(0); return q + unit(A.mean(0) - q) * r
    N = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth']; H = lambda k, i: f'{k} phalanx of {N[i].lower()} finger of hand'
    kn = {i: joint(f'{N[i]} metacarpal bone', H('Proximal', i), .005) for i in range(1, 6)}
    lat = unit(kn[2] - kn[5])
    for i in range(2, 6):
        p2 = joint(H('Proximal', i), H('Middle', i)); p3 = joint(H('Middle', i), H('Distal', i)); t = g(H('Distal', i)); bout = t[np.linalg.norm(t - p3, axis=1).argmax()]
        for nm, c, u in ((f'p{i}p', kn[i], p2 - kn[i]), (f'p{i}m', p2, p3 - p2), (f'p{i}d', p3, bout - p3)): u = unit(u); P[nm] = (c, unit(lat - u * (lat @ u)))
    tz = g('Trapezium bone'); mc = g('First metacarpal bone'); c = joint('Trapezium bone', 'First metacarpal bone', .003); p2 = joint(H('Proximal', 1), H('Distal', 1))
    palme = unit(np.cross(lat, kn[3] - P['main'][0]));  # vers l'avant ou l'arrière
    palme = palme if palme[2] > 0 else -palme
    u = unit(kn[1] - c); ax = unit(np.cross(u, palme)); 
    P['p1m'] = (c, ax); P['p1p'] = (kn[1], unit(np.cross(unit(p2 - kn[1]), palme))); P['p1d'] = (p2, unit(np.cross(unit(p2 - kn[1]), palme)))
    # ceinture scapulaire
    cl = g('Clavicle'); P['clav'] = (cl[cl[:, 0] < cl[:, 0].min() + .008].mean(0), X); P['scap'] = (cl[cl[:, 0] > cl[:, 0].max() - .008].mean(0), X)
    # colonne : centre des disques
    dis = {'L5': 'L5-S1', 'L4': 'L4-L5', 'L3': 'L3-L4', 'L2': 'L2-L3', 'L1': 'L1-L2', 'thorax': 'T12-L1', 'C7': 'C7-T1', 'C6': 'C6-C7', 'C5': 'C5-C6', 'C4': 'C4-C5', 'C3': 'C3-C4', 'C2': 'C2-C3'}
    for o, d in dis.items(): v = J['Intervertebral disc ' + d][0]; P[o] = ((v.min(0) + v.max(0)) / 2 * [0, 1, 1], X)
    a1, a2 = g('Atlas (C1)'), g('Axis (C2)'); P['C1'] = (np.array([0, a1[:, 1].mean(), a2[a2[:, 1] > a2[:, 1].max() - .01][:, 2].mean()]), X)
    P['crane'] = (np.array([0, a1[:, 1].max(), a1[:, 2].max() - .02]), X)
    m = g('Mandible'); m = m[m[:, 0] > 0]; t = m[(m[:, 1] > m[:, 1].max() - .012) & (m[:, 2] < np.median(m[:, 2]))]; P['machoire'] = (t.mean(0) * [0, 1, 1], X)
    P['larynx'] = (np.array([0, *g('Hyoid bone').mean(0)[1:]]), X); sac = g('Sacrum'); P['bassin'] = (np.array([0, *sac.mean(0)[1:]]), X)
    return P
