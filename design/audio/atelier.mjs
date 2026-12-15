// L'ATELIER DE MIXAGE DES MUSIQUES DU CERCLE (10/12).
//
// Un morceau (`morceaux/*.mjs`) entre ici sous forme de partition ; il en sort
// un MP3 qui se boucle sans couture, au même volume perçu que « Feu de camp ».
// Les leçons de « Feu de camp » (`feu-de-camp.mjs`) sont reprises telles
// quelles — elles ont été payées à l'écoute :
//   — chaque piste est rendue SEULE, son niveau MESURÉ, puis placée à un écart
//     décidé sous la piste de référence : le niveau est une décision, pas une
//     conséquence du timbre ;
//   — tout vit dans un tampon CIRCULAIRE de la durée exacte de la boucle : ce qui
//     déborde de la fin (une queue de harpe, la salle) retombe au début ;
//   — le fichier porte UNE SECONDE de marge de part et d'autre : la fin de la
//     boucle avant, son début après. Le lecteur du stream boucle à l'intérieur.
//
// ============================================================================
// LE RACCORD D'UNE PISTE JOUÉE PAR MUSESCORE
// ============================================================================
//
// MuseScore ne rend pas en cercle : il joue du début à la fin. La partition est
// donc écrite TROIS FOIS d'affilée, et l'on garde le DEUXIÈME passage : il hérite
// des queues du premier (une note tenue sur la barre, la réverbération des
// Muse Sounds) et sa fin se prolonge dans le troisième. Le rendu étant
// déterministe, la fin du deuxième passage enchaîne sur le début du troisième
// exactement comme sur le début du deuxième — à un détail près : un échantillon
// alterné (« round robin ») peut différer d'un passage à l'autre. Les 40
// premiers millièmes de la boucle sont donc un FONDU du vrai prolongement de sa
// fin vers son début : le raccord est continu par construction, et la mesure de
// la marche au raccord le vérifie (`raccord`).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { note } from './echantillonneur.mjs';
import { versMusicXml, rendreParMuseScore, lireWav, lireVoix, INSTRUMENTS } from './partition.mjs';

export const SR = 44100;
export const MARGE = 1;
export const CIBLE_LUFS = -18;       // « Feu de camp », mesuré : −18,0 LUFS intégrés
const FONDU_RACCORD = 0.04;

// La durée d'une boucle, en secondes et en échantillons — elle doit tomber sur
// un nombre ENTIER d'échantillons, sans quoi la boucle dériverait d'une
// fraction à chaque tour.
export function dureeDe(m) {
  const croche = m.battue === 'composee' ? 60 / m.tempo / 3 : 60 / m.tempo / 2;
  const s = croche * m.mesure * m.mesures;
  const n = s * SR;
  if (Math.abs(n - Math.round(n)) > 1e-6) throw new Error(`${m.id} : la boucle dure ${s} s, pas un nombre entier d'échantillons`);
  return { secondes: s, N: Math.round(n), croche };
}

const nouvellePiste = (N) => ({ G: new Float32Array(N), D: new Float32Array(N) });

// ============================================================================
// LES PISTES
// ============================================================================

// UNE PISTE MUSESCORE : la partie seule, écrite trois fois, rendue, bouclée.
export function pisteMuseScore(m, id, { N }) {
  const xml = versMusicXml(m, { parties: [id], cycles: 3 });
  const wav = rendreParMuseScore(xml);
  const son = lireWav(wav);
  const p = nouvellePiste(N);
  const F = Math.round(FONDU_RACCORD * SR);
  for (let n = 0; n < N; n += 1) {
    let g = son.G[N + n] ?? 0; let d = son.D[N + n] ?? 0;
    if (n < F) {
      // Du prolongement de la fin (passage 3) vers le début (passage 2), à
      // puissance constante.
      const a = Math.sin((n / F) * Math.PI / 2); const b = Math.cos((n / F) * Math.PI / 2);
      g = g * a + (son.G[2 * N + n] ?? 0) * b;
      d = d * a + (son.D[2 * N + n] ?? 0) * b;
    }
    p.G[n] = g; p.D[n] = d;
  }
  return p;
}

