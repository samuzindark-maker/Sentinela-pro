import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { Loader2, Mail, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { ensureUserProfile } from '../services/firestoreService';
import type { TargetCareer } from '../types/domain';
import { ShieldLogo } from './ShieldLogo';
import { useToast } from './ToastContext';

interface AuthModalProps {
  initialMode: 'login' | 'register';
  onClose: () => void;
}

const CAREERS: TargetCareer[] = ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal', 'Outros'];

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já possui cadastro. Faça login ou recupere sua senha.';
    case 'auth/weak-password':
      return 'A senha deve possuir pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/popup-closed-by-user':
      return 'Login com Google cancelado antes da conclusão.';
    case 'auth/operation-not-allowed':
      return 'Login por e-mail/senha ainda não ativado no Console do Firebase. Ative em Authentication > Sign-in method ou entre com Google.';
    default:
      return err instanceof Error ? err.message : 'Falha na autenticação.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({ initialMode, onClose }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [targetCareer, setTargetCareer] = useState<TargetCareer>('PF');
  const [lgpdAccepted, setLgpdAccepted] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        showToast('E-mail de recuperação enviado. Verifique sua caixa de entrada.', 'success');
        setMode('login');
        return;
      }

      if (mode === 'register') {
        if (!name.trim()) {
          setErrorMsg('Informe seu nome completo.');
          return;
        }
        if (!lgpdAccepted) {
          setErrorMsg('É necessário aceitar os termos de privacidade (LGPD) para criar sua conta.');
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await ensureUserProfile(cred.user, {
          displayName: name.trim(),
          targetCareer,
          dailyGoal: 20,
        });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Optional verification email failure should not block signup
        }
        showToast('Conta criada com sucesso. Bem-vindo ao SENTINELA PRO.', 'success');
        onClose();
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await ensureUserProfile(cred.user);
      showToast('Acesso confirmado. Boa sessão de estudos.', 'success');
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile(cred.user, { targetCareer });
      showToast('Conectado com sua conta Google.', 'success');
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#16191D] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldLogo size="sm" />
            <span className="font-display text-base font-bold text-white">SENTINELA PRO</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 className="mt-5 font-display text-2xl font-bold text-white">
          {mode === 'login'
            ? 'Acessar Plataforma'
            : mode === 'register'
              ? 'Criar Conta de Candidato'
              : 'Recuperar Senha'}
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          {mode === 'login'
            ? 'Entre para sincronizar questões, simulados e seu caderno de erros.'
            : mode === 'register'
              ? 'Comece gratuitamente com salvamento automático no seu perfil.'
              : 'Informe seu e-mail cadastrado para receber o link de redefinição.'}
        </p>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/40 p-3 text-xs leading-relaxed text-red-200">
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-300" htmlFor="auth-name">
                  Nome completo
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Lucas Almeida"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300" htmlFor="auth-career">
                  Concurso-alvo principal
                </label>
                <select
                  id="auth-career"
                  value={targetCareer}
                  onChange={(e) => setTargetCareer(e.target.value as TargetCareer)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                >
                  {CAREERS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-300" htmlFor="auth-email">
              E-mail
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-300" htmlFor="auth-password">
                  Senha
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setMode('reset');
                    }}
                    className="text-xs font-medium text-[#D4AF37] hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          )}

          {mode === 'register' && (
            <label className="flex items-start gap-2.5 text-xs text-zinc-400">
              <input
                type="checkbox"
                checked={lgpdAccepted}
                onChange={(e) => setLgpdAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#090A0B] accent-[#2E5339]"
              />
              <span>
                Concordo com o tratamento dos meus dados de estudo e desempenho conforme a{' '}
                <strong className="text-zinc-200">LGPD</strong>, com direito de exportação e exclusão no perfil.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#2E5339] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3D6B4B] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login'
              ? 'Entrar com E-mail'
              : mode === 'register'
                ? 'Criar Conta Agora'
                : 'Enviar Link de Recuperação'}
          </button>
        </form>

        {mode !== 'reset' && (
          <>
            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-xs text-zinc-500">ou</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogleLogin()}
              className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-lg border border-white/15 bg-[#090A0B] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-[#D4AF37]/50 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
              Continuar com Google
            </button>
          </>
        )}

        <div className="mt-5 border-t border-white/10 pt-4 text-center text-xs text-zinc-400">
          {mode === 'login' ? (
            <>
              Ainda não tem conta?{' '}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setMode('register');
                }}
                className="font-semibold text-[#D4AF37] hover:underline"
              >
                Começar agora
              </button>
            </>
          ) : (
            <>
              Já possui conta?{' '}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setMode('login');
                }}
                className="font-semibold text-[#D4AF37] hover:underline"
              >
                Fazer login
              </button>
            </>
          )}
          {mode === 'reset' && (
            <div className="mt-2 flex items-center justify-center gap-1.5 text-zinc-500">
              <Mail className="h-3.5 w-3.5" />
              <span>Verifique também a pasta de spam</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
