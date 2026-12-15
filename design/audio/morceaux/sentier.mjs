// « LE SENTIER » — le jeu en marche. On avance, on répond, on rit.
//
// Fa majeur, 4/4 à 96 : une mesure dure 2,5 s, cinquante-six mesures font
// 2 min 20 s. C'est le morceau qui MARCHE : la contrebasse en pizzicato fait les
// pas (une note par temps, qui va toujours vers l'accord suivant), les violons
// répondent sur les contretemps, pincés eux aussi. Pas une percussion : des
// cordes pincées, qui tiennent le tempo sans rien frapper. La FLÛTE À BEC
// sifflote l'air, le VIOLONCELLE prend le couplet, le CÉLESTA scintille aux
// fins de phrases et chante la moitié de l'interlude.
//
// FORME (56 mesures) : introduction 4 · air 16 (flûte) · couplet 16
// (violoncelle) · interlude 8 (célesta, puis les cordes pincées seules) · air 8
// (flûte) · retour 4.
//
// Composition originale.
import { grille, nappe, marche, contretemps, silence, mesuresJouees } from './outils.mjs';

const M = 8;
const Q = -1;

const INTRO = 'F | Dm | Gm7 | C7';
const AIR = 'F | C/E | Dm | Bb | F/A | Gm7 | C7 | F | F | Bb | Gm | C | Am | Dm | Gm7 C7 | F';
const COUPLET = 'Dm | Bb | F | C | Dm | Bb | Gm | C | Bb | F/A | Gm | Dm | Bb | F/A | Gm7 | C7';
const INTERLUDE = 'F | Bb | F | C | F | Bb | Gm7 | C7';
const AIR_COURT = 'F | C/E | Dm | Bb | F/A | Gm7 | C7 | F';
const RETOUR = 'F | Dm | Gm7 | C7';
const g = (t) => grille(t, M);
const TOUT = [INTRO, AIR, COUPLET, INTERLUDE, AIR_COURT, RETOUR].join(' | ');

const AIR_FLUTE_1 = `
  C5/2 F5/2 A5/3c G5/1 | G5/4 E5/2 C5/2 | D5/2 F5/2 A5/2 D6/2 | C6/4c Bb5/2 A5/2 |
  A5/3 G5/1 F5/2 A5/2 | G5/2 Bb5/2 F5/2 D5/2 | E5/2 G5/2 Bb5/2 G5/2 | F5/6r r/2 |`;
const FLUTE = [
  silence(4, M),
  `mp ${AIR_FLUTE_1}
   A5/2 C6/2 A5/3c F5/1 | D6/4r C6/2 Bb5/2 | Bb5/2 A5/2 G5/2 D5/2 | G5/4 E5/2 C5/2 |
   C5/2 E5/2 A5/3 G5/1 | F5/4c A5/2 D6/2 | Bb5/2 D6/2 C6/2 Bb5/2 | A5/2 G5/2 F5/4 |`,
  silence(16 + 8, M),
  `mp ${AIR_FLUTE_1}`,
  silence(4, M),
].join(' ');

const VIOLONCELLE = [
  silence(4 + 16, M),
  `mp (A3/2 D4/2 F4/3 E4/1 | D4/4 F4/4) | (C4/2 A3/2 C4/2 F4/2 | E4/4 G4/4) |
   < (A4/3 G4/1 F4/2 E4/2 | ! D4/4 F4/4) | (G4/2 F4/2 D4/2 Bb3/2 | C4/6) r/2 |
   (D4/2 F4/2 Bb4/4 | A4/3 G4/1 F4/4) | (G4/2 Bb4/2 D4/4 | F4/6) r/2 |
   (D4/2 F4/2 A4/3 G4/1 | F4/4 C4/4) | > (Bb3/2 D4/2 F4/2 A4/2 | G4/4 E4/4) ! |`,
  silence(8 + 8 + 4, M),
].join(' ');

// LE CÉLESTA — un éclat à la fin de chaque phrase de flûte (quand elle tient sa
// dernière note), puis l'interlude entier. Écrit à sa hauteur RÉELLE : la
// partition le transpose d'une octave, comme on l'écrit pour l'instrument.
const ECLAT = 'r/4 A6/2 C7/2';
const CELESTA = [
  silence(4, M),
  `p ${silence(7, M)} ${ECLAT} | ${silence(7, M)} ${ECLAT} |`,
  silence(16, M),
  // L'interlude : quatre mesures de chant, puis quatre où les cordes pincées
  // marchent seules — la voix de l'animateur a besoin de ces trous-là.
  `mp C6/2 F6/2 A6/4 | Bb6/3 A6/1 F6/4 | A6/2 G6/2 F6/2 C6/2 | E6/4 G6/4 |
   ${silence(4, M)} |`,
  `p ${silence(7, M)} ${ECLAT} |`,
  silence(4, M),
].join(' ');

const CONTREBASSES = `pizz mp ${marche(g(TOUT), { lo: 29, quintes: Q })}`;
const VIOLONS = `pizz p ${contretemps(g(TOUT), { lo: 62, hi: 74, voix: 2, quintes: Q })}`;
const ALTOS = [silence(4 + 16, M), `pp ${nappe(g([COUPLET, INTERLUDE].join(' | ')), { lo: 53, hi: 67, voix: 2, quintes: Q })}`, silence(8 + 4, M)].join(' ');

export default {
  id: 'sentier',
  titre: 'Le Sentier',
  ambiance: 'Le jeu en marche : on avance, on répond, on rit.',
  quintes: Q,
  gamme: [5, 7, 9, 10, 0, 2, 4],
  chiffrage: [4, 4],
  battue: 'simple',
  mesure: M,
  tempo: 96,
  mesures: 56,
  parties: {
    flute: { instrument: 'flute', voix: FLUTE, pan: 0.25 },
    violoncelle: { instrument: 'violoncelle', voix: VIOLONCELLE },
    celesta: { instrument: 'celesta', voix: CELESTA },
    violons: { instrument: 'violons', voix: VIOLONS },
    altos: { instrument: 'altos', voix: ALTOS },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'contrebasses',
  mixage: {
    flute: { ecart: 2, salle: 1.1 },
    violoncelle: { ecart: 2, salle: 0.4 },
    celesta: { ecart: -3, salle: 0.6 },
    violons: { ecart: -3, salle: 0.4 },
    altos: { ecart: -6, salle: 0.4 },
    contrebasses: { ecart: 0, salle: 0.3 },
    feu: { ecart: -13, salle: 0.25 },
    grillon: { ecart: -33, salle: 1.6 },
  },
  humide: 0.4,
  feu: { crepitements: 2.6, graine: 3 },
  // Le grillon sur le do 8, quinte de fa, toutes les vingt secondes.
  grillon: { midi: 108, pan: -0.4, depart: 3, periode: 64 },
  mesuresDeMelodie: [...new Set([...mesuresJouees(FLUTE, M), ...mesuresJouees(VIOLONCELLE, M), ...mesuresJouees(CELESTA, M)])],
};
