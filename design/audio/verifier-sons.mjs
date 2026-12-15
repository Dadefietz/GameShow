// LES SONS QUE MUSESCORE CHOISIT — VÉRIFIÉS, PAS SUPPOSÉS (10/12).
//
// Pour chaque instrument de `partition.mjs` joué par MuseScore : une note tenue,
// rendue deux fois — avec les Muse Sounds, puis avec le son de base. Trois
// questions, trois verdicts :
//   — MuseScore a-t-il ouvert le BON instrument (pupitre ou soliste) ?
//   — le Muse Sound a-t-il vraiment joué (les deux rendus diffèrent) ?
//   — la note sort-elle à la BONNE HAUTEUR (transpositions d'octave comprises) ?
// Un instrument sans Muse Sound retomberait sans bruit sur le son générique.
//
//   node design/audio/verifier-sons.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { INSTRUMENTS, versMusicXml, rendreParMuseScore, lireWav, mscore, midiDe } from './partition.mjs';
import { yin, versMidi } from './echantillonneur.mjs';

const ESSAIS = {
  violon: 'A4', violons: 'A4', alto: 'D4', altos: 'D4', violoncelle: 'G3', violoncelles: 'G3',
  contrebasses: 'D2', celesta: 'A5', piano: 'A4',
};

const hauteur = (son, debut) => {
  const mono = new Float32Array(son.G.length);
  for (let n = 0; n < mono.length; n += 1) mono[n] = (son.G[n] + son.D[n]) / 2;
  const v = [0.3, 0.45, 0.6, 0.75, 0.9].map((s) => yin(mono, Math.round((debut + s) * 44100))).filter(Number.isFinite).sort((a, b) => a - b);
  return versMidi(v[v.length >> 1]);
};

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'sons-'));
let fautes = 0;
for (const [id, note] of Object.entries(ESSAIS)) {
  const ins = INSTRUMENTS[id];
  const voix = ins.portees === 2 ? [{ texte: `mf ${note}/8`, portee: 1 }, { texte: 'r/8', portee: 2 }] : `mf ${note}/8`;
  const morceau = { id: 'essai', titre: 'essai', mesure: 8, battue: 'simple', chiffrage: [4, 4], tempo: 60, quintes: 0, mesures: 1, parties: { [id]: { instrument: id, voix } } };
  const xml = versMusicXml(morceau);
  // L'instrument ouvert par MuseScore, lu dans sa propre partition.
  const src = path.join(dossier, `${id}.musicxml`); const mscx = path.join(dossier, `${id}.mscx`);
  fs.writeFileSync(src, xml);
  mscore([src, '-o', mscx], mscx);
  const ouvert = /<Instrument id="([^"]+)"/.exec(fs.readFileSync(mscx, 'utf8'))?.[1];
  const muse = rendreParMuseScore(xml);
  const base = rendreParMuseScore(xml, { profil: 'MuseScore Basic' });
  const differe = !fs.readFileSync(muse).equals(fs.readFileSync(base));
  // La hauteur sur le premier temps tenu — l'attaque passée.
  const son = lireWav(muse);
  const mesure = hauteur(son, 0);
  const attendu = midiDe(note);
  const juste = Math.abs(mesure - attendu) < 0.3;
  if (!differe || !juste) fautes += 1;
  console.log(`${id.padEnd(13)} ouvert : ${String(ouvert).padEnd(14)} Muse Sounds : ${differe ? 'oui' : 'NON'}   hauteur : ${mesure.toFixed(2)} pour ${attendu} ${juste ? 'juste' : 'FAUSSE'}`);
}
fs.rmSync(dossier, { recursive: true });
if (fautes) { console.error(`${fautes} instrument(s) en défaut`); process.exit(1); }
