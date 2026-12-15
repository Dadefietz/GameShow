// LES PARTITIONS DES MUSIQUES DU CERCLE — ÉCRITES ICI, JOUÉES PAR MUSESCORE (10/12).
//
// « On va développer cinq nouvelles musiques pour le jeu. Utilise toute notre
// puissance (les instruments de haute qualité, les partitions etc.). »
//
// ============================================================================
// LA CHAÎNE
// ============================================================================
//
//   1. Chaque morceau est COMPOSÉ en notes (`morceaux/*.mjs`), dans une écriture
//      compacte que ce module lit : hauteur, durée, nuances, liaisons.
//   2. Ce module en tire une VRAIE PARTITION MusicXML — mesures, clés, armure,
//      nuances, soufflets, liaisons, pizzicati, pédale — que MuseScore 4 ouvre
//      comme n'importe quelle partition.
//   3. MuseScore la JOUE avec les MUSE SOUNDS installés sur le poste (Muse
//      Strings, Muse Keys) : des instruments enregistrés note par note, avec
//      legato, vibrato et nuances réelles. `--sound-profile MuseSounds` en ligne
//      de commande ; vérifié : le rendu diffère du son de base, et il est
//      IDENTIQUE d'un passage à l'autre (même empreinte md5), ce qui permet le
//      raccord de boucle exact décrit dans `atelier.mjs`.
//   4. La même partition, en une seule page lisible (toutes les voix, une boucle),
//      est exportée en PDF et en .mscz dans `design/audio/partitions/` : on peut
//      l'ouvrir dans MuseScore, la relire, la retoucher.
//
// ============================================================================
// L'ÉCRITURE DES NOTES
// ============================================================================
//
// Une voix est une suite de jetons séparés par des espaces :
//   D5/2        ré 5 pendant deux croches (l'unité est TOUJOURS la croche) ;
//   F#4/1.5     fa dièse 4, une croche pointée ; Bb3/0.5 : si bémol, une double ;
//   r/4         un silence d'une noire ;
//   [D4 F#4 A4]/6   un accord, toutes ses notes de même durée ;
//   (E5/2 … D5/2)   une liaison : la parenthèse colle au premier et au dernier ;
//   pp p mp mf f    une nuance, posée là où elle apparaît ;
//   <  >  !         un soufflet qui s'ouvre, qui se ferme, et sa fin ;
//   pizz  arco      le mode de jeu des cordes ;
//   ped             un coup de pédale (le piano) : relâchée puis reprise ;
//   D6/3c  D6/3r    un ornement de flûte irlandaise : « c », le cut (une note
//                   éclair un degré au-dessus) ; « r », le roll (la note tournée
//                   autour d'elle-même). Écrits en petite note et en gruppetto ;
//   |               une barre de mesure, PUREMENT DÉCORATIVE — mais vérifiée :
//                   une barre qui ne tombe pas sur une fin de mesure est une
//                   erreur d'écriture, et le module refuse la partition.
// La hauteur suit la notation scientifique : C4 est le do du milieu (MIDI 60).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const MSCORE = process.env.MSCORE || '/Applications/MuseScore 4.app/Contents/MacOS/mscore';

// MUSESCORE PLANTE PARFOIS EN SE FERMANT — un SIGSEGV à la sortie, fichier déjà
// écrit, une fois sur trois environ (4.7.6, mesuré le 10/12). On juge donc sur
// le FICHIER produit, pas sur le code de sortie, et l'on relance jusqu'à trois
// fois si rien n'est sorti.
export function mscore(args, sortie) {
  for (let essai = 1; essai <= 3; essai += 1) {
    try { fs.rmSync(sortie, { force: true }); } catch { /* rien à retirer */ }
    try {
      execFileSync(MSCORE, args, { stdio: 'ignore', timeout: 30 * 60 * 1000 });
    } catch (e) {
      if (e.code === 'ETIMEDOUT') throw e;
    }
    if (fs.existsSync(sortie) && fs.statSync(sortie).size > 0) return sortie;
  }
  throw new Error(`MuseScore n'a rien produit : ${sortie}`);
}

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midiDe(nom) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(nom);
  if (!m) throw new Error(`hauteur illisible : « ${nom} »`);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const NUANCES = new Set(['ppp', 'pp', 'p', 'mp', 'mf', 'f']);

