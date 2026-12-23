// ============================================================================
//  Qualite graphique de La Hotte Noire : Auto, Basse ou Haute.
//  Auto choisit Basse sur un appareil modeste ou en economie de donnees.
// ============================================================================

export type Quality = 'auto' | 'low' | 'high';

export interface QualityPreset {
  id: 'low' | 'high';
  pixelRatioCap: number;
  shadows: boolean;
  fogDensity: number;
}

export const QUALITY_ORDER: Quality[] = ['auto', 'low', 'high'];

const LOW: QualityPreset = Object.freeze({ id: 'low', pixelRatioCap: 1, shadows: false, fogDensity: 0.008 });
const HIGH: QualityPreset = Object.freeze({ id: 'high', pixelRatioCap: 1.75, shadows: true, fogDensity: 0.012 });

export function resolveQuality(
  choice: unknown,
  env: { hardwareConcurrency?: number; deviceMemory?: number; saveData?: boolean } = {},
): QualityPreset {
  const picked = QUALITY_ORDER.includes(choice as Quality) ? (choice as Quality) : 'auto';
  if (picked === 'low') return LOW;
  if (picked === 'high') return HIGH;
  const cores = Number(env.hardwareConcurrency) || 4;
  const memory = Number(env.deviceMemory) || 4;
  if (env.saveData || cores <= 2 || memory <= 2) return LOW;
  return HIGH;
}
