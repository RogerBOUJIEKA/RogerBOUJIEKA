import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  GIFT_CODE_VALIDITY_DAYS,
  HOUSING_TYPES,
  PACKS,
  PACK_CATEGORIES,
  PACK_CATEGORY_LABELS,
  PACK_SHARING_RULES,
  PACK_TIERS,
  REFERRAL_BONUS_DAYS,
  addDays,
  computePackPeriod,
  namesMatch,
  packCategoryFor,
  packLabel,
  type PackCategory,
  type PackTier,
} from '@kle/shared';
import { and, count, desc, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import type { AuthUser } from '../auth/auth.decorators.js';
import { Clock } from '../common/clock.js';
import { randomCode } from '../common/crypto.js';
import { badRequest, forbidden, notFound } from '../common/errors.js';
import { DB, type Database, type Tx } from '../db/db.module.js';
import { countries, fraudSignals, kycVerifications, packGifts, packs, users } from '../db/schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PaymentsService, type Payment } from '../payments/payments.service.js';

export type Pack = typeof packs.$inferSelect;

interface PurchaseInput {
  category: PackCategory;
  tier: PackTier;
  operator: 'mtn' | 'orange';
  payerPhone: string;
}

/** Code d'un pack offert, affiché en deux groupes pour être dicté facilement : ABCDE-FGHJK. */
const formatGiftCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

@Injectable()
export class PacksService implements OnModuleInit {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.payments.onSucceeded('pack', (payment, tx) => this.activatePurchase(payment, tx));
    this.payments.onSucceeded('pack_gift', (payment, tx) => this.createGift(payment, tx));
  }

  /**
   * Écran des packs : une grille par catégorie de logement (chambres, studios, appartements),
   * trois niveaux chacune. Le Confort est affiché comme « le plus choisi ».
   */
  async catalog(countryCode = 'CM') {
    const [country] = await this.db.select().from(countries).where(eq(countries.code, countryCode));
    if (!country) throw notFound('Pays inconnu.');
    return {
      country: country.code,
      currency: country.currency,
      successFeePercent: country.successFeeBps / 100,
      sharingRules: PACK_SHARING_RULES,
      categories: PACK_CATEGORIES.map((category) => ({
        category,
        label: PACK_CATEGORY_LABELS[category],
        housingTypes: HOUSING_TYPES.filter((type) => packCategoryFor(type) === category),
        packs: PACK_TIERS.map((tier) => ({ ...PACKS[tier], category, price: country.packPrices[category][tier] })),
      })),
    };
  }

  async getActivePack(userId: string, tx: Tx = this.db): Promise<Pack | null> {
    const now = this.clock.now();
    const [pack] = await tx
      .select()
      .from(packs)
      .where(
        and(eq(packs.userId, userId), lte(packs.startsAt, now), gt(packs.endsAt, now), isNull(packs.endedReason)),
      )
      .orderBy(desc(packs.startsAt))
      .limit(1);
    return pack ?? null;
  }

  async history(userId: string) {
    return this.db.select().from(packs).where(eq(packs.userId, userId)).orderBy(desc(packs.startsAt));
  }

  async purchase(user: AuthUser, input: PurchaseInput) {
    return this.initiate(user, input, 'pack');
  }

  /** Offrir un pack à un proche : l'acheteur reçoit un code à lui transmettre. */
  async offer(user: AuthUser, input: PurchaseInput) {
    return this.initiate(user, input, 'pack_gift');
  }

  private async initiate(user: AuthUser, input: PurchaseInput, purpose: 'pack' | 'pack_gift') {
    if (user.status !== 'active') {
      throw forbidden('account_not_active', 'Ton compte ne peut pas acheter de pack pour le moment.');
    }
    if (user.kycStatus === 'none' || user.kycStatus === 'rejected') {
      throw forbidden('kyc_required', 'Vérifie ton identité avant de choisir un pack.');
    }
    const [country] = await this.db.select().from(countries).where(eq(countries.code, 'CM'));
    const label = packLabel(input.category, input.tier);
    return this.payments.initiate({
      userId: user.id,
      purpose,
      packTier: input.tier,
      packCategory: input.category,
      amount: country!.packPrices[input.category][input.tier],
      currency: country!.currency,
      operator: input.operator,
      payerPhone: input.payerPhone,
      description:
        purpose === 'pack' ? `Pack ${label} Lodiba — 30 jours` : `Pack ${label} Lodiba offert — 30 jours`,
    });
  }

  /** Paiement confirmé : le pack démarre (ou prolonge le pack en cours). */
  private async activatePurchase(payment: Payment, tx: Tx): Promise<void> {
    const [user] = await tx.select().from(users).where(eq(users.id, payment.userId)).for('update');
    const [previousPacks] = await tx.select({ n: count() }).from(packs).where(eq(packs.userId, payment.userId));
    await this.start(
      payment.userId,
      { category: payment.packCategory!, tier: payment.packTier!, price: payment.amount, paymentId: payment.id },
      tx,
    );

    // Le nom du compte Mobile Money est comparé à celui de la pièce d'identité.
    const [kyc] = await tx
      .select({ declaredName: kycVerifications.declaredName })
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, payment.userId))
      .orderBy(desc(kycVerifications.createdAt))
      .limit(1);
    if (payment.payerName && kyc && !namesMatch(payment.payerName, kyc.declaredName)) {
      await tx.insert(fraudSignals).values({
        userId: payment.userId,
        kind: 'payer_name_mismatch',
        details: { payerName: payment.payerName, declaredName: kyc.declaredName, paymentId: payment.id },
      });
    }

    // Parrainage : 7 jours offerts au parrain pour chaque ami qui achète un pack.
    if (user!.referredById && (previousPacks?.n ?? 0) === 0) {
      await this.grantDays(user!.referredById, REFERRAL_BONUS_DAYS, tx);
      await this.notifications.notify(
        {
          userId: user!.referredById,
          kind: 'referral_bonus',
          title: '7 jours offerts',
          body: 'Un ami que tu as invité vient de prendre un pack. Merci !',
        },
        tx,
      );
    }
  }

  /**
   * Démarre un pack pour `userId`. Un seul pack est actif à la fois : un pack d'une autre
   * catégorie ou d'un niveau supérieur remplace tout de suite celui en cours.
   */
  private async start(
    userId: string,
    pack: { category: PackCategory; tier: PackTier; price: number; paymentId?: string; giftId?: string },
    tx: Tx,
  ): Promise<void> {
    const now = this.clock.now();
    const current = await this.getActivePack(userId, tx);
    const period = computePackPeriod(pack.tier, pack.category, now, current);
    if (current && period.replacesCurrent) {
      await tx.update(packs).set({ endsAt: now, endedReason: 'superseded' }).where(eq(packs.id, current.id));
    }
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
    const credit = user!.bonusDaysCredit;
    await tx.insert(packs).values({
      userId,
      category: pack.category,
      tier: pack.tier,
      countryCode: 'CM',
      price: pack.price,
      startsAt: period.startsAt,
      endsAt: addDays(period.endsAt, credit),
      bonusDays: credit,
      visitRequestsTotal: PACKS[pack.tier].visitRequests,
      paymentId: pack.paymentId,
      giftId: pack.giftId,
      createdAt: now,
    });
    if (credit) await tx.update(users).set({ bonusDaysCredit: 0 }).where(eq(users.id, userId));
    await this.notifications.notify(
      {
        userId,
        kind: 'pack_activated',
        title: `Pack ${packLabel(pack.category, pack.tier)} activé`,
        body: `Tu peux contacter jusqu’à ${PACKS[pack.tier].visitRequests} bailleurs. Visite gratuite : ne paie rien avant d’avoir vu le logement.`,
      },
      tx,
    );
  }

  /** Pack offert payé : un code unique est remis à l'acheteur. */
  private async createGift(payment: Payment, tx: Tx): Promise<void> {
    const now = this.clock.now();
    const values = {
      buyerId: payment.userId,
      category: payment.packCategory!,
      tier: payment.packTier!,
      countryCode: 'CM',
      price: payment.amount,
      paymentId: payment.id,
      expiresAt: addDays(now, GIFT_CODE_VALIDITY_DAYS),
      createdAt: now,
    };
    let gift: typeof packGifts.$inferSelect | undefined;
    // Le code est tiré au hasard (32¹⁰ possibilités) ; on retente dans le cas improbable d'un doublon.
    for (let attempt = 0; !gift && attempt < 5; attempt++) {
      [gift] = await tx
        .insert(packGifts)
        .values({ ...values, code: randomCode(10) })
        .onConflictDoNothing({ target: packGifts.code })
        .returning();
    }
    if (!gift) throw new Error('Impossible de générer un code de pack offert.');
    const label = packLabel(gift.category, gift.tier);
    await this.notifications.notify(
      {
        userId: payment.userId,
        kind: 'pack_gift_ready',
        title: `Pack ${label} offert`,
        body: `Transmets ce code à ton proche : ${formatGiftCode(gift.code)}. Il l’active sur son propre compte Lodiba, après avoir vérifié son identité.`,
        data: { giftId: gift.id },
        external: ['whatsapp'],
      },
      tx,
    );
  }

  /** Packs offerts par l'utilisateur, avec leur code et leur état. */
  async gifts(userId: string) {
    const now = this.clock.now();
    const rows = await this.db
      .select()
      .from(packGifts)
      .where(eq(packGifts.buyerId, userId))
      .orderBy(desc(packGifts.createdAt));
    return rows.map((g) => ({
      id: g.id,
      code: formatGiftCode(g.code),
      category: g.category,
      tier: g.tier,
      label: packLabel(g.category, g.tier),
      expiresAt: g.expiresAt,
      status: g.redeemedAt ? 'redeemed' : g.expiresAt <= now ? 'expired' : 'available',
      redeemedAt: g.redeemedAt,
    }));
  }

  /** Le bénéficiaire active le pack offert sur son propre compte, après vérification d'identité. */
  async redeem(user: AuthUser, code: string) {
    if (user.status !== 'active') {
      throw forbidden('account_not_active', 'Ton compte ne peut pas activer de pack pour le moment.');
    }
    if (user.kycStatus === 'none' || user.kycStatus === 'rejected') {
      throw forbidden('kyc_required', 'Vérifie ton identité avant d’activer ton pack.');
    }
    return this.db.transaction(async (tx) => {
      const now = this.clock.now();
      const [gift] = await tx.select().from(packGifts).where(eq(packGifts.code, code)).for('update');
      if (!gift) throw notFound('Ce code ne correspond à aucun pack offert.');
      if (gift.redeemedAt) throw badRequest('gift_already_redeemed', 'Ce code a déjà été utilisé.');
      if (gift.expiresAt <= now) throw badRequest('gift_expired', 'Ce code a expiré.');
      await this.start(user.id, { category: gift.category, tier: gift.tier, price: gift.price, giftId: gift.id }, tx);
      await tx.update(packGifts).set({ redeemedById: user.id, redeemedAt: now }).where(eq(packGifts.id, gift.id));
      if (gift.buyerId !== user.id) {
        await this.notifications.notify(
          {
            userId: gift.buyerId,
            kind: 'pack_gift_redeemed',
            title: 'Ton pack offert est activé',
            body: `${user.fullName ?? 'Ton proche'} a activé le pack ${packLabel(gift.category, gift.tier)} que tu lui as offert.`,
            data: { giftId: gift.id },
          },
          tx,
        );
      }
      return { category: gift.category, tier: gift.tier, label: packLabel(gift.category, gift.tier) };
    });
  }

  /** Ajoute des jours au pack actif, ou les garde en crédit pour le prochain pack. */
  async grantDays(userId: string, days: number, tx: Tx = this.db): Promise<void> {
    const active = await this.getActivePack(userId, tx);
    if (active) {
      await tx
        .update(packs)
        .set({
          endsAt: sql`${packs.endsAt} + make_interval(days => ${days})`,
          bonusDays: sql`${packs.bonusDays} + ${days}`,
        })
        .where(eq(packs.id, active.id));
    } else {
      await tx
        .update(users)
        .set({ bonusDaysCredit: sql`${users.bonusDaysCredit} + ${days}` })
        .where(eq(users.id, userId));
    }
  }

  /** Le pack s'arrête dès que l'abonné a trouvé un logement. */
  async endBecauseFound(userId: string, tx: Tx = this.db): Promise<void> {
    const active = await this.getActivePack(userId, tx);
    if (active) {
      await tx
        .update(packs)
        .set({ endsAt: this.clock.now(), endedReason: 'found' })
        .where(eq(packs.id, active.id));
    }
  }
}