// LIRE UNE VOIX — rend une liste d'événements, en croches depuis le début :
// { t, d, notes: [midi…] } pour une note ou un accord, { t, d, notes: [] } pour
// un silence, et les marques { t, marque } (nuance, soufflet, mode, pédale).
export function lireVoix(texte, { mesure, nom = '?' } = {}) {
  const evts = [];
  let t = 0;
  let liaisonOuverte = false;
  // Un accord écrit avec des espaces ([D4 F#4 A4]) reste UN jeton.
  const normal = texte.replace(/\[([^\]]*)\]/g, (_, x) => `[${x.trim().split(/\s+/).join(',')}]`);
  for (const brut of normal.trim().split(/\s+/)) {
    if (!brut) continue;
    if (brut === '|') {
      if (mesure && Math.abs(t / mesure - Math.round(t / mesure)) > 1e-9) {
        throw new Error(`${nom} : une barre tombe à ${t} croches, hors d'une fin de mesure (${mesure})`);
      }
      continue;
    }
    if (NUANCES.has(brut)) { evts.push({ t, marque: 'nuance', valeur: brut }); continue; }
    if (brut === '<' || brut === '>') { evts.push({ t, marque: 'soufflet', valeur: brut === '<' ? 'crescendo' : 'diminuendo' }); continue; }
    if (brut === '!') { evts.push({ t, marque: 'soufflet', valeur: 'stop' }); continue; }
    if (brut === 'pizz' || brut === 'arco') { evts.push({ t, marque: 'mode', valeur: brut }); continue; }
    if (brut === 'ped') { evts.push({ t, marque: 'pedale' }); continue; }
    let j = brut;
    let ouvre = false; let ferme = false;
    if (j.startsWith('(')) { ouvre = true; j = j.slice(1); }
    if (j.endsWith(')')) { ferme = true; j = j.slice(0, -1); }
    const m = /^(.+)\/(\d+(?:\.\d+)?)([cr]?)$/.exec(j);
    if (!m) throw new Error(`${nom} : jeton illisible « ${brut} »`);
    const d = Number(m[2]);
    if (!(d > 0) || Math.abs(d * 2 - Math.round(d * 2)) > 1e-9) throw new Error(`${nom} : durée « ${m[2]} » hors de la grille des doubles croches`);
    let notes;
    if (m[1] === 'r') notes = [];
    else if (m[1].startsWith('[')) notes = m[1].replace(/^\[|\]$/g, '').split(/[\s,]+/).filter(Boolean).map(midiDe);
    else notes = [midiDe(m[1])];
    if (ouvre && liaisonOuverte) throw new Error(`${nom} : une liaison s'ouvre dans une autre (${brut})`);
    const e = { t, d, notes };
    if (m[3]) e.ornement = m[3];
    if (ouvre) { e.liaison = 'start'; liaisonOuverte = true; }
    if (ferme) { e.liaison = e.liaison ? 'start-stop' : 'stop'; liaisonOuverte = false; }
    evts.push(e);
    t += d;
  }
  if (liaisonOuverte) throw new Error(`${nom} : une liaison n'est jamais refermée`);
  return { evts, duree: t };
}

