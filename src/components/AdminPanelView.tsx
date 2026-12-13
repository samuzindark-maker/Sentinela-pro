import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Database,
  DollarSign,
  Loader2,
  Megaphone,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  adminGrantSubscriptionOnServer,
  adminToggleExtraAdmin,
  fetchAdminOverview,
  updateAdminPlanOnServer,
} from '../services/apiClient';
import {
  adminCreateAnnouncement,
  adminDeleteAnnouncement,
  adminDeleteQuestion,
  adminFetchUsersList,
  adminSeedCatalogToFirestore,
  adminUpdateUserRoleOrPlan,
  adminUpsertPlanConfigInFirestore,
  adminUpsertQuestion,
  adminUpsertSubject,
} from '../services/firestoreService';
import type {
  Announcement,
  DifficultyLevel,
  PlanConfig,
  PlanId,
  Question,
  ServerPaymentRecord,
  ServerSubscription,
  Subject,
  UserProfile,
} from '../types/domain';
import { useToast } from './ToastContext';

interface AdminPanelViewProps {
  adminUid: string;
  subjects: Subject[];
  questions: Question[];
  announcements: Announcement[];
  plans: PlanConfig[];
  onRefreshAll: () => Promise<void>;
  onClose: () => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  adminUid,
  subjects,
  questions,
  announcements,
  plans,
  onRefreshAll,
  onClose,
}) => {
  const [tab, setTab] = useState<'overview' | 'questions' | 'plans' | 'users' | 'announcements'>('overview');
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [metrics, setMetrics] = useState<{
    activePro: number;
    activePremium: number;
    mrrEstimatedBrl: number;
    totalVerifiedRevenueBrl: number;
    totalPayments: number;
    aiUsageToday: number;
    mercadoPagoConfigured: boolean;
  } | null>(null);
  const [serverSubs, setServerSubs] = useState<ServerSubscription[]>([]);
  const [serverPayments, setServerPayments] = useState<ServerPaymentRecord[]>([]);
  const [firestoreUsers, setFirestoreUsers] = useState<UserProfile[]>([]);
  const [extraAdmins, setExtraAdmins] = useState<string[]>([]);
  const [primaryAdminEmail, setPrimaryAdminEmail] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  // Plan editor state
  const [editablePlans, setEditablePlans] = useState<PlanConfig[]>(plans);
  const [savingPlan, setSavingPlan] = useState<PlanId | null>(null);

  // Question editor state
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [qSubjectId, setQSubjectId] = useState(subjects[0]?.id || 'constitucional');
  const [qTopic, setQTopic] = useState('');
  const [qStatement, setQStatement] = useState('');
  const [qOpts, setQOpts] = useState<[string, string, string, string, string]>(['', '', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState<DifficultyLevel>('Médio');
  const [qBanca, setQBanca] = useState('Autoral Sentinela');
  const [qSourceLabel, setQSourceLabel] = useState('Autoral Sentinela Pro');
  const [savingQ, setSavingQ] = useState(false);

  // New subject state
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjDesc, setNewSubjDesc] = useState('');
  const [newSubjFree, setNewSubjFree] = useState(false);

  // Announcement state
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'info' | 'important' | 'urgent'>('important');

  const { showToast } = useToast();

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [overview, users] = await Promise.all([
        fetchAdminOverview(),
        adminFetchUsersList().catch(() => [] as UserProfile[]),
      ]);
      setMetrics(overview.metrics);
      setServerSubs(overview.subscriptions);
      setServerPayments(overview.payments);
      setEditablePlans(overview.plans);
      setExtraAdmins(overview.extraAdmins);
      setPrimaryAdminEmail(overview.primaryAdminEmail);
      setFirestoreUsers(users);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar dados administrativos.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setEditablePlans(plans);
  }, [plans]);

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      const res = await adminSeedCatalogToFirestore(adminUid);
      await onRefreshAll();
      showToast(`Catálogo inicial gravado no Firestore (${res.seededCount} registros).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao semear Firestore.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const resetQuestionForm = () => {
    setEditingQ(null);
    setQSubjectId(subjects[0]?.id || 'constitucional');
    setQTopic('');
    setQStatement('');
    setQOpts(['', '', '', '', '']);
    setQCorrect(0);
    setQExplanation('');
    setQDifficulty('Médio');
    setQBanca('Autoral Sentinela');
    setQSourceLabel('Autoral Sentinela Pro');
  };

  const handleEditQuestion = (q: Question) => {
    setEditingQ(q);
    setQSubjectId(q.subjectId);
    setQTopic(q.topic);
    setQStatement(q.statement);
    setQOpts([...q.options]);
    setQCorrect(q.correctIndex);
    setQExplanation(q.explanation);
    setQDifficulty(q.difficulty);
    setQBanca(q.banca);
    setQSourceLabel(q.sourceLabel);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const subj = subjects.find((s) => s.id === qSubjectId);
    if (!subj) return;
    setSavingQ(true);
    try {
      const payload: Question = {
        id: editingQ ? editingQ.id : `q_${Date.now()}`,
        subjectId: subj.id,
        subjectName: subj.name,
        topic: qTopic.trim() || 'Geral',
        statement: qStatement.trim(),
        options: qOpts,
        correctIndex: qCorrect,
        explanation: qExplanation.trim(),
        difficulty: qDifficulty,
        banca: qBanca.trim() || 'Autoral Sentinela',
        isOriginal: qBanca.toLowerCase().includes('autoral'),
        sourceLabel: qSourceLabel.trim() || 'Autoral Sentinela Pro',
        active: true,
      };
      await adminUpsertQuestion(payload);
      await onRefreshAll();
      resetQuestionForm();
      showToast('Questão salva no Firestore com sucesso.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar questão.', 'error');
    } finally {
      setSavingQ(false);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    try {
      await adminDeleteQuestion(id);
      await onRefreshAll();
      showToast('Questão removida do banco.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir questão.', 'error');
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) return;
    const slug = newSubjName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    try {
      await adminUpsertSubject({
        id: slug || `subj_${Date.now()}`,
        name: newSubjName.trim(),
        slug: slug || `subj-${Date.now()}`,
        description: newSubjDesc.trim() || 'Disciplina policial cadastrada pelo administrador.',
        freeTierAllowed: newSubjFree,
        order: subjects.length + 1,
      });
      setNewSubjName('');
      setNewSubjDesc('');
      await onRefreshAll();
      showToast('Disciplina cadastrada com sucesso.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar disciplina.', 'error');
    }
  };

  const handleSavePlan = async (plan: PlanConfig) => {
    setSavingPlan(plan.id);
    try {
      await updateAdminPlanOnServer(plan.id, plan);
      await adminUpsertPlanConfigInFirestore(plan).catch(() => undefined);
      await onRefreshAll();
      showToast(`Configurações e preço do ${plan.name} atualizados.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar plano.', 'error');
    } finally {
      setSavingPlan(null);
    }
  };

  const handleGrantPlan = async (user: UserProfile, planId: PlanId) => {
    try {
      await adminGrantSubscriptionOnServer({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        planId,
      });
      await adminUpdateUserRoleOrPlan(user.uid, { planId }).catch(() => undefined);
      await loadAdminData();
      showToast(`Plano de ${user.displayName} atualizado para ${planId.toUpperCase()}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar assinatura.', 'error');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    try {
      await adminCreateAnnouncement({
        id: `aviso_${Date.now()}`,
        title: annTitle.trim(),
        body: annBody.trim(),
        priority: annPriority,
        active: true,
        authorId: adminUid,
      });
      setAnnTitle('');
      setAnnBody('');
      await onRefreshAll();
      showToast('Aviso publicado para todos os estudantes.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao publicar aviso.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#16191D] text-zinc-300 hover:text-white"
            aria-label="Voltar"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="font-mono text-xs text-[#D4AF37]">ÁREA RESTRITA</p>
            <h1 className="font-display text-2xl font-bold text-white">Painel Administrativo</h1>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#16191D] p-1">
          {[
            { id: 'overview', label: 'Métricas & Seed' },
            { id: 'questions', label: 'Questões & Matérias' },
            { id: 'plans', label: 'Preços & Planos' },
            { id: 'users', label: 'Usuários & Pagamentos' },
            { id: 'announcements', label: 'Avisos' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                tab === t.id ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-zinc-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#D4AF37]" />
          Carregando métricas administrativas...
        </div>
      ) : (
        <>
          {/* TAB: OVERVIEW & SEED */}
          {tab === 'overview' && metrics && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
                  <p className="text-xs text-zinc-400">MRR Estimado</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
                    R$ {metrics.mrrEstimatedBrl.toFixed(2).replace('.', ',')}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
                  <p className="text-xs text-zinc-400">Assinantes PRO / PREMIUM</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                    {metrics.activePro} / {metrics.activePremium}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
                  <p className="text-xs text-zinc-400">Receita Verificada</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                    R$ {metrics.totalVerifiedRevenueBrl.toFixed(2).replace('.', ',')}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
                  <p className="text-xs text-zinc-400">Consultas IA Hoje</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                    {metrics.aiUsageToday}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#3D6B4B] bg-[#131C16] p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Database className="h-4 w-4 text-[#D4AF37]" />
                      <span>Sincronização Inicial do Banco no Firestore</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-300">
                      Grava as 12 disciplinas policiais, 60 questões comentadas iniciais, configurações dos 3 planos, avisos e desafios semanais diretamente no Cloud Firestore.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeedCatalog()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-bold text-[#090A0B] hover:bg-[#E5C76B] disabled:opacity-60"
                  >
                    {seeding && <Loader2 className="h-4 w-4 animate-spin" />}
                    Semear Banco Inicial no Firestore
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                  <h2 className="font-display text-base font-semibold text-white">Administradores Autorizados</h2>
                </div>
                <p className="mt-1 text-xs text-zinc-400">Principal: {primaryAdminEmail}</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newAdminEmail.trim()) return;
                    void adminToggleExtraAdmin(newAdminEmail, true).then((res) => {
                      setExtraAdmins(res.extraAdmins);
                      setNewAdminEmail('');
                      showToast('Administrador adicionado no servidor.', 'success');
                    });
                  }}
                  className="mt-4 flex gap-2"
                >
                  <input
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="E-mail de novo administrador..."
                    className="min-h-[42px] flex-1 rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-lg bg-[#2E5339] px-4 text-xs font-semibold text-white"
                  >
                    Autorizar
                  </button>
                </form>
                {extraAdmins.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {extraAdmins.map((email) => (
                      <div key={email} className="flex items-center justify-between rounded-lg bg-[#111316] px-3 py-2 text-xs text-zinc-200">
                        <span>{email}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void adminToggleExtraAdmin(email, false).then((res) => setExtraAdmins(res.extraAdmins))
                          }
                          className="text-red-400 hover:underline"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: QUESTIONS & SUBJECTS */}
          {tab === 'questions' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-6">
                <form onSubmit={(e) => void handleSaveQuestion(e)} className="space-y-4 rounded-2xl border border-white/10 bg-[#16191D] p-6">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-semibold text-white">
                      {editingQ ? 'Editar Questão' : 'Cadastrar Nova Questão'}
                    </h2>
                    {editingQ && (
                      <button type="button" onClick={resetQuestionForm} className="text-xs text-[#D4AF37]">
                        Cancelar edição
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={qSubjectId}
                      onChange={(e) => setQSubjectId(e.target.value)}
                      className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={qTopic}
                      onChange={(e) => setQTopic(e.target.value)}
                      placeholder="Assunto (ex: Inquérito Policial)"
                      className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                    />
                  </div>

                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={qStatement}
                    onChange={(e) => setQStatement(e.target.value)}
                    placeholder="Enunciado completo da questão..."
                    className="w-full rounded-lg border border-white/15 bg-[#090A0B] p-3 text-sm text-white"
                  />

                  <div className="space-y-2">
                    {(['A', 'B', 'C', 'D', 'E'] as const).map((letter, idx) => (
                      <div key={letter} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correctIdx"
                          checked={qCorrect === idx}
                          onChange={() => setQCorrect(idx)}
                          className="accent-[#D4AF37]"
                        />
                        <input
                          type="text"
                          required
                          value={qOpts[idx]}
                          onChange={(e) => {
                            const next = [...qOpts] as [string, string, string, string, string];
                            next[idx] = e.target.value;
                            setQOpts(next);
                          }}
                          placeholder={`Alternativa ${letter}`}
                          className="min-h-[40px] flex-1 rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                        />
                      </div>
                    ))}
                  </div>

                  <textarea
                    required
                    minLength={5}
                    rows={3}
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Explicação detalhada do gabarito..."
                    className="w-full rounded-lg border border-white/15 bg-[#090A0B] p-3 text-xs text-white"
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <select
                      value={qDifficulty}
                      onChange={(e) => setQDifficulty(e.target.value as DifficultyLevel)}
                      className="min-h-[40px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                    >
                      <option value="Fácil">Fácil</option>
                      <option value="Médio">Médio</option>
                      <option value="Difícil">Difícil</option>
                    </select>
                    <input
                      type="text"
                      value={qBanca}
                      onChange={(e) => setQBanca(e.target.value)}
                      placeholder="Banca"
                      className="min-h-[40px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={qSourceLabel}
                      onChange={(e) => setQSourceLabel(e.target.value)}
                      placeholder="Fonte identificada"
                      className="min-h-[40px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingQ}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#2E5339] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
                  >
                    <Save className="h-4 w-4 text-[#D4AF37]" />
                    {savingQ ? 'Salvando...' : editingQ ? 'Atualizar Questão' : 'Cadastrar Questão'}
                  </button>
                </form>

                <form onSubmit={(e) => void handleAddSubject(e)} className="space-y-3 rounded-2xl border border-white/10 bg-[#16191D] p-6">
                  <h3 className="font-display text-base font-semibold text-white">Cadastrar Nova Matéria</h3>
                  <input
                    type="text"
                    value={newSubjName}
                    onChange={(e) => setNewSubjName(e.target.value)}
                    placeholder="Nome da disciplina..."
                    className="min-h-[40px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newSubjDesc}
                    onChange={(e) => setNewSubjDesc(e.target.value)}
                    placeholder="Descrição resumida..."
                    className="min-h-[40px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                  />
                  <label className="flex items-center gap-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={newSubjFree}
                      onChange={(e) => setNewSubjFree(e.target.checked)}
                      className="accent-[#2E5339]"
                    />
                    Liberada no Plano Gratuito
                  </label>
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#2E5339] px-4 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar Matéria
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6 lg:col-span-6">
                <h2 className="font-display text-lg font-semibold text-white">
                  Questões Cadastradas ({questions.length})
                </h2>
                <div className="mt-4 max-h-[640px] divide-y divide-white/10 overflow-y-auto pr-1">
                  {questions.map((q) => (
                    <div key={q.id} className="py-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                        <span>
                          {q.subjectName} · {q.topic} · {q.difficulty}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleEditQuestion(q)}
                            className="font-semibold text-[#D4AF37] hover:underline"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteQuestion(q.id)}
                            className="text-red-400 hover:underline"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-zinc-200">{q.statement}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: PLANS & PRICING */}
          {tab === 'plans' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {editablePlans.map((plan, idx) => (
                <div key={plan.id} className="space-y-4 rounded-2xl border border-white/10 bg-[#16191D] p-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-white">{plan.name}</h3>
                    <DollarSign className="h-4 w-4 text-[#D4AF37]" />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400">Preço Mensal (R$)</label>
                    <input
                      type="number"
                      step="0.10"
                      min={0}
                      value={plan.priceBrl}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...plan, priceBrl: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 font-mono text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400">Questões/dia (-1 = ilimitado)</label>
                    <input
                      type="number"
                      min={-1}
                      value={plan.dailyQuestionLimit}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...plan, dailyQuestionLimit: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 font-mono text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400">Simulados/semana (-1 = ilimitado)</label>
                    <input
                      type="number"
                      min={-1}
                      value={plan.weeklySimuladoLimit}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...plan, weeklySimuladoLimit: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 font-mono text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400">Consultas IA/dia</label>
                    <input
                      type="number"
                      min={0}
                      value={plan.aiDailyLimit}
                      onChange={(e) => {
                        const next = [...editablePlans];
                        next[idx] = { ...plan, aiDailyLimit: Number(e.target.value) };
                        setEditablePlans(next);
                      }}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 font-mono text-sm text-white"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingPlan === plan.id}
                    onClick={() => void handleSavePlan(plan)}
                    className="min-h-[42px] w-full rounded-lg bg-[#2E5339] text-xs font-semibold text-white hover:bg-[#3D6B4B]"
                  >
                    {savingPlan === plan.id ? 'Salvando...' : 'Atualizar Preço e Limites'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* TAB: USERS & PAYMENTS */}
          {tab === 'users' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#D4AF37]" />
                  <h2 className="font-display text-lg font-semibold text-white">
                    Usuários e Assinaturas ({firestoreUsers.length})
                  </h2>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-zinc-400">
                        <th className="py-2.5 pr-4">Estudante</th>
                        <th className="py-2.5 pr-4">E-mail</th>
                        <th className="py-2.5 pr-4">Questões</th>
                        <th className="py-2.5 pr-4">Plano Servidor</th>
                        <th className="py-2.5">Alterar Plano</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {firestoreUsers.map((u) => {
                        const srvSub = serverSubs.find((s) => s.uid === u.uid);
                        const activePlan = srvSub?.planId || u.planId || 'free';
                        return (
                          <tr key={u.uid}>
                            <td className="py-3 pr-4 font-medium text-white">{u.displayName}</td>
                            <td className="py-3 pr-4 text-zinc-400">{u.email}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums">{u.questionsAnswered || 0}</td>
                            <td className="py-3 pr-4 font-mono uppercase text-[#D4AF37]">{activePlan}</td>
                            <td className="py-3">
                              <select
                                value={activePlan}
                                onChange={(e) => void handleGrantPlan(u, e.target.value as PlanId)}
                                className="min-h-[34px] rounded border border-white/15 bg-[#090A0B] px-2 text-xs text-white"
                              >
                                <option value="free">Gratuito</option>
                                <option value="pro">PRO</option>
                                <option value="premium">PREMIUM</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
                <h2 className="font-display text-lg font-semibold text-white">
                  Pagamentos Mercado Pago ({serverPayments.length})
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-zinc-400">
                        <th className="py-2.5 pr-4">Pedido</th>
                        <th className="py-2.5 pr-4">E-mail</th>
                        <th className="py-2.5 pr-4">Plano</th>
                        <th className="py-2.5 pr-4">Valor</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {serverPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 pr-4 font-mono text-zinc-300">{p.id}</td>
                          <td className="py-3 pr-4 text-zinc-300">{p.email}</td>
                          <td className="py-3 pr-4 uppercase">{p.planId}</td>
                          <td className="py-3 pr-4 font-mono tabular-nums">R$ {p.amountBrl.toFixed(2)}</td>
                          <td className="py-3 font-mono uppercase text-[#D4AF37]">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: ANNOUNCEMENTS */}
          {tab === 'announcements' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={(e) => void handlePublishAnnouncement(e)}
                className="space-y-4 rounded-2xl border border-white/10 bg-[#16191D] p-6 lg:col-span-5"
              >
                <div className="flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-[#D4AF37]" />
                  <h2 className="font-display text-lg font-semibold text-white">Publicar Aviso</h2>
                </div>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Título do comunicado"
                  className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                />
                <textarea
                  required
                  rows={4}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Mensagem exibida no painel dos estudantes..."
                  className="w-full rounded-lg border border-white/15 bg-[#090A0B] p-3 text-sm text-white"
                />
                <select
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as 'info' | 'important' | 'urgent')}
                  className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 text-xs text-white"
                >
                  <option value="info">Informativo</option>
                  <option value="important">Importante</option>
                  <option value="urgent">Urgente</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-lg bg-[#2E5339] text-xs font-semibold text-white hover:bg-[#3D6B4B]"
                >
                  Publicar Comunicado
                </button>
              </form>

              <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6 lg:col-span-7">
                <h2 className="font-display text-lg font-semibold text-white">Avisos Ativos</h2>
                <div className="mt-4 space-y-3">
                  {announcements.map((a) => (
                    <div key={a.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[#111316] p-4">
                      <div>
                        <p className="text-sm font-semibold text-white">{a.title}</p>
                        <p className="mt-1 text-xs text-zinc-400">{a.body}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void adminDeleteAnnouncement(a.id).then(() => {
                            void onRefreshAll();
                            showToast('Aviso removido.', 'info');
                          })
                        }
                        className="text-red-400 hover:text-red-300"
                        aria-label="Excluir aviso"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
