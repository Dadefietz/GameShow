// LES CINQ MUSIQUES DU CERCLE — RENDUES D'UN COUP (10/12).
//
//   node design/audio/musiques.mjs                 toutes
//   node design/audio/musiques.mjs clairiere       une seule
//   APERCU=/chemin/dossier node design/audio/musiques.mjs   + deux tours d'écoute
//   PARTITIONS=seules node design/audio/musiques.mjs        les partitions, sans le son
//
// Chaque morceau sort en trois exemplaires :
//   src/public/audio/<id>.mp3               la boucle du jeu (une seconde de marge
//                                            de part et d'autre, voir atelier.mjs) ;
//   design/audio/partitions/<id>.pdf        la partition, toutes les voix ;
//   design/audio/partitions/<id>.mscz       la même, à ouvrir dans MuseScore.
// Il faut MuseScore 4 et les Muse Sounds (Muse Strings, Muse Keys) installés par
// Muse Hub, et les banques CC0 (`node design/audio/echantillonneur.mjs`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rendreMorceau, exporterPartition } from './atelier.mjs';
import { mscore } from './partition.mjs';
import { banquesPresentes } from './echantillonneur.mjs';
import clairiere from './morceaux/clairiere.mjs';
import braises from './morceaux/braises.mjs';
import sentier from './morceaux/sentier.mjs';
import conte from './morceaux/conte.mjs';
import etoiles from './morceaux/etoiles.mjs';

export const MORCEAUX = [clairiere, braises, sentier, conte, etoiles];

const ICI = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(ICI, '../../src/public/audio');
const PARTITIONS = path.join(ICI, 'partitions');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const voulus = process.argv.slice(2);
  const liste = voulus.length ? MORCEAUX.filter((m) => voulus.includes(m.id)) : MORCEAUX;
  if (voulus.length && liste.length !== voulus.length) throw new Error(`morceau inconnu parmi ${voulus.join(', ')}`);
  for (const m of liste) {
    const source = exporterPartition(m, PARTITIONS);
    mscore([source, '-o', path.join(PARTITIONS, `${m.id}.mscz`)], path.join(PARTITIONS, `${m.id}.mscz`));
    mscore([source, '-o', path.join(PARTITIONS, `${m.id}.pdf`)], path.join(PARTITIONS, `${m.id}.pdf`));
    fs.rmSync(source);
    console.log(`${m.titre} : partition écrite`);
    if (process.env.PARTITIONS === 'seules') continue;
    if (!banquesPresentes()) throw new Error('Les banques CC0 manquent : node design/audio/echantillonneur.mjs');
    const apercu = process.env.APERCU ? path.join(process.env.APERCU, `${m.id}-deux-tours.mp3`) : null;
    const r = rendreMorceau(m, { sortie: path.join(PUBLIC, `${m.id}.mp3`), apercu });
    console.log(`${m.titre} : ${r.secondes.toFixed(2)} s, ${r.lufs} LUFS, crête ${r.pic} dBFS, raccord ${r.raccord.toFixed(2)}, limiteur actif ${(100 * r.limite).toFixed(2)} % du temps`);
    console.log('  niveaux bruts :', Object.entries(r.niveaux).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · '));
    // LE RAPPORT DE RENDU, versionné : les contrôles unitaires y lisent le
    // raccord et le volume perçu de chaque boucle, mesurés sur le signal.
    const fichierRapport = path.join(PARTITIONS, 'rapport.json');
    const rapport = fs.existsSync(fichierRapport) ? JSON.parse(fs.readFileSync(fichierRapport, 'utf8')) : {};
    rapport[m.id] = { secondes: r.secondes, lufs: r.lufs, pic: r.pic, raccord: Number(r.raccord.toFixed(3)), limiteur: Number(r.limite.toFixed(4)) };
    fs.writeFileSync(fichierRapport, `${JSON.stringify(rapport, null, 2)}\n`);
  }
}
