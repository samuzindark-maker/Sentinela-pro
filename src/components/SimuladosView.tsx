import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  History,
  Lock,
  Play,
  RotateCcw,
  Scissors,
  XCircle,
} from 'lucide-react';
import {
  createSimuladoInFirestore,
  finalizeSimuladoInFirestore,
  recordQuestionAttempt,
} from '../services/firestoreService';
import type {
  PlanConfig,
  PlanId,
  Question,
  SimuladoRecord,
  Subject,
  UserProfile,
} from '../types/domain';
import { useToast } from './ToastContext';

interface SimuladosViewProps {
  profile: UserProfile;
  effectivePlanId: PlanId;
  planConfig: PlanConfig;
  subjects: Subject[];
  questions: Question[];
  simulados: SimuladoRecord[];
  onProfileUpdated: (updated: UserProfile) => void;
  onSimuladosChanged: () => void;
  onGoToPlans: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function formatTimer(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SimuladosView: React.FC<SimuladosViewProps> = ({
  profile,
  effectivePlanId,
  planConfig,
  subjects,
  questions,
  simulados,
  onProfileUpdated,
  onSimuladosChanged,
  onGoToPlans,
}) => {
  const [selectedMode, setSelectedMode] = useState<'10' | '20' | '50' | '100' | 'custom'>('10');
  const [customSubjectIds, setCustomSubjectIds] = useState<string[]>([]);
  const [activeSimulado, setActiveSimulado] = useState<SimuladoRecord | null>(null);
  const [simQuestions, setSimQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [eliminatedMap, setEliminatedMap] = useState<Record<string, number[]>>({});
  const [markedReview, setMarkedReview] = useState<string[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [reviewRecord, setReviewRecord] = useState<SimuladoRecord | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'marked' | 'blank'>('all');

  const { showToast } = useToast();
  const autoSubmittedRef = useRef(false);

  const weeklyLimit = planConfig.weeklySimuladoLimit;
  const simuladosLast7Days = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return simulados.filter((sim) => {
      const ts = sim.startedAt as { seconds?: number } | string | undefined;
      if (!ts) return true;
      if (typeof ts === 'string') return new Date(ts).getTime() >= cutoff;
      if (typeof ts === 'object' && ts.seconds) return ts.seconds * 1000 >= cutoff;
      return true;
    }).length;
  }, [simulados]);

  const weeklyQuotaReached =
    weeklyLimit >= 0 && simuladosLast7Days >= weeklyLimit && profile.role !== 'admin';

  // Timer + automatic finalization when countdown reaches 0
  useEffect(() => {
    if (!activeSimulado || activeSimulado.status === 'completed') return;
    const interval = setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next >= activeSimulado.timeLimitSec && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          void handleFinishSimulado(next, true);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSimulado]);

  // Keyboard shortcuts during active simulado runner
  useEffect(() => {
    if (!activeSimulado || activeSimulado.status === 'completed' || simQuestions.length === 0) return;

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
      if (keyUpper in idxMap) {
        const optIdx = idxMap[keyUpper];
        const qKey = String(currentIdx);
        setAnswers((prev) => ({ ...prev, [qKey]: optIdx }));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(simQuestions.length - 1, i + 1));
      } else if (keyUpper === 'R') {
        const qKey = String(currentIdx);
        setMarkedReview((prev) =>
          prev.includes(qKey) ? prev.filter((item) => item !== qKey) : [...prev, qKey],
        );
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeSimulado, simQuestions.length, currentIdx]);

  const handleStartSimulado = async () => {
    if (weeklyQuotaReached) {
      showToast('Limite semanal de 1 simulado do Plano Gratuito atingido.', 'error');
      onGoToPlans();
      return;
    }

    if (selectedMode === 'custom' && effectivePlanId !== 'premium' && profile.role !== 'admin') {
      showToast('Simulados personalizados por disciplina são exclusivos do Plano PREMIUM.', 'info');
      onGoToPlans();
      return;
    }

    let pool = questions;
    if (effectivePlanId === 'free') {
      const freeSubs = new Set(subjects.filter((s) => s.freeTierAllowed).map((s) => s.id));
      pool = questions.filter((q) => freeSubs.has(q.subjectId));
    } else if (selectedMode === 'custom' && customSubjectIds.length > 0) {
      const chosen = new Set(customSubjectIds);
      pool = questions.filter((q) => chosen.has(q.subjectId));
    }

    if (pool.length === 0) {
      showToast('Sem questões disponíveis para os critérios selecionados.', 'error');
      return;
    }

    const desiredCount = selectedMode === 'custom' ? Math.min(30, pool.length) : Number(selectedMode);
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const chosenQuestions: Question[] = [];
    while (chosenQuestions.length < desiredCount) {
      for (const item of shuffled) {
        chosenQuestions.push(item);
        if (chosenQuestions.length >= desiredCount) break;
      }
    }

    const timeLimitSec = Math.max(600, desiredCount * 150);
    const simId = `sim_${Date.now()}`;
    const title =
      selectedMode === 'custom'
        ? `Simulado Personalizado (${desiredCount}q)`
        : `Simulado Tático ${desiredCount} Questões`;

    const newSim: Omit<SimuladoRecord, 'startedAt'> = {
      id: simId,
      uid: profile.uid,
      title,
      mode: selectedMode,
      ...(customSubjectIds.length > 0 ? { subjectIds: customSubjectIds.slice(0, 20) } : {}),
      totalQuestions: chosenQuestions.length,
      correctCount: 0,
      scorePercent: 0,
      durationSec: 0,
      timeLimitSec,
      status: 'in_progress',
      questionIds: chosenQuestions.map((q) => q.id),
      answers: {},
      markedReview: [],
    };

    try {
      await createSimuladoInFirestore(newSim);
      autoSubmittedRef.current = false;
      setSimQuestions(chosenQuestions);
      setActiveSimulado(newSim as SimuladoRecord);
      setCurrentIdx(0);
      setAnswers({});
      setEliminatedMap({});
      setMarkedReview([]);
      setElapsedSec(0);
      setReviewRecord(null);
      setReviewFilter('all');
      showToast('Simulado iniciado. Cronômetro em andamento.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao iniciar simulado.', 'error');
    }
  };

  const handleFinishSimulado = async (finalDuration = elapsedSec, isAuto = false) => {
    if (!activeSimulado || submitting) return;
    setSubmitting(true);
    try {
      let correctCount = 0;
      let latestProfile = profile;
      const wrongOrAnswered: Array<{ q: Question; sel: number }> = [];

      simQuestions.forEach((q, idx) => {
        const key = String(idx);
        const sel = answers[key];
        if (typeof sel === 'number') {
          if (sel === q.correctIndex) correctCount += 1;
          wrongOrAnswered.push({ q, sel });
        }
      });

      const scorePercent = Math.round((correctCount / simQuestions.length) * 100);
      latestProfile = await finalizeSimuladoInFirestore({
        profile: latestProfile,
        simuladoId: activeSimulado.id,
        answers,
        markedReview,
        durationSec: finalDuration,
        correctCount,
        scorePercent,
        totalQuestions: simQuestions.length,
      });

      const recordedWrong = new Set<string>();
      for (const item of wrongOrAnswered) {
        if (item.sel !== item.q.correctIndex && !recordedWrong.has(item.q.id)) {
          recordedWrong.add(item.q.id);
          try {
            const res = await recordQuestionAttempt({
              profile: latestProfile,
              question: item.q,
              selectedIndex: item.sel,
              timeSpentSec: 60,
            });
            latestProfile = res.updatedProfile;
          } catch {
            // Continue recording remaining items
          }
        }
      }

      onProfileUpdated(latestProfile);
      onSimuladosChanged();

      const completed: SimuladoRecord = {
        ...activeSimulado,
        answers,
        markedReview,
        durationSec: finalDuration,
        correctCount,
        scorePercent,
        status: 'completed',
      };
      setActiveSimulado(null);
      setReviewRecord(completed);
      setReviewFilter('all');
      showToast(
        isAuto
          ? `Tempo esgotado! Simulado finalizado automaticamente: ${scorePercent}% de acerto.`
          : `Simulado corrigido: ${correctCount}/${simQuestions.length} (${scorePercent}%).`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao finalizar simulado.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const questionMap = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of questions) map.set(q.id, q);
    return map;
  }, [questions]);

  const toggleEliminateOption = (qKey: string, optIdx: number) => {
    setEliminatedMap((prev) => {
      const current = prev[qKey] || [];
      const next = current.includes(optIdx)
        ? current.filter((i) => i !== optIdx)
        : [...current, optIdx];
      return { ...prev, [qKey]: next };
    });
  };

  // Compute detailed discipline breakdown & filtered review items
  const reviewAnalytics = useMemo(() => {
    if (!reviewRecord) return null;
    const bySubject = new Map<string, { name: string; total: number; correct: number; blank: number }>();
    let blankCount = 0;

    reviewRecord.questionIds.forEach((qid, idx) => {
      const q = questionMap.get(qid);
      if (!q) return;
      const ans = reviewRecord.answers?.[String(idx)];
      const cur = bySubject.get(q.subjectId) || {
        name: q.subjectName,
        total: 0,
        correct: 0,
        blank: 0,
      };
      cur.total += 1;
      if (typeof ans !== 'number') {
        cur.blank += 1;
        blankCount += 1;
      } else if (ans === q.correctIndex) {
        cur.correct += 1;
      }
      bySubject.set(q.subjectId, cur);
    });

    const subjectRows = Array.from(bySubject.values())
      .map((s) => ({
        ...s,
        pct: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
      }))
      .sort((a, b) => a.pct - b.pct);

    const avgSecPerQuestion =
      reviewRecord.totalQuestions > 0
        ? Math.round(reviewRecord.durationSec / reviewRecord.totalQuestions)
        : 0;

    return { subjectRows, blankCount, avgSecPerQuestion };
  }, [reviewRecord, questionMap]);

  // Active Simulado Runner UI
  if (activeSimulado && simQuestions.length > 0) {
    const currentQ = simQuestions[currentIdx];
    const remainingSec = Math.max(0, activeSimulado.timeLimitSec - elapsedSec);
    const isLowTime = remainingSec <= 300;
    const key = String(currentIdx);
    const isMarked = markedReview.includes(key);
    const answeredCount = Object.keys(answers).length;
    const blankCount = simQuestions.length - answeredCount;
    const eliminatedList = eliminatedMap[key] || [];

    return (
      <div className="space-y-5">
        {/* Sticky Timer & Status Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
            isLowTime
              ? 'border-amber-500/60 bg-[#1B1710]'
              : 'border-[#3D6B4B] bg-[#131C16]'
          }`}
        >
          <div>
            <p className="text-xs font-medium text-zinc-400">{activeSimulado.title}</p>
            <p className="font-mono text-sm font-semibold text-white tabular-nums">
              Questão {currentIdx + 1} de {simQuestions.length} · Respondidas: {answeredCount}/{simQuestions.length}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {isLowTime && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                Reta final
              </span>
            )}
            <div className="text-right">
              <p className="text-[11px] text-zinc-400">Decorrido / Restante</p>
              <p
                className={`font-mono text-sm font-bold tabular-nums ${
                  isLowTime ? 'text-amber-300' : 'text-[#D4AF37]'
                }`}
              >
                {formatTimer(elapsedSec)} / {formatTimer(remainingSec)}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinishSimulado()}
              className="min-h-[42px] rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#090A0B] hover:bg-[#E5C76B] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? 'Corrigindo...' : 'Finalizar Simulado'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Question Card */}
          <div className="rounded-2xl border border-white/10 bg-[#16191D] p-5 sm:p-6 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <span className="text-xs text-zinc-400">
                {currentQ.subjectName} · {currentQ.topic} · {currentQ.difficulty}
              </span>
              <button
                type="button"
                onClick={() =>
                  setMarkedReview((prev) =>
                    prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
                  )
                }
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isMarked
                    ? 'border-[#D4AF37] bg-[#1B3022] text-[#D4AF37]'
                    : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {isMarked ? 'Marcada p/ revisão' : 'Marcar p/ revisão (R)'}
              </button>
            </div>

            <p className="mt-4 text-[15px] leading-relaxed text-zinc-100">{currentQ.statement}</p>

            <div className="mt-5 space-y-2.5">
              {currentQ.options.map((opt, optIdx) => {
                const selected = answers[key] === optIdx;
                const isEliminated = eliminatedList.includes(optIdx);
                return (
                  <div key={optIdx} className="flex items-stretch gap-2">
                    <button
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [key]: optIdx }))}
                      className={`flex min-h-[48px] flex-1 items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                        selected
                          ? 'border-[#D4AF37] bg-[#1B3022]/60'
                          : isEliminated
                            ? 'border-white/5 bg-[#0D0F12] opacity-55'
                            : 'border-white/10 bg-[#111316] hover:border-white/25'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                          selected
                            ? 'bg-[#D4AF37] text-[#090A0B]'
                            : 'border border-white/15 bg-[#090A0B] text-zinc-300'
                        }`}
                      >
                        {LETTERS[optIdx]}
                      </span>
                      <span
                        className={`pt-0.5 text-sm ${
                          isEliminated && !selected ? 'text-zinc-500 line-through' : 'text-zinc-200'
                        }`}
                      >
                        {opt}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleEliminateOption(key, optIdx)}
                      title={isEliminated ? 'Restaurar alternativa' : 'Riscar alternativa'}
                      aria-label={isEliminated ? `Restaurar letra ${LETTERS[optIdx]}` : `Riscar letra ${LETTERS[optIdx]}`}
                      className={`flex min-w-[40px] items-center justify-center rounded-xl border transition-colors ${
                        isEliminated
                          ? 'border-amber-500/50 bg-[#221A10] text-amber-300'
                          : 'border-white/10 bg-[#111316] text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <span className="text-[11px] text-zinc-500">
                Atalhos: A–E responder · R revisar · ←/→ navegar
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="min-h-[42px] rounded-lg border border-white/15 bg-[#090A0B] px-4 py-2 text-xs font-medium text-zinc-300 disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={currentIdx >= simQuestions.length - 1}
                  onClick={() => setCurrentIdx((i) => Math.min(simQuestions.length - 1, i + 1))}
                  className="min-h-[42px] rounded-lg bg-[#2E5339] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B] disabled:opacity-40"
                >
                  Próxima
                </button>
              </div>
            </div>
          </div>

          {/* Navigator Grid */}
          <div className="rounded-2xl border border-white/10 bg-[#16191D] p-5 lg:col-span-4">
            <h3 className="font-display text-sm font-semibold text-white">Cartão-Resposta</h3>
            <p className="mt-1 text-xs text-zinc-400 tabular-nums">
              {answeredCount} respondidas · {markedReview.length} revisão · {blankCount} em branco
            </p>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {simQuestions.map((_, idx) => {
                const k = String(idx);
                const isAnswered = typeof answers[k] === 'number';
                const isReview = markedReview.includes(k);
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`min-h-[38px] rounded-lg border font-mono text-xs font-semibold tabular-nums transition-colors ${
                      isCurrent
                        ? 'border-white bg-white text-[#090A0B]'
                        : isReview
                          ? 'border-[#D4AF37] bg-[#292210] text-[#E5C76B]'
                          : isAnswered
                            ? 'border-[#3D6B4B] bg-[#1B3022] text-emerald-200'
                            : 'border-white/10 bg-[#090A0B] text-zinc-400'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-xs text-zinc-400">
              <p>Verde: respondida · Dourado: marcada para revisão</p>
              <p>Ao zerar a contagem regressiva, o simulado é corrigido automaticamente.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Simulados Policiais</h1>
        <p className="text-xs text-zinc-400">
          Treine gestão de tempo com contagem regressiva, eliminação de alternativas, cartão-resposta e diagnóstico por matéria.
        </p>
      </div>

      {/* Review Result Screen */}
      {reviewRecord && reviewAnalytics && (
        <div className="rounded-2xl border border-[#3D6B4B] bg-[#131C16] p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center">
            <div>
              <p className="font-mono text-xs font-semibold text-[#D4AF37]">RESULTADO DO SIMULADO</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">{reviewRecord.title}</h2>
              <p className="mt-1 text-xs text-zinc-300 tabular-nums">
                Duração: {formatTimer(reviewRecord.durationSec)} · Ritmo: {reviewAnalytics.avgSecPerQuestion}s/questão ·{' '}
                {reviewRecord.correctCount}/{reviewRecord.totalQuestions} acertos · {reviewAnalytics.blankCount} em branco
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-xs text-zinc-400">Aproveitamento</p>
                <p className="font-mono text-3xl font-bold text-[#D4AF37] tabular-nums">
                  {reviewRecord.scorePercent}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewRecord(null)}
                className="min-h-[40px] rounded-lg border border-white/15 bg-[#090A0B] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:text-white whitespace-nowrap shrink-0"
              >
                Fechar revisão
              </button>
            </div>
          </div>

          {/* Per-Discipline Breakdown Table */}
          {reviewAnalytics.subjectRows.length > 0 && (
            <div className="mt-5 border-b border-white/10 pb-5">
              <h3 className="font-display text-sm font-semibold text-white">Desempenho por Disciplina</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="py-2 pr-4 font-medium">Disciplina</th>
                      <th className="px-3 py-2 text-right font-medium">Acertos</th>
                      <th className="px-3 py-2 text-right font-medium">Em branco</th>
                      <th className="py-2 pl-3 text-right font-medium">Aproveitamento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {reviewAnalytics.subjectRows.map((row) => (
                      <tr key={row.name}>
                        <td className="py-2.5 pr-4 font-medium text-zinc-200">{row.name}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-zinc-300 tabular-nums">
                          {row.correct}/{row.total}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-zinc-400 tabular-nums">
                          {row.blank}
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right font-mono font-bold tabular-nums ${
                            row.pct >= 70
                              ? 'text-emerald-400'
                              : row.pct >= 50
                                ? 'text-[#D4AF37]'
                                : 'text-red-400'
                          }`}
                        >
                          {row.pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Review Filter Tabs */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-sm font-semibold text-white">Gabarito Comentado</h3>
            <div className="flex flex-wrap gap-1.5 rounded-lg bg-[#090A0B] p-1">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'wrong', label: 'Somente erros' },
                  { id: 'marked', label: 'Marcadas p/ revisão' },
                  { id: 'blank', label: 'Em branco' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    reviewFilter === tab.id ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {reviewRecord.questionIds.map((qid, idx) => {
              const q = questionMap.get(qid);
              if (!q) return null;
              const userAns = reviewRecord.answers?.[String(idx)];
              const isBlank = typeof userAns !== 'number';
              const isCorrect = userAns === q.correctIndex;
              const isMarked = reviewRecord.markedReview?.includes(String(idx));

              if (reviewFilter === 'wrong' && (isCorrect || isBlank)) return null;
              if (reviewFilter === 'marked' && !isMarked) return null;
              if (reviewFilter === 'blank' && !isBlank) return null;

              return (
                <div key={`${qid}_${idx}`} className="rounded-xl border border-white/10 bg-[#16191D] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-zinc-400 tabular-nums">
                      Questão {idx + 1} · {q.subjectName} {isMarked ? '· Revisão' : ''}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isCorrect ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {typeof userAns === 'number'
                        ? isCorrect
                          ? `Acertou (${LETTERS[userAns]})`
                          : `Marcou ${LETTERS[userAns]} · Correta: ${LETTERS[q.correctIndex]}`
                        : `Em branco · Correta: ${LETTERS[q.correctIndex]}`}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-zinc-200">{q.statement}</p>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    <strong className="text-zinc-200">Comentário:</strong> {q.explanation}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Setup Card */}
      <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Configurar Novo Simulado</h2>
            <p className="mt-1 text-xs text-zinc-400 tabular-nums">
              {weeklyLimit >= 0
                ? `Plano Gratuito: ${simuladosLast7Days}/${weeklyLimit} simulado utilizado nos últimos 7 dias.`
                : 'Simulados ilimitados disponíveis no seu plano.'}
            </p>
          </div>
          {weeklyQuotaReached && (
            <button
              type="button"
              onClick={onGoToPlans}
              className="min-h-[40px] rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#090A0B]"
            >
              Liberar Simulados Ilimitados
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {(['10', '20', '50', '100', 'custom'] as const).map((mode) => {
            const isCustom = mode === 'custom';
            const locked = isCustom && effectivePlanId !== 'premium' && profile.role !== 'admin';
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setSelectedMode(mode)}
                className={`flex min-h-[76px] flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                  selectedMode === mode
                    ? 'border-[#D4AF37] bg-[#1B3022]/60'
                    : 'border-white/10 bg-[#111316] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-base font-bold text-white">
                    {isCustom ? 'Personalizado' : `${mode} Q`}
                  </span>
                  {locked && <Lock className="h-4 w-4 text-[#D4AF37]" />}
                </div>
                <span className="text-xs text-zinc-400 tabular-nums">
                  {isCustom ? 'Escolha matérias (Premium)' : `${Math.round(Number(mode) * 2.5)} min limite`}
                </span>
              </button>
            );
          })}
        </div>

        {selectedMode === 'custom' && (
          <div className="mt-5 rounded-xl border border-white/10 bg-[#111316] p-4">
            <p className="text-xs font-semibold text-zinc-300">
              Selecione as matérias do simulado personalizado:
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {subjects.map((s) => {
                const active = customSubjectIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      setCustomSubjectIds((prev) =>
                        prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id],
                      )
                    }
                    className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#D4AF37] bg-[#2E5339] text-white'
                        : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            disabled={weeklyQuotaReached}
            onClick={() => void handleStartSimulado()}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#2E5339] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3D6B4B] disabled:opacity-50"
          >
            <Play className="h-4 w-4 text-[#D4AF37]" />
            Iniciar Simulado Cronometrado
          </button>
        </div>
      </div>

      {/* History List */}
      <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#D4AF37]" />
          <h2 className="font-display text-lg font-semibold text-white">Histórico de Simulados</h2>
        </div>

        {simulados.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-400">
            Nenhum simulado finalizado ainda. Os resultados e gabaritos comentados aparecerão aqui.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-white/10">
            {simulados.map((sim) => (
              <div key={sim.id} className="flex flex-wrap items-center justify-between gap-4 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-white">{sim.title}</p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    {formatTimer(sim.durationSec)} · {sim.correctCount}/{sim.totalQuestions} acertos
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`font-mono text-base font-bold tabular-nums ${
                      sim.scorePercent >= 70
                        ? 'text-emerald-400'
                        : sim.scorePercent >= 50
                          ? 'text-[#D4AF37]'
                          : 'text-red-400'
                    }`}
                  >
                    {sim.scorePercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewRecord(sim);
                      setReviewFilter('all');
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#090A0B] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]/50 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ver gabarito
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
