// « LES BRAISES » — la réflexion. Le feu baisse, on cherche la réponse.
//
// La mineur aux couleurs DORIENNES (le ré majeur du deuxième degré, la sixte
// majeure qui éclaire le mineur sans le dissiper), 3/4 à 72 : une mesure dure
// 2,5 s, cinquante-six mesures font 2 min 20 s. Un VIOLONCELLE SOLO chante bas,
// dans le registre de la voix parlée mais en dessous d'elle ; le PIANO égrène
// des arpèges de nocturne, pédale tenue ; le pupitre de violons reprend l'air au
// pont, pianissimo, une octave au-dessus. Le feu crépite plus qu'ailleurs : ce
// sont les braises.
//
// FORME (56 mesures) : introduction 4 (piano) · air 16 (violoncelle) · pont 12
// (violons, violoncelle en contrechant) · respiration 8 (piano et cordes) ·
// air 12 (violoncelle) · fin 4 (piano, qui ramène au début).
//
// Composition originale.
import { grille, nappe, basse, arpege, silence, mesuresJouees } from './outils.mjs';

const M = 6;
const Q = 0;

const INTRO = 'Am | D/A | Am | D/A';
const AIR = 'Am | D/F# | G | Em | F | C/E | Dm | E | Am | D/F# | G | C | F | Dm | E | Am';
const PONT = 'F | G | C | Am | F | G | Am | Am | Dm | G | C | E';
const SOUFFLE = 'Am | D/A | F | G | Am | D/A | F | E';
const AIR2 = 'Am | D/F# | G | Em | F | C/E | Dm | E | F | G | E | Am';
const FIN = 'Am | D/A | F | E';
const g = (t) => grille(t, M);
const TOUT = [INTRO, AIR, PONT, SOUFFLE, AIR2, FIN].join(' | ');

const AIR_DEBUT = `
  (A3/2 C4/2 E4/2 | F#4/4 E4/2) | (D4/3 B3/1 G3/2 | E4/6) |
  < (F4/2 A4/2 G4/1 F4/1 | ! > E4/4 C4/2) | (D4/2 F4/2 A3/2 | ! B3/4 G#3/2) |`;
const VIOLONCELLE = [
  silence(4, M),
  `mp ${AIR_DEBUT}
   (A3/2 C4/2 E4/2 | A4/4 F#4/2) | (G4/2 F#4/1 E4/1 D4/2 | E4/6) |
   (F4/3 E4/1 D4/2 | C4/2 D4/2 F4/2) | (E4/3 D4/1 B3/2 | A3/6) |`,
  // Au pont, le violoncelle descend d'un cran et tient les notes de passage
  // sous les violons : un contrechant, pas un duo.
  `p (A3/6 | B3/6 | C4/4 E4/2 | E4/6) | (C4/6 | D4/4 B3/2 | C4/4 E4/2 | A3/6) |
   (F4/4 D4/2 | D4/6 | E4/4 C4/2 | G#3/6) |`,
  silence(8, M),
  `mp ${AIR_DEBUT}
   (A3/2 C4/2 F4/2 | G4/3 F4/1 D4/2) | (E4/2 G#3/2 B3/2 | A3/6) |`,
  silence(4, M),
].join(' ');

const VIOLONS = [
  silence(20, M),
  `pp < (C5/4 A4/2 | B4/4 D5/2 | ! E5/3 D5/1 C5/2 | A4/6) |
   (A4/2 C5/2 F5/2 | E5/3 D5/1 B4/2 | C5/4 B4/2 | A4/6) |
   < (D5/2 F5/2 A5/2 | ! G5/3 F5/1 D5/2 | > E5/3 D5/1 C5/2 | B4/4 G#4/2) ! |`,
  `ppp ${nappe(g(SOUFFLE), { lo: 64, hi: 76, voix: 2, quintes: Q })}`,
  `ppp ${nappe(g(AIR2), { lo: 64, hi: 76, voix: 2, quintes: Q })}`,
  silence(4, M),
].join(' ');

// LE PIANO — la main gauche arpège (basse, quinte, octave, tierce, octave,
// quinte), une pédale par mesure ; la main droite pose deux notes tenues à
// l'introduction, à la respiration et à la fin, et se tait sous le violoncelle.
const mainGauche = (texteGrille) => {
  const gr = g(texteGrille);
  // Une pédale au début de chaque mesure, posée devant ses six croches.
  const notes = arpege(gr, { lo: 40, hi: 64, motif: [0, 2, 3, 4, 3, 2], quintes: Q }).split(' ');
  const r = [];
  for (let i = 0; i < notes.length; i += 1) { if (i % M === 0) r.push('ped'); r.push(notes[i]); }
  return r.join(' ');
};
const MG = `p ${mainGauche(TOUT)}`;
const MD = [
  `p ${nappe(g(INTRO), { lo: 64, hi: 76, voix: 2, quintes: Q })}`,
  silence(16 + 12, M),
  `pp ${nappe(g(SOUFFLE), { lo: 67, hi: 79, voix: 2, quintes: Q })}`,
  silence(12, M),
  `p ${nappe(g(FIN), { lo: 64, hi: 76, voix: 2, quintes: Q })}`,
].join(' ');

const ALTOS = [silence(4, M), `pp ${nappe(g([AIR, PONT, SOUFFLE, AIR2].join(' | ')), { lo: 53, hi: 65, voix: 2, quintes: Q })}`, silence(4, M)].join(' ');
const CONTREBASSES = [silence(4, M), `pp ${basse(g([AIR, PONT].join(' | ')), { lo: 28, quintes: Q })}`, silence(8, M),
  basse(g(AIR2), { lo: 28, quintes: Q }), silence(4, M)].join(' ');

export default {
  id: 'braises',
  titre: 'Les Braises',
  ambiance: 'La réflexion : le feu baisse, on cherche la réponse.',
  quintes: Q,
  gamme: [9, 11, 0, 2, 4, 5, 7],
  chiffrage: [3, 4],
  battue: 'simple',
  mesure: M,
  tempo: 72,
  mesures: 56,
  parties: {
    violoncelle: { instrument: 'violoncelle', voix: VIOLONCELLE },
    piano: { instrument: 'piano', voix: [{ texte: MD, portee: 1 }, { texte: MG, portee: 2 }] },
    violons: { instrument: 'violons', voix: VIOLONS },
    altos: { instrument: 'altos', voix: ALTOS },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'piano',
  mixage: {
    violoncelle: { ecart: 1, salle: 0.4 },
    piano: { ecart: 0, salle: 0.35 },
    violons: { ecart: -3, salle: 0.4 },
    altos: { ecart: -8, salle: 0.4 },
    contrebasses: { ecart: -9, salle: 0.3 },
    feu: { ecart: -9, salle: 0.25 },
    grillon: { ecart: -33, salle: 1.6 },
  },
  humide: 0.35,
  feu: { crepitements: 4.2, graine: 2 },
  // Le grillon sur le mi 7, quinte de la, toutes les vingt secondes.
  grillon: { midi: 100, pan: 0.5, depart: 2, periode: 48 },
  mesuresDeMelodie: [...new Set([...mesuresJouees(VIOLONCELLE, M), ...mesuresJouees(VIOLONS, M).filter((x) => x < 32)])],
};
