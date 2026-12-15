// « LA CLAIRIÈRE » — l'accueil. Le cercle se forme, on s'installe autour du feu.
//
// Ré majeur, 6/8 berceur à 56 la noire pointée : une mesure dure 2,142857 s,
// soit 94 500 échantillons tout juste — soixante-quatre mesures font une boucle
// de 2 min 17 s. Un VIOLON SOLO chante l'air, comme un violoneux de veillée qui
// joue doucement pour ne pas couvrir les conversations ; la FLÛTE À BEC reprend
// le pont, ornée à l'irlandaise ; la HARPE celtique égrène ; altos, violoncelles
// et contrebasses portent le tout, pianissimo.
//
// FORME (64 mesures) — et pourquoi elle respire : la mélodie se tait douze
// mesures sur soixante-quatre (introduction, respiration, coda), les moments où
// la clairière et le feu s'entendent, et où la voix de l'animateur a le champ libre.
//   introduction 4 · air 16 (violon) · pont 16 (flûte) · respiration 8 (harpe et
//   cordes) · air 16 (violon, flûte en déchant) · coda 4 (qui ramène au début)
//
// Composition originale. Aucune phrase d'un air existant.
import { grille, nappe, basse, arpege, silence, mesuresJouees } from './outils.mjs';

const M = 6;
const Q = 2;   // ré majeur : deux dièses

const INTRO = 'D | G/D | D | Asus4 A';
const AIR = 'D | G/D | D | A | Bm | G | D/A A | D | D | G | Bm | F#m | G | D/F# | Em:3 A:3 | D';
const PONT = 'Bm | G | D | A | Bm | Em | G | A | G | D/F# | Em | Bm | G | D/F# | Em7 | A';
const SOUFFLE = 'G | D | Em | Bm | G | D | Em | A';
const CODA = 'G | D | Em7 | A7';
const g = (t) => grille(t, M);

// L'AIR — deux phrases de huit mesures, question puis réponse. Il monte par
// degrés jusqu'au ré aigu, une fois par phrase, et revient se poser sur le ré.
const AIR_VIOLON = `
  p (D5/2 E5/1 F#5/2 A5/1 | B5/3 A5/2 G5/1) | (F#5/2 E5/1 D5/2 F#5/1 | E5/5) r/1 |
  < (F#5/2 G5/1 A5/2 B5/1 | ! > D6/3 B5/2 G5/1) | (A5/2 F#5/1 E5/2 C#5/1 | ! D5/6) |
  (D5/2 E5/1 F#5/2 A5/1 | B5/2 C#6/1 D6/3) | (C#6/2 B5/1 A5/2 F#5/1 | A5/3 F#5/2 E5/1) |
  (D5/2 E5/1 G5/2 B5/1 | A5/3 F#5/2 D5/1) | (E5/2 F#5/1 G5/1 E5/1 C#5/1 | D5/6) |`;
// Au retour, la fin de chaque phrase se défait autrement — c'est ainsi qu'un air
// se rejoue.
const AIR_VIOLON_2 = `
  mp (D5/2 E5/1 F#5/2 A5/1 | B5/3 A5/2 G5/1) | (F#5/2 E5/1 D5/2 E5/1 | C#5/3 E5/2 A5/1) |
  < (F#5/2 G5/1 A5/2 B5/1 | ! > D6/3 B5/2 G5/1) | (A5/2 F#5/1 E5/2 C#5/1 | ! D5/4) r/2 |
  p (D5/2 E5/1 F#5/2 A5/1 | B5/2 C#6/1 D6/3) | (C#6/2 B5/1 A5/2 F#5/1 | A5/3 F#5/2 E5/1) |
  (D5/2 E5/1 G5/2 B5/1 | A5/3 F#5/2 D5/1) | (E5/2 F#5/1 G5/1 E5/1 C#5/1 | D5/6) |`;

// LE PONT — à la flûte à bec, ornée : « c » un cut, « r » un roll.
const PONT_FLUTE = `
  mp F#5/3c D5/2 F#5/1 | G5/2 B5/1 D6/3c | A5/2 F#5/1 D5/3 | E5/3r C#5/2 E5/1 |
  B5/3c A5/2 F#5/1 | G5/2 F#5/1 E5/3 | D5/2 E5/1 G5/2 B5/1 | A5/5r r/1 |
  B5/3c D6/2 B5/1 | A5/3 F#5/2 A5/1 | G5/2 F#5/1 E5/2 G5/1 | F#5/5r r/1 |
  G5/2 A5/1 B5/2 D6/1 | E6/3c D6/2 A5/1 | B5/2 A5/1 G5/2 E5/1 | E5/4 r/2 |`;
