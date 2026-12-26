"""Os du rig que suit chaque muscle (nom Z-Anatomy corrigé) et façon de se déformer.
corde = 1 : nappe tendue entre deux os (grand dorsal, pectoral…) ; 0 : le muscle s'enroule autour de l'articulation ; 'ij', 'gr', 'tl' : tendu en ligne droite, avec deux os virtuels (voir os_rig.CORDES)."""
import re
C = ['C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1']; L = ['L5', 'L4', 'L3', 'L2', 'L1']; D25 = [f'p{i}{k}' for i in range(2, 6) for k in 'pmd']; P1 = ['p1m', 'p1p', 'p1d']; AV = ['hum', 'uln', 'rad', 'main']
# le fichier source inverse les deux parties du trapèze : la partie descendante est celle qui vient de l'occiput
RENOMME = {'Ascending part of trapezius muscle': 'Descending part of trapezius muscle', 'Descending part of trapezius muscle': 'Ascending part of trapezius muscle'}
T = [
 (r'^Descending part of trap', ['crane'] + C + ['thorax', 'clav', 'scap'], 1), (r'^Transverse part of trap', ['C7', 'thorax', 'clav', 'scap'], 1), (r'^Ascending part of trap', ['thorax', 'scap'], 1),
 (r'^Latissimus', ['bassin'] + L + ['thorax', 'hum'], 1), (r'^Rhomboid', ['C7', 'thorax', 'scap'], 1), (r'^Levator scapulae', C + ['thorax', 'scap'], 1), (r'^Serratus anterior', ['thorax', 'scap'], 1), (r'^Serratus posterior', ['thorax'] + L + ['C7', 'C6'], 1),
 (r'^Pectoralis minor', ['thorax', 'scap'], 1), (r'pectoralis major', ['clav', 'thorax', 'hum'], 1), (r'^Subclavius', ['thorax', 'clav'], 1), (r'deltoid', ['clav', 'scap', 'hum'], 0),
 (r'^(Supraspinatus|Infraspinatus|Teres minor|Subscapularis)', ['scap', 'hum'], 0), (r'^Teres major', ['scap', 'hum'], 1), (r'^Coracobrachialis', ['scap', 'hum'], 1), (r'biceps brachii', ['scap', 'hum', 'uln', 'rad'], 0), (r'^Brachialis', ['hum', 'uln'], 0),
 (r'^Long head of triceps', ['hum', 'uln'], 'tl'), (r'triceps brachii|^Anconeus', ['hum', 'uln'], 0), (r'^Brachioradialis', ['hum', 'uln', 'rad'], 0), (r'pronator teres|^Supinator', ['hum', 'uln', 'rad'], 0), (r'^Pronator quadratus', ['uln', 'rad'], 0),
 (r'extensor carpi|flexor carpi|^Extensor carpi|^Flexor carpi|^Palmaris longus', AV, 0), (r'flexor digitorum superficialis', AV + D25, 0), (r'^Flexor digitorum profundus', AV[1:] + D25, 0), (r'^Extensor digitorum$', AV + D25, 0), (r'^Extensor digiti minimi', AV + ['p5p', 'p5m', 'p5d'], 0), (r'^Extensor indicis', AV[1:] + ['p2p', 'p2m', 'p2d'], 0),
 (r'^(Flexor pollicis longus|Extensor pollicis|Abductor pollicis longus)', AV[1:] + P1, 0), (r'of hand$|pollicis|^Palmar interossei|metacarpal ligament', ['main'] + P1 + D25, 0),
 (r'^(Rectus abdominis|External abdominal|Internal abdominal|Transversus abdominis|Linea alba|Pyramidalis|Inguinal lig|Quadratus lumborum|.*intertransversarii lumborum|Interspinales lumborum|Multifidus lumborum)', ['bassin'] + L + ['thorax'], 0),
 (r'^(Psoas major|Iliacus)', ['bassin'] + L + ['thorax', 'fem'], 0), (r'^Diaphragm', L[2:] + ['thorax'], 0), (r'intercostal|costarum|^Transversus thoracis|^Interspinales thoracis', ['thorax'], 0),
 (r'^(Gluteus|Piriformis|Obturator|Superior gemellus|Inferior gemellus|Quadratus femoris|Tensor fasciae|\(?Adductor (longus|brevis|magnus|minimus)|Pectineus)', ['bassin', 'fem'], 0), (r'^Iliotibial', ['bassin', 'fem', 'tib'], 0), (r'^Rectus femoris', ['bassin', 'fem', 'pat', 'tib'], 0),
 (r'^(Semi(tend|memb)|Long head of biceps fem)', ['tib'], 'ij'), (r'^Gracilis', ['tib'], 'gr'), (r'^Sartorius', ['bassin', 'fem', 'tib'], 0), (r'^Vastus', ['fem', 'pat', 'tib'], 0), (r'^Short head of biceps fem|^Popliteus', ['fem', 'tib'], 0), (r'gastrocnemius|^Plantaris', ['fem', 'tib', 'pied'], 0), (r'^(Soleus|Calcaneal tendon|Tibialis|Fibularis)', ['tib', 'pied'], 0),
 (r'^(Extensor digitorum longus|Extensor hallucis longus|Flexor digitorum longus|Flexor hallucis longus|Tendon of extensor digitorum longus)', ['tib', 'pied', 'ort1', 'ort'], 0), (r'of foot|hallucis|^Extensor digitorum brevis|^Flexor digitorum brevis|^Quadratus plantae|^Plantar interossei|metatarsal ligament', ['pied', 'ort1', 'ort'], 0),
 (r'^Sternocleidomastoid', ['thorax', 'clav'] + C + ['crane'], 1), (r'^Scalenus', ['thorax'] + C, 1), (r'^(Sternohyoid|Sternothyroid)', ['thorax', 'clav', 'C7', 'C6', 'C5', 'larynx'], 1), (r'^Omohyoid', ['scap', 'thorax', 'clav', 'C7', 'C6', 'C5', 'larynx'], 1), (r'^Platysma', ['thorax', 'clav'] + C + ['larynx', 'machoire', 'crane'], 1),
 (r'(?i)coccygeus|analis|anal sphinct|levator ani', ['bassin'], 0), (r'^(Iliocostalis|Longissimus) (lumborum|thoracis)|^Spinalis thoracis', ['bassin'] + L + ['thorax', 'C7'], 0),
]
def os_de(nom):
    for r, b, k in T:
        if re.search(r, nom): return b, k
    return None, 0
# parties d'un même muscle : poids calculés ensemble pour qu'elles ne s'écartent pas l'une de l'autre
NAPPES = [r'(Descending|Transverse|Ascending) part of trapezius', r'(Clavicular head|Sternocostal head|Abdominal part) of pectoralis major']
# nappes attachées à la ligne médiane du dos : leur bord interne reste sur la colonne
MEDIANES = r'trapezius muscle$|^Latissimus|^Rhomboid|^Serratus posterior'
