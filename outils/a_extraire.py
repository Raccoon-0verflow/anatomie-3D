"""Étape A : Z-Anatomy (Startup.blend) -> tmp/brut.pkl  (maillages allégés, courbes, zones d'insertion).
Usage : python a_extraire.py Startup.blend tmp/brut.pkl [motif]     (pip install bpy numpy scipy)
Avec un motif (expression régulière), seules les structures qui correspondent sont relues et remplacées dans brut.pkl."""
import bpy, sys, re, os, pickle, collections
import numpy as np
SRC, OUT = sys.argv[1:3]; MOTIF = sys.argv[3] if len(sys.argv) > 3 else None
bpy.ops.wm.open_mainfile(filepath=SRC, use_scripts=False)
D = bpy.data.objects
MW = {o.name: np.array(o.matrix_world) for o in D}
for sc in bpy.data.scenes: sc.name = 'ancien_' + sc.name
NS = bpy.data.scenes.new('travail'); bpy.context.window.scene = NS; SC = NS.collection   # scène vide : sinon Blender réévalue 4000 objets à chaque pas
to_y = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
def col(o):
    c = o.users_collection; return c[0].name if c else ''
def aire(o):
    s = np.empty(len(o.data.polygons)); o.data.polygons.foreach_get('area', s); return s.sum() * 1e4
def prendre(src, mods=None, sub=0, cible=None, k=6, base=200, soude=True):
    """mods : types de modificateurs d'origine à garder."""
    o = src.copy(); o.data = src.data.copy(); o.parent = None; o.constraints.clear(); SC.objects.link(o)
    for m in list(o.modifiers):
        if m.type not in (mods or ()): o.modifiers.remove(m)
    if o.type == 'MESH':
        if soude and not mods: w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 2e-5
        if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    o.modifiers.new('t', 'TRIANGULATE')
    NS.view_layers[0].update(); dg = NS.view_layers[0].depsgraph; ev = o.evaluated_get(dg); m = ev.to_mesh(); n = len(m.polygons)
    if n == 0: bpy.data.objects.remove(o); return None
    if cible is None:
        s = np.empty(n); m.polygons.foreach_get('area', s); cible = min(base + s.sum() * 1e4 * k, 5500)
    if n > cible * 1.1:
        ev.to_mesh_clear(); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = cible / n; NS.view_layers[0].update()
        ev = o.evaluated_get(NS.view_layers[0].depsgraph); m = ev.to_mesh()
    m.calc_loop_triangles(); v = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    M = MW[src.name]; v = v @ M[:3, :3].T + M[:3, 3]; T = m.loop_triangles
    f = np.empty(len(T) * 3, int); T.foreach_get('vertices', f); f = f.reshape(-1, 3); mi = np.empty(len(T), int); T.foreach_get('material_index', mi)
    nm = [(s.material.name if s.material else '') for s in src.material_slots] or ['']
    if np.linalg.det(M[:3, :3]) < 0: f = f[:, ::-1]
    ev.to_mesh_clear(); bpy.data.objects.remove(o)
    return dict(v=to_y(v), f=f, mat=np.minimum(mi, len(nm) - 1), noms=nm)
def courbe(o):
    L = []; M = MW[o.name]; e = abs(np.linalg.det(M[:3, :3])) ** (1 / 3); bd = o.data.bevel_depth * e
    for sp in o.data.splines:
        P, R = [], []
        if sp.type == 'BEZIER':
            b = sp.bezier_points
            for i in range(len(b) - 1 + bool(sp.use_cyclic_u)):
                c, d = b[i], b[(i + 1) % len(b)]; p = [np.array(x) for x in (c.co, c.handle_right, d.handle_left, d.co)]
                for t in np.linspace(0, 1, 9)[:-1]: P.append((1-t)**3*p[0]+3*(1-t)**2*t*p[1]+3*(1-t)*t*t*p[2]+t**3*p[3]); R.append(c.radius + (d.radius - c.radius) * t)
            if len(b): P.append(np.array(b[-1].co)); R.append(b[-1].radius)
        else: P = [np.array(x.co)[:3] for x in sp.points]; R = [x.radius for x in sp.points]
        if len(P) > 1: L.append((to_y(np.array(P) @ M[:3, :3].T + M[:3, 3]), np.array(R) * bd))
    return L