// UNE PISTE ÉCHANTILLONNÉE — la harpe celtique et la flûte à bec de nos banques
// CC0, jouées note par note depuis la même partition. Les mêmes gestes que dans
// « Feu de camp » : la harpe résonne et s'étouffe, la flûte se joue liée et ornée.
const GRACE_FLUTE = 0.035;
function degreDiatonique(midi, sens, gamme) {
  let x = midi + sens;
  while (!gamme.has(((x % 12) + 12) % 12)) x += sens;
  return x;
}
export function pisteEchantillonnee(m, id, { N, croche }) {
  const partie = m.parties[id];
  const ins = INSTRUMENTS[partie.instrument];
  const p = nouvellePiste(N);
  const poser = (t0, son, volume, pan) => {
    const i0 = Math.round(t0 * SR);
    const gG = volume * Math.min(1, 1 - pan); const gD = volume * Math.min(1, 1 + pan);
    for (let n = 0; n < son.G.length; n += 1) {
      const k = (((i0 + n) % N) + N) % N;
      p.G[k] += son.G[n] * gG; p.D[k] += son.D[n] * gD;
    }
  };
  // Un hasard reproductible, par piste : un souffle d'humain dans le placement.
  let graine = 1 + [...`${m.id}/${id}`].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 1e9, 7);
  const alea = () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };
  const NIVEAUX = { ppp: 0.35, pp: 0.5, p: 0.65, mp: 0.8, mf: 0.95, f: 1.1 };
  const pan = partie.pan ?? 0;
  const gamme = new Set(m.gamme);
  const voix = Array.isArray(partie.voix) ? partie.voix : [{ texte: partie.voix }];
  for (const v of voix) {
    const { evts } = lireVoix(v.texte, { mesure: m.mesure, nom: `${m.id}/${id}` });
    let nuance = 0.8;
    for (const e of evts) {
      if (e.marque === 'nuance') { nuance = NIVEAUX[e.valeur]; continue; }
      if (e.marque) continue;
      if (!e.notes.length) continue;
      const t0 = e.t * croche + (alea() - 0.5) * 0.012;
      const duree = e.d * croche;
      if (ins.echantillon === 'harpe') {
        // Une harpe laisse sonner : la note vit au moins deux secondes et demie,
        // plus si la partition la tient. Un accord s'égrène, du grave à l'aigu.
        e.notes.slice().sort((a, b) => a - b).forEach((midi, k) => {
          poser(t0 + k * 0.03, note('harpe', midi, Math.max(2.5, duree), { relache: 0.8 }), 0.2 * nuance, pan);
        });
      } else {
        // La flûte : 'c' (un coup de doigt au-dessus avant la note) ou 'r' (la note
        // tournée autour d'elle-même), tels que la partition les écrit.
        const orn = e.ornement || null;
        const midi = e.notes[0];
        const parcours = orn === 'c' ? [[0, degreDiatonique(midi, 1, gamme)], [GRACE_FLUTE, midi]]
          : orn === 'r' ? [[0, midi], [0.07, degreDiatonique(midi, 1, gamme)], [0.1, midi], [0.16, degreDiatonique(midi, -1, gamme)], [0.19, midi]]
            : [[0, midi]];
        const avance = orn === 'c' ? GRACE_FLUTE : 0;
        const tenue = duree * 0.94;
        parcours.forEach(([ti, h], k) => {
          const suivante = parcours[k + 1];
          const fin = suivante ? suivante[0] : tenue;
          poser(t0 - avance + ti, note('flute', h, fin - ti, {
            relache: suivante ? 0.008 : 0.12, depuis: k ? 0.25 + ti : 0, entree: k ? 0.008 : 0,
          }), 0.1 * nuance, pan);
        });
      }
    }
  }
  return p;
}

