/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  ClipboardCheck,
  Compass,
  Home,
  Loader2,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthModal } from './components/AuthModal';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { PlansAndProfileView } from './components/PlansAndProfileView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { QuestionsView } from './components/QuestionsView';
import { ShieldLogo } from './components/ShieldLogo';
import { SimuladosView } from './components/SimuladosView';
import { StudiesHubView } from './components/StudiesHubView';
import { ToastProvider, useToast } from './components/ToastContext';
import {
  DEFAULT_PLAN_CONFIGS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_CHALLENGES,
  INITIAL_QUESTIONS,
  SUBJECTS_CATALOG,
} from './data/policeCatalog';
import { auth } from './lib/firebase';
import {
  fetchMySubscription,
  fetchPublicPlans,
  verifyPaymentOnServer,
} from './services/apiClient';
import {
  adminSeedCatalogToFirestore,
  ensureUserProfile,
  fetchAnnouncements,
  fetchChallenges,
  fetchErrorBook,
  fetchFavorites,
  fetchLeaderboard,
  fetchQuestionsCatalog,
  fetchStudyPlan,
  fetchSubjects,
  fetchUserAttempts,
  fetchUserSimulados,
} from './services/firestoreService';
import type {
  Announcement,
  Challenge,
  ErrorBookItem,
  LeaderboardEntry,
  PlanConfig,
  PlanId,
  Question,
  QuestionAttempt,
  ServerPaymentRecord,
  ServerSubscription,
  SimuladoRecord,
  StudyPlan,
  Subject,
  UserProfile,
} from './types/domain';

type AppTab = 'inicio' | 'questoes' | 'simulados' | 'estudos' | 'perfil';

const DEFAULT_PLANS_ARRAY: PlanConfig[] = [
  DEFAULT_PLAN_CONFIGS.free,
  DEFAULT_PLAN_CONFIGS.pro,
  DEFAULT_PLAN_CONFIGS.premium,
];

