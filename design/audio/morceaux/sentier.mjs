// « LE SENTIER » — le jeu en marche, au pas tranquille.
//
// SECONDE ÉCRITURE (21/12), aux règles de `clairiere.mjs` : rien au-dessus du
// ré 5, ni flûte ni célesta ni grillon, une mélodie rare qui ne revient pas.
// La première version marchait en pizzicato à 96, flûte en tête : elle sautillait.
//
// Fa majeur, 4/4 à 70 : une mesure dure 3,43 s, quarante mesures font 2 min 17 s.
// C'est le morceau qui AVANCE, mais sans hâte : le PIANO roule des accords brisés
// en croches dans le grave (main gauche, pédale à chaque mesure), et sa main
// droite pose, de loin en loin, quelques notes dans le médium. Les altos et les
// contrebasses tiennent le fond, pianissimo.
//
// FORME (40 mesures) : introduction 4 · phrase 12 · interlude 4 · phrase 12
// (autre) · fin 8 (la main gauche seule, sur les altos).
//
// Composition originale.
import { grille, nappe, basse, arpege, silence } from './outils.mjs';

const M = 8;
const Q = -1;

const INTRO = 'Fmaj7 | Dm7 | Bbmaj7 | Csus4';
const PHRASE = 'Fmaj7 | Am7 | Dm7 | Bbmaj7 | Gm7 | C7 | Fmaj7 | Dm7 | Bbmaj7 | Am7 | Gm7 | Csus4 C';
const INTERLUDE = 'Fmaj7 | Bbmaj7 | Fmaj7 | Csus4';
const PHRASE2 = 'Dm7 | Bbmaj7 | Fmaj7 | C | Dm7 | Bbmaj7 | Gm7 | C | Am7 | Dm7 | Gm7 | Csus4 C';
const FIN = 'Fmaj7 | Am7 | Bbmaj7 | Bbmaj7 | Fmaj7 | Dm7 | Gm7 | Csus4';
const g = (t) => grille(t, M);
const TOUT = [INTRO, PHRASE, INTERLUDE, PHRASE2, FIN].join(' | ');

// LA MAIN GAUCHE — l'accord brisé, du fa 2 au mi 4 : basse, quinte, septième,
// octave, et retour. Une pédale par mesure.
const mainGauche = () => {
  const notes = arpege(g(TOUT), { lo: 41, hi: 64, motif: [0, 2, 3, 4, 3, 2, 3, 2], quintes: Q }).split(' ');
  const r = [];
  for (let i = 0; i < notes.length; i += 1) { if (i % M === 0) r.push('ped'); r.push(notes[i]); }
  return r.join(' ');
};
const MG = `p ${mainGauche()}`;

// LA MAIN DROITE — du la 3 au do 5, des blanches et des rondes, et des silences.
const MD = [
  silence(4, M),
  `p r/2 C5/2 A4/4 | G4/6 E4/2 | F4/8 | r/4 D4/2 F4/2 |
   A4/3 G4/1 F4/4 | E4/8 | r/2 A4/2 C5/4 | A4/6 F4/2 |
   D4/8 | r/4 E4/2 G4/2 | F4/4 D4/4 | F4/4 E4/4 |`,
  silence(4, M),
  `p r/4 A3/2 C4/2 | D4/6 C4/2 | A3/8 | r/2 G3/2 C4/2 E4/2 |
   F4/6 E4/2 | D4/8 | r/4 Bb3/2 D4/2 | E4/4 G4/4 |
   A4/4 G4/4 | F4/8 | r/2 D4/2 F4/2 G4/2 | F4/4 E4/4 |`,
  silence(8, M),
].join(' ');

const ALTOS = [silence(4, M), `pp ${nappe(g([PHRASE, INTERLUDE, PHRASE2, FIN].join(' | ')), { lo: 53, hi: 65, voix: 2, quintes: Q })}`].join(' ');
const CONTREBASSES = `pp ${basse(g(TOUT), { lo: 29, quintes: Q })}`;

export default {
  id: 'sentier',
  titre: 'Le Sentier',
  quintes: Q,
  chiffrage: [4, 4],
  battue: 'simple',
  mesure: M,
  tempo: 70,
  mesures: 40,
  parties: {
    piano: { instrument: 'piano', voix: [{ texte: MD, portee: 1 }, { texte: MG, portee: 2 }] },
    altos: { instrument: 'altos', voix: ALTOS },
    contrebasses: { instrument: 'contrebasses', voix: CONTREBASSES },
  },
  reference: 'piano',
  mixage: {
    piano: { ecart: 0, salle: 0.45 },
    altos: { ecart: -7, salle: 0.45 },
    contrebasses: { ecart: -10, salle: 0.3 },
    feu: { ecart: -15, salle: 0.25 },
  },
  humide: 0.45,
  feu: { crepitements: 2.2, graine: 3 },
};
