// « SOUS LES ÉTOILES » — la nuit avance, on lève les yeux. Rêveur.
//
// SECONDE ÉCRITURE (21/12), aux règles de `clairiere.mjs` : rien au-dessus du
// ré 5, ni flûte ni célesta ni grillon, une mélodie rare qui ne revient pas. La
// première version chantait au célesta jusqu'au sol 6 : des cloches de verre,
// trop claires pour une veillée.
//
// Mi bémol majeur, 4/4 à 56 : une mesure dure 4,29 s, trente-deux mesures font
// 2 min 17 s. Un CHORAL DE CORDES — violons dans le bas de leur voix, altos,
// violoncelles, contrebasses — tient des accords qui changent à chaque mesure ;
// le PIANO pose par-dessus quelques notes du médium, pédale tenue.
//
// FORME (32 mesures) : introduction 4 (cordes) · chant 8 (piano) · choral 8
// (cordes seules) · chant 8 (piano, autrement) · retour 4.
//
// Composition originale.
import { grille, nappe, basse, silence } from './outils.mjs';

const M = 8;
const Q = -3;

const INTRO = 'Ebmaj7 | Abmaj7 | Ebmaj7 | Bbsus4';
const CHANT = 'Ebmaj7 | Gm7 | Abmaj7 | Bbsus4 | Cm7 | Abmaj7 | Fm7 | Bbsus4 Bb';
const CHORAL = 'Abmaj7 | Bb | Gm7 | Cm7 | Abmaj7 | Ebmaj7/G | Fm7 | Bbsus4';
const CHANT2 = 'Ebmaj7 | Gm7 | Abmaj7 | Ebmaj7/G | Fm7 | Abmaj7 | Bbsus4 | Bb';
const RETOUR = 'Abmaj7 | Ebmaj7 | Abmaj7 | Bbsus4';
const g = (t) => grille(t, M);
const TOUT = [INTRO, CHANT, CHORAL, CHANT2, RETOUR].join(' | ');

// LE PIANO — main droite : des blanches et des rondes, du do 4 au si bémol 4 ;
// main gauche : la basse, une note par accord, une pédale par accord.
const MD = [
  silence(4, M),
  `p r/4 G4/4 | F4/4 D4/4 | Eb4/8 | r/4 F4/4 |
   G4/6 Eb4/2 | C4/8 | r/4 Ab4/4 | Eb4/4 D4/4 |`,
  silence(8, M),
  `p r/4 Bb4/4 | G4/6 F4/2 | Eb4/4 C4/4 | D4/8 |
   r/4 C4/4 | Eb4/6 C4/2 | F4/8 | D4/8 |`,
  silence(4, M),
].join(' ');
const MG = `pp ${basse(g(TOUT), { lo: 39, quintes: Q }).split(' ').map((j) => `ped ${j}`).join(' ')}`;

const VIOLONS = `pp ${nappe(g(TOUT), { lo: 60, hi: 70, voix: 2, quintes: Q })}`;
const ALTOS = `pp ${nappe(g(TOUT), { lo: 51, hi: 63, voix: 2, quintes: Q })}`;
const VIOLONCELLES = `pp ${basse(g(TOUT), { lo: 39, quintes: Q })}`;
const CONTREBASSES = [silence(4, M), `ppp ${basse(g([CHANT, CHORAL, CHANT2, RETOUR].join(' | ')), { lo: 28, quintes: Q })}`].join(' ');

export default {
  id: 'etoiles',
  titre: 'Sous les étoiles',
  quintes: Q,
  chiffrage: [4, 4],
  battue: 'simple',
  mesure: M,
  tempo: 56,
  mesures: 32,
  parties: {
    piano: { instrument: 'piano', voix: [{ texte: MD, portee: 1 }, { texte: MG, portee: 2 }] },
    violons: { instrument: 'violons', voix: VIOLONS },
    altos: { instrument: 'altos', voix: ALTOS },
    violoncelles: { instrument: 'violoncelles', voix: VIOLONCELLES },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'violoncelles',
  mixage: {
    piano: { ecart: 3, salle: 0.55 },
    violons: { ecart: -3, salle: 0.5 },
    altos: { ecart: -3, salle: 0.45 },
    violoncelles: { ecart: 0, salle: 0.4 },
    contrebasses: { ecart: -8, salle: 0.3 },
    feu: { ecart: -15, salle: 0.25 },
  },
  humide: 0.55,
  feu: { crepitements: 2, graine: 5 },
};
