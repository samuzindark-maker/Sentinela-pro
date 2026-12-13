import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Brain,
  Calendar,
  Check,
  CheckCircle2,
  Flame,
  Loader2,
  Lock,
  Send,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import {
  generateSmartStudyPlanAi,
  generateTopicSummaryAi,
  generateTrainingQuestionsAi,
  sendAiChat,
} from '../services/apiClient';
import {
  getRankTitle,
  recordQuestionAttempt,
  saveStudyPlan,
} from '../services/firestoreService';
import type {
  Challenge,
  ErrorBookItem,
  LeaderboardEntry,
  PlanConfig,
  PlanId,
  Question,
  StudyPlan,
  StudyTask,
  Subject,
  TargetCareer,
  UserProfile,
} from '../types/domain';
import { useToast } from './ToastContext';

interface StudiesHubViewProps {
  profile: UserProfile;
  effectivePlanId: PlanId;
  planConfig: PlanConfig;
  subjects: Subject[];
  questions: Question[];
  errorBook: ErrorBookItem[];
  studyPlan: StudyPlan | null;
  leaderboard: LeaderboardEntry[];
  challenges: Challenge[];
  aiUsedToday: number;
  onAiUsedUpdated: (nextCount: number) => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onDataRefresh: () => void;
  onGoToPlans: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export const StudiesHubView: React.FC<StudiesHubViewProps> = ({
  profile,
  effectivePlanId,
  planConfig,
  subjects,
  questions,
  errorBook,
  studyPlan,
  leaderboard,
  challenges,
  aiUsedToday,
  onAiUsedUpdated,
  onProfileUpdated,
  onDataRefresh,
  onGoToPlans,
}) => {
  const [subTab, setSubTab] = useState<'erros' | 'cronograma' | 'ia' | 'ranking'>('erros');
  const { showToast } = useToast();

  // --- Error Notebook State ---
  const [errSubjectFilter, setErrSubjectFilter] = useState<string>('all');
  const [redoItem, setRedoItem] = useState<{ item: ErrorBookItem; question: Question } | null>(null);
  const [redoSelection, setRedoSelection] = useState<number | null>(null);
  const [redoResult, setRedoResult] = useState<boolean | null>(null);
  const [savingRedo, setSavingRedo] = useState(false);

  const questionMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);

  const filteredErrors = useMemo(() => {
    return errorBook.filter((e) => errSubjectFilter === 'all' || e.subjectId === errSubjectFilter);
  }, [errorBook, errSubjectFilter]);

  const masteredCount = errorBook.filter((e) => e.mastered).length;
  const recoveryPct = errorBook.length > 0 ? Math.round((masteredCount / errorBook.length) * 100) : 100;

