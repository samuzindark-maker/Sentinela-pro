import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_PLAN_CONFIGS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_CHALLENGES,
  INITIAL_QUESTIONS,
  SUBJECTS_CATALOG,
} from '../data/policeCatalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Announcement,
  Challenge,
  ErrorBookItem,
  LeaderboardEntry,
  PlanConfig,
  PlanId,
  Question,
  QuestionAttempt,
  SimuladoRecord,
  StudyPlan,
  Subject,
  TargetCareer,
  UserProfile,
} from '../types/domain';

const PRIMARY_ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || 'raizabarbosa05@gmail.com').trim().toLowerCase();

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.min(100, Math.floor(xp / 250) + 1));
}

export function getRankTitle(level: number): string {
  if (level >= 25) return 'Comandante Geral';
  if (level >= 18) return 'Delegado Tático';
  if (level >= 12) return 'Inspetor Sênior';
  if (level >= 8) return 'Sargento Operacional';
  if (level >= 4) return 'Cabo Sentinela';
  return 'Recruta';
}

const inFlightEnsureProfile = new Map<string, Promise<UserProfile>>();

export function ensureUserProfile(
  firebaseUser: User,
  overrides?: { displayName?: string; targetCareer?: TargetCareer; dailyGoal?: number },
): Promise<UserProfile> {
  const existingPromise = inFlightEnsureProfile.get(firebaseUser.uid);
  if (existingPromise) {
    if (!overrides) return existingPromise;
    return existingPromise.then(async (profile) => {
      const patch: Partial<Pick<UserProfile, 'displayName' | 'targetCareer' | 'dailyGoal'>> = {};
      if (overrides.displayName?.trim() && overrides.displayName.trim() !== profile.displayName) {
        patch.displayName = overrides.displayName.trim().slice(0, 100);
      }
      if (overrides.targetCareer && overrides.targetCareer !== profile.targetCareer) {
        patch.targetCareer = overrides.targetCareer;
      }
      if (typeof overrides.dailyGoal === 'number' && overrides.dailyGoal !== profile.dailyGoal) {
        patch.dailyGoal = overrides.dailyGoal;
      }
      if (Object.keys(patch).length > 0) {
        await updateUserProfileFields(firebaseUser.uid, patch).catch(() => undefined);
        return { ...profile, ...patch };
      }
      return profile;
    });
  }

  const run = (async (): Promise<UserProfile> => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const path = `users/${firebaseUser.uid}`;
    try {
      const snap = await getDoc(userRef);
      const today = getTodayKey();
      const isPrimaryAdmin =
        firebaseUser.emailVerified &&
        (firebaseUser.email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;

      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        // Reset daily question counter if date changed
        if (data.dailyQuestionsDate !== today) {
          const updatePayload: Record<string, unknown> = {
            dailyQuestionsCount: 0,
            dailyQuestionsDate: today,
            updatedAt: serverTimestamp(),
          };
          await updateDoc(userRef, updatePayload);
          return { ...data, dailyQuestionsCount: 0, dailyQuestionsDate: today };
        }
        return data;
      }

      const displayName =
        overrides?.displayName?.trim() ||
        firebaseUser.displayName?.trim() ||
        firebaseUser.email?.split('@')[0] ||
        'Candidato';

      const newProfile: Record<string, unknown> = {
        uid: firebaseUser.uid,
        displayName: displayName.slice(0, 100),
        email: (firebaseUser.email || '').slice(0, 180),
        targetCareer: overrides?.targetCareer || 'PF',
        dailyGoal: overrides?.dailyGoal || 20,
        hoursStudied: 0,
        streakDays: 1,
        lastStudyDate: today,
        xp: 0,
        weeklyXp: 0,
        level: 1,
        questionsAnswered: 0,
        questionsCorrect: 0,
        dailyQuestionsCount: 0,
        dailyQuestionsDate: today,
        role: isPrimaryAdmin ? 'admin' : 'student',
        planId: 'free',
        lgpdAccepted: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (firebaseUser.photoURL) {
        newProfile.photoURL = firebaseUser.photoURL.slice(0, 500);
      }

      await setDoc(userRef, newProfile);
      await syncLeaderboardEntry({
        uid: firebaseUser.uid,
        displayName: String(newProfile.displayName),
        targetCareer: String(newProfile.targetCareer),
        xp: 0,
        weeklyXp: 0,
        level: 1,
        streakDays: 1,
        accuracyRate: 0,
      }).catch(() => undefined);
      return {
        ...(newProfile as unknown as UserProfile),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      inFlightEnsureProfile.delete(firebaseUser.uid);
    }
  })();

  if (!overrides) {
    inFlightEnsureProfile.set(firebaseUser.uid, run);
  }
  return run;
}

export async function updateUserProfileFields(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'targetCareer' | 'dailyGoal' | 'hoursStudied'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(patch),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncLeaderboardEntry(entry: Omit<LeaderboardEntry, 'updatedAt'>): Promise<void> {
  const path = `leaderboard/${entry.uid}`;
  try {
    await setDoc(doc(db, 'leaderboard', entry.uid), {
      uid: entry.uid,
      displayName: entry.displayName.slice(0, 100),
      targetCareer: entry.targetCareer.slice(0, 40),
      xp: entry.xp,
      weeklyXp: entry.weeklyXp,
      level: entry.level,
      streakDays: entry.streakDays,
      accuracyRate: entry.accuracyRate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboard(maxItems = 30): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q = query(collection(db, path), orderBy('weeklyXp', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSubjects(): Promise<Subject[]> {
  const path = 'subjects';
  try {
    const q = query(collection(db, path), orderBy('order', 'asc'), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) {
      return SUBJECTS_CATALOG;
    }
    return snap.docs.map((d) => d.data() as Subject);
  } catch {
    return SUBJECTS_CATALOG;
  }
}

export async function fetchQuestionsCatalog(): Promise<{ questions: Question[]; fromFirestore: boolean }> {
  const path = 'questions';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    if (snap.empty) {
      return { questions: INITIAL_QUESTIONS, fromFirestore: false };
    }
    return {
      questions: snap.docs.map((d) => d.data() as Question).filter((item) => item.active !== false),
      fromFirestore: true,
    };
  } catch {
    return { questions: INITIAL_QUESTIONS, fromFirestore: false };
  }
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  const path = 'announcements';
  try {
    const q = query(collection(db, path), orderBy('publishedAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    if (snap.empty) return INITIAL_ANNOUNCEMENTS;
    return snap.docs.map((d) => d.data() as Announcement).filter((a) => a.active);
  } catch {
    return INITIAL_ANNOUNCEMENTS;
  }
}

export async function fetchChallenges(): Promise<Challenge[]> {
  const path = 'challenges';
  try {
    const q = query(collection(db, path), limit(20));
    const snap = await getDocs(q);
    if (snap.empty) return INITIAL_CHALLENGES;
    return snap.docs.map((d) => d.data() as Challenge).filter((c) => c.active);
  } catch {
    return INITIAL_CHALLENGES;
  }
}

export async function recordQuestionAttempt(params: {
  profile: UserProfile;
  question: Question;
  selectedIndex: number;
  timeSpentSec?: number;
}): Promise<{ updatedProfile: UserProfile; isCorrect: boolean }> {
  const { profile, question, selectedIndex, timeSpentSec = 45 } = params;
  const uid = profile.uid;
  const isCorrect = selectedIndex === question.correctIndex;
  const today = getTodayKey();

  const prevDate = profile.lastStudyDate;
  let nextStreak = profile.streakDays || 1;
  if (prevDate && prevDate !== today) {
    const diffDays = Math.round(
      (new Date(today).getTime() - new Date(prevDate).getTime()) / (1000 * 60 * 60 * 24),
    );
    nextStreak = diffDays === 1 ? nextStreak + 1 : 1;
  }

  const xpGain = isCorrect ? 25 : 8;
  const nextXp = (profile.xp || 0) + xpGain;
  const nextWeeklyXp = (profile.weeklyXp || 0) + xpGain;
  const nextLevel = computeLevelFromXp(nextXp);
  const nextAnswered = (profile.questionsAnswered || 0) + 1;
  const nextCorrect = (profile.questionsCorrect || 0) + (isCorrect ? 1 : 0);
  const nextDailyCount =
    profile.dailyQuestionsDate === today ? (profile.dailyQuestionsCount || 0) + 1 : 1;
  const nextHours = Number(((profile.hoursStudied || 0) + Math.max(30, timeSpentSec) / 3600).toFixed(2));

  const attemptId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const attemptPath = `users/${uid}/attempts/${attemptId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'attempts', attemptId), {
      id: attemptId,
      uid,
      questionId: question.id,
      subjectId: question.subjectId,
      selectedIndex,
      isCorrect,
      timeSpentSec,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, attemptPath);
  }

  // Automatic Error Notebook
  const errorPath = `users/${uid}/errorBook/${question.id}`;
  const errorRef = doc(db, 'users', uid, 'errorBook', question.id);
  try {
    const errSnap = await getDoc(errorRef);
    if (!isCorrect) {
      if (errSnap.exists()) {
        const cur = errSnap.data() as ErrorBookItem;
        await updateDoc(errorRef, {
          errorCount: (cur.errorCount || 1) + 1,
          lastSelectedIndex: selectedIndex,
          mastered: false,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(errorRef, {
          uid,
          questionId: question.id,
          subjectId: question.subjectId,
          subjectName: question.subjectName,
          topic: question.topic,
          errorCount: 1,
          lastSelectedIndex: selectedIndex,
          mastered: false,
          updatedAt: serverTimestamp(),
        });
      }
    } else if (errSnap.exists()) {
      await updateDoc(errorRef, {
        mastered: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, errorPath);
  }

  // Update User Profile stats
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      xp: nextXp,
      weeklyXp: nextWeeklyXp,
      level: nextLevel,
      streakDays: nextStreak,
      lastStudyDate: today,
      questionsAnswered: nextAnswered,
      questionsCorrect: nextCorrect,
      dailyQuestionsCount: nextDailyCount,
      dailyQuestionsDate: today,
      hoursStudied: nextHours,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const accuracyRate = nextAnswered > 0 ? Math.round((nextCorrect / nextAnswered) * 100) : 0;
  await syncLeaderboardEntry({
    uid,
    displayName: profile.displayName,
    targetCareer: profile.targetCareer,
    xp: nextXp,
    weeklyXp: nextWeeklyXp,
    level: nextLevel,
    streakDays: nextStreak,
    accuracyRate,
  });

  return {
    isCorrect,
    updatedProfile: {
      ...profile,
      xp: nextXp,
      weeklyXp: nextWeeklyXp,
      level: nextLevel,
      streakDays: nextStreak,
      lastStudyDate: today,
      questionsAnswered: nextAnswered,
      questionsCorrect: nextCorrect,
      dailyQuestionsCount: nextDailyCount,
      dailyQuestionsDate: today,
      hoursStudied: nextHours,
    },
  };
}

export async function fetchUserAttempts(uid: string): Promise<QuestionAttempt[]> {
  const path = `users/${uid}/attempts`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as QuestionAttempt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchErrorBook(uid: string): Promise<ErrorBookItem[]> {
  const path = `users/${uid}/errorBook`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ErrorBookItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFavorites(uid: string): Promise<string[]> {
  const path = `users/${uid}/favorites`;
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleFavoriteQuestion(uid: string, question: Question, isCurrentlyFavorite: boolean): Promise<boolean> {
  const path = `users/${uid}/favorites/${question.id}`;
  const ref = doc(db, 'users', uid, 'favorites', question.id);
  try {
    if (isCurrentlyFavorite) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, {
      uid,
      questionId: question.id,
      subjectId: question.subjectId,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createSimuladoInFirestore(simulado: Omit<SimuladoRecord, 'startedAt'>): Promise<void> {
  const path = `users/${simulado.uid}/simulados/${simulado.id}`;
  try {
    await setDoc(doc(db, 'users', simulado.uid, 'simulados', simulado.id), {
      ...stripUndefined(simulado),
      startedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function finalizeSimuladoInFirestore(params: {
  profile: UserProfile;
  simuladoId: string;
  answers: Record<string, number>;
  markedReview: string[];
  durationSec: number;
  correctCount: number;
  scorePercent: number;
  totalQuestions: number;
}): Promise<UserProfile> {
  const { profile, simuladoId, answers, markedReview, durationSec, correctCount, scorePercent, totalQuestions } = params;
  const uid = profile.uid;
  const path = `users/${uid}/simulados/${simuladoId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'simulados', simuladoId), {
      answers,
      markedReview,
      durationSec,
      correctCount,
      scorePercent,
      status: 'completed',
      completedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const xpBonus = 50 + correctCount * 15;
  const nextXp = (profile.xp || 0) + xpBonus;
  const nextWeeklyXp = (profile.weeklyXp || 0) + xpBonus;
  const nextLevel = computeLevelFromXp(nextXp);
  const nextAnswered = (profile.questionsAnswered || 0) + totalQuestions;
  const nextCorrect = (profile.questionsCorrect || 0) + correctCount;
  const nextHours = Number(((profile.hoursStudied || 0) + durationSec / 3600).toFixed(2));
  const today = getTodayKey();

  try {
    await updateDoc(doc(db, 'users', uid), {
      xp: nextXp,
      weeklyXp: nextWeeklyXp,
      level: nextLevel,
      questionsAnswered: nextAnswered,
      questionsCorrect: nextCorrect,
      hoursStudied: nextHours,
      lastStudyDate: today,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  await syncLeaderboardEntry({
    uid,
    displayName: profile.displayName,
    targetCareer: profile.targetCareer,
    xp: nextXp,
    weeklyXp: nextWeeklyXp,
    level: nextLevel,
    streakDays: profile.streakDays || 1,
    accuracyRate: nextAnswered > 0 ? Math.round((nextCorrect / nextAnswered) * 100) : 0,
  });

  return {
    ...profile,
    xp: nextXp,
    weeklyXp: nextWeeklyXp,
    level: nextLevel,
    questionsAnswered: nextAnswered,
    questionsCorrect: nextCorrect,
    hoursStudied: nextHours,
    lastStudyDate: today,
  };
}

export async function fetchUserSimulados(uid: string): Promise<SimuladoRecord[]> {
  const path = `users/${uid}/simulados`;
  try {
    const q = query(collection(db, path), orderBy('startedAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SimuladoRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStudyPlan(uid: string): Promise<StudyPlan | null> {
  const path = `users/${uid}/studyPlans/current`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'studyPlans', 'current'));
    return snap.exists() ? (snap.data() as StudyPlan) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStudyPlan(plan: Omit<StudyPlan, 'updatedAt'>): Promise<void> {
  const path = `users/${plan.uid}/studyPlans/current`;
  try {
    await setDoc(doc(db, 'users', plan.uid, 'studyPlans', 'current'), {
      ...stripUndefined(plan),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Admin Firestore Operations
export async function adminSeedCatalogToFirestore(adminUid: string): Promise<{ seededCount: number }> {
  const batch1 = writeBatch(db);
  for (const subj of SUBJECTS_CATALOG) {
    batch1.set(doc(db, 'subjects', subj.id), {
      ...subj,
      updatedAt: serverTimestamp(),
    });
  }
  for (const planId of ['free', 'pro', 'premium'] as PlanId[]) {
    batch1.set(doc(db, 'planConfigs', planId), {
      ...DEFAULT_PLAN_CONFIGS[planId],
      updatedAt: serverTimestamp(),
    });
  }
  for (const ann of INITIAL_ANNOUNCEMENTS) {
    batch1.set(doc(db, 'announcements', ann.id), {
      ...ann,
      authorId: adminUid,
      publishedAt: serverTimestamp(),
    });
  }
  for (const ch of INITIAL_CHALLENGES) {
    batch1.set(doc(db, 'challenges', ch.id), ch);
  }
  await batch1.commit();

  // Seed 60 questions in batches
  const batch2 = writeBatch(db);
  for (const q of INITIAL_QUESTIONS) {
    batch2.set(doc(db, 'questions', q.id), {
      ...q,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch2.commit();
  return { seededCount: INITIAL_QUESTIONS.length + SUBJECTS_CATALOG.length };
}

export async function adminUpsertQuestion(question: Question): Promise<void> {
  const path = `questions/${question.id}`;
  try {
    const clean: Record<string, unknown> = {
      id: question.id,
      subjectId: question.subjectId,
      subjectName: question.subjectName,
      topic: question.topic,
      statement: question.statement,
      options: question.options,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      difficulty: question.difficulty,
      banca: question.banca,
      isOriginal: question.isOriginal,
      sourceLabel: question.sourceLabel,
      active: question.active,
      updatedAt: serverTimestamp(),
    };
    if (question.year) clean.year = question.year;
    if (question.examName) clean.examName = question.examName;
    await setDoc(doc(db, 'questions', question.id), clean, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeleteQuestion(questionId: string): Promise<void> {
  const path = `questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'questions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpsertSubject(subject: Subject): Promise<void> {
  const path = `subjects/${subject.id}`;
  try {
    await setDoc(doc(db, 'subjects', subject.id), {
      ...subject,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminCreateAnnouncement(ann: Omit<Announcement, 'publishedAt'>): Promise<void> {
  const path = `announcements/${ann.id}`;
  try {
    await setDoc(doc(db, 'announcements', ann.id), {
      ...ann,
      publishedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpsertPlanConfigInFirestore(plan: PlanConfig): Promise<void> {
  const path = `planConfigs/${plan.id}`;
  try {
    await setDoc(doc(db, 'planConfigs', plan.id), {
      ...plan,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminFetchUsersList(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserRoleOrPlan(uid: string, patch: { role?: 'student' | 'admin'; planId?: PlanId }): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function exportLgpdData(uid: string): Promise<Record<string, unknown>> {
  const [userSnap, attempts, errorBook, simulados, studyPlan] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    fetchUserAttempts(uid),
    fetchErrorBook(uid),
    fetchUserSimulados(uid),
    fetchStudyPlan(uid),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    platform: 'SENTINELA PRO',
    profile: userSnap.exists() ? userSnap.data() : null,
    attempts,
    errorBook,
    simulados,
    studyPlan,
  };
}

export async function deleteAccountData(uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid));
  batch.delete(doc(db, 'leaderboard', uid));
  await batch.commit();
}
