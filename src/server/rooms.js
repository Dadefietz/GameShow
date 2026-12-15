// Gestion des salons — état ÉPHÉMÈRE en mémoire (jamais en base). Source de vérité du jeu.
import { customAlphabet } from 'nanoid';
import { config } from './config.js';
import { MORCEAU_PAR_DEFAUT } from './musiques.js';

// Code de salon : 5 caractères non ambigus (ni 0/O ni 1/I).
const codeGen = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 5);

// États du salon (spec §6). PAUSED supprimé (retour produit 2026-08-18).
export const RoomState = {
  WAITING: 'waiting',
  PLAYING: 'playing',
  RESULTS: 'results',
  ENDED: 'ended',
};

export class RoomManager {
  constructor() {
    /** @type {Map<string, Salon>} */
    this.rooms = new Map();
    /** @type {Map<string, string>} ownerId -> code du salon actif (reconnexion animateur) */
    this.ownerRooms = new Map();
  }

  // Salon actif d'un animateur (pour reconnecter le même compte à son salon ouvert).
  getByOwner(ownerId) {
    if (!ownerId) return null;
    const code = this.ownerRooms.get(ownerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room || room.state === RoomState.ENDED) { this.ownerRooms.delete(ownerId); return null; }
    return room;
  }

  createRoom(ownerId) {
    let code = codeGen();
    while (this.rooms.has(code)) code = codeGen();
    if (ownerId) this.ownerRooms.set(ownerId, code);
    const room = {
      code,
      ownerId,
      state: RoomState.WAITING,
      players: new Map(), // playerId -> { id, pseudo, score, streak, connected, socketId }
      currentModule: null, // { type, question, questionId, deadline, answers:Map, revealed }
      progression: { index: 0, total: 0 },
      history: [], // [{ moduleType, question, results }]
      // Identité de manche, MONOTONE et jamais remise à zéro (pas même par
      // backToLobby) : elle permet de savoir si un résultat mémorisé appartient
      // à la manche en cours ou à un souvenir périmé (restitution, R12).
      roundSeq: 0,
      // LA MUSIQUE D'AMBIANCE DU STREAM (30/09) — allumée d'office, à
      // mi-volume : c'est l'ambiance du cercle, et l'animateur la règle depuis sa
      // console. Elle vit sur le SALON pour qu'un stream rechargé retrouve le
      // réglage au lieu de repartir à fond. Depuis le 10/12, six musiques au
      // choix ; la première d'office (voir `musiques.js`).
      musique: { active: true, volume: 50, morceau: MORCEAU_PAR_DEFAUT },
      // La séance : les questions déjà jouées (pas de répétition dans un salon)
      // et les files de chaque jeu. L'ordre est TOUJOURS tiré au sort : le
      // réglage d'ordre et la sélection manuelle ont disparu le 26/09.
      session: {
        // Questions déjà posées DANS CE SALON. Indexées sur l'identifiant de
        // question SEUL : une question posée ne ressort dans aucun autre jeu de
        // la soirée — personne ne veut réentendre une question sous prétexte
        // qu'elle vient d'un autre questionnaire.
        // Cette liste SURVIT aux relances de partie et n'est vidée qu'à la
        // fermeture du salon : sur une soirée où l'animateur enchaîne deux ou
        // trois parties avec le même public, reposer les mêmes questions se
        // remarque tout de suite.
        used: new Set(),
        // Dernière question posée : sert à interdire la répétition IMMÉDIATE au
        // changement de cycle, le pire des doublons — deux fois la même question
        // coup sur coup.
        lastQuestionId: null,
        // File d'attente ordonnée, PAR JEU : { [moduleId]: [questionId, ...] }.
        // L'ordre existe désormais À L'AVANCE, ce qui permet à l'animateur de le
        // voir et de le réarranger. Auparavant il était tiré au dernier moment,
        // à l'aveugle.
        queues: {},
      },
      createdAt: Date.now(),
      lastActivity: Date.now(),
    };
    this.rooms.set(code, room);
    return room;
  }

  get(code) {
    return this.rooms.get(code);
  }

  touch(room) {
    if (room) room.lastActivity = Date.now();
  }

  addPlayer(room, pseudo) {
    const id = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 10)();
    // `joinedAt` : l'instant de l'arrivée dans le salon, écrit UNE FOIS.
    //
    // Comparé à `rt.startedAt`, il sépare deux situations que le produit
    // confondait : celui qui a rejoint APRÈS le lancement d'une manche, et celui
    // qui était là mais n'a pas répondu à temps. Les deux lisaient « Tu es arrivé
    // après le lancement » — faux pour le second, qui regardait la question depuis
    // le début.
    //
    // Un nombre par joueur, plutôt que l'ensemble des présents recopié à chaque
    // manche : le salon accepte jusqu'à mille joueurs.
    const player = { id, pseudo, score: 0, streak: 0, connected: false, socketId: null, joinedAt: Date.now() };
    room.players.set(id, player);
    this.touch(room);
    return player;
  }

  removeRoom(code) {
    this.rooms.delete(code);
  }

  // Classement trié décroissant. limit optionnel.
  leaderboard(room, limit) {
    const rows = [...room.players.values()]
      .map((p) => ({ id: p.id, pseudo: p.pseudo, score: p.score }))
      .sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => (r.rank = i + 1));
    return typeof limit === 'number' ? rows.slice(0, limit) : rows;
  }

  rankOf(room, playerId) {
    const rows = this.leaderboard(room);
    return rows.find((r) => r.id === playerId) || null;
  }

  // Rang de chaque joueur (playerId -> rank), pour calculer les places gagnées/perdues.
  //
  // UN RANG DE COMPÉTITION, ET NON UNE POSITION DANS LA LISTE (24/10) : 1 + le
  // nombre de joueurs STRICTEMENT devant. Des ex æquo partagent leur rang.
  // Calculé sur la position, deux joueurs à égalité recevaient deux rangs
  // différents, départagés par leur seul ordre d'arrivée dans le salon — et les
  // places annoncées en découlaient. Mesuré à quarante joueurs : la révélation
  // annonçait −11, −9, −7… à des joueurs partis tous à zéro et restés à zéro, et
  // le haut le cœur d'un ex æquo faisait « gagner une place » à six autres qui
  // n'avaient rien fait. Plus il y a de joueurs, plus il y a d'ex æquo.
  //
  // `leaderboard`, lui, garde ses rangs de position : il ORDONNE l'affichage, et
  // le podium indexe ses trois marches sur ce rang.
  rankMap(room) {
    const map = new Map();
    const scores = [...room.players.values()].map((p) => p.score);
    for (const p of room.players.values()) map.set(p.id, 1 + scores.filter((s) => s > p.score).length);
    return map;
  }

  // Purge des salons inactifs (appelée périodiquement). Un salon ENDED reste
  // vivant 5 minutes : l'animateur peut relancer une partie après le podium
  // sans que ses joueurs aient à rejoindre de nouveau.
  sweep() {
    const now = Date.now();
    const ENDED_GRACE_MS = 5 * 60 * 1000;
    for (const [code, room] of this.rooms) {
      const idle = now - room.lastActivity;
      if ((room.state === RoomState.ENDED && idle > ENDED_GRACE_MS) || idle > config.roomIdleTtlMs) {
        this.rooms.delete(code);
        if (room.ownerId && this.ownerRooms.get(room.ownerId) === code) this.ownerRooms.delete(room.ownerId);
      }
    }
  }
}

export const roomManager = new RoomManager();
