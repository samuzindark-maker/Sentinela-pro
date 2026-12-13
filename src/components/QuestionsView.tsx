import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Search,
  XCircle,
} from 'lucide-react';
import { explainQuestionAi } from '../services/apiClient';
import { recordQuestionAttempt, toggleFavoriteQuestion } from '../services/firestoreService';
import type {
  DifficultyLevel,
  PlanConfig,
  PlanId,
  Question,
  Subject,
  UserProfile,
} from '../types/domain';
import { useToast } from './ToastContext';

interface QuestionsViewProps {
  profile: UserProfile;
  effectivePlanId: PlanId;
  planConfig: PlanConfig;
  subjects: Subject[];
  questions: Question[];
  favoriteIds: string[];
  initialSubjectFilter?: string;
  onProfileUpdated: (updated: UserProfile) => void;
  onFavoritesChanged: (nextFavorites: string[]) => void;
  onAttemptRecorded: () => void;
  onAiUsedUpdated?: (nextCount: number) => void;
  onGoToPlans: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export const QuestionsView: React.FC<QuestionsViewProps> = ({
  profile,
  effectivePlanId,
  planConfig,
  subjects,
  questions,
  favoriteIds,
  initialSubjectFilter = 'all',
  onProfileUpdated,
  onFavoritesChanged,
  onAttemptRecorded,
  onAiUsedUpdated,
  onGoToPlans,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectFilter);
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [bancaFilter, setBancaFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | DifficultyLevel>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{ isCorrect: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (initialSubjectFilter) {
      setSubjectFilter(initialSubjectFilter);
      setTopicFilter('all');
      setCurrentIdx(0);
    }
  }, [initialSubjectFilter]);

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
    searchTerm,
  ]);

  const currentQuestion = filteredQuestions[currentIdx] || null;
  const dailyLimit = planConfig.dailyQuestionLimit;
  const isDailyLimitReached =
    dailyLimit >= 0 && (profile.dailyQuestionsCount || 0) >= dailyLimit && profile.role !== 'admin';

  const resetQuestionState = (nextIndex: number) => {
    setCurrentIdx(nextIndex);
    setSelectedOption(null);
    setSubmittedResult(null);
    setAiExplanation(null);
  };

  const handleAnswerSubmit = async () => {
    if (!currentQuestion || selectedOption === null) return;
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
  };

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

        {effectivePlanId === 'free' && (
          <button
            type="button"
            onClick={onGoToPlans}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#16191D] px-3.5 py-2 text-xs font-semibold text-[#E5C76B] hover:bg-[#1B3022]"
          >
            <Lock className="h-3.5 w-3.5" />
            Liberar todas as 12 matérias
          </button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-[#16191D] p-4 sm:grid-cols-2 lg:grid-cols-5">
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
                #{currentIdx + 1}/{filteredQuestions.length}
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
            </div>

            <button
              type="button"
              onClick={() => void handleToggleFavorite()}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                favoriteIds.includes(currentQuestion.id)
                  ? 'border-[#D4AF37]/60 bg-[#1B3022] text-[#D4AF37]'
                  : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              {favoriteIds.includes(currentQuestion.id) ? 'Favorita' : 'Favoritar'}
            </button>
          </div>

          <p className="mt-5 text-[15px] leading-relaxed text-zinc-100 sm:text-base">
            {currentQuestion.statement}
          </p>

          {/* 5 Alternatives */}
          <div className="mt-6 space-y-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectOption = currentQuestion.correctIndex === idx;
              let borderClass = 'border-white/10 bg-[#111316] hover:border-white/25';

              if (submittedResult) {
                if (isCorrectOption) {
                  borderClass = 'border-emerald-500/60 bg-emerald-950/35';
                } else if (isSelected && !isCorrectOption) {
                  borderClass = 'border-red-500/60 bg-red-950/35';
                }
              } else if (isSelected) {
                borderClass = 'border-[#D4AF37] bg-[#1B3022]/50';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={Boolean(submittedResult)}
                  onClick={() => setSelectedOption(idx)}
                  className={`flex min-h-[50px] w-full items-start gap-3.5 rounded-xl border p-3.5 text-left transition-colors ${borderClass}`}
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
                  <span className="flex-1 pt-0.5 text-sm leading-relaxed text-zinc-200">{opt}</span>
                  {submittedResult && isCorrectOption && (
                    <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-400" />
                  )}
                  {submittedResult && isSelected && !isCorrectOption && (
                    <XCircle className="mt-1 h-5 w-5 shrink-0 text-red-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Action Row */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => resetQuestionState(Math.max(0, currentIdx - 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/15 bg-[#090A0B] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </button>
              <button
                type="button"
                disabled={currentIdx >= filteredQuestions.length - 1}
                onClick={() => resetQuestionState(Math.min(filteredQuestions.length - 1, currentIdx + 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/15 bg-[#090A0B] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-40"
              >
                Próxima
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loadingAi}
                onClick={() => void handleExplainAi()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#111316] px-4 py-2 text-xs font-semibold text-[#E5C76B] hover:bg-[#1B3022] disabled:opacity-60"
              >
                {loadingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
                Explicar com IA
              </button>

              {!submittedResult && (
                <button
                  type="button"
                  disabled={selectedOption === null || submitting || isDailyLimitReached}
                  onClick={() => void handleAnswerSubmit()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#3D6B4B] disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Responder Questão
                </button>
              )}
            </div>
          </div>

          {/* Official / Curated Explanation */}
          {submittedResult && (
            <div className="mt-6 rounded-xl border border-white/10 bg-[#111316] p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
                {submittedResult.isCorrect ? (
                  <span className="text-emerald-400">
                    Acertou · Gabarito oficial: {LETTERS[currentQuestion.correctIndex]}
                  </span>
                ) : (
                  <span className="text-red-400">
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
