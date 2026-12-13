export type PlanId = 'free' | 'pro' | 'premium';
export type UserRole = 'student' | 'admin';
export type TargetCareer = 'PM' | 'PC' | 'PF' | 'PRF' | 'Polícia Penal' | 'Outros';
export type DifficultyLevel = 'Fácil' | 'Médio' | 'Difícil';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  targetCareer: TargetCareer;
  dailyGoal: number;
  hoursStudied: number;
  streakDays: number;
  lastStudyDate: string;
  xp: number;
  weeklyXp: number;
  level: number;
  questionsAnswered: number;
  questionsCorrect: number;
  dailyQuestionsCount: number;
  dailyQuestionsDate: string;
  role: UserRole;
  planId: PlanId;
  lgpdAccepted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  targetCareer: string;
  xp: number;
  weeklyXp: number;
  level: number;
  streakDays: number;
  accuracyRate: number;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  name: string;
  slug: string;
  description: string;
  freeTierAllowed: boolean;
  order: number;
}

export interface Question {
  id: string;
  subjectId: string;
  subjectName: string;
  topic: string;
  statement: string;
  options: [string, string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: DifficultyLevel;
  banca: string;
  year?: number;
  examName?: string;
  isOriginal: boolean;
  sourceLabel: string;
  active: boolean;
}

export interface QuestionAttempt {
  id?: string;
  uid: string;
  questionId: string;
  subjectId: string;
  selectedIndex: number;
  isCorrect: boolean;
  timeSpentSec: number;
  createdAt?: unknown;
}

export interface ErrorBookItem {
  uid: string;
  questionId: string;
  subjectId: string;
  subjectName: string;
  topic: string;
  errorCount: number;
  lastSelectedIndex: number;
  mastered: boolean;
  updatedAt?: unknown;
}

export interface SimuladoRecord {
  id: string;
  uid: string;
  title: string;
  mode: '10' | '20' | '50' | '100' | 'custom';
  subjectIds?: string[];
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  durationSec: number;
  timeLimitSec: number;
  status: 'in_progress' | 'completed';
  questionIds: string[];
  answers: Record<string, number>;
  markedReview: string[];
  startedAt?: unknown;
  completedAt?: unknown;
}

export interface StudyTask {
  id: string;
  dayLabel: string;
  subjectId: string;
  subjectName: string;
  topic: string;
  durationMin: number;
  taskType: 'questoes' | 'teoria' | 'revisao' | 'simulado';
  completed: boolean;
}

export interface StudyPlan {
  uid: string;
  targetCareer: TargetCareer;
  dailyHours: number;
  prioritySubjects: string[];
  tasks: StudyTask[];
  aiSummary?: string;
  updatedAt?: unknown;
}

export interface PlanConfig {
  id: PlanId;
  name: string;
  priceBrl: number;
  dailyQuestionLimit: number; // -1 = ilimitado
  weeklySimuladoLimit: number; // -1 = ilimitado
  aiDailyLimit: number;
  features: string[];
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  priority: 'info' | 'important' | 'urgent';
  active: boolean;
  authorId: string;
  publishedAt?: unknown;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  targetCount: number;
  xpReward: number;
  metricType: 'questions' | 'simulados' | 'streak' | 'errors_mastered';
  active: boolean;
}

export interface ServerSubscription {
  uid: string;
  email: string;
  displayName: string;
  planId: PlanId;
  status: 'active' | 'pending' | 'cancelled' | 'expired';
  gateway: 'mercadopago' | 'free';
  preapprovalId?: string;
  lastPaymentId?: string;
  paymentMethod?: 'pix' | 'card' | 'checkout_pro';
  autoRenew: boolean;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  updatedAt: string;
}

export interface ServerPaymentRecord {
  id: string;
  uid: string;
  email: string;
  planId: PlanId;
  amountBrl: number;
  method: 'pix' | 'card' | 'checkout_pro';
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'refunded';
  mpPaymentId?: string;
  mpPreferenceId?: string;
  mpPreapprovalId?: string;
  pixQrCode?: string;
  pixQrCodeBase64?: string;
  checkoutUrl?: string;
  createdAt: string;
  verifiedAt?: string;
}
