// « LE CONTE » — l'histoire qu'on se raconte au coin du feu. Un peu de mystère.
//
// SECONDE ÉCRITURE (21/12), aux règles de `clairiere.mjs` : rien au-dessus du
// ré 5, ni flûte ni célesta ni grillon, une mélodie rare qui ne revient pas. La
// première version faisait monter le pupitre de violons jusqu'au si bémol 5.
//
// Sol mineur teinté de DORIEN (le do majeur), 4/4 lent à 54 : une mesure dure
// 4,44 s, trente mesures font 2 min 13 s. Un ALTO SOLO raconte, dans le bas de sa
// voix ; la HARPE égrène dans le grave, clairsemée ; les VIOLONCELLES tiennent un
// bourdon sol–ré quand on attend la suite.
//
// FORME (30 mesures) : seuil 2 (bourdon) · récit 8 (alto) · attente 4 (harpe,
// bourdon) · récit 8 (alto, autrement) · retour 8 (harpe et cordes).
//
// Composition originale.
import { grille, nappe, basse, arpege, silence } from './outils.mjs';

const M = 8;
const Q = -2;

const SEUIL = 'Gm | Gm';
const RECIT = 'Gm | F | Eb | Dm | Gm | Bb | C | Dsus4 D';
const ATTENTE = 'Gm | Eb | Gm | Eb';
const RECIT2 = 'Eb | Bb | Cm | Gm | Eb | F | Dsus4 | D';
const RETOUR = 'Gm | C | Gm | C | Eb | Bb | Cm | Dsus4 D';
const g = (t) => grille(t, M);

const ALTO = [
  silence(2, M),
  `p (G3/4 Bb3/2 D4/2 | C4/6 A3/2 | Bb3/8) | r/4 (A3/2 F3/2 |
   G3/8) | r/2 (D4/2 F4/2 D4/2 | E4/6 C4/2 | G3/4 F#3/4) |`,
  silence(4, M),
  `p r/4 (G4/4 | F4/6 D4/2 | Eb4/8 | D4/4 Bb3/4) |
   r/2 (G3/2 Bb3/2 Eb4/2 | C4/4 A3/4 | G3/8 | F#3/8) |`,
  silence(8, M),
].join(' ');

// LA HARPE — sous l'alto, une note sur deux ; déployée quand il se tait.
const clair = { lo: 43, hi: 67, motif: [0, null, 2, null, 3, null, 2, null], quintes: Q };
const plein = { lo: 43, hi: 67, motif: [0, 2, 3, 4, 3, 2, 1, 2], quintes: Q };
const HARPE = [
  silence(2, M),
  `pp ${arpege(g(RECIT), clair)}`, `p ${arpege(g(ATTENTE), plein)}`,
  `pp ${arpege(g(RECIT2), clair)}`, `p ${arpege(g(RETOUR), plein)}`,
].join(' ');

// LE BOURDON : la quinte sol–ré, au seuil et à l'attente. Ailleurs, la basse.
const BOURDON = (n) => Array.from({ length: n }, () => '[G2,D3]/8').join(' ');
const VIOLONCELLES = [
  `pp ${BOURDON(2)}`,
  `p ${basse(g(RECIT), { lo: 38, quintes: Q })}`,
  `pp ${BOURDON(4)}`,
  `p ${basse(g([RECIT2, RETOUR].join(' | ')), { lo: 38, quintes: Q })}`,
].join(' ');
const ALTOS = [silence(2 + 8 + 4, M), `pp ${nappe(g([RECIT2, RETOUR].join(' | ')), { lo: 53, hi: 65, voix: 2, quintes: Q })}`].join(' ');
const CONTREBASSES = [
  'pp G1/8 G1/8',
  basse(g(RECIT), { lo: 28, quintes: Q }),
  silence(4, M),
  basse(g([RECIT2, RETOUR].join(' | ')), { lo: 28, quintes: Q }),
].join(' ');

export default {
  id: 'conte',
  titre: 'Le Conte',
  quintes: Q,
  chiffrage: [4, 4],
  battue: 'simple',
  mesure: M,
  tempo: 54,
  mesures: 30,
  parties: {
    alto: { instrument: 'alto', voix: ALTO },
    harpe: { instrument: 'harpe', voix: HARPE, pan: -0.25 },
    altos: { instrument: 'altos', voix: ALTOS },
    violoncelles: { instrument: 'violoncelles', voix: VIOLONCELLES },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'violoncelles',
  mixage: {
    alto: { ecart: 2, salle: 0.45 },
    harpe: { ecart: -2, salle: 1.1 },
    altos: { ecart: -6, salle: 0.4 },
    violoncelles: { ecart: 0, salle: 0.35 },
    contrebasses: { ecart: -7, salle: 0.3 },
    feu: { ecart: -13, salle: 0.25 },
  },
  humide: 0.45,
  feu: { crepitements: 2.8, graine: 4 },
};
