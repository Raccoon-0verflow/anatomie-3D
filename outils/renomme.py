"""Réécrit les noms français dans les fichiers de la page, sans tout reconstruire. Usage : python renomme.py TA2.csv ../models"""
import sys, json, glob
from noms import francais
fr = francais(sys.argv[1]); n = 0
for p in glob.glob(sys.argv[2] + '/*.json'):
    d = json.load(open(p))
    if not isinstance(d, list) or 'st' not in d[0]: continue
    for s in d[0]['st']:
        a = fr(s['en'].split('#')[0]) if s['c'] != 'insertions' else None
        if a and a != s['n']: n += 1; s['n'] = a
    json.dump(d, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
print(n, 'noms changés')
