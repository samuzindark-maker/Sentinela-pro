import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  Clock,
  Shield,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { PlanConfig } from '../types/domain';
import { PWAInstallButton } from './PWAInstallButton';
import { ShieldLogo } from './ShieldLogo';

interface LandingPageProps {
  plans: PlanConfig[];
  onOpenAuth: (mode: 'login' | 'register') => void;
}

const CAREERS = [
  { code: 'PM', title: 'Polícia Militar', detail: 'Soldado e Oficial (CFO)' },
  { code: 'PC', title: 'Polícia Civil', detail: 'Agente, Escrivão e Delegado' },
  { code: 'PF', title: 'Polícia Federal', detail: 'Agente, Escrivão e Papiloscopista' },
  { code: 'PRF', title: 'Polícia Rodoviária Federal', detail: 'Policial Rodoviário Federal' },
  { code: 'Polícia Penal', title: 'Polícia Penal', detail: 'Federal e Estaduais' },
  { code: 'Guardas e Perícias', title: 'Outras Carreiras', detail: 'Guardas Municipais e Perícia Criminal' },
];

const PREVIEW_TABS = [
  {
    id: 'questoes',
    label: 'Banco de Questões',
    title: 'Filtro tático nas 12 disciplinas policiais',
    description:
      'Pratique com filtro por matéria, assunto, banca e dificuldade. Cada erro é enviado automaticamente para o seu Caderno de Erros com explicação detalhada.',
    sampleSubject: 'Direito Penal · Teoria do Crime · Média',
    sampleText:
      'Nos termos do art. 25, parágrafo único, do Código Penal, considera-se também em legítima defesa o agente de segurança pública que repele agressão ou risco de agressão a vítima mantida refém durante a prática de crimes.',
    highlight: 'Gabarito comentado linha a linha + explicação sob demanda com IA.',
  },
  {
    id: 'simulados',
    label: 'Simulados',
    title: 'Simulados cronometrados de 10 a 100 questões',
    description:
      'Treine resistência de prova com contagem regressiva, finalização automática, cartão-resposta navegável e marcação de questões para revisão antes da entrega.',
    sampleSubject: 'Simulado Padrão PF / PRF · 50 Questões · 120 min',
    sampleText:
      'Navegue livremente entre itens, sinalize dúvidas para revisão final e receba correção imediata com percentual de acertos por disciplina e histórico evolutivo.',
    highlight: 'Histórico completo salvo na sua conta para medir evolução semanal.',
  },
  {
    id: 'erros',
    label: 'Caderno de Erros',
    title: 'Transforme seus erros em pontos na prova',
    description:
      'Toda questão respondida incorretamente entra no seu Caderno de Erros separado por matéria. Refaça até dominar o conteúdo e acompanhe a taxa de recuperação.',
    sampleSubject: 'Direito Processual Penal · 3 erros pendentes',
    sampleText:
      'Ao acertar uma questão do seu caderno em modo de revisão, o sistema registra o domínio do tópico e recalcula suas prioridades no cronograma de estudos.',
    highlight: 'Foco cirúrgico exatamente onde você perde pontos.',
  },
  {
    id: 'ia',
    label: 'Assistente IA',
    title: 'Tutor Sentinela especializado em edital policial',
    description:
      'Peça explicações de questões difíceis, resumos de leis secas, planos semanais de estudo e exercícios inéditos de treinamento com controle transparente de cota.',
    sampleSubject: 'Tutoria Sentinela · Gemini API Integrada',
    sampleText:
      'Identificação automática de pontos fracos cruzando seu histórico de erros com o tempo disponível por dia e o concurso policial escolhido.',
    highlight: 'Respostas objetivas alinhadas à legislação brasileira vigente.',
  },
] as const;

