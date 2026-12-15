// « SOUS LES ÉTOILES » — la nuit avance, on lève les yeux. Rêveur.
//
// Mi bémol majeur, 4/4 à 64 : une mesure dure 3,75 s, trente-six mesures font
// 2 min 15 s. Le CÉLESTA chante — des cloches de verre, la lumière des étoiles ;
// le PIANO égrène dans l'aigu, pédale tenue ; le pupitre de violons reprend au
// pont ; altos, violoncelles et contrebasses tiennent la nuit, pianissimo. La
// HARPE n'entre qu'à l'introduction et à la respiration, en arpèges qui montent.
//
// FORME (36 mesures) : introduction 4 · air 8 (célesta) · pont 8 (violons) ·
// respiration 4 (harpe et piano) · air 8 (célesta) · retour 4.
//
// Composition originale.
import { grille, nappe, basse, arpege, silence, mesuresJouees } from './outils.mjs';

const M = 8;
const Q = -3;

const INTRO = 'Ebmaj7 | Abmaj7 | Cm7 | Bbsus4 Bb';
const AIR = 'Eb | Bb/D | Cm | Gm/Bb | Ab | Eb/G | Fm7 | Bb7';
const PONT = 'Ab | Bb | Gm | Cm | Fm | Bb | Ebmaj7/G | Ab Bb';
const SOUFFLE = 'Abmaj7 | Eb | Abmaj7 | Bbsus4';
const AIR2 = 'Eb | Bb/D | Cm | Gm/Bb | Ab | Eb/G | Fm7 Bb7 | Eb';
const RETOUR = 'Abmaj7 | Eb/G | Fm7 | Bbsus4 Bb';
const g = (t) => grille(t, M);
const TOUT = [INTRO, AIR, PONT, SOUFFLE, AIR2, RETOUR].join(' | ');

const AIR_DEBUT = `G5/2 Bb5/2 Eb6/4 | D6/3 C6/1 Bb5/4 | C6/2 Eb6/2 G6/4 | F6/3 Eb6/1 D6/4 |
  Eb6/2 C6/2 Ab5/4 | Bb5/4 G5/4 |`;
const CELESTA = [
  silence(4, M),
  `p ${AIR_DEBUT} Ab5/2 C6/2 Eb6/2 F6/2 | D6/6 r/2 |`,
  // Au pont, le célesta répond de loin, une note par phrase.
  `pp ${silence(1, M)} r/4 F6/4 | ${silence(1, M)} r/4 G6/4 | ${silence(1, M)} r/4 F6/4 | ${silence(1, M)} r/4 D6/4 |`,
  silence(4, M),
  `p ${AIR_DEBUT} Ab5/2 C6/2 D6/2 F6/2 | Eb6/6 r/2 |`,
  silence(4, M),
].join(' ');

const VIOLONS = [
  silence(4, M),
  `ppp ${nappe(g(AIR), { lo: 67, hi: 79, voix: 2, quintes: Q })}`,
  `p < (C6/4 Bb5/2 Ab5/2 | Bb5/6 F5/2) | ! (G5/4 D6/4 | C6/6 G5/2) |
   < (Ab5/4 C6/4 | ! D6/4 F6/4) | > (D6/4 Bb5/4 | C6/4 D6/4) ! |`,
  silence(4, M),
  `ppp ${nappe(g(AIR2), { lo: 67, hi: 79, voix: 2, quintes: Q })}`,
  silence(4, M),
].join(' ');

// LE PIANO — main droite : l'arpège qui monte et redescend, dans l'aigu ; main
// gauche : la basse, une note par accord. Une pédale par ACCORD (pas par
// mesure) : « Fm7 Bb7 » dans une même mesure ne se mélangent pas.
const MD = `pp ${arpege(g(TOUT), { lo: 63, hi: 87, motif: [0, 1, 2, 3, 4, 3, 2, 1], quintes: Q, sansBasse: true })}`;
const MG = `p ${basse(g(TOUT), { lo: 39, quintes: Q }).split(' ').map((j) => `ped ${j}`).join(' ')}`;

const HARPE = [
  `p ${arpege(g(INTRO), { lo: 51, hi: 91, motif: [0, 1, 2, 3, 4, 5, 6, 7], quintes: Q })}`,
  silence(8 + 8, M),
  `p ${arpege(g(SOUFFLE), { lo: 51, hi: 91, motif: [0, 1, 2, 3, 4, 5, 6, 7], quintes: Q })}`,
  silence(8 + 4, M),
].join(' ');

const ALTOS = `pp ${nappe(g(TOUT), { lo: 55, hi: 67, voix: 2, quintes: Q })}`;
const VIOLONCELLES = `pp ${basse(g(TOUT), { lo: 39, quintes: Q })}`;
const CONTREBASSES = [silence(4, M), `ppp ${basse(g([AIR, PONT].join(' | ')), { lo: 28, quintes: Q })}`, silence(4, M),
  basse(g(AIR2), { lo: 28, quintes: Q }), silence(4, M)].join(' ');

export default {
  id: 'etoiles',
  titre: 'Sous les étoiles',
  ambiance: 'La nuit avance, on lève les yeux : rêveur.',
  quintes: Q,
  gamme: [3, 5, 7, 8, 10, 0, 2],
  chiffrage: [4, 4],
  battue: 'simple',
  mesure: M,
  tempo: 64,
  mesures: 36,
  parties: {
    celesta: { instrument: 'celesta', voix: CELESTA },
    piano: { instrument: 'piano', voix: [{ texte: MD, portee: 1 }, { texte: MG, portee: 2 }] },
    violons: { instrument: 'violons', voix: VIOLONS },
    harpe: { instrument: 'harpe', voix: HARPE, pan: 0.3 },
    altos: { instrument: 'altos', voix: ALTOS },
    violoncelles: { instrument: 'violoncelles', voix: VIOLONCELLES },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'piano',
  mixage: {
    celesta: { ecart: 3, salle: 0.8 },
    piano: { ecart: 0, salle: 0.5 },
    violons: { ecart: -2, salle: 0.5 },
    harpe: { ecart: -3, salle: 1.3 },
    altos: { ecart: -7, salle: 0.45 },
    violoncelles: { ecart: -5, salle: 0.4 },
    contrebasses: { ecart: -10, salle: 0.3 },
    feu: { ecart: -14, salle: 0.25 },
    grillon: { ecart: -32, salle: 1.8 },
  },
  humide: 0.55,
  feu: { crepitements: 2.2, graine: 5 },
  // La nuit : le grillon chante plus souvent ici — si bémol 7, quinte de mi
  // bémol — toutes les vingt-deux secondes et demie.
  grillon: { midi: 106, pan: -0.45, depart: 6, periode: 48 },
  mesuresDeMelodie: [...new Set([...mesuresJouees(CELESTA, M), ...mesuresJouees(VIOLONS, M).filter((x) => x >= 12 && x < 20)])],
};
