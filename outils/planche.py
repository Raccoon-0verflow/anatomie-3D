"""planche.py sortie colonnes largeur image1 image2… : range des captures sur une planche, pour les relire d'un coup."""
import sys
from PIL import Image
s, n, w, *L = sys.argv[1:]; n = int(n); w = int(w); I = [Image.open(f).convert('RGB') for f in L]; I = [i.resize((w, round(i.height * w / i.width)), Image.LANCZOS) for i in I]
R = [I[k:k + n] for k in range(0, len(I), n)]; H = [max(i.height for i in r) for r in R]; P = Image.new('RGB', (n * w + (n - 1) * 8, sum(H) + 8 * (len(H) - 1)), (255, 0, 255)); y = 0
for r, h in zip(R, H):
    for k, i in enumerate(r): P.paste(i, (k * (w + 8), y))
    y += h + 8
P.save(s)
