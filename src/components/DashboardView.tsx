import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Clock,
  Flame,
  Lock,
  Megaphone,
  Target,
} from 'lucide-react';
import { getRankTitle } from '../services/firestoreService';
import type {
  Announcement,
  PlanConfig,
  PlanId,
  QuestionAttempt,
  SimuladoRecord,
  Subject,
  UserProfile,
} from '../types/domain';

interface DashboardViewProps {
  profile: UserProfile;
  effectivePlanId: PlanId;
  planConfig: PlanConfig;
  subjects: Subject[];
  attempts: QuestionAttempt[];
  simulados: SimuladoRecord[];
  announcements: Announcement[];
  onContinueStudying: (subjectId?: string) => void;
  onGoToSimulados: () => void;
  onGoToPlans: () => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function extractDateKey(ts: unknown): string {
  if (!ts) return '';
  if (typeof ts === 'string') return ts.slice(0, 10);
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return new Date(Number((ts as { seconds: number }).seconds) * 1000).toISOString().slice(0, 10);
  }
  return '';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  effectivePlanId,
  planConfig,
  subjects,
  attempts,
  simulados,
  announcements,
  onContinueStudying,
  onGoToSimulados,
  onGoToPlans,
}) => {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const accuracyRate =
    profile.questionsAnswered > 0
      ? Math.round((profile.questionsCorrect / profile.questionsAnswered) * 100)
      : 0;

  const dailyGoalProgress = Math.min(
    100,
    Math.round(((profile.dailyQuestionsCount || 0) / Math.max(1, profile.dailyGoal || 20)) * 100),
  );

  // Build real 7-day evolution series from user attempts
  const weeklySeries = useMemo(() => {
    const days: Array<{ key: string; label: string; total: number; correct: number; accuracy: number }> = [];
    const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = dayNames[d.getDay()];
      days.push({ key, label, total: 0, correct: 0, accuracy: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));
    for (const att of attempts) {
      const key = extractDateKey(att.createdAt);
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.total += 1;
        if (att.isCorrect) bucket.correct += 1;
      }
    }
    for (const d of days) {
      d.accuracy = d.total > 0 ? Math.round((d.correct / d.total) * 100) : 0;
    }
    return days;
  }, [attempts]);

  const maxDayTotal = Math.max(10, ...weeklySeries.map((d) => d.total));
  const firstName = profile.displayName.split(' ')[0] || profile.displayName;
  const rankTitle = getRankTitle(profile.level || 1);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#16191D] p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span className="font-mono font-semibold text-[#D4AF37]">{planConfig.name.toUpperCase()}</span>
            <span aria-hidden="true">·</span>
            <span>Carreira: {profile.targetCareer}</span>
            <span aria-hidden="true">·</span>
            <span>
              Nível {profile.level || 1} ({rankTitle})
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
            {getGreeting()}, {firstName}.
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Meta diária: {profile.dailyQuestionsCount || 0} de {profile.dailyGoal || 20} questões concluídas hoje ({dailyGoalProgress}%).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {effectivePlanId === 'free' && (
            <button
              type="button"
              onClick={onGoToPlans}
              className="min-h-[44px] rounded-lg border border-[#D4AF37]/50 bg-[#090A0B] px-4 py-2 text-xs font-semibold text-[#E5C76B] transition-colors hover:bg-[#1D2126] whitespace-nowrap shrink-0"
            >
              Desbloquear Plano PRO
            </button>
          )}
          <button
            type="button"
            onClick={() => onContinueStudying()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3D6B4B] whitespace-nowrap shrink-0"
          >
            Continuar estudando
            <ArrowRight className="h-4 w-4 text-[#D4AF37]" />
          </button>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Questões</span>
            <BookOpen className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {profile.questionsAnswered || 0}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Total respondidas</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Taxa de acertos</span>
            <Target className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {accuracyRate}%
          </p>
          <p className="mt-1 text-xs text-zinc-500">{profile.questionsCorrect || 0} acertos</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Horas estudadas</span>
            <Clock className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {(profile.hoursStudied || 0).toFixed(1)}h
          </p>
          <p className="mt-1 text-xs text-zinc-500">Registro acumulado</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#16191D] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Ofensiva</span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {profile.streakDays || 1} {profile.streakDays === 1 ? 'dia' : 'dias'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Dias consecutivos</p>
        </div>

        <div className="col-span-2 rounded-xl border border-white/10 bg-[#16191D] p-4 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Meta diária</span>
            <Award className="h-4 w-4 text-[#D4AF37]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
            {dailyGoalProgress}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#090A0B]">
            <div
              className="h-full rounded-full bg-[#3D6B4B] transition-all"
              style={{ width: `${dailyGoalProgress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Weekly Evolution Chart + Recent Simulados */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Evolução semanal</h2>
              <p className="text-xs text-zinc-400">
                Volume diário de questões resolvidas nos últimos 7 dias
              </p>
            </div>
            <span className="font-mono text-xs text-[#D4AF37] tabular-nums">
              {profile.weeklyXp || 0} XP na semana
            </span>
          </div>

          <div className="mt-6">
            <div className="grid h-44 grid-cols-7 items-end gap-3 border-b border-white/10 pb-3">
              {weeklySeries.map((day, idx) => {
                const heightPct = day.total > 0 ? Math.max(12, Math.round((day.total / maxDayTotal) * 100)) : 4;
                const isHovered = hoveredDay === idx;
                return (
                  <div
                    key={day.key}
                    onMouseEnter={() => setHoveredDay(idx)}
                    onMouseLeave={() => setHoveredDay(null)}
                    className="relative flex h-full flex-col items-center justify-end"
                  >
                    {isHovered && (
                      <div className="absolute -top-9 z-10 whitespace-nowrap rounded-md border border-white/15 bg-[#090A0B] px-2 py-1 font-mono text-[11px] text-white shadow-lg tabular-nums">
                        {day.total}q · {day.accuracy}%
                      </div>
                    )}
                    <div
                      className={`w-full max-w-[34px] rounded-t-md transition-all ${
                        day.total > 0
                          ? isHovered
                            ? 'bg-[#D4AF37]'
                            : 'bg-[#2E5339]'
                          : 'bg-white/10'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-3 text-center">
              {weeklySeries.map((day) => (
                <div key={day.key}>
                  <p className="text-xs font-medium text-zinc-400">{day.label}</p>
                  <p className="font-mono text-[11px] text-zinc-500 tabular-nums">{day.total}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Últimos simulados</h2>
            <button
              type="button"
              onClick={onGoToSimulados}
              className="text-xs font-semibold text-[#D4AF37] hover:underline"
            >
              Novo simulado
            </button>
          </div>

          {simulados.length === 0 ? (
            <div className="mt-6 rounded-xl border border-white/10 bg-[#111316] p-5 text-center">
              <p className="text-sm text-zinc-300">Você ainda não concluiu simulados.</p>
              <p className="mt-1 text-xs text-zinc-500">
                Inicie um simulado cronometrado de 10 a 100 questões para medir seu ritmo de prova.
              </p>
              <button
                type="button"
                onClick={onGoToSimulados}
                className="mt-4 min-h-[40px] rounded-lg bg-[#2E5339] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
              >
                Iniciar primeiro simulado
              </button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-white/10">
              {simulados.slice(0, 4).map((sim) => (
                <div key={sim.id} className="flex items-center justify-between py-3">
                  <div className="min-w-0 pr-3">
                    <p className="truncate text-sm font-medium text-white">{sim.title}</p>
                    <p className="text-xs text-zinc-400 tabular-nums">
                      {sim.correctCount}/{sim.totalQuestions} acertos · {Math.round(sim.durationSec / 60)} min
                    </p>
                  </div>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      sim.scorePercent >= 70
                        ? 'text-emerald-400'
                        : sim.scorePercent >= 50
                          ? 'text-[#D4AF37]'
                          : 'text-red-400'
                    }`}
                  >
                    {sim.scorePercent}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Announcements */}
      {announcements.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#111316] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
            <Megaphone className="h-4 w-4" />
            <span>Comunicados da Coordenação</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {announcements.slice(0, 4).map((ann) => (
              <div key={ann.id} className="rounded-xl border border-white/10 bg-[#16191D] p-4">
                <p className="text-sm font-semibold text-white">{ann.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{ann.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 12 Subjects Shortcuts */}
      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-white">Atalhos por Disciplina</h2>
          <span className="text-xs text-zinc-400">{subjects.length} matérias do edital policial</span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {subjects.map((subj) => {
            const locked = effectivePlanId === 'free' && !subj.freeTierAllowed;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => (locked ? onGoToPlans() : onContinueStudying(subj.id))}
                className="flex min-h-[76px] flex-col justify-between rounded-xl border border-white/10 bg-[#16191D] p-4 text-left transition-colors hover:border-[#3D6B4B]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-white">{subj.name}</span>
                  {locked && <Lock className="h-4 w-4 shrink-0 text-[#D4AF37]" />}
                </div>
                <span className="mt-2 text-xs text-zinc-400">
                  {locked ? 'Exclusivo PRO / PREMIUM' : 'Praticar questões'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
