// « LA CLAIRIÈRE » — l'accueil. On s'installe autour du feu, sans se presser.
//
// SECONDE ÉCRITURE (21/12). La première chantait au violon et à la flûte, dans
// l'aigu, sur un air qui revenait : « entêtante ». Celle-ci tient la consigne
// de Mathis — CHILL, PAS AIGU, REPOSANT — par trois règles, communes aux cinq
// morceaux :
//   — aucune note au-dessus du ré 5 : tout se passe dans le médium et le grave ;
//   — pas de flûte, pas de célesta, pas de grillon ;
//   — la mélodie est rare, en notes longues, et ne revient jamais pareille : rien
//     à fredonner, rien qui reste dans la tête.
//
// Ré majeur, 6/8 berceur à 50 la noire pointée : une mesure dure 2,4 s,
// cinquante-six mesures font 2 min 14 s. La HARPE égrène dans le grave, le
// VIOLONCELLE SOLO chante à mi-voix, les altos et les violoncelles tiennent
// l'harmonie, pianissimo.
//
// FORME (56 mesures) : introduction 4 (harpe) · chant 16 (violoncelle) ·
// respiration 12 (harpe et cordes) · chant 16 (violoncelle, autrement) · coda 8.
//
// Composition originale.
import { grille, nappe, basse, arpege, silence } from './outils.mjs';

const M = 6;
const Q = 2;

const INTRO = 'Dmaj7 | Gmaj7 | Dmaj7 | Asus4';
const CHANT = 'D | Gmaj7 | Bm7 | Gmaj7 | D/F# | Em7 | Asus4 | A | D | Gmaj7 | Bm7 | F#m7 | Gmaj7 | D/F# | Em7 | Asus4 A';
const SOUFFLE = 'Gmaj7 | Gmaj7 | D/F# | D/F# | Em7 | Em7 | Bm7 | Bm7 | Gmaj7 | Gmaj7 | Asus4 | A';
const CHANT2 = 'D | Gmaj7 | Bm7 | Gmaj7 | D/F# | Em7 | Asus4 | A | Bm7 | Gmaj7 | D/F# | Gmaj7 | Em7 | A | D | D';
const CODA = 'Gmaj7 | Gmaj7 | Dmaj7 | Dmaj7 | Em7 | Em7 | Asus4 | A';
const g = (t) => grille(t, M);
const TOUT = [INTRO, CHANT, SOUFFLE, CHANT2, CODA].join(' | ');

const VIOLONCELLE = [
  silence(4, M),
  `p (F#4/6 | E4/3 D4/2 B3/1 | D4/6) | r/6 |
   (A3/3 B3/2 D4/1 | E4/6 | D4/3 E4/3 | C#4/6) |
   r/3 (F#4/3 | G4/3 F#4/2 D4/1 | B3/6 | C#4/3 A3/3) |
   (B3/6 | A3/3 F#3/3 | G3/3 B3/3 | A3/6) |`,
  silence(12, M),
  `p (A4/6 | F#4/3 E4/3 | D4/6) | r/6 |
   (F#4/3 E4/2 D4/1 | B3/6) | r/3 (D4/3 | C#4/6) |
   (D4/3 F#4/3 | G4/3 F#4/3 | A4/6) | r/6 |
   (G4/3 E4/2 D4/1 | C#4/3 E4/3 | D4/6) | r/6 |`,
  silence(8, M),
].join(' ');

// LA HARPE — l'arpège ne monte jamais au-dessus du do 5 ; il se clairsème sous
// le violoncelle (une note sur deux) et se déploie quand personne ne chante.
const plein = { lo: 38, hi: 72, motif: [0, 2, 3, 4, 3, 2], quintes: Q };
const clair = { lo: 38, hi: 72, motif: [0, null, 2, null, 3, null], quintes: Q };
const HARPE = [
  `p ${arpege(g(INTRO), plein)}`, `pp ${arpege(g(CHANT), clair)}`,
  `p ${arpege(g(SOUFFLE), plein)}`, `pp ${arpege(g(CHANT2), clair)}`, `p ${arpege(g(CODA), plein)}`,
].join(' ');

const ALTOS = `pp ${nappe(g(TOUT), { lo: 55, hi: 67, voix: 2, quintes: Q })}`;
const VIOLONCELLES = `pp ${basse(g(TOUT), { lo: 38, quintes: Q })}`;
const CONTREBASSES = [silence(4, M), `pp ${basse(g([CHANT, SOUFFLE, CHANT2, CODA].join(' | ')), { lo: 28, quintes: Q })}`].join(' ');

export default {
  id: 'clairiere',
  titre: 'La Clairière',
  quintes: Q,
  chiffrage: [6, 8],
  battue: 'composee',
  mesure: M,
  tempo: 50,
  mesures: 56,
  parties: {
    violoncelle: { instrument: 'violoncelle', voix: VIOLONCELLE },
    harpe: { instrument: 'harpe', voix: HARPE, pan: -0.25 },
    altos: { instrument: 'altos', voix: ALTOS },
    violoncelles: { instrument: 'violoncelles', voix: VIOLONCELLES },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'violoncelles',
  mixage: {
    violoncelle: { ecart: 2, salle: 0.45 },
    harpe: { ecart: 0, salle: 1.1 },
    altos: { ecart: -5, salle: 0.45 },
    violoncelles: { ecart: 0, salle: 0.4 },
    contrebasses: { ecart: -7, salle: 0.3 },
    feu: { ecart: -15, salle: 0.25 },
  },
  humide: 0.5,
  feu: { crepitements: 2.4, graine: 1 },
};