// LE FEU ET LES GRILLONS — repris de « Feu de camp », réglés par morceau.
// Le souffle coupé sous 100 Hz (trois étages), fondu sur sa propre jointure ;
// des crépitements tirés au hasard ; un grillon ACCORDÉ sur la tonalité, qui
// chante sur la grille des croches et se tait quand la mélodie chante.
export function pisteFeu(m, { N }, { crepitements = 3.2, graine: g0 = 1 } = {}) {
  let graine = 20261210 + g0 * 7919;
  const alea = () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };
  const p = nouvellePiste(N);
  const poser = (i, g, d) => { const k = ((i % N) + N) % N; p.G[k] += g; p.D[k] += d; };
  const FONDU = Math.round(0.5 * SR);
  let brun = 0; let bas = 0;
  const etages = [0, 0, 0].map(() => ({ y: 0, x: 0 }));
  for (let n = 0; n < N + FONDU; n += 1) {
    brun = 0.996 * brun + 0.04 * (alea() * 2 - 1);
    bas = 0.9 * bas + 0.1 * brun;
    let hp = bas;
    for (const e of etages) { e.y = 0.985 * (e.y + hp - e.x); e.x = hp; hp = e.y; }
    const respire = 0.8 + 0.2 * Math.sin(2 * Math.PI * n / (SR * 7.3)) * Math.sin(2 * Math.PI * n / (SR * 11.9));
    const monte = n < FONDU ? Math.sin((n / FONDU) * Math.PI / 2) : 1;
    const descend = n >= N ? Math.cos(((n - N) / FONDU) * Math.PI / 2) : 1;
    const v = hp * 0.9 * respire * monte * descend;
    poser(n, v, v);
  }
  let t = 0;
  const S = N / SR;
  while (t < S) {
    t += -Math.log(1 - alea()) / crepitements;
    if (t >= S) break;
    const gros = alea() < 0.08;
    const long = Math.round((gros ? 0.012 : 0.003 + alea() * 0.005) * SR);
    const force = (gros ? 0.22 : 0.05 + alea() * 0.09);
    const pan = alea() * 1.2 - 0.6;
    const gG = force * Math.cos((pan + 1) * Math.PI / 4); const gD = force * Math.sin((pan + 1) * Math.PI / 4);
    let prec = 0;
    for (let n = 0; n < long; n += 1) {
      const b = alea() * 2 - 1;
      const aigu = gros ? b : b - prec;
      prec = b;
      const env = Math.exp(-n / (long / 4));
      poser(Math.round(t * SR) + n, aigu * env * gG, aigu * env * gD);
    }
  }
  return p;
}

// Les instants où le grillon chante : toutes les `periode` croches à partir de
// `depart`, sauf quand une mélodie joue (mesures de `silences`).
export function instantsDuGrillon(m, { croche }) {
  const g = m.grillon;
  if (!g) return [];
  const total = m.mesure * m.mesures;
  if (total % g.periode) throw new Error(`${m.id} : la période du grillon ne divise pas la boucle`);
  const silences = new Set(m.mesuresDeMelodie || []);
  const r = [];
  for (let c = g.depart; c < total; c += g.periode) {
    if (!silences.has(Math.floor(c / m.mesure))) r.push(c * croche);
  }
  return r;
}

export function pisteGrillon(m, cadre) {
  const { N } = cadre;
  const p = nouvellePiste(N);
  const g = m.grillon;
  if (!g) return p;
  const f = 440 * 2 ** ((g.midi - 69) / 12);
  let graine = 4242;
  const alea = () => { graine = (graine * 1664525 + 1013904223) % 4294967296; return graine / 4294967296; };
  for (const t of instantsDuGrillon(m, cadre)) {
    const force = 0.8 + 0.2 * alea();
    for (let k = 0; k < 4; k += 1) {
      const i0 = Math.round((t + k * 0.032) * SR);
      const long = Math.round(0.018 * SR);
      for (let n = 0; n < long; n += 1) {
        const x = n / long;
        const env = Math.sin(Math.PI * x) ** 2 * (k === 3 ? 0.7 : 1);
        const s = Math.sin(2 * Math.PI * f * (1 - 0.004 * x) * n / SR) * env * 0.012 * force;
        const kk = ((i0 + n) % N + N) % N;
        p.G[kk] += s * (1 - g.pan) / 2; p.D[kk] += s * (1 + g.pan) / 2;
      }
    }
  }
  return p;
}

