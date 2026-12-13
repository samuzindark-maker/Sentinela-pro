import crypto from 'crypto';
import type { PlanId, ServerPaymentRecord } from '../src/types/domain.ts';
import {
  addPaymentRecord,
  findPaymentByIdOrMpId,
  getEffectiveSubscription,
  getPlanConfigs,
  markWebhookProcessed,
  upsertSubscription,
} from './ledger.ts';

const MP_API_BASE = 'https://api.mercadopago.com';

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN && process.env.MERCADOPAGO_ACCESS_TOKEN.trim().length > 10);
}

function getAccessToken(): string {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new Error('MERCADOPAGO_NOT_CONFIGURED');
  }
  return token;
}

export function verifyMercadoPagoSignature(params: {
  xSignature?: string;
  xRequestId?: string;
  dataId?: string;
}): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!secret) {
    // When webhook secret is unset, rely on direct Mercado Pago API verification lookup
    return true;
  }
  if (!params.xSignature || !params.xRequestId || !params.dataId) {
    return false;
  }
  const parts = params.xSignature.split(',').reduce<Record<string, string>>((acc, item) => {
    const [k, v] = item.split('=').map((s) => s.trim());
    if (k && v) acc[k] = v;
    return acc;
  }, {});
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  const manifest = `id:${params.dataId};request-id:${params.xRequestId};ts:${ts};`;
  const computed = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(v1));
  } catch {
    return false;
  }
}

export async function createMercadoPagoCheckout(input: {
  uid: string;
  email: string;
  displayName: string;
  planId: PlanId;
  method: 'pix' | 'card' | 'checkout_pro';
  appUrl: string;
}): Promise<ServerPaymentRecord> {
  if (input.planId === 'free') {
    throw new Error('Plano gratuito não requer pagamento.');
  }
  const token = getAccessToken();
  const plans = getPlanConfigs();
  const plan = plans[input.planId];
  if (!plan || plan.priceBrl <= 0) {
    throw new Error('Plano inválido ou valor não configurado.');
  }

  const orderId = `SP_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const externalRef = JSON.stringify({ orderId, uid: input.uid, planId: input.planId });
  const notificationUrl = `${input.appUrl.replace(/\/$/, '')}/api/payments/mercadopago/webhook`;

  if (input.method === 'pix') {
    const res = await fetch(`${MP_API_BASE}/v1/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': orderId,
      },
      body: JSON.stringify({
        transaction_amount: plan.priceBrl,
        description: `SENTINELA PRO — ${plan.name} (30 dias)`,
        payment_method_id: 'pix',
        external_reference: externalRef,
        notification_url: notificationUrl,
        payer: {
          email: input.email,
          first_name: input.displayName.split(' ')[0] || 'Candidato',
        },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || 'Falha ao gerar cobrança Pix no Mercado Pago.');
    }

    const record: ServerPaymentRecord = {
      id: orderId,
      uid: input.uid,
      email: input.email,
      planId: input.planId,
      amountBrl: plan.priceBrl,
      method: 'pix',
      status: data.status === 'approved' ? 'approved' : 'pending',
      mpPaymentId: String(data.id),
      pixQrCode: data?.point_of_interaction?.transaction_data?.qr_code,
      pixQrCodeBase64: data?.point_of_interaction?.transaction_data?.qr_code_base64,
      checkoutUrl: data?.point_of_interaction?.transaction_data?.ticket_url,
      createdAt: new Date().toISOString(),
    };
    await addPaymentRecord(record);
    return record;
  }

  if (input.method === 'card') {
    // Recurring monthly subscription via Mercado Pago Preapproval
    const res = await fetch(`${MP_API_BASE}/preapproval`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reason: `SENTINELA PRO — ${plan.name} Mensal`,
        external_reference: externalRef,
        payer_email: input.email,
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: plan.priceBrl,
          currency_id: 'BRL',
        },
        back_url: `${input.appUrl.replace(/\/$/, '')}/?pagamento=retorno&orderId=${orderId}`,
        status: 'pending',
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || 'Falha ao criar assinatura recorrente no Mercado Pago.');
    }

    const record: ServerPaymentRecord = {
      id: orderId,
      uid: input.uid,
      email: input.email,
      planId: input.planId,
      amountBrl: plan.priceBrl,
      method: 'card',
      status: 'pending',
      mpPreapprovalId: String(data.id),
      checkoutUrl: data.init_point,
      createdAt: new Date().toISOString(),
    };
    await addPaymentRecord(record);
    return record;
  }

  // Checkout Pro (Cartão à vista / Pix / Saldo MP)
  const res = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: [
        {
          id: input.planId,
          title: `SENTINELA PRO — ${plan.name} (Mensal)`,
          quantity: 1,
          currency_id: 'BRL',
          unit_price: plan.priceBrl,
        },
      ],
      payer: {
        email: input.email,
        name: input.displayName,
      },
      external_reference: externalRef,
      notification_url: notificationUrl,
      back_urls: {
        success: `${input.appUrl.replace(/\/$/, '')}/?pagamento=sucesso&orderId=${orderId}`,
        pending: `${input.appUrl.replace(/\/$/, '')}/?pagamento=pendente&orderId=${orderId}`,
        failure: `${input.appUrl.replace(/\/$/, '')}/?pagamento=falha&orderId=${orderId}`,
      },
      auto_return: 'approved',
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || 'Falha ao criar Checkout Pro no Mercado Pago.');
  }

  const record: ServerPaymentRecord = {
    id: orderId,
    uid: input.uid,
    email: input.email,
    planId: input.planId,
    amountBrl: plan.priceBrl,
    method: 'checkout_pro',
    status: 'pending',
    mpPreferenceId: String(data.id),
    checkoutUrl: data.init_point,
    createdAt: new Date().toISOString(),
  };
  await addPaymentRecord(record);
  return record;
}

