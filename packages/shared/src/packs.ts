import type { HousingType } from './listing.js';
import type { Amount } from './money.js';

/**
 * Un pack couvre une seule catégorie de logement, avec trois niveaux chacune : on ne cherche pas
 * un appartement avec un pack Chambres. Les maisons, villas et duplex relèvent des appartements.
 */
export const PACK_CATEGORIES = ['chambre', 'studio', 'appartement'] as const;
export type PackCategory = (typeof PACK_CATEGORIES)[number];

export const PACK_CATEGORY_LABELS: Record<PackCategory, string> = {
  chambre: 'Chambres',
  studio: 'Studios',
  appartement: 'Appartements et maisons',
};

export function packCategoryFor(type: HousingType): PackCategory {
  return type === 'chambre' || type === 'studio' ? type : 'appartement';
}

export const PACK_TIERS = ['essentiel', 'confort', 'premium'] as const;
export type PackTier = (typeof PACK_TIERS)[number];

export type AlertChannel = 'in_app' | 'whatsapp';

export interface PackDefinition {
  tier: PackTier;
  label: string;
  /** Phrase de vente affichée sur l'écran des packs. */
  tagline: string;
  durationDays: number;
  /**
   * Demandes de visite incluses sur la durée du pack. Le quota correspond à la recherche d'une
   * seule personne : chercher aussi pour ses proches l'épuise vite.
   */
  visitRequests: number;
  /** Nombre d'alertes de recherche ; `null` = illimitées. */
  maxAlerts: number | null;
  alertChannels: AlertChannel[];
  /** Alertes WhatsApp envoyées immédiatement (Premium) plutôt qu'en résumé. */
  instantAlerts: boolean;
  /** Accès aux annonces « Bientôt disponible ». */
  comingSoon: 'none' | 'yes' | 'first';
  /** Le Premium voit les nouvelles annonces 24 h avant tout le monde. */
  earlyAccessHours: number;
  /** Mise en avant de la demande chez le bailleur. */
  landlordHighlight: 'none' | 'serious_badge' | 'top';
  weeklyAdvisor: boolean;
  /** Jours offerts si rien n'est trouvé pendant la durée du pack. */
  notFoundBonusDays: number;
  /** Mis en avant comme « le plus choisi ». */
  recommended: boolean;
}

export const PACKS: Record<PackTier, PackDefinition> = {
  essentiel: {
    tier: 'essentiel',
    label: 'Essentiel',
    tagline: 'Commence ta recherche sans agent.',
    durationDays: 30,
    visitRequests: 5,
    maxAlerts: 1,
    alertChannels: ['in_app'],
    instantAlerts: false,
    comingSoon: 'none',
    earlyAccessHours: 0,
    landlordHighlight: 'none',
    weeklyAdvisor: false,
    notFoundBonusDays: 0,
    recommended: false,
  },
  confort: {
    tier: 'confort',
    label: 'Confort',
    tagline: 'Sois prévenu avant les autres.',
    durationDays: 30,
    visitRequests: 12,
    maxAlerts: 5,
    alertChannels: ['in_app', 'whatsapp'],
    instantAlerts: false,
    comingSoon: 'yes',
    earlyAccessHours: 0,
    landlordHighlight: 'serious_badge',
    weeklyAdvisor: false,
    notFoundBonusDays: 0,
    recommended: true,
  },
  premium: {
    tier: 'premium',
    label: 'Premium',
    tagline: 'Les meilleures maisons, 24 h avant tout le monde.',
    durationDays: 30,
    visitRequests: 25,
    maxAlerts: null,
    alertChannels: ['in_app', 'whatsapp'],
    instantAlerts: true,
    comingSoon: 'first',
    earlyAccessHours: 24,
    landlordHighlight: 'top',
    weeklyAdvisor: true,
    notFoundBonusDays: 15,
    recommended: false,
  },
};

export type PackPrices = Record<PackCategory, Record<PackTier, Amount>>;

/** Prix par défaut au Cameroun, pour 30 jours ; modifiables par pays dans le back-office. */
export const DEFAULT_PACK_PRICES: PackPrices = {
  chambre: { essentiel: 2_000, confort: 3_500, premium: 6_000 },
  studio: { essentiel: 4_000, confort: 7_500, premium: 12_500 },
  appartement: { essentiel: 7_500, confort: 15_000, premium: 30_000 },
};

export function packLabel(category: PackCategory, tier: PackTier): string {
  return `${PACK_CATEGORY_LABELS[category]} ${PACKS[tier].label}`;
}

const TIER_RANK: Record<PackTier, number> = { essentiel: 1, confort: 2, premium: 3 };

export function compareTiers(a: PackTier, b: PackTier): number {
  return TIER_RANK[a] - TIER_RANK[b];
}

/** Rappel de renouvellement envoyé 3 jours avant l'expiration. */
export const PACK_RENEWAL_REMINDER_DAYS = 3;

/** Parrainage : 7 jours offerts au parrain pour chaque ami qui achète un pack. */
export const REFERRAL_BONUS_DAYS = 7;

/** Garantie Lodiba : pack prolongé de 30 jours si une annonce vérifiée se révèle fausse. */
export const FAKE_LISTING_GUARANTEE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export interface ActivePackSummary {
  tier: PackTier;
  category: PackCategory;
  endsAt: Date;
}

/**
 * Période d'un pack acheté. Un seul pack est actif à la fois : un pack d'une autre catégorie ou
 * d'un niveau supérieur démarre tout de suite et remplace l'actuel ; sinon il prolonge le pack
 * en cours (renouvellement).
 */
export function computePackPeriod(
  tier: PackTier,
  category: PackCategory,
  now: Date,
  current: ActivePackSummary | null,
): { startsAt: Date; endsAt: Date; replacesCurrent: boolean } {
  const duration = PACKS[tier].durationDays;
  if (!current || current.endsAt <= now || current.category !== category || compareTiers(tier, current.tier) > 0) {
    return { startsAt: now, endsAt: addDays(now, duration), replacesCurrent: !!current };
  }
  return {
    startsAt: current.endsAt,
    endsAt: addDays(current.endsAt, duration),
    replacesCurrent: false,
  };
}

export interface ViewerPack {
  tier: PackTier;
  category: PackCategory;
}

/** Niveau du visiteur pour un logement : un pack d'une autre catégorie ne donne aucun avantage. */
export function tierForListing(viewer: ViewerPack | null, type: HousingType): PackTier | null {
  return viewer && viewer.category === packCategoryFor(type) ? viewer.tier : null;
}

/**
 * Un abonnement, une personne, une recherche. Ces règles rendent le partage inutile ; pour aider
 * un proche, on lui offre un pack qu'il active sur son propre compte vérifié.
 */
export const PACK_SHARING_RULES = [
  'Un pack appartient à une seule personne, vérifiée par sa pièce d’identité et un selfie.',
  'Un pack couvre une seule catégorie : chambres, studios ou appartements.',
  'Un seul pack actif à la fois : en prendre un autre remplace celui en cours.',
  'Le bailleur scanne le QR code de ta visite et voit ta photo vérifiée.',
  'Pour un proche, offre-lui un pack : il l’active sur son propre compte.',
] as const;

/** Un pack offert s'active dans les 90 jours, sur le compte vérifié du bénéficiaire. */
export const GIFT_CODE_VALIDITY_DAYS = 90;

export function canCreateAlert(tier: PackTier | null, existingAlerts: number): boolean {
  if (!tier) return false;
  const max = PACKS[tier].maxAlerts;
  return max === null || existingAlerts < max;
}
