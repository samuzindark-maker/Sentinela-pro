import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid,
  Loader2,
  Lock,
  NotebookPen,
  Scissors,
  Search,
  XCircle,
} from 'lucide-react';
import { explainQuestionAi } from '../services/apiClient';
import { recordQuestionAttempt, toggleFavoriteQuestion } from '../services/firestoreService';
import type {
  DifficultyLevel,
  ErrorBookItem,
  PlanConfig,
  PlanId,
  Question,
  QuestionAttempt,
  Subject,
  UserProfile,
} from '../types/domain';
import { useToast } from './ToastContext';

type QuestionStatusFilter = 'all' | 'unanswered' | 'wrong' | 'correct';

interface QuestionsViewProps {
  profile: UserProfile;
  effectivePlanId: PlanId;
  planConfig: PlanConfig;
  subjects: Subject[];
  questions: Question[];
  attempts: QuestionAttempt[];
  errorBook: ErrorBookItem[];
  favoriteIds: string[];
  initialSubjectFilter?: string;
  initialStatusFilter?: QuestionStatusFilter;
  onProfileUpdated: (updated: UserProfile) => void;
  onFavoritesChanged: (nextFavorites: string[]) => void;
  onAttemptRecorded: () => void;
  onAiUsedUpdated?: (nextCount: number) => void;
  onGoToErrorBook?: () => void;
  onGoToPlans: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function formatQuestionTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const QuestionsView: React.FC<QuestionsViewProps> = ({
  profile,
  effectivePlanId,
  planConfig,
  subjects,
  questions,
  attempts,
  errorBook,
  favoriteIds,
  initialSubjectFilter = 'all',
  initialStatusFilter = 'all',
  onProfileUpdated,
  onFavoritesChanged,
  onAttemptRecorded,
  onAiUsedUpdated,
  onGoToErrorBook,
  onGoToPlans,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectFilter);
  const [statusFilter, setStatusFilter] = useState<QuestionStatusFilter>(initialStatusFilter);
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [bancaFilter, setBancaFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | DifficultyLevel>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [eliminatedOptions, setEliminatedOptions] = useState<number[]>([]);
  const [submittedResult, setSubmittedResult] = useState<{ isCorrect: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const [questionSeconds, setQuestionSeconds] = useState(0);
  const [showNavigator, setShowNavigator] = useState(false);
  const [showNoteDrawer, setShowNoteDrawer] = useState(false);
  const [noteText, setNoteText] = useState('');

  const { showToast } = useToast();

  useEffect(() => {
    setSubjectFilter(initialSubjectFilter || 'all');
    setTopicFilter('all');
    setCurrentIdx(0);
  }, [initialSubjectFilter]);

  useEffect(() => {
    setStatusFilter(initialStatusFilter || 'all');
    setCurrentIdx(0);
  }, [initialStatusFilter]);

  // Latest attempt status per question
  const latestAttemptByQuestion = useMemo(() => {
    const map = new Map<string, QuestionAttempt>();
    for (const att of attempts) {
      if (!map.has(att.questionId)) {
        map.set(att.questionId, att);
      }
    }
    return map;
  }, [attempts]);

  const pendingErrorSet = useMemo(() => {
    const set = new Set<string>();
    for (const err of errorBook) {
      if (!err.mastered) set.add(err.questionId);
    }
    return set;
  }, [errorBook]);

  const allowedSubjectIds = useMemo(() => {
    if (effectivePlanId !== 'free') return new Set(subjects.map((s) => s.id));
    return new Set(subjects.filter((s) => s.freeTierAllowed).map((s) => s.id));
  }, [effectivePlanId, subjects]);

  const availableTopics = useMemo(() => {
    const pool =
      subjectFilter === 'all' ? questions : questions.filter((q) => q.subjectId === subjectFilter);
    return Array.from(new Set(pool.map((q) => q.topic))).sort();
  }, [questions, subjectFilter]);

  const availableBancas = useMemo(
    () => Array.from(new Set(questions.map((q) => q.banca))).sort(),
    [questions],
  );

  const filteredQuestions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return questions.filter((q) => {
      if (!allowedSubjectIds.has(q.subjectId)) return false;
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
      if (topicFilter !== 'all' && q.topic !== topicFilter) return false;
      if (bancaFilter !== 'all' && q.banca !== bancaFilter) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (onlyFavorites && !favoriteIds.includes(q.id)) return false;

      if (statusFilter !== 'all') {
        const last = latestAttemptByQuestion.get(q.id);
        const isPendingWrong = pendingErrorSet.has(q.id) || (last && !last.isCorrect);
        if (statusFilter === 'unanswered' && (last || pendingErrorSet.has(q.id))) return false;
        if (statusFilter === 'wrong' && !isPendingWrong) return false;
        if (statusFilter === 'correct' && (!last || !last.isCorrect)) return false;
      }

      if (
        term &&
        !q.statement.toLowerCase().includes(term) &&
        !q.topic.toLowerCase().includes(term) &&
        !q.subjectName.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [
    questions,
    allowedSubjectIds,
    subjectFilter,
    topicFilter,
    bancaFilter,
    difficultyFilter,
    onlyFavorites,
    favoriteIds,
    statusFilter,
    latestAttemptByQuestion,
    pendingErrorSet,
    searchTerm,
  ]);

  const safeIdx = Math.min(currentIdx, Math.max(0, filteredQuestions.length - 1));
  const currentQuestion = filteredQuestions[safeIdx] || null;

  const dailyLimit = planConfig.dailyQuestionLimit;
  const isDailyLimitReached =
    dailyLimit >= 0 && (profile.dailyQuestionsCount || 0) >= dailyLimit && profile.role !== 'admin';

  // Load personal note when switching question
  useEffect(() => {
    if (!currentQuestion) {
      setNoteText('');
      return;
    }
    try {
      const saved = localStorage.getItem(`sentinela_note_${profile.uid}_${currentQuestion.id}`) || '';
      setNoteText(saved);
    } catch {
      setNoteText('');
    }
  }, [currentQuestion, profile.uid]);

  // Real per-question timer
  useEffect(() => {
    if (!currentQuestion || submittedResult) return;
    const timer = window.setInterval(() => {
      setQuestionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentQuestion, submittedResult]);

  const resetQuestionState = useCallback((nextIndex: number) => {
    setCurrentIdx(nextIndex);
    setSelectedOption(null);
    setEliminatedOptions([]);
    setSubmittedResult(null);
    setAiExplanation(null);
    setQuestionSeconds(0);
  }, []);

  const handleAnswerSubmit = useCallback(async () => {
    if (!currentQuestion || selectedOption === null || submittedResult) return;
    if (isDailyLimitReached) {
      showToast('Limite diário de 10 questões do Plano Gratuito atingido.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const { updatedProfile, isCorrect } = await recordQuestionAttempt({
        profile,
        question: currentQuestion,
        selectedIndex: selectedOption,
        timeSpentSec: Math.max(5, questionSeconds),
      });
      setSubmittedResult({ isCorrect });
      onProfileUpdated(updatedProfile);
      onAttemptRecorded();
      if (isCorrect) {
        showToast('Resposta correta! +25 XP registrados.', 'success');
      } else {
        showToast('Resposta incorreta. Questão adicionada ao seu Caderno de Erros.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao registrar resposta.', 'error');
    } finally {
      setSubmitting(false);
    }
  }, [
    currentQuestion,
    selectedOption,
    submittedResult,
    isDailyLimitReached,
    profile,
    questionSeconds,
    onProfileUpdated,
    onAttemptRecorded,
    showToast,
  ]);

  // Keyboard Shortcuts: A-E / 1-5 select, Enter submit or next, Arrows navigate
  useEffect(() => {
    if (!currentQuestion) return;
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const keyUpper = e.key.toUpperCase();
      const idxMap: Record<string, number> = {
        '1': 0,
        '2': 1,
        '3': 2,
        '4': 3,
        '5': 4,
        A: 0,
        B: 1,
        C: 2,
        D: 3,
        E: 4,
      };

      if (!submittedResult && keyUpper in idxMap) {
        setSelectedOption(idxMap[keyUpper]);
      } else if (e.key === 'Enter') {
        if (!submittedResult && selectedOption !== null && !submitting && !isDailyLimitReached) {
          e.preventDefault();
          void handleAnswerSubmit();
        } else if (submittedResult && safeIdx < filteredQuestions.length - 1) {
          e.preventDefault();
          resetQuestionState(safeIdx + 1);
        }
      } else if (e.key === 'ArrowLeft' && safeIdx > 0) {
        resetQuestionState(safeIdx - 1);
      } else if (e.key === 'ArrowRight' && safeIdx < filteredQuestions.length - 1) {
        resetQuestionState(safeIdx + 1);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    currentQuestion,
    submittedResult,
    selectedOption,
    submitting,
    isDailyLimitReached,
    safeIdx,
    filteredQuestions.length,
    handleAnswerSubmit,
    resetQuestionState,
  ]);

  const handleToggleFavorite = async () => {
    if (!currentQuestion) return;
    if (effectivePlanId === 'free') {
      showToast('Questões favoritas disponíveis nos planos PRO e PREMIUM.', 'info');
      onGoToPlans();
      return;
    }
    const isFav = favoriteIds.includes(currentQuestion.id);
    try {
      const added = await toggleFavoriteQuestion(profile.uid, currentQuestion, isFav);
      const next = added
        ? [...favoriteIds, currentQuestion.id]
        : favoriteIds.filter((id) => id !== currentQuestion.id);
      onFavoritesChanged(next);
      showToast(added ? 'Adicionada às favoritas.' : 'Removida das favoritas.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar favorita.', 'error');
    }
  };

  const handleExplainAi = async () => {
    if (!currentQuestion) return;
    setLoadingAi(true);
    try {
      const res = await explainQuestionAi({
        statement: currentQuestion.statement,
        options: currentQuestion.options,
        correctIndex: currentQuestion.correctIndex,
        selectedIndex: selectedOption ?? undefined,
        subjectName: currentQuestion.subjectName,
        topic: currentQuestion.topic,
      });
      setAiExplanation(res.explanation);
      onAiUsedUpdated?.(res.aiUsedToday);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao consultar Tutor IA.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleSaveNote = () => {
    if (!currentQuestion) return;
    try {
      const key = `sentinela_note_${profile.uid}_${currentQuestion.id}`;
      if (noteText.trim()) {
        localStorage.setItem(key, noteText.trim());
        showToast('Anotação pessoal salva neste dispositivo.', 'success');
      } else {
        localStorage.removeItem(key);
        showToast('Anotação removida.', 'info');
      }
    } catch {
      showToast('Não foi possível salvar a anotação localmente.', 'error');
    }
  };

  const jumpToNextUnanswered = () => {
    const nextIdx = filteredQuestions.findIndex((q, i) => i > safeIdx && !latestAttemptByQuestion.has(q.id));
    if (nextIdx >= 0) {
      resetQuestionState(nextIdx);
      return;
    }
    const wrapIdx = filteredQuestions.findIndex((q) => !latestAttemptByQuestion.has(q.id));
    if (wrapIdx >= 0) {
      resetQuestionState(wrapIdx);
    } else {
      showToast('Todas as questões deste filtro já foram respondidas.', 'info');
    }
  };

  const currentLastAttempt = currentQuestion ? latestAttemptByQuestion.get(currentQuestion.id) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Banco de Questões</h1>
          <p className="text-xs text-zinc-400 tabular-nums">
            {filteredQuestions.length} questões filtradas ·{' '}
            {dailyLimit >= 0
              ? `Uso diário: ${profile.dailyQuestionsCount || 0}/${dailyLimit} (Gratuito)`
              : 'Acesso ilimitado ativo'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filteredQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowNavigator((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#16191D] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]/50 whitespace-nowrap shrink-0"
            >
              <Grid className="h-3.5 w-3.5 text-[#D4AF37]" />
              Índice ({filteredQuestions.length})
            </button>
          )}
          {effectivePlanId === 'free' && (
            <button
              type="button"
              onClick={onGoToPlans}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#16191D] px-3.5 py-2 text-xs font-semibold text-[#E5C76B] hover:bg-[#1B3022] whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" />
              Liberar 12 matérias
            </button>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#16191D] p-4">
        {/* Status Segmented Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-[#090A0B] p-1">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'unanswered', label: 'Não resolvidas' },
                { id: 'wrong', label: 'Erradas' },
                { id: 'correct', label: 'Já acertadas' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setStatusFilter(st.id);
                  resetQuestionState(0);
                }}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st.id ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {onGoToErrorBook && pendingErrorSet.size > 0 && (
            <button
              type="button"
              onClick={onGoToErrorBook}
              className="text-xs font-semibold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
            >
              Abrir Caderno de Erros ({pendingErrorSet.size})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                resetQuestionState(0);
              }}
              placeholder="Buscar palavra-chave..."
              className="min-h-[42px] w-full rounded-lg border border-white/10 bg-[#090A0B] pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setTopicFilter('all');
              resetQuestionState(0);
            }}
            className="min-h-[42px] rounded-lg border border-white/10 bg-[#090A0B] px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">Todas as matérias liberadas</option>
            {subjects.map((s) => {
              const locked = effectivePlanId === 'free' && !s.freeTierAllowed;
              return (
                <option key={s.id} value={s.id} disabled={locked}>
                  {s.name} {locked ? '(PRO)' : ''}
                </option>
              );
            })}
          </select>

          <select
            value={topicFilter}
            onChange={(e) => {
              setTopicFilter(e.target.value);
              resetQuestionState(0);
            }}
            className="min-h-[42px] rounded-lg border border-white/10 bg-[#090A0B] px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">Todos os assuntos</option>
            {availableTopics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={bancaFilter}
            onChange={(e) => {
              setBancaFilter(e.target.value);
              resetQuestionState(0);
            }}
            className="min-h-[42px] rounded-lg border border-white/10 bg-[#090A0B] px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">Todas as bancas</option>
            {availableBancas.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value as 'all' | DifficultyLevel);
                resetQuestionState(0);
              }}
              className="min-h-[42px] flex-1 rounded-lg border border-white/10 bg-[#090A0B] px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">Dificuldade</option>
              <option value="Fácil">Fácil</option>
              <option value="Médio">Médio</option>
              <option value="Difícil">Difícil</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setOnlyFavorites((v) => !v);
                resetQuestionState(0);
              }}
              title="Somente favoritas"
              aria-label="Filtrar somente favoritas"
              className={`flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border transition-colors ${
                onlyFavorites
                  ? 'border-[#D4AF37] bg-[#1B3022] text-[#D4AF37]'
                  : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
              }`}
            >
              <Bookmark className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Jump Navigator Strip */}
      {showNavigator && filteredQuestions.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#16191D] p-4">
          <div className="flex items-center justify-between gap-2 pb-3 text-xs text-zinc-400">
            <span>Clique para ir direto à questão · Verde: acertou · Vermelho: errou</span>
            <button
              type="button"
              onClick={() => setShowNavigator(false)}
              className="font-medium text-zinc-300 hover:text-white"
            >
              Ocultar
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filteredQuestions.map((q, idx) => {
              const last = latestAttemptByQuestion.get(q.id);
              const isCur = idx === safeIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => resetQuestionState(idx)}
                  className={`h-8 min-w-[36px] rounded-md border px-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                    isCur
                      ? 'border-white bg-white text-[#090A0B]'
                      : last?.isCorrect
                        ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300'
                        : last && !last.isCorrect
                          ? 'border-red-500/40 bg-red-950/35 text-red-300'
                          : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Daily Limit Banner */}
      {isDailyLimitReached && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-[#D4AF37]/40 bg-[#1B1912] p-5 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-base font-semibold text-[#E5C76B]">
              Limite diário de 10 questões atingido
            </p>
            <p className="mt-1 text-xs text-zinc-300">
              No Plano PRO ou PREMIUM você resolve questões ilimitadas e desbloqueia todas as 12 disciplinas.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToPlans}
            className="min-h-[42px] rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#090A0B] hover:bg-[#E5C76B] whitespace-nowrap shrink-0"
          >
            Fazer Upgrade
          </button>
        </div>
      )}

      {/* Question Card */}
      {!currentQuestion ? (
        <div className="rounded-2xl border border-white/10 bg-[#16191D] p-10 text-center">
          <p className="text-sm text-zinc-300">
            Nenhuma questão encontrada para os filtros selecionados.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubjectFilter('all');
              setStatusFilter('all');
              setTopicFilter('all');
              setBancaFilter('all');
              setDifficultyFilter('all');
              setOnlyFavorites(false);
              setSearchTerm('');
              resetQuestionState(0);
            }}
            className="mt-4 min-h-[42px] rounded-lg bg-[#2E5339] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#16191D] p-5 sm:p-7">
          {/* Clean Zero-Pill Metadata Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="font-mono font-semibold text-[#D4AF37] tabular-nums">
                #{safeIdx + 1}/{filteredQuestions.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-zinc-200">{currentQuestion.subjectName}</span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.topic}</span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>
                {currentQuestion.sourceLabel}
                {currentQuestion.year ? ` (${currentQuestion.year})` : ''}
              </span>
              {currentLastAttempt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={currentLastAttempt.isCorrect ? 'text-emerald-400' : 'text-amber-300'}>
                    {currentLastAttempt.isCorrect ? 'Histórico: Acertou' : 'Histórico: Errou'}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#D4AF37]" />
                {formatQuestionTimer(questionSeconds)}
              </span>

              <button
                type="button"
                onClick={() => setShowNoteDrawer((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showNoteDrawer || noteText.trim()
                    ? 'border-[#3D6B4B] bg-[#131C16] text-emerald-300'
                    : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
                }`}
              >
                <NotebookPen className="h-3.5 w-3.5" />
                {noteText.trim() ? 'Nota salva' : 'Anotar'}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleFavorite()}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  favoriteIds.includes(currentQuestion.id)
                    ? 'border-[#D4AF37]/60 bg-[#1B3022] text-[#D4AF37]'
                    : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {favoriteIds.includes(currentQuestion.id) ? 'Favorita' : 'Favoritar'}
              </button>
            </div>
          </div>

          <p className="mt-5 text-[15px] leading-relaxed text-zinc-100 sm:text-base">
            {currentQuestion.statement}
          </p>

          {/* 5 Alternatives with Strike-through Elimination Tool */}
          <div className="mt-6 space-y-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectOption = currentQuestion.correctIndex === idx;
              const isEliminated = eliminatedOptions.includes(idx);
              let borderClass = 'border-white/10 bg-[#111316] hover:border-white/25';

              if (submittedResult) {
                if (isCorrectOption) {
                  borderClass = 'border-emerald-500/60 bg-emerald-950/35';
                } else if (isSelected && !isCorrectOption) {
                  borderClass = 'border-red-500/60 bg-red-950/35';
                }
              } else if (isSelected) {
                borderClass = 'border-[#D4AF37] bg-[#1B3022]/50';
              } else if (isEliminated) {
                borderClass = 'border-white/5 bg-[#0D0F12] opacity-55';
              }

              return (
                <div key={idx} className="flex items-stretch gap-2">
                  <button
                    type="button"
                    disabled={Boolean(submittedResult)}
                    onClick={() => setSelectedOption(idx)}
                    className={`flex min-h-[50px] flex-1 items-start gap-3.5 rounded-xl border p-3.5 text-left transition-colors ${borderClass}`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                        isSelected
                          ? 'bg-[#D4AF37] text-[#090A0B]'
                          : 'border border-white/15 bg-[#090A0B] text-zinc-300'
                      }`}
                    >
                      {LETTERS[idx]}
                    </span>
                    <span
                      className={`flex-1 pt-0.5 text-sm leading-relaxed ${
                        isEliminated && !isSelected && !submittedResult
                          ? 'text-zinc-500 line-through'
                          : 'text-zinc-200'
                      }`}
                    >
                      {opt}
                    </span>
                    {submittedResult && isCorrectOption && (
                      <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-400" />
                    )}
                    {submittedResult && isSelected && !isCorrectOption && (
                      <XCircle className="mt-1 h-5 w-5 shrink-0 text-red-400" />
                    )}
                  </button>

                  {!submittedResult && (
                    <button
                      type="button"
                      onClick={() =>
                        setEliminatedOptions((prev) =>
                          prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
                        )
                      }
                      title={isEliminated ? 'Restaurar alternativa' : 'Riscar alternativa'}
                      aria-label={isEliminated ? `Restaurar letra ${LETTERS[idx]}` : `Riscar letra ${LETTERS[idx]}`}
                      className={`flex min-w-[42px] items-center justify-center rounded-xl border transition-colors ${
                        isEliminated
                          ? 'border-amber-500/50 bg-[#221A10] text-amber-300'
                          : 'border-white/10 bg-[#111316] text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Personal Note / Mnemonic Drawer */}
          {showNoteDrawer && (
            <div className="mt-5 rounded-xl border border-white/10 bg-[#111316] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200">
                  Anotação e Mnemônico Pessoal (salvo no seu dispositivo)
                </span>
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="min-h-[32px] rounded-md bg-[#2E5339] px-3 py-1 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
                >
                  Salvar nota
                </button>
              </div>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Ex: Art. 144 CF · Polícia Penal incluída pela EC 104/2019..."
                className="mt-2.5 w-full rounded-lg border border-white/10 bg-[#090A0B] p-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          )}

          {/* Action Row */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => resetQuestionState(Math.max(0, safeIdx - 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/15 bg-[#090A0B] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </button>
              <button
                type="button"
                disabled={safeIdx >= filteredQuestions.length - 1}
                onClick={() => resetQuestionState(Math.min(filteredQuestions.length - 1, safeIdx + 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/15 bg-[#090A0B] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Próxima
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={jumpToNextUnanswered}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-white/10 bg-[#111316] px-3 py-2 text-xs font-medium text-zinc-300 hover:border-[#D4AF37]/50 hover:text-white whitespace-nowrap shrink-0"
              >
                Próxima inédita
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loadingAi}
                onClick={() => void handleExplainAi()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#111316] px-4 py-2 text-xs font-semibold text-[#E5C76B] hover:bg-[#1B3022] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {loadingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
                Explicar com IA
              </button>

              {!submittedResult && (
                <button
                  type="button"
                  disabled={selectedOption === null || submitting || isDailyLimitReached}
                  onClick={() => void handleAnswerSubmit()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#3D6B4B] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Responder Questão
                </button>
              )}
            </div>
          </div>

          <p className="mt-3 text-[11px] text-zinc-500">
            Atalhos no teclado: A–E para marcar · Enter para responder ou avançar · ←/→ para navegar
          </p>

          {/* Official / Curated Explanation */}
          {submittedResult && (
            <div className="mt-6 rounded-xl border border-white/10 bg-[#111316] p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                {submittedResult.isCorrect ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Acertou · Gabarito oficial: {LETTERS[currentQuestion.correctIndex]}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-red-400">
                    <XCircle className="h-4 w-4" />
                    Errou · Gabarito oficial: {LETTERS[currentQuestion.correctIndex]}
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-zinc-200">
                {effectivePlanId === 'free'
                  ? `${currentQuestion.explanation.slice(0, 180)}... (Assine o Plano PRO para visualizar o gabarito comentado completo e liberar todas as matérias.)`
                  : currentQuestion.explanation}
              </p>
            </div>
          )}

          {/* AI Tutor Explanation */}
          {aiExplanation && (
            <div className="mt-4 rounded-xl border border-[#D4AF37]/30 bg-[#131814] p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
                <Brain className="h-4 w-4" />
                <span>Explicação do Assistente Sentinela</span>
              </div>
              <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                {aiExplanation}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
