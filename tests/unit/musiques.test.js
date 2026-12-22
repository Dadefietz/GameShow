// LES SIX MUSIQUES DU CERCLE — LE CATALOGUE, LES FICHIERS, LES PARTITIONS ET LE
// LECTEUR (10/12, épuré le 14/12 : un choix, une musique en boucle).
//
// « On va développer 5 nouvelles musiques pour le jeu […] 5 musiques différentes
// qui peuvent tourner en boucle sans fin. » Ce qui se garde ici :
//   — chaque boucle a la durée que sa PARTITION produit, à l'échantillon près, et
//     le lecteur la boucle aux mêmes instants (sinon : un hoquet par tour) ;
//   — chaque fichier existe, pèse raisonnablement, et dure la boucle plus ses
//     deux marges ;
//   — chaque raccord est sans couture et chaque morceau sort au même volume perçu
//     (mesures du rendu, `design/audio/partitions/rapport.json`) ;
//   — les partitions s'écrivent sans faute (mesures pleines, barres justes), dans
//     la tessiture des instruments ;
//   — elles restent CALMES (seconde écriture, 21/12 : « elles sont entêtantes.
//     L'intent c'est chill et non aigu. Reposant. Donc plus de flûte, ni de
//     notes trop aiguës ») : rien au-dessus du ré 5, ni flûte, ni célesta, ni
//     grillon, et une mélodie qui se tait au moins une mesure sur trois ;
//   — le serveur n'admet que les morceaux du catalogue ;
//   — le lecteur joue la musique choisie, en boucle, et un clic plus récent
//     l'emporte.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { MORCEAUX, MARGE_S, morceauVoulu, lecteurDeMusique } from '../../src/client/shared/musique.js';
import { MORCEAUX_DE_MUSIQUE, morceauAdmis, MORCEAU_PAR_DEFAUT } from '../../src/server/musiques.js';
import { MORCEAUX as PARTITIONS } from '../../design/audio/musiques.mjs';
import { dureeDe, MARGE } from '../../design/audio/atelier.mjs';
import { versMusicXml, lireVoix, INSTRUMENTS } from '../../design/audio/partition.mjs';
import * as feuDeCamp from '../../design/audio/feu-de-camp.mjs';
import { banquesPresentes, chargerBanque, plusProche } from '../../design/audio/echantillonneur.mjs';

const RAPPORT = JSON.parse(fs.readFileSync(path.resolve('design/audio/partitions/rapport.json'), 'utf8'));

// La durée d'un MP3, lue dans l'en-tête que l'encodeur écrit (« Info » ou
// « Xing ») : le nombre de trames, de 1 152 échantillons chacune.
function dureeMp3(octets) {
  const tete = octets.subarray(0, 8192);
  const ou = Math.max(tete.indexOf('Info'), tete.indexOf('Xing'));
  expect(ou, 'l’en-tête de durée manque').toBeGreaterThan(0);
  expect(tete.readUInt32BE(ou + 4) & 1, 'l’en-tête ne donne pas le nombre de trames').toBe(1);
  return (tete.readUInt32BE(ou + 8) * 1152) / 44100;
}

