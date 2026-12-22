// LA MUSIQUE D'AMBIANCE DU STREAM — « Feu de camp » (30/09), puis les cinq
// musiques du Cercle (10/12).
//
// « Pour le jeu, dans l'ambiance, j'aimerais un petit fond sonore en mode petite
// musique de camp […] une boucle de 2 min. » Puis : « On va développer 5
// nouvelles musiques pour le jeu […] 5 musiques différentes qui peuvent tourner
// en boucle sans fin. » Les compositions et leur rendu vivent dans
// `design/audio/` (partitions MusicXML jouées par MuseScore et ses Muse Sounds,
// voir `design/audio/musiques.mjs`) ; ce module ne fait que les JOUER.
//
// ELLE NE JOUE QUE SUR LE STREAM. C'est lui que la salle et les spectateurs
// entendent ; la jouer aussi sur quinze téléphones posés dans la même pièce, avec
// quinze décalages, ferait un écho ingérable. La console la RÈGLE, elle ne la
// joue pas : marche, volume, et quel morceau — choisi dans une liste, en boucle
// sans fin, jusqu'à ce qu'il en choisisse un autre.
//
// ============================================================================
// POURQUOI LE WEB AUDIO, ET PAS UNE BALISE <audio loop>
// ============================================================================
//
// Une balise <audio> qui boucle un MP3 laisse un blanc à chaque tour : l'encodeur
// ajoute du silence en tête et en queue, et le lecteur le rejoue. Toutes les deux
// minutes, la veillée s'interromprait d'un hoquet. Le Web Audio boucle à
// l'échantillon près entre deux instants choisis : ici de 1 s à 1 s + la boucle,
// dans un fichier qui porte UNE SECONDE DE MARGE de part et d'autre (la fin de la
// boucle avant, son début après). Le signal y est périodique : n'importe quelle
// fenêtre de la longueur de la boucle s'y raccorde, même si le décodeur décale
// tout de quelques millièmes.
//
// LE NAVIGATEUR RETIENT LE SON SANS GESTE DE L'UTILISATEUR. Dans OBS, la source
// navigateur a le droit de jouer d'office. Dans un onglet ordinaire, la musique
// attend le premier clic ou la première touche sur la page — on ne force rien,
// et l'écran n'en dépend jamais.
export const MARGE_S = 1;       // design/audio — MARGE, la même pour tous

// LE CATALOGUE — le premier joue d'office. La durée de chaque boucle est donnée
// en ÉCHANTILLONS (44,1 kHz), telle que la partition la produit : une boucle de
// 137,142857… s ne s'écrit pas juste en secondes, et une boucle fausse d'une
// fraction d'échantillon dériverait à chaque tour. Les contrôles
// (`tests/unit/musiques.test.js`) la recalculent depuis les partitions.
export const MORCEAUX = [
  { id: 'clairiere', titre: 'La Clairière', echantillons: 5927040 },
  { id: 'sentier', titre: 'Le Sentier', echantillons: 6048000 },
  { id: 'braises', titre: 'Les Braises', echantillons: 6085800 },
  { id: 'conte', titre: 'Le Conte', echantillons: 5880000 },
  { id: 'etoiles', titre: 'Sous les étoiles', echantillons: 6048000 },
  { id: 'feu-de-camp', titre: 'Feu de camp', echantillons: 5292000 },
].map((m) => ({ ...m, fichier: `/audio/${m.id}.mp3`, boucle: m.echantillons / 44100 }));

export const morceauDe = (id) => MORCEAUX.find((m) => m.id === id) || null;

// Ce qui reste de l'API d'avant le catalogue : « Feu de camp », et sa boucle.
export const FICHIER_MUSIQUE = morceauDe('feu-de-camp').fichier;
export const BOUCLE_S = morceauDe('feu-de-camp').boucle;

// LE FONDU ENCHAÎNÉ quand l'animateur change de musique : la suivante entre
// pendant que la précédente s'efface, sans blanc ni coupure.
export const FONDU_CHOIX_S = 1.5;

// LE VOLUME DU CURSEUR N'EST PAS LE GAIN. L'oreille entend en logarithme : un
// curseur linéaire mettrait toute la plage utile dans son premier quart. Au carré,
// le milieu du curseur donne un quart du gain — la musique sous la voix, là où
// elle doit être — et le haut reste disponible pour une salle bruyante.
export function gainDuVolume(volume) {
  const v = Math.max(0, Math.min(100, Number(volume) || 0)) / 100;
  return v * v;
}

// Le morceau qu'un réglage demande : un identifiant connu, sinon le premier.
export function morceauVoulu(etat) {
  const m = etat?.morceau;
  return m && morceauDe(m) ? m : MORCEAUX[0].id;
}