// ============================================================================
// LE MIXAGE
// ============================================================================
export function niveau(p) {
  let e = 0;
  for (let n = 0; n < p.G.length; n += 1) { const x = (p.G[n] + p.D[n]) / 2; e += x * x; }
  return 10 * Math.log10(e / p.G.length + 1e-20);
}

// Une salle de Schroeder, rendue en cercle : deux passages, on garde le second.
function salle(entree, decalage) {
  const N = entree.length;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((l) => ({ b: new Float32Array(l + decalage), i: 0, f: 0 }));
  const alls = [556, 441, 341, 225].map((l) => ({ b: new Float32Array(l + decalage), i: 0 }));
  const sortie = new Float32Array(N);
  for (let passe = 0; passe < 2; passe += 1) {
    for (let n = 0; n < N; n += 1) {
      const x = entree[n] * 0.015;
      let s = 0;
      for (const c of combs) {
        const y = c.b[c.i];
        c.f = y * 0.65 + c.f * 0.35;
        c.b[c.i] = x + c.f * 0.8;
        c.i = (c.i + 1) % c.b.length;
        s += y;
      }
      for (const a of alls) {
        const y = a.b[a.i];
        a.b[a.i] = s + y * 0.5;
        a.i = (a.i + 1) % a.b.length;
        s = y - s * 0.5;
      }
      if (passe === 1) sortie[n] = s;
    }
  }
  return sortie;
}

// Un passe-haut de Butterworth du second ordre, deux passages en cercle.
function coupeBas(x, fc) {
  const N = x.length;
  const w = 2 * Math.PI * fc / SR; const al = Math.sin(w) / Math.SQRT2; const cw = Math.cos(w);
  const a0 = 1 + al;
  const b0 = (1 + cw) / 2 / a0; const b1 = -(1 + cw) / a0; const b2 = b0;
  const a1 = -2 * cw / a0; const a2 = (1 - al) / a0;
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  const y = new Float32Array(N);
  for (let passe = 0; passe < 2; passe += 1) {
    for (let n = 0; n < N; n += 1) {
      const v = b0 * x[n] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[n]; y2 = y1; y1 = v;
      if (passe === 1) y[n] = v;
    }
  }
  x.set(y);
}

// LE LIMITEUR DE MASTERING — doux, en cercle. Une musique lente et clairsemée
// (« Le Conte ») a des crêtes isolées — un crescendo d'alto, une note de harpe —
// qui empêchaient de la monter au volume perçu des autres : calée sur sa crête,
// elle sortait à −23 LUFS quand la cible est −18. Le limiteur ne touche qu'à
// ces crêtes : il ANTICIPE (cinq millièmes : le gain descend avant que la crête
// arrive, jamais de coupure nette), se relâche lentement (cent cinquante
// millièmes : pas de pompage audible), et agit sur les DEUX canaux d'un même
// gain, pour que l'image stéréo ne bouge pas.
export function limiter(G, D, plafond) {
  const N = G.length;
  const ANTICIPE = Math.round(0.005 * SR);
  const relache = Math.exp(-1 / (0.15 * SR));
  const besoin = new Float32Array(N);
  for (let n = 0; n < N; n += 1) {
    const x = Math.max(Math.abs(G[n]), Math.abs(D[n]));
    besoin[n] = x > plafond ? plafond / x : 1;
  }
  // Le minimum sur la fenêtre d'anticipation, en cercle (file monotone).
  const fenetre = new Float32Array(N);
  const file = [];
  for (let k = -ANTICIPE; k < N; k += 1) {
    const j = k + ANTICIPE;
    const v = besoin[((j % N) + N) % N];
    while (file.length && file[file.length - 1].v >= v) file.pop();
    file.push({ j, v });
    while (file[0].j < k) file.shift();
    if (k >= 0) fenetre[k] = file[0].v;
  }
  // Descente immédiate, remontée lente ; deux tours pour que l'état traverse
  // la jointure de la boucle.
  let g = 1;
  const gain = new Float32Array(N);
  for (let passe = 0; passe < 2; passe += 1) {
    for (let n = 0; n < N; n += 1) {
      g = fenetre[n] < g ? fenetre[n] : fenetre[n] + (g - fenetre[n]) * relache;
      if (passe === 1) gain[n] = g;
    }
  }
  let touche = 0;
  for (let n = 0; n < N; n += 1) { G[n] *= gain[n]; D[n] *= gain[n]; if (gain[n] < 0.999) touche += 1; }
  return touche / N;
}