describe('le catalogue', () => {
  it('six morceaux : les cinq nouveaux et « Feu de camp », chacun une seule fois', () => {
    expect(MORCEAUX.map((m) => m.id)).toEqual(['clairiere', 'sentier', 'braises', 'conte', 'etoiles', 'feu-de-camp']);
    expect(new Set(MORCEAUX.map((m) => m.titre)).size).toBe(6);
  });

  it('la durée de chaque boucle est celle que la partition produit, à l’échantillon près', () => {
    // LE DÉFAUT GARDÉ : une boucle déclarée 137,14 s quand la partition en fait
    // 137,142857… — le lecteur couperait 126 échantillons à chaque tour, un
    // hoquet toutes les deux minutes et quart.
    for (const p of PARTITIONS) {
      const m = MORCEAUX.find((x) => x.id === p.id);
      expect(m, `${p.id} : composé mais absent du catalogue`).toBeTruthy();
      expect(m.echantillons, `${p.id} : la boucle du lecteur n'est pas celle de la partition`).toBe(dureeDe(p).N);
    }
    expect(MORCEAUX.find((m) => m.id === 'feu-de-camp').echantillons).toBe(feuDeCamp.MESURE * feuDeCamp.MESURES * 44100);
    expect(MARGE_S, 'le lecteur ne saute pas la même marge que les fichiers en portent').toBe(MARGE);
    expect(MARGE_S).toBe(feuDeCamp.MARGE);
  });

  it('chaque fichier existe, pèse moins de 3 Mo, et dure la boucle plus ses deux marges', () => {
    for (const m of MORCEAUX) {
      const fichier = path.resolve('src/public', m.fichier.replace(/^\//, ''));
      expect(fs.existsSync(fichier), `${fichier} manque : le stream serait muet, sans le dire`).toBe(true);
      const octets = fs.readFileSync(fichier);
      expect(octets.length, `${m.id} : plus de 3 Mo pèseraient sur chaque stream`).toBeLessThan(3 * 1024 * 1024);
      const duree = dureeMp3(octets);
      expect(duree, `${m.id} dure ${duree.toFixed(2)} s`).toBeGreaterThan(m.boucle + 2 * MARGE_S - 0.1);
      expect(duree).toBeLessThan(m.boucle + 2 * MARGE_S + 0.1);
    }
  });

  it('chaque raccord est sans couture, et tous sortent au même volume perçu', () => {
    // Le raccord : le saut entre la dernière et la première valeur de la boucle,
    // rapporté au pas moyen du signal. Une couture le ferait bondir bien au-delà.
    // Le volume : −18 LUFS, celui de « Feu de camp » — passer d'un morceau à
    // l'autre ne fait pas sursauter le plateau.
    for (const p of PARTITIONS) {
      const r = RAPPORT[p.id];
      expect(r, `${p.id} : jamais rendu (node design/audio/musiques.mjs ${p.id})`).toBeTruthy();
      expect(Math.abs(r.secondes - dureeDe(p).secondes), `${p.id} : le rapport ne décrit pas la partition actuelle`).toBeLessThan(1e-6);
      expect(r.raccord, `${p.id} : une couture au raccord de la boucle`).toBeLessThan(3);
      expect(Math.abs(r.lufs - -18), `${p.id} sort à ${r.lufs} LUFS`).toBeLessThanOrEqual(0.5);
      expect(r.pic, `${p.id} : une crête à ${r.pic} dBFS`).toBeLessThanOrEqual(-1);
      // Le limiteur rabat des crêtes, il ne comprime pas la musique.
      expect(r.limiteur, `${p.id} : le limiteur agit ${(100 * r.limiteur).toFixed(1)} % du temps`).toBeLessThan(0.1);
    }
  });

  it('un réglage sans musique, ou avec une musique inconnue, joue la première', () => {
    expect(morceauVoulu({ active: true, volume: 50 })).toBe('clairiere');
    expect(morceauVoulu({ morceau: 'inconnu' })).toBe('clairiere');
    expect(morceauVoulu({ morceau: 'conte' })).toBe('conte');
  });
});

describe('le serveur', () => {
  it('connaît exactement les morceaux du catalogue', () => {
    expect(MORCEAUX_DE_MUSIQUE).toEqual(MORCEAUX.map((m) => m.id));
    expect(MORCEAU_PAR_DEFAUT).toBe(MORCEAUX[0].id);
  });
  it('n’admet que ceux-là', () => {
    for (const m of MORCEAUX) expect(morceauAdmis(m.id)).toBe(true);
    for (const x of ['suite', '', 'Feu de camp', '../etc/passwd', 'constructor', '__proto__']) expect(morceauAdmis(x), x).toBe(false);
  });
});

// Les tessitures, en hauteur RÉELLE (MIDI) : ce qu'un pupitre joue sans forcer.
const TESSITURES = {
  violon: [55, 93], violons: [55, 93], alto: [48, 81], altos: [48, 79], violoncelle: [36, 76],
  violoncelles: [36, 72], contrebasses: [28, 55], celesta: [60, 108], piano: [21, 108], harpe: [36, 92], flute: [72, 96],
};

// LES VOIX QUI CHANTENT, morceau par morceau — tenues ICI, indépendamment de ce
// que chaque morceau déclare. `[partie, voix]` : la main droite du piano est sa
// première voix.
const MELODIES = {
  clairiere: [['violoncelle']],
  braises: [['violoncelle']],
  sentier: [['piano', 0]],
  conte: [['alto']],
  etoiles: [['piano', 0]],
};
const texteDe = (p, k = 0) => (Array.isArray(p.voix) ? p.voix[k].texte : p.voix);
function mesuresChantees(m) {
  const r = new Set();
  for (const [id, k] of MELODIES[m.id]) {
    for (const e of lireVoix(texteDe(m.parties[id], k), { mesure: m.mesure }).evts) {
      if (e.marque || !e.notes.length) continue;
      for (let x = Math.floor(e.t / m.mesure); x < Math.ceil((e.t + e.d) / m.mesure); x += 1) r.add(x);
    }
  }
  return r;
}

// LE PLAFOND : le ré 5. Au-dessus, la musique passe devant la voix de
// l'animateur et fatigue l'oreille au bout d'une heure de jeu.
const PLAFOND = 74;

describe('les partitions', () => {
  for (const m of PARTITIONS) {
    describe(m.titre, () => {
      it('s’écrit sans faute : chaque voix fait exactement la forme, et la partition se génère', () => {
        // `versMusicXml` refuse une voix trop courte, trop longue, une barre mal
        // placée ou une liaison jamais refermée.
        expect(() => versMusicXml(m, { cycles: 1, reprise: true })).not.toThrow();
        expect(() => versMusicXml(m, { cycles: 3 })).not.toThrow();
      });

      it('chaque instrument reste dans sa tessiture', () => {
        for (const [id, p] of Object.entries(m.parties)) {
          const [lo, hi] = TESSITURES[p.instrument];
          const voix = Array.isArray(p.voix) ? p.voix : [{ texte: p.voix }];
          for (const v of voix) {
            for (const e of lireVoix(v.texte, { mesure: m.mesure }).evts) {
              for (const h of e.notes || []) {
                expect(h, `${m.id}/${id} : ${h} sous la tessiture (${lo})`).toBeGreaterThanOrEqual(lo);
                expect(h, `${m.id}/${id} : ${h} au-dessus de la tessiture (${hi})`).toBeLessThanOrEqual(hi);
              }
            }
          }
        }
      });

      it('reste calme : rien au-dessus du ré 5, ni flûte, ni célesta, ni grillon', () => {
        expect(m.grillon, `${m.id} : le grillon chante dans l'aigu`).toBeFalsy();
        for (const [id, p] of Object.entries(m.parties)) {
          expect(['flute', 'celesta'], `${m.id}/${id} : un instrument aigu`).not.toContain(p.instrument);
          const voix = Array.isArray(p.voix) ? p.voix : [{ texte: p.voix }];
          for (const v of voix) {
            for (const e of lireVoix(v.texte, { mesure: m.mesure }).evts) {
              for (const h of e.notes || []) expect(h, `${m.id}/${id} : ${h}, au-dessus du ré 5`).toBeLessThanOrEqual(PLAFOND);
            }
          }
        }
      });

      it('respire : la mélodie se tait au moins une mesure sur trois — rien qui entête', () => {
        const chantees = mesuresChantees(m).size;
        expect(chantees, 'aucune mélodie : le contrôle ne garderait rien').toBeGreaterThan(0);
        expect(chantees / m.mesures).toBeLessThanOrEqual(2 / 3);
      });
    });
  }

  // Le décodage des 55 prises (95 Mo par ffmpeg) dépasse les cinq secondes par
  // défaut — voir le même délai dans `musique.test.js`.
  it.skipIf(!banquesPresentes())('la harpe enregistrée a un échantillon à moins de deux demi-tons de chaque note', { timeout: 60_000 }, () => {
    for (const m of PARTITIONS) {
      for (const [id, p] of Object.entries(m.parties)) {
        const banque = INSTRUMENTS[p.instrument].echantillon;
        if (!banque) continue;
        const b = chargerBanque(banque);
        for (const e of lireVoix(texteDe(p), { mesure: m.mesure }).evts) {
          for (const h of e.notes || []) {
            expect(Math.abs(plusProche(b, h).midi - h), `${m.id}/${id} ${h}`).toBeLessThanOrEqual(2.1);
          }
        }
      }
    }
  });
});

// ============================================================================
// LE LECTEUR — un faux moteur audio dont on tient l'horloge
// ============================================================================
function fauxMoteur() {
  const sources = [];
  let minuterie = null;
  const ctx = {
    state: 'running', currentTime: 0, destination: {},
    createGain() { return { gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime(v) { this.value = v; } }, connect() {}, disconnect() {} }; },
    createBufferSource() {
      const s = { buffer: null, loop: false, connect() {}, start(_, depuis) { s.depart = ctx.currentTime; s.depuis = depuis; s.joue = true; }, stop() { s.joue = false; } };
      sources.push(s);
      return s;
    },
    decodeAudioData(octets, ok) { ok({ fichier: octets.fichier }); },
    resume() { return Promise.resolve(); },
    close() { return Promise.resolve(); },
  };
  class Contexte { constructor() { return ctx; } }
  const fenetre = {
    AudioContext: Contexte,
    document: { addEventListener() {}, removeEventListener() {} },
    fetch: (url) => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve({ fichier: url }) }),
    setInterval: (f) => { minuterie = f; return 1; },
    clearInterval: () => { minuterie = null; },
    setTimeout: (f) => f(),
  };
  const attendre = () => new Promise((r) => setTimeout(r, 0));
  return { ctx, sources, fenetre, tic: () => minuterie?.(), attendre };
}
const jouees = (sources) => sources.filter((s) => s.joue).map((s) => s.buffer.fichier);