// ============================================================================
// LES INSTRUMENTS — et le nom que MuseScore doit lire pour choisir le bon son
// ============================================================================
//
// MuseScore reconnaît un instrument de MusicXML à son NOM et à son « son » : un
// pupitre (« Violins ») et un soliste (« Violin ») sont deux sons différents
// dans les Muse Strings. Chaque ligne a été vérifiée (voir `verifier-sons.mjs`) :
// le nom lu ouvre bien l'instrument attendu, et le rendu Muse Sounds diffère
// du rendu de base — un instrument sans Muse Sound retomberait en silence sur le
// son générique, et c'est exactement ce qu'il faut voir.
//
// `octave` : la transposition d'écriture. La contrebasse sonne une octave sous
// sa note écrite, le célesta une octave au-dessus ; la partition les écrit
// comme un musicien les lit, et ce module convertit depuis la hauteur RÉELLE.
export const INSTRUMENTS = {
  violon: { nom: 'Violin', court: 'Vl.', son: 'strings.violin', cle: 'G' },
  violons: { nom: 'Violins', court: 'Vlns.', son: 'strings.group', cle: 'G' },
  alto: { nom: 'Viola', court: 'Va.', son: 'strings.viola', cle: 'C' },
  altos: { nom: 'Violas', court: 'Vas.', son: 'strings.group', cle: 'C' },
  violoncelle: { nom: 'Violoncello', court: 'Vc.', son: 'strings.cello', cle: 'F' },
  violoncelles: { nom: 'Violoncellos', court: 'Vcs.', son: 'strings.group', cle: 'F' },
  contrebasses: { nom: 'Contrabasses', court: 'Cbs.', son: 'strings.group', cle: 'F', octave: -1 },
  celesta: { nom: 'Celesta', court: 'Cel.', son: 'keyboard.celesta', cle: 'G', octave: 1 },
  piano: { nom: 'Piano', court: 'Pno.', son: 'keyboard.piano', cle: 'G', portees: 2 },
  // Les deux instruments ENREGISTRÉS de nos banques CC0 : ils figurent sur la
  // partition, mais leur son vient de `echantillonneur.mjs` — aucun Muse Sound
  // de harpe ni de flûte n'est installé sur le poste.
  harpe: { nom: 'Harp', court: 'Hp.', son: 'pluck.harp', cle: 'G', portees: 2, echantillon: 'harpe' },
  flute: { nom: 'Soprano Recorder', court: 'S. Rec.', son: 'wind.flutes.recorder.soprano', cle: 'G', echantillon: 'flute' },
};

