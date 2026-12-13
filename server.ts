import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { PlanId } from './src/types/domain.ts';
import {
  askAiTutor,
  explainQuestionWithAi,
  generateSmartStudyPlanWithAi,
  generateTopicSummaryWithAi,
  generateTrainingQuestionsWithAi,
} from './server/gemini.ts';
import {
  getAiUsageToday,
  getAllPayments,
  getAllSubscriptions,
  getEffectiveSubscription,
  getExtraAdmins,
  getPaymentsForUser,
  getPlanConfigs,
  getTotalAiUsageToday,
  hasProcessedWebhook,
  incrementAiUsage,
  isExtraAdminEmail,
  markWebhookProcessed,
  setExtraAdmin,
  updatePlanConfig,
  upsertSubscription,
} from './server/ledger.ts';
import {
  cancelMercadoPagoSubscription,
  createMercadoPagoCheckout,
  isMercadoPagoConfigured,
  syncLedgerFromMercadoPago,
  syncUserSubscriptionFromMercadoPago,
  verifyAndSyncMercadoPagoPayment,
  verifyMercadoPagoSignature,
} from './server/mercadopago.ts';

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
    if (parsed.projectId) return parsed.projectId;
  }
  return process.env.GOOGLE_CLOUD_PROJECT || '';
}

const projectId = loadFirebaseProjectId();
const firebaseAdminApp = getApps().length ? getApp() : initializeApp(projectId ? { projectId } : {});
const adminAuth = getAuth(firebaseAdminApp);

const PRIMARY_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'raizabarbosa05@gmail.com').trim().toLowerCase();

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

function isAuthorizedAdminToken(decoded: DecodedIdToken): boolean {
  const email = (decoded.email || '').trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  if (!email || !emailVerified) return false;
  return email === PRIMARY_ADMIN_EMAIL || isExtraAdminEmail(email);
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Token de autenticação ausente.' });
      return;
    }
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Token inválido.' });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({
      error: 'Sessão expirada ou inválida. Faça login novamente.',
      details: err instanceof Error ? err.message : undefined,
    });
  }
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  await requireAuth(req, res, () => {
    if (!req.user || !isAuthorizedAdminToken(req.user)) {
      res.status(403).json({ error: 'Acesso restrito a administradores autorizados com e-mail verificado.' });
      return;
    }
    next();
  });
}

function resolveAppUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') return envUrl;
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'sentinela-pro-api' });
  });

  // Public Plan Configurations (authoritative prices & limits)
  app.get('/api/plans', (_req, res) => {
    const plans = getPlanConfigs();
    res.json({
      plans: [plans.free, plans.pro, plans.premium],
      mercadoPagoConfigured: isMercadoPagoConfigured(),
    });
  });

  // Current User Subscription & Quota
  app.get('/api/subscription/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const email = req.user!.email || '';
    const displayName = (req.user!.name as string | undefined) || email.split('@')[0] || 'Candidato';
    const initialSub = getEffectiveSubscription(uid, email, displayName);
    if (initialSub.planId === 'free' && isMercadoPagoConfigured()) {
      await syncUserSubscriptionFromMercadoPago(uid, email).catch(() => undefined);
    }
    const subscription = getEffectiveSubscription(uid, email, displayName);
    const plans = getPlanConfigs();
    const activePlan = plans[subscription.planId] || plans.free;
    const aiUsedToday = getAiUsageToday(uid);
    const payments = getPaymentsForUser(uid);

    res.json({
      subscription,
      planConfig: activePlan,
      aiUsedToday,
      aiDailyLimit: activePlan.aiDailyLimit,
      isAdmin: isAuthorizedAdminToken(req.user!),
      mercadoPagoConfigured: isMercadoPagoConfigured(),
      payments,
    });
  });

  // Create Mercado Pago Checkout (Pix / Recurring Card / Checkout Pro)
  app.post('/api/payments/checkout', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { planId, method } = req.body as { planId?: PlanId; method?: 'pix' | 'card' | 'checkout_pro' };
      if (planId !== 'pro' && planId !== 'premium') {
        res.status(400).json({ error: 'Selecione o Plano PRO ou PREMIUM.' });
        return;
      }
      const chosenMethod = method === 'pix' || method === 'card' || method === 'checkout_pro' ? method : 'pix';
      if (!isMercadoPagoConfigured()) {
        res.status(503).json({
          error: 'Gateway Mercado Pago não configurado no servidor. Configure MERCADOPAGO_ACCESS_TOKEN nas variáveis de ambiente.',
          code: 'MERCADOPAGO_NOT_CONFIGURED',
        });
        return;
      }

      const record = await createMercadoPagoCheckout({
        uid: req.user!.uid,
        email: req.user!.email || 'candidato@sentinelapro.com.br',
        displayName: (req.user!.name as string | undefined) || 'Candidato Sentinela',
        planId,
        method: chosenMethod,
        appUrl: resolveAppUrl(req),
      });

      res.json({ payment: record });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao iniciar pagamento no Mercado Pago.',
      });
    }
  });

  // Explicit Server Verification of a Mercado Pago Payment / Preapproval
  app.post('/api/payments/verify', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { mpPaymentId, mpPreapprovalId, orderId } = req.body as {
        mpPaymentId?: string;
        mpPreapprovalId?: string;
        orderId?: string;
      };
      if (!isMercadoPagoConfigured()) {
        res.status(503).json({ error: 'Mercado Pago não configurado no servidor.' });
        return;
      }
      if (mpPreapprovalId) {
        const result = await verifyAndSyncMercadoPagoPayment(String(mpPreapprovalId), 'subscription_preapproval');
        res.json({ ...result, subscription: getEffectiveSubscription(req.user!.uid, req.user!.email || '') });
        return;
      }
      if (mpPaymentId) {
        const result = await verifyAndSyncMercadoPagoPayment(String(mpPaymentId), 'payment');
        res.json({ ...result, subscription: getEffectiveSubscription(req.user!.uid, req.user!.email || '') });
        return;
      }
      if (orderId) {
        await syncUserSubscriptionFromMercadoPago(req.user!.uid, req.user!.email || '', true);
        const subscription = getEffectiveSubscription(req.user!.uid, req.user!.email || '');
        const verified = subscription.planId !== 'free' && subscription.status === 'active';
        res.json({
          verified,
          status: verified ? 'approved' : 'pending',
          planId: verified ? subscription.planId : undefined,
          subscription,
        });
        return;
      }
      res.status(400).json({ error: 'Informe mpPaymentId, mpPreapprovalId ou orderId.' });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao validar pagamento.',
      });
    }
  });

  // Cancel recurring subscription
  app.post('/api/payments/cancel', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      await cancelMercadoPagoSubscription(req.user!.uid);
      const subscription = getEffectiveSubscription(req.user!.uid, req.user!.email || '');
      res.json({ ok: true, subscription });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao cancelar renovação automática.',
      });
    }
  });

  // Mercado Pago Webhook (Server-to-Server authoritative confirmation)
  app.post('/api/payments/mercadopago/webhook', async (req, res) => {
    try {
      const xSignature = req.headers['x-signature'] as string | undefined;
      const xRequestId = req.headers['x-request-id'] as string | undefined;
      const queryDataId = (req.query['data.id'] as string | undefined) || (req.query.id as string | undefined);
      const bodyDataId = req.body?.data?.id ? String(req.body.data.id) : undefined;
      const dataId = queryDataId || bodyDataId;
      const topic = (req.query.type as string | undefined) || (req.query.topic as string | undefined) || req.body?.type || req.body?.topic;

      if (!verifyMercadoPagoSignature({ xSignature, xRequestId, dataId })) {
        res.status(401).json({ error: 'Assinatura de webhook inválida.' });
        return;
      }

      if (!dataId) {
        res.status(200).json({ ignored: true });
        return;
      }

      const eventKey = `${topic || 'payment'}_${dataId}_${req.body?.action || 'notify'}`;
      if (hasProcessedWebhook(eventKey)) {
        res.status(200).json({ deduplicated: true });
        return;
      }

      if (isMercadoPagoConfigured()) {
        const normalizedTopic = topic === 'subscription_preapproval' || topic === 'preapproval' ? 'subscription_preapproval' : 'payment';
        await verifyAndSyncMercadoPagoPayment(dataId, normalizedTopic);
      }
      await markWebhookProcessed(eventKey);
      res.status(200).json({ received: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro no processamento do webhook.',
      });
    }
  });

  // Helper to enforce AI quota by subscription plan
  async function checkAndConsumeAiQuota(req: AuthenticatedRequest, res: Response, requirePremium = false): Promise<boolean> {
    const uid = req.user!.uid;
    const sub = getEffectiveSubscription(uid, req.user!.email || '');
    const plans = getPlanConfigs();
    const plan = plans[sub.planId] || plans.free;

    if (requirePremium && sub.planId !== 'premium' && !isAuthorizedAdminToken(req.user!)) {
      res.status(403).json({
        error: 'Este recurso avançado de IA é exclusivo do Plano PREMIUM.',
        code: 'PREMIUM_REQUIRED',
      });
      return false;
    }

    const used = getAiUsageToday(uid);
    if (used >= plan.aiDailyLimit && !isAuthorizedAdminToken(req.user!)) {
      res.status(429).json({
        error: `Limite diário de ${plan.aiDailyLimit} consultas à IA atingido no ${plan.name}. Faça upgrade para ampliar sua cota.`,
        code: 'AI_QUOTA_EXCEEDED',
        aiUsedToday: used,
        aiDailyLimit: plan.aiDailyLimit,
      });
      return false;
    }
    return true;
  }

  // Gemini AI Study Assistant Routes
  app.post('/api/ai/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!(await checkAndConsumeAiQuota(req, res, false))) return;
      const { message, context } = req.body as { message?: string; context?: string };
      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Envie uma pergunta válida.' });
        return;
      }
      const reply = await askAiTutor(message.trim().slice(0, 2000), context?.slice(0, 1500));
      const aiUsedToday = await incrementAiUsage(req.user!.uid);
      res.json({ reply, aiUsedToday });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao consultar o Assistente Sentinela.',
      });
    }
  });

  app.post('/api/ai/explain-question', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!(await checkAndConsumeAiQuota(req, res, false))) return;
      const { statement, options, correctIndex, selectedIndex, subjectName, topic } = req.body as {
        statement?: string;
        options?: string[];
        correctIndex?: number;
        selectedIndex?: number;
        subjectName?: string;
        topic?: string;
      };
      if (!statement || !Array.isArray(options) || options.length !== 5 || typeof correctIndex !== 'number') {
        res.status(400).json({ error: 'Dados da questão inválidos para explicação.' });
        return;
      }
      const explanation = await explainQuestionWithAi({
        statement,
        options,
        correctIndex,
        selectedIndex,
        subjectName: subjectName || 'Geral',
        topic: topic || 'Edital Policial',
      });
      const aiUsedToday = await incrementAiUsage(req.user!.uid);
      res.json({ explanation, aiUsedToday });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao explicar questão.',
      });
    }
  });

  app.post('/api/ai/summary', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!(await checkAndConsumeAiQuota(req, res, false))) return;
      const { subjectName, topic, targetCareer } = req.body as {
        subjectName?: string;
        topic?: string;
        targetCareer?: string;
      };
      if (!subjectName || !topic) {
        res.status(400).json({ error: 'Informe a disciplina e o assunto para gerar o resumo.' });
        return;
      }
      const summary = await generateTopicSummaryWithAi(subjectName, topic, targetCareer || 'Carreira Policial');
      const aiUsedToday = await incrementAiUsage(req.user!.uid);
      res.json({ summary, aiUsedToday });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao gerar resumo.',
      });
    }
  });

  app.post('/api/ai/study-plan', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!(await checkAndConsumeAiQuota(req, res, true))) return;
      const { targetCareer, dailyHours, prioritySubjects, weakTopics } = req.body as {
        targetCareer?: string;
        dailyHours?: number;
        prioritySubjects?: string[];
        weakTopics?: string[];
      };
      const plan = await generateSmartStudyPlanWithAi({
        targetCareer: targetCareer || 'Polícia Federal / PRF',
        dailyHours: Number(dailyHours) || 3,
        prioritySubjects: Array.isArray(prioritySubjects) ? prioritySubjects : [],
        weakTopics: Array.isArray(weakTopics) ? weakTopics : [],
      });
      const aiUsedToday = await incrementAiUsage(req.user!.uid);
      res.json({ ...plan, aiUsedToday });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao gerar plano inteligente.',
      });
    }
  });

  app.post('/api/ai/generate-practice', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!(await checkAndConsumeAiQuota(req, res, false))) return;
      const { subjectName, topic, difficulty, count } = req.body as {
        subjectName?: string;
        topic?: string;
        difficulty?: 'Fácil' | 'Médio' | 'Difícil';
        count?: number;
      };
      if (!subjectName || !topic) {
        res.status(400).json({ error: 'Informe disciplina e assunto para gerar exercícios.' });
        return;
      }
      const questions = await generateTrainingQuestionsWithAi({
        subjectName,
        topic,
        difficulty: difficulty || 'Médio',
        count: Number(count) || 2,
      });
      const aiUsedToday = await incrementAiUsage(req.user!.uid);
      res.json({ questions, aiUsedToday });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao gerar exercícios inéditos.',
      });
    }
  });

  // Admin API Endpoints
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    if (isMercadoPagoConfigured()) {
      await syncLedgerFromMercadoPago(false).catch(() => undefined);
    }
    const plans = getPlanConfigs();
    const subscriptions = getAllSubscriptions();
    const payments = getAllPayments();
    const approvedPayments = payments.filter((p) => p.status === 'approved');
    const totalRevenueBrl = approvedPayments.reduce((acc, p) => acc + p.amountBrl, 0);
    const activePro = subscriptions.filter((s) => s.planId === 'pro' && s.status === 'active').length;
    const activePremium = subscriptions.filter((s) => s.planId === 'premium' && s.status === 'active').length;

    res.json({
      plans: [plans.free, plans.pro, plans.premium],
      metrics: {
        activePro,
        activePremium,
        mrrEstimatedBrl: Number((activePro * plans.pro.priceBrl + activePremium * plans.premium.priceBrl).toFixed(2)),
        totalVerifiedRevenueBrl: Number(totalRevenueBrl.toFixed(2)),
        totalPayments: payments.length,
        aiUsageToday: getTotalAiUsageToday(),
        mercadoPagoConfigured: isMercadoPagoConfigured(),
      },
      subscriptions,
      payments,
      extraAdmins: getExtraAdmins(),
      primaryAdminEmail: PRIMARY_ADMIN_EMAIL,
    });
  });

  app.put('/api/admin/plans/:planId', requireAdmin, async (req, res) => {
    const planId = req.params.planId as PlanId;
    if (planId !== 'free' && planId !== 'pro' && planId !== 'premium') {
      res.status(400).json({ error: 'Plano inválido.' });
      return;
    }
    const updated = await updatePlanConfig(planId, req.body || {});
    res.json({ plan: updated });
  });

  app.post('/api/admin/subscriptions/grant', requireAdmin, async (req, res) => {
    const { uid, email, displayName, planId } = req.body as {
      uid?: string;
      email?: string;
      displayName?: string;
      planId?: PlanId;
    };
    if (!uid || (planId !== 'free' && planId !== 'pro' && planId !== 'premium')) {
      res.status(400).json({ error: 'UID e plano válidos são obrigatórios.' });
      return;
    }
    const existing = getEffectiveSubscription(uid, email || '', displayName || '');
    const now = new Date();
    const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const updated = await upsertSubscription({
      ...existing,
      uid,
      email: email || existing.email,
      displayName: displayName || existing.displayName,
      planId,
      status: 'active',
      gateway: planId === 'free' ? 'free' : 'mercadopago',
      autoRenew: false,
      currentPeriodStart: now.toISOString(),
      currentPeriodEnd: planId === 'free' ? undefined : end.toISOString(),
      updatedAt: now.toISOString(),
    });
    res.json({ subscription: updated });
  });

  app.post('/api/admin/admins', requireAdmin, async (req, res) => {
    const { email, enabled } = req.body as { email?: string; enabled?: boolean };
    if (!email || typeof email !== 'string') {
      res.status(400).json({ error: 'E-mail válido é obrigatório.' });
      return;
    }
    const list = await setExtraAdmin(email, Boolean(enabled));
    res.json({ extraAdmins: list });
  });

  // Vite Dev Middleware or Static Production Build
  if ((process.env.NODE_ENV || '').trim().toLowerCase() !== 'production') {
    app.use(express.static(path.resolve(process.cwd(), 'public')));
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SENTINELA PRO server listening on http://0.0.0.0:${PORT}`);
    if (isMercadoPagoConfigured()) {
      void syncLedgerFromMercadoPago(true).catch(() => undefined);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