function createFallbackSubscription(uid: string, email: string, displayName: string): ServerSubscription {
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

const SentinelaWorkspace: React.FC = () => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('inicio');
  const [showAdmin, setShowAdmin] = useState(false);
  const [questionSubjectFilter, setQuestionSubjectFilter] = useState<string>('all');
  const [questionStatusFilter, setQuestionStatusFilter] = useState<'all' | 'unanswered' | 'wrong' | 'correct'>('all');
  const [studiesSubTab, setStudiesSubTab] = useState<'erros' | 'edital' | 'cronograma' | 'ia' | 'ranking'>('erros');

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0);
  const [plans, setPlans] = useState<PlanConfig[]>(DEFAULT_PLANS_ARRAY);
  const [mercadoPagoConfigured, setMercadoPagoConfigured] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<ServerSubscription | null>(null);
  const [payments, setPayments] = useState<ServerPaymentRecord[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [aiUsedToday, setAiUsedToday] = useState(0);

  const [subjects, setSubjects] = useState<Subject[]>(SUBJECTS_CATALOG);
  const [questions, setQuestions] = useState<Question[]>(INITIAL_QUESTIONS);
  const [attempts, setAttempts] = useState<QuestionAttempt[]>([]);
  const [errorBook, setErrorBook] = useState<ErrorBookItem[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [simulados, setSimulados] = useState<SimuladoRecord[]>([]);
  const [studyPlan, setStudyPlan] = useState<StudyPlan | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>(INITIAL_ANNOUNCEMENTS);
  const [challenges, setChallenges] = useState<Challenge[]>(INITIAL_CHALLENGES);

  const { showToast } = useToast();

  // Load public plan pricing/limits on startup
  const refreshPublicPlans = useCallback(async () => {
    try {
      const res = await fetchPublicPlans();
      if (Array.isArray(res.plans) && res.plans.length === 3) {
        setPlans(res.plans);
      }
      setMercadoPagoConfigured(Boolean(res.mercadoPagoConfigured));
    } catch {
      // Keep defaults if offline
    }
  }, []);

  useEffect(() => {
    void refreshPublicPlans();
  }, [refreshPublicPlans]);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setSubscription(null);
        setPayments([]);
        setIsAdmin(false);
        setShowAdmin(false);
        setAttempts([]);
        setErrorBook([]);
        setFavoriteIds([]);
        setSimulados([]);
        setStudyPlan(null);
      }
    });
    return () => unsub();
  }, []);

  const refreshSubscription = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const res = await fetchMySubscription();
      setSubscription(res.subscription);
      setPayments(res.payments || []);
      setAiUsedToday(res.aiUsedToday || 0);
      setIsAdmin(Boolean(res.isAdmin));
      setMercadoPagoConfigured(Boolean(res.mercadoPagoConfigured));
      await refreshPublicPlans();
    } catch {
      // Non-fatal if offline or server unreachable temporarily
    }
  }, [refreshPublicPlans]);

  const refreshStudyData = useCallback(async (uid: string) => {
    const [
      subjList,
      qCatalog,
      attList,
      errList,
      favList,
      simList,
      planDoc,
      lbList,
      annList,
      chList,
    ] = await Promise.all([
      fetchSubjects(),
      fetchQuestionsCatalog(),
      fetchUserAttempts(uid).catch(() => [] as QuestionAttempt[]),
      fetchErrorBook(uid).catch(() => [] as ErrorBookItem[]),
      fetchFavorites(uid).catch(() => [] as string[]),
      fetchUserSimulados(uid).catch(() => [] as SimuladoRecord[]),
      fetchStudyPlan(uid).catch(() => null),
      fetchLeaderboard(30).catch(() => [] as LeaderboardEntry[]),
      fetchAnnouncements(),
      fetchChallenges(),
    ]);

    setSubjects(subjList);
    setQuestions(qCatalog.questions);
    setAttempts(attList);
    setErrorBook(errList);
    setFavoriteIds(favList);
    setSimulados(simList);
    setStudyPlan(planDoc);
    setLeaderboard(lbList);
    setAnnouncements(annList);
    setChallenges(chList);
    return qCatalog.fromFirestore;
  }, []);

  // Load workspace data strictly after auth is ready & user is authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let cancelled = false;

    const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
      Promise.race([
        promise,
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`Tempo esgotado em ${label}.`)), ms),
        ),
      ]);

    const bootstrapUser = async () => {
      setLoadingWorkspace(true);
      setWorkspaceError(null);
      try {
        const [ensuredProfile, subResponse] = await Promise.all([
          withTimeout(ensureUserProfile(firebaseUser), 12000, 'sincronização do perfil'),
          withTimeout(fetchMySubscription().catch(() => null), 8000, 'assinatura').catch(() => null),
        ]);
        if (cancelled) return;

        setProfile(ensuredProfile);
        const userIsAdmin = subResponse
          ? Boolean(subResponse.isAdmin)
          : ensuredProfile.role === 'admin' && firebaseUser.emailVerified;

        if (subResponse) {
          setSubscription(subResponse.subscription);
          setPayments(subResponse.payments || []);
          setAiUsedToday(subResponse.aiUsedToday || 0);
          setIsAdmin(userIsAdmin);
          setMercadoPagoConfigured(Boolean(subResponse.mercadoPagoConfigured));
        } else {
          setSubscription(
            createFallbackSubscription(
              firebaseUser.uid,
              firebaseUser.email || '',
              ensuredProfile.displayName,
            ),
          );
          setIsAdmin(userIsAdmin);
        }

        const alreadySeeded = await withTimeout(
          refreshStudyData(firebaseUser.uid),
          12000,
          'carregamento do catálogo',
        ).catch(() => true);

        if (userIsAdmin && !alreadySeeded && !cancelled) {
          try {
            await withTimeout(adminSeedCatalogToFirestore(firebaseUser.uid), 12000, 'seed');
            await refreshStudyData(firebaseUser.uid).catch(() => true);
          } catch {
            // Admin can also trigger manual seed inside Painel Administrativo
          }
        }

        // Handle Mercado Pago return query params if returning from Checkout Pro / Preapproval
        const params = new URLSearchParams(window.location.search);
        const payStatus = params.get('pagamento');
        const mpPaymentId = params.get('payment_id') || params.get('collection_id');
        const mpPreapprovalId = params.get('preapproval_id');

        if (payStatus) {
          setActiveTab('perfil');
          if (mpPaymentId || mpPreapprovalId) {
            try {
              const verified = await verifyPaymentOnServer({
                mpPaymentId: mpPaymentId || undefined,
                mpPreapprovalId: mpPreapprovalId || undefined,
              });
              setSubscription(verified.subscription);
              if (verified.verified) {
                showToast('Pagamento confirmado no Mercado Pago! Plano liberado.', 'success');
              } else {
                showToast(
                  `Retorno do Mercado Pago (${verified.status}). Caso tenha pago via Pix/boleto, aguarde a confirmação.`,
                  'info',
                );
              }
            } catch {
              showToast('Verifique o status do seu pagamento no histórico abaixo.', 'info');
            }
          } else if (payStatus === 'falha') {
            showToast('O pagamento não foi concluído no Mercado Pago.', 'error');
          } else {
            showToast('Retorno do checkout registrado. Validando status no servidor.', 'info');
            await refreshSubscription();
          }
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Erro ao carregar sua área de preparação.';
          setWorkspaceError(msg);
          showToast(msg, 'error');
        }
      } finally {
        if (!cancelled) {
          setLoadingWorkspace(false);
        }
      }
    };

    void bootstrapUser();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, bootstrapAttempt, refreshStudyData, refreshSubscription, showToast]);

  const effectivePlanId: PlanId = useMemo(() => {
    if (subscription) return subscription.planId;
    return profile?.planId || 'free';
  }, [subscription, profile]);

  const activePlanConfig: PlanConfig = useMemo(() => {
    return plans.find((p) => p.id === effectivePlanId) || DEFAULT_PLAN_CONFIGS[effectivePlanId];
  }, [plans, effectivePlanId]);

  const handleRefreshAll = useCallback(async () => {
    await refreshPublicPlans();
    await refreshSubscription();
    if (firebaseUser) {
      await refreshStudyData(firebaseUser.uid);
    }
  }, [firebaseUser, refreshPublicPlans, refreshStudyData, refreshSubscription]);

  const handleContinueStudying = (
    subjectId?: string,
    statusFilter: 'all' | 'unanswered' | 'wrong' | 'correct' = 'all',
  ) => {
    setQuestionSubjectFilter(subjectId || 'all');
    setQuestionStatusFilter(statusFilter);
    setShowAdmin(false);
    setActiveTab('questoes');
  };

  const handleOpenStudiesTab = (tab: 'erros' | 'edital' | 'cronograma' | 'ia' | 'ranking') => {
    setStudiesSubTab(tab);
    setShowAdmin(false);
    setActiveTab('estudos');
  };

  // Auth loading splash
  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090A0B] text-[#F2F4F3]">
        <ShieldLogo size="lg" />
        <p className="mt-4 font-display text-lg font-bold tracking-wide text-white">SENTINELA PRO</p>
        <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
          <span>Inicializando ambiente seguro...</span>
        </div>
      </div>
    );
  }

  // Unauthenticated Landing Page
  if (!firebaseUser) {
    return (
      <>
        <LandingPage plans={plans} onOpenAuth={(mode) => setAuthModalMode(mode)} />
        {authModalMode && (
          <AuthModal initialMode={authModalMode} onClose={() => setAuthModalMode(null)} />
        )}
        <OfflineIndicator />
      </>
    );
  }

  // Loading or error state for authenticated profile
  if (loadingWorkspace || !profile) {
    if (!loadingWorkspace && workspaceError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#090A0B] p-6 text-[#F2F4F3]">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#16191D] p-6 text-center">
            <ShieldLogo size="lg" />
            <h2 className="mt-4 font-display text-lg font-bold text-white">
              Não foi possível sincronizar seu perfil
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              {workspaceError.startsWith('{')
                ? 'Erro de permissão ou conexão com o Firebase Firestore. Verifique sua internet ou tente entrar novamente.'
                : workspaceError}
            </p>
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => setBootstrapAttempt((n) => n + 1)}
                className="min-h-[44px] flex-1 rounded-lg bg-[#2E5339] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="min-h-[44px] flex-1 rounded-lg border border-white/15 bg-[#090A0B] px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
              >
                Sair da conta
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090A0B] text-[#F2F4F3]">
        <ShieldLogo size="lg" />
        <p className="mt-4 font-display text-lg font-bold text-white">SENTINELA PRO</p>
        <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
          <span>Sincronizando perfil, banco de questões e métricas...</span>
        </div>
      </div>
    );
  }

  const effectiveSub =
    subscription || createFallbackSubscription(profile.uid, profile.email, profile.displayName);

  const navItems: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'inicio', label: 'Início', icon: Home },
    { id: 'questoes', label: 'Questões', icon: BookOpen },
    { id: 'simulados', label: 'Simulados', icon: ClipboardCheck },
    { id: 'estudos', label: 'Estudos', icon: Compass },
    { id: 'perfil', label: 'Perfil', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#090A0B] text-[#F2F4F3] lg:flex">
      {/* Desktop Left Tactical Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-white/10 lg:bg-[#111316] lg:p-5">
        <div>
          <div className="flex items-center gap-2.5 px-1">
            <ShieldLogo size="sm" />
            <div>
              <p className="font-display text-base font-bold tracking-tight text-white">SENTINELA PRO</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#D4AF37]">
                {activePlanConfig.name}
              </p>
            </div>
          </div>

          <nav className="mt-8 space-y-1.5" aria-label="Navegação principal">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = !showAdmin && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShowAdmin(false);
                    setActiveTab(item.id);
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#2E5339] text-white'
                      : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#D4AF37]' : ''}`} />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAdmin(true)}
                className={`mt-3 flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  showAdmin
                    ? 'border-[#D4AF37] bg-[#292210] text-[#E5C76B]'
                    : 'border-[#D4AF37]/30 bg-[#16191D] text-[#D4AF37] hover:bg-[#292210]/60'
                }`}
              >
                <Shield className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Painel Admin</span>
              </button>
            )}
          </nav>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="rounded-xl border border-white/10 bg-[#16191D] p-3.5">
            <p className="truncate text-xs font-semibold text-white">{profile.displayName}</p>
            <p className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
              {profile.targetCareer} · {profile.xp || 0} XP · Nv. {profile.level || 1}
            </p>
            {effectivePlanId === 'free' && (
              <button
                type="button"
                onClick={() => {
                  setShowAdmin(false);
                  setActiveTab('perfil');
                }}
                className="mt-2.5 w-full min-h-[34px] rounded-lg bg-[#D4AF37] text-[11px] font-bold text-[#090A0B] hover:bg-[#E5C76B]"
              >
                Assinar PRO / PREMIUM
              </button>
            )}
          </div>
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-[#090A0B]/95 px-4 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2">
          <ShieldLogo size="sm" />
          <span className="font-display text-sm font-bold tracking-tight text-white">SENTINELA PRO</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase text-[#D4AF37]">
            {effectivePlanId}
          </span>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdmin((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#16191D] text-[#D4AF37]"
              aria-label="Painel Administrativo"
            >
              <Shield className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:py-8">
        {showAdmin && isAdmin ? (
          <AdminPanelView
            adminUid={profile.uid}
            subjects={subjects}
            questions={questions}
            announcements={announcements}
            plans={plans}
            onRefreshAll={handleRefreshAll}
            onClose={() => setShowAdmin(false)}
          />
        ) : (
          <>
            {activeTab === 'inicio' && (
              <DashboardView
                profile={profile}
                effectivePlanId={effectivePlanId}
                planConfig={activePlanConfig}
                subjects={subjects}
                attempts={attempts}
                errorBook={errorBook}
                simulados={simulados}
                announcements={announcements}
                onContinueStudying={handleContinueStudying}
                onGoToSimulados={() => setActiveTab('simulados')}
                onGoToErrorBook={() => handleOpenStudiesTab('erros')}
                onGoToEdital={() => handleOpenStudiesTab('edital')}
                onGoToPlans={() => setActiveTab('perfil')}
              />
            )}

            {activeTab === 'questoes' && (
              <QuestionsView
                profile={profile}
                effectivePlanId={effectivePlanId}
                planConfig={activePlanConfig}
                subjects={subjects}
                questions={questions}
                attempts={attempts}
                errorBook={errorBook}
                favoriteIds={favoriteIds}
                initialSubjectFilter={questionSubjectFilter}
                initialStatusFilter={questionStatusFilter}
                onProfileUpdated={setProfile}
                onFavoritesChanged={setFavoriteIds}
                onAttemptRecorded={() => void refreshStudyData(profile.uid)}
                onAiUsedUpdated={setAiUsedToday}
                onGoToErrorBook={() => handleOpenStudiesTab('erros')}
                onGoToPlans={() => setActiveTab('perfil')}
              />
            )}

            {activeTab === 'simulados' && (
              <SimuladosView
                profile={profile}
                effectivePlanId={effectivePlanId}
                planConfig={activePlanConfig}
                subjects={subjects}
                questions={questions}
                simulados={simulados}
                onProfileUpdated={setProfile}
                onSimuladosChanged={() => void refreshStudyData(profile.uid)}
                onGoToPlans={() => setActiveTab('perfil')}
              />
            )}

            {activeTab === 'estudos' && (
              <StudiesHubView
                profile={profile}
                effectivePlanId={effectivePlanId}
                planConfig={activePlanConfig}
                subjects={subjects}
                questions={questions}
                errorBook={errorBook}
                studyPlan={studyPlan}
                leaderboard={leaderboard}
                challenges={challenges}
                aiUsedToday={aiUsedToday}
                activeSubTab={studiesSubTab}
                onSubTabChange={setStudiesSubTab}
                onPracticeSubject={(subjectId) => handleContinueStudying(subjectId, 'all')}
                onAiUsedUpdated={setAiUsedToday}
                onProfileUpdated={setProfile}
                onDataRefresh={() => void refreshStudyData(profile.uid)}
                onGoToPlans={() => setActiveTab('perfil')}
              />
            )}

            {activeTab === 'perfil' && (
              <PlansAndProfileView
                profile={profile}
                subscription={effectiveSub}
                plans={plans}
                payments={payments}
                mercadoPagoConfigured={mercadoPagoConfigured}
                isAdmin={isAdmin}
                onProfileUpdated={setProfile}
                onSubscriptionRefresh={refreshSubscription}
                onOpenAdmin={() => setShowAdmin(true)}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 border-t border-white/10 bg-[#111316]/95 backdrop-blur-md lg:hidden pb-safe"
        aria-label="Navegação inferior"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = !showAdmin && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setShowAdmin(false);
                setActiveTab(item.id);
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#D4AF37]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <SentinelaWorkspace />
      </ToastProvider>
    </ErrorBoundary>
  );
}
