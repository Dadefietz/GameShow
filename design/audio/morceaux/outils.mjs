// L'HARMONIE DES MORCEAUX — LES VOIX D'ACCOMPAGNEMENT TIRÉES DES ACCORDS (10/12).
//
// Les MÉLODIES sont écrites à la main, note à note, dans chaque morceau. Les
// voix qui les portent — nappes de cordes, basses, arpèges de harpe et de piano —
// se déduisent de la grille d'accords, avec les règles d'un arrangeur :
//   — une nappe ENCHAÎNE ses voix au plus court : chaque voix va vers la note
//     de l'accord suivant la plus proche, sans croiser ses voisines (c'est ce qui
//     rend une nappe de cordes douce au lieu de sauter d'accord en accord) ;
//   — une basse joue la note du bas de l'accord, renversement compris (D/F# :
//     le fa dièse) ;
//   — un arpège monte et redescend dans les notes de l'accord, à partir de sa
//     basse, selon un motif propre à chaque morceau.
// Tout sort dans l'écriture de `partition.mjs` : ces voix sont des partitions
// comme les autres, lisibles et retouchables.
import { lireVoix } from '../partition.mjs';

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcDe = (s) => PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);

const QUALITES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10],
  sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], m7b5: [0, 3, 6, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
};

// « Ebmaj7/G » → { racine: 3, basse: 7, intervalles: [0,4,7,11] }
export function accord(nom) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(nom);
  if (!m || !(m[2] in QUALITES)) throw new Error(`accord illisible : « ${nom} »`);
  const racine = pcDe(m[1]);
  return { nom, racine, basse: m[3] ? pcDe(m[3]) : racine, intervalles: QUALITES[m[2]], classes: QUALITES[m[2]].map((i) => (racine + i) % 12) };
}

// LE NOM D'UNE HAUTEUR, dans l'orthographe de la tonalité (dièses ou bémols).
const DIESES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEMOLS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const nomDe = (midi, quintes) => {
  const pc = ((midi % 12) + 12) % 12;
  const sensible = ((((7 * quintes) % 12) + 12) % 12 + 8) % 12;
  const diese = quintes > 0 || pc === sensible || (quintes === 0 && [1, 6, 8].includes(pc));
  return `${(diese ? DIESES : BEMOLS)[pc]}${Math.floor(midi / 12) - 1}`;
};

// LA GRILLE — un texte, une mesure par barre : « D | G/D | Em A | D ». Deux
// accords dans une mesure se la partagent également, ou selon « Em:4 A:2 ».
export function grille(texte, mesure) {
  const r = [];
  texte.split('|').map((x) => x.trim()).filter(Boolean).forEach((m, i) => {
    const morceaux = m.split(/\s+/);
    const parts = morceaux.map((x) => { const [n, d] = x.split(':'); return { nom: n, d: d ? Number(d) : null }; });
    const libre = parts.filter((p) => p.d == null);
    const pris = parts.reduce((s, p) => s + (p.d || 0), 0);
    libre.forEach((p) => { p.d = (mesure - pris) / libre.length; });
    let t = i * mesure;
    for (const p of parts) { r.push({ t, d: p.d, accord: accord(p.nom), mesure: i }); t += p.d; }
    if (Math.abs(t - (i + 1) * mesure) > 1e-9) throw new Error(`mesure ${i + 1} (${m}) : ${t - i * mesure} croches pour ${mesure}`);
  });
  return r;
}

// Toutes les hauteurs de l'accord dans [lo, hi].
const notesDans = (a, lo, hi) => {
  const r = [];
  for (let x = lo; x <= hi; x += 1) if (a.classes.includes(((x % 12) + 12) % 12)) r.push(x);
  return r;
};

// UNE NAPPE — `voix` notes tenues par accord, dans [lo, hi], enchaînées au plus
// court. Deux accords identiques de suite ne se rejouent pas : la note est tenue.
export function nappe(g, { lo, hi, voix = 2, quintes, depart = null }) {
  let prec = depart;
  const segs = [];
  for (const s of g) {
    const dispo = notesDans(s.accord, lo, hi);
    let choix;
    if (!prec) {
      // Le premier accord : les voix serrées au milieu du registre.
      const milieu = (lo + hi) / 2;
      const proches = dispo.slice().sort((a, b) => Math.abs(a - milieu) - Math.abs(b - milieu));
      choix = [];
      for (const x of proches) {
        if (choix.length < voix && choix.every((y) => Math.abs(x - y) >= 3)) choix.push(x);
      }
      choix.sort((a, b) => a - b);
    } else {
      // Chaque combinaison de `voix` notes distinctes, jugée sur le chemin total ;
      // les classes de l'accord doivent être au mieux couvertes (pas deux fois la
      // même note quand une autre manque).
      let meilleur = null;
      const comb = (debut, pris) => {
        if (pris.length === voix) {
          // Jamais deux voix à moins d'une tierce mineure : une seconde tenue
          // par un pupitre entier frotte (le ré contre le mi bémol d'un accord
          // de septième majeure), elle ne fond plus.
          if (pris.some((x, i) => i > 0 && x - pris[i - 1] < 3)) return;
          const classes = new Set(pris.map((x) => x % 12));
          const manque = Math.min(voix, s.accord.classes.length) - classes.size;
          const cout = pris.reduce((c, x, i) => c + Math.abs(x - prec[i]), 0) + manque * 6;
          if (!meilleur || cout < meilleur.cout) meilleur = { cout, notes: pris.slice() };
          return;
        }
        for (let i = debut; i < dispo.length; i += 1) comb(i + 1, [...pris, dispo[i]]);
      };
      comb(0, []);
      choix = meilleur.notes;
    }
    segs.push({ t: s.t, d: s.d, notes: choix });
    prec = choix;
  }
  // Fusion des accords identiques consécutifs.
  const fus = [];
  for (const s of segs) {
    const der = fus[fus.length - 1];
    if (der && der.notes.join() === s.notes.join()) der.d += s.d; else fus.push({ ...s });
  }
  return fus.map((s) => `[${s.notes.map((x) => nomDe(x, quintes)).join(',')}]/${s.d}`).join(' ');
}

