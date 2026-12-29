import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq, notInArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  userAddresses,
  vintoraCardApplications,
  vintoraCardControls,
  vintoraCardEvents,
} from '../db/schema.ts';
import { recordAuditLog, upsertUserByUid } from '../db/queries.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { checkRateLimit } from '../lib/authCrypto.ts';
import {
  APPLICATION_STATUS_META,
  CARD_EDITIONS,
  CARD_STATE_META,
  getCardIssuingCapabilities,
  type CardApplicationStatus,
  type CardEdition,
  type CardState,
} from '../lib/cardIssuing.ts';
import { getCountryConfig } from '../lib/commerceConfig.ts';

export const cardsRouter = Router();

const editionSchema = z.enum(['standard', 'premium']);

function defaultControlsForEdition(edition: CardEdition) {
  const spec = CARD_EDITIONS[edition];
  return {
    edition,
    allowOnline: true,
    allowInternational: edition === 'premium',
    allowContactless: true,
    allowAtm: false,
    dailyLimitUsdCents: spec.defaultDailyLimitUsdCents,
    monthlyLimitUsdCents: spec.defaultMonthlyLimitUsdCents,
    notifTransactions: true,
    notifSecurity: true,
    notifDeclines: true,
    notifLimitAlerts: true,
    notifStatements: true,
    updatedAt: null as string | null,
  };
}