// Au second air, la flûte se pose AU-DESSUS du violon, en notes longues : un
// déchant, pas une seconde mélodie.
const DECHANT_FLUTE = `
  ${silence(8, M)} |
  p A5/6 | D6/6 | C#6/6 | A5/3 C#6/3 | D6/6 | A5/6 | B5/3 A5/3 | F#5/6 |`;

const VIOLON = [silence(4, M), AIR_VIOLON, silence(16, M), silence(8, M), AIR_VIOLON_2, silence(4, M)].join(' ');
const FLUTE = [silence(4, M), silence(16, M), PONT_FLUTE, silence(8, M), DECHANT_FLUTE, silence(4, M)].join(' ');

// LA HARPE — l'arpège de veillée : basse, quinte, octave, tierce, octave, quinte.
// Plus clairsemée sous la flûte (le pont), pleine à la respiration.
const plein = { lo: 43, hi: 81, motif: [0, 2, 3, 4, 3, 2], quintes: Q };
const touches = { lo: 43, hi: 81, motif: [0, null, 3, null, 4, null], quintes: Q };
const HARPE = [
  `p ${arpege(g(INTRO), plein)}`, arpege(g(AIR), plein), `pp ${arpege(g(PONT), touches)}`,
  `p ${arpege(g(SOUFFLE), { ...plein, motif: [0, 2, 3, 4, 5, 4] })}`, arpege(g(AIR), plein), arpege(g(CODA), plein),
].join(' ');

const TOUT = [INTRO, AIR, PONT, SOUFFLE, AIR, CODA].join(' | ');
const ALTOS = `pp ${nappe(g(TOUT), { lo: 54, hi: 69, voix: 2, quintes: Q })}`;
const VIOLONCELLES = `p ${basse(g(TOUT), { lo: 40, quintes: Q })}`;
const CONTREBASSES = [silence(4, M), `pp ${basse(g(AIR), { lo: 28, quintes: Q })}`, basse(g(PONT), { lo: 28, quintes: Q }),
  silence(8, M), basse(g(AIR), { lo: 28, quintes: Q }), basse(g(CODA), { lo: 28, quintes: Q })].join(' ');
// Le pupitre de violons n'entre qu'au pont : la lumière monte d'un cran.
const VIOLONS = [silence(4 + 16, M), `pp ${nappe(g(PONT), { lo: 66, hi: 79, voix: 2, quintes: Q })}`,
  silence(8, M), nappe(g(AIR), { lo: 66, hi: 79, voix: 2, quintes: Q }), silence(4, M)].join(' ');

export default {
  id: 'clairiere',
  titre: 'La Clairière',
  ambiance: 'L’accueil : le cercle se forme autour du feu.',
  quintes: Q,
  gamme: [2, 4, 6, 7, 9, 11, 1],
  chiffrage: [6, 8],
  battue: 'composee',
  mesure: M,
  tempo: 56,
  mesures: 64,
  parties: {
    violon: { instrument: 'violon', voix: VIOLON },
    flute: { instrument: 'flute', voix: FLUTE, pan: 0.3 },
    harpe: { instrument: 'harpe', voix: HARPE, pan: -0.35 },
    violons: { instrument: 'violons', voix: VIOLONS },
    altos: { instrument: 'altos', voix: ALTOS },
    violoncelles: { instrument: 'violoncelles', voix: VIOLONCELLES },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'violoncelles',
  mixage: {
    violon: { ecart: 0, salle: 0.5 },
    flute: { ecart: -3, salle: 1.2 },
    harpe: { ecart: -5, salle: 1.2 },
    violons: { ecart: -8, salle: 0.4 },
    altos: { ecart: -5, salle: 0.4 },
    violoncelles: { ecart: 0, salle: 0.4 },
    contrebasses: { ecart: -7, salle: 0.3 },
    feu: { ecart: -12, salle: 0.25 },
    grillon: { ecart: -33, salle: 1.6 },
  },
  feu: { crepitements: 3, graine: 1 },
  // Le grillon, accordé sur la tonalité (la 7, quinte de ré), toutes les
  // dix-sept secondes — 48 croches, huit fois par tour —, et jamais sur la mélodie.
  grillon: { midi: 105, pan: -0.5, depart: 3, periode: 48 },
  mesuresDeMelodie: [...new Set([...mesuresJouees(VIOLON, M), ...mesuresJouees(FLUTE, M)])],
};
