// Surface STUDIO — éditeur de questionnaires, hors antenne.
// Design : extraction Claude Design — E1 navigation, E2 grille de modules,
// E3 panneau d'édition, E4 questions et leurs quatre formulaires.
//
// Densité de saisie assumée, aucun effet : la seule animation du studio est le
// chatoiement des squelettes de chargement. Les banques restent la source de
// vérité du jeu — ce qu'on enregistre ici est ce que le moteur jouera.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '../shared/supabaseClient.js';
import { preparerImage, identifiantDObjet } from './imageObjet.js';
import { preparerDessin } from './imageDessin.js';
import { trouverPointRouge } from '../shared/campement.js';
import { capaciteEtoiles } from './etoilesReglages.js';
import './studio.css';

// --- Référentiel des types de module (icône + variante couleur du mockup) ---
//
// TOUT TYPE DU SERVEUR DOIT FIGURER ICI. Ce qui n'y figure pas était jusqu'ici
// converti EN SILENCE en « quiz » (voir `normalizeModule`) : « Le lien », dont
// le type était inconnu du Studio, se transformait donc en quiz vide dès que
// l'animateur enregistrait quoi que ce soit dans son Studio. Le jeu disparaissait
// de son menu, sans le moindre message.
const MODULE_TYPES = {
  // LES DURÉES NE SONT PLUS ÉCRITES ICI. Elles viennent du serveur, qui les
  // déclare module par module (`/api/modules` → `types`) : le Studio affichait la
  // durée de la BANQUE, un nombre réglable que la plupart des jeux ne lisent pas,
  // et « Coupe ta bûche » y annonçait vingt secondes pour un jeu qui en dure dix.
  quiz:       { label: 'Quiz',       subtitle: 'Choix multiple',   icon: 'help-circle',  color: 'fire' },
  true_false: { label: 'Vrai/Faux',  subtitle: 'Binaire',          icon: 'check-square', color: 'forest' },
  estimation: { label: 'Estimation', subtitle: 'Réponse chiffrée', icon: 'target',       color: 'flame' },
  // EN DIRECT : sa question — deux mots — se tape à l'antenne. Il n'y a donc rien
  // à préparer ici, et le Studio ne doit pas prétendre le contraire.
  lien:       { label: 'Le lien',    subtitle: 'Deux mots, en direct', icon: 'link', color: 'info', direct: true },
  visages:    { label: 'Les visages', subtitle: 'Le visage passé deux fois', icon: 'users', color: 'forest', direct: true },
  // EN DIRECT lui aussi : sa série est tirée par le serveur au lancement, et son
  // MODE — retour −2 ou −3 — se choisit à l'antenne, juste avant de démarrer.
  retour_flamme: { label: 'Retour de flamme', subtitle: 'L\'image déjà vue', icon: 'shuffle', color: 'fire', direct: true },
  // EN DIRECT lui aussi : sa proportion cible se saisit à l'antenne.
  coupe_buche: { label: 'Coupe ta bûche', subtitle: 'Couper à la bonne proportion', icon: 'zap', color: 'fire', direct: true },
  // EN DIRECT lui aussi : ses deux temps — le cache et la cible — se saisissent
  // à l'antenne, sur la console. Rien à préparer ici.
  juste_temps: { label: 'Le juste temps', subtitle: 'Arrêter un chrono qu\'on ne voit plus', icon: 'clock', color: 'flame', direct: true },
  vote:       { label: 'Vote',       subtitle: 'Sondage groupe',   icon: 'bar-chart-2',  color: 'info' },
  // EN DIRECT lui aussi : sa grille de neuf objets et ses cinq questions sont
  // tirées par le serveur au lancement. Rien à préparer ici.
  cache_cache: { label: 'Cache-cache', subtitle: 'Neuf objets, vus une fois', icon: 'grid', color: 'info', direct: true },
  // EN DIRECT lui aussi : son dessin cible se choisit à l'antenne, dans la banque
  // du dépôt. Il n'y a pas de question à écrire — le joueur ne répond pas, il
  // dessine.
  cueillette: { label: 'Cueillette', subtitle: 'Reproduire un dessin de mémoire', icon: 'pencil', color: 'forest', direct: true },
  // EN DIRECT lui aussi : le pays cible se choisit à l'antenne, par difficulté,
  // dans la base de pays. Ce qui se règle ICI, c'est cette base — les noms, les
  // difficultés, les quatre indices et les cartes.
  frontieres: { label: 'Frontières', subtitle: 'Reconnaître un pays sur sa carte', icon: 'map', color: 'info', direct: true },
  // EN DIRECT aussi : la ville cible se choisit à l'antenne, par difficulté.
  // Ce qui se règle ICI, c'est la base de villes — et ses deux cartes par ville.
  campement: { label: 'Campement', subtitle: 'Retrouver une ville sur la carte', icon: 'tent', color: 'forest', direct: true },
  // EN DIRECT : le mode et le niveau se choisissent à l'antenne. Ce qui se règle
  // ICI, ce sont les paramètres de chaque combinaison — « centralisés et faciles
  // à ajuster dans le studio ».
  etoiles: { label: 'Chasse aux étoiles', subtitle: 'Toucher les étoiles qui s’allument', icon: 'sparkles', color: 'flame', direct: true },
};
const TYPE_KEYS = Object.keys(MODULE_TYPES);
const COLOR_KEYS = ['fire', 'forest', 'flame', 'info'];
const COLOR_LABEL = { fire: 'Orange', forest: 'Vert', flame: 'Ambre', info: 'Bleu' };

let SEQ = 0;
const uid = (p = 'id') => `${p}-${Date.now().toString(36)}-${(SEQ++).toString(36)}`;

// Fabrique une question vierge cohérente avec le type du module.
function makeQuestion(type, extra = {}) {
  const base = { id: uid('q'), type, prompt: '', ...extra };
  if (type === 'quiz') return { ...base, options: ['', '', '', ''], correct: 0 };
  if (type === 'true_false') return { ...base, answer: true };
  if (type === 'estimation') return { ...base, target: 0 };
  return { ...base, options: ['', ''] }; // vote
}

// --- Seed initial réaliste, cohérent avec les 4 types ---
function seedModules() {
  return [
    {
      id: uid('m'), type: 'quiz', name: 'Culture générale', duration: 20, color: 'fire',
      questions: [
        { id: uid('q'), type: 'quiz', prompt: 'Quelle planète est la plus proche du Soleil ?', options: ['Mercure', 'Vénus', 'Mars', 'Terre'], correct: 0 },
        { id: uid('q'), type: 'quiz', prompt: 'Combien de cordes possède une guitare classique ?', options: ['4', '5', '6', '7'], correct: 2 },
      ],
    },
    {
      id: uid('m'), type: 'true_false', name: 'Vrai ou Faux', duration: 10, color: 'forest',
      questions: [
        { id: uid('q'), type: 'true_false', prompt: 'La Tour Eiffel mesure plus de 300 mètres.', answer: true },
        { id: uid('q'), type: 'true_false', prompt: 'Un octogone possède six côtés.', answer: false },
      ],
    },
    {
      id: uid('m'), type: 'estimation', name: 'À vue de nez', duration: 30, color: 'flame',
      questions: [
        { id: uid('q'), type: 'estimation', prompt: "Combien de pays composent l'Union européenne ?", target: 27 },
        { id: uid('q'), type: 'estimation', prompt: 'En quelle année a eu lieu le premier pas sur la Lune ?', target: 1969 },
      ],
    },
    {
      id: uid('m'), type: 'vote', name: 'Le grand vote', duration: 15, color: 'info',
      questions: [
        { id: uid('q'), type: 'vote', prompt: 'Quelle destination pour le prochain week-end ?', options: ['Montagne', 'Plage', 'Ville', 'Forêt'] },
        { id: uid('q'), type: 'vote', prompt: 'Quel film ce soir ?', options: ['Comédie', 'Horreur', 'Action'] },
      ],
    },
  ];
}

// Normalise une ligne Supabase (schéma inconnu → défensif) vers notre forme.
function normalizeModule(row) {
  if (!row || typeof row !== 'object') return null;
  const type = TYPE_KEYS.includes(row.type) ? row.type : 'quiz';
  let questions = row.questions;
  if (typeof questions === 'string') { try { questions = JSON.parse(questions); } catch { questions = []; } }
  if (!Array.isArray(questions)) questions = [];
  return {
    id: row.id != null ? String(row.id) : uid('m'),
    type,
    name: typeof row.name === 'string' && row.name ? row.name : MODULE_TYPES[type].label,
    duration: Number.isFinite(Number(row.duration)) ? Number(row.duration) : 20,
    color: COLOR_KEYS.includes(row.color) ? row.color : MODULE_TYPES[type].color,
    questions: questions.map((q) => ({ id: q.id != null ? String(q.id) : uid('q'), type, ...q })),
  };
}

// --- Repli SANS Supabase : banques disque du serveur (/api/banks, R4) -------
// Serveur : { id, text, options?, correctIndex?, correct?, target?, durationSec? }
// Studio  : { id, prompt, options?, correct?(index), answer?(bool), target? }
function serverToStudioQuestion(type, q) {
  // `poses` traverse pour TOUS les types : c'est un champ de la question,
  // pas d'un jeu en particulier.
  const base = { id: String(q.id ?? uid('q')), type, prompt: q.text || '', poses: Number(q.poses) || 0 };
  if (type === 'quiz') return { ...base, options: q.options || ['', '', '', ''], correct: q.correctIndex ?? 0 };
  if (type === 'true_false') return { ...base, answer: !!q.correct };
  // La catégorie d'estimation voyage comme celle du vote. Une question
  // écrite avant le 02/11 n'en porte pas : elle va en « Culture », le repli
  // que le serveur applique aussi.
  if (type === 'estimation') return { ...base, target: Number(q.target) || 0, nature: q.nature === 'annee' ? 'annee' : 'nombre', categorie: q.categorie || 'culture' };
  // vote — L'ANCIEN INTERRUPTEUR « Sondage sans points » DEVIENT LA CATÉGORIE
  // « Sondage », exactement comme le serveur le lit (`categorieDe`). Sans cette
  // ligne, le Studio montrerait « Vie » pour une question que la partie joue en
  // sondage — et la réenregistrerait en la rendant notée.
  const sondage = q.poll === true;
  return { ...base, options: q.options || ['', ''], poll: sondage, categorie: sondage ? 'sondage' : (q.categorie || 'vie') };
}

function studioToServerQuestion(type, q, durationSec) {
  const n = Math.floor(Number(q.poses));
  const base = { id: String(q.id), text: q.prompt || '', durationSec: durationSec || undefined,
    poses: Number.isFinite(n) && n > 0 ? n : 0 };
  if (type === 'quiz') return { ...base, options: q.options || [], correctIndex: Number(q.correct) || 0 };
  if (type === 'true_false') return { ...base, correct: !!q.answer };
  if (type === 'estimation') return { ...base, target: Number(q.target) || 0, nature: q.nature === 'annee' ? 'annee' : 'nombre', categorie: q.categorie || 'culture' };
  return { ...base, options: q.options || [], poll: !!q.poll, categorie: q.categorie || 'vie' }; // vote
}

// Le module du serveur a la MÊME forme que celui du Studio, au format des
// questions près. Le nom et l'identifiant traversent donc intacts — c'est
// précisément ce que l'ancien aplatissement par type détruisait.
// La marque de la banque de « Cueillette » — la même que celle du serveur
// (src/server/dessins.js). Elle est dans une donnée enregistrée : la changer d'un
// côté seulement ferait disparaître la banque de tous les comptes.
const MARQUE_CUEILLETTE = 'contenu-cueillette';
// La marque de la base de pays de « Frontières » — la même que celle du serveur
// (src/server/modules.js). Même règle que ci-dessus : elle est dans une donnée
// enregistrée, la changer d'un seul côté ferait disparaître la base modérée de
// tous les comptes et renverrait tout le monde sur celle du dépôt.
const MARQUE_FRONTIERES = 'contenu-frontieres';
// La marque de la base de villes de « Campement » — même règle encore.
const MARQUE_CAMPEMENT = 'contenu-campement';
// La marque des réglages de « Chasse aux étoiles » — même règle encore.
const MARQUE_ETOILES = 'contenu-etoiles';

function serveurVersStudio(m) {
  if (!m || typeof m !== 'object') return null;
  const type = TYPE_KEYS.includes(m.type) ? m.type : 'quiz';
  return {
    id: String(m.id),
    type,
    name: typeof m.name === 'string' && m.name ? m.name : MODULE_TYPES[type].label,
    duration: Number.isFinite(Number(m.duration)) ? Number(m.duration) : 20,
    color: COLOR_KEYS.includes(m.color) ? m.color : MODULE_TYPES[type].color,
    // LE CONTENU DE « CACHE-CACHE » VOYAGE À PART, et ne passe pas par la
    // moulinette des questions : ce n'en sont pas. Il emprunte le même champ en
    // base — c'est ce qui le rend durable sans table nouvelle — mais il porte des
    // gabarits et une banque d'images, pas des énoncés.
    contenuCache: (Array.isArray(m.questions) ? m.questions : []).find((q) => q?.kind === 'contenu-cache') || null,
    // LA BANQUE DE « CUEILLETTE », même traitement : une entrée marquée, qui n'est
    // pas une question et ne doit jamais en devenir une vide au réenregistrement.
    contenuCueillette: (Array.isArray(m.questions) ? m.questions : []).find((q) => q?.kind === MARQUE_CUEILLETTE) || null,
    // LA BASE DE PAYS DE « FRONTIÈRES », même traitement encore : ce n'est pas
    // une question, et elle ne doit jamais en devenir une vide au
    // réenregistrement. Sans ce retrait, l'entrée passerait dans la moulinette
    // des énoncés et la base entière serait effacée au premier « Enregistrer ».
    contenuFrontieres: (Array.isArray(m.questions) ? m.questions : []).find((q) => q?.kind === MARQUE_FRONTIERES) || null,
    // LA BASE DE VILLES DE « CAMPEMENT » — même traitement, pour la même raison :
    // passée dans la moulinette des énoncés, elle serait effacée au premier
    // « Enregistrer ».
    contenuCampement: (Array.isArray(m.questions) ? m.questions : []).find((q) => q?.kind === MARQUE_CAMPEMENT) || null,
    contenuEtoiles: (Array.isArray(m.questions) ? m.questions : []).find((q) => q?.kind === MARQUE_ETOILES) || null,
    questions: (Array.isArray(m.questions) ? m.questions : [])
      .filter((q) => q?.kind !== 'contenu-cache' && q?.kind !== MARQUE_CUEILLETTE
        && q?.kind !== MARQUE_FRONTIERES && q?.kind !== MARQUE_CAMPEMENT && q?.kind !== MARQUE_ETOILES)
      .map((q) => serverToStudioQuestion(type, q)),
  };
}

function studioVersServeur(m) {
  return {
    id: String(m.id),
    type: m.type,
    name: m.name,
    duration: Number(m.duration) || 20,
    color: m.color,
    questions: [
      ...(m.contenuCache ? [m.contenuCache] : []),
      ...(m.contenuCueillette ? [m.contenuCueillette] : []),
      ...(m.contenuFrontieres ? [m.contenuFrontieres] : []),
      ...(m.contenuCampement ? [m.contenuCampement] : []),
      ...(m.contenuEtoiles ? [m.contenuEtoiles] : []),
      ...(m.questions || [])
        .filter((q) => (q.prompt || '').trim())
        .map((q) => studioToServerQuestion(m.type, q, m.duration)),
    ],
  };
}


// ---- Icônes du système (SVG au trait) --------------------------------------
const I = {
  flame: ({ s = 20 }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
        <g className="brand-flame">
          <path d="M12 2.9c3 3.7 4.5 6.1 4.5 8a4.5 4.5 0 01-9 0c0-1.7.9-3.4 2.6-5.2" />
        </g>
        <path d="M3.4 18.7l17.2-3.5" /><path d="M3.4 15.2l17.2 3.5" />
      </g>
      <circle className="brand-spark" cx="12" cy="12.6" r="1.5" fill="currentColor" />
    </svg>
  ),
  check: ({ s = 16, w = 3, dashed = false }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" {...(dashed ? { strokeDasharray: 26 } : {})} />
    </svg>
  ),
  plus: ({ s = 16 }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" aria-hidden="true"><path d="M12 5v14" /><path d="M5 12h14" /></svg>
  ),
  trash: ({ s = 16 }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16" /><path d="M9 7V5h6v2" /><path d="M6 7l1 13h10l1-13" />
    </svg>
  ),
  chevron: ({ s = 16, open = false }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={{ transform: open ? 'rotate(90deg)' : 'none' }}><path d="M9 6l6 6-6 6" /></svg>
  ),
  retour: ({ s = 16 }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5" /><path d="M11 6l-6 6 6 6" /></svg>
  ),
  x: ({ s = 14 }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" aria-hidden="true"><path d="M7 7l10 10" /><path d="M17 7L7 17" /></svg>
  ),
  alert: ({ s = 18 }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16.2v.4" />
    </svg>
  ),
};

