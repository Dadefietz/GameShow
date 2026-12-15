// « LE CONTE » — l'histoire qu'on se raconte au coin du feu. Un peu de mystère.
//
// Sol mineur, teinté de DORIEN (l'accord de do MAJEUR, sa sixte claire au milieu
// du sombre), 4/4 lent à 60 : une mesure dure 4 s, trente-quatre mesures font
// 2 min 16 s. Un ALTO SOLO raconte — la voix la plus chaude des cordes, celle
// d'un conteur ; le pupitre de violons reprend l'histoire au pont ; la HARPE
// celtique égrène, clairsemée ; les VIOLONCELLES tiennent un bourdon sol–ré aux
// moments où l'on attend la suite, comme une vielle au loin.
//
// FORME (34 mesures) : seuil 2 (bourdon) · récit 8 (alto) · récit 8 (alto,
// autrement) · le cœur de l'histoire 8 (violons) · silence 4 (harpe, bourdon) ·
// retour 4 (l'alto tient, et l'on revient au seuil).
//
// Composition originale.
import { grille, basse, arpege, silence, mesuresJouees } from './outils.mjs';

const M = 8;
const Q = -2;

const SEUIL = 'Gm | Gm';
const RECIT = 'Gm | F | Eb | D | Gm | Bb | C | D';
const RECIT2 = 'Gm | F | Eb | Bb | Cm | Gm | Eb D | Gm';
const COEUR = 'Bb | F | Gm | Eb | Bb | F | C | D';
const SILENCE = 'Gm | Eb | Gm | D';
const RETOUR = 'Eb | Bb | C | D';
const g = (t) => grille(t, M);

const ALTO = [
  silence(2, M),
  `mp (G4/3 A4/1 Bb4/4 | A4/2 G4/2 F4/4) | (G4/3 F4/1 Eb4/2 D4/2 | D4/8) |
   < (Bb4/3 C5/1 D5/4 | ! D5/2 C5/2 Bb4/4) | > (C5/3 Bb4/1 A4/2 G4/2 | A4/6) ! r/2 |`,
  `p (G4/3 A4/1 Bb4/2 D5/2 | C5/4 A4/4) | (Bb4/3 G4/1 Eb4/4 | F4/2 Bb4/2 D5/4) |
   mp < (Eb5/3 D5/1 C5/4 | ! Bb4/3 A4/1 G4/4) | > (G4/2 Eb4/2 F#4/4 | G4/8) ! |`,
  silence(8 + 4, M),
  // Le retour : quatre notes tenues, qui montent vers la sensible — l'histoire
  // reprendra.
  `pp (G4/8 | F4/8 | E4/8 | F#4/8) |`,
].join(' ');

const VIOLONS = [
  silence(2 + 8 + 8, M),
  `p < (D5/4 F5/4 | ! A4/2 C5/2 F5/4) | (Bb4/3 A4/1 G4/2 Bb4/2 | Eb5/6 D5/2) |
   mp < (D5/2 F5/2 Bb5/4 | ! A5/3 G5/1 F5/4) | > (E5/3 F5/1 G5/4 | F#5/8) ! |`,
  silence(4 + 4, M),
].join(' ');

// LA HARPE — clairsemée sous l'alto, déployée au cœur de l'histoire et au
// silence, quand personne ne chante.
const clair = { lo: 43, hi: 84, motif: [0, null, 2, null, 4, null, 3, null], quintes: Q };
const plein = { lo: 43, hi: 84, motif: [0, 2, 3, 4, 5, 4, 3, 2], quintes: Q };
const HARPE = [
  silence(2, M),
  `p ${arpege(g(RECIT), clair)}`, arpege(g(RECIT2), clair),
  `mp ${arpege(g(COEUR), plein)}`, `p ${arpege(g(SILENCE), plein)}`, arpege(g(RETOUR), clair),
].join(' ');

// LE BOURDON : la quinte sol–ré, tenue au seuil et au silence. Ailleurs, la basse.
const BOURDON = (n) => Array.from({ length: n }, () => '[G2,D3]/8').join(' ');
const VIOLONCELLES = [
  `pp < ${BOURDON(1)} ! > ${BOURDON(1)} !`,
  `p ${basse(g([RECIT, RECIT2, COEUR].join(' | ')), { lo: 38, quintes: Q })}`,
  `pp ${BOURDON(4)}`,
  `p ${basse(g(RETOUR), { lo: 38, quintes: Q })}`,
].join(' ');
const CONTREBASSES = [
  'pp G1/8 G1/8',
  basse(g([RECIT, RECIT2, COEUR].join(' | ')), { lo: 28, quintes: Q }),
  silence(4, M),
  basse(g(RETOUR), { lo: 28, quintes: Q }),
].join(' ');

export default {
  id: 'conte',
  titre: 'Le Conte',
  ambiance: 'L’histoire au coin du feu : un peu de mystère.',
  quintes: Q,
  gamme: [7, 9, 10, 0, 2, 3, 5],
  chiffrage: [4, 4],
  battue: 'simple',
  mesure: M,
  tempo: 60,
  mesures: 34,
  parties: {
    alto: { instrument: 'alto', voix: ALTO },
    violons: { instrument: 'violons', voix: VIOLONS },
    harpe: { instrument: 'harpe', voix: HARPE, pan: -0.3 },
    violoncelles: { instrument: 'violoncelles', voix: VIOLONCELLES },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'violoncelles',
  mixage: {
    alto: { ecart: 2, salle: 0.45 },
    violons: { ecart: -1, salle: 0.4 },
    harpe: { ecart: -4, salle: 1.2 },
    violoncelles: { ecart: 0, salle: 0.35 },
    contrebasses: { ecart: -7, salle: 0.3 },
    feu: { ecart: -11, salle: 0.25 },
    grillon: { ecart: -33, salle: 1.6 },
  },
  humide: 0.45,
  feu: { crepitements: 3.4, graine: 4 },
  // Le grillon sur le ré 7, quinte de sol, toutes les dix-sept secondes.
  grillon: { midi: 98, pan: 0.45, depart: 5, periode: 34 },
  mesuresDeMelodie: [...new Set([...mesuresJouees(ALTO, M), ...mesuresJouees(VIOLONS, M)])],
};