function serializeApplication(row: typeof vintoraCardApplications.$inferSelect) {
  const statusKey = (row.status in APPLICATION_STATUS_META
    ? row.status
    : 'pending_issuer_onboarding') as CardApplicationStatus;
  const stateKey = (row.cardState in CARD_STATE_META
    ? row.cardState
    : 'not_issued') as CardState;
  return {
    id: row.id,
    applicationRef: row.applicationRef,
    edition: row.edition as CardEdition,
    countryCode: row.countryCode,
    currency: row.currency,
    cardholderName: row.cardholderName,
    deliveryAddressId: row.deliveryAddressId,
    status: statusKey,
    statusLabel: APPLICATION_STATUS_META[statusKey].label,
    kycStatus: row.kycStatus,
    issuerProvider: row.issuerProvider,
    cardLast4: row.cardLast4,
    cardState: stateKey,
    cardStateLabel: CARD_STATE_META[stateKey].label,
    applicantNote: row.applicantNote,
    statusReason: row.statusReason,
    kycRequestedAt: row.kycRequestedAt ? row.kycRequestedAt.toISOString() : null,
    activatedAt: row.activatedAt ? row.activatedAt.toISOString() : null,
    frozenAt: row.frozenAt ? row.frozenAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function generateApplicationRef(edition: CardEdition): string {
  const prefix = edition === 'premium' ? 'VTP' : 'VTS';
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${suffix}`;
}

// 1. Public non-sensitive capability & edition specs (safe for guests browsing Account Settings)
cardsRouter.get('/status', (_req: Request, res: Response) => {
  res.json({
    capabilities: getCardIssuingCapabilities(),
    editions: [CARD_EDITIONS.standard, CARD_EDITIONS.premium],
  });
});

// 2. Authenticated user overview (strictly user-scoped)
cardsRouter.get('/overview', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [apps, controlsRows, events, addresses] = await Promise.all([
      db
        .select()
        .from(vintoraCardApplications)
        .where(eq(vintoraCardApplications.userId, user.id))
        .orderBy(desc(vintoraCardApplications.createdAt))
        .limit(20),
      db
        .select()
        .from(vintoraCardControls)
        .where(eq(vintoraCardControls.userId, user.id)),
      db
        .select()
        .from(vintoraCardEvents)
        .where(eq(vintoraCardEvents.userId, user.id))
        .orderBy(desc(vintoraCardEvents.createdAt))
        .limit(30),
      db
        .select({
          id: userAddresses.id,
          label: userAddresses.label,
          city: userAddresses.city,
          countryCode: userAddresses.countryCode,
          isDefaultShipping: userAddresses.isDefaultShipping,
        })
        .from(userAddresses)
        .where(eq(userAddresses.userId, user.id))
        .orderBy(desc(userAddresses.isDefaultShipping)),
    ]);

    const controlsByEdition: Record<CardEdition, ReturnType<typeof defaultControlsForEdition>> = {
      standard: defaultControlsForEdition('standard'),
      premium: defaultControlsForEdition('premium'),
    };
    for (const c of controlsRows) {
      if (c.edition === 'standard' || c.edition === 'premium') {
        controlsByEdition[c.edition] = {
          edition: c.edition,
          allowOnline: c.allowOnline,
          allowInternational: c.allowInternational,
          allowContactless: c.allowContactless,
          allowAtm: c.allowAtm,
          dailyLimitUsdCents: c.dailyLimitUsdCents,
          monthlyLimitUsdCents: c.monthlyLimitUsdCents,
          notifTransactions: c.notifTransactions,
          notifSecurity: c.notifSecurity,
          notifDeclines: c.notifDeclines,
          notifLimitAlerts: c.notifLimitAlerts,
          notifStatements: c.notifStatements,
          updatedAt: c.updatedAt.toISOString(),
        };
      }
    }

    res.json({
      capabilities: getCardIssuingCapabilities(),
      editions: [CARD_EDITIONS.standard, CARD_EDITIONS.premium],
      applications: apps.map(serializeApplication),
      controls: controlsByEdition,
      events: events.map((e) => ({
        id: e.id,
        applicationId: e.applicationId,
        edition: e.edition as CardEdition,
        eventType: e.eventType,
        summary: e.summary,
        createdAt: e.createdAt.toISOString(),
      })),
      deliveryAddresses: addresses,
    });
  } catch (error) {
    console.error('Load VINTORA Cards overview failed:', error);
    res.status(500).json({ error: 'Could not load your VINTORA Cards overview.' });
  }
});

// 3. Submit a real card application (prevents duplicate active application per user & edition)
const applySchema = z.object({
  edition: editionSchema,
  cardholderName: z
    .string()
    .trim()
    .min(2, 'Please enter the name to appear on your card.')
    .max(64, 'Cardholder name must be 64 characters or fewer.'),
  countryCode: z.string().trim().min(2).max(4).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3,4}$/).optional(),
  deliveryAddressId: z.number().int().positive().nullable().optional(),
  applicantNote: z.string().trim().max(400).optional().default(''),
});

cardsRouter.post('/applications', requireAuth, async (req: AuthRequest, res: Response) => {
  const limit = checkRateLimit(`cards_apply:${req.user!.uid}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ error: 'Too many card application requests. Please try again later.' });
    return;
  }

  const parsed = applySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid application details.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const capabilities = getCardIssuingCapabilities();
    const countryCfg = getCountryConfig(parsed.data.countryCode || user.preferredCountry || 'US');
    const currency = parsed.data.currency || user.preferredCurrency || countryCfg.defaultCurrency;

    // Verify optional delivery address belongs strictly to this user
    let verifiedAddressId: number | null = null;
    if (parsed.data.deliveryAddressId) {
      const [addr] = await db
        .select({ id: userAddresses.id })
        .from(userAddresses)
        .where(
          and(
            eq(userAddresses.id, parsed.data.deliveryAddressId),
            eq(userAddresses.userId, user.id),
          ),
        )
        .limit(1);
      if (!addr) {
        res.status(400).json({ error: 'Selected delivery address was not found on your account.' });
        return;
      }
      verifiedAddressId = addr.id;
    }

    const result = await db.transaction(async (tx) => {
      const [existingActive] = await tx
        .select({ id: vintoraCardApplications.id, applicationRef: vintoraCardApplications.applicationRef })
        .from(vintoraCardApplications)
        .where(
          and(
            eq(vintoraCardApplications.userId, user.id),
            eq(vintoraCardApplications.edition, parsed.data.edition),
            notInArray(vintoraCardApplications.status, ['cancelled', 'declined']),
          ),
        )
        .limit(1);

      if (existingActive) {
        return { conflict: true as const, existingRef: existingActive.applicationRef };
      }

      const initialStatus: CardApplicationStatus = capabilities.issuerConfigured
        ? 'kyc_required'
        : 'pending_issuer_onboarding';
      const statusReason = capabilities.issuerConfigured
        ? 'Identity verification (KYC) must be completed through an approved provider before issuance.'
        : 'Recorded in queue. No card has been issued because issuing partner credentials and bank sponsorship are not yet connected.';

      const [created] = await tx
        .insert(vintoraCardApplications)
        .values({
          applicationRef: generateApplicationRef(parsed.data.edition),
          userId: user.id,
          edition: parsed.data.edition,
          countryCode: countryCfg.code,
          currency,
          cardholderName: parsed.data.cardholderName,
          deliveryAddressId: verifiedAddressId,
          status: initialStatus,
          kycStatus: 'not_started',
          issuerProvider: capabilities.issuerProvider,
          cardState: 'not_issued',
          applicantNote: parsed.data.applicantNote,
          statusReason,
        })
        .returning();

      await tx.insert(vintoraCardEvents).values({
        userId: user.id,
        applicationId: created.id,
        edition: parsed.data.edition,
        eventType: 'application_submitted',
        summary: `Submitted ${CARD_EDITIONS[parsed.data.edition].name} application (${created.applicationRef}). Status: ${APPLICATION_STATUS_META[initialStatus].label}.`,
        metadataJson: JSON.stringify({
          countryCode: countryCfg.code,
          currency,
          issuerConfigured: capabilities.issuerConfigured,
        }),
      });

      return { conflict: false as const, application: created };
    });

    if (result.conflict) {
      res.status(409).json({
        error: `You already have an active ${CARD_EDITIONS[parsed.data.edition].name} application (${result.existingRef}).`,
      });
      return;
    }

    await recordAuditLog(
      user.id,
      'cards.application_submitted',
      'vintora_card_application',
      String(result.application.id),
      `${parsed.data.edition} (${result.application.applicationRef})`,
    );

    res.status(201).json({
      application: serializeApplication(result.application),
      capabilities,
    });
  } catch (error) {
    console.error('Create card application failed:', error);
    res.status(500).json({ error: 'Could not submit your card application right now.' });
  }
});