export function StudioApp() {
  const [modules, setModules] = useState(seedModules);
  const [selectedId, setSelectedId] = useState(null);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [mode, setMode] = useState('local');        // 'local' | 'server' | 'supabase'
  // LES DURÉES RÉELLES DES JEUX, telles que le serveur les déclare. Le Studio ne
  // les invente pas et ne les recopie pas : il les affiche.
  const [typesServeur, setTypesServeur] = useState({});
  // LE CATALOGUE DE « CACHE-CACHE » — les formes de questions que le serveur sait
  // calculer, les couleurs de la banque et les deux cents objets. Chargé SEULEMENT
  // quand un module de ce type est ouvert : c'est deux cents lignes d'images, et
  // les neuf dixièmes des visites au Studio n'y touchent jamais.
  const [catalogueCache, setCatalogueCache] = useState(null);
  const [authed, setAuthed] = useState(null);
  const [saveState, setSaveState] = useState('idle'); // idle|saving|saved|local|error|invalid
  const [validationErrors, setValidationErrors] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState(null);
  // Tant que le chargement distant n'est pas tranché : squelettes, jamais des
  // modules de démo qui « sautent » vers les vrais.
  const [remoteLoading, setRemoteLoading] = useState(() => !!getSupabase());

  const sb = useMemo(() => getSupabase(), []);

  // En-têtes d'autorisation pour /api/banks. LE DÉFAUT CORRIGÉ : le Studio
  // appelait cette route SANS aucun en-tête. En développement, `requireHost` est
  // ouvert et ça passait ; en production, où HOST_EMAIL est configuré, le serveur
  // répondait 403 et l'enregistrement échouait silencieusement — le Studio
  // basculait en « local » sans que rien n'explique pourquoi. C'est l'une des deux
  // causes des questions du Studio qui n'arrivaient jamais en partie.
  const entetesHote = useCallback(async () => {
    const base = { 'content-type': 'application/json' };
    if (!sb) return base;
    try {
      const { data } = await sb.auth.getSession();
      const jeton = data?.session?.access_token;
      return jeton ? { ...base, authorization: `Bearer ${jeton}` } : base;
    } catch {
      return base;
    }
  }, [sb]);

  // LE CATALOGUE DE « CACHE-CACHE », chargé quand un module de ce type est ouvert.
  //
  // AVEC L'EN-TÊTE D'ANIMATEUR, et c'est tout le sujet. Cette route est derrière
  // `requireHost`. Sans en-tête, elle passe en développement — où l'autorisation
  // est ouverte — et répond 403 en production, où HOST_EMAIL est configuré : le
  // catalogue n'arrivait jamais, et l'écran de modération restait VIDE sur le site
  // déployé, sans qu'aucun message ne l'explique. C'est exactement le défaut que
  // `/api/modules` avait connu ; un contrôle le garde désormais pour toutes les
  // routes à la fois (tests/unit/studio-entetes.test.js).
  const [catalogueRate, setCatalogueRate] = useState(null);
  const typeOuvert = modules.find((m) => m.id === selectedId)?.type;
  useEffect(() => {
    if (typeOuvert !== 'cache_cache' || catalogueCache) return undefined;
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/cache/catalogue', { headers: await entetesHote() });
        if (!alive) return;
        if (res.ok) { setCatalogueCache(await res.json()); setCatalogueRate(null); return; }
        // ON LE DIT. Un panneau vide sans explication est pire qu'une erreur.
        setCatalogueRate(res.status === 403
          ? "Ta session d'animateur ne permet pas de lire le catalogue. Reconnecte-toi."
          : `Le catalogue n'a pas pu être chargé (${res.status}).`);
      } catch {
        if (alive) setCatalogueRate("Le catalogue n'a pas pu être chargé.");
      }
    })();
    return () => { alive = false; };
  }, [typeOuvert, catalogueCache, entetesHote]);

  // LE CATALOGUE DE « CUEILLETTE » — les cinquante dessins du dépôt. Même règle
  // que celui de « Cache-cache » : chargé seulement quand ce jeu est ouvert, et
  // AVEC l'en-tête d'animateur, faute de quoi il répond 403 en production.
  const [catalogueCueillette, setCatalogueCueillette] = useState(null);
  const [catalogueCueilletteRate, setCatalogueCueilletteRate] = useState(null);
  useEffect(() => {
    if (typeOuvert !== 'cueillette' || catalogueCueillette) return undefined;
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/cueillette/catalogue', { headers: await entetesHote() });
        if (!alive) return;
        if (res.ok) { setCatalogueCueillette(await res.json()); setCatalogueCueilletteRate(null); return; }
        setCatalogueCueilletteRate(res.status === 403
          ? "Ta session d'animateur ne permet pas de lire la banque de dessins. Reconnecte-toi."
          : `La banque de dessins n'a pas pu être chargée (${res.status}).`);
      } catch {
        if (alive) setCatalogueCueilletteRate("La banque de dessins n'a pas pu être chargée.");
      }
    })();
    return () => { alive = false; };
  }, [typeOuvert, catalogueCueillette, entetesHote]);

  // LA BASE DE PAYS DE « FRONTIÈRES » — les cent soixante-quinze du dépôt. Même
  // règle que les deux ci-dessus : chargée seulement quand ce jeu est ouvert, et
  // AVEC l'en-tête d'animateur, faute de quoi elle répond 403 en production.
  const [catalogueFrontieres, setCatalogueFrontieres] = useState(null);
  const [catalogueFrontieresRate, setCatalogueFrontieresRate] = useState(null);
  useEffect(() => {
    if (typeOuvert !== 'frontieres' || catalogueFrontieres) return undefined;
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/frontieres/catalogue', { headers: await entetesHote() });
        if (!alive) return;
        if (res.ok) { setCatalogueFrontieres(await res.json()); setCatalogueFrontieresRate(null); return; }
        setCatalogueFrontieresRate(res.status === 403
          ? "Ta session d'animateur ne permet pas de lire la base de pays. Reconnecte-toi."
          : `La base de pays n'a pas pu être chargée (${res.status}).`);
      } catch {
        if (alive) setCatalogueFrontieresRate("La base de pays n'a pas pu être chargée.");
      }
    })();
    return () => { alive = false; };
  }, [typeOuvert, catalogueFrontieres, entetesHote]);

  // LA BASE DE VILLES DE « CAMPEMENT » — les cent soixante-quinze du dépôt.
  // Même règle encore : chargée à l'ouverture de ce jeu, avec l'en-tête
  // d'animateur (403 en production sans lui — c'est arrivé trois fois).
  const [catalogueCampement, setCatalogueCampement] = useState(null);
  const [catalogueCampementRate, setCatalogueCampementRate] = useState(null);
  useEffect(() => {
    if (typeOuvert !== 'campement' || catalogueCampement) return undefined;
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/campement/catalogue', { headers: await entetesHote() });
        if (!alive) return;
        if (res.ok) { setCatalogueCampement(await res.json()); setCatalogueCampementRate(null); return; }
        setCatalogueCampementRate(res.status === 403
          ? "Ta session d'animateur ne permet pas de lire la base de villes. Reconnecte-toi."
          : `La base de villes n'a pas pu être chargée (${res.status}).`);
      } catch {
        if (alive) setCatalogueCampementRate("La base de villes n'a pas pu être chargée.");
      }
    })();
    return () => { alive = false; };
  }, [typeOuvert, catalogueCampement, entetesHote]);

  // LES RÉGLAGES PAR DÉFAUT DE « CHASSE AUX ÉTOILES » — même chargement.
  const [defautsEtoiles, setDefautsEtoiles] = useState(null);
  const [defautsEtoilesRate, setDefautsEtoilesRate] = useState(null);
  useEffect(() => {
    if (typeOuvert !== 'etoiles' || defautsEtoiles) return undefined;
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/etoiles/reglages', { headers: await entetesHote() });
        if (!alive) return;
        if (res.ok) { setDefautsEtoiles(await res.json()); setDefautsEtoilesRate(null); return; }
        setDefautsEtoilesRate(res.status === 403
          ? "Ta session d'animateur ne permet pas de lire les réglages. Reconnecte-toi."
          : `Les réglages n'ont pas pu être chargés (${res.status}).`);
      } catch {
        if (alive) setDefautsEtoilesRate("Les réglages n'ont pas pu être chargés.");
      }
    })();
    return () => { alive = false; };
  }, [typeOuvert, defautsEtoiles, entetesHote]);

  // CHARGEMENT : le Studio ne parle QU'AU SERVEUR (actions 2 et 10).
  //
  // Auparavant il avait deux chemins — Supabase depuis le navigateur si une
  // session existait, le serveur sinon — et deux défauts en découlaient :
  //   - le chemin serveur n'était emprunté que si le client Supabase était
  //     TOTALEMENT absent, ce qui n'arrive jamais (URL et clé sont intégrées au
  //     build). Le Studio gardait donc sa graine locale de démonstration et
  //     l'écrasait par-dessus la vraie bibliothèque au premier enregistrement ;
  //   - deux chemins d'écriture, donc deux vérités possibles pour un même compte.
  //
  // Désormais le serveur est seul propriétaire de la persistance : il écrit sur
  // disque, et c'est lui — et lui seul — qui consulte Supabase pour alimenter les
  // parties. Un seul chemin, donc une seule vérité.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/modules', { headers: await entetesHote() });
        if (!alive) return;
        if (res.ok) {
          const { modules: recus, types } = await res.json();
          if (types) setTypesServeur(types);
          const mapped = (recus || []).map(serveurVersStudio).filter(Boolean);
          if (mapped.length) { setModules(mapped); setMode('server'); }
        } else if (res.status === 403) {
          // Refus d'autorisation : l'animateur n'est pas connecté sur cette page.
          // On le DIT plutôt que de basculer en local sans rien expliquer — c'est
          // exactement ce silence qui masquait le défaut en production.
          setAuthed(false);
          setSaveState('unauthorized');
        }
      } catch { /* dev Vite pur sans serveur : on garde la graine locale */ }
      finally { if (alive) { setRemoteLoading(false); setAuthed((a) => (a === null ? true : a)); } }
    })();
    return () => { alive = false; };
  }, [entetesHote]);

  const selected = modules.find((m) => m.id === selectedId) || null;

  const patchModule = (id, patch) => {
    setSaveState('idle');
    setValidationErrors([]);
    setModules((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  // `addModule` a été retiré avec ses trois boutons (A15) : un module se déclare
  // dans le code, où vivent son type, son barème et ses écrans. La fonction ne
  // savait de toute façon fabriquer qu'un quiz de plus.

  // LA SUPPRESSION S'ENREGISTRE TOUT DE SUITE (A5).
  //
  // Elle ne s'enregistrait PAS. Le seul chemin vers le serveur est le bouton
  // « Enregistrer » du panneau d'édition — or supprimer un module ferme ce
  // panneau, et `saveModule` sort immédiatement quand plus rien n'est
  // sélectionné. L'animateur supprimait un jeu, le voyait disparaître, et le
  // retrouvait au rechargement suivant.
  //
  // On écrit donc directement, sans passer par la validation : ce qui reste n'a
  // pas changé, seul un élément est parti. Et la suppression demande déjà une
  // confirmation en deux temps — elle n'a pas besoin d'un troisième geste.
  const removeModule = async (id) => {
    const restants = modules.filter((m) => m.id !== id);
    setModules(restants);
    if (selectedId === id) { setSelectedId(null); setEditingQuestionId(null); }
    setConfirmDelete(null);
    setSaveState('saving');
    try {
      const res = await fetch('/api/modules', {
        method: 'PUT',
        headers: await entetesHote(),
        body: JSON.stringify({ modules: restants.map(studioVersServeur) }),
      });
      if (res.status === 403) { setSaveState('unauthorized'); return; }
      // 503 : LE SERVEUR A REÇU, MAIS LA BASE N'A PAS PRIS. C'est le cas qu'il
      // faut distinguer d'une panne réseau : la saisie n'est durable nulle part,
      // et un « Enregistré » affiché ici serait exactement le mensonge qu'on
      // vient de corriger (le disque de l'hébergement ne survit pas au
      // redémarrage).
      if (res.status === 503) { setSaveState('nondurable'); return; }
      if (!res.ok) throw new Error('save-failed-' + res.status);
      setMode('server');
      setSaveState('saved');
      setTimeout(() => setSaveState((st) => (st === 'saved' ? 'idle' : st)), 2000);
    } catch { setSaveState('error'); }
  };

  // L'ÉDITION EST UNE PAGE, ET UNE PAGE A UNE ADRESSE (26/09) : « en cliquant sur
  // "Modifier", il y ait une page qui s'ouvre entièrement pour la modification du
  // jeu, et pas un panel à droite ».
  //
  // L'adresse porte le jeu ouvert (`?jeu=…`). Sans elle, le bouton « précédent »
  // du navigateur — le premier geste qu'on fait pour quitter une page — sortirait
  // du Studio au lieu de revenir à la liste, et un rechargement perdrait l'écran.
  const selectModule = (id) => {
    setSelectedId(id); setEditingQuestionId(null); setConfirmDelete(null);
    try {
      const u = new URL(window.location.href);
      if ((u.searchParams.get('jeu') || null) === (id || null)) return;
      if (id) u.searchParams.set('jeu', id); else u.searchParams.delete('jeu');
      window.history.pushState({ jeu: id || null }, '', u);
      window.scrollTo(0, 0);
    } catch { /* navigateur sans History : l'écran suit quand même */ }
  };
  useEffect(() => {
    const suivre = () => {
      const id = new URLSearchParams(window.location.search).get('jeu');
      setSelectedId(id || null); setEditingQuestionId(null); setConfirmDelete(null);
    };
    suivre();
    window.addEventListener('popstate', suivre);
    return () => window.removeEventListener('popstate', suivre);
  }, []);

  // Validation avant enregistrement : un module invalide serait silencieusement
  // filtré en jeu — on préfère le dire AVANT la sauvegarde, question par question.
  const validateModule = (m) => {
    const problems = [];
    if (!String(m.name || '').trim()) problems.push({ qid: null, tag: null, msg: 'Donne un nom au module.' });
    if (!Number.isFinite(m.duration) || m.duration < 3) problems.push({ qid: null, tag: null, msg: 'Durée minimale : 3 secondes.' });
    // UN JEU EN DIRECT N'A PAS DE BANQUE, ET C'EST VOULU (A5). Sa question est
    // tapée à l'antenne. Exiger une question de « Le lien » rendait ce jeu
    // IMPOSSIBLE À ENREGISTRER : renommer, changer sa durée ou sa couleur ne
    // survivait à aucun rechargement, l'enregistrement étant refusé pour une
    // question qu'il ne peut pas avoir. Le serveur connaissait déjà l'exception
    // (store.js écarte les jeux sans question « sauf direct ») ; le studio la
    // redéclarait à sa façon, et se trompait.
    if (!m.questions.length && !MODULE_TYPES[m.type]?.direct) {
      problems.push({ qid: null, tag: null, msg: 'Ajoute au moins une question.' });
    }
    // LE VOTE SE LIT PAR ONGLET : sa « question 3 » est la troisième de son
    // onglet, pas la troisième de la banque. Une étiquette « Q17 » renverrait
    // l'animateur chercher dans un onglet qui n'en montre que six.
    const rangs = {};
    m.questions.forEach((q, i) => {
      let tag = `Q${i + 1}`;
      if (m.type === 'vote') {
        const c = q.categorie || 'vie';
        rangs[c] = (rangs[c] || 0) + 1;
        tag = `${c.charAt(0).toUpperCase()}${c.slice(1)} ${rangs[c]}`;
      }
      if (!String(q.prompt || '').trim()) problems.push({ qid: q.id, tag, msg: "L'énoncé est vide." });
      if (m.type === 'quiz' || m.type === 'vote') {
        const opts = (q.options || []).map((o) => String(o || '').trim());
        if (opts.filter(Boolean).length < 2) problems.push({ qid: q.id, tag, msg: 'Il faut au moins 2 options remplies.' });
        if (m.type === 'quiz') {
          const c = q.correct;
          if (!Number.isInteger(c) || !opts[c]) problems.push({ qid: q.id, tag, msg: 'Aucune bonne réponse cochée.' });
        }
      }
      if (m.type === 'estimation' && !Number.isFinite(Number(q.target))) {
        problems.push({ qid: q.id, tag, msg: 'La cible doit être un nombre.' });
      }
    });

    // LA BANQUE DE « CUEILLETTE ». Le serveur écarte en silence une ligne qu'il
    // ne pourrait pas noter — c'est ce qui protège le direct. Mais l'animateur
    // doit l'apprendre ICI, pas en cherchant à l'antenne un dessin disparu.
    if (m.type === 'cueillette' && m.contenuCueillette) {
      const dessins = m.contenuCueillette.dessins || [];
      // Les dessins du DÉPÔT ont leur figure et leur grille côté serveur.
      const duDepot = new Set((catalogueCueillette?.dessins || []).map((d) => d.id));
      // UNE ENTRÉE QUI NE PORTE QUE DES COMPTEURS N'EST PAS UNE BANQUE VIDE.
      // Le serveur en crée une à la première manche jouée, avec `dessins`
      // délibérément vide pour laisser le repli sur le dépôt intact : crier
      // « garde au moins un dessin » ici accuserait l'animateur d'avoir vidé
      // une banque qu'il n'a jamais touchée.
      const queDesCompteurs = !dessins.length
        && Object.keys(m.contenuCueillette.poses || {}).length > 0;
      if (!dessins.length && !queDesCompteurs) problems.push({ qid: null, tag: null, msg: 'Garde au moins un dessin dans la banque.' });
      dessins.forEach((d, i) => {
        const tag = `Dessin ${i + 1}`;
        if (!String(d.nom || '').trim()) problems.push({ qid: null, tag, msg: "Le dessin n'a pas de nom." });
        // UN DESSIN AJOUTÉ SANS IMAGE N'A NI FIGURE NI GRILLE : il ne peut pas
        // être joué. Un dessin du dépôt, lui, garde les siennes.
        if (catalogueCueillette && !duDepot.has(d.id) && (!d.src || !d.grille)) {
          problems.push({ qid: null, tag, msg: `« ${d.nom || 'sans nom'} » n'a pas d'image : dépose-la.` });
        }
      });
    }

    // LA BASE DE PAYS DE « FRONTIÈRES ». Même raison exactement que la banque de
    // « Cueillette » juste au-dessus : `banqueDeFrontieres` écarte en silence une
    // entrée sans nom, et l'animateur ne le découvrirait qu'en cherchant à
    // l'antenne un pays qui n'y est plus.
    if (m.type === 'frontieres' && m.contenuFrontieres) {
      const liste = m.contenuFrontieres.pays || [];
      // Les pays du DÉPÔT ont leur carte côté serveur, déduite de l'identifiant.
      const duDepot = new Set((catalogueFrontieres?.pays || []).map((p) => p.id));
      // UNE ENTRÉE QUI NE PORTE QUE DES COMPTEURS N'EST PAS UNE BASE VIDE : le
      // serveur en crée une à la première manche jouée (`compterUnPays`), avec
      // `pays` délibérément vide pour laisser le repli sur le dépôt intact.
      const queDesCompteurs = !liste.length
        && Object.keys(m.contenuFrontieres.poses || {}).length > 0;
      if (!liste.length && !queDesCompteurs) problems.push({ qid: null, tag: null, msg: 'Garde au moins un pays dans la base.' });
      const vus = new Map();
      liste.forEach((p, i) => {
        const tag = `Pays ${i + 1}`;
        const nom = String(p.nom || '').trim();
        if (!nom) problems.push({ qid: null, tag, msg: "Le pays n'a pas de nom." });
        // DEUX PAYS DE MÊME NOM SONT INJOUABLES À DEUX : le serveur accepte la
        // réponse du premier qu'il trouve, et le second ne serait jamais juste.
        const cle = nom.toLowerCase();
        if (cle && vus.has(cle)) {
          problems.push({ qid: null, tag, msg: `« ${nom} » est déjà dans la base (pays ${vus.get(cle)}) : un seul des deux serait jouable.` });
        } else if (cle) vus.set(cle, i + 1);
        if (catalogueFrontieres && !duDepot.has(p.id) && !String(p.src || '').trim()) {
          problems.push({ qid: null, tag, msg: `« ${nom || 'sans nom'} » n'a pas de carte : dépose-la.` });
        }
      });
    }

    // LA BASE DE VILLES DE « CAMPEMENT ». `banqueDeCampement` écarte en silence
    // une ligne qui ne peut pas se jouer — sans ville, sans pays, sans l'une des
    // deux cartes, ou sans position — : l'animateur doit l'apprendre ICI, pas en
    // cherchant à l'antenne une ville qui n'y est plus.
    if (m.type === 'campement' && m.contenuCampement) {
      const liste = m.contenuCampement.villes || [];
      // Une entrée qui ne porte que des compteurs n'est pas une base vide (voir
      // « Frontières » juste au-dessus).
      const queDesCompteurs = !liste.length
        && Object.keys(m.contenuCampement.poses || {}).length > 0;
      if (!liste.length && !queDesCompteurs) problems.push({ qid: null, tag: null, msg: 'Garde au moins une ville dans la base.' });
      const vues = new Map();
      liste.forEach((v, i) => {
        const tag = `Ville ${i + 1}`;
        const ville = String(v.ville || '').trim();
        const pays = String(v.pays || '').trim();
        const nom = ville || 'sans nom';
        if (!ville) problems.push({ qid: null, tag, msg: "La ville n'a pas de nom." });
        if (!pays) problems.push({ qid: null, tag, msg: `« ${nom} » n'a pas de pays.` });
        // DEUX FOIS LA MÊME VILLE DU MÊME PAYS : deux lignes à l'antenne que rien
        // ne distingue, et deux compteurs qui se partageraient ses passages.
        const cle = `${ville.toLowerCase()}|${pays.toLowerCase()}`;
        if (ville && vues.has(cle)) {
          problems.push({ qid: null, tag, msg: `« ${ville} (${pays}) » est déjà dans la base (ville ${vues.get(cle)}).` });
        } else if (ville) vues.set(cle, i + 1);
        if (!String(v.carte || '').trim()) problems.push({ qid: null, tag, msg: `« ${nom} » n'a pas de carte sans ville : dépose-la.` });
        if (!String(v.reponse || '').trim()) problems.push({ qid: null, tag, msg: `« ${nom} » n'a pas de carte avec ville : dépose-la.` });
        else if (!(Number(v.x) >= 0 && Number(v.x) <= 1 && Number(v.y) >= 0 && Number(v.y) <= 1)) {
          problems.push({ qid: null, tag, msg: `« ${nom} » : la ville n'a pas été repérée sur la carte avec ville.` });
        }
      });
    }

    // LES RÉGLAGES DE « CHASSE AUX ÉTOILES ». Une combinaison qui ne tient pas —
    // plus d'étoiles que la fenêtre n'en peut porter — n'est pas refusée par le
    // serveur : il allume ce qui tient. L'animateur doit donc l'apprendre ICI,
    // avant de découvrir à l'antenne que le maximum annoncé est inatteignable.
    if (m.type === 'etoiles' && m.contenuEtoiles && defautsEtoiles) {
      for (const [mode, niveau, r] of reglagesComplets(m.contenuEtoiles, defautsEtoiles)) {
        const tag = `${mode === 'ciel' ? 'Ciel étoilé' : 'Chasse'} ${niveau}`;
        if (!(r.fin > r.debut + r.duree)) {
          problems.push({ qid: null, tag, msg: 'La fenêtre d’allumage est plus courte qu’une étoile.' });
          continue;
        }
        const cap = capaciteEtoiles(mode, r);
        if (r.nombre > cap) {
          problems.push({ qid: null, tag, msg: `${r.nombre} étoiles ne tiennent pas : au plus ${cap} avec ces réglages.` });
        }
        if (mode === 'chasse' && r.pauseMax < r.pauseMin) {
          problems.push({ qid: null, tag, msg: 'La pause maximale est plus courte que la pause minimale.' });
        }
      }
    }

    // LA MODÉRATION DE « CACHE-CACHE » SE VALIDE ICI, ET C'EST NÉCESSAIRE.
    //
    // Le serveur n'a pas de rattrapage : un tirage impossible LÈVE une erreur, et
    // l'animateur clique « Lancer » sans que rien ne parte. Trois réglages
    // produisent cela, et aucun des trois ne se voit en lisant le formulaire :
    //   - la somme des minimums dépasse cinq — il n'y a pas assez de questions
    //     dans une manche pour les tenir toutes ;
    //   - la somme des maximums est sous cinq — on ne peut pas en fabriquer cinq ;
    //   - la banque n'offre plus neuf noms distincts, ou plus les cinq couleurs.
    // La première et la deuxième sont EXACTEMENT la condition d'existence d'une
    // répartition : entre ces deux sommes, tout total entier est atteignable.
    if (m.type === 'cache_cache' && m.contenuCache) {
      const gabarits = (m.contenuCache.gabarits || []).filter((g) => g.actif !== false);
      let sMin = 0; let sMax = 0;
      gabarits.forEach((g, i) => {
        const tag = `Q${i + 1}`;
        if (!String(g.gabarit || '').trim()) problems.push({ qid: null, tag, msg: "L'énoncé est vide." });
        const min = Math.max(0, Number(g.min) || 0);
        const max = Math.max(0, Number(g.max) || 0);
        if (max < min) problems.push({ qid: null, tag, msg: `« ${g.forme} » : le maximum est sous le minimum.` });
        sMin += min; sMax += Math.max(min, max);
      });
      if (!gabarits.length) {
        problems.push({ qid: null, tag: null, msg: 'Laisse au moins une question active.' });
      } else if (sMin > QUESTIONS_PAR_MANCHE) {
        problems.push({ qid: null, tag: null, msg: `Les minimums totalisent ${sMin} : une manche n'a que ${QUESTIONS_PAR_MANCHE} questions.` });
      } else if (sMax < QUESTIONS_PAR_MANCHE) {
        problems.push({ qid: null, tag: null, msg: `Les maximums totalisent ${sMax} : il en faut ${QUESTIONS_PAR_MANCHE} pour remplir une manche.` });
      }

      const objets = m.contenuCache.objets || [];
      if (objets.length) {
        // Une ligne incomplète est refusée PAR LE SERVEUR de toute façon — mais
        // il répond « enregistrement refusé » sans dire laquelle. On le dit.
        for (const o of objets) {
          if (!String(o.nom || '').trim()) problems.push({ qid: null, tag: null, msg: `L'image « ${o.id} » n'a pas de nom.` });
          if (!String(o.couleur || '').trim()) problems.push({ qid: null, tag: null, msg: `L'image « ${o.id} » n'a pas de couleur.` });
          if (!String(o.src || '').trim()) problems.push({ qid: null, tag: null, msg: `L'image « ${o.id} » n'a pas de fichier.` });
        }
        // LA COULEUR RÉSERVÉE EST MISE À PART DANS TOUTES LES VÉRIFICATIONS : elle
        // ne remplit pas une grille en couleur, et n'a pas à respecter la règle
        // des cinq à neuf. Le mode « Classique » a la sienne — neuf noms — qui se
        // vérifie séparément.
        const RESERVEE = 'Noir';
        const enCouleur = objets.filter((o) => String(o.couleur || '').trim() !== RESERVEE);
        const noires = objets.filter((o) => String(o.couleur || '').trim() === RESERVEE);
        const teintes = [...new Set(enCouleur.map((o) => String(o.couleur || '').trim()).filter(Boolean))];
        if (noires.length && noires.length < 9) {
          problems.push({ qid: null, tag: null,
            msg: `Le mode Classique demande 9 images « ${RESERVEE} » ; la banque en porte ${noires.length}.` });
        }
        const nomsNoirs = new Set(noires.map((o) => String(o.nom || '').trim()).filter(Boolean));
        if (noires.length >= 9 && nomsNoirs.size < 9) {
          problems.push({ qid: null, tag: null,
            msg: `Le mode Classique demande 9 noms différents en « ${RESERVEE} » ; la banque en offre ${nomsNoirs.size}.` });
        }

        // COMBIEN DE COULEURS LA GRILLE ADMET. Neuf cases, chaque couleur une ou
        // deux fois : quatre n'en couvrent que huit, dix n'en remplissent que dix.
        if (teintes.length < COULEURS_MIN || teintes.length > COULEURS_MAX) {
          problems.push({ qid: null, tag: null,
            msg: `La banque porte ${teintes.length} couleur${teintes.length > 1 ? 's' : ''} : il en faut de ${COULEURS_MIN} à ${COULEURS_MAX} pour remplir neuf cases.` });
        }

        // LA BANQUE DOIT ÊTRE COMPLÈTE, PAS SEULEMENT FOURNIE.
        //
        // Le tirage choisit neuf NOMS, puis leur affecte les couleurs. Un nom qui
        // n'existe pas dans la couleur tirée fait échouer la matrice entière, et
        // l'échec se répète. Il faut donc neuf noms disponibles dans TOUTES les
        // couleurs — un nom présent dans quatre teintes sur cinq ne compte pas.
        const parNom = new Map();
        for (const o of enCouleur) {
          const nom = String(o.nom || '').trim();
          const c = String(o.couleur || '').trim();
          if (!nom || !c) continue;
          if (!parNom.has(nom)) parNom.set(nom, new Set());
          parNom.get(nom).add(c);
        }
        const complets = [...parNom].filter(([, cs]) => cs.size === teintes.length);
        if (teintes.length >= COULEURS_MIN && complets.length < 9) {
          const manque = [...parNom].filter(([, cs]) => cs.size < teintes.length).slice(0, 3).map(([n]) => n);
          problems.push({ qid: null, tag: null,
            msg: `Seuls ${complets.length} noms existent dans les ${teintes.length} couleurs ; il en faut 9.`
              + (manque.length ? ` Incomplets : ${manque.join(', ')}…` : '') });
        }

        // « QUELLE COULEUR N'EST PRÉSENTE QU'UNE SEULE FOIS ? » N'EXISTE QU'À CINQ.
        // Quatre doublées et une seule : c'est la seule répartition possible, et
        // c'est ce qui rend la question sans ambiguïté. À six, il y en a trois.
        const unique = gabarits.find((g) => g.forme === 'couleur_unique' && (Number(g.min) || 0) > 0);
        if (unique && teintes.length !== 5) {
          problems.push({ qid: null, tag: null,
            msg: `« ${unique.gabarit} » exige exactement 5 couleurs ; la banque en porte ${teintes.length}. Mets son minimum à 0 ou reviens à 5 couleurs.` });
        }
      }
    }
    return problems;
  };

  // RESTAURER LES JEUX DE BASE (action 2, décision 6). Les questions d'exemple
  // sont désormais de la donnée ordinaire, donc supprimables — et une suppression
  // massive doit rester rattrapable. La restauration N'ÉCRASE RIEN : elle ne
  // rajoute que les jeux livrés d'office qui manquent.
  // `restaurerBase` a été retiré avec son bouton (A16). La route serveur
  // POST /api/modules/restore SUBSISTE : c'est le chemin de récupération si la
  // bibliothèque est vidée par accident, du même côté que la création — le code.

  const saveModule = async () => {
    const m = selected;
    if (!m) return;
    const problems = validateModule(m);
    setValidationErrors(problems);
    if (problems.length) { setSaveState('invalid'); return; }
    setSaveState('saving');
    try {
      const res = await fetch('/api/modules', {
        method: 'PUT',
        headers: await entetesHote(),
        body: JSON.stringify({ modules: modules.map(studioVersServeur) }),
      });
      // Un 403 n'est pas une panne réseau : c'est un refus d'autorisation, et il
      // doit se lire comme tel. Le basculement muet en « local » a laissé croire
      // pendant des mois que le Studio enregistrait.
      if (res.status === 403) { setSaveState('unauthorized'); return; }
      if (!res.ok) throw new Error('save-failed-' + res.status);
      setMode('server');
      setSaveState('saved');
      setTimeout(() => setSaveState((st) => (st === 'saved' ? 'idle' : st)), 2000);
    } catch { setSaveState('error'); }
  };


  const patchQuestion = (moduleId, qid, patch) => {
    setSaveState('idle');
    setValidationErrors([]);
    setModules((prev) => prev.map((m) =>
      m.id !== moduleId ? m : { ...m, questions: m.questions.map((q) => (q.id === qid ? { ...q, ...patch } : q)) }
    ));
  };

  // `extra` : ce que l'onglet ouvert impose à la question neuve — sa catégorie,
  // pour le vote. Une question ajoutée depuis l'onglet « Dilemme » est un dilemme.
  const addQuestion = (module, extra) => {
    const q = makeQuestion(module.type, extra);
    setModules((prev) => prev.map((m) => (m.id === module.id ? { ...m, questions: [...m.questions, q] } : m)));
    setEditingQuestionId(q.id);
  };

  const removeQuestion = (moduleId, qid) => {
    setModules((prev) => prev.map((m) =>
      m.id !== moduleId ? m : { ...m, questions: m.questions.filter((q) => q.id !== qid) }
    ));
    if (editingQuestionId === qid) setEditingQuestionId(null);
  };

  const invalidQids = new Set(validationErrors.filter((e) => e.qid).map((e) => e.qid));

  return (
    <div className={`studio${selected ? ' studio--editing' : ''}`}>
      <Sidebar modules={modules} selectedId={selectedId} mode={mode} loading={remoteLoading}
        onSelect={selectModule} />

      {/* LA PAGE D'ÉDITION REMPLACE LA LISTE, elle ne s'ouvre plus à côté. La
          navigation reste à gauche : passer d'un jeu à l'autre ne demande pas de
          revenir à la liste. */}
      {selected ? (
        <EditorPanel
          module={selected}
          typeServeur={typesServeur[selected.type]}
          catalogueCache={catalogueCache}
          catalogueRate={catalogueRate}
          catalogueCueillette={catalogueCueillette}
          catalogueCueilletteRate={catalogueCueilletteRate}
          catalogueFrontieres={catalogueFrontieres}
          catalogueFrontieresRate={catalogueFrontieresRate}
          catalogueCampement={catalogueCampement}
          catalogueCampementRate={catalogueCampementRate}
          defautsEtoiles={defautsEtoiles}
          defautsEtoilesRate={defautsEtoilesRate}
          entetesHote={entetesHote}
          editingQuestionId={editingQuestionId}
          invalidQids={invalidQids}
          saveState={saveState}
          validationErrors={validationErrors}
          confirmDelete={confirmDelete === selected.id}
          onArmDelete={() => setConfirmDelete(confirmDelete === selected.id ? null : selected.id)}
          onConfirmDelete={() => removeModule(selected.id)}
          onPatchModule={(patch) => patchModule(selected.id, patch)}
          onAddQuestion={(extra) => addQuestion(selected, extra)}
          onEditQuestion={(qid) => setEditingQuestionId(qid === editingQuestionId ? null : qid)}
          onPatchQuestion={(qid, patch) => patchQuestion(selected.id, qid, patch)}
          onRemoveQuestion={(qid) => removeQuestion(selected.id, qid)}
          onSave={saveModule}
          onClose={() => selectModule(null)}
        />
      ) : (
      <main className="work" data-state={modules.length === 0 ? 'empty' : 'ready'} aria-label="Gestion des modules">
        <div className="work__head">
          <div>
            <h1 className="work__title">Questionnaires</h1>
            <p className="work__sub">Assemble les modules qui rythment tes soirées.</p>
          </div>
          <div className="work__actions">
            {/* CHANTIER v4, décision 9.4 — LE CHEMIN DE RETOUR. Le volet de la
                console mène ici ; sans ce lien, le Studio est un cul-de-sac et
                l'animateur en repart par le bouton « précédent » du navigateur —
                le seul geste dont on ne maîtrise pas l'effet.
                La console restaure sa session au retour : le salon, ses joueurs et
                la manche en cours sont retrouvés (décision 9.6). */}
            <a className="button button--quiet" href="/host" data-action="studio:retour-animation"
              data-testid="studio-retour-animation">
              Retour à l'animation
            </a>
            {/* A15 — « la création d'un nouveau module devait passer par le code
                plutôt que par le chemin actuellement visible ». Un module n'est
                pas qu'un nom et une couleur : son TYPE commande des règles de jeu,
                un barème, un enchaînement d'écrans et des phrases de voix, tous
                écrits dans le code. Le bouton laissait croire qu'on pouvait en
                inventer un depuis le studio, alors qu'il ne savait produire qu'un
                quiz de plus.
                A16 — « Restaurer les questions de base », jugé inutile dans le
                parcours retenu, part avec lui. Le serveur garde sa route de
                restauration : c'est le chemin de récupération, côté code, comme
                pour la création. */}
          </div>
        </div>

        {remoteLoading ? (
          <div className="grid" aria-hidden="true">
            {[0, 1, 2].map((i) => <div className="skeleton" key={i} style={{ height: '180px' }} />)}
          </div>
        ) : modules.length === 0 ? (
          <div className="empty-state">
            <span style={{ color: 'var(--c-ink-3)' }} aria-hidden="true"><I.flame s={30} /></span>
            <h2 className="work__title">Aucun module</h2>
            {/* Sans bouton de création (A15), l'écran vide doit dire où aller —
                sinon il devient un cul-de-sac. */}
            <p className="work__sub">
              Les jeux sont déclarés dans le code. Si cette liste est vide, c'est
              que la bibliothèque n'a pas encore été semée : relance le serveur, ou
              demande une restauration des jeux livrés d'office.
            </p>
          </div>
        ) : (
          <section className="grid" aria-label="Liste des modules">
            {modules.map((m) => (
              <ModuleCard key={m.id} module={m} selected={m.id === selectedId}
                typeServeur={typesServeur[m.type]}
                onSelect={() => selectModule(m.id)} onEdit={() => selectModule(m.id)} />
            ))}
          </section>
        )}
      </main>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// E1 — Navigation latérale
// ---------------------------------------------------------------------------
function Sidebar({ modules, selectedId, mode, loading, onSelect, onAdd }) {
  const source = loading
    ? { cls: '', text: 'Chargement des banques…' }
    : mode === 'local'
      ? { cls: ' source--off', text: 'Hors ligne' }
      : { cls: ' source--ok', text: 'Synchronisé' };

  // E1 état global selon contrat maquette
  const e1State = loading ? 'loading' : modules.length === 0 ? 'empty' : mode === 'local' ? 'offline' : 'ready';

  return (
    <nav className="nav" data-state={e1State} aria-label="Navigation du studio">
      <div className="nav__brand">
        <span className="nav__mark" aria-hidden="true"><I.flame s={20} /></span>
        <span className="nav__name">Game Show<span className="nav__sub">Studio</span></span>
      </div>

      <div className={`source${source.cls}`} data-bind="banks.source" role="status">
        <span className="source__dot" aria-hidden="true" />
        <div>
          {source.text}
          {mode === 'local' && !loading ? (
            <p className="source__hint">
              Ta copie locale reste modifiable ; elle sera envoyée à la reconnexion.
            </p>
          ) : null}
        </div>
      </div>

      <p className="flabel">Modules</p>
      <div className="nav__list" data-bind="banks.modules">
        {loading ? (
          [0, 1, 2, 3].map((i) => <div className="skeleton" key={i} />)
        ) : modules.length === 0 ? (
          <p className="fhint">Aucun module pour l'instant.</p>
        ) : modules.map((m) => (
          <button key={m.id} type="button" className="nav__item" data-action="studio:selectModule"
            aria-current={m.id === selectedId ? 'true' : undefined} onClick={() => onSelect(m.id)}>
            <span className={`nav__swatch swatch--${m.color}`} aria-hidden="true"
              style={{ background: `var(--c-${m.color === 'fire' ? 'ember' : m.color === 'forest' ? 'moss' : m.color === 'flame' ? 'flame' : 'fern'})` }} />
            <span className="nav__item-name">{m.name}</span>
            <span className="nav__item-count">{m.questions.length}</span>
          </button>
        ))}
      </div>

      {/* Le bouton « Nouveau module » vivait ici aussi (A15). Un seul retrait sur
          trois aurait laissé le chemin ouvert par la porte de service. */}
    </nav>
  );
}

// ---------------------------------------------------------------------------
// E2 — Carte de module
// ---------------------------------------------------------------------------
// Le nombre d'énoncés que le serveur livre d'office pour « Cache-cache ». Il ne
// sert qu'à l'étiquette de la carte, avant que le catalogue ne soit chargé — la
// carte ne va pas chercher deux cents images pour écrire un nombre.
const GABARITS_CACHE_PAR_DEFAUT = 6;
// Même raison pour « Cueillette » : les dessins livrés avec le dépôt.
const DESSINS_PAR_DEFAUT = 50;

function ModuleCard({ module, selected, onEdit, typeServeur }) {
  const t = MODULE_TYPES[module.type] || MODULE_TYPES.quiz;
  const noQuestion = module.questions.length === 0;
  // LA DURÉE AFFICHÉE EST CELLE DU JEU. Quand le serveur l'impose, elle prime sur
  // celle de la banque — sans quoi la carte et l'éditeur annoncent deux nombres
  // différents pour la même chose, ce qui a été rapporté.
  const duree = typeServeur?.dureeS ?? module.duration;
  // « CACHE-CACHE » COMPTE SES GABARITS, PAS SES QUESTIONS. Sa banque tient dans
  // une entrée marquée du même champ `questions` ; la compter comme une question
  // afficherait « 1 question » pour six énoncés et deux cents images.
  const estModere = module.type === 'cache_cache';
  // « CUEILLETTE » COMPTE SES DESSINS. Cinquante tant que la banque n'a pas été
  // modérée — ceux du dépôt.
  const estDessin = module.type === 'cueillette';
  const nbDessins = estDessin ? (module.contenuCueillette?.dessins?.length ?? DESSINS_PAR_DEFAUT) : 0;
  const nbGabarits = estModere
    ? (module.contenuCache?.gabarits?.length ?? GABARITS_CACHE_PAR_DEFAUT)
    : 0;
  return (
    <article className={`mcard mcard--${module.color}${selected ? ' mcard--selected' : ''}`}
      data-state={noQuestion && !estModere && !estDessin ? 'no-question' : 'ready'}>
      <h2 className="mcard__name" data-bind="module.name">{module.name}</h2>
      <div className="mcard__caps">
        <span className="mcard__cap" data-bind="module.type">{t.label}</span>
        <span className="mcard__cap" data-bind="module.duration">{duree} s</span>
        <span className={`mcard__cap${noQuestion && !estModere && !estDessin ? ' mcard__cap--warn' : ''}`} data-bind="module.questionCount">
          {estDessin
            ? `${nbDessins} dessin${nbDessins > 1 ? 's' : ''}`
            : estModere
            ? `${nbGabarits} question${nbGabarits > 1 ? 's' : ''} modérée${nbGabarits > 1 ? 's' : ''}`
            : noQuestion ? 'Aucune question' : `${module.questions.length} question${module.questions.length > 1 ? 's' : ''}`}
        </span>
      </div>
      {estModere ? (
        /* « CACHE-CACHE » N'A PAS DE BANQUE ÉCRITE, ET POURTANT IL Y A À
           PRÉPARER. La carte disait « Aucune question — rien à préparer ici » :
           faux des deux côtés depuis la modération. Six énoncés et deux cents
           images se règlent dans cet éditeur ; la carte doit y conduire, pas en
           détourner. */
        <p className="mcard__note">Ses questions se tirent au sort. Énoncés, quotas et images se règlent ici.</p>
      ) : estDessin ? (
        <p className="mcard__note">La cible se choisit en direct. La banque de dessins se gère ici.</p>
      ) : MODULE_TYPES[module.type]?.direct ? (
        /* UN JEU EN DIRECT N'EST PAS UN JEU VIDE. Sa question — deux mots — se
           tape à l'antenne, au moment de lancer. Lui reprocher son absence de
           questions serait un contresens. */
        <p className="mcard__note">Sa question se saisit en direct, au lancement. Rien à préparer ici.</p>
      ) : noQuestion ? (
        <p className="mcard__note">Ce module ne sera pas jouable tant qu'il n'a pas de question.</p>
      ) : null}
      <div className="mcard__actions">
        <button className="button button--block" type="button" data-action="studio:editModule" onClick={onEdit}>
          {/* UN SEUL MOT, TOUJOURS LE MÊME. « Éditer » ici, « Ajouter des
              questions » là : deux libellés pour le même bouton, selon un état
              que l'animateur ne contrôle pas. */}
          Modifier
        </button>
      </div>
    </article>
  );
}

// Cinq questions par manche — le nombre que le serveur tire, et le plafond des
// quotas que le Studio laisse régler.
const QUESTIONS_PAR_MANCHE = 5;

// NEUF CASES, CHAQUE COULEUR UNE OU DEUX FOIS. Quatre couleurs ne couvrent que
// huit cases ; dix n'en remplissent que dix. Ces bornes ne sont pas un réglage,
// c'est l'arithmétique de la grille — le serveur les tient aussi.
const COULEURS_MIN = 5;
const COULEURS_MAX = 9;

// UNE VIGNETTE POUR LES LIGNES SANS IMAGE. Pointer sur un fichier qui n'existe
// pas ferait une requête perdue par ligne et l'icône brisée du navigateur ; un
// pixel transparent laisse voir la plaque claire, et le champ du chemin dit le
// reste.
const VIGNETTE_VIDE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// ---------------------------------------------------------------------------
// E3 bis — LA MODÉRATION DE « CACHE-CACHE »
// ---------------------------------------------------------------------------
//
// CE QUI A ÉTÉ DEMANDÉ : « il faudrait que j'aie accès aux questions possibles
// [...] la question avec ses variables [...] le nombre d'apparitions minimum et
// maximum par manche » et « accès à la base de données des images [...] son Nom
// et sa Couleur [...] modifier les informations et ajouter de nouvelle ligne ».
//
// CE QU'ON PEUT MODÉRER, ET CE QU'ON NE PEUT PAS. On réécrit l'énoncé d'une
// question, on change ses quotas, on l'éteint, on en ajoute une variante ; on ne
// peut pas inventer une FORME. « Quelle est la couleur de… » et « derrière quel
// numéro… » ne diffèrent pas par leur texte mais par ce que le serveur calcule —
// la bonne réponse, la liste de choix, la case à dévoiler. Le Studio le dit.
//
// LES VARIABLES SONT DES BALISES, comme demandé : `{objet}`, `{case}`, `{objetA}`.
// Elles sont remplies au tirage. Chaque forme n'accepte que les siennes, et le
// serveur les annonce — l'écran ne les recopie pas.
function ModerationCache({ contenu, catalogue, onChange, moduleId, entetesHote, catalogueRate }) {
  const gabarits = contenu?.gabarits?.length ? contenu.gabarits : (catalogue?.gabarits || []);
  const objets = contenu?.objets?.length ? contenu.objets : (catalogue?.objets || []);
  const couleurs = catalogue?.couleurs || [];
  const variables = catalogue?.variables || {};
  // Le libellé vient du serveur, avec le nom de code en dernier recours : une
  // forme ajoutée sans libellé se voit, elle ne disparaît pas.
  const libelles = catalogue?.libelles || {};
  const nomDeForme = (f) => libelles[f] || f;
  const [voirImages, setVoirImages] = useState(false);
  // DEUX CENTS LIGNES SANS FILTRE NE SE MODÈRENT PAS. À deux cents rangées dans
  // une fenêtre de quatre cent vingt pixels, atteindre une image précise demande
  // plus de cent écrans de défilement : la capacité demandée existerait sans être
  // utilisable. Le filtre porte sur l'identifiant, le nom et la couleur.
  const [filtre, setFiltre] = useState('');
  // LA PALETTE NE COMPTE PAS LA COULEUR RÉSERVÉE. Les quarante images noires
  // servent le mode « Classique » et lui seul ; les compter comme une sixième
  // couleur ferait refuser la banque — neuf cases n'admettent que cinq à neuf
  // couleurs, et la question « laquelle n'est présente qu'une fois ? » exige
  // exactement cinq.
  const reservee = catalogue?.couleurReservee || 'Noir';
  const palette = [...new Set(objets.map((o) => o.couleur).filter((c) => c && c !== reservee))];
  const nbReservees = objets.filter((o) => o.couleur === reservee).length;
  // L'ÉTAT DU DERNIER DÉPÔT, et de lui seul : un envoi à la fois. Deux fichiers
  // convertis en parallèle sur un téléphone d'animateur, c'est deux canevas de
  // 512 × 512 et un écran figé — pour un gain nul, puisqu'on dépose une image
  // après l'autre de toute façon.
  const [depot, setDepot] = useState(null);   // { id, etat: 'envoi'|'ok'|'erreur', message, durable }

  const poser = (champ, valeur) => onChange({
    kind: 'contenu-cache',
    gabarits: champ === 'gabarits' ? valeur : gabarits,
    objets: champ === 'objets' ? valeur : objets,
  });

  const majGabarit = (i, patch) => poser('gabarits', gabarits.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const majObjet = (i, patch) => poser('objets', objets.map((o, j) => (j === i ? { ...o, ...patch } : o)));

  // DÉPOSER UNE IMAGE SUR UNE LIGNE.
  //
  // L'IDENTIFIANT SE DÉDUIT DU NOM ET DE LA COULEUR, comme les deux cents icônes
  // du dépôt (`guitare-bleu`). C'est pour cela qu'on exige les deux AVANT le
  // fichier : sans eux l'image n'aurait pas de nom stable, et redéposer la même
  // paire accumulerait des copies orphelines au lieu de remplacer.
  const deposer = async (i, fichier) => {
    const o = objets[i];
    const id = identifiantDObjet(o.nom, o.couleur);
    if (!id) {
      setDepot({ id: o.id, etat: 'erreur', message: 'Renseigne le nom ET la couleur avant de déposer l\'image.' });
      return;
    }
    setDepot({ id: o.id, etat: 'envoi', message: 'Conversion…' });
    try {
      const { dataUrl, octets } = await preparerImage(fichier);
      const res = await fetch('/api/cache/image', {
        method: 'POST',
        // MÊME EN-TÊTE QUE LE RESTE DU STUDIO. Cette route est derrière
        // `requireHost` : sans lui, tout dépôt répond 403 en production.
        headers: await entetesHote(),
        body: JSON.stringify({ id, webp: dataUrl }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        // LES DEUX REFUS QUE L'ANIMATEUR PEUT CORRIGER LUI-MÊME, dits en clair.
        // Un code d'état seul l'enverrait chercher la cause du mauvais côté.
        if (res.status === 403) throw new Error("Ta session d'animateur a expiré. Reconnecte-toi, puis redépose.");
        if (res.status === 413) throw new Error('Image trop lourde pour le serveur. Choisis-en une plus petite.');
        throw new Error(detail.detail || detail.error || `refus du serveur (${res.status})`);
      }
      const recu = await res.json();
      majObjet(i, { id, src: recu.src });
      setDepot({
        id, etat: 'ok', durable: recu.durable,
        message: `Déposée — ${Math.round(octets / 1024)} ko. N'oublie pas « Enregistrer ».`,
      });
    } catch (err) {
      setDepot({ id: o.id, etat: 'erreur', message: err.message || 'Dépôt impossible.' });
    }
  };

  return (
    <>
      {/* UN PANNEAU VIDE NE DOIT JAMAIS PASSER POUR UN PANNEAU SANS CONTENU.
          Si le catalogue n'est pas arrivé, l'écran affiche zéro question et zéro
          image — exactement comme une banque qu'on aurait effacée. On le dit. */}
      {catalogueRate ? (
        <p className="save-state save-state--failed" role="alert" data-testid="cache-catalogue-rate">
          {catalogueRate}
        </p>
      ) : null}

      <div className="fgroup" data-testid="cache-gabarits">
        <span className="flabel">Questions possibles ({gabarits.length})</span>
        <p className="fhint">
          Les accolades sont des variables, remplies au tirage. Le minimum et le
          maximum comptent les apparitions dans une manche de cinq questions.
        </p>
        <div className="cmod">
          {gabarits.map((g, i) => (
            <div className="cmod__ligne" key={g.id}>
              <div className="cmod__tete">
                <span className="cmod__forme">{nomDeForme(g.forme)}</span>
                <span className="cmod__vars">{(variables[g.forme] || []).join(' ') || 'aucune variable'}</span>
                <label className="cmod__actif">
                  <input type="checkbox" checked={g.actif !== false}
                    onChange={(e) => majGabarit(i, { actif: e.target.checked })} />
                  <span>Active</span>
                </label>
              </div>
              <input className="input" type="text" value={g.gabarit}
                aria-label={`Énoncé de ${nomDeForme(g.forme)}`}
                onChange={(e) => majGabarit(i, { gabarit: e.target.value })} />
              <div className="cmod__quotas">
                <label className="cmod__quota">
                  <span className="flabel">Min</span>
                  <input className="input" type="number" min="0" max="5" value={g.min}
                    onChange={(e) => majGabarit(i, { min: Number(e.target.value) || 0 })} />
                </label>
                <label className="cmod__quota">
                  <span className="flabel">Max</span>
                  <input className="input" type="number" min="0" max="5" value={g.max}
                    onChange={(e) => majGabarit(i, { max: Number(e.target.value) || 0 })} />
                </label>
                <button className="qrow__btn qrow__btn--danger" type="button"
                  aria-label={`Supprimer la question ${i + 1}`}
                  onClick={() => poser('gabarits', gabarits.filter((_, j) => j !== i))}>
                  <I.trash s={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
        {/* AJOUTER UNE QUESTION, C'EST CHOISIR UNE FORME. Le reste — l'énoncé, les
            quotas — se règle ensuite, ligne par ligne. */}
        <div className="cmod__ajouts">
          {Object.keys(variables).map((forme) => (
            <button className="button button--quiet" key={forme} type="button"
              data-testid={`cache-ajouter-${forme}`}
              onClick={() => poser('gabarits', [...gabarits, {
                id: `g-${forme}-${Date.now().toString(36)}`,
                forme,
                gabarit: (catalogue?.gabarits || []).find((x) => x.forme === forme)?.gabarit || '',
                min: 0, max: 1, actif: true,
              }])}>
              <I.plus s={16} /> {nomDeForme(forme)}
            </button>
          ))}
        </div>
      </div>

      <div className="fgroup" data-testid="cache-objets">
        <span className="flabel">Base d'images ({objets.length})</span>
        <p className="fhint">
          Le nom et la couleur sont la matière des questions : les changer ici
          change ce que le jeu demande.
        </p>
        {/* LA PALETTE EST UN FAIT DE LA BANQUE, PAS UN RÉGLAGE. On l'affiche
            parce qu'elle commande deux règles du jeu — le nombre de couleurs
            admissibles, et la possibilité même de la question « quelle couleur
            n'est présente qu'une seule fois ? ». */}
        <p className="fhint" data-testid="cache-palette">
          Palette : {palette.length ? palette.join(' · ') : 'aucune'} ({palette.length}).
          {nbReservees ? ` Plus ${nbReservees} image${nbReservees > 1 ? 's' : ''} « ${reservee} », réservée${nbReservees > 1 ? 's' : ''} au mode Classique.` : ''}
          {palette.length === 5
            ? ' Cinq couleurs : la question « présente une seule fois » est posable.'
            : ` Neuf cases, chaque couleur une ou deux fois : il en faut de ${COULEURS_MIN} à ${COULEURS_MAX}.`}
        </p>
        <button className="button button--quiet" type="button" data-testid="cache-voir-images"
          onClick={() => setVoirImages((v) => !v)}>
          {voirImages ? 'Replier la base' : `Ouvrir la base (${objets.length} images)`}
        </button>
        {voirImages ? (
          <>
          <input className="input" type="text" value={filtre} aria-label="Filtrer la base d'images"
            placeholder="Filtrer par nom, couleur ou identifiant"
            onChange={(e) => setFiltre(e.target.value)} />
          <datalist id={`teintes-${moduleId}`}>
            {palette.map((c) => <option key={c} value={c} />)}
          </datalist>
          <div className="cmod cmod--images">
            {/* LE FILTRE CACHE DES LIGNES, IL N'EN SUPPRIME AUCUNE. L'indice `i`
                reste celui de la liste complète : une modification faite sur une
                ligne filtrée écrit au bon endroit. */}
            {objets.map((o, i) => [o, i]).filter(([o]) => {
              const q = filtre.trim().toLowerCase();
              if (!q) return true;
              return `${o.id} ${o.nom} ${o.couleur}`.toLowerCase().includes(q);
            }).map(([o, i]) => (
              <div className="cmod__objet" key={o.id}>
                <img className="cmod__vignette" src={o.src || VIGNETTE_VIDE} alt="" loading="lazy" />
                <div className="cmod__tete">
                  <span className="cmod__id" title={o.id}>{o.id}</span>
                  <button className="qrow__btn qrow__btn--danger" type="button"
                    aria-label={`Retirer ${o.id}`}
                    onClick={() => poser('objets', objets.filter((_, j) => j !== i))}>
                    <I.trash s={16} />
                  </button>
                </div>
                <input className="input" type="text" value={o.nom} aria-label={`Nom de ${o.id}`}
                  placeholder="Nom" onChange={(e) => majObjet(i, { nom: e.target.value })} />
                {/* CHAMP LIBRE, ET NON UNE LISTE FERMÉE. Une liste ne laisserait
                    que choisir parmi les couleurs existantes : impossible d'en
                    CODIFIER une nouvelle, ce qui est précisément ce qu'on demande
                    à une base modérable. La liste des couleurs déjà employées est
                    proposée en suggestion — on pioche ou on invente. */}
                <input className="input" type="text" value={o.couleur} list={`teintes-${moduleId}`}
                  aria-label={`Couleur de ${o.id}`} placeholder="Couleur"
                  onChange={(e) => majObjet(i, { couleur: e.target.value })} />
                {/* LE CHEMIN DE L'IMAGE EST VISIBLE ET MODIFIABLE, parce que le
                    Studio NE SAIT PAS envoyer un fichier : il n'y a pas de route
                    pour cela, et prétendre le contraire ferait ajouter des lignes
                    sans image que rien ne signalerait avant l'antenne. */}
                <input className="input input--mono" type="text" value={o.src || ''}
                  aria-label={`Image de ${o.id}`} placeholder="/objets/mon-image.webp"
                  onChange={(e) => majObjet(i, { src: e.target.value })} />
                {/* LE DÉPÔT DE FICHIER. Le champ natif est masqué et habillé : son
                    rendu par défaut change d'un navigateur à l'autre et n'accepte
                    ni la grille ni les jetons du système. */}
                <label className="cmod__depot">
                  <input type="file" accept="image/*" aria-label={`Déposer une image pour ${o.id}`}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) deposer(i, f); }} />
                  <I.plus s={14} />
                  <span>{o.src ? 'Remplacer l\'image' : 'Déposer une image'}</span>
                </label>
                {depot && depot.id === o.id ? (
                  <p className={`cmod__etat cmod__etat--${depot.etat}`} role="status">
                    {depot.message}
                    {depot.etat === 'ok' && depot.durable === false
                      // UN RANGEMENT QUI S'EFFACE NE DOIT PAS PASSER POUR UN RANGEMENT.
                      ? ' Attention : rangée sur le disque local, elle ne survivra pas à un redémarrage du serveur.'
                      : ''}
                  </p>
                ) : null}
              </div>
            ))}
            {objets.length && !objets.some((o) => `${o.id} ${o.nom} ${o.couleur}`.toLowerCase()
              .includes(filtre.trim().toLowerCase()))
              ? <p className="fhint">Aucune image ne correspond à ce filtre.</p> : null}
            <button className="qadd" type="button" data-testid="cache-ajouter-objet"
              onClick={() => poser('objets', [...objets, {
                id: `obj-${Date.now().toString(36)}`, nom: '', couleur: couleurs[0] || 'Bleu', src: '',
              }])}>
              <I.plus s={16} />
              <span>Ajouter une image</span>
            </button>
            <p className="fhint">
              Le fichier doit déjà être servi par le jeu. Le Studio règle le nom, la
              couleur et le chemin ; il n'envoie pas de fichier.
            </p>
          </div>
          </>
        ) : null}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// E3 ter — LA BANQUE DE DESSINS DE « CUEILLETTE »
// ---------------------------------------------------------------------------
//
// CE QUI A ÉTÉ DEMANDÉ (26/09) : « le même mode de gestion d'images que dans
// Cache-cache. Au cas où on aimerait rajouter ou modifier les images, il faut
// qu'on puisse gérer la banque d'images pour le jeu. »
//
// LE MÊME GESTE QUE LA BASE D'IMAGES DE « CACHE-CACHE » : une ligne par image,
// son nom, son rangement, un dépôt de fichier, un filtre, un ajout. Le rangement
// est ici la FAMILLE — ce qui fait les onglets de la console quand l'animateur
// choisit sa cible — là où « Cache-cache » range par couleur.
//
// CE QUE LE DÉPÔT FAIT DE PLUS : il PRÉPARE le dessin comme les cinquante
// d'origine (recadré sur l'encre, carré, 512 px) et calcule sa GRILLE de
// comparaison — sans elle, le jeu ne saurait pas noter les joueurs. Voir
// `imageDessin.js`.
function BanqueCueillette({ contenu, catalogue, catalogueRate, moduleId, entetesHote, onChange }) {
  const nomsFamilles = new Map((catalogue?.familles || []).map((f) => [f.cle, f.nom]));
  const nomFamille = (f) => nomsFamilles.get(f) || f || '';
  // TANT QUE LA BANQUE N'A PAS ÉTÉ MODÉRÉE, ON MONTRE CELLE QUE LE JEU JOUE : les
  // cinquante du dépôt. La première modification l'écrit en entier dans le
  // module — ce qui en fait la banque de CE jeu, désormais.
  const dessins = contenu?.dessins?.length
    ? contenu.dessins
    : (catalogue?.dessins || []).map((d) => ({ id: d.id, nom: d.nom, famille: nomFamille(d.famille), src: d.src }));
  const familles = [...new Set(dessins.map((d) => nomFamille(d.famille)).filter(Boolean))];
  const [filtre, setFiltre] = useState('');
  const [depot, setDepot] = useState(null);   // { id, etat: 'envoi'|'ok'|'erreur', message, durable }

  // LES COMPTEURS SURVIVENT À TOUTE MODIFICATION DE LA BANQUE. `poser`
  // réécrivait l'entrée en entier : renommer un dessin aurait effacé le
  // nombre de fois où CHAQUE image a été posée, en silence.
  const poser = (liste, poses) => onChange({
    kind: MARQUE_CUEILLETTE,
    dessins: liste,
    poses: poses !== undefined ? poses : (contenu?.poses || {}),
  });
  const maj = (i, patch) => poser(dessins.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  // Le compteur d'une image, modifiable comme celui d'une question.
  const posesDe = (d) => Math.max(0, Math.floor(Number(contenu?.poses?.[d.id])) || 0);
  const majPoses = (d, valeur) => {
    const n = Math.floor(Number(valeur));
    poser(dessins, { ...(contenu?.poses || {}), [d.id]: Number.isFinite(n) && n > 0 ? n : 0 });
  };

  const deposer = async (i, fichier) => {
    const d = dessins[i];
    setDepot({ id: d.id, etat: 'envoi', message: 'Préparation du dessin…' });
    try {
      const { dataUrl, octets, grille } = await preparerDessin(fichier);
      // UN FICHIER PAR LIGNE, TOUJOURS LE MÊME : redéposer remplace l'image au
      // lieu d'accumuler des copies orphelines. Le paramètre `v` force l'écran à
      // relire la nouvelle — l'adresse, elle, n'a pas changé.
      const fichierId = `cueillette-${String(d.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
      const res = await fetch('/api/cache/image', {
        method: 'POST',
        // MÊME EN-TÊTE QUE LE RESTE DU STUDIO : sans lui, 403 en production.
        headers: await entetesHote(),
        body: JSON.stringify({ id: fichierId, webp: dataUrl }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        if (res.status === 403) throw new Error("Ta session d'animateur a expiré. Reconnecte-toi, puis redépose.");
        if (res.status === 413) throw new Error('Image trop lourde pour le serveur. Choisis-en une plus petite.');
        throw new Error(detail.detail || detail.error || `refus du serveur (${res.status})`);
      }
      const recu = await res.json();
      maj(i, { src: `${recu.src}${recu.src.includes('?') ? '&' : '?'}v=${Date.now().toString(36)}`, grille });
      setDepot({
        id: d.id, etat: 'ok', durable: recu.durable,
        message: `Déposé — ${Math.round(octets / 1024)} ko, grille de comparaison calculée. N'oublie pas « Enregistrer ».`,
      });
    } catch (err) {
      setDepot({ id: d.id, etat: 'erreur', message: err.message || 'Dépôt impossible.' });
    }
  };

  const q = filtre.trim().toLowerCase();
  const lignes = dessins.map((d, i) => [d, i])
    .filter(([d]) => !q || `${d.id} ${d.nom} ${nomFamille(d.famille)}`.toLowerCase().includes(q));

  return (
    <>
      {catalogueRate ? (
        <p className="save-state save-state--failed" role="alert" data-testid="cueillette-catalogue-rate">
          {catalogueRate}
        </p>
      ) : null}
      <div className="fgroup" data-testid="cueillette-dessins">
        <span className="flabel">Banque de dessins ({dessins.length})</span>
        <p className="fhint">
          La famille range les dessins en onglets sur la console, quand tu choisis la
          cible. Un dessin déposé est recadré et mis au carré comme ceux d'origine.
        </p>
        <p className="fhint" data-testid="cueillette-familles">
          Familles : {familles.length ? familles.join(' · ') : 'aucune'} ({familles.length}).
        </p>
        <input className="input" type="text" value={filtre} aria-label="Filtrer la banque de dessins"
          placeholder="Filtrer par nom ou famille" onChange={(e) => setFiltre(e.target.value)} />
        <datalist id={`familles-${moduleId}`}>
          {familles.map((f) => <option key={f} value={f} />)}
        </datalist>
        <div className="cmod cmod--images">
          {lignes.map(([d, i]) => (
            <div className="cmod__objet" key={d.id} data-testid="cueillette-ligne">
              <img className="cmod__vignette" src={d.src || VIGNETTE_VIDE} alt="" loading="lazy" />
              <div className="cmod__tete">
                <span className="cmod__id" title={d.id}>{d.nom || 'Nouveau dessin'}</span>
                {/* LE COMPTEUR DE L'IMAGE (02/11). Pour Cueillette, c'est
                    l'image qui se compte, pas la question : le jeu n'a qu'une
                    entrée de banque, et elle n'aurait rien dit d'autre que le
                    nombre de manches jouées. */}
                <label className="cmod__poses">
                  <span className="cmod__poses-label">Déjà posée</span>
                  <input className="input" type="number" min="0" step="1" inputMode="numeric"
                    data-testid={`cueillette-poses-${d.id}`}
                    aria-label={`Nombre de fois où ${d.nom || d.id} a été posée`}
                    value={posesDe(d)}
                    onChange={(e) => majPoses(d, e.target.value)} />
                </label>
                <button className="qrow__btn qrow__btn--danger" type="button"
                  aria-label={`Retirer ${d.nom || d.id}`}
                  onClick={() => poser(dessins.filter((_, j) => j !== i))}>
                  <I.trash s={16} />
                </button>
              </div>
              <input className="input" type="text" value={d.nom} aria-label={`Nom de ${d.nom || d.id}`}
                placeholder="Nom — c'est lui qu'on annonce à la révélation"
                onChange={(e) => maj(i, { nom: e.target.value })} />
              {/* CHAMP LIBRE, comme la couleur de « Cache-cache » : on pioche une
                  famille existante ou on en crée une. */}
              <input className="input" type="text" value={nomFamille(d.famille)} list={`familles-${moduleId}`}
                aria-label={`Famille de ${d.nom || d.id}`} placeholder="Famille"
                onChange={(e) => maj(i, { famille: e.target.value })} />
              <label className="cmod__depot">
                <input type="file" accept="image/*" aria-label={`Déposer une image pour ${d.nom || d.id}`}
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) deposer(i, f); }} />
                <I.plus s={14} />
                <span>{d.src ? 'Remplacer le dessin' : 'Déposer le dessin'}</span>
              </label>
              {!d.src ? (
                <p className="cmod__etat cmod__etat--erreur">Pas encore d'image : ce dessin ne peut pas être joué.</p>
              ) : null}
              {depot && depot.id === d.id ? (
                <p className={`cmod__etat cmod__etat--${depot.etat}`} role="status">
                  {depot.message}
                  {depot.etat === 'ok' && depot.durable === false
                    ? ' Attention : rangé sur le disque local, il ne survivra pas à un redémarrage du serveur.'
                    : ''}
                </p>
              ) : null}
            </div>
          ))}
          {dessins.length && !lignes.length ? <p className="fhint">Aucun dessin ne correspond à ce filtre.</p> : null}
          <button className="qadd" type="button" data-testid="cueillette-ajouter"
            onClick={() => { setFiltre(''); poser([...dessins, { id: uid('dessin'), nom: '', famille: familles[0] || '', src: '' }]); }}>
            <I.plus s={16} />
            <span>Ajouter un dessin</span>
          </button>
        </div>
      </div>
    </>
  );
}

// CE QUI A ÉTÉ DEMANDÉ (16/11) : « Cette base de données doit être accessible
// quelque part dans le Studio afin d'être ajustée à tout moment. »
//
// LA BASE DE PAYS DE « FRONTIÈRES ». Une ligne par pays, et sur cette ligne TOUT
// ce que le jeu lit de lui : son nom — la réponse —, sa difficulté — l'onglet où
// l'animateur le trouvera à l'antenne —, les quatre indices dévoilés de dix en
// dix secondes, son compteur de passages, et sa carte.
//
// POURQUOI LES QUATRE INDICES SONT QUATRE CHAMPS SÉPARÉS, et non un bloc de
// texte : le serveur les pousse un par un, à la seconde, et chacun va dans sa
// case sur l'écran du joueur. Un seul champ obligerait le serveur à les découper,
// et une virgule oubliée ferait fuiter la taille au moment du continent.
//
// ON NE MONTRE PAS CENT SOIXANTE-QUINZE LIGNES D'UN COUP. Chacune porte sept
// champs : les afficher toutes ferait mille quatre cents champs dans la page, et
// chaque frappe au clavier les redessinerait tous. Les onglets de difficulté —
// les mêmes qu'à l'antenne — et le filtre sont donc la façon normale de
// naviguer, et le nombre affiché est borné, en le DISANT.
const PAYS_AFFICHES_MAX = 40;

// LES PAGES D'UNE BASE (22/12). Avant : 40 lignes, le reste invisible.
// Une ville ajoutée tombait au-delà : introuvable. Ici, on feuillette tout.
function PagesDeBanque({ page, total, parPage, mot, testid, onPage }) {
  const pages = Math.max(1, Math.ceil(total / parPage));
  // Rien à feuilleter : on dit juste le compte.
  if (pages === 1) {
    return <p className="fhint" data-testid={testid}>{total} {mot} affiché{total > 1 ? 's' : ''}.</p>;
  }
  const de = page * parPage + 1;
  const a = Math.min(total, (page + 1) * parPage);
  return (
    <div className="pages-banque" data-testid={testid}>
      <button className="button button--quiet" type="button" disabled={page === 0}
        data-testid={`${testid}-prec`} onClick={() => onPage(page - 1)}>
        ← Précédents
      </button>
      <span className="fhint">{mot[0].toUpperCase()}{mot.slice(1)} {de} à {a} sur {total} · page {page + 1} sur {pages}</span>
      <button className="button button--quiet" type="button" disabled={page >= pages - 1}
        data-testid={`${testid}-suiv`} onClick={() => onPage(page + 1)}>
        Suivants →
      </button>
    </div>
  );
}

// La page tenue dans les bornes : un filtre peut réduire la liste sous elle.
const pageBornee = (page, total, parPage) => Math.min(page, Math.max(0, Math.ceil(total / parPage) - 1));

function BanqueFrontieres({ contenu, catalogue, catalogueRate, entetesHote, onChange }) {
  // TANT QUE LA BASE N'A PAS ÉTÉ MODÉRÉE, ON MONTRE CELLE QUE LE JEU JOUE : les
  // cent soixante-quinze du dépôt. La première modification l'écrit en entier
  // dans le module — ce qui en fait la base de CE jeu, désormais. Même geste que
  // « Cueillette », pour la même raison : l'animateur doit voir ce qui tourne,
  // pas une liste vide qui laisserait croire que le jeu n'a pas de contenu.
  const pays = contenu?.pays?.length ? contenu.pays : (catalogue?.pays || []);
  const difficultes = catalogue?.difficultes?.length ? catalogue.difficultes : [1, 2, 3, 4];
  const [onglet, setOnglet] = useState('toutes');
  const [filtre, setFiltre] = useState('');
  // La page vue. Revient à la première quand l'onglet ou le filtre change.
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [onglet, filtre]);
  const [depot, setDepot] = useState(null);   // { id, etat: 'envoi'|'ok'|'erreur', message, durable }

  // LES COMPTEURS SURVIVENT À TOUTE MODIFICATION DE LA BASE, exactement comme
  // ceux de « Cueillette » : `poser` réécrit la liste en entier, et sans ce
  // report renommer un pays effacerait en silence le nombre de fois où il a été
  // joué — donc la préférence aux moins joués, donc le tirage.
  const poser = (liste, poses) => onChange({
    kind: MARQUE_FRONTIERES,
    pays: liste,
    poses: poses !== undefined ? poses : (contenu?.poses || {}),
  });
  const maj = (i, patch) => poser(pays.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const posesDunPays = (p) => Math.max(0, Math.floor(Number(contenu?.poses?.[p.id])) || 0);
  const majPoses = (p, valeur) => {
    const n = Math.floor(Number(valeur));
    poser(pays, { ...(contenu?.poses || {}), [p.id]: Number.isFinite(n) && n > 0 ? n : 0 });
  };

  // LA CARTE D'UN PAYS. Les cent soixante-quinze du dépôt ont la leur par leur
  // identifiant ; un pays ajouté à la main n'a que celle qu'on lui dépose.
  const deposer = async (i, fichier) => {
    const p = pays[i];
    setDepot({ id: p.id, etat: 'envoi', message: 'Conversion de la carte…' });
    try {
      // `preparerImage` convertit en WebP et détoure par les bords — ce qui, sur
      // une carte posée sur un fond uni, isole le pays comme les cartes du dépôt.
      const { dataUrl, octets } = await preparerImage(fichier);
      // UN FICHIER PAR PAYS, TOUJOURS LE MÊME : redéposer remplace la carte au
      // lieu d'accumuler des copies orphelines. Le paramètre `v` force l'écran à
      // relire la nouvelle — l'adresse, elle, n'a pas changé.
      const fichierId = `frontieres-${String(p.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
      const res = await fetch('/api/cache/image', {
        method: 'POST',
        // MÊME EN-TÊTE QUE LE RESTE DU STUDIO : sans lui, 403 en production.
        headers: await entetesHote(),
        body: JSON.stringify({ id: fichierId, webp: dataUrl }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        if (res.status === 403) throw new Error("Ta session d'animateur a expiré. Reconnecte-toi, puis redépose.");
        if (res.status === 413) throw new Error('Carte trop lourde pour le serveur. Choisis-en une plus petite.');
        throw new Error(detail.detail || detail.error || `refus du serveur (${res.status})`);
      }
      const recu = await res.json();
      maj(i, { src: `${recu.src}${recu.src.includes('?') ? '&' : '?'}v=${Date.now().toString(36)}` });
      setDepot({
        id: p.id, etat: 'ok', durable: recu.durable,
        message: `Déposée — ${Math.round(octets / 1024)} ko. N'oublie pas « Enregistrer ».`,
      });
    } catch (err) {
      setDepot({ id: p.id, etat: 'erreur', message: err.message || 'Dépôt impossible.' });
    }
  };

  const q = filtre.trim().toLowerCase();
  const retenus = pays.map((p, i) => [p, i]).filter(([p]) => {
    if (onglet !== 'toutes' && Number(p.difficulte) !== Number(onglet)) return false;
    return !q || `${p.nom} ${p.continent} ${p.frontaliers}`.toLowerCase().includes(q);
  });
  const pageVue = pageBornee(page, retenus.length, PAYS_AFFICHES_MAX);
  const lignes = retenus.slice(pageVue * PAYS_AFFICHES_MAX, (pageVue + 1) * PAYS_AFFICHES_MAX);
  const compteDe = (d) => pays.filter((p) => Number(p.difficulte) === d).length;
  const pages = (suffixe) => (
    <PagesDeBanque page={pageVue} total={retenus.length} parPage={PAYS_AFFICHES_MAX} mot="pays"
      testid={`frontieres-compte${suffixe}`} onPage={setPage} />
  );

  return (
    <>
      {catalogueRate ? (
        <p className="save-state save-state--failed" role="alert" data-testid="frontieres-catalogue-rate">
          {catalogueRate}
        </p>
      ) : null}
      <div className="fgroup" data-testid="frontieres-base">
        <span className="flabel">Base de pays ({pays.length})</span>
        <p className="fhint">
          La difficulté range les pays en onglets sur la console, quand tu choisis la
          cible. Les quatre indices se dévoilent aux joueurs à 10, 20, 30 et 40 secondes,
          dans cet ordre.
        </p>
        {/* LES MÊMES ONGLETS QU'À L'ANTENNE : l'animateur qui prépare sa base la
            voit rangée comme il la retrouvera en direct. */}
        <div className="sections" role="tablist" aria-label="Difficultés" data-testid="frontieres-difficultes">
          <button type="button" role="tab" className="sections__onglet"
            aria-selected={onglet === 'toutes'} data-testid="frontieres-onglet-toutes"
            onClick={() => setOnglet('toutes')}>
            Toutes <span className="sections__compte">{pays.length}</span>
          </button>
          {difficultes.map((d) => (
            <button key={d} type="button" role="tab" className="sections__onglet"
              aria-selected={Number(onglet) === d} data-testid={`frontieres-onglet-${d}`}
              onClick={() => setOnglet(d)}>
              Difficulté {d} <span className="sections__compte">{compteDe(d)}</span>
            </button>
          ))}
        </div>
        <input className="input" type="text" value={filtre} aria-label="Filtrer la base de pays"
          placeholder="Filtrer par nom, continent ou pays frontalier"
          onChange={(e) => setFiltre(e.target.value)} />
        {/* 40 pays par page ; les autres se feuillettent. */}
        {pages('')}
        <div className="cmod cmod--images">
          {lignes.map(([p, i]) => (
            <div className="cmod__objet" key={p.id} data-testid="frontieres-ligne">
              <img className="cmod__vignette" src={p.src || VIGNETTE_VIDE} alt="" loading="lazy" />
              <div className="cmod__tete">
                <span className="cmod__id" title={p.id}>{p.nom || 'Nouveau pays'}</span>
                <label className="cmod__poses">
                  <span className="cmod__poses-label">Déjà joué</span>
                  <input className="input" type="number" min="0" step="1" inputMode="numeric"
                    data-testid={`frontieres-poses-${p.id}`}
                    aria-label={`Nombre de fois où ${p.nom || p.id} a été joué`}
                    value={posesDunPays(p)}
                    onChange={(e) => majPoses(p, e.target.value)} />
                </label>
                <button className="qrow__btn qrow__btn--danger" type="button"
                  aria-label={`Retirer ${p.nom || p.id}`}
                  onClick={() => poser(pays.filter((_, j) => j !== i))}>
                  <I.trash s={16} />
                </button>
              </div>
              <input className="input" type="text" value={p.nom || ''} aria-label={`Nom de ${p.nom || p.id}`}
                placeholder="Nom du pays — c'est la réponse attendue"
                onChange={(e) => maj(i, { nom: e.target.value })} />
              {/* LA DIFFICULTÉ EST UN CHOIX FERMÉ, pas un champ libre : le
                  serveur ne connaît que ces quatre valeurs, et une cinquième
                  écrite à la main rendrait le pays introuvable à l'antenne. */}
              <label className="cmod__champ">
                <span className="cmod__champ-label">Difficulté</span>
                <select className="input" value={Number(p.difficulte) || 1}
                  aria-label={`Difficulté de ${p.nom || p.id}`}
                  onChange={(e) => maj(i, { difficulte: Number(e.target.value) })}>
                  {difficultes.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
              <input className="input" type="text" value={p.continent || ''}
                aria-label={`Continent de ${p.nom || p.id}`} placeholder="Indice 1 — continent (10 s)"
                onChange={(e) => maj(i, { continent: e.target.value })} />
              <div className="cmod__paire">
                <input className="input" type="text" value={p.longueur || ''}
                  aria-label={`Longueur de ${p.nom || p.id}`} placeholder="Indice 2 — longueur (20 s)"
                  onChange={(e) => maj(i, { longueur: e.target.value })} />
                <input className="input" type="text" value={p.largeur || ''}
                  aria-label={`Largeur de ${p.nom || p.id}`} placeholder="Indice 2 — largeur"
                  onChange={(e) => maj(i, { largeur: e.target.value })} />
              </div>
              <input className="input" type="text" value={p.frontaliers || ''}
                aria-label={`Pays frontaliers de ${p.nom || p.id}`} placeholder="Indice 3 — pays frontaliers (30 s)"
                onChange={(e) => maj(i, { frontaliers: e.target.value })} />
              <input className="input" type="text" value={p.initiale || ''}
                aria-label={`Initiale de ${p.nom || p.id}`} placeholder="Indice 4 — initiale (40 s)"
                onChange={(e) => maj(i, { initiale: e.target.value })} />
              <label className="cmod__depot">
                <input type="file" accept="image/*" aria-label={`Déposer une carte pour ${p.nom || p.id}`}
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) deposer(i, f); }} />
                <I.plus s={14} />
                <span>{p.src ? 'Remplacer la carte' : 'Déposer une carte'}</span>
              </label>
              {/* UN PAYS SANS CARTE EST INJOUABLE, et c'est invisible autrement :
                  les pays du dépôt tirent leur carte de leur identifiant, donc
                  l'absence de `src` n'est un défaut que pour un pays ajouté. */}
              {!p.src && !String(p.id || '').match(/^f\d{3}$/) ? (
                <p className="cmod__etat cmod__etat--erreur">Pas encore de carte : ce pays ne peut pas être joué.</p>
              ) : null}
              {depot && depot.id === p.id ? (
                <p className={`cmod__etat cmod__etat--${depot.etat}`} role="status">
                  {depot.message}
                  {depot.etat === 'ok' && depot.durable === false
                    ? ' Attention : rangée sur le disque local, elle ne survivra pas à un redémarrage du serveur.'
                    : ''}
                </p>
              ) : null}
            </div>
          ))}
          {pays.length && !retenus.length ? <p className="fhint">Aucun pays ne correspond à ce filtre.</p> : null}
          {retenus.length > PAYS_AFFICHES_MAX ? pages('-bas') : null}
          <button className="qadd" type="button" data-testid="frontieres-ajouter"
            onClick={() => {
              setFiltre('');
              setPage(0);
              const d = onglet === 'toutes' ? difficultes[0] : Number(onglet);
              // EN TÊTE de la base : le nouveau pays apparaît en haut de la page 1.
              poser([{
                id: uid('pays'), nom: '', difficulte: d,
                continent: '', longueur: '', largeur: '', frontaliers: '', initiale: '', src: '',
              }, ...pays]);
            }}>
            <I.plus s={16} />
            <span>Ajouter un pays</span>
          </button>
        </div>
      </div>
    </>
  );
}

// « CHASSE AUX ÉTOILES » — LES RÉGLAGES DES QUATRE COMBINAISONS.
//
// « Les paramètres doivent être centralisés et faciles à ajuster dans le
// studio. » Quatre blocs — Ciel étoilé et Chasse, Facile et Difficile —, chacun
// avec ce qui le définit : combien d'étoiles, combien de temps chacune reste
// allumée, ce qu'elle vaut, et le plafond (Ciel) ou les pauses (Chasse).
//
// SOUS CHAQUE BLOC, CE QUE CES RÉGLAGES PERMETTENT VRAIMENT : le maximum de
// points, et un avertissement quand le nombre d'étoiles ne tient pas dans la
// fenêtre — le document d'origine en contenait un, et c'est de l'arithmétique,
// pas une affaire de goût (voir `REGLAGES_ETOILES` côté serveur).
//
// LA CAPACITÉ EST CALCULÉE ICI PAR LA MÊME FORMULE QUE LE SERVEUR
// (`capaciteEtoiles`) — un contrôle unitaire confronte les deux, pour que le
// Studio ne promette jamais autre chose que ce que le jeu fera.
const CHAMPS_ETOILES = {
  ciel: [
    ['nombre', 'Étoiles', 1, 1], ['duree', 'Allumée (s)', 0.1, 0.2], ['simultanees', 'Au plus en même temps', 1, 1],
    ['points', 'Points par étoile', 1, 0], ['debut', 'Fenêtre : début (s)', 0.1, 0], ['fin', 'Fenêtre : fin (s)', 0.1, 1],
  ],
  chasse: [
    ['nombre', 'Étoiles', 1, 1], ['duree', 'Allumée (s)', 0.1, 0.2], ['pauseMin', 'Pause min. (s)', 0.1, 0],
    ['pauseMax', 'Pause max. (s)', 0.1, 0], ['points', 'Points par étoile', 1, 0],
    ['debut', 'Fenêtre : début (s)', 0.1, 0], ['fin', 'Fenêtre : fin (s)', 0.1, 1],
  ],
};
function reglagesComplets(contenu, defauts) {
  const sortie = [];
  for (const { cle: mode } of defauts.modes) {
    for (const { cle: niveau } of defauts.niveaux) {
      const d = defauts.reglages[mode][niveau];
      const l = contenu?.reglages?.[mode]?.[niveau] || {};
      const r = {};
      for (const k of Object.keys(d)) r[k] = Number.isFinite(Number(l[k])) && l[k] !== '' ? Number(l[k]) : d[k];
      sortie.push([mode, niveau, r]);
    }
  }
  return sortie;
}

function ReglagesEtoiles({ contenu, defauts, rate, onChange }) {
  if (rate) return <p className="save-state save-state--failed" role="alert" data-testid="etoiles-reglages-rate">{rate}</p>;
  if (!defauts) return <p className="fhint">Chargement des réglages…</p>;
  const nomMode = Object.fromEntries(defauts.modes.map((m) => [m.cle, m.nom]));
  const nomNiveau = Object.fromEntries(defauts.niveaux.map((n) => [n.cle, n.nom]));
  const maj = (mode, niveau, cle, valeur) => {
    const avant = contenu?.reglages || {};
    const n = Number(String(valeur).replace(',', '.'));
    onChange({
      kind: MARQUE_ETOILES,
      reglages: {
        ...avant,
        [mode]: { ...(avant[mode] || {}), [niveau]: { ...(avant[mode]?.[niveau] || {}), [cle]: Number.isFinite(n) ? n : defauts.reglages[mode][niveau][cle] } },
      },
    });
  };
  return (
    <div className="fgroup" data-testid="etoiles-reglages">
      <span className="flabel">Réglages des modes et des niveaux</span>
      <p className="fhint">
        L'animateur choisit le mode et le niveau à l'antenne ; la manche dure toujours vingt
        secondes, après trois secondes de compte à rebours. Les temps sont en secondes depuis
        le début du jeu.
      </p>
      <div className="etreg">
        {reglagesComplets(contenu, defauts).map(([mode, niveau, r]) => {
          const cap = capaciteEtoiles(mode, r);
          const tient = r.nombre <= cap && r.fin > r.debut + r.duree;
          return (
            <fieldset className="etreg__bloc" key={`${mode}-${niveau}`} data-testid={`etoiles-reglage-${mode}-${niveau}`}>
              <legend className="etreg__titre">{nomMode[mode]} — {nomNiveau[niveau]}</legend>
              <div className="etreg__champs">
                {CHAMPS_ETOILES[mode].map(([cle, libelle, pas, min]) => (
                  <label className="cmod__champ" key={cle}>
                    <span className="cmod__champ-label">{libelle}</span>
                    <input className="input" type="number" inputMode="decimal" step={pas} min={min}
                      aria-label={`${nomMode[mode]} ${nomNiveau[niveau]} — ${libelle}`}
                      data-testid={`etoiles-${mode}-${niveau}-${cle}`}
                      value={r[cle]} onChange={(e) => maj(mode, niveau, cle, e.target.value)} />
                  </label>
                ))}
              </div>
              <p className={`cmod__etat cmod__etat--${tient ? 'ok' : 'erreur'}`} data-testid={`etoiles-bilan-${mode}-${niveau}`}>
                {tient
                  ? `${r.nombre} étoiles × ${r.points} points : ${r.nombre * r.points} points au plus.`
                  : `${r.nombre} étoiles ne tiennent pas avec ces réglages — au plus ${cap}. Le jeu n'en allumerait que ${cap}.`}
              </p>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}

// LA BASE DE VILLES DE « CAMPEMENT ».
//
// « Cette base de données doit être accessible quelque part dans le Studio afin
// d'être ajustée à tout moment ; dans le Studio il doit être possible de créer de
// nouvelles lignes dans lesquelles on peut insérer une image d'une carte sans
// capitale et une image d'une carte avec capitale. »
//
// UNE LIGNE PAR VILLE : la ville, son pays, sa difficulté, son compteur, et ses
// deux cartes. LA POSITION NE SE SAISIT PAS : elle est lue sur la carte avec
// ville, au dépôt, là où le point rouge est dessiné (`trouverPointRouge`). La
// demander à la main ferait deux vérités qui pourraient diverger — la carte
// réponse montrerait un endroit, le barème en noterait un autre.
//
// LES CARTES SONT DÉPOSÉES TELLES QUELLES : ni réduites, ni recompressées avec
// perte, ni détourées (voir `preparerImage`, mode `telleQuelle`).
//
// LA CARTE AVEC VILLE N'A PAS UNE ADRESSE DÉDUCTIBLE de celle sans ville : elle
// est la réponse, et un joueur qui devinerait son nom pourrait l'ouvrir pendant
// la manche. Son nom de fichier porte un tirage au hasard, refait à chaque dépôt.
const VILLES_AFFICHEES_MAX = 40;

function BanqueCampement({ contenu, catalogue, catalogueRate, entetesHote, onChange }) {
  const villes = contenu?.villes?.length ? contenu.villes : (catalogue?.villes || []);
  const difficultes = catalogue?.difficultes?.length ? catalogue.difficultes : [1, 2, 3, 4];
  const [onglet, setOnglet] = useState('toutes');
  const [filtre, setFiltre] = useState('');
  // La page vue. Revient à la première quand l'onglet ou le filtre change.
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [onglet, filtre]);
  const [depot, setDepot] = useState(null);   // { id, quoi, etat, message, durable }

  // LES COMPTEURS SURVIVENT À TOUTE MODIFICATION DE LA BASE (même raison que
  // « Frontières » : sans ce report, renommer une ville effacerait ses passages).
  const poser = (liste, poses) => onChange({
    kind: MARQUE_CAMPEMENT,
    villes: liste,
    poses: poses !== undefined ? poses : (contenu?.poses || {}),
  });
  // LA MISE À JOUR SE FAIT PAR IDENTIFIANT, pas par position : un dépôt de carte
  // prend une seconde, et l'animateur peut avoir filtré ou supprimé une ligne
  // entre-temps.
  const majParId = (id, patch) => poser(villes.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  const posesDe = (v) => Math.max(0, Math.floor(Number(contenu?.poses?.[v.id])) || 0);
  const majPoses = (v, valeur) => {
    const n = Math.floor(Number(valeur));
    poser(villes, { ...(contenu?.poses || {}), [v.id]: Number.isFinite(n) && n > 0 ? n : 0 });
  };

  const deposer = async (v, quoi, fichier) => {
    const avecVille = quoi === 'reponse';
    setDepot({ id: v.id, quoi, etat: 'envoi', message: 'Préparation de la carte…' });
    try {
      const { dataUrl, octets, largeur, hauteur, analyse } = await preparerImage(fichier, {
        telleQuelle: true,
        analyser: avecVille ? trouverPointRouge : null,
      });
      if (avecVille && !analyse) {
        throw new Error("Aucun point rouge sur cette carte : c'est lui qui marque la ville. Vérifie que c'est bien la carte AVEC ville.");
      }
      if (avecVille && analyse.etale) {
        throw new Error('Le rouge de cette carte est éparpillé : il faut un seul point rouge, sur la ville.');
      }
      const base = `campement-${String(v.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
      const hasard = Math.random().toString(36).slice(2, 10);
      const fichierId = avecVille ? `${base}-${hasard}` : `${base}-carte`;
      const res = await fetch('/api/cache/image', {
        method: 'POST',
        // MÊME EN-TÊTE QUE LE RESTE DU STUDIO : sans lui, 403 en production.
        headers: await entetesHote(),
        body: JSON.stringify({ id: fichierId, webp: dataUrl }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        if (res.status === 403) throw new Error("Ta session d'animateur a expiré. Reconnecte-toi, puis redépose.");
        if (res.status === 413) throw new Error('Carte trop lourde pour le serveur. Choisis-en une plus petite.');
        throw new Error(detail.detail || detail.error || `refus du serveur (${res.status})`);
      }
      const recu = await res.json();
      const src = `${recu.src}${recu.src.includes('?') ? '&' : '?'}v=${Date.now().toString(36)}`;
      const rapport = Math.round((hauteur / largeur) * 1e4) / 1e4;
      majParId(v.id, avecVille
        ? { reponse: src, x: analyse.x, y: analyse.y, rapport }
        : { carte: src, rapport });
      setDepot({
        id: v.id, quoi, etat: 'ok', durable: recu.durable,
        message: avecVille
          ? `Ville repérée sur la carte — ${Math.round(octets / 1024)} ko. N'oublie pas « Enregistrer ».`
          : `Déposée — ${Math.round(octets / 1024)} ko. N'oublie pas « Enregistrer ».`,
      });
    } catch (err) {
      setDepot({ id: v.id, quoi, etat: 'erreur', message: err.message || 'Dépôt impossible.' });
    }
  };

  const q = filtre.trim().toLowerCase();
  const retenues = villes.filter((v) => {
    if (onglet !== 'toutes' && Number(v.difficulte) !== Number(onglet)) return false;
    return !q || `${v.ville} ${v.pays}`.toLowerCase().includes(q);
  });
  const pageVue = pageBornee(page, retenues.length, VILLES_AFFICHEES_MAX);
  const lignes = retenues.slice(pageVue * VILLES_AFFICHEES_MAX, (pageVue + 1) * VILLES_AFFICHEES_MAX);
  const pages = (suffixe) => (
    <PagesDeBanque page={pageVue} total={retenues.length} parPage={VILLES_AFFICHEES_MAX} mot="villes"
      testid={`campement-compte${suffixe}`} onPage={setPage} />
  );
  const compteDe = (d) => villes.filter((v) => Number(v.difficulte) === d).length;
  const positionOk = (v) => Number(v.x) >= 0 && Number(v.x) <= 1 && Number(v.y) >= 0 && Number(v.y) <= 1;

  return (
    <>
      {catalogueRate ? (
        <p className="save-state save-state--failed" role="alert" data-testid="campement-catalogue-rate">
          {catalogueRate}
        </p>
      ) : null}
      <div className="fgroup" data-testid="campement-base">
        <span className="flabel">Base de villes ({villes.length})</span>
        <p className="fhint">
          La difficulté range les villes en onglets sur la console, quand tu choisis la
          cible. Chaque ville a deux cartes : sans ville, que voient les joueurs, et avec
          ville, la réponse — son point rouge marque l'endroit, et il est repéré tout seul
          au dépôt.
        </p>
        <div className="sections" role="tablist" aria-label="Difficultés" data-testid="campement-difficultes">
          <button type="button" role="tab" className="sections__onglet"
            aria-selected={onglet === 'toutes'} data-testid="campement-onglet-toutes"
            onClick={() => setOnglet('toutes')}>
            Toutes <span className="sections__compte">{villes.length}</span>
          </button>
          {difficultes.map((d) => (
            <button key={d} type="button" role="tab" className="sections__onglet"
              aria-selected={Number(onglet) === d} data-testid={`campement-onglet-${d}`}
              onClick={() => setOnglet(d)}>
              Difficulté {d} <span className="sections__compte">{compteDe(d)}</span>
            </button>
          ))}
        </div>
        <input className="input" type="text" value={filtre} aria-label="Filtrer la base de villes"
          placeholder="Filtrer par ville ou par pays"
          onChange={(e) => setFiltre(e.target.value)} />
        {/* 40 villes par page ; les autres se feuillettent. */}
        {pages('')}
        <div className="cmod cmod--images">
          {lignes.map((v) => (
            <div className="cmod__objet" key={v.id} data-testid="campement-ligne">
              {/* LA VIGNETTE EST LA CARTE AVEC VILLE quand elle existe : c'est
                  elle qui permet de vérifier d'un coup d'œil que le point rouge
                  est au bon endroit. Le Studio est la console de l'animateur,
                  pas un écran de joueur. */}
              <img className="cmod__vignette" src={v.reponse || v.carte || VIGNETTE_VIDE} alt="" loading="lazy" />
              <div className="cmod__tete">
                <span className="cmod__id" title={v.id}>
                  {v.ville || 'Nouvelle ville'}{v.pays ? ` — ${v.pays}` : ''}
                </span>
                <label className="cmod__poses">
                  <span className="cmod__poses-label">Déjà jouée</span>
                  <input className="input" type="number" min="0" step="1" inputMode="numeric"
                    data-testid={`campement-poses-${v.id}`}
                    aria-label={`Nombre de fois où ${v.ville || v.id} a été jouée`}
                    value={posesDe(v)}
                    onChange={(e) => majPoses(v, e.target.value)} />
                </label>
                <button className="qrow__btn qrow__btn--danger" type="button"
                  aria-label={`Retirer ${v.ville || v.id}`}
                  onClick={() => poser(villes.filter((x) => x.id !== v.id))}>
                  <I.trash s={16} />
                </button>
              </div>
              <div className="cmod__paire">
                <input className="input" type="text" value={v.ville || ''} aria-label={`Ville de la ligne ${v.id}`}
                  placeholder="La ville — ce que le joueur cherche"
                  onChange={(e) => majParId(v.id, { ville: e.target.value })} />
                <input className="input" type="text" value={v.pays || ''} aria-label={`Pays de ${v.ville || v.id}`}
                  placeholder="Le pays, en français"
                  onChange={(e) => majParId(v.id, { pays: e.target.value })} />
              </div>
              <label className="cmod__champ">
                <span className="cmod__champ-label">Difficulté</span>
                <select className="input" value={Number(v.difficulte) || 1}
                  aria-label={`Difficulté de ${v.ville || v.id}`}
                  onChange={(e) => majParId(v.id, { difficulte: Number(e.target.value) })}>
                  {difficultes.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
              <div className="cmod__paire">
                <label className="cmod__depot">
                  <input type="file" accept="image/*" aria-label={`Déposer la carte sans ville de ${v.ville || v.id}`}
                    data-testid={`campement-depot-carte-${v.id}`}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) deposer(v, 'carte', f); }} />
                  <I.plus s={14} />
                  <span>{v.carte ? 'Remplacer la carte sans ville' : 'Carte sans ville'}</span>
                </label>
                <label className="cmod__depot">
                  <input type="file" accept="image/*" aria-label={`Déposer la carte avec ville de ${v.ville || v.id}`}
                    data-testid={`campement-depot-reponse-${v.id}`}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) deposer(v, 'reponse', f); }} />
                  <I.plus s={14} />
                  <span>{v.reponse ? 'Remplacer la carte avec ville' : 'Carte avec ville'}</span>
                </label>
              </div>
              {/* CE QUI MANQUE POUR JOUER, DIT SUR LA LIGNE. Une ville sans l'une
                  de ses cartes, ou dont le point rouge n'a pas été trouvé, est
                  écartée à l'antenne ; l'animateur doit le voir ici. */}
              {!v.carte || !v.reponse || !positionOk(v) ? (
                <p className="cmod__etat cmod__etat--erreur" data-testid="campement-incomplete">
                  {!v.carte && !v.reponse ? 'Pas encore de cartes : cette ville ne peut pas être jouée.'
                    : !v.carte ? 'Il manque la carte sans ville : cette ville ne peut pas être jouée.'
                      : !v.reponse ? 'Il manque la carte avec ville : cette ville ne peut pas être jouée.'
                        : "La ville n'a pas été repérée sur la carte avec ville : redépose-la."}
                </p>
              ) : null}
              {depot && depot.id === v.id ? (
                <p className={`cmod__etat cmod__etat--${depot.etat}`} role="status" data-testid="campement-depot-etat">
                  {depot.message}
                  {depot.etat === 'ok' && depot.durable === false
                    ? ' Attention : rangée sur le disque local, elle ne survivra pas à un redémarrage du serveur.'
                    : ''}
                </p>
              ) : null}
            </div>
          ))}
          {villes.length && !retenues.length ? <p className="fhint">Aucune ville ne correspond à ce filtre.</p> : null}
          {retenues.length > VILLES_AFFICHEES_MAX ? pages('-bas') : null}
          <button className="qadd" type="button" data-testid="campement-ajouter"
            onClick={() => {
              setFiltre('');
              setPage(0);
              const d = onglet === 'toutes' ? difficultes[0] : Number(onglet);
              // EN TÊTE de la base : la nouvelle ville apparaît en haut de la page 1.
              poser([{ id: uid('ville'), ville: '', pays: '', difficulte: d, carte: '', reponse: '' }, ...villes]);
            }}>
            <I.plus s={16} />
            <span>Ajouter une ville</span>
          </button>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// E3 — Panneau d'édition
// ---------------------------------------------------------------------------
function EditorPanel({
  module, editingQuestionId, invalidQids, saveState, validationErrors, confirmDelete,
  typeServeur, catalogueCache, catalogueRate, catalogueCueillette, catalogueCueilletteRate,
  catalogueFrontieres, catalogueFrontieresRate, catalogueCampement, catalogueCampementRate,
  defautsEtoiles, defautsEtoilesRate, entetesHote,
  onArmDelete, onConfirmDelete, onPatchModule, onAddQuestion, onEditQuestion,
  onPatchQuestion, onRemoveQuestion, onSave, onClose,
}) {
  // LES SECTIONS DU VOTE (26/09) : « quand je suis dans "Vote", j'ai mes trois
  // sections (Vie, Dilemme et Sondage), et quand je suis sur une section, j'ai
  // que les questions de ma section. »
  //
  // Les catégories viennent du SERVEUR, comme les onglets de la file de la
  // console : le Studio ne peut pas proposer une section que la partie ne sait
  // pas ranger. Un jeu sans catégories n'a pas d'onglets, et sa liste reste
  // entière — rien ne change pour les autres jeux.
  const categories = typeServeur?.categories?.length ? typeServeur.categories : null;
  const defaut = typeServeur?.categorieParDefaut || categories?.[0]?.cle || null;
  const [section, setSection] = useState(null);
  const sectionOuverte = categories
    ? (categories.some((c) => c.cle === section) ? section : categories[0].cle)
    : null;
  useEffect(() => { setSection(null); }, [module.id]);
  const categorieDe = (q) => q.categorie || defaut;
  const visibles = module.questions
    .map((q, i) => [q, i])
    .filter(([q]) => !sectionOuverte || categorieDe(q) === sectionOuverte);
  const categorieOuverte = categories?.find((c) => c.cle === sectionOuverte) || null;
  // La durée de jeu telle que le SERVEUR la déclare : fixe pour la plupart des
  // jeux (c'est une règle, pas un réglage), réglable pour les trois qui la lisent
  // vraiment — l'estimation, le vote et le lien.
  const dureeFixe = typeServeur?.dureeFixe ? typeServeur.dureeS : null;

  const saveLabel = saveState === 'saving' ? 'Enregistrement…'
    : saveState === 'invalid' ? `Enregistrer — ${validationErrors.length} point${validationErrors.length > 1 ? 's' : ''} à corriger`
    : 'Enregistrer';

  return (
    <section className="editor" data-testid="studio-editeur" data-state={module.questions.length === 0 ? 'empty' : 'ready'}
      aria-label={`Édition du module ${module.name}`}>
      <div className="editor__head">
        <button className="button button--quiet editor__retour" type="button" data-testid="studio-retour-liste"
          onClick={onClose}>
          <I.retour s={16} /> Tous les questionnaires
        </button>
        <h1 className="editor__title">{module.name}</h1>
      </div>

      <div className="editor__body">
        <div className="fields">
          <div className="fgroup">
            <label className="flabel" htmlFor={`name-${module.id}`}>Nom</label>
            <input className="input" id={`name-${module.id}`} type="text" autoComplete="off"
              value={module.name} data-bind="module.name"
              onChange={(e) => onPatchModule({ name: e.target.value })} />
          </div>

          {/* LE TYPE S'AFFICHE, IL NE SE CHOISIT PLUS (05/11).
              CE QUI S'EST PASSÉ : un animateur a changé le type de son jeu
              « Estimation » pour « Cueillette ». À l'enregistrement, les
              questions ont été relues selon le NOUVEAU type — qui ne connaît ni
              cible ni nature. 128 questions ont perdu leur réponse d'un clic,
              sans confirmation, sans avertissement, et sans retour en arrière
              possible depuis l'écran.

              POURQUOI LE RETIRER PLUTÔT QUE LE PROTÉGER PAR UNE CONFIRMATION :
              ce réglage n'avait plus d'usage. Les jeux se déclarent dans le
              code, où vivent leur type, leur barème et leurs écrans ; la
              création d'un module depuis le Studio a été retirée en A15. Il ne
              restait donc qu'un bouton capable de détruire une banque entière,
              et aucun capable de rendre un service. Une confirmation aurait
              gardé le risque en ajoutant une friction à un geste que personne
              n'a de raison de faire. */}
          <div className="fgroup">
            <span className="flabel">Type</span>
            <p className="finfo" data-bind="module.type">{MODULE_TYPES[module.type]?.label || module.type}</p>
            <p className="fhint">Le type d'un jeu est fixé par le produit : il décide du barème et des écrans.</p>
          </div>

          <div className="frow">
            <div className="fgroup fgroup--short">
              <label className="flabel" htmlFor={`dur-${module.id}`}>Durée</label>
              <span className="input-suffix">
                <input className="input" id={`dur-${module.id}`} type="number" inputMode="numeric" min="3"
                  value={dureeFixe || module.duration} data-bind="module.duration"
                  disabled={!!dureeFixe} data-testid={dureeFixe ? 'duree-fixe' : undefined}
                  onChange={(e) => onPatchModule({ duration: Number(e.target.value) || 0 })} />
                <span className="input-suffix__unit">s</span>
              </span>
              <p className="fhint">
                {dureeFixe
                  ? `Fixée à ${dureeFixe} s par les règles de ce jeu.`
                  : '3 s minimum.'}
              </p>
            </div>
            <div className="fgroup">
              <span className="flabel" id={`color-${module.id}`}>Couleur d'accent</span>
              <div className="swatches" role="radiogroup" aria-labelledby={`color-${module.id}`} data-bind="module.color">
                {COLOR_KEYS.map((c) => (
                  <button key={c} className={`swatch swatch--${c}`} type="button" role="radio"
                    aria-checked={module.color === c} aria-label={COLOR_LABEL[c]}
                    onClick={() => onPatchModule({ color: c })} />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* « CACHE-CACHE » NE SE MODÈRE PAS COMME LES AUTRES. Sa banque n'est pas
            une liste de questions écrites d'avance : c'est un jeu de gabarits et
            une base d'images, dont le serveur tire cinq questions à chaque manche.
            L'écran suit cette réalité plutôt que de la travestir en liste. */}
        {module.type === 'cache_cache' ? (
          <ModerationCache contenu={module.contenuCache} catalogue={catalogueCache} moduleId={module.id}
            entetesHote={entetesHote} catalogueRate={catalogueRate}
            onChange={(contenuCache) => onPatchModule({ contenuCache })} />
        ) : module.type === 'cueillette' ? (
          <BanqueCueillette contenu={module.contenuCueillette} catalogue={catalogueCueillette}
            catalogueRate={catalogueCueilletteRate} moduleId={module.id} entetesHote={entetesHote}
            onChange={(contenuCueillette) => onPatchModule({ contenuCueillette })} />
        ) : module.type === 'frontieres' ? (
          /* « FRONTIÈRES » NON PLUS NE SE MODÈRE PAS COMME LES AUTRES : il n'y a
             pas d'énoncé à écrire. Ce qui se règle ici, c'est la base de pays —
             la demande du 16/11, « accessible quelque part dans le Studio afin
             d'être ajustée à tout moment ». */
          <BanqueFrontieres contenu={module.contenuFrontieres} catalogue={catalogueFrontieres}
            catalogueRate={catalogueFrontieresRate} entetesHote={entetesHote}
            onChange={(contenuFrontieres) => onPatchModule({ contenuFrontieres })} />
        ) : module.type === 'etoiles' ? (
          /* « CHASSE AUX ÉTOILES » : pas de question à écrire. Ce qui se règle
             ici, ce sont les quatre combinaisons de mode et de niveau. */
          <ReglagesEtoiles contenu={module.contenuEtoiles} defauts={defautsEtoiles} rate={defautsEtoilesRate}
            onChange={(contenuEtoiles) => onPatchModule({ contenuEtoiles })} />
        ) : module.type === 'campement' ? (
          /* « CAMPEMENT » : la base de villes, « accessible dans le Studio afin
             d'être ajustée à tout moment », et où l'on peut « créer de nouvelles
             lignes » avec leurs deux cartes. */
          <BanqueCampement contenu={module.contenuCampement} catalogue={catalogueCampement}
            catalogueRate={catalogueCampementRate} entetesHote={entetesHote}
            onChange={(contenuCampement) => onPatchModule({ contenuCampement })} />
        ) : (
        <div className="fgroup">
          {categories ? (
            <div className="sections" role="tablist" aria-label="Sections" data-testid="studio-sections">
              {categories.map((c) => {
                const n = module.questions.filter((q) => categorieDe(q) === c.cle).length;
                return (
                  <button key={c.cle} type="button" role="tab" className="sections__onglet"
                    aria-selected={sectionOuverte === c.cle} data-testid={`studio-section-${c.cle}`}
                    onClick={() => setSection(c.cle)}>
                    {c.nom} <span className="sections__compte">{n}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <span className="flabel">
            {categorieOuverte ? `${categorieOuverte.nom} — ${visibles.length} question${visibles.length > 1 ? 's' : ''}` : `Questions (${module.questions.length})`}
          </span>
          {categorieOuverte ? (
            <p className="fhint" data-testid="studio-section-regle">
              {categorieOuverte.points === false
                ? "Sondage : personne ne gagne de points, chacun répond ce qu'il pense vraiment."
                : 'Rapporte des points : la majorité gagne. En cas d\'égalité, les deux camps gagnent.'}
            </p>
          ) : null}
          <div className="qlist">
            {visibles.map(([q], k) => (
              <QuestionRow key={q.id} index={k + 1} module={module} question={q} typeServeur={typeServeur}
                editing={editingQuestionId === q.id} invalid={invalidQids.has(q.id)}
                errors={validationErrors.filter((e) => e.qid === q.id)}
                onToggle={() => onEditQuestion(q.id)}
                onPatch={(patch) => {
                  onPatchQuestion(q.id, patch);
                  // UNE QUESTION QUI CHANGE DE SECTION Y EST SUIVIE. Sinon elle
                  // disparaîtrait sous les doigts de l'animateur, en pleine saisie.
                  if (patch.categorie && categories) setSection(patch.categorie);
                }}
                onRemove={() => onRemoveQuestion(q.id)} />
            ))}
            {visibles.length === 0 ? (
              <p className="fhint">
                {categorieOuverte
                  ? `Aucune question dans « ${categorieOuverte.nom} ». Ajoutes-en une ci-dessous.`
                  : 'Aucune question. Ajoutes-en une pour démarrer la banque.'}
              </p>
            ) : null}
          </div>
          {!MODULE_TYPES[module.type]?.direct ? (
            <button className="qadd" type="button" data-action="studio:addQuestion"
              onClick={() => onAddQuestion(categorieOuverte
                ? { categorie: categorieOuverte.cle, poll: categorieOuverte.points === false }
                : undefined)}>
              <I.plus s={16} />
              <span>{categorieOuverte ? `Ajouter une question « ${categorieOuverte.nom} »` : 'Ajouter une question'}</span>
            </button>
          ) : (
            <p className="fhint" data-testid="studio-jeu-direct">
              Ce jeu se prépare à l'antenne : l'animateur tape ses deux mots au moment
              de le lancer. Il n'y a pas de banque à remplir.
            </p>
          )}
        </div>
        )}

        {/* Suppression : confirmation en deux temps, comme sur la surface animateur. */}
        <div className="fgroup">
          {confirmDelete ? (
            <>
              <p className="save-state save-state--failed" role="alert">
                Supprimer « {module.name} » retirera ses {module.questions.length} question(s). Irréversible.
              </p>
              <div className="frow">
                <button className="button button--danger" type="button" onClick={onConfirmDelete}>
                  Oui, supprimer
                </button>
                <button className="button" type="button" onClick={onArmDelete}>Annuler</button>
              </div>
            </>
          ) : (
            <button className="button button--quiet" type="button" data-action="studio:deleteModule"
              onClick={onArmDelete}>
              <I.trash s={16} /> Supprimer ce module…
            </button>
          )}
        </div>
      </div>

      <div className="editor__foot">
        {saveState === 'saved' ? (
          <p className="save-state save-state--saved" role="status">
            <I.check s={16} dashed /> Enregistré — le jeu utilisera ces questions.
          </p>
        ) : null}
        {saveState === 'error' || saveState === 'local' || saveState === 'unauthorized' || saveState === 'nondurable' ? (
          <p className="save-state save-state--failed" role="alert" data-testid="save-failed">
            <I.alert s={18} />
            {/* Un refus d'AUTORISATION doit se distinguer d'une panne : c'est le
                cas qui bloquait tout en production, et le message générique
                envoyait chercher au mauvais endroit. */}
            {saveState === 'unauthorized'
              ? "Enregistrement refusé : connecte-toi d'abord au poste de pilotage (/host) avec ton compte animateur."
              : saveState === 'nondurable'
                ? "La base n'a pas accepté l'enregistrement : rien n'est conservé. Le serveur redémarré, tu ne retrouverais pas ces questions. Réessaie."
              : saveState === 'local'
                ? "Serveur injoignable — ta saisie est conservée localement. Réessaie."
                : "Enregistrement refusé — ta saisie est conservée localement. Réessaie."}
          </p>
        ) : null}
        {saveState === 'invalid' && validationErrors.length ? (
          <div className="save-state save-state--invalid" role="alert" data-bind="module.validation">
            <span><I.alert s={18} /> À corriger avant d'enregistrer :</span>
            <ul className="save-state__list">
              {validationErrors.map((e, i) => (
                <li className="save-state__item" key={i}>
                  {e.tag ? <strong>{e.tag} · </strong> : null}{e.msg}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <button className="button button--primary button--block button--lg" type="button"
          data-action="PUT /api/banks" onClick={onSave} disabled={saveState === 'saving'}
          aria-busy={saveState === 'saving' || undefined}>
          {saveLabel}
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// E4 — Ligne de question : repliée · nouvelle · invalide · dépliée
// ---------------------------------------------------------------------------
function QuestionRow({ index, module, question, editing, invalid, errors, typeServeur, onToggle, onPatch, onRemove }) {
  const isNew = !String(question.prompt || '').trim();
  const state = editing ? `expanded ${module.type}` : invalid ? 'invalid' : isNew ? 'new' : 'collapsed';
  return (
    <div>
      <div className={`qrow${editing ? ' qrow--open' : ''}${invalid ? ' qrow--invalid' : ''}`} data-state={state}>
        <span className="qrow__num">{index}</span>
        <span className={`qrow__text${isNew ? ' qrow__text--new' : ''}`}>
          {isNew ? 'Nouvelle question' : question.prompt}
        </span>
        <button className="qrow__btn" type="button" data-action="studio:toggleQuestion"
          aria-expanded={editing} aria-label={`${editing ? 'Replier' : 'Déplier'} la question ${index}`}
          onClick={onToggle}><I.chevron s={16} open={editing} /></button>
        <button className="qrow__btn qrow__btn--danger" type="button" data-action="studio:deleteQuestion"
          aria-label={`Supprimer la question ${index}`} onClick={onRemove}><I.trash s={16} /></button>
      </div>
      {invalid && !editing && errors.length ? (
        <p className="qerror" role="alert">{errors.map((e) => e.msg).join(' · ')}</p>
      ) : null}
      {editing ? (
        <div className="qform">
          <QuestionFields type={module.type} question={question} onPatch={onPatch} errors={errors}
            categories={typeServeur?.categories} defautCategorie={typeServeur?.categorieParDefaut} />
        </div>
      ) : null}
    </div>
  );
}

// Quatre formulaires, un par type de module.
function QuestionFields({ type, question, onPatch, errors, categories, defautCategorie }) {
  const err = (needle) => (errors || []).find((e) => e.msg.toLowerCase().includes(needle));
  // L'ÉNONCÉ ET SON COMPTEUR, SUR LA MÊME LIGNE (02/11).
  //
  // « Dans le Studio des jeux, le compteur doit apparaître sur chacune des
  // questions (à côté de "ÉNONCÉ" par exemple). Il est ici modifiable. »
  //
  // POURQUOI MODIFIABLE ICI ET NULLE PART AILLEURS : le Studio est le lieu du
  // travail à froid. On y corrige un compteur faussé par un essai, on remet à
  // zéro une question qu'on veut reproposer. En direct, l'animateur le LIT pour
  // choisir — le modifier au milieu d'une partie n'aurait aucun sens, et la file
  // ne le propose donc pas.
  //
  // CHAMP VIDE = ZÉRO, et non « inchangé » : effacer le contenu pour repartir de
  // zéro est le geste naturel, et il doit marcher.
  const prompt = (
    <div className="frow frow--enonce">
      <div className="fgroup">
        <label className="flabel" htmlFor={`p-${question.id}`}>Énoncé</label>
        <input className={`input${err('énoncé') ? ' input--invalid' : ''}`} type="text"
          id={`p-${question.id}`}
          value={question.prompt || ''} placeholder="Rédige la question…"
          aria-invalid={err('énoncé') ? true : undefined}
          onChange={(e) => onPatch({ prompt: e.target.value })} />
      </div>
      <div className="fgroup fgroup--compteur">
        <label className="flabel" htmlFor={`poses-${question.id}`}>Déjà posée</label>
        <input className="input" id={`poses-${question.id}`} type="number" min="0" step="1"
          inputMode="numeric" data-testid={`question-poses-${question.id}`}
          value={Number.isFinite(Number(question.poses)) ? Number(question.poses) : 0}
          onChange={(e) => {
            const n = Math.floor(Number(e.target.value));
            onPatch({ poses: Number.isFinite(n) && n > 0 ? n : 0 });
          }} />
        <p className="fhint">fois, toutes parties confondues</p>
      </div>
    </div>
  );

  if (type === 'quiz') {
    const options = question.options || ['', '', '', ''];
    const badAnswer = err('bonne réponse');
    return (
      <>
        {prompt}
        <div className="fgroup">
          <span className="flabel">Options — coche la bonne réponse</span>
          <div className="qopts" role="radiogroup" aria-label="Bonne réponse">
            {options.map((opt, i) => (
              <span className="qopt" key={i}>
                <button className="qopt__radio" type="button" role="radio"
                  aria-checked={question.correct === i}
                  aria-label={`Option ${i + 1} est la bonne réponse`}
                  onClick={() => onPatch({ correct: i })}><I.check s={14} /></button>
                <input className="input" type="text" value={opt} placeholder={`Option ${i + 1}`}
                  aria-label={`Option ${i + 1}`}
                  onChange={(e) => { const next = options.slice(); next[i] = e.target.value; onPatch({ options: next }); }} />
              </span>
            ))}
          </div>
          {badAnswer ? <p className="qerror" role="alert">{badAnswer.msg}</p> : null}
        </div>
      </>
    );
  }

  if (type === 'true_false') {
    return (
      <>
        {prompt}
        <div className="fgroup">
          <span className="flabel">Réponse</span>
          <div className="qtiles" role="radiogroup" aria-label="Réponse">
            <button className="qtile" type="button" role="radio" aria-checked={question.answer === true}
              onClick={() => onPatch({ answer: true })}>Vrai</button>
            <button className="qtile" type="button" role="radio" aria-checked={question.answer === false}
              onClick={() => onPatch({ answer: false })}>Faux</button>
          </div>
        </div>
      </>
    );
  }

  if (type === 'estimation') {
    const bad = err('cible');
    return (
      <>
        {prompt}
        <div className="fgroup fgroup--short">
          <label className="flabel" htmlFor={`t-${question.id}`}>Cible</label>
          <input className={`input${bad ? ' input--invalid' : ''}`} id={`t-${question.id}`} type="number"
            inputMode="numeric" value={question.target ?? 0}
            aria-invalid={bad ? true : undefined} aria-describedby={bad ? `te-${question.id}` : undefined}
            onChange={(e) => onPatch({ target: Number(e.target.value) || 0 })} />
          {bad ? <p className="qerror" id={`te-${question.id}`} role="alert">{bad.msg}</p> : null}
          <p className="fhint">L'unité va dans l'énoncé.</p>
        </div>
        {/* LA NATURE DE LA RÉPONSE (chantier v4, décisions 5.7 à 5.9).
            Un pourcentage n'a aucun sens sur une année : 2 % de 1789 valent
            TRENTE-SIX ANS, si bien que répondre 1753 tombait « dans le mille ».
            Les années ont donc leurs propres plages, en écart absolu.
            Elle est DÉCLARÉE et jamais devinée de la valeur : 1789 peut être un
            nombre d'habitants. Sans déclaration, on reste en plages relatives —
            le comportement d'aujourd'hui, donc aucune migration. */}
        <div className="fgroup fgroup--short">
          <span className="flabel" id={`nat-${question.id}`}>Nature de la réponse</span>
          <div className="seg" role="radiogroup" aria-labelledby={`nat-${question.id}`}>
            <button type="button" role="radio" data-action="question:nature"
              className="seg__btn" aria-checked={question.nature !== 'annee'}
              onClick={() => onPatch({ nature: 'nombre' })}>Nombre</button>
            <button type="button" role="radio" data-action="question:nature"
              className="seg__btn" aria-checked={question.nature === 'annee'}
              onClick={() => onPatch({ nature: 'annee' })}>Année</button>
          </div>
          <p className="fhint">
            {question.nature === 'annee'
              ? 'Plages en années : exact, ±2, ±5, ±10.'
              : 'Plages en pourcentage de la cible : 2 %, 10 %, 20 %, 30 %.'}
          </p>
        </div>
        {/* LA CATÉGORIE (02/11) — même champ que pour le vote, mais elle ne
            change RIEN aux règles : une estimation rapporte des points dans les
            deux catégories. Pas de `poll` à écrire ici, donc, et pas de mention
            de points : elle sert à RANGER, et à laisser l'animateur piocher dans
            l'une ou l'autre depuis sa file. */}
        {categories?.length ? (
          <div className="fgroup">
            <span className="flabel" id={`cat-${question.id}`}>Catégorie</span>
            <div className="qtiles" role="radiogroup" aria-labelledby={`cat-${question.id}`}>
              {categories.map((c) => (
                <button key={c.cle} className="qtile" type="button" role="radio"
                  data-testid={`estimation-cat-${c.cle}`}
                  aria-checked={(question.categorie || defautCategorie) === c.cle}
                  onClick={() => onPatch({ categorie: c.cle })}>{c.nom}</button>
              ))}
            </div>
            <p className="fhint">
              « Culture » pour un fait à connaître, « Approximation » pour un ordre
              de grandeur à estimer.
            </p>
          </div>
        ) : null}
      </>
    );
  }

  // vote
  const options = question.options || ['', ''];
  return (
    <>
      {/* LA CATÉGORIE, ET ELLE SEULE, DÉCIDE DES POINTS (26/09) : « on ne doit
          pas sélectionner si ça rapporte des points ou pas, vraiment
          automatiquement. Le sondage ne rapporte pas des points, et vie et
          dilemme rapportent des points. »
          L'interrupteur « Rapporte des points / Sondage sans points » a donc
          disparu : il laissait écrire un dilemme sans points, ou un sondage
          rangé dans « Vie ». C'est le SERVEUR qui dit quelle catégorie paie —
          l'écran ne fait que l'afficher.
          `poll` est écrit avec la catégorie, jamais seul : le serveur lit encore
          l'ancien champ pour les questions d'avant, et un `poll` resté vrai
          ramènerait la question en sondage. */}
      {categories?.length ? (
        <div className="fgroup">
          <span className="flabel" id={`cat-${question.id}`}>Catégorie</span>
          <div className="qtiles qtiles--trois" role="radiogroup" aria-labelledby={`cat-${question.id}`}>
            {categories.map((c) => (
              <button key={c.cle} className="qtile" type="button" role="radio"
                data-testid={`vote-cat-${c.cle}`}
                aria-checked={(question.categorie || defautCategorie) === c.cle}
                onClick={() => onPatch({ categorie: c.cle, poll: c.points === false })}>{c.nom}</button>
            ))}
          </div>
          <p className="fhint" data-testid="vote-points">
            {categories.find((c) => c.cle === (question.categorie || defautCategorie))?.points === false
              ? "Sans points : chacun répond ce qu'il pense vraiment."
              : 'Rapporte des points : la majorité gagne.'}
          </p>
        </div>
      ) : null}
      {prompt}
      <div className="fgroup">
        <span className="flabel">Choix proposés</span>
        <div className="qopts">
          {options.map((opt, i) => (
            <span className="qopt" key={i}>
              <input className="input" type="text" value={opt} placeholder={`Choix ${i + 1}`}
                aria-label={`Choix ${i + 1}`}
                onChange={(e) => { const next = options.slice(); next[i] = e.target.value; onPatch({ options: next }); }} />
              <button className="qrow__btn qrow__btn--danger" type="button"
                aria-label={`Retirer le choix ${i + 1}`}
                onClick={() => onPatch({ options: options.filter((_, j) => j !== i) })}><I.x s={14} /></button>
            </span>
          ))}
        </div>
        <button className="qadd" type="button" style={{ marginTop: 'var(--sp-2)' }}
          onClick={() => onPatch({ options: [...options, ''] })}><I.plus s={16} /> Ajouter un choix</button>
      </div>
    </>
  );
}