export const LandingPage: React.FC<LandingPageProps> = ({ plans, onOpenAuth }) => {
  const [activePreview, setActivePreview] = useState<(typeof PREVIEW_TABS)[number]['id']>('questoes');
  const [heroImgError, setHeroImgError] = useState(false);

  const currentTab = PREVIEW_TABS.find((t) => t.id === activePreview) || PREVIEW_TABS[0];

  return (
    <div className="min-h-screen bg-[#090A0B] text-[#F2F4F3]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090A0B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a href="#topo" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <ShieldLogo size="sm" />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              SENTINELA PRO
            </span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-zinc-400 md:flex">
            <a href="#carreiras" className="transition-colors hover:text-white whitespace-nowrap shrink-0">
              Carreiras
            </a>
            <a href="#beneficios" className="transition-colors hover:text-white whitespace-nowrap shrink-0">
              Benefícios
            </a>
            <a href="#previa" className="transition-colors hover:text-white whitespace-nowrap shrink-0">
              Recursos
            </a>
            <a href="#planos" className="transition-colors hover:text-white whitespace-nowrap shrink-0">
              Planos
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[40px] rounded-lg border border-[#D4AF37]/50 bg-[#16191D] px-4 py-2 text-xs font-semibold tracking-wide text-[#E5C76B] transition-colors hover:bg-[#1B3022] hover:text-white whitespace-nowrap shrink-0"
            >
              ENTRAR
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="topo" className="mx-auto max-w-7xl px-4 pt-10 pb-12 sm:px-6 lg:pt-14">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
              Sua preparação. Sua missão. Sua aprovação.
            </p>
            <h1
              className="mt-4 font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]"
              style={{ textWrap: 'balance' }}
            >
              Preparação tática completa para concursos policiais no Brasil.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-300">
              Plataforma definitiva com banco de questões comentado nas 12 matérias do edital,
              simulados cronometrados, caderno automático de erros, cronograma personalizado e
              assistente inteligente para acelerar sua aprovação.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#2E5339] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#3D6B4B] whitespace-nowrap shrink-0"
              >
                COMEÇAR AGORA
                <ArrowRight className="h-4 w-4 text-[#D4AF37]" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-white/15 bg-[#16191D] px-6 py-3 text-sm font-semibold text-zinc-100 transition-colors hover:border-[#D4AF37]/50 hover:text-white whitespace-nowrap shrink-0"
              >
                ENTRAR
              </button>
              <PWAInstallButton />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
              <span>PM</span>
              <span aria-hidden="true">·</span>
              <span>PC</span>
              <span aria-hidden="true">·</span>
              <span>PF</span>
              <span aria-hidden="true">·</span>
              <span>PRF</span>
              <span aria-hidden="true">·</span>
              <span>Polícia Penal</span>
              <span aria-hidden="true">·</span>
              <span>PWA instalável no Android</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-white/10 bg-[#16191D]">
              {!heroImgError ? (
                <img
                  src="/src/assets/images/hero_tactical_academy_1797118186302.jpg"
                  alt="Ambiente de preparação tática para concursos policiais Sentinela Pro"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-gradient-to-br from-[#1B3022] via-[#111316] to-[#090A0B] p-8 text-center">
                  <ShieldLogo size="lg" />
                  <p className="mt-4 font-display text-lg font-semibold text-white">
                    SENTINELA PRO
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">Disciplina · Estratégia · Aprovação</p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090A0B]/90 via-[#090A0B]/25 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-4 border-t border-white/15 pt-3 text-xs text-zinc-200">
                <span className="font-medium">Modo Escuro Tático</span>
                <span className="font-mono text-[#D4AF37]">12 DISCIPLINAS ATIVAS</span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column metric bar below hero split */}
        <div className="mt-10 grid grid-cols-2 gap-4 border-y border-white/10 py-6 lg:grid-cols-4">
          <div>
            <p className="font-mono text-2xl font-semibold text-white tabular-nums">12</p>
            <p className="mt-1 text-xs text-zinc-400">Matérias policiais essenciais</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-white tabular-nums">10 a 100</p>
            <p className="mt-1 text-xs text-zinc-400">Questões por simulado cronometrado</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-[#D4AF37] tabular-nums">100%</p>
            <p className="mt-1 text-xs text-zinc-400">Erros salvos automaticamente</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-white tabular-nums">Pix / Cartão</p>
            <p className="mt-1 text-xs text-zinc-400">Checkout seguro via Mercado Pago</p>
          </div>
        </div>
      </section>

      {/* Careers Grid */}
      <section id="carreiras" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
            Direcionado para quem veste a farda ou o distintivo
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Personalize sua trilha de estudos, metas diárias e cronograma de acordo com a carreira desejada.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAREERS.map((c) => (
            <div
              key={c.code}
              className="rounded-xl border border-white/10 bg-[#16191D] p-5 transition-colors hover:border-[#3D6B4B]"
            >
              <p className="font-mono text-xs font-semibold text-[#D4AF37]">{c.code}</p>
              <h3 className="mt-1.5 font-display text-lg font-semibold text-white">{c.title}</h3>
              <p className="mt-1 text-sm text-zinc-400">{c.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits Section */}
      <section id="beneficios" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <h2 className="font-display text-2xl font-bold text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          Estrutura desenhada para constância e alto rendimento
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <BookOpen className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">01. Questões com Explicação</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Banco organizado por matéria, assunto, banca e dificuldade com gabaritos comentados e fonte identificada.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <Clock className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">02. Simulados com Contagem Regressiva</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Provas de 10, 20, 50 ou 100 questões com cartão-resposta, marcação para revisão e finalização automática.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <Target className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">03. Caderno de Erros Automático</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Errou uma questão? Ela é separada por disciplina para você refazer até dominar o conteúdo.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <TrendingUp className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">04. Métricas e Evolução Semanal</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Acompanhe taxa de acertos, horas estudadas, dias consecutivos e evolução por disciplina no painel inicial.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <Brain className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">05. Assistente Sentinela com IA</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Tire dúvidas jurídicas, gere resumos de temas complexos, crie planos semanais e treine com exercícios inéditos.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <Shield className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">06. Ranking, Patentes e Desafios</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Mantenha sua ofensiva diária, conquiste medalhas, suba de patente e participe dos desafios semanais.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Feature Preview */}
      <section id="previa" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#111316] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
                Prévia dos recursos
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-white">
                Explore o funcionamento interno da plataforma
              </h2>
            </div>
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#090A0B] p-1">
              {PREVIEW_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivePreview(tab.id)}
                  className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activePreview === tab.id
                      ? 'bg-[#2E5339] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h3 className="font-display text-xl font-semibold text-white">{currentTab.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">{currentTab.description}</p>
              <p className="mt-4 text-xs font-medium text-[#E5C76B]">{currentTab.highlight}</p>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#2E5339] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#3D6B4B]"
              >
                Acessar módulo completo
                <ArrowRight className="h-4 w-4 text-[#D4AF37]" />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#16191D] p-5 lg:col-span-7">
              <p className="font-mono text-xs text-zinc-400">{currentTab.sampleSubject}</p>
              <p className="mt-3 text-sm leading-relaxed text-zinc-100">{currentTab.sampleText}</p>
              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-[#3D6B4B] bg-[#1B3022]/50 px-3.5 py-2.5 text-xs text-emerald-100">
                  Salvamento automático na nuvem
                </div>
                <div className="rounded-lg border border-white/10 bg-[#090A0B] px-3.5 py-2.5 text-xs text-zinc-300">
                  Sincronizado entre Android, tablet e desktop
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Plans Section */}
      <section id="planos" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
            Planos transparentes para cada fase da sua preparação
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Comece gratuitamente hoje e evolua com assinatura mensal via Mercado Pago (Pix ou Cartão).
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const isHighlighted = plan.id === 'pro';
            const isPremium = plan.id === 'premium';
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 ${
                  isHighlighted
                    ? 'border-[#3D6B4B] bg-[#131C16]'
                    : isPremium
                      ? 'border-[#D4AF37]/50 bg-[#16191D]'
                      : 'border-white/10 bg-[#16191D]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-lg font-bold text-white">{plan.name}</h3>
                    {isPremium && (
                      <span className="font-mono text-xs font-semibold text-[#D4AF37]">ELITE IA</span>
                    )}
                    {isHighlighted && (
                      <span className="font-mono text-xs font-semibold text-emerald-400">MAIS POPULAR</span>
                    )}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-bold text-white tabular-nums">
                      R$ {plan.priceBrl.toFixed(2).replace('.', ',')}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {plan.priceBrl > 0 ? '/mês' : 'para sempre'}
                    </span>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className={`mt-8 min-h-[46px] w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                    isPremium
                      ? 'bg-[#D4AF37] text-[#090A0B] hover:bg-[#E5C76B]'
                      : isHighlighted
                        ? 'bg-[#2E5339] text-white hover:bg-[#3D6B4B]'
                        : 'border border-white/15 bg-[#090A0B] text-white hover:border-white/30'
                  }`}
                >
                  {plan.priceBrl === 0 ? 'Começar Gratuitamente' : `Assinar ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#090A0B] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2.5">
            <ShieldLogo size="sm" />
            <span>SENTINELA PRO — Sua preparação. Sua missão. Sua aprovação.</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Conformidade LGPD</span>
            <span aria-hidden="true">·</span>
            <span>Pagamentos validados no servidor</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