// 4. Request KYC readiness status (never collects raw ID documents until a regulated provider is live)
cardsRouter.post('/applications/:id/kyc-request', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid application ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const capabilities = getCardIssuingCapabilities();
    const [existing] = await db
      .select()
      .from(vintoraCardApplications)
      .where(and(eq(vintoraCardApplications.id, id), eq(vintoraCardApplications.userId, user.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Card application not found.' });
      return;
    }
    if (existing.status === 'cancelled' || existing.status === 'declined') {
      res.status(409).json({ error: 'Identity verification cannot be requested for a closed application.' });
      return;
    }

    const [updated] = await db
      .update(vintoraCardApplications)
      .set({
        kycStatus: 'pending_provider',
        kycRequestedAt: new Date(),
        statusReason: capabilities.kycProviderConfigured
          ? 'Verification request queued with the connected KYC provider.'
          : 'KYC readiness recorded. Document verification will open once a regulated KYC provider is connected; no ID documents are collected right now.',
        updatedAt: new Date(),
      })
      .where(and(eq(vintoraCardApplications.id, id), eq(vintoraCardApplications.userId, user.id)))
      .returning();

    await db.insert(vintoraCardEvents).values({
      userId: user.id,
      applicationId: id,
      edition: existing.edition,
      eventType: 'kyc_requested',
      summary: capabilities.kycProviderConfigured
        ? `KYC verification requested for ${existing.applicationRef}.`
        : `Registered KYC readiness interest for ${existing.applicationRef} (awaiting regulated KYC provider integration).`,
      metadataJson: JSON.stringify({ kycProviderConfigured: capabilities.kycProviderConfigured }),
    });

    await recordAuditLog(user.id, 'cards.kyc_requested', 'vintora_card_application', String(id), existing.applicationRef);

    res.json({
      application: serializeApplication(updated),
      kycProviderConfigured: capabilities.kycProviderConfigured,
      message: capabilities.kycProviderConfigured
        ? 'Identity verification request recorded.'
        : 'Your KYC readiness is noted. For your security, no identity documents are collected until our regulated KYC provider is connected.',
    });
  } catch (error) {
    console.error('KYC request failed:', error);
    res.status(500).json({ error: 'Could not update identity verification status.' });
  }
});

