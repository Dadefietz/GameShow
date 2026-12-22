// « LES BRAISES » — la réflexion. Le feu baisse, on cherche la réponse.
//
// SECONDE ÉCRITURE (21/12), aux règles de `clairiere.mjs` : rien au-dessus du
// ré 5, ni flûte ni célesta ni grillon, une mélodie rare qui ne revient pas.
//
// La mineur aux couleurs DORIENNES (le ré majeur sur fa dièse), 3/4 à 60 : une
// mesure dure 3 s, quarante-six mesures font 2 min 18 s. Le VIOLONCELLE SOLO
// chante bas, sous la voix parlée ; le PIANO roule des arpèges lents dans le
// grave, pédale tenue, et pose deux notes à l'introduction, à la respiration et
// à la fin ; les altos tiennent le fond.
//
// FORME (46 mesures) : introduction 4 (piano) · chant 16 (violoncelle) ·
// respiration 6 (piano) · chant 12 (violoncelle, autrement) · fin 8.
//
// Composition originale.
import { grille, nappe, basse, arpege, silence } from './outils.mjs';

const M = 6;
const Q = 0;

const INTRO = 'Am7 | D/A | Am7 | Em7';
const CHANT = 'Am7 | D/F# | Fmaj7 | Em7 | Dm7 | Am7 | Bm7b5 | E | Am7 | D/F# | Fmaj7 | Cmaj7 | Dm7 | Fmaj7 | Esus4 | E';
const SOUFFLE = 'Fmaj7 | Cmaj7 | Dm7 | Am7 | Fmaj7 | E';
const CHANT2 = 'Am7 | D/F# | Fmaj7 | Em7 | Dm7 | Am7 | Fmaj7 | E | Am7 | Dm7 | Esus4 | E';
const FIN = 'Am7 | D/A | Fmaj7 | Cmaj7 | Dm7 | Am7 | Fmaj7 | Esus4';
const g = (t) => grille(t, M);
const TOUT = [INTRO, CHANT, SOUFFLE, CHANT2, FIN].join(' | ');

const VIOLONCELLE = [
  silence(4, M),
  `p (E3/4 A3/2 | F#3/6 | A3/4 G3/2 | E3/6) |
   r/2 (D3/2 F3/2 | E3/4 C3/2 | D3/6 | B2/6) |
   r/2 (A3/2 C4/2 | A3/4 F#3/2 | G3/2 A3/2 C4/2 | B3/6) |
   (A3/4 F3/2 | E3/6 | A3/4 B3/2 | G#3/6) |`,
  silence(6, M),
  `p (C4/4 B3/2 | A3/6 | C4/2 A3/2 F3/2 | G3/6) |
   r/2 (F3/2 A3/2 | E3/6 | F3/4 A3/2 | G#3/6) |
   r/6 | (F3/4 D3/2 | A2/6 | G#2/6) |`,
  silence(8, M),
].join(' ');

// LE PIANO — la main gauche arpège en croches (basse, quinte, octave, tierce,
// octave, quinte), une pédale par mesure ; la main droite se tait sous le
// violoncelle.
const mainGauche = () => {
  const notes = arpege(g(TOUT), { lo: 40, hi: 62, motif: [0, 2, 3, 4, 3, 2], quintes: Q }).split(' ');
  const r = [];
  for (let i = 0; i < notes.length; i += 1) { if (i % M === 0) r.push('ped'); r.push(notes[i]); }
  return r.join(' ');
};
const MG = `p ${mainGauche()}`;
const MD = [
  `p ${nappe(g(INTRO), { lo: 57, hi: 69, voix: 2, quintes: Q })}`,
  silence(16, M),
  `pp ${nappe(g(SOUFFLE), { lo: 57, hi: 69, voix: 2, quintes: Q })}`,
  silence(12, M),
  `pp ${nappe(g(FIN), { lo: 57, hi: 69, voix: 2, quintes: Q })}`,
].join(' ');

const ALTOS = [silence(4, M), `pp ${nappe(g([CHANT, SOUFFLE, CHANT2, FIN].join(' | ')), { lo: 52, hi: 64, voix: 2, quintes: Q })}`].join(' ');
const CONTREBASSES = [silence(4, M), `pp ${basse(g([CHANT, SOUFFLE, CHANT2, FIN].join(' | ')), { lo: 28, quintes: Q })}`].join(' ');

export default {
  id: 'braises',
  titre: 'Les Braises',
  quintes: Q,
  chiffrage: [3, 4],
  battue: 'simple',
  mesure: M,
  tempo: 60,
  mesures: 46,
  parties: {
    violoncelle: { instrument: 'violoncelle', voix: VIOLONCELLE },
    piano: { instrument: 'piano', voix: [{ texte: MD, portee: 1 }, { texte: MG, portee: 2 }] },
    altos: { instrument: 'altos', voix: ALTOS },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'piano',
  mixage: {
    violoncelle: { ecart: 1, salle: 0.4 },
    piano: { ecart: 0, salle: 0.4 },
    altos: { ecart: -7, salle: 0.4 },
    contrebasses: { ecart: -9, salle: 0.3 },
    feu: { ecart: -12, salle: 0.25 },
  },
  humide: 0.4,
  feu: { crepitements: 3.2, graine: 6 },
};
