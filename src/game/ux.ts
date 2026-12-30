// ============================================================================
//  UX de La Hotte Noire : guide contextuel, objectifs et rang visé, retour de
//  discrétion et description des gadgets. Module pur, testé en Vitest.
// ============================================================================
import type { GadgetKind } from './types';

export interface GuideStep {
  step: 1 | 2 | 3;
  total: 3;
  title: string;
  body: string;
}

export function guideStep(giftsDone: number, giftsTotal: number, discreet: boolean): GuideStep {
  const total = Math.max(1, giftsTotal);
  const done = Math.max(0, Math.min(giftsDone, total));
  if (done >= total) {
    return {
      step: 3,
      total: 3,
      title: 'Première nuit : filer par la cheminée',
      body: 'Tous les cadeaux sont du charbon : rejoignez la cheminée et appuyez sur E pour vous échapper.',
    };
  }
  if (done > 0 || discreet) {
    return {
      step: 2,
      total: 3,
      title: 'Première nuit : saboter les cadeaux',
      body: `Maintenez E près d’un cadeau pour le remplacer par du charbon (${done}/${total}).`,
    };
  }
  return {
    step: 1,
    total: 3,
    title: 'Première nuit : rester discret',
    body: 'Restez dans l’ombre : accroupissez-vous avec C (ou le bouton Accroupi) et éteignez les lumières avec E près d’un interrupteur.',
  };
}

export interface RankOutlook {
  rank: 'S' | 'A' | 'B';
  label: string;
  body: string;
}

export function rankOutlook(snack: boolean, ghostOk: boolean): RankOutlook {
  if (snack && ghostOk) {
    return {
      rank: 'S',
      label: 'Rang S possible',
      body: 'Terminez la mission avec le lait et les biscuits sabotés et aucune alerte.',
    };
  }
  if (ghostOk) {
    return {
      rank: 'A',
      label: 'Rang A possible',
      body: 'Sabotez le lait et les biscuits pour viser le rang S.',
    };
  }
  if (snack) {
    return {
      rank: 'A',
      label: 'Rang A possible',
      body: 'Terminez la mission : le Fantôme Absolu est perdu, le Gourmet est acquis.',
    };
  }
  return {
    rank: 'B',
    label: 'Rang B possible',
    body: 'Sabotez le lait et les biscuits pour viser le rang A.',
  };
}

export interface StealthFeedback {
  label: string;
  advice: string;
  color: string;
  level: 0 | 1 | 2 | 3 | 4;
}

export function stealthFeedback(visibility: number, spotted: number, hidden: boolean, crouching: boolean): StealthFeedback {
  if (spotted > 0.5) {
    return {
      label: 'REPÉRÉ !',
      advice: 'Un gardien vous voit : cachez-vous (C) ou quittez son cône de vision.',
      color: '#ff3a3a',
      level: 4,
    };
  }
  if (hidden) {
    return {
      label: 'Caché',
      advice: 'Caché sous le meuble : restez accroupi, les gardiens vous perdent de vue.',
      color: '#9b5cff',
      level: 0,
    };
  }
  if (visibility > 0.55) {
    return {
      label: 'Exposé',
      advice: crouching
        ? 'Trop visible même accroupi : éteignez la lumière (E) ou cachez-vous sous un meuble.'
        : 'Trop visible : éteignez la lumière (E) ou cachez-vous sous un meuble (C).',
      color: '#ffe14a',
      level: 3,
    };
  }
  if (visibility > 0.2) {
    return {
      label: 'Visible',
      advice: crouching
        ? 'Encore visible : éloignez-vous des lampes ou cachez-vous sous un meuble.'
        : 'Éloignez-vous des lampes ou accroupissez-vous (C) pour passer dans l’ombre.',
      color: '#ffc060',
      level: 2,
    };
  }
  if (visibility > 0.025) {
    return {
      label: 'Pénombre',
      advice: crouching
        ? 'Presque invisible : restez accroupi et éloignez-vous des lampes.'
        : 'Presque invisible : accroupissez-vous (C) pour réduire encore votre exposition.',
      color: '#c08aff',
      level: 1,
    };
  }
  return {
    label: 'Invisible',
    advice: crouching
      ? 'Dans le noir, accroupi : personne ne vous voit.'
      : 'Dans le noir : personne ne vous voit, avancez discrètement.',
    color: '#9b5cff',
    level: 0,
  };
}

export interface SuspicionFeedback {
  state: string;
  color: string;
  level: 0 | 1 | 2 | 3;
}

export function suspicionFeedback(maxSuspicion: number, spotted: number): SuspicionFeedback {
  if (spotted > 0.5) return { state: 'Repéré !', color: '#ff3a3a', level: 3 };
  if (maxSuspicion <= 0.02) return { state: 'Aucune suspicion', color: '#cfd6ff', level: 0 };
  if (maxSuspicion <= 0.25) return { state: 'Suspicion légère', color: '#ffe14a', level: 1 };
  if (maxSuspicion <= 0.65) return { state: 'Suspicion forte', color: '#ffc060', level: 2 };
  return { state: 'Suspicion critique', color: '#ff5a4a', level: 3 };
}

export const GADGET_NAMES: Record<GadgetKind, string> = {
  coal: 'Charbon',
  soot: 'Bombe de suie',
  nonos: 'Nonos somnifère',
};

export const GADGET_HELP: Record<GadgetKind, string> = {
  coal: 'Charbon : bruit à l’impact pour attirer un gardien (11 m de portée).',
  soot: 'Bombe de suie : coupe les cônes de vision 8 s dans un rayon de 3,5 m.',
  nonos: 'Nonos somnifère : endort le chien 20 s à moins de 2,6 m.',
};

export function gadgetTip(kind: GadgetKind, count: number): string {
  const state = count > 0 ? `×${count}` : '(épuisé)';
  return `${GADGET_NAMES[kind]} ${state} : ${GADGET_HELP[kind]}`;
}

export function gadgetAriaLabel(kind: GadgetKind, count: number): string {
  const safe = Math.max(0, Math.floor(count));
  return `${GADGET_NAMES[kind]} x${safe}, ${safe} restant${safe > 1 ? 's' : ''}. ${GADGET_HELP[kind]}`;
}