  const handleRedoSubmit = async () => {
    if (!redoItem || redoSelection === null) return;
    setSavingRedo(true);
    try {
      const { updatedProfile, isCorrect } = await recordQuestionAttempt({
        profile,
        question: redoItem.question,
        selectedIndex: redoSelection,
      });
      setRedoResult(isCorrect);
      onProfileUpdated(updatedProfile);
      onDataRefresh();
      showToast(
        isCorrect ? 'Questão dominada no Caderno de Erros!' : 'Ainda incorreta. Revise a explicação abaixo.',
        isCorrect ? 'success' : 'info',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar revisão.', 'error');
    } finally {
      setSavingRedo(false);
    }
  };

  // --- Study Schedule State ---
  const [career, setCareer] = useState<TargetCareer>(studyPlan?.targetCareer || profile.targetCareer);
  const [dailyHours, setDailyHours] = useState<number>(studyPlan?.dailyHours || 3);
  const [prioritySubjects, setPrioritySubjects] = useState<string[]>(
    studyPlan?.prioritySubjects || ['constitucional', 'penal', 'portugues'],
  );
  const [tasks, setTasks] = useState<StudyTask[]>(
    studyPlan?.tasks || [
      {
        id: 't1',
        dayLabel: 'Segunda',
        subjectId: 'portugues',
        subjectName: 'Língua Portuguesa',
        topic: 'Interpretação, Crase e Regência',
        durationMin: 60,
        taskType: 'questoes',
        completed: false,
      },
      {
        id: 't2',
        dayLabel: 'Terça',
        subjectId: 'constitucional',
        subjectName: 'Direito Constitucional',
        topic: 'Art. 5º e Art. 144 (Segurança Pública)',
        durationMin: 60,
        taskType: 'teoria',
        completed: false,
      },
      {
        id: 't3',
        dayLabel: 'Quarta',
        subjectId: 'penal',
        subjectName: 'Direito Penal',
        topic: 'Teoria do Crime e Excludentes',
        durationMin: 60,
        taskType: 'revisao',
        completed: false,
      },
    ],
  );
  const [aiScheduleSummary, setAiScheduleSummary] = useState<string>(studyPlan?.aiSummary || '');
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [generatingAiPlan, setGeneratingAiPlan] = useState(false);

  useEffect(() => {
    if (!studyPlan) return;
    setCareer(studyPlan.targetCareer || profile.targetCareer);
    setDailyHours(studyPlan.dailyHours || 3);
    if (Array.isArray(studyPlan.prioritySubjects) && studyPlan.prioritySubjects.length > 0) {
      setPrioritySubjects(studyPlan.prioritySubjects);
    }
    if (Array.isArray(studyPlan.tasks) && studyPlan.tasks.length > 0) {
      setTasks(studyPlan.tasks);
    }
    if (typeof studyPlan.aiSummary === 'string') {
      setAiScheduleSummary(studyPlan.aiSummary);
    }
  }, [studyPlan, profile.targetCareer]);

  const handleSaveSchedule = async (nextTasks = tasks, nextSummary = aiScheduleSummary) => {
    setSavingSchedule(true);
    try {
      await saveStudyPlan({
        uid: profile.uid,
        targetCareer: career,
        dailyHours,
        prioritySubjects,
        tasks: nextTasks.slice(0, 40),
        aiSummary: nextSummary,
      });
      onDataRefresh();
      showToast('Cronograma salvo no seu perfil.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar cronograma.', 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleGenerateAiPlan = async () => {
    if (effectivePlanId !== 'premium' && profile.role !== 'admin') {
      showToast('Plano de estudos inteligente com IA é exclusivo do Plano PREMIUM.', 'info');
      onGoToPlans();
      return;
    }
    setGeneratingAiPlan(true);
    try {
      const weakTopics = errorBook
        .filter((e) => !e.mastered)
        .slice(0, 5)
        .map((e) => `${e.subjectName}: ${e.topic}`);
      const priorityNames = subjects
        .filter((s) => prioritySubjects.includes(s.id))
        .map((s) => s.name);
      const res = await generateSmartStudyPlanAi({
        targetCareer: career,
        dailyHours,
        prioritySubjects: priorityNames,
        weakTopics,
      });
      const builtTasks: StudyTask[] = res.tasks.map((t, i) => ({
        id: `ai_${Date.now()}_${i}`,
        dayLabel: t.dayLabel,
        subjectId: subjects.find((s) => s.name === t.subjectName)?.id || 'geral',
        subjectName: t.subjectName,
        topic: t.topic,
        durationMin: t.durationMin,
        taskType: t.taskType,
        completed: false,
      }));
      setTasks(builtTasks);
      setAiScheduleSummary(res.aiSummary);
      onAiUsedUpdated(res.aiUsedToday);
      await handleSaveSchedule(builtTasks, res.aiSummary);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao gerar plano com IA.', 'error');
    } finally {
      setGeneratingAiPlan(false);
    }
  };

  // --- AI Assistant State ---
  const [aiMode, setAiMode] = useState<'chat' | 'resumo' | 'treino'>('chat');
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([]);
  const [summarySubject, setSummarySubject] = useState(subjects[0]?.name || 'Direito Constitucional');
  const [summaryTopic, setSummaryTopic] = useState('Art. 144 — Segurança Pública');
  const [summaryOutput, setSummaryOutput] = useState('');
  const [practiceSubject, setPracticeSubject] = useState(subjects[0]?.name || 'Direito Penal');
  const [practiceTopic, setPracticeTopic] = useState('Legítima Defesa');
  const [practiceDifficulty, setPracticeDifficulty] = useState<'Fácil' | 'Médio' | 'Difícil'>('Médio');
  const [practiceQuestions, setPracticeQuestions] = useState<
    Array<{ statement: string; options: [string, string, string, string, string]; correctIndex: number; explanation: string }>
  >([]);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<number, number>>({});
  const [loadingAi, setLoadingAi] = useState(false);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatHistory((prev) => [...prev, { role: 'user', text: msg }]);
    setLoadingAi(true);
    try {
      const weak = errorBook.filter((item) => !item.mastered).slice(0, 4).map((i) => i.subjectName);
      const ctx = `Carreira: ${profile.targetCareer}. Taxa de acerto: ${
        profile.questionsAnswered > 0 ? Math.round((profile.questionsCorrect / profile.questionsAnswered) * 100) : 0
      }%. Pontos fracos: ${weak.join(', ') || 'nenhum ainda'}.`;
      const res = await sendAiChat(msg, ctx);
      setChatHistory((prev) => [...prev, { role: 'ai', text: res.reply }]);
      onAiUsedUpdated(res.aiUsedToday);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro no Assistente Sentinela.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleGenerateSummary = async () => {
    if (!summaryTopic.trim()) return;
    setLoadingAi(true);
    try {
      const res = await generateTopicSummaryAi({
        subjectName: summarySubject,
        topic: summaryTopic.trim(),
        targetCareer: profile.targetCareer,
      });
      setSummaryOutput(res.summary);
      onAiUsedUpdated(res.aiUsedToday);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao gerar resumo.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleGeneratePractice = async () => {
    if (!practiceTopic.trim()) return;
    setLoadingAi(true);
    try {
      const res = await generateTrainingQuestionsAi({
        subjectName: practiceSubject,
        topic: practiceTopic.trim(),
        difficulty: practiceDifficulty,
        count: 2,
      });
      setPracticeQuestions(res.questions);
      setPracticeAnswers({});
      onAiUsedUpdated(res.aiUsedToday);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao gerar exercícios.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  // --- Medals / Achievements ---
  const medals = [
    { id: 'm1', title: 'Primeira Missão', desc: 'Responda 10 questões', unlocked: profile.questionsAnswered >= 10 },
    { id: 'm2', title: 'Mira Certeira', desc: 'Atingiu 70% de acerto (mín. 20q)', unlocked: profile.questionsAnswered >= 20 && profile.questionsCorrect / profile.questionsAnswered >= 0.7 },
    { id: 'm3', title: 'Prontidão Diária', desc: '3 dias consecutivos de estudo', unlocked: profile.streakDays >= 3 },
    { id: 'm4', title: 'Erro Zero', desc: 'Recupere 5 questões do caderno', unlocked: masteredCount >= 5 },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Central de Estudos</h1>
          <p className="text-xs text-zinc-400">
            Caderno de erros, cronograma tático, assistente de IA e ranking semanal.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#16191D] p-1 border border-white/10">
          {[
            { id: 'erros', label: 'Caderno de Erros' },
            { id: 'cronograma', label: 'Cronograma' },
            { id: 'ia', label: 'Assistente IA' },
            { id: 'ranking', label: 'Ranking e Medalhas' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                subTab === tab.id ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: CADERNO DE ERROS */}
      {subTab === 'erros' && (
        <div className="space-y-5">
          {effectivePlanId === 'free' && profile.role !== 'admin' && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4AF37]/40 bg-[#1B1912] p-4">
              <div className="flex items-center gap-3">
                <Lock className="h-5 w-5 text-[#D4AF37]" />
                <div>
                  <p className="text-sm font-semibold text-[#E5C76B]">
                    Caderno de Erros Completo nos planos PRO e PREMIUM
                  </p>
                  <p className="text-xs text-zinc-300">
                    Seus erros já estão sendo registrados automaticamente. Assine o PRO para refazer todos por matéria.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoToPlans}
                className="min-h-[40px] rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#090A0B]"
              >
                Assinar PRO
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
              <p className="text-xs text-zinc-400">Erros registrados</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">{errorBook.length}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
              <p className="text-xs text-zinc-400">Questões dominadas</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">{masteredCount}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
              <p className="text-xs text-zinc-400">Taxa de recuperação</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">{recoveryPct}%</p>
            </div>
          </div>

          {redoItem && (
            <div className="rounded-2xl border border-[#D4AF37]/50 bg-[#16191D] p-6">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <span className="text-xs font-semibold text-[#D4AF37]">
                  REVISÃO DE ERRO · {redoItem.question.subjectName} · {redoItem.question.topic}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRedoItem(null);
                    setRedoSelection(null);
                    setRedoResult(null);
                  }}
                  className="text-xs text-zinc-400 hover:text-white"
                >
                  Fechar
                </button>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-zinc-100">{redoItem.question.statement}</p>
              <div className="mt-4 space-y-2">
                {redoItem.question.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={redoResult !== null}
                    onClick={() => setRedoSelection(idx)}
                    className={`flex min-h-[46px] w-full items-start gap-3 rounded-xl border p-3 text-left text-sm ${
                      redoResult !== null && idx === redoItem.question.correctIndex
                        ? 'border-emerald-500/60 bg-emerald-950/35'
                        : redoSelection === idx
                          ? 'border-[#D4AF37] bg-[#1B3022]/60'
                          : 'border-white/10 bg-[#111316]'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold text-[#D4AF37]">{LETTERS[idx]}</span>
                    <span className="text-zinc-200">{opt}</span>
                  </button>
                ))}
              </div>
              {redoResult === null ? (
                <button
                  type="button"
                  disabled={redoSelection === null || savingRedo}
                  onClick={() => void handleRedoSubmit()}
                  className="mt-4 min-h-[42px] rounded-lg bg-[#2E5339] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
                >
                  Confirmar Revisão
                </button>
              ) : (
                <p className="mt-4 rounded-xl border border-white/10 bg-[#111316] p-4 text-xs leading-relaxed text-zinc-300">
                  <strong className="text-white">Explicação:</strong> {redoItem.question.explanation}
                </p>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-[#16191D] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-white">Questões para Revisar</h2>
              <select
                value={errSubjectFilter}
                onChange={(e) => setErrSubjectFilter(e.target.value)}
                className="min-h-[38px] rounded-lg border border-white/10 bg-[#090A0B] px-3 text-xs text-white"
              >
                <option value="all">Todas as matérias</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {filteredErrors.length === 0 ? (
              <p className="mt-6 text-center text-sm text-zinc-400">
                Nenhum erro registrado neste filtro. Continue resolvendo questões!
              </p>
            ) : (
              <div className="mt-4 divide-y divide-white/10">
                {filteredErrors.map((errItem) => {
                  const q = questionMap.get(errItem.questionId);
                  return (
                    <div key={errItem.questionId} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-zinc-400">
                          {errItem.subjectName} · {errItem.topic} ·{' '}
                          <span className={errItem.mastered ? 'text-emerald-400' : 'text-amber-400'}>
                            {errItem.mastered ? 'Dominada' : `${errItem.errorCount} erro(s)`}
                          </span>
                        </p>
                        <p className="mt-1 line-clamp-2 text-sm text-zinc-200">
                          {q?.statement || `Questão ${errItem.questionId}`}
                        </p>
                      </div>
                      {q && (
                        <button
                          type="button"
                          disabled={effectivePlanId === 'free' && profile.role !== 'admin'}
                          onClick={() => {
                            setRedoItem({ item: errItem, question: q });
                            setRedoSelection(null);
                            setRedoResult(null);
                          }}
                          className="min-h-[38px] rounded-lg border border-white/15 bg-[#090A0B] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] disabled:opacity-40"
                        >
                          Refazer
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CRONOGRAMA DE ESTUDOS */}
      {subTab === 'cronograma' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Configuração do Cronograma</h2>
                <p className="text-xs text-zinc-400">
                  Defina sua carga horária, concurso-alvo e matérias prioritárias.
                </p>
              </div>
              <button
                type="button"
                disabled={generatingAiPlan}
                onClick={() => void handleGenerateAiPlan()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#090A0B] hover:bg-[#E5C76B] disabled:opacity-60"
              >
                {generatingAiPlan ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Gerar Plano Inteligente (Premium)
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-300">Concurso desejado</label>
                <select
                  value={career}
                  onChange={(e) => setCareer(e.target.value as TargetCareer)}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                >
                  {['PM', 'PC', 'PF', 'PRF', 'Polícia Penal', 'Outros'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300">Horas disponíveis por dia</label>
                <input
                  type="number"
                  min={0.5}
                  max={14}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 font-mono text-sm text-white"
                />
              </div>
            </div>

            <div className="mt-4">
              <p className="text-xs font-medium text-zinc-300">Matérias prioritárias</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {subjects.map((s) => {
                  const active = prioritySubjects.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        setPrioritySubjects((prev) =>
                          prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id],
                        )
                      }
                      className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#D4AF37] bg-[#2E5339] text-white'
                          : 'border-white/10 bg-[#090A0B] text-zinc-400'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                disabled={savingSchedule}
                onClick={() => void handleSaveSchedule()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
              >
                <Calendar className="h-4 w-4 text-[#D4AF37]" />
                {savingSchedule ? 'Salvando...' : 'Salvar Cronograma'}
              </button>
            </div>
          </div>

          {aiScheduleSummary && (
            <div className="rounded-xl border border-[#D4AF37]/30 bg-[#131814] p-5 text-sm leading-relaxed text-zinc-200">
              <p className="text-xs font-semibold text-[#D4AF37]">Recomendação de Revisão & Estratégia</p>
              <p className="mt-1.5">{aiScheduleSummary}</p>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
            <h3 className="font-display text-base font-semibold text-white">Metas e Tarefas da Semana</h3>
            <div className="mt-4 divide-y divide-white/10">
              {tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => {
                    const next = tasks.map((t) =>
                      t.id === task.id ? { ...t, completed: !t.completed } : t,
                    );
                    setTasks(next);
                    void handleSaveSchedule(next);
                  }}
                  className="flex min-h-[54px] w-full items-center justify-between gap-4 py-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                        task.completed
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-white/20 bg-[#090A0B]'
                      }`}
                    >
                      {task.completed && <Check className="h-4 w-4" />}
                    </span>
                    <div>
                      <p className={`text-sm font-medium ${task.completed ? 'text-zinc-500 line-through' : 'text-white'}`}>
                        {task.dayLabel} · {task.subjectName}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {task.topic} · {task.taskType}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-[#D4AF37] tabular-nums">{task.durationMin} min</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ASSISTENTE DE ESTUDOS IA (GEMINI) */}
      {subTab === 'ia' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#16191D] p-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Assistente Sentinela (IA)</h2>
              <p className="text-xs text-zinc-400 tabular-nums">
                Cota diária ({planConfig.name}): {aiUsedToday}/{planConfig.aiDailyLimit} consultas utilizadas hoje
              </p>
            </div>

            <div className="flex gap-1.5 rounded-lg bg-[#090A0B] p-1">
              {[
                { id: 'chat', label: 'Tutor Chat' },
                { id: 'resumo', label: 'Resumos' },
                { id: 'treino', label: 'Gerar Exercícios' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAiMode(m.id as typeof aiMode)}
                  className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold ${
                    aiMode === m.id ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {aiMode === 'chat' && (
            <div className="rounded-2xl border border-white/10 bg-[#16191D] p-5">
              <div className="max-h-[380px] space-y-3 overflow-y-auto pr-1">
                {chatHistory.length === 0 && (
                  <p className="py-8 text-center text-sm text-zinc-400">
                    Pergunte sobre qualquer tema jurídico, dúvida de questão, pegadinha de banca ou estratégia de prova.
                  </p>
                )}
                {chatHistory.map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-4 text-sm leading-relaxed whitespace-pre-wrap ${
                      item.role === 'user'
                        ? 'ml-8 border border-[#3D6B4B] bg-[#1B3022]/50 text-white'
                        : 'mr-8 border border-white/10 bg-[#111316] text-zinc-200'
                    }`}
                  >
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                      {item.role === 'user' ? 'Você' : 'Tutor Sentinela'}
                    </p>
                    {item.text}
                  </div>
                ))}
              </div>
              <form onSubmit={(e) => void handleSendChat(e)} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ex: Qual a diferença entre flagrante próprio, impróprio e presumido?"
                  className="min-h-[44px] flex-1 rounded-lg border border-white/15 bg-[#090A0B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loadingAi}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2E5339] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B] disabled:opacity-60"
                >
                  {loadingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Enviar
                </button>
              </form>
            </div>
          )}

          {aiMode === 'resumo' && (
            <div className="rounded-2xl border border-white/10 bg-[#16191D] p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={summarySubject}
                  onChange={(e) => setSummarySubject(e.target.value)}
                  className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={summaryTopic}
                  onChange={(e) => setSummaryTopic(e.target.value)}
                  placeholder="Assunto do resumo..."
                  className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                />
              </div>
              <button
                type="button"
                disabled={loadingAi}
                onClick={() => void handleGenerateSummary()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
              >
                {loadingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4 text-[#D4AF37]" />}
                Gerar Resumo Tático
              </button>
              {summaryOutput && (
                <div className="rounded-xl border border-white/10 bg-[#111316] p-5 whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                  {summaryOutput}
                </div>
              )}
            </div>
          )}

          {aiMode === 'treino' && (
            <div className="rounded-2xl border border-white/10 bg-[#16191D] p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  value={practiceSubject}
                  onChange={(e) => setPracticeSubject(e.target.value)}
                  className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={practiceTopic}
                  onChange={(e) => setPracticeTopic(e.target.value)}
                  placeholder="Tópico de treinamento"
                  className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                />
                <select
                  value={practiceDifficulty}
                  onChange={(e) => setPracticeDifficulty(e.target.value as 'Fácil' | 'Médio' | 'Difícil')}
                  className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-3 text-sm text-white"
                >
                  <option value="Fácil">Fácil</option>
                  <option value="Médio">Médio</option>
                  <option value="Difícil">Difícil</option>
                </select>
              </div>
              <button
                type="button"
                disabled={loadingAi}
                onClick={() => void handleGeneratePractice()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
              >
                {loadingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-[#D4AF37]" />}
                Gerar 2 Exercícios de Treinamento
              </button>

              {practiceQuestions.map((pq, qIdx) => {
                const chosen = practiceAnswers[qIdx];
                return (
                  <div key={qIdx} className="rounded-xl border border-white/10 bg-[#111316] p-5">
                    <p className="font-mono text-xs text-[#D4AF37]">TREINAMENTO IA · AUTORAL SENTINELA</p>
                    <p className="mt-2 text-sm text-zinc-100">{pq.statement}</p>
                    <div className="mt-3 space-y-2">
                      {pq.options.map((opt, oIdx) => (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => setPracticeAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                          className={`flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left text-xs ${
                            chosen === undefined
                              ? 'border-white/10 bg-[#090A0B]'
                              : oIdx === pq.correctIndex
                                ? 'border-emerald-500/60 bg-emerald-950/35'
                                : chosen === oIdx
                                  ? 'border-red-500/60 bg-red-950/35'
                                  : 'border-white/10 bg-[#090A0B]'
                          }`}
                        >
                          <span className="font-mono font-bold text-[#D4AF37]">{LETTERS[oIdx]}</span>
                          <span className="text-zinc-200">{opt}</span>
                        </button>
                      ))}
                    </div>
                    {chosen !== undefined && (
                      <p className="mt-3 text-xs leading-relaxed text-zinc-400">{pq.explanation}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RANKING E CONQUISTAS */}
      {subTab === 'ranking' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-[#D4AF37]" />
                  <h2 className="font-display text-lg font-semibold text-white">Ranking Semanal</h2>
                </div>
                <span className="font-mono text-xs text-[#D4AF37] tabular-nums">
                  Seu XP semanal: {profile.weeklyXp || 0}
                </span>
              </div>

              <div className="mt-4 divide-y divide-white/10">
                {leaderboard.length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-400">
                    Responda questões para registrar sua primeira pontuação no ranking semanal.
                  </p>
                ) : (
                  leaderboard.map((entry, idx) => (
                    <div
                      key={entry.uid}
                      className={`flex items-center justify-between py-3 ${
                        entry.uid === profile.uid ? 'rounded-lg bg-[#1B3022]/40 px-3' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-mono text-sm font-bold text-[#D4AF37] tabular-nums">
                          #{idx + 1}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-white">
                            {entry.displayName} {entry.uid === profile.uid ? '(Você)' : ''}
                          </p>
                          <p className="text-xs text-zinc-400">
                            {entry.targetCareer} · Nível {entry.level} ({getRankTitle(entry.level)}) · {entry.accuracyRate}%
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-white tabular-nums">
                        {entry.weeklyXp} XP
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-[#D4AF37]" />
                <h2 className="font-display text-lg font-semibold text-white">Desafios Semanais</h2>
              </div>
              <div className="mt-4 space-y-3">
                {challenges.map((ch) => {
                  const currentVal =
                    ch.metricType === 'questions'
                      ? profile.questionsAnswered
                      : ch.metricType === 'streak'
                        ? profile.streakDays
                        : ch.metricType === 'errors_mastered'
                          ? masteredCount
                          : 0;
                  const pct = Math.min(100, Math.round((currentVal / Math.max(1, ch.targetCount)) * 100));
                  return (
                    <div key={ch.id} className="rounded-xl border border-white/10 bg-[#111316] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-white">{ch.title}</p>
                        <span className="font-mono text-xs text-[#D4AF37] tabular-nums">+{ch.xpReward} XP</span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">{ch.description}</p>
                      <div className="mt-3 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#090A0B]">
                          <div className="h-full bg-[#3D6B4B]" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="font-mono text-xs text-zinc-300 tabular-nums">
                          {Math.min(currentVal, ch.targetCount)}/{ch.targetCount}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6 text-center">
              <img
                src="/src/assets/images/badge_elite_insignia_1797118186060.jpg"
                alt="Insígnia de Mérito Sentinela Pro"
                referrerPolicy="no-referrer"
                className="mx-auto h-24 w-24 rounded-2xl border border-[#D4AF37]/40 object-cover"
              />
              <p className="mt-4 font-mono text-xs text-[#D4AF37]">PATENTE ATUAL</p>
              <h3 className="mt-1 font-display text-xl font-bold text-white">
                {getRankTitle(profile.level || 1)}
              </h3>
              <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                Nível {profile.level || 1} · {profile.xp || 0} XP acumulados
              </p>
              <div className="mt-4 flex items-center justify-center gap-2 text-xs text-amber-300">
                <Flame className="h-4 w-4" />
                <span>Sequência ativa: {profile.streakDays || 1} dia(s)</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#D4AF37]" />
                <h2 className="font-display text-base font-semibold text-white">Medalhas e Conquistas</h2>
              </div>
              <div className="mt-4 space-y-2.5">
                {medals.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between rounded-xl border p-3.5 ${
                      m.unlocked ? 'border-[#3D6B4B] bg-[#131C16]' : 'border-white/10 bg-[#111316] opacity-60'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{m.title}</p>
                      <p className="text-xs text-zinc-400">{m.desc}</p>
                    </div>
                    <CheckCircle2
                      className={`h-5 w-5 shrink-0 ${m.unlocked ? 'text-[#D4AF37]' : 'text-zinc-600'}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
