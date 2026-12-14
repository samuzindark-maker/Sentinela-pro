import React, { useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Clock,
  Scissors,
  Shield,
  Target,
  TrendingUp,
  XCircle,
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

const DEMO_QUESTION = {
  subject: 'Direito Constitucional',
  topic: 'Segurança Pública (Art. 144 CF)',
  difficulty: 'Médio',
  statement:
    'Conforme o art. 144 da Constituição Federal (com a redação dada pela EC nº 104/2019), a segurança pública é exercida para a preservação da ordem pública e da incolumidade das pessoas e do patrimônio, através dos seguintes órgãos, EXCETO:',
  options: [
    'Polícia Federal e Polícia Rodoviária Federal.',
    'Polícias Civis e Polícias Militares.',
    'Corpos de Bombeiros Militares.',
    'Polícias Penais Federal, Estaduais e Distrital.',
    'Forças Armadas como órgão ordinário de policiamento ostensivo urbano.',
  ],
  correctIndex: 4,
  explanation:
    'As Forças Armadas estão previstas no art. 142 da CF (Defesa da Pátria e garantia dos poderes constitucionais), não integrando o rol ordinário dos órgãos de segurança pública do art. 144 da CF (que inclui PF, PRF, PFF, PC, PM, CBM e Polícias Penais).',
};

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

const PREVIEW_TABS = [
  {
    id: 'questoes',
    label: 'Banco de Questões',
    title: 'Teste uma questão real com ferramentas de prova',
    description:
      'Filtre por matéria, assunto, banca e status (inéditas, erradas ou acertadas). Risque alternativas descartadas, salve mnemônicos pessoais e consulte o gabarito comentado.',
    highlight: 'Experimente ao lado: marque ou risque alternativas e confira a explicação.',
  },
  {
    id: 'simulados',
    label: 'Simulados',
    title: 'Simulados cronometrados com Raio-X por disciplina',
    description:
      'Treine resistência de prova de 10 a 100 questões com contagem regressiva, atalhos no teclado, cartão-resposta navegável e tabela de desempenho por matéria.',
    highlight: 'Saiba exatamente quanto tempo gasta por questão e onde perde pontos.',
  },
  {
    id: 'edital',
    label: 'Edital Verticalizado',
    title: 'Checklist por carreira com Lei Seca e Revisão',
    description:
      'Acompanhe seu avanço tópico a tópico para PM, PC, PF, PRF e Polícia Penal marcando Teoria, Lei Seca e Revisão com acesso direto às questões do assunto.',
    highlight: 'Base legal completa organizada por incidência nas principais bancas.',
  },
  {
    id: 'ia',
    label: 'Assistente IA',
    title: 'Tutor Sentinela especializado em edital policial',
    description:
      'Peça explicações de questões difíceis, resumos táticos de legislação, planos semanais de estudo e baterias inéditas de treinamento.',
    highlight: 'Respostas objetivas alinhadas à legislação brasileira e súmulas do STF/STJ.',
  },
] as const;

export const LandingPage: React.FC<LandingPageProps> = ({ plans, onOpenAuth }) => {
  const [activePreview, setActivePreview] = useState<(typeof PREVIEW_TABS)[number]['id']>('questoes');
  const [heroImgError, setHeroImgError] = useState(false);

  // Interactive demo question state
  const [demoSelected, setDemoSelected] = useState<number | null>(null);
  const [demoEliminated, setDemoEliminated] = useState<number[]>([]);
  const [demoChecked, setDemoChecked] = useState(false);

  // Interactive demo edital state
  const [demoEditalChecks, setDemoEditalChecks] = useState<Record<string, boolean>>({
    'art144-teoria': true,
    'art144-lei': true,
    'cpp-teoria': true,
  });

  const currentTab = PREVIEW_TABS.find((t) => t.id === activePreview) || PREVIEW_TABS[0];

  const toggleDemoCheck = (key: string) => {
    setDemoEditalChecks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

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
              edital verticalizado, simulados cronometrados com raio-x por disciplina, caderno
              automático de erros e assistente inteligente.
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
            Personalize sua trilha de estudos, metas diárias e edital verticalizado de acordo com a carreira desejada.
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
            <h3 className="mt-4 font-display text-lg font-semibold text-white">01. Questões com Ferramentas Pro</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Filtre por status, elimine alternativas com risco, salve mnemônicos por questão e avance com atalhos no teclado.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <Clock className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">02. Simulados e Raio-X da Prova</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Provas de 10 a 100 questões com cartão-resposta, ritmo médio por questão e tabela de acertos por disciplina.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <Target className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">03. Caderno de Erros Automático</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Errou uma questão? Ela entra na fila de revisão por matéria para você refazer em bateria contínua até dominar.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <BookMarked className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">04. Edital Verticalizado Policial</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Acompanhe Teoria, Lei Seca e Revisão para os artigos e leis especiais de maior cobrança em PM, PC, PF e PRF.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <TrendingUp className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">05. Diagnóstico de Pontos Fracos</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Painel inicial com taxa de acerto real por disciplina, cronômetro de foco (25/50 min) e evolução de 7 dias.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#111316] p-6">
            <Brain className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">06. Assistente Sentinela com IA</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Tire dúvidas jurídicas, gere resumos táticos de leis secas, planos semanais e treine com exercícios inéditos.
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
                Prévia interativa
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-white">
                Explore o ambiente real antes de criar sua conta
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
                Criar conta gratuita
                <ArrowRight className="h-4 w-4 text-[#D4AF37]" />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#16191D] p-5 lg:col-span-7">
              {activePreview === 'questoes' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 text-xs text-zinc-400">
                    <span>
                      <strong className="text-[#D4AF37]">{DEMO_QUESTION.subject}</strong> · {DEMO_QUESTION.topic} · {DEMO_QUESTION.difficulty}
                    </span>
                    {demoChecked && (
                      <button
                        type="button"
                        onClick={() => {
                          setDemoSelected(null);
                          setDemoEliminated([]);
                          setDemoChecked(false);
                        }}
                        className="text-xs font-medium text-[#D4AF37] hover:underline"
                      >
                        Resetar questão
                      </button>
                    )}
                  </div>

                  <p className="mt-3.5 text-sm leading-relaxed text-zinc-100">{DEMO_QUESTION.statement}</p>

                  <div className="mt-4 space-y-2">
                    {DEMO_QUESTION.options.map((opt, idx) => {
                      const isSelected = demoSelected === idx;
                      const isCorrect = idx === DEMO_QUESTION.correctIndex;
                      const isEliminated = demoEliminated.includes(idx);

                      let cls = 'border-white/10 bg-[#111316] hover:border-white/25';
                      if (demoChecked) {
                        if (isCorrect) cls = 'border-emerald-500/60 bg-emerald-950/35';
                        else if (isSelected && !isCorrect) cls = 'border-red-500/60 bg-red-950/35';
                      } else if (isSelected) {
                        cls = 'border-[#D4AF37] bg-[#1B3022]/60';
                      } else if (isEliminated) {
                        cls = 'border-white/5 bg-[#0D0F12] opacity-55';
                      }

                      return (
                        <div key={idx} className="flex items-stretch gap-2">
                          <button
                            type="button"
                            disabled={demoChecked}
                            onClick={() => setDemoSelected(idx)}
                            className={`flex min-h-[42px] flex-1 items-start gap-2.5 rounded-lg border p-2.5 text-left text-xs transition-colors ${cls}`}
                          >
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                                isSelected
                                  ? 'bg-[#D4AF37] text-[#090A0B]'
                                  : 'border border-white/15 bg-[#090A0B] text-zinc-300'
                              }`}
                            >
                              {LETTERS[idx]}
                            </span>
                            <span
                              className={`flex-1 pt-0.5 leading-relaxed ${
                                isEliminated && !isSelected && !demoChecked
                                  ? 'text-zinc-500 line-through'
                                  : 'text-zinc-200'
                              }`}
                            >
                              {opt}
                            </span>
                            {demoChecked && isCorrect && (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                            )}
                            {demoChecked && isSelected && !isCorrect && (
                              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                            )}
                          </button>

                          {!demoChecked && (
                            <button
                              type="button"
                              onClick={() =>
                                setDemoEliminated((prev) =>
                                  prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
                                )
                              }
                              aria-label={`Riscar alternativa ${LETTERS[idx]}`}
                              className={`flex min-w-[36px] items-center justify-center rounded-lg border transition-colors ${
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

                  {!demoChecked ? (
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        disabled={demoSelected === null}
                        onClick={() => setDemoChecked(true)}
                        className="min-h-[40px] rounded-lg bg-[#2E5339] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3D6B4B] disabled:opacity-45"
                      >
                        Verificar Gabarito
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-lg border border-white/10 bg-[#111316] p-3.5 text-xs leading-relaxed text-zinc-300">
                      <p className="font-semibold text-[#D4AF37]">
                        {demoSelected === DEMO_QUESTION.correctIndex
                          ? 'Acertou! Gabarito: E'
                          : 'Gabarito oficial: E'}
                      </p>
                      <p className="mt-1">{DEMO_QUESTION.explanation}</p>
                    </div>
                  )}
                </div>
              )}

              {activePreview === 'simulados' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <p className="font-mono text-xs text-[#D4AF37]">SIMULADO PADRÃO PF / PRF · 50 QUESTÕES</p>
                      <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                        Duração: 01:42:18 · Ritmo médio: 122s/questão
                      </p>
                    </div>
                    <span className="font-mono text-xl font-bold text-emerald-400 tabular-nums">78%</span>
                  </div>

                  <div className="space-y-3 text-xs">
                    {[
                      { name: 'Direito Constitucional', hits: '9/10', pct: 90, bar: 'bg-emerald-500' },
                      { name: 'Direito Penal e Processual', hits: '12/15', pct: 80, bar: 'bg-emerald-500' },
                      { name: 'Legislação Especial', hits: '10/15', pct: 67, bar: 'bg-amber-400' },
                      { name: 'Língua Portuguesa', hits: '8/10', pct: 80, bar: 'bg-emerald-500' },
                    ].map((row) => (
                      <div key={row.name}>
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-zinc-200">{row.name}</span>
                          <span className="font-mono text-zinc-300 tabular-nums">
                            {row.hits} · {row.pct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#090A0B]">
                          <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${row.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activePreview === 'edital' && (
                <div className="space-y-3">
                  <p className="font-mono text-xs text-[#D4AF37]">RAIO-X VERTICALIZADO · CARREIRAS POLICIAIS</p>
                  {[
                    {
                      prefix: 'art144',
                      subject: 'Direito Constitucional · Art. 144 CF',
                      title: 'Segurança Pública e Polícia Penal (EC 104/2019)',
                    },
                    {
                      prefix: 'cpp',
                      subject: 'Processo Penal · CPP Arts. 158-A a 158-F',
                      title: 'Cadeia de Custódia e Inquérito Policial',
                    },
                    {
                      prefix: 'esp',
                      subject: 'Legislação Especial · Lei 13.869/2019',
                      title: 'Abuso de Autoridade e Dolo Específico',
                    },
                  ].map((item) => (
                    <div
                      key={item.prefix}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-white/10 bg-[#111316] p-3.5 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="text-[11px] text-[#D4AF37]">{item.subject}</p>
                        <p className="text-xs font-semibold text-white">{item.title}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[
                          { suffix: 'teoria', label: 'Teoria' },
                          { suffix: 'lei', label: 'Lei Seca' },
                          { suffix: 'rev', label: 'Revisão' },
                        ].map((b) => {
                          const key = `${item.prefix}-${b.suffix}`;
                          const active = Boolean(demoEditalChecks[key]);
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => toggleDemoCheck(key)}
                              className={`inline-flex min-h-[32px] items-center gap-1 rounded border px-2.5 text-[11px] font-medium transition-colors ${
                                active
                                  ? 'border-[#3D6B4B] bg-[#1B3022] text-emerald-200'
                                  : 'border-white/10 bg-[#090A0B] text-zinc-400 hover:text-white'
                              }`}
                            >
                              <Check className={`h-3 w-3 ${active ? 'text-[#D4AF37]' : 'opacity-30'}`} />
                              {b.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activePreview === 'ia' && (
                <div className="space-y-3">
                  <div className="ml-8 rounded-lg border border-[#3D6B4B] bg-[#1B3022]/50 p-3 text-xs text-white">
                    <p className="mb-1 text-[10px] font-semibold uppercase text-[#D4AF37]">Candidato</p>
                    Qual a diferença prática entre flagrante próprio, impróprio e presumido no Art. 302 do CPP?
                  </div>
                  <div className="mr-6 rounded-lg border border-white/10 bg-[#111316] p-3.5 text-xs leading-relaxed text-zinc-200">
                    <p className="mb-1 text-[10px] font-semibold uppercase text-[#D4AF37]">Tutor Sentinela</p>
                    <p>
                      1. Próprio (Art. 302, I e II): o agente está cometendo ou acabou de cometer a infração.
                    </p>
                    <p className="mt-1">
                      2. Impróprio / Quase-flagrante (Art. 302, III): é perseguido logo após pela autoridade ou ofendido em situação que faça presumir ser autor.
                    </p>
                    <p className="mt-1">
                      3. Presumido / Ficto (Art. 302, IV): é encontrado logo depois com instrumentos, armas ou objetos que façam presumir autoria (dispensa perseguição prévia).
                    </p>
                  </div>
                </div>
              )}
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
