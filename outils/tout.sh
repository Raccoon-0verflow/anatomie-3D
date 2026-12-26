#!/bin/bash
# Chaîne complète après a_extraire.py : outils/tout.sh <TA2.csv> ; écrit dans tmp/models puis remplace models
set -e; TA="$(realpath "$1")"; cd "$(dirname "$0")"; mkdir -p ../tmp/models; export OMP_NUM_THREADS=2
python3 -u b_construire.py ../tmp/brut.pkl "$TA" ../tmp/models; python3 -u champs.py ../tmp/construit.pkl ../tmp/models
cp ../tmp/models/rig.json ../models/; node poses.mjs ../tmp/poses.json 16; python3 -u collisions.py ../tmp/poses.json ../tmp/construit.pkl ../tmp/models; python3 renomme.py "$TA" ../tmp/models
cp ../tmp/models/*.json ../models/; echo FINI