async function activatePlanFromVerifiedMp(params: {
  uid: string;
  email: string;
  planId: PlanId;
  method: 'pix' | 'card' | 'checkout_pro';
  mpPaymentId?: string;
  mpPreapprovalId?: string;
  autoRenew: boolean;
}) {
  const existing = getEffectiveSubscription(params.uid, params.email);
  const now = new Date();
  const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  await upsertSubscription({
    ...existing,
    uid: params.uid,
    email: params.email || existing.email,
    planId: params.planId,
    status: 'active',
    gateway: 'mercadopago',
    paymentMethod: params.method,
    lastPaymentId: params.mpPaymentId ?? existing.lastPaymentId,
    preapprovalId: params.mpPreapprovalId ?? existing.preapprovalId,
    autoRenew: params.autoRenew,
    currentPeriodStart: now.toISOString(),
    currentPeriodEnd: periodEnd.toISOString(),
    updatedAt: now.toISOString(),
  });
}

export async function verifyAndSyncMercadoPagoPayment(mpId: string, topic: 'payment' | 'subscription_preapproval'): Promise<{ verified: boolean; status: string; planId?: PlanId }> {
  const token = getAccessToken();
  const plans = getPlanConfigs();

  if (topic === 'subscription_preapproval') {
    const res = await fetch(`${MP_API_BASE}/preapproval/${encodeURIComponent(mpId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || 'Não foi possível consultar assinatura no Mercado Pago.');
    }
    let parsedRef: { orderId?: string; uid?: string; planId?: PlanId } = {};
    try {
      parsedRef = JSON.parse(data.external_reference || '{}');
    } catch {
      // ignore
    }
    const existingRecord = findPaymentByIdOrMpId(String(mpId));
    const uid = parsedRef.uid || existingRecord?.uid;
    const planId = parsedRef.planId || existingRecord?.planId;
    if (!uid || !planId || !plans[planId]) {
      return { verified: false, status: data.status || 'unknown' };
    }

    if (data.status === 'authorized') {
      const paidAmount = Number(data?.auto_recurring?.transaction_amount ?? 0);
      if (paidAmount + 0.01 < plans[planId].priceBrl) {
        return { verified: false, status: 'amount_mismatch' };
      }
      await activatePlanFromVerifiedMp({
        uid,
        email: data.payer_email || existingRecord?.email || '',
        planId,
        method: 'card',
        mpPreapprovalId: String(mpId),
        autoRenew: true,
      });
      if (existingRecord) {
        await addPaymentRecord({
          ...existingRecord,
          status: 'approved',
          verifiedAt: new Date().toISOString(),
        });
      }
      await markWebhookProcessed(`preapproval_${mpId}_authorized`);
      return { verified: true, status: 'authorized', planId };
    }

    if (data.status === 'cancelled' || data.status === 'paused') {
      const sub = getEffectiveSubscription(uid);
      await upsertSubscription({
        ...sub,
        autoRenew: false,
        status: data.status === 'cancelled' ? 'cancelled' : sub.status,
        updatedAt: new Date().toISOString(),
      });
    }
    return { verified: false, status: data.status || 'pending' };
  }

  // Standard Payment lookup (/v1/payments/:id)
  const res = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(mpId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.message || 'Não foi possível consultar pagamento no Mercado Pago.');
  }

  let parsedRef: { orderId?: string; uid?: string; planId?: PlanId } = {};
  try {
    parsedRef = JSON.parse(data.external_reference || '{}');
  } catch {
    // ignore
  }
  const existingRecord = findPaymentByIdOrMpId(String(mpId)) || (parsedRef.orderId ? findPaymentByIdOrMpId(parsedRef.orderId) : undefined);
  const uid = parsedRef.uid || existingRecord?.uid;
  const planId = parsedRef.planId || existingRecord?.planId;
  if (!uid || !planId || !plans[planId]) {
    return { verified: false, status: data.status || 'unknown' };
  }

  const normalizedStatus: ServerPaymentRecord['status'] =
    data.status === 'approved'
      ? 'approved'
      : data.status === 'rejected'
        ? 'rejected'
        : data.status === 'cancelled'
          ? 'cancelled'
          : data.status === 'refunded'
            ? 'refunded'
            : 'pending';

  if (existingRecord) {
    await addPaymentRecord({
      ...existingRecord,
      mpPaymentId: String(mpId),
      status: normalizedStatus,
      verifiedAt: normalizedStatus === 'approved' ? new Date().toISOString() : existingRecord.verifiedAt,
    });
  }

  if (normalizedStatus === 'approved') {
    const paidAmount = Number(data.transaction_amount ?? 0);
    if (paidAmount + 0.01 < plans[planId].priceBrl) {
      return { verified: false, status: 'amount_mismatch' };
    }
    await activatePlanFromVerifiedMp({
      uid,
      email: data?.payer?.email || existingRecord?.email || '',
      planId,
      method: existingRecord?.method || 'pix',
      mpPaymentId: String(mpId),
      autoRenew: false,
    });
    await markWebhookProcessed(`payment_${mpId}_approved`);
    return { verified: true, status: 'approved', planId };
  }

  return { verified: false, status: normalizedStatus };
}

const GLOBAL_SYNC_COOLDOWN_MS = 60_000;
const USER_SYNC_COOLDOWN_MS = 25_000;
const MP_FETCH_TIMEOUT_MS = 4_500;

let lastGlobalSyncAt = 0;
let inFlightGlobalSync: Promise<void> | null = null;
const userSyncLastChecked = new Map<string, number>();
const inFlightUserSync = new Map<string, Promise<void>>();

interface ParsedExternalRef {
  orderId?: string;
  uid?: string;
  planId?: PlanId;
}

function parseExternalReference(raw?: unknown): ParsedExternalRef {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as ParsedExternalRef;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function applyApprovedPaymentData(data: Record<string, unknown>, expectedUid?: string): Promise<boolean> {
  if (data.status !== 'approved') return false;
  const plans = getPlanConfigs();
  const parsedRef = parseExternalReference(data.external_reference);
  const mpId = String(data.id ?? '');
  const existingRecord =
    (mpId ? findPaymentByIdOrMpId(mpId) : undefined) ||
    (parsedRef.orderId ? findPaymentByIdOrMpId(parsedRef.orderId) : undefined);

  const uid = parsedRef.uid || existingRecord?.uid;
  const planId = parsedRef.planId || existingRecord?.planId;
  if (!uid || !planId || planId === 'free' || !plans[planId]) return false;
  if (expectedUid && uid !== expectedUid) return false;

  const paidAmount = Number(data.transaction_amount ?? 0);
  if (paidAmount + 0.01 < plans[planId].priceBrl) return false;

  const paidAtRaw = (data.date_approved as string | undefined) || (data.date_created as string | undefined);
  const paidAtMs = paidAtRaw ? new Date(paidAtRaw).getTime() : Date.now();
  const safePaidAtMs = Number.isFinite(paidAtMs) ? paidAtMs : Date.now();
  const periodStart = new Date(safePaidAtMs);
  const periodEnd = new Date(safePaidAtMs + 30 * 24 * 60 * 60 * 1000);

  const payerObj = (data.payer as { email?: string } | undefined) || {};
  const email = payerObj.email || existingRecord?.email || '';
  const paymentMethodId = String(data.payment_method_id || '');
  const method: 'pix' | 'card' | 'checkout_pro' =
    existingRecord?.method || (paymentMethodId === 'pix' ? 'pix' : 'checkout_pro');

  const recordId = existingRecord?.id || parsedRef.orderId || `MP_${mpId}`;
  await addPaymentRecord({
    id: recordId,
    uid,
    email,
    planId,
    amountBrl: paidAmount,
    method,
    status: 'approved',
    mpPaymentId: mpId || existingRecord?.mpPaymentId,
    mpPreferenceId: existingRecord?.mpPreferenceId,
    pixQrCode: existingRecord?.pixQrCode,
    pixQrCodeBase64: existingRecord?.pixQrCodeBase64,
    checkoutUrl: existingRecord?.checkoutUrl,
    createdAt: existingRecord?.createdAt || periodStart.toISOString(),
    verifiedAt: new Date().toISOString(),
  });

  if (periodEnd.getTime() <= Date.now()) {
    return false;
  }

  const currentSub = getEffectiveSubscription(uid, email);
  const currentStartMs = currentSub.currentPeriodStart ? new Date(currentSub.currentPeriodStart).getTime() : 0;
  if (currentSub.planId === 'free' || currentSub.status !== 'active' || currentStartMs < safePaidAtMs) {
    await upsertSubscription({
      ...currentSub,
      uid,
      email: email || currentSub.email,
      planId,
      status: 'active',
      gateway: 'mercadopago',
      paymentMethod: method,
      lastPaymentId: mpId || currentSub.lastPaymentId,
      autoRenew: false,
      currentPeriodStart: periodStart.toISOString(),
      currentPeriodEnd: periodEnd.toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  return true;
}

async function applyAuthorizedPreapprovalData(sub: Record<string, unknown>, expectedUid?: string): Promise<boolean> {
  if (sub.status !== 'authorized') return false;
  const plans = getPlanConfigs();
  const parsedRef = parseExternalReference(sub.external_reference);
  const mpPreapprovalId = String(sub.id ?? '');
  const existingRecord =
    (mpPreapprovalId ? findPaymentByIdOrMpId(mpPreapprovalId) : undefined) ||
    (parsedRef.orderId ? findPaymentByIdOrMpId(parsedRef.orderId) : undefined);

  const uid = parsedRef.uid || existingRecord?.uid;
  const planId = parsedRef.planId || existingRecord?.planId;
  if (!uid || !planId || planId === 'free' || !plans[planId]) return false;
  if (expectedUid && uid !== expectedUid) return false;

  const autoRecurring = (sub.auto_recurring as { transaction_amount?: number } | undefined) || {};
  const paidAmount = Number(autoRecurring.transaction_amount ?? 0);
  if (paidAmount + 0.01 < plans[planId].priceBrl) return false;

  const startedRaw = (sub.date_created as string | undefined) || (sub.last_modified as string | undefined);
  const startedMs = startedRaw ? new Date(startedRaw).getTime() : Date.now();
  const safeStartedMs = Number.isFinite(startedMs) ? startedMs : Date.now();

  const nextPayRaw = sub.next_payment_date as string | undefined;
  const nextPayMs = nextPayRaw ? new Date(nextPayRaw).getTime() : 0;
  const periodEndMs =
    Number.isFinite(nextPayMs) && nextPayMs > Date.now()
      ? nextPayMs + 2 * 24 * 60 * 60 * 1000
      : Date.now() + 30 * 24 * 60 * 60 * 1000;

  const email = (sub.payer_email as string | undefined) || existingRecord?.email || '';
  const recordId = existingRecord?.id || parsedRef.orderId || `MP_PRE_${mpPreapprovalId}`;

  await addPaymentRecord({
    id: recordId,
    uid,
    email,
    planId,
    amountBrl: paidAmount,
    method: 'card',
    status: 'approved',
    mpPreapprovalId: mpPreapprovalId || existingRecord?.mpPreapprovalId,
    checkoutUrl: (sub.init_point as string | undefined) || existingRecord?.checkoutUrl,
    createdAt: existingRecord?.createdAt || new Date(safeStartedMs).toISOString(),
    verifiedAt: new Date().toISOString(),
  });

  const currentSub = getEffectiveSubscription(uid, email);
  const currentEndMs = currentSub.currentPeriodEnd ? new Date(currentSub.currentPeriodEnd).getTime() : 0;
  if (currentSub.planId === 'free' || currentSub.status !== 'active' || currentEndMs < periodEndMs) {
    await upsertSubscription({
      ...currentSub,
      uid,
      email: email || currentSub.email,
      planId,
      status: 'active',
      gateway: 'mercadopago',
      paymentMethod: 'card',
      preapprovalId: mpPreapprovalId || currentSub.preapprovalId,
      autoRenew: true,
      currentPeriodStart: new Date(safeStartedMs).toISOString(),
      currentPeriodEnd: new Date(periodEndMs).toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  return true;
}

export async function syncLedgerFromMercadoPago(force = false): Promise<void> {
  if (!isMercadoPagoConfigured()) return;
  if (!force && Date.now() - lastGlobalSyncAt < GLOBAL_SYNC_COOLDOWN_MS) return;
  if (inFlightGlobalSync) return inFlightGlobalSync;

  const run = (async () => {
    const token = getAccessToken();
    const [paymentsRes, preapprovalsRes] = await Promise.allSettled([
      fetch(`${MP_API_BASE}/v1/payments/search?status=approved&sort=date_approved&criteria=desc&limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(MP_FETCH_TIMEOUT_MS),
      }),
      fetch(`${MP_API_BASE}/preapproval/search?status=authorized&limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(MP_FETCH_TIMEOUT_MS),
      }),
    ]);

    if (paymentsRes.status === 'fulfilled' && paymentsRes.value.ok) {
      const payload = (await paymentsRes.value.json().catch(() => ({}))) as {
        results?: Record<string, unknown>[];
      };
      for (const item of payload.results || []) {
        await applyApprovedPaymentData(item).catch(() => false);
      }
    }

    if (preapprovalsRes.status === 'fulfilled' && preapprovalsRes.value.ok) {
      const payload = (await preapprovalsRes.value.json().catch(() => ({}))) as {
        results?: Record<string, unknown>[];
      };
      for (const item of payload.results || []) {
        await applyAuthorizedPreapprovalData(item).catch(() => false);
      }
    }

    lastGlobalSyncAt = Date.now();
  })().finally(() => {
    inFlightGlobalSync = null;
  });

  inFlightGlobalSync = run;
  return run;
}

export async function syncUserSubscriptionFromMercadoPago(
  uid: string,
  email: string,
  force = false,
): Promise<void> {
  if (!isMercadoPagoConfigured() || !uid) return;
  const lastCheck = userSyncLastChecked.get(uid) || 0;
  if (!force && Date.now() - lastCheck < USER_SYNC_COOLDOWN_MS) return;
  const existingFlight = inFlightUserSync.get(uid);
  if (existingFlight) return existingFlight;

  const run = (async () => {
    await syncLedgerFromMercadoPago(force);
    const afterGlobal = getEffectiveSubscription(uid, email);
    if (afterGlobal.planId === 'free' && email) {
      const token = getAccessToken();
      const [userPayRes, userSubRes] = await Promise.allSettled([
        fetch(
          `${MP_API_BASE}/v1/payments/search?payer.email=${encodeURIComponent(email)}&status=approved&sort=date_approved&criteria=desc&limit=20`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(MP_FETCH_TIMEOUT_MS),
          },
        ),
        fetch(
          `${MP_API_BASE}/preapproval/search?payer_email=${encodeURIComponent(email)}&status=authorized&limit=20`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(MP_FETCH_TIMEOUT_MS),
          },
        ),
      ]);

      if (userPayRes.status === 'fulfilled' && userPayRes.value.ok) {
        const payload = (await userPayRes.value.json().catch(() => ({}))) as {
          results?: Record<string, unknown>[];
        };
        for (const item of payload.results || []) {
          await applyApprovedPaymentData(item, uid).catch(() => false);
        }
      }

      if (userSubRes.status === 'fulfilled' && userSubRes.value.ok) {
        const payload = (await userSubRes.value.json().catch(() => ({}))) as {
          results?: Record<string, unknown>[];
        };
        for (const item of payload.results || []) {
          await applyAuthorizedPreapprovalData(item, uid).catch(() => false);
        }
      }
    }
    userSyncLastChecked.set(uid, Date.now());
  })().finally(() => {
    inFlightUserSync.delete(uid);
  });

  inFlightUserSync.set(uid, run);
  return run;
}

export async function cancelMercadoPagoSubscription(uid: string): Promise<void> {
  const sub = getEffectiveSubscription(uid);
  if (sub.preapprovalId && isMercadoPagoConfigured()) {
    const token = getAccessToken();
    await fetch(`${MP_API_BASE}/preapproval/${encodeURIComponent(sub.preapprovalId)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
    });
  }
  await upsertSubscription({
    ...sub,
    autoRenew: false,
    status: 'cancelled',
    updatedAt: new Date().toISOString(),
  });
}
