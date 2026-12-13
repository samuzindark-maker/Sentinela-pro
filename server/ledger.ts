import fs from 'fs';
import path from 'path';
import type { PlanConfig, PlanId, ServerPaymentRecord, ServerSubscription } from '../src/types/domain.ts';

interface LedgerState {
  planConfigs: Record<PlanId, PlanConfig>;
  subscriptions: Record<string, ServerSubscription>;
  payments: ServerPaymentRecord[];
  webhookEvents: Record<string, string>;
  aiUsage: Record<string, number>;
  extraAdmins: string[];
}

const DEFAULT_PLANS: Record<PlanId, PlanConfig> = {
  free: {
    id: 'free',
    name: 'Plano Gratuito',
    priceBrl: 0,
    dailyQuestionLimit: 10,
    weeklySimuladoLimit: 1,
    aiDailyLimit: 3,
    features: [
      '10 questões por dia',
      'Acesso a 4 matérias fundamentais',
      '1 simulado por semana',
      'Estatísticas básicas de desempenho',
      'Histórico dos últimos 7 dias',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Plano PRO',
    priceBrl: 19.9,
    dailyQuestionLimit: -1,
    weeklySimuladoLimit: -1,
    aiDailyLimit: 25,
    features: [
      'Questões ilimitadas',
      'Simulados ilimitados (10 a 100 questões)',
      'Todas as 12 matérias policiais',
      'Gabaritos comentados completos',
      'Caderno de erros automático',
      'Questões favoritas e ranking semanal',
      'Cronograma de estudos personalizado',
      'Experiência 100% sem anúncios',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Plano PREMIUM',
    priceBrl: 29.9,
    dailyQuestionLimit: -1,
    weeklySimuladoLimit: -1,
    aiDailyLimit: 100,
    features: [
      'Tudo do Plano PRO liberado',
      'Plano de estudos inteligente com IA',
      'Revisões programadas por algoritmo',
      'Simulados personalizados por banca/matéria',
      'Análise de desempenho avançada',
      'Identificação automática de pontos fracos',
      'Geração de exercícios inéditos com IA',
      'Maior cota diária do Assistente Sentinela',
    ],
  },
};

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LEDGER_FILE = path.join(DATA_DIR, 'sentinela-ledger.json');

let stateCache: LedgerState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureLoaded(): LedgerState {
  if (stateCache) return stateCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(LEDGER_FILE)) {
    try {
      const raw = fs.readFileSync(LEDGER_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<LedgerState>;
      stateCache = {
        planConfigs: parsed.planConfigs ?? structuredClone(DEFAULT_PLANS),
        subscriptions: parsed.subscriptions ?? {},
        payments: parsed.payments ?? [],
        webhookEvents: parsed.webhookEvents ?? {},
        aiUsage: parsed.aiUsage ?? {},
        extraAdmins: parsed.extraAdmins ?? [],
      };
      return stateCache;
    } catch {
      // Fallback to fresh defaults if corrupted
    }
  }
  stateCache = {
    planConfigs: structuredClone(DEFAULT_PLANS),
    subscriptions: {},
    payments: [],
    webhookEvents: {},
    aiUsage: {},
    extraAdmins: [],
  };
  persistSync(stateCache);
  return stateCache;
}

function persistSync(state: LedgerState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${LEDGER_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, LEDGER_FILE);
}

async function persistAsync(state: LedgerState): Promise<void> {
  const snapshot = JSON.stringify(state, null, 2);
  writeQueue = writeQueue.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${LEDGER_FILE}.tmp.${Date.now()}`;
    await fs.promises.writeFile(tmpFile, snapshot, 'utf-8');
    await fs.promises.rename(tmpFile, LEDGER_FILE);
  });
  return writeQueue;
}

export function getPlanConfigs(): Record<PlanId, PlanConfig> {
  return ensureLoaded().planConfigs;
}

export async function updatePlanConfig(planId: PlanId, patch: Partial<PlanConfig>): Promise<PlanConfig> {
  const state = ensureLoaded();
  const current = state.planConfigs[planId];
  const updated: PlanConfig = {
    ...current,
    name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim().slice(0, 60) : current.name,
    priceBrl: typeof patch.priceBrl === 'number' && patch.priceBrl >= 0 ? Number(patch.priceBrl.toFixed(2)) : current.priceBrl,
    dailyQuestionLimit: typeof patch.dailyQuestionLimit === 'number' ? Math.trunc(patch.dailyQuestionLimit) : current.dailyQuestionLimit,
    weeklySimuladoLimit: typeof patch.weeklySimuladoLimit === 'number' ? Math.trunc(patch.weeklySimuladoLimit) : current.weeklySimuladoLimit,
    aiDailyLimit: typeof patch.aiDailyLimit === 'number' ? Math.max(0, Math.trunc(patch.aiDailyLimit)) : current.aiDailyLimit,
    features: Array.isArray(patch.features) && patch.features.length > 0 ? patch.features.slice(0, 20) : current.features,
  };
  state.planConfigs[planId] = updated;
  await persistAsync(state);
  return updated;
}

export function getEffectiveSubscription(uid: string, email = '', displayName = ''): ServerSubscription {
  const state = ensureLoaded();
  const existing = state.subscriptions[uid];
  if (!existing) {
    return {
      uid,
      email,
      displayName,
      planId: 'free',
      status: 'active',
      gateway: 'free',
      autoRenew: false,
      updatedAt: new Date().toISOString(),
    };
  }
  // Check expiration
  if (
    existing.planId !== 'free' &&
    existing.currentPeriodEnd &&
    new Date(existing.currentPeriodEnd).getTime() < Date.now()
  ) {
    existing.status = 'expired';
    existing.planId = 'free';
    existing.updatedAt = new Date().toISOString();
    void persistAsync(state);
  }
  return existing;
}

export async function upsertSubscription(sub: ServerSubscription): Promise<ServerSubscription> {
  const state = ensureLoaded();
  state.subscriptions[sub.uid] = sub;
  await persistAsync(state);
  return sub;
}

export async function addPaymentRecord(record: ServerPaymentRecord): Promise<ServerPaymentRecord> {
  const state = ensureLoaded();
  const idx = state.payments.findIndex((p) => p.id === record.id);
  if (idx >= 0) {
    state.payments[idx] = record;
  } else {
    state.payments.unshift(record);
  }
  await persistAsync(state);
  return record;
}

export function findPaymentByIdOrMpId(idOrMpId: string): ServerPaymentRecord | undefined {
  const state = ensureLoaded();
  return state.payments.find((p) => p.id === idOrMpId || p.mpPaymentId === idOrMpId || p.mpPreferenceId === idOrMpId || p.mpPreapprovalId === idOrMpId);
}

export function getPaymentsForUser(uid: string): ServerPaymentRecord[] {
  return ensureLoaded().payments.filter((p) => p.uid === uid).slice(0, 50);
}

export function getAllPayments(): ServerPaymentRecord[] {
  return ensureLoaded().payments.slice(0, 200);
}

export function getAllSubscriptions(): ServerSubscription[] {
  return Object.values(ensureLoaded().subscriptions);
}

export function hasProcessedWebhook(eventKey: string): boolean {
  return Boolean(ensureLoaded().webhookEvents[eventKey]);
}

export async function markWebhookProcessed(eventKey: string): Promise<void> {
  const state = ensureLoaded();
  state.webhookEvents[eventKey] = new Date().toISOString();
  await persistAsync(state);
}

export function getAiUsageToday(uid: string): number {
  const today = new Date().toISOString().slice(0, 10);
  const key = `${uid}_${today}`;
  return ensureLoaded().aiUsage[key] ?? 0;
}

export async function incrementAiUsage(uid: string): Promise<number> {
  const state = ensureLoaded();
  const today = new Date().toISOString().slice(0, 10);
  const key = `${uid}_${today}`;
  const next = (state.aiUsage[key] ?? 0) + 1;
  state.aiUsage[key] = next;
  await persistAsync(state);
  return next;
}

export function getTotalAiUsageToday(): number {
  const todaySuffix = `_${new Date().toISOString().slice(0, 10)}`;
  const usage = ensureLoaded().aiUsage;
  return Object.entries(usage)
    .filter(([k]) => k.endsWith(todaySuffix))
    .reduce((acc, [, v]) => acc + v, 0);
}

export function isExtraAdminEmail(email: string): boolean {
  if (!email) return false;
  return ensureLoaded().extraAdmins.includes(email.toLowerCase());
}

export function getExtraAdmins(): string[] {
  return ensureLoaded().extraAdmins;
}

export async function setExtraAdmin(email: string, enabled: boolean): Promise<string[]> {
  const state = ensureLoaded();
  const normalized = email.trim().toLowerCase();
  if (!normalized) return state.extraAdmins;
  if (enabled && !state.extraAdmins.includes(normalized)) {
    state.extraAdmins.push(normalized);
  } else if (!enabled) {
    state.extraAdmins = state.extraAdmins.filter((e) => e !== normalized);
  }
  await persistAsync(state);
  return state.extraAdmins;
}