// Le lecteur : un contexte, une source qui boucle par morceau, un gain par
// source pour les fondus, et un gain maître pour le volume. Rend
// `{ regler({ active, volume, morceau }), arreter() }`. Rien ne jette : une
// musique qui ne peut pas jouer se tait, l'écran continue.
// `quandMorceau(id)` dit à l'écran quel morceau sonne (les contrôles le lisent).
export function lecteurDeMusique(fenetre = window, quandPrete = () => {}, quandEtat = () => {}, quandMorceau = () => {}) {
  const C = fenetre.AudioContext || fenetre.webkitAudioContext;
  if (!C) return { regler() {}, arreter() {} };
  let ctx = null; let maitre = null;
  let voulu = { active: false, volume: 0, morceau: MORCEAUX[0].id };
  let arrete = false;
  let courante = null;          // { id, source, gain }
  let demande = 0;              // le numéro de la dernière demande de lecture
  const tampons = new Map();    // id → Promise<AudioBuffer>

  const cible = () => (voulu.active ? gainDuVolume(voulu.volume) : 0);
  // UN FONDU, JAMAIS UNE COUPURE : allumer, éteindre ou tourner le curseur glisse
  // en une seconde environ. Une coupure sèche claque dans les enceintes du plateau.
  //
  // RIEN NE JETTE, ET C'EST GARDÉ ICI. Le lecteur tourne dans un effet React :
  // une exception y démonte TOUT le stream. Un moteur audio incomplet — une vieille
  // source navigateur, un contexte bridé — ne doit coûter que la musique : la
  // première version appelait `cancelScheduledValues` sans filet, et un contexte
  // qui ne l'avait pas éteignait l'écran de révélation entier.
  const glisser = (param, valeur, constante) => {
    try {
      param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(valeur, ctx.currentTime, constante);
    } catch {
      try { param.value = valeur; } catch { /* le son se tait, l'écran continue */ }
    }
  };
  const appliquer = () => { if (ctx && maitre) glisser(maitre.gain, cible(), 0.35); };

  const reveil = () => {
    try { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch { /* idem */ }
  };
  const gestes = ['pointerdown', 'keydown'];

  // Un fichier, téléchargé et décodé UNE fois. Un échec s'oublie : la demande
  // suivante réessaie.
  const charger = (id) => {
    if (!tampons.has(id)) {
      const m = morceauDe(id);
      const p = Promise.resolve()
        .then(() => fenetre.fetch(m.fichier))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`musique ${r.status}`))))
        .then((octets) => new Promise((ok, ko) => ctx.decodeAudioData(octets, ok, ko)));
      p.catch(() => tampons.delete(id));
      tampons.set(id, p);
    }
    return tampons.get(id);
  };

  // JOUER UN MORCEAU — en fondu depuis celui qui sonne. Une demande plus récente
  // l'emporte : si l'animateur clique deux morceaux de suite, seul le second part.
  const jouer = (id, fondu) => {
    demande += 1;
    const n = demande;
    return charger(id).then((tampon) => {
      if (arrete || n !== demande || !ctx) return;
      const m = morceauDe(id);
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = tampon;
      source.loop = true;
      source.loopStart = MARGE_S;
      source.loopEnd = MARGE_S + m.boucle;
      gain.gain.value = fondu ? 0 : 1;
      source.connect(gain);
      gain.connect(maitre);
      source.start(0, MARGE_S);
      if (fondu) glisser(gain.gain, 1, fondu / 3);
      const ancienne = courante;
      if (ancienne) {
        glisser(ancienne.gain.gain, 0, fondu / 3 || 0.05);
        const t = fenetre.setTimeout ? fenetre.setTimeout.bind(fenetre) : setTimeout;
        t(() => { try { ancienne.source.stop(); ancienne.gain.disconnect(); } catch { /* déjà arrêtée */ } }, (fondu || 0.2) * 1000 + 500);
      }
      courante = { id, source, gain };
      reveil();
      appliquer();
      quandMorceau(id);
      quandPrete();
    }).catch(() => {});
  };

  const demarrer = () => {
    if (ctx || arrete) return Boolean(ctx);
    try {
      ctx = new C();
      // L'ÉTAT DU SON, dit à l'écran : « suspended » tant que le navigateur retient
      // la musique faute de geste, « running » quand elle sort vraiment. C'est ce
      // qui permet de comprendre un stream muet sans ouvrir la console du navigateur.
      quandEtat(ctx.state);
      ctx.onstatechange = () => quandEtat(ctx.state);
      maitre = ctx.createGain();
      maitre.gain.value = 0;
      maitre.connect(ctx.destination);
    } catch { ctx = null; maitre = null; return false; }
    gestes.forEach((g) => fenetre.document.addEventListener(g, reveil, true));
    return true;
  };

  return {
    regler(etat) {
      voulu = { active: !!etat?.active, volume: Number(etat?.volume) || 0, morceau: morceauVoulu(etat) };
      // Le fichier ne se charge qu'à la première demande de musique : un stream
      // dont l'animateur a coupé le son ne télécharge rien.
      if (voulu.active && demarrer() && courante?.id !== voulu.morceau) jouer(voulu.morceau, courante ? FONDU_CHOIX_S : 0);
      appliquer();
    },
    arreter() {
      arrete = true;
      gestes.forEach((g) => fenetre.document.removeEventListener(g, reveil, true));
      try { courante?.source?.stop(); } catch { /* déjà arrêtée */ }
      try { ctx?.close?.()?.catch?.(() => {}); } catch { /* déjà fermé */ }
    },
  };
}