describe('le lecteur du stream', () => {
  it('la musique choisie démarre, boucle sur sa durée exacte, et ne change jamais seule', async () => {
    const { ctx, sources, fenetre, attendre } = fauxMoteur();
    const sonnes = [];
    const l = lecteurDeMusique(fenetre, () => {}, () => {}, (id) => sonnes.push(id));
    l.regler({ active: true, volume: 50, morceau: 'conte' });
    await attendre(); await attendre();
    const conte = MORCEAUX.find((m) => m.id === 'conte');
    expect(sonnes).toEqual(['conte']);
    expect(sources[0].loop).toBe(true);
    expect(sources[0].loopStart).toBe(MARGE_S);
    expect(sources[0].loopEnd).toBeCloseTo(MARGE_S + conte.boucle, 9);
    expect(sources[0].depuis).toBe(MARGE_S);
    // Le temps passe, le volume bouge : la même musique, sans redémarrer.
    ctx.currentTime = 10 * conte.boucle;
    l.regler({ active: true, volume: 70, morceau: 'conte' });
    await attendre(); await attendre();
    expect(sonnes).toEqual(['conte']);
    expect(sources).toHaveLength(1);
    l.arreter();
  });

  it('l’animateur choisit une autre musique : elle remplace la précédente, en fondu', async () => {
    const { sources, fenetre, attendre } = fauxMoteur();
    const sonnes = [];
    const l = lecteurDeMusique(fenetre, () => {}, () => {}, (id) => sonnes.push(id));
    l.regler({ active: true, volume: 50, morceau: 'clairiere' });
    await attendre(); await attendre();
    l.regler({ active: true, volume: 50, morceau: 'braises' });
    await attendre(); await attendre();
    expect(sonnes).toEqual(['clairiere', 'braises']);
    expect(jouees(sources), 'la précédente ne s’est pas tue').toEqual(['/audio/braises.mp3']);
    l.arreter();
  });

  it('deux clics de suite : seul le second morceau part', async () => {
    const { fenetre, sources, attendre } = fauxMoteur();
    const sonnes = [];
    const l = lecteurDeMusique(fenetre, () => {}, () => {}, (id) => sonnes.push(id));
    l.regler({ active: true, volume: 50, morceau: 'braises' });
    l.regler({ active: true, volume: 50, morceau: 'etoiles' });
    await attendre(); await attendre(); await attendre();
    expect(sonnes).toEqual(['etoiles']);
    expect(jouees(sources)).toEqual(['/audio/etoiles.mp3']);
    l.arreter();
  });
});
