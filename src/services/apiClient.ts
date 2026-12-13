import { auth } from '../lib/firebase';
import type { PlanConfig, PlanId, ServerPaymentRecord, ServerSubscription } from '../types/domain';

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Usuário não autenticado.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro na requisição (${res.status}).`);
  }
  return data;
}

export async function fetchPublicPlans(): Promise<{ plans: PlanConfig[]; mercadoPagoConfigured: boolean }> {
  const res = await fetch('/api/plans');
  return parseJsonResponse(res);
}

export async function fetchMySubscription(): Promise<{
  subscription: ServerSubscription;
  planConfig: PlanConfig;
  aiUsedToday: number;
  aiDailyLimit: number;
  isAdmin: boolean;
  mercadoPagoConfigured: boolean;
  payments: ServerPaymentRecord[];
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/subscription/me', { headers });
  return parseJsonResponse(res);
}

export async function createCheckout(planId: PlanId, method: 'pix' | 'card' | 'checkout_pro'): Promise<{ payment: ServerPaymentRecord }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify({ planId, method }),
  });
  return parseJsonResponse(res);
}

export async function verifyPaymentOnServer(params: {
  mpPaymentId?: string;
  mpPreapprovalId?: string;
  orderId?: string;
}): Promise<{
  verified: boolean;
  status: string;
  planId?: PlanId;
  subscription: ServerSubscription;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function cancelAutoRenew(): Promise<{ ok: boolean; subscription: ServerSubscription }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/cancel', {
    method: 'POST',
    headers,
  });
  return parseJsonResponse(res);
}

export async function sendAiChat(message: string, context?: string): Promise<{ reply: string; aiUsedToday: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({ message, context }),
  });
  return parseJsonResponse(res);
}

export async function explainQuestionAi(payload: {
  statement: string;
  options: string[];
  correctIndex: number;
  selectedIndex?: number;
  subjectName: string;
  topic: string;
}): Promise<{ explanation: string; aiUsedToday: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/explain-question', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function generateTopicSummaryAi(payload: {
  subjectName: string;
  topic: string;
  targetCareer: string;
}): Promise<{ summary: string; aiUsedToday: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/summary', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function generateSmartStudyPlanAi(payload: {
  targetCareer: string;
  dailyHours: number;
  prioritySubjects: string[];
  weakTopics: string[];
}): Promise<{
  aiSummary: string;
  tasks: Array<{
    dayLabel: string;
    subjectName: string;
    topic: string;
    durationMin: number;
    taskType: 'questoes' | 'teoria' | 'revisao' | 'simulado';
  }>;
  aiUsedToday: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/study-plan', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function generateTrainingQuestionsAi(payload: {
  subjectName: string;
  topic: string;
  difficulty: 'Fácil' | 'Médio' | 'Difícil';
  count: number;
}): Promise<{
  questions: Array<{
    statement: string;
    options: [string, string, string, string, string];
    correctIndex: number;
    explanation: string;
  }>;
  aiUsedToday: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/generate-practice', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function fetchAdminOverview(): Promise<{
  plans: PlanConfig[];
  metrics: {
    activePro: number;
    activePremium: number;
    mrrEstimatedBrl: number;
    totalVerifiedRevenueBrl: number;
    totalPayments: number;
    aiUsageToday: number;
    mercadoPagoConfigured: boolean;
  };
  subscriptions: ServerSubscription[];
  payments: ServerPaymentRecord[];
  extraAdmins: string[];
  primaryAdminEmail: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/overview', { headers });
  return parseJsonResponse(res);
}

export async function updateAdminPlanOnServer(planId: PlanId, patch: Partial<PlanConfig>): Promise<{ plan: PlanConfig }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/plans/${planId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(patch),
  });
  return parseJsonResponse(res);
}

export async function adminGrantSubscriptionOnServer(payload: {
  uid: string;
  email: string;
  displayName: string;
  planId: PlanId;
}): Promise<{ subscription: ServerSubscription }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/subscriptions/grant', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function adminToggleExtraAdmin(email: string, enabled: boolean): Promise<{ extraAdmins: string[] }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/admins', {
    method: 'POST',
    headers,
    body: JSON.stringify({ email, enabled }),
  });
  return parseJsonResponse(res);
}