// ============================================================================
// L'ÉCRITURE MUSICXML
// ============================================================================
const DIV = 4;                       // divisions par noire : la double croche
const enDiv = (croches) => Math.round(croches * DIV / 2);
// Les valeurs notables, de la plus longue à la plus courte, en divisions.
const VALEURS = [
  [16, 'whole', 0], [12, 'half', 1], [8, 'half', 0], [6, 'quarter', 1],
  [4, 'quarter', 0], [3, 'eighth', 1], [2, 'eighth', 0], [1, '16th', 0],
];
const NOMS_NOTES = [['C', 0], ['C', 1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
// Un dièse ou un bémol selon l'armure : en tonalité à bémols, la touche noire
// s'écrit bémol ; à dièses, dièse.
function hauteurXml(midi, quintes) {
  const pc = ((midi % 12) + 12) % 12;
  let [step, alter] = NOMS_NOTES[pc];
  // Sans armure (do majeur, la mineur), l'usage : do, fa et sol DIÈSES — la
  // sensible du la mineur, le ré majeur dorien —, mi et si BÉMOLS.
  // LA SENSIBLE DU MINEUR RELATIF S'ÉCRIT TOUJOURS EN DIÈSE : le fa dièse de
  // sol mineur, le do dièse de ré mineur — jamais « sol bémol » ni « ré bémol ».
  const sensible = ((((7 * quintes) % 12) + 12) % 12 + 8) % 12;
  const diese = quintes > 0 || pc === sensible || (quintes === 0 && [1, 6, 8].includes(pc));
  if (diese && alter === -1) { step = { E: 'D', A: 'G', B: 'A' }[step]; alter = 1; }
  if (!diese && alter === 1) { step = { C: 'D', F: 'G' }[step]; alter = -1; }
  let octave = Math.floor(midi / 12) - 1;
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch>`;
}

// Découper une durée, à partir d'une position dans la mesure, en valeurs
// notables liées. Une note ne franchit jamais la barre : elle est coupée et liée.
function decouper(debut, duree, temps) {
  const parts = [];
  let pos = debut; let reste = duree;
  while (reste > 0) {
    // Une valeur s'écrit d'un seul signe si elle tient DANS son temps, ou si
    // elle part d'un temps et couvre des temps entiers, ou si elle part d'une
    // demi-mesure et n'en sort pas (la noire pointée du premier temps en 4/4).
    // Sinon elle se découpe, liée — la lecture des temps reste visible.
    const dansLeTemps = (dv) => (pos % temps) + dv <= temps;
    const tempsEntiers = (dv) => pos % temps === 0 && dv % temps === 0;
    const demiMesure = (dv) => pos % (2 * temps) === 0 && dv <= 2 * temps;
    const v = VALEURS.find(([dv]) => dv <= reste && (dansLeTemps(dv) || tempsEntiers(dv) || demiMesure(dv)));
    parts.push({ div: v[0], type: v[1], point: v[2] });
    pos += v[0]; reste -= v[0];
  }
  return parts;
}

const xmlEchappe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// UNE PARTITION — `voix` : [{ instrument, portee (1 ou 2), texte }], regroupées
// par instrument (une « partie » par instrument, une ou deux portées).
// `cycles` : combien de fois la boucle est écrite d'affilée (3 pour le rendu
// audio, 1 pour la partition à lire). `reprise` : une barre de reprise autour de
// la boucle, sur la partition à lire.
export function versMusicXml(morceau, { parties: filtre = null, cycles = 1, titre = morceau.titre, reprise = false } = {}) {
  const { mesure: croches, battue, tempo, quintes } = morceau;
  const mesureDiv = enDiv(croches);
  const tempsDiv = battue === 'composee' ? enDiv(3) : enDiv(2);
  const [beats, beatType] = morceau.chiffrage;
  const parties = Object.entries(morceau.parties).filter(([id]) => !filtre || filtre.includes(id));
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0">\n';
  xml += `<work><work-title>${xmlEchappe(titre)}</work-title></work>\n`;
  xml += `<identification><creator type="composer">Le Cercle du feu</creator><rights>Composition originale, 2026</rights></identification>\n<part-list>\n`;
  parties.forEach(([id, p], k) => {
    const ins = INSTRUMENTS[p.instrument];
    xml += `<score-part id="P${k + 1}"><part-name>${xmlEchappe(p.nom || ins.nom)}</part-name><part-abbreviation>${ins.court}</part-abbreviation>`;
    xml += `<score-instrument id="P${k + 1}-I1"><instrument-name>${ins.nom}</instrument-name><instrument-sound>${ins.son}</instrument-sound></score-instrument></score-part>\n`;
  });
  xml += '</part-list>\n';
  parties.forEach(([id, p], k) => {
    const ins = INSTRUMENTS[p.instrument];
    const nbPortees = ins.portees || 1;
    const decalage = -12 * (ins.octave || 0);       // hauteur réelle → écrite
    const voix = (Array.isArray(p.voix) ? p.voix : [{ texte: p.voix }]).map((v, i) => {
      const lu = lireVoix(v.texte, { mesure: croches, nom: `${morceau.id}/${id}` });
      if (Math.abs(lu.duree - morceau.mesures * croches) > 1e-9) {
        throw new Error(`${morceau.id}/${id} voix ${i + 1} : ${lu.duree / croches} mesures écrites, ${morceau.mesures} attendues`);
      }
      return { ...lu, portee: v.portee || 1, numero: i + 1 };
    });
    // UN CLAVIER OU UNE HARPE ÉCRITS EN UNE SEULE VOIX se lisent sur DEUX
    // portées : sous le do du milieu, la clé de fa. Chaque note va sur sa portée,
    // l'autre reçoit un silence — un arpège descend dans la main gauche.
    if (nbPortees === 2 && voix.length === 1 && !(Array.isArray(p.voix) && p.voix[0].portee)) {
      const [seule] = voix;
      const haut = { ...seule, portee: 1, numero: 1, evts: [] };
      const bas = { ...seule, portee: 2, numero: 2, evts: [] };
      for (const e of seule.evts) {
        if (e.marque) { haut.evts.push(e); bas.evts.push({ ...e }); continue; }
        const h = e.notes.filter((x) => x >= 60); const b = e.notes.filter((x) => x < 60);
        haut.evts.push({ ...e, notes: h, liaison: h.length ? e.liaison : undefined });
        bas.evts.push({ ...e, notes: b, liaison: b.length && !h.length ? e.liaison : undefined });
      }
      voix.splice(0, 1, haut, bas);
    }
    // La clé de chaque portée : celle de l'instrument, ou de fa pour la portée
    // grave d'un clavier.
    const cles = Array.from({ length: nbPortees }, (_, s) => (s === 1 ? 'F' : ins.cle));
    xml += `<part id="P${k + 1}">\n`;
    const total = morceau.mesures * cycles;
    for (let mi = 0; mi < total; mi += 1) {
      const m = mi % morceau.mesures;
      const cycle = Math.floor(mi / morceau.mesures);
      xml += `<measure number="${mi + 1}">`;
      if (mi === 0) {
        xml += `<attributes><divisions>${DIV}</divisions><key><fifths>${quintes}</fifths></key><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>`;
        if (nbPortees > 1) xml += `<staves>${nbPortees}</staves>`;
        cles.forEach((c, s) => {
          const num = nbPortees > 1 ? ` number="${s + 1}"` : '';
          xml += c === 'G' ? `<clef${num}><sign>G</sign><line>2</line></clef>` : c === 'F' ? `<clef${num}><sign>F</sign><line>4</line></clef>` : `<clef${num}><sign>C</sign><line>3</line></clef>`;
        });
        if (ins.octave) xml += `<transpose><diatonic>0</diatonic><chromatic>0</chromatic><octave-change>${ins.octave}</octave-change></transpose>`;
        xml += '</attributes>';
        if (k === 0) {
          const unite = battue === 'composee' ? '<beat-unit>quarter</beat-unit><beat-unit-dot/>' : '<beat-unit>quarter</beat-unit>';
          xml += `<direction placement="above"><direction-type><metronome>${unite}<per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${battue === 'composee' ? tempo * 1.5 : tempo}"/></direction>`;
        }
      }
      if (reprise && mi === 0) xml += '<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>';
      const debutM = m * croches; const finM = debutM + croches;
      voix.forEach((v, vi) => {
        if (vi > 0) xml += `<backup><duration>${mesureDiv}</duration></backup>`;
        const staff = nbPortees > 1 ? `<staff>${v.portee}</staff>` : '';
        // Les marques de cette mesure, posées avant la note qui les porte.
        const marques = v.evts.filter((e) => e.marque && e.t >= debutM - 1e-9 && e.t < finM - 1e-9
          && !(e.t === debutM + croches));
        const notes = v.evts.filter((e) => !e.marque && e.t < finM - 1e-9 && e.t + e.d > debutM + 1e-9);
        let curseur = 0;
        const poserMarques = (jusque) => {
          for (const e of marques.filter((x) => !x.pose && x.t - debutM <= jusque + 1e-9)) {
            e.pose = true;
            const decal = enDiv(e.t - debutM) - curseur;
            const offset = decal ? `<offset>${decal}</offset>` : '';
            if (e.marque === 'nuance') xml += `<direction placement="below"><direction-type><dynamics><${e.valeur}/></dynamics></direction-type>${offset}${staff}</direction>`;
            else if (e.marque === 'soufflet') xml += `<direction placement="below"><direction-type><wedge type="${e.valeur}"/></direction-type>${offset}${staff}</direction>`;
            else if (e.marque === 'mode') xml += `<direction placement="above"><direction-type><words>${e.valeur === 'pizz' ? 'pizz.' : 'arco'}</words></direction-type>${offset}${staff}<sound pizzicato="${e.valeur === 'pizz' ? 'yes' : 'no'}"/></direction>`;
            else if (e.marque === 'pedale') {
              // La première pédale s'enfonce ; les suivantes se « changent » :
              // relâchée et reprise d'un même geste, le son ne s'interrompt pas.
              xml += `<direction placement="below"><direction-type><pedal type="${v.pedale ? 'change' : 'start'}" line="yes"/></direction-type>${offset}${staff}</direction>`;
              v.pedale = true;
            }
          }
        };
        for (const e of notes) {
          const debut = Math.max(e.t, debutM); const fin = Math.min(e.t + e.d, finM);
          const posDiv = enDiv(debut - debutM);
          poserMarques(debut - debutM);
          const morceaux = decouper(posDiv, enDiv(fin - debut), tempsDiv);
          morceaux.forEach((pm, pi) => {
            const tieAvant = (pi > 0) || (debut > e.t + 1e-9);
            const tieApres = (pi < morceaux.length - 1) || (fin < e.t + e.d - 1e-9);
            const sons = e.notes.length ? e.notes : [null];
            // LE CUT s'écrit en petite note barrée, un degré au-dessus.
            if (e.ornement === 'c' && pi === 0 && debut === e.t && e.notes.length) {
              let x = e.notes[0] + 1;
              while (!(morceau.gamme || [0, 2, 4, 5, 7, 9, 11]).includes(((x % 12) + 12) % 12)) x += 1;
              xml += `<note><grace slash="yes"/>${hauteurXml(x + decalage, quintes)}<voice>${v.numero}</voice><type>16th</type>${staff}</note>`;
            }
            sons.forEach((midi, ni) => {
              xml += '<note>';
              if (ni > 0) xml += '<chord/>';
              xml += midi == null ? '<rest/>' : hauteurXml(midi + decalage, quintes);
              xml += `<duration>${pm.div}</duration>`;
              if (midi != null && tieAvant) xml += '<tie type="stop"/>';
              if (midi != null && tieApres) xml += '<tie type="start"/>';
              xml += `<voice>${v.numero}</voice><type>${pm.type}</type>${pm.point ? '<dot/>' : ''}${staff}`;
              const notations = [];
              if (midi != null && tieAvant) notations.push('<tied type="stop"/>');
              if (midi != null && tieApres) notations.push('<tied type="start"/>');
              if (ni === 0 && midi != null) {
                const premier = pi === 0 && debut === e.t;
                const dernier = pi === morceaux.length - 1 && fin === e.t + e.d;
                if (premier && (e.liaison === 'start' || e.liaison === 'start-stop')) notations.push('<slur type="start" number="1"/>');
                if (dernier && (e.liaison === 'stop' || e.liaison === 'start-stop')) notations.push('<slur type="stop" number="1"/>');
              }
              if (ni === 0 && midi != null && e.ornement === 'r' && pi === 0 && debut === e.t) notations.push('<ornaments><turn/></ornaments>');
              if (notations.length) xml += `<notations>${notations.join('')}</notations>`;
              xml += '</note>';
            });
            curseur = posDiv + morceaux.slice(0, pi + 1).reduce((s, x) => s + x.div, 0);
          });
        }
        poserMarques(croches);
        // Remise à zéro des drapeaux pour le cycle suivant.
        for (const e of marques) delete e.pose;
        // La pédale se relâche à la toute fin de la partition.
        if (v.pedale && mi === total - 1) xml += `<direction placement="below"><direction-type><pedal type="stop" line="yes"/></direction-type>${staff}</direction>`;
      });
      if (reprise && mi === total - 1) xml += '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>';
      void cycle;
      xml += '</measure>\n';
    }
    xml += '</part>\n';
  });
  xml += '</score-partwise>\n';
  return xml;
}

