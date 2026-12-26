// Message court au bas de la fenêtre 3D. Il s'efface tout seul, plus tard s'il est long.
const a = document.getElementById('avis'); let t = 0;
export function avis(texte, classe = '') { a.textContent = texte; a.className = classe; a.hidden = false; clearTimeout(t); t = setTimeout(() => { a.hidden = true; }, 2400 + texte.length * 34); }