// LA MARCHE AU RACCORD : l'écart entre le dernier échantillon de la boucle et le
// premier, rapporté au pas moyen du signal. Un raccord sans couture se fond dans
// le pas ordinaire (rapport proche de 1) ; une couture sort du lot.
export function raccord(G, D) {
  const N = G.length;
  let pas = 0;
  for (let n = 1; n < N; n += 1) pas += Math.abs(G[n] - G[n - 1]) + Math.abs(D[n] - D[n - 1]);
  pas /= 2 * (N - 1);
  const saut = (Math.abs(G[0] - G[N - 1]) + Math.abs(D[0] - D[N - 1])) / 2;
  return saut / (pas + 1e-12);
}

function ecrireWav(fichier, G, D, gain, debut, longueur, flottant = false) {
  const N = G.length;
  const oct = flottant ? 4 : 2;
  const buf = Buffer.alloc(44 + longueur * 2 * oct);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + longueur * 2 * oct, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(flottant ? 3 : 1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2 * oct, 28); buf.writeUInt16LE(2 * oct, 32); buf.writeUInt16LE(8 * oct, 34);
  buf.write('data', 36); buf.writeUInt32LE(longueur * 2 * oct, 40);
  for (let k = 0; k < longueur; k += 1) {
    const n = (((debut + k) % N) + N) % N;
    if (flottant) {
      buf.writeFloatLE(G[n] * gain, 44 + k * 8); buf.writeFloatLE(D[n] * gain, 48 + k * 8);
    } else {
      buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(G[n] * gain * 32767))), 44 + k * 4);
      buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(D[n] * gain * 32767))), 46 + k * 4);
    }
  }
  fs.writeFileSync(fichier, buf);
}

// LE VOLUME PERÇU, mesuré comme le fait la radio (EBU R128, LUFS intégrés) :
// toutes les musiques du jeu sortent à la même force, et passer de l'une à
// l'autre ne fait pas sursauter le plateau.
export function mesureR128(fichier) {
  // ffmpeg écrit la mesure sur sa sortie d'erreur, même quand tout va bien.
  const r = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${fichier}" -af ebur128=peak=true -f null - 2>&1`]).toString();
  const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(r.slice(r.lastIndexOf('Summary')))?.[1]);
  const pic = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(r.slice(r.lastIndexOf('Summary')))?.[1]);
  return { I, pic };
}