// 5. Cancel an application or card (atomic ownership + non-cancelled guard)
cardsRouter.post('/applications/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid application ID.' });
    return;
  }
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [updated] = await db
      .update(vintoraCardApplications)
      .set({
        status: 'cancelled',
        cardState: 'cancelled',
        cancelledAt: new Date(),
        statusReason: reason || 'Cancelled by cardholder from Account Settings.',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(vintoraCardApplications.id, id),
          eq(vintoraCardApplications.userId, user.id),
          notInArray(vintoraCardApplications.status, ['cancelled', 'declined']),
        ),
      )
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Active card application not found or already closed.' });
      return;
    }

    await db.insert(vintoraCardEvents).values({
      userId: user.id,
      applicationId: id,
      edition: updated.edition,
      eventType: updated.issuerCardId ? 'card_cancelled' : 'application_cancelled',
      summary: updated.issuerCardId
        ? `Cancelled issued card request ${updated.applicationRef}.`
        : `Cancelled pending application ${updated.applicationRef}.`,
      metadataJson: JSON.stringify({ reason }),
    });

    await recordAuditLog(user.id, 'cards.application_cancelled', 'vintora_card_application', String(id), updated.applicationRef);
    res.json({ application: serializeApplication(updated) });
  } catch (error) {
    console.error('Cancel card application failed:', error);
    res.status(500).json({ error: 'Could not cancel this card application.' });
  }
});

// 6. Report lost / compromised / request replacement (honest recording; never fakes card destruction or shipping)
const reportSchema = z.object({
  type: z.enum(['lost', 'compromised', 'replacement']),
  note: z.string().trim().max(400).optional().default(''),
});

cardsRouter.post('/applications/:id/report', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid application ID.' });
    return;
  }
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose a valid report type (lost, compromised, or replacement).' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [existing] = await db
      .select()
      .from(vintoraCardApplications)
      .where(and(eq(vintoraCardApplications.id, id), eq(vintoraCardApplications.userId, user.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Card record not found.' });
      return;
    }

    const isIssued = Boolean(existing.issuerCardId && existing.cardState !== 'not_issued');
    const eventType =
      parsed.data.type === 'lost'
        ? 'reported_lost'
        : parsed.data.type === 'compromised'
          ? 'reported_compromised'
          : 'replacement_requested';
    const nextCardState: CardState = isIssued
      ? parsed.data.type === 'lost'
        ? 'reported_lost'
        : parsed.data.type === 'compromised'
          ? 'reported_stolen'
          : 'replacement_requested'
      : (existing.cardState as CardState);

    const summary = isIssued
      ? `Recorded ${parsed.data.type} report for ${existing.applicationRef}. Pending issuer confirmation.`
      : `Recorded ${parsed.data.type} notice for unissued application ${existing.applicationRef}. No physical or virtual card has been issued yet.`;

    const [updated] = await db
      .update(vintoraCardApplications)
      .set({
        cardState: nextCardState,
        statusReason: parsed.data.note || summary,
        updatedAt: new Date(),
      })
      .where(and(eq(vintoraCardApplications.id, id), eq(vintoraCardApplications.userId, user.id)))
      .returning();

    await db.insert(vintoraCardEvents).values({
      userId: user.id,
      applicationId: id,
      edition: existing.edition,
      eventType,
      summary,
      metadataJson: JSON.stringify({ note: parsed.data.note, isIssued }),
    });

    await recordAuditLog(user.id, `cards.${eventType}`, 'vintora_card_application', String(id), summary);

    res.json({
      application: serializeApplication(updated),
      issued: isIssued,
      message: isIssued
        ? 'Report recorded and queued for issuer-level handling.'
        : 'Security note logged on your application. Because no card has been issued yet, no active card number is exposed or needs to be deactivated.',
    });
  } catch (error) {
    console.error('Card report failed:', error);
    res.status(500).json({ error: 'Could not record this report.' });
  }
});

