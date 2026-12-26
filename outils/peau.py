"""Peau : soude les régions, bouche les trous, garde une seule enveloppe et lisse le bassin (mannequin neutre)."""
import re, numpy as np, bpy, bmesh
def enveloppe(S, cible=95000):
    bm = bmesh.new()
    def met(v, f):
        q = [bm.verts.new((x[0], -x[2], x[1])) for x in v]
        for a in f:
            try: bm.faces.new([q[i] for i in a])
            except ValueError: pass
    for s in S:
        if s['couche'] != '9:' or re.search(r'^(Nail|Perionyx|Eyebrow|Urogenital|Anal reg)', s['nom']): continue
        met(s['v'], s['f'])
        if s['cote'] == 'l': met(s['v'] * [-1, 1, 1], s['f'][:, ::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1.5e-4)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    bord = [e for e in bm.edges if e.is_boundary]; vis = set(); L = []
    for e in bord:                                        # boucles de bord
        if e in vis: continue
        pile = [e]; vis.add(e); g = [e]
        while pile:
            for v in pile.pop().verts:
                for x in v.link_edges:
                    if x.is_boundary and x not in vis: vis.add(x); pile.append(x); g.append(x)
        L.append(g)
    for g in sorted(L, key=len, reverse=True)[:14]:
        c = np.mean([v.co for e in g for v in e.verts], 0); print('   bord', len(g), 'arêtes, centre', np.round(c, 3))
    neuf = []
    for g in L:
        r = bmesh.ops.holes_fill(bm, edges=g, sides=0); neuf += r['faces']
    print('   faces non bouchées', sum(e.is_boundary for e in bm.edges))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table(); zb = [v for v in bm.verts if v.co.z < .90 and v.co.z > .76 and abs(v.co.x) < .06]
    me = bpy.data.meshes.new('peau'); bm.to_mesh(me); o = bpy.data.objects.new('peau', me); bpy.context.scene.collection.objects.link(o)
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1; o.modifiers.new('t', 'TRIANGULATE'); bpy.context.view_layer.update()
    n = len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons)
    if n > cible: o.modifiers.new('d', 'DECIMATE').ratio = cible / n; bpy.context.view_layer.update()
    m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.calc_loop_triangles()
    v = np.array([x.co[:] for x in m.vertices]); f = np.array([t.vertices[:] for t in m.loop_triangles])
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), f