// ============================================================================
// LE RENDU PAR MUSESCORE — mis en cache par empreinte
// ============================================================================
//
// Rendre une piste prend du temps (un peu moins que sa durée). Chaque rendu est
// gardé sous l'empreinte de sa partition : retoucher la flûte ne fait pas
// rejouer les violoncelles. Le cache n'est pas versionné.
export const CACHE = path.join(path.dirname(new URL(import.meta.url).pathname), 'rendus');

export function rendreParMuseScore(xml, { profil = 'MuseSounds' } = {}) {
  fs.mkdirSync(CACHE, { recursive: true });
  const cle = crypto.createHash('sha256').update(`${profil}\n${xml}`).digest('hex').slice(0, 20);
  const wav = path.join(CACHE, `${cle}.wav`);
  if (fs.existsSync(wav) && fs.statSync(wav).size > 1000) return wav;
  const source = path.join(CACHE, `${cle}.musicxml`);
  fs.writeFileSync(source, xml);
  // Rendu sous un nom provisoire : un rendu interrompu ne passe jamais pour bon.
  const provisoire = path.join(CACHE, `${cle}.partiel.wav`);
  mscore([source, '-o', provisoire, '--sound-profile', profil], provisoire);
  fs.renameSync(provisoire, wav);
  fs.rmSync(source);
  return wav;
}

// Un fichier WAV décodé en flottants stéréo 44,1 kHz.
export function lireWav(fichier) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', fichier, '-ac', '2', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const x = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
  const G = new Float32Array(x.length / 2); const D = new Float32Array(x.length / 2);
  for (let n = 0; n < G.length; n += 1) { G[n] = x[2 * n]; D[n] = x[2 * n + 1]; }
  return { G, D };
}