// 7. Fail-closed issuer-only actions (Activate, Freeze/Unfreeze, Secure Details) — never simulate!
cardsRouter.post('/applications/:id/activate', requireAuth, async (req: AuthRequest, res: Response) => {
  const capabilities = getCardIssuingCapabilities();
  if (!capabilities.issuerConfigured) {
    res.status(503).json({
      error: 'Card activation is unavailable until an approved issuing partner is connected and your card has been issued.',
    });
    return;
  }
  const id = Number(req.params['id']);
  const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
  const [existing] = await db
    .select()
    .from(vintoraCardApplications)
    .where(and(eq(vintoraCardApplications.id, id), eq(vintoraCardApplications.userId, user.id)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: 'Card record not found.' });
    return;
  }
  if (!existing.issuerCardId) {
    res.status(409).json({ error: 'This card has not been issued yet and cannot be activated.' });
    return;
  }
  res.status(503).json({ error: 'Issuer activation adapter requires sponsor bank approval to complete.' });
});

cardsRouter.post('/applications/:id/freeze', requireAuth, async (req: AuthRequest, res: Response) => {
  const capabilities = getCardIssuingCapabilities();
  if (!capabilities.issuerConfigured) {
    res.status(503).json({
      error: 'Card freeze/unfreeze requires an active card issued by a connected issuing partner.',
    });
    return;
  }
  const id = Number(req.params['id']);
  const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
  const [existing] = await db
    .select()
    .from(vintoraCardApplications)
    .where(and(eq(vintoraCardApplications.id, id), eq(vintoraCardApplications.userId, user.id)))
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: 'Card record not found.' });
    return;
  }
  if (!existing.issuerCardId) {
    res.status(409).json({ error: 'No issued card exists to freeze or unfreeze yet.' });
    return;
  }
  res.status(503).json({ error: 'Issuer freeze adapter requires live issuing partner approval.' });
});

cardsRouter.post('/applications/:id/secure-details', requireAuth, async (_req: AuthRequest, res: Response) => {
  res.status(503).json({
    error: 'Sensitive card details (full PAN, expiry, CVV) are never stored by VINTORA and can only be revealed through an approved issuing partner ephemeral session once a card is issued.',
  });
});

cardsRouter.get('/applications/:id/transactions', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid application ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [existing] = await db
      .select({ id: vintoraCardApplications.id, issuerCardId: vintoraCardApplications.issuerCardId })
      .from(vintoraCardApplications)
      .where(and(eq(vintoraCardApplications.id, id), eq(vintoraCardApplications.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Card record not found.' });
      return;
    }
    res.json({
      issued: Boolean(existing.issuerCardId),
      transactions: [],
      message: existing.issuerCardId
        ? 'Live transaction feed requires connected issuing partner credentials.'
        : 'No card transactions exist because no card has been issued yet.',
    });
  } catch (error) {
    console.error('Card transactions check failed:', error);
    res.status(500).json({ error: 'Could not load card transactions.' });
  }
});

// 8. Save user-scoped transaction permissions, spending limit preferences & card notification settings
const controlsSchema = z.object({
  allowOnline: z.boolean().optional(),
  allowInternational: z.boolean().optional(),
  allowContactless: z.boolean().optional(),
  allowAtm: z.boolean().optional(),
  dailyLimitUsdCents: z.number().int().min(1000).max(2500000).optional(),
  monthlyLimitUsdCents: z.number().int().min(5000).max(10000000).optional(),
  notifTransactions: z.boolean().optional(),
  notifSecurity: z.boolean().optional(),
  notifDeclines: z.boolean().optional(),
  notifLimitAlerts: z.boolean().optional(),
  notifStatements: z.boolean().optional(),
});

