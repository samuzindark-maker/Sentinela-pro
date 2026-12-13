import React, { useEffect, useState } from 'react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import {
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  cancelAutoRenew,
  createCheckout,
  verifyPaymentOnServer,
} from '../services/apiClient';
import {
  deleteAccountData,
  exportLgpdData,
  updateUserProfileFields,
} from '../services/firestoreService';
import type {
  PlanConfig,
  PlanId,
  ServerPaymentRecord,
  ServerSubscription,
  TargetCareer,
  UserProfile,
} from '../types/domain';
import { PWAInstallButton } from './PWAInstallButton';
import { useToast } from './ToastContext';

interface PlansAndProfileViewProps {
  profile: UserProfile;
  subscription: ServerSubscription;
  plans: PlanConfig[];
  payments: ServerPaymentRecord[];
  mercadoPagoConfigured: boolean;
  isAdmin: boolean;
  onProfileUpdated: (updated: UserProfile) => void;
  onSubscriptionRefresh: () => Promise<void>;
  onOpenAdmin: () => void;
}

export const PlansAndProfileView: React.FC<PlansAndProfileViewProps> = ({
  profile,
  subscription,
  plans,
  payments,
  mercadoPagoConfigured,
  isAdmin,
  onProfileUpdated,
  onSubscriptionRefresh,
  onOpenAdmin,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [targetCareer, setTargetCareer] = useState<TargetCareer>(profile.targetCareer);
  const [dailyGoal, setDailyGoal] = useState<number>(profile.dailyGoal || 20);
  const [savingProfile, setSavingProfile] = useState(false);

  const [selectedMethod, setSelectedMethod] = useState<'pix' | 'card' | 'checkout_pro'>('pix');
  const [checkoutLoadingPlan, setCheckoutLoadingPlan] = useState<PlanId | null>(null);
  const [activePayment, setActivePayment] = useState<ServerPaymentRecord | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    setDisplayName(profile.displayName);
    setTargetCareer(profile.targetCareer);
    setDailyGoal(profile.dailyGoal || 20);
  }, [profile.displayName, profile.targetCareer, profile.dailyGoal]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfileFields(profile.uid, {
        displayName: displayName.trim() || profile.displayName,
        targetCareer,
        dailyGoal,
      });
      onProfileUpdated({
        ...profile,
        displayName: displayName.trim() || profile.displayName,
        targetCareer,
        dailyGoal,
      });
      showToast('Perfil atualizado com sucesso.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar perfil.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCheckout = async (planId: PlanId) => {
    if (planId === 'free') return;
    setCheckoutLoadingPlan(planId);
    try {
      const res = await createCheckout(planId, selectedMethod);
      setActivePayment(res.payment);
      await onSubscriptionRefresh();
      showToast('Cobrança gerada pelo Mercado Pago. Conclua o pagamento para liberar o plano.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível iniciar checkout.', 'error');
    } finally {
      setCheckoutLoadingPlan(null);
    }
  };

  useEffect(() => {
    if (!activePayment || activePayment.status !== 'pending') return;
    let cancelled = false;
    let attempts = 0;

    const timer = window.setInterval(async () => {
      if (cancelled || attempts >= 60) return;
      attempts += 1;
      try {
        const res = await verifyPaymentOnServer({
          mpPaymentId: activePayment.mpPaymentId,
          mpPreapprovalId: activePayment.mpPreapprovalId,
          orderId: activePayment.id,
        });
        if (!cancelled && res.verified) {
          setActivePayment(null);
          await onSubscriptionRefresh();
          showToast('Pagamento confirmado pelo Mercado Pago! Seu plano foi liberado.', 'success');
        }
      } catch {
        // Silent retry during background polling
      }
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activePayment, onSubscriptionRefresh, showToast]);

  const handleVerifyPayment = async (payment: ServerPaymentRecord) => {
    setVerifyingPayment(true);
    try {
      const res = await verifyPaymentOnServer({
        mpPaymentId: payment.mpPaymentId,
        mpPreapprovalId: payment.mpPreapprovalId,
        orderId: payment.id,
      });
      await onSubscriptionRefresh();
      if (res.verified) {
        setActivePayment(null);
        showToast('Pagamento confirmado pelo Mercado Pago! Seu plano foi atualizado.', 'success');
      } else {
        showToast(`Status atual no Mercado Pago: ${res.status}. Aguarde a compensação.`, 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao consultar pagamento no servidor.', 'error');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleCancelSubscription = async () => {
    setCancelling(true);
    try {
      await cancelAutoRenew();
      await onSubscriptionRefresh();
      showToast('Renovação automática cancelada. Seu acesso permanece até o vencimento.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao cancelar assinatura.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const handleExportLgpd = async () => {
    try {
      const data = await exportLgpdData(profile.uid);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sentinela-pro-dados-${profile.uid.slice(0, 8)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast('Dados pessoais exportados conforme a LGPD.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao exportar dados.', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccountData(profile.uid);
      if (auth.currentUser) {
        await auth.currentUser.delete().catch(() => signOut(auth));
      }
      showToast('Conta e dados removidos.', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Para excluir o login no Firebase, faça login recente e tente novamente.',
        'error',
      );
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Perfil e Assinatura</h1>
          <p className="text-xs text-zinc-400">
            Gerencie seus dados cadastrais, assinatura Mercado Pago, PWA e privacidade LGPD.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton compact />
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#D4AF37]/60 bg-[#1B1912] px-4 py-2 text-xs font-semibold text-[#E5C76B] hover:bg-[#292210]"
            >
              <Shield className="h-4 w-4" />
              Painel Administrativo
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#16191D] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-red-500/40 hover:text-red-300"
          >
            <LogOut className="h-4 w-4" />
            Sair
          </button>
        </div>
      </div>

      {/* Profile Form + Active Subscription Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#16191D] p-6 lg:col-span-6"
        >
          <h2 className="font-display text-lg font-semibold text-white">Dados do Candidato</h2>
          <div>
            <label className="block text-xs font-medium text-zinc-400">Nome completo</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400">E-mail</label>
            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111316] px-3.5 py-2.5 text-sm text-zinc-300">
              <span className="truncate">{profile.email}</span>
              {auth.currentUser && !auth.currentUser.emailVerified && (
                <button
                  type="button"
                  onClick={() => {
                    if (auth.currentUser) {
                      void sendEmailVerification(auth.currentUser).then(() =>
                        showToast('E-mail de verificação reenviado.', 'success'),
                      );
                    }
                  }}
                  className="text-xs font-semibold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
                >
                  Verificar e-mail
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-400">Concurso desejado</label>
              <select
                value={targetCareer}
                onChange={(e) => setTargetCareer(e.target.value as TargetCareer)}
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
              <label className="block text-xs font-medium text-zinc-400">Meta diária (questões)</label>
              <input
                type="number"
                min={5}
                max={300}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-white/15 bg-[#090A0B] px-3 font-mono text-sm text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[44px] rounded-lg bg-[#2E5339] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
          >
            {savingProfile ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </form>

        {/* Subscription Summary */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#16191D] p-6 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Status da Assinatura</h2>
              <span className="font-mono text-xs font-bold uppercase text-[#D4AF37]">
                {subscription.planId} · {subscription.status}
              </span>
            </div>
            <p className="mt-2 text-sm text-zinc-300">
              {subscription.planId === 'free'
                ? 'Você está no Plano Gratuito. Faça upgrade via Pix ou cartão para liberar questões e simulados ilimitados.'
                : `Plano ${subscription.planId.toUpperCase()} ativo${
                    subscription.currentPeriodEnd
                      ? ` até ${new Date(subscription.currentPeriodEnd).toLocaleDateString('pt-BR')}`
                      : ''
                  }.`}
            </p>
            {subscription.planId !== 'free' && (
              <p className="mt-2 text-xs text-zinc-400">
                Renovação automática: {subscription.autoRenew ? 'Ativa' : 'Desativada'}
              </p>
            )}
          </div>

          <div className="mt-6 space-y-3 border-t border-white/10 pt-4">
            {subscription.planId !== 'free' && subscription.autoRenew && (
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleCancelSubscription()}
                className="min-h-[40px] rounded-lg border border-red-500/40 bg-[#231214] px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60"
              >
                {cancelling ? 'Cancelando...' : 'Cancelar Renovação Automática'}
              </button>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleExportLgpd()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#090A0B] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]"
              >
                <Download className="h-3.5 w-3.5 text-[#D4AF37]" />
                Exportar Dados (LGPD)
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-500/30 bg-[#090A0B] px-3.5 py-2 text-xs font-medium text-red-300 hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir Conta
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mercado Pago Checkout Modal / Active Payment */}
      {activePayment && (
        <div className="rounded-2xl border border-[#D4AF37]/50 bg-[#131814] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="font-mono text-xs text-[#D4AF37]">CHECKOUT MERCADO PAGO · PEDIDO {activePayment.id}</p>
              <h3 className="mt-1 font-display text-lg font-bold text-white tabular-nums">
                Valor: R$ {activePayment.amountBrl.toFixed(2).replace('.', ',')} ({activePayment.planId.toUpperCase()})
              </h3>
            </div>
            <button
              type="button"
              disabled={verifyingPayment}
              onClick={() => void handleVerifyPayment(activePayment)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#090A0B] hover:bg-[#E5C76B]"
            >
              {verifyingPayment ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Verificar Pagamento no Servidor
            </button>
          </div>

          {activePayment.pixQrCode && (
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-12">
              {activePayment.pixQrCodeBase64 && (
                <div className="sm:col-span-4">
                  <img
                    src={`data:image/png;base64,${activePayment.pixQrCodeBase64}`}
                    alt="QR Code Pix Mercado Pago"
                    className="h-44 w-44 rounded-xl border border-white/15 bg-white p-2"
                  />
                </div>
              )}
              <div className="sm:col-span-8">
                <p className="text-xs font-semibold text-zinc-200">Pix Copia e Cola</p>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activePayment.pixQrCode}
                    className="min-h-[42px] flex-1 rounded-lg border border-white/15 bg-[#090A0B] px-3 font-mono text-xs text-zinc-300"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(activePayment.pixQrCode || '');
                      showToast('Código Pix copiado!', 'success');
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#16191D] px-3 text-xs font-semibold text-white"
                  >
                    <Copy className="h-4 w-4 text-[#D4AF37]" />
                    Copiar
                  </button>
                </div>
                <p className="mt-2 text-xs text-zinc-400">
                  Após pagar no seu banco, o plano será liberado automaticamente via Webhook ou clicando em "Verificar Pagamento no Servidor".
                </p>
              </div>
            </div>
          )}

          {activePayment.checkoutUrl && !activePayment.pixQrCode && (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <a
                href={activePayment.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#3D6B4B]"
              >
                <ExternalLink className="h-4 w-4 text-[#D4AF37]" />
                Abrir Checkout Seguro do Mercado Pago
              </a>
              <span className="text-xs text-zinc-400">
                Após concluir o pagamento no Mercado Pago, clique em "Verificar Pagamento no Servidor".
              </span>
            </div>
          )}
        </div>
      )}

      {/* Plans Upgrade Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Planos e Assinaturas</h2>
            <p className="text-xs text-zinc-400">
              {mercadoPagoConfigured
                ? 'Gateway Mercado Pago conectado · Validação server-side via Webhook.'
                : 'Configure MERCADOPAGO_ACCESS_TOKEN nos segredos do servidor para ativar cobranças reais.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#16191D] p-1">
            <button
              type="button"
              onClick={() => setSelectedMethod('pix')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                selectedMethod === 'pix' ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              Pix Instantâneo
            </button>
            <button
              type="button"
              onClick={() => setSelectedMethod('card')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                selectedMethod === 'card' ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Cartão Recorrente
            </button>
            <button
              type="button"
              onClick={() => setSelectedMethod('checkout_pro')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                selectedMethod === 'checkout_pro' ? 'bg-[#2E5339] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Checkout Pro
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = subscription.planId === plan.id && subscription.status === 'active';
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 ${
                  plan.id === 'premium'
                    ? 'border-[#D4AF37]/50 bg-[#16191D]'
                    : plan.id === 'pro'
                      ? 'border-[#3D6B4B] bg-[#131C16]'
                      : 'border-white/10 bg-[#16191D]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-white">{plan.name}</h3>
                    {isCurrent && (
                      <span className="font-mono text-xs font-bold text-emerald-400">ATUAL</span>
                    )}
                  </div>
                  <p className="mt-3 font-mono text-3xl font-bold text-white tabular-nums">
                    R$ {plan.priceBrl.toFixed(2).replace('.', ',')}
                    <span className="text-xs font-normal text-zinc-400">
                      {plan.priceBrl > 0 ? '/mês' : ''}
                    </span>
                  </p>
                  <ul className="mt-5 space-y-2 text-xs text-zinc-300">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {plan.id !== 'free' && (
                  <button
                    type="button"
                    disabled={isCurrent || checkoutLoadingPlan === plan.id}
                    onClick={() => void handleCheckout(plan.id)}
                    className={`mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                      plan.id === 'premium'
                        ? 'bg-[#D4AF37] text-[#090A0B] hover:bg-[#E5C76B]'
                        : 'bg-[#2E5339] text-white hover:bg-[#3D6B4B]'
                    }`}
                  >
                    {checkoutLoadingPlan === plan.id && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isCurrent ? 'Plano Ativo' : `Assinar ${plan.name}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Payment History */}
      <div className="rounded-2xl border border-white/10 bg-[#16191D] p-6">
        <h2 className="font-display text-lg font-semibold text-white">Histórico de Pagamentos</h2>
        {payments.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-400">Nenhuma transação registrada na sua conta.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400">
                  <th className="py-2.5 pr-4">Pedido</th>
                  <th className="py-2.5 pr-4">Plano</th>
                  <th className="py-2.5 pr-4">Método</th>
                  <th className="py-2.5 pr-4">Valor</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4 font-mono text-zinc-300">{p.id}</td>
                    <td className="py-3 pr-4 uppercase text-white">{p.planId}</td>
                    <td className="py-3 pr-4 uppercase text-zinc-400">{p.method}</td>
                    <td className="py-3 pr-4 font-mono text-white tabular-nums">
                      R$ {p.amountBrl.toFixed(2).replace('.', ',')}
                    </td>
                    <td className="py-3 pr-4 font-mono uppercase text-[#D4AF37]">{p.status}</td>
                    <td className="py-3">
                      {p.status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => void handleVerifyPayment(p)}
                          className="text-xs font-semibold text-[#D4AF37] hover:underline"
                        >
                          Verificar
                        </button>
                      ) : (
                        <span className="text-zinc-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* LGPD Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-red-500/40 bg-[#16191D] p-6">
            <h3 className="font-display text-lg font-bold text-white">Excluir conta definitivamente?</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">
              Todos os seus dados de perfil e ranking serão apagados conforme a LGPD. Essa ação não pode ser desfeita.
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[42px] flex-1 rounded-lg border border-white/15 bg-[#090A0B] text-xs font-semibold text-zinc-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteAccount()}
                className="min-h-[42px] flex-1 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700"
              >
                {deleting ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
