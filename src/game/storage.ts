// ============================================================================
//  Sauvegarde locale des meilleurs rangs par acte.
//  Un stockage abime ou d'une autre forme ne doit jamais bloquer le menu.
// ============================================================================

export type Rank = 'S' | 'A' | 'B';

export const STORAGE_KEY = 'hotte-noire-best-v1';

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