cardsRouter.put('/controls/:edition', requireAuth, async (req: AuthRequest, res: Response) => {
  const edParsed = editionSchema.safeParse(req.params['edition']);
  if (!edParsed.success) {
    res.status(400).json({ error: 'Invalid card edition. Must be standard or premium.' });
    return;
  }
  const edition = edParsed.data;
  const spec = CARD_EDITIONS[edition];

  const parsed = controlsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid card control settings.' });
    return;
  }
  const d = parsed.data;

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [existing] = await db
      .select()
      .from(vintoraCardControls)
      .where(and(eq(vintoraCardControls.userId, user.id), eq(vintoraCardControls.edition, edition)))
      .limit(1);

    const base = existing ?? defaultControlsForEdition(edition);
    const daily = d.dailyLimitUsdCents ?? base.dailyLimitUsdCents;
    const monthly = d.monthlyLimitUsdCents ?? base.monthlyLimitUsdCents;

    if (daily > spec.maxDailyLimitUsdCents) {
      res.status(400).json({
        error: `Daily limit cannot exceed $${(spec.maxDailyLimitUsdCents / 100).toLocaleString()} for ${spec.name}.`,
      });
      return;
    }
    if (monthly > spec.maxMonthlyLimitUsdCents) {
      res.status(400).json({
        error: `Monthly limit cannot exceed $${(spec.maxMonthlyLimitUsdCents / 100).toLocaleString()} for ${spec.name}.`,
      });
      return;
    }
    if (daily > monthly) {
      res.status(400).json({ error: 'Daily spending limit cannot exceed the monthly spending limit.' });
      return;
    }

    const nextValues = {
      allowOnline: d.allowOnline ?? base.allowOnline,
      allowInternational: d.allowInternational ?? base.allowInternational,
      allowContactless: d.allowContactless ?? base.allowContactless,
      allowAtm: d.allowAtm ?? base.allowAtm,
      dailyLimitUsdCents: daily,
      monthlyLimitUsdCents: monthly,
      notifTransactions: d.notifTransactions ?? base.notifTransactions,
      notifSecurity: d.notifSecurity ?? base.notifSecurity,
      notifDeclines: d.notifDeclines ?? base.notifDeclines,
      notifLimitAlerts: d.notifLimitAlerts ?? base.notifLimitAlerts,
      notifStatements: d.notifStatements ?? base.notifStatements,
      updatedAt: new Date(),
    };

    const [saved] = await db
      .insert(vintoraCardControls)
      .values({ userId: user.id, edition, ...nextValues })
      .onConflictDoUpdate({
        target: [vintoraCardControls.userId, vintoraCardControls.edition],
        set: nextValues,
      })
      .returning();

    const isNotifOnly =
      d.allowOnline === undefined &&
      d.allowInternational === undefined &&
      d.allowContactless === undefined &&
      d.allowAtm === undefined &&
      d.dailyLimitUsdCents === undefined &&
      d.monthlyLimitUsdCents === undefined;

    await db.insert(vintoraCardEvents).values({
      userId: user.id,
      edition,
      eventType: isNotifOnly ? 'notifications_updated' : 'controls_updated',
      summary: isNotifOnly
        ? `Updated ${spec.name} notification preferences.`
        : `Saved ${spec.name} spending & permission preferences (daily $${(daily / 100).toLocaleString()}, monthly $${(monthly / 100).toLocaleString()}).`,
      metadataJson: JSON.stringify({ dailyLimitUsdCents: daily, monthlyLimitUsdCents: monthly }),
    });

    await recordAuditLog(
      user.id,
      isNotifOnly ? 'cards.notifications_updated' : 'cards.controls_updated',
      'vintora_card_controls',
      `${user.id}:${edition}`,
      `${spec.name} preferences saved`,
    );

    res.json({
      controls: {
        edition,
        allowOnline: saved.allowOnline,
        allowInternational: saved.allowInternational,
        allowContactless: saved.allowContactless,
        allowAtm: saved.allowAtm,
        dailyLimitUsdCents: saved.dailyLimitUsdCents,
        monthlyLimitUsdCents: saved.monthlyLimitUsdCents,
        notifTransactions: saved.notifTransactions,
        notifSecurity: saved.notifSecurity,
        notifDeclines: saved.notifDeclines,
        notifLimitAlerts: saved.notifLimitAlerts,
        notifStatements: saved.notifStatements,
        updatedAt: saved.updatedAt.toISOString(),
      },
      syncedToIssuer: false,
    });
  } catch (error) {
    console.error('Save card controls failed:', error);
    res.status(500).json({ error: 'Could not save card control preferences.' });
  }
});