// UNE BASSE — la note du bas de l'accord, dans [lo, lo + 11], tenue tout le
// segment ; `rythme` la redécoupe (ex. [4, 2] : une noire, une croche en 6/8).
export function basse(g, { lo, quintes, rythme = null, octave = false }) {
  const r = [];
  for (const s of g) {
    let b = lo; while (((b % 12) + 12) % 12 !== s.accord.basse) b += 1;
    const valeurs = rythme ? ajuster(rythme, s.d) : [s.d];
    valeurs.forEach((d, k) => {
      const h = octave && k % 2 === 1 ? b + 12 : b;
      r.push(`${nomDe(h, quintes)}/${d}`);
    });
  }
  return r.join(' ');
}
// Un rythme répété jusqu'à couvrir `d` croches, le dernier coupé.
function ajuster(rythme, d) {
  const r = []; let t = 0; let i = 0;
  while (t < d - 1e-9) { const x = Math.min(rythme[i % rythme.length], d - t); r.push(x); t += x; i += 1; }
  return r;
}

// UNE MARCHE DE CONTREBASSE, en noires : fondamentale, puis les notes de
// l'accord, et la dernière noire approche la basse suivante d'un demi-ton ou
// d'un degré — la ligne marche, elle ne saute pas.
export function marche(g, { lo, quintes, valeur = 2 }) {
  const r = [];
  g.forEach((s, i) => {
    let b = lo; while (((b % 12) + 12) % 12 !== s.accord.basse) b += 1;
    const n = Math.round(s.d / valeur);
    const suiv = g[(i + 1) % g.length];
    let cible = lo; while (((cible % 12) + 12) % 12 !== suiv.accord.basse) cible += 1;
    const tons = notesDans(s.accord, b, b + 12);
    for (let k = 0; k < n; k += 1) {
      let h;
      if (k === 0) h = b;
      else if (k === n - 1 && n > 2) h = cible + (cible > b ? -1 : 1) * (Math.abs(cible - b) > 2 ? 2 : 1);
      else h = tons[Math.min(tons.length - 1, k)];
      r.push(`${nomDe(h, quintes)}/${valeur}`);
    }
  });
  return r.join(' ');
}

// UN ARPÈGE — l'échelle des notes de l'accord à partir de sa basse (dans
// [lo, hi]), parcourue selon `motif` : des indices dans cette échelle, un par
// `pas` croches. `null` dans le motif : un silence.
export function arpege(g, { lo, hi, motif, pas = 1, quintes, sansBasse = false }) {
  const r = [];
  for (const s of g) {
    let b = lo; while (((b % 12) + 12) % 12 !== (sansBasse ? s.accord.racine : s.accord.basse)) b += 1;
    const echelle = notesDans(s.accord, b, hi);
    const n = Math.round(s.d / pas);
    for (let k = 0; k < n; k += 1) {
      const i = motif[k % motif.length];
      r.push(i == null ? `r/${pas}` : `${nomDe(echelle[Math.min(i, echelle.length - 1)], quintes)}/${pas}`);
    }
  }
  return r.join(' ');
}

// Les mesures où une voix joue au moins une note : le grillon s'y tait. Lu par
// LE lecteur de partition, pas par une copie : une première version, écrite à
// part, sautait les notes ornées (« F#5/3c ») avec leur durée — toute la suite
// de la voix glissait, et le grillon chantait sur la flûte.
export function mesuresJouees(texte, mesure) {
  const r = new Set();
  for (const e of lireVoix(texte, { mesure }).evts) {
    if (e.marque || !e.notes.length) continue;
    for (let x = Math.floor(e.t / mesure); x < Math.ceil((e.t + e.d) / mesure - 1e-9); x += 1) r.add(x);
  }
  return [...r];
}

// Une suite de silences de `n` mesures.
export const silence = (n, mesure) => Array.from({ length: n }, () => `r/${mesure}`).join(' ');

// DES ACCORDS SUR LES CONTRETEMPS — les temps 2 et 4 d'une mesure à quatre
// temps, en pizzicato : le pas léger qui répond à la marche de la contrebasse.
// Les voix suivent le même enchaînement au plus court qu'une nappe.
export function contretemps(g, { lo, hi, voix = 2, quintes, temps = 2 }) {
  const segs = nappe(g, { lo, hi, voix, quintes }).split(' ');
  const r = [];
  let t = 0;
  for (const s of segs) {
    const [, accordTexte, d] = /^(\[.*\])\/(\d+(?:\.\d+)?)$/.exec(s);
    const fin = t + Number(d);
    while (t < fin - 1e-9) {
      const k = Math.round(t / temps);
      r.push(k % 2 === 1 ? `${accordTexte}/${temps}` : `r/${temps}`);
      t += temps;
    }
  }
  return r.join(' ');
}