def cote(o):
    """'l' (sera dédoublé en miroir), 'r' (seulement si différent du gauche), '' milieu, None = ignorer."""
    n = o.name; m = re.fullmatch(r'(.*)\.(\w+)', n)
    if not m: return n, None if n in MIROIR or D.get(n + '.l') else ''      # copie d'une structure paire dont le suffixe s'est perdu
    b, s = m[1], m[2]
    if s == 'l': return b, 'l'
    if s == 'r':
        if b in MIROIR: return b, 'miroir'                    # dessiné seulement à droite, existe des deux côtés
        if b in IMPAIR: return b, ''                          # bronches du poumon droit
        g = D.get(b + '.l'); return (b, 'r') if g and g.data != o.data else (b, None)
    return b, None
MIROIR = ('Iliocostalis colli muscle', 'Intra-articular ligament of head of rib'); IMPAIR = ('Intermediate bronchus', 'Middle lobar bronchus')
S = []
def ajoute(b, c, couche, **k):
    if c == 'miroir': c = 'l'; k['v'] = k['v'] * [-1, 1, 1]; k['f'] = k['f'][:, ::-1]
    S.append(dict(nom=b, cote=c, couche=couche, **k))
X = re.compile(r'penis|Glans|Testis|Epididymis|testicular|Urethra|Hairs|Eyelashes|cells of ethmoid|Sinus of|corpus cavernosum|spongiosum', re.I)
MID = 0
for o in list(D):
    if o.type not in ('MESH', 'CURVE') or X.search(o.name) or MOTIF and not re.search(MOTIF, o.name): continue
    C = col(o)[:2]; b, c = cote(o)
    if C == '2:':
        m = re.fullmatch(r'(.+)\.([oe])\d?(l?)', o.name)
        if m and o.type == 'MESH' and len(o.data.polygons):
            g = prendre(o, soude=False, cible=1e9)
            if g: ajoute(m[1], 'l' if m[3] else '', 'insertion', type=m[2], os=o.parent.name if o.parent else '', **g)
        continue
    if c is None or C not in ('1:', '3:', '4:', '5:', '6:', '7:', '8:', '9:'): continue
    if o.type == 'MESH' and not len(o.data.polygons): continue
    a = dict(col=col(o))
    if o.type == 'CURVE':
        if o.data.bevel_object or b in ('Jejunum', 'Ileum'):
            g = prendre(o, mods=('SOLIDIFY',), k=8)
            if g: ajoute(b, c, C, **a, **g)
        else:
            L = courbe(o)
            if L: ajoute(b, c, C, **a, fils=L)
        continue
    n = len(o.data.polygons)
    if C == '1:': g = prendre(o, mods=('SUBSURF', 'MIRROR'), sub=1 if n < 1200 else 0, k=9, base=260) if not o.modifiers else prendre(o, mods=('SUBSURF', 'MIRROR', 'ARRAY', 'CURVE'), k=9, base=260)
    elif C == '3:': g = prendre(o, mods=('SOLIDIFY', 'SUBSURF', 'MIRROR', 'ARRAY', 'CURVE', 'SKIN'), k=10, base=160)
    elif C == '4:': g = prendre(o, mods=('SOLIDIFY', 'SUBSURF', 'MIRROR') if o.modifiers else None, k=4, base=220)
    elif C == '9:': g = prendre(o, soude=False, cible=1e9)
    elif C == '6:':
        if not re.search(r'thymus|Spleen|tonsil', b): continue
        g = prendre(o, k=5, base=300)
    elif C == '7:': g = prendre(o, k=9, base=150)
    else: g = prendre(o, mods=('SOLIDIFY', 'SUBSURF', 'MIRROR') if o.modifiers else None, sub=1 if n < 3000 and not o.modifiers else 0, k=9, base=300)
    if g: ajoute(b, c, C, **a, **g)
if MOTIF: noms = {s['nom'] for s in S}; print('relues :', [(s['nom'], s['cote'], s['couche'], len(s.get('f', ())) or [len(q[0]) for q in s['fils']]) for s in S]); S = [s for s in pickle.load(open(OUT, 'rb')) if s['nom'] not in noms] + S
pickle.dump(S, open(OUT, 'wb'))
t = collections.Counter(); q = collections.Counter()
for s in S: t[s['couche']] += len(s['f']) if 'f' in s else 0; q[s['couche']] += 1
print({k: (q[k], t[k]) for k in q})