// LE RENDU COMPLET D'UN MORCEAU.
export function rendreMorceau(m, { sortie, apercu = null, journal = console.log } = {}) {
  const cadre = dureeDe(m);
  const { N } = cadre;
  const pistes = {};
  for (const [id, partie] of Object.entries(m.parties)) {
    const ins = INSTRUMENTS[partie.instrument];
    journal(`  ${m.id} : ${id}${ins.echantillon ? ' (échantillons CC0)' : ' (MuseScore · Muse Sounds)'}`);
    pistes[id] = ins.echantillon ? pisteEchantillonnee(m, id, cadre) : pisteMuseScore(m, id, cadre);
  }
  if (m.feu) pistes.feu = pisteFeu(m, cadre, m.feu);
  if (m.grillon) pistes.grillon = pisteGrillon(m, cadre);

  const reference = niveau(pistes[m.reference]);
  const G = new Float32Array(N); const D = new Float32Array(N);
  const envoiG = new Float32Array(N); const envoiD = new Float32Array(N);
  const niveaux = {};
  for (const [id, p] of Object.entries(pistes)) {
    const reglage = m.mixage[id];
    if (!reglage) throw new Error(`${m.id} : la piste « ${id} » n'a pas de réglage de mixage`);
    niveaux[id] = niveau(p);
    const g = 10 ** ((reference + reglage.ecart - niveaux[id]) / 20);
    for (let n = 0; n < N; n += 1) {
      G[n] += p.G[n] * g; D[n] += p.D[n] * g;
      envoiG[n] += p.G[n] * g * reglage.salle; envoiD[n] += p.D[n] * g * reglage.salle;
    }
  }
  // LA CLAIRIÈRE : une salle légère. Les Muse Sounds portent déjà la leur ; la
  // nôtre fond surtout la harpe et la flûte, prises de près, dans le même lieu.
  const rG = salle(envoiG, 0); const rD = salle(envoiD, 23);
  const HUMIDE = m.humide ?? 0.45;
  for (let n = 0; n < N; n += 1) { G[n] += rG[n] * HUMIDE; D[n] += rD[n] * HUMIDE; }
  coupeBas(G, 40); coupeBas(D, 40);

  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), `${m.id}-`));
  // LE NIVEAU — gain, limiteur, mesure, en boucle jusqu'à la cible.
  //
  // Le limiteur rabat ce qui dépasserait −2 dBFS. Mesuré : à −1,5, l'encodeur
  // MP3 faisait remonter la vraie crête de « Le Conte » à −0,9 dBFS (l'encodage
  // crée des dépassements ENTRE les échantillons) ; un dB de marge les absorbe.
  // Mais rabattre des crêtes ôte un peu de volume perçu : un seul passage
  // laissait « Le Conte » à −18,9 LUFS. Le gain se corrige donc sur le signal
  // AVANT limiteur, puis le limiteur repasse — trois tours suffisent à tenir la
  // cible au dixième.
  const PLAFOND = 10 ** (-2 / 20);
  const G0 = Float32Array.from(G); const D0 = Float32Array.from(D);
  const mesureWav = path.join(dossier, 'mesure.wav');
  let gainTotal = 1; let limite = 0;
  for (let tour = 0; tour < 4; tour += 1) {
    for (let n = 0; n < N; n += 1) { G[n] = G0[n] * gainTotal; D[n] = D0[n] * gainTotal; }
    limite = limiter(G, D, PLAFOND);
    ecrireWav(mesureWav, G, D, 1, 0, N, true);
    const ecart = CIBLE_LUFS - mesureR128(mesureWav).I;
    if (Math.abs(ecart) <= 0.05) break;
    gainTotal *= 10 ** (ecart / 20);
  }
  // PUIS LE FICHIER ENCODÉ, REMESURÉ : l'encodeur et les deux marges ôtent un
  // demi-décibel, le même pour les cinq morceaux (mesuré : −18,5 partout). On le
  // rend, et le limiteur repasse sur le signal corrigé.
  const boucle = path.join(dossier, 'boucle.wav');
  fs.mkdirSync(path.dirname(sortie), { recursive: true });
  const g = 1;
  for (let passe = 0; passe < 3; passe += 1) {
    ecrireWav(boucle, G, D, g, -MARGE * SR, N + 2 * MARGE * SR);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', boucle, '-codec:a', 'libmp3lame', '-b:a', '112k', sortie]);
    const ecart = CIBLE_LUFS - mesureR128(sortie).I;
    if (Math.abs(ecart) <= 0.1) break;
    gainTotal *= 10 ** (ecart / 20);
    for (let n = 0; n < N; n += 1) { G[n] = G0[n] * gainTotal; D[n] = D0[n] * gainTotal; }
    limite = limiter(G, D, PLAFOND);
  }
  if (apercu) {
    const a = path.join(dossier, 'apercu.wav');
    ecrireWav(a, G, D, g, 0, 2 * N);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', a, '-codec:a', 'libmp3lame', '-b:a', '192k', apercu]);
  }
  const mesure = mesureR128(sortie);
  fs.rmSync(dossier, { recursive: true });
  return { secondes: cadre.secondes, niveaux, limite, gain: gainTotal, lufs: mesure.I, pic: mesure.pic, raccord: raccord(G, D), G, D };
}

// LA PARTITION À LIRE : une boucle, entre barres de reprise, en PDF et en .mscz.
export function exporterPartition(m, dossier) {
  fs.mkdirSync(dossier, { recursive: true });
  const xml = versMusicXml(m, { cycles: 1, reprise: true, titre: `${m.titre} — Le Cercle du feu` });
  const source = path.join(dossier, `${m.id}.musicxml`);
  fs.writeFileSync(source, xml);
  return source;
}
