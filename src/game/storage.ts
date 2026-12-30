// ============================================================================
//  Sauvegarde locale versionnee de La Hotte Noire : difficultes, rangs par acte
//  et sourdine. L'ancienne cle hotte-noire-best-v1 est migree en lecture.
//  Un stockage abime ou d'une autre forme ne doit jamais bloquer le menu.
// ============================================================================
import { DIFFICULTY_ORDER } from './types';
import type { Difficulty } from './types';
import { QUALITY_ORDER } from './quality';
import type { Quality } from './quality';

export type Rank = 'S' | 'A' | 'B';

export const STORAGE_KEY = 'hotte-noire-v2';
export const LEGACY_STORAGE_KEY = 'hotte-noire-best-v1';

export interface SaveData {
  version: 2;
  difficulty: Difficulty;
  muted: boolean;
  music: number;
  sfx: number;
  quality: Quality;
  /** Guide contextuel de la première nuit déjà terminé ou passé. */
  tutorialDone: boolean;
  ranks: Array<Rank | null>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const VALID_RANKS: ReadonlySet<string> = new Set<Rank>(['S', 'A', 'B']);

/** Normalise une valeur lue dans localStorage en liste de rangs sur `count` actes. */
export function normalizeRanks(raw: unknown, count: number): Array<Rank | null> {
  const list = Array.isArray(raw) ? raw : [];
  const size = Math.max(0, Math.floor(count));
  return Array.from({ length: size }, (_, index) => {
    const value = list[index];
    return typeof value === 'string' && VALID_RANKS.has(value) ? (value as Rank) : null;
  });
}

/** Force d'un rang : S > A > B > aucun. */
export function rankValue(rank: Rank | null): number {
  if (rank === 'S') return 3;
  if (rank === 'A') return 2;
  if (rank === 'B') return 1;
  return 0;
}

export function normalizeSave(raw: unknown, count: number): SaveData {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const difficulty = typeof src.difficulty === 'string' && DIFFICULTY_ORDER.includes(src.difficulty as Difficulty)
    ? (src.difficulty as Difficulty)
    : 'rodeur';
  const unit = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
  const ranks = normalizeRanks(src.ranks, count);
  // Les sauvegardes antérieures au guide n'ont pas le champ : un joueur qui a
  // déjà décroché un rang n'a plus besoin du tutoriel de première nuit.
  const tutorialDone = typeof src.tutorialDone === 'boolean' ? src.tutorialDone : ranks.some((rank) => rank !== null);
  return {
    version: 2,
    difficulty,
    muted: typeof src.muted === 'boolean' ? src.muted : false,
    music: unit(src.music, 0.7),
    sfx: unit(src.sfx, 0.85),
    quality: QUALITY_ORDER.includes(src.quality as Quality) ? (src.quality as Quality) : 'auto',
    tutorialDone,
    ranks,
  };
}

function defaultStorage(): StorageLike | undefined {
  return typeof localStorage !== 'undefined' ? localStorage : undefined;
}

export function readSave(count: number, storage: StorageLike | undefined = defaultStorage()): SaveData {
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return normalizeSave(parsed, count);
      }
    } catch {
      /* sauvegarde v2 illisible : on tente la migration de l'ancienne cle */
    }
    try {
      const legacy = storage.getItem(LEGACY_STORAGE_KEY);
      if (legacy !== null) {
        return normalizeSave({ ranks: normalizeRanks(JSON.parse(legacy), count) }, count);
      }
    } catch {
      /* ancienne sauvegarde illisible : valeurs par defaut */
    }
  }
  return normalizeSave(null, count);
}

export function writeSave(
  save: SaveData,
  count: number,
  storage: StorageLike | undefined = defaultStorage(),
): SaveData {
  const clean = normalizeSave(save, count);
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* stockage indisponible : la partie continue sans persistance */
  }
  return clean;
}

export function bumpRank(save: SaveData, index: number, rank: Rank, count: number): SaveData {
  const clean = normalizeSave(save, count);
  const ranks = [...clean.ranks];
  if (index >= 0 && index < ranks.length && rankValue(rank) > rankValue(ranks[index])) ranks[index] = rank;
  return { ...clean, ranks };
}

export function setTutorialDone(save: SaveData, count: number, done = true): SaveData {
  const clean = normalizeSave(save, count);
  return normalizeSave({ ...clean, tutorialDone: done === true }, count);
}
