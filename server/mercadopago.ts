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
