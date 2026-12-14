import type { TargetCareer } from '../types/domain';

export interface EditalTopic {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  legalBasis: string;
  incidence: 'Alta incidência' | 'Essencial' | 'Complementar';
  careers: TargetCareer[];
}

export const EDITAL_TOPICS: EditalTopic[] = [
  // Língua Portuguesa
  {
    id: 'ed_port_01',
    subjectId: 'portugues',
    subjectName: 'Língua Portuguesa',
    title: 'Interpretação, Compreensão Textual e Tipologia',
    legalBasis: 'Padrão Cebraspe / FGV / VUNESP',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_port_02',
    subjectId: 'portugues',
    subjectName: 'Língua Portuguesa',
    title: 'Crase, Regência Verbal e Nominal',
    legalBasis: 'Norma-padrão e reescrita de frases',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_port_03',
    subjectId: 'portugues',
    subjectName: 'Língua Portuguesa',
    title: 'Concordância, Colocação Pronominal e Pontuação',
    legalBasis: 'Morfossintaxe e conectivos',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },

  // Direito Constitucional
  {
    id: 'ed_const_01',
    subjectId: 'constitucional',
    subjectName: 'Direito Constitucional',
    title: 'Direitos e Garantias Individuais (Inviolabilidade, Prisões e Remédios)',
    legalBasis: 'CF/88 Art. 5º, incisos XI, XII, LXI–LXVIII',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_const_02',
    subjectId: 'constitucional',
    subjectName: 'Direito Constitucional',
    title: 'Segurança Pública: Competências da PF, PRF, PC, PM e Polícia Penal',
    legalBasis: 'CF/88 Art. 144 e EC nº 104/2019',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_const_03',
    subjectId: 'constitucional',
    subjectName: 'Direito Constitucional',
    title: 'Administração Pública Constitucional e Servidores Militares',
    legalBasis: 'CF/88 Arts. 37, 42 e 142',
    incidence: 'Essencial',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },

  // Direito Administrativo
  {
    id: 'ed_adm_01',
    subjectId: 'administrativo',
    subjectName: 'Direito Administrativo',
    title: 'Princípios Expressos/Implícitos e Poderes (Polícia, Disciplinar, Hierárquico)',
    legalBasis: 'CF/88 Art. 37 e Doutrina Administrativa',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_adm_02',
    subjectId: 'administrativo',
    subjectName: 'Direito Administrativo',
    title: 'Atos Administrativos (Elementos, Atributos e Anulação vs Revogação)',
    legalBasis: 'Súmulas 346 e 473 STF · Lei 9.784/99',
    incidence: 'Alta incidência',
    careers: ['PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_adm_03',
    subjectId: 'administrativo',
    subjectName: 'Direito Administrativo',
    title: 'Responsabilidade Civil do Estado e Improbidade Administrativa',
    legalBasis: 'CF/88 Art. 37, § 6º · Lei 8.429/92 (alt. 14.230/21)',
    incidence: 'Essencial',
    careers: ['PC', 'PF', 'PRF', 'Polícia Penal'],
  },

  // Direito Penal
  {
    id: 'ed_pen_01',
    subjectId: 'penal',
    subjectName: 'Direito Penal',
    title: 'Teoria do Crime, Tipicidade, Ilicitude e Legítima Defesa Policial',
    legalBasis: 'CP Arts. 13 a 25 (Pacote Anticrime)',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_pen_02',
    subjectId: 'penal',
    subjectName: 'Direito Penal',
    title: 'Crimes contra a Pessoa e contra o Patrimônio',
    legalBasis: 'CP Arts. 121–129 e 155–180',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'Polícia Penal'],
  },
  {
    id: 'ed_pen_03',
    subjectId: 'penal',
    subjectName: 'Direito Penal',
    title: 'Crimes contra a Administração Pública (Peculato, Concussão, Corrupção)',
    legalBasis: 'CP Arts. 312 a 337',
    incidence: 'Alta incidência',
    careers: ['PC', 'PF', 'PRF', 'Polícia Penal'],
  },

  // Direito Processual Penal
  {
    id: 'ed_cpp_01',
    subjectId: 'processual-penal',
    subjectName: 'Direito Processual Penal',
    title: 'Inquérito Policial (Características, Prazos e Arquivamento)',
    legalBasis: 'CPP Arts. 4º a 23 e Lei 13.964/2019',
    incidence: 'Alta incidência',
    careers: ['PC', 'PF', 'Polícia Penal'],
  },
  {
    id: 'ed_cpp_02',
    subjectId: 'processual-penal',
    subjectName: 'Direito Processual Penal',
    title: 'Prisões: Flagrante, Preventiva, Temporária e Audiência de Custódia',
    legalBasis: 'CPP Arts. 282 a 316 · Lei 7.960/89',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_cpp_03',
    subjectId: 'processual-penal',
    subjectName: 'Direito Processual Penal',
    title: 'Provas, Busca e Apreensão e Cadeia de Custódia',
    legalBasis: 'CPP Arts. 155 a 158-F e 240 a 250',
    incidence: 'Alta incidência',
    careers: ['PC', 'PF', 'PRF'],
  },

  // Legislação Especial
  {
    id: 'ed_esp_01',
    subjectId: 'legislacao-especial',
    subjectName: 'Legislação Especial',
    title: 'Lei de Drogas (Tráfico, Privilegiado, Associação e Prazos)',
    legalBasis: 'Lei nº 11.343/2006',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_esp_02',
    subjectId: 'legislacao-especial',
    subjectName: 'Legislação Especial',
    title: 'Abuso de Autoridade, Tortura e Estatuto do Desarmamento',
    legalBasis: 'Leis 13.869/19, 9.455/97 e 10.826/03',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_esp_03',
    subjectId: 'legislacao-especial',
    subjectName: 'Legislação Especial',
    title: 'Lei Maria da Penha e Crimes Hediondos',
    legalBasis: 'Leis 11.340/06 (Art. 12-C) e 8.072/90',
    incidence: 'Essencial',
    careers: ['PM', 'PC', 'Polícia Penal'],
  },

  // Legislação Policial
  {
    id: 'ed_pol_01',
    subjectId: 'legislacao-policial',
    subjectName: 'Legislação Policial',
    title: 'Código de Trânsito Brasileiro e Resoluções CONTRAN',
    legalBasis: 'CTB Arts. 165-A, 302 a 312',
    incidence: 'Alta incidência',
    careers: ['PRF', 'PM'],
  },
  {
    id: 'ed_pol_02',
    subjectId: 'legislacao-policial',
    subjectName: 'Legislação Policial',
    title: 'Lei de Execução Penal (Regimes, Remição e Faltas Disciplinares)',
    legalBasis: 'Lei nº 7.210/1984 (Art. 126)',
    incidence: 'Alta incidência',
    careers: ['Polícia Penal', 'PC'],
  },
  {
    id: 'ed_pol_03',
    subjectId: 'legislacao-policial',
    subjectName: 'Legislação Policial',
    title: 'SUSP e Investigação Criminal pelo Delegado',
    legalBasis: 'Leis 13.675/18 e 12.830/13',
    incidence: 'Essencial',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },

  // Direitos Humanos
  {
    id: 'ed_dh_01',
    subjectId: 'direitos-humanos',
    subjectName: 'Direitos Humanos',
    title: 'Uso Diferenciado da Força, Algemas e Instrumentos de Menor Potencial Ofensivo',
    legalBasis: 'Lei 13.060/14 · SV 11 STF · Portaria 4.226/10',
    incidence: 'Alta incidência',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_dh_02',
    subjectId: 'direitos-humanos',
    subjectName: 'Direitos Humanos',
    title: 'DUDH, Pacto de San José da Costa Rica e Regras de Mandela',
    legalBasis: 'RE 466.343 STF · ONU',
    incidence: 'Essencial',
    careers: ['PM', 'PC', 'PRF', 'Polícia Penal'],
  },

  // Informática, RLM, Matemática & Atualidades
  {
    id: 'ed_inf_01',
    subjectId: 'informatica',
    subjectName: 'Informática',
    title: 'Segurança da Informação, Redes, Nuvem e Banco de Dados',
    legalBasis: 'Criptografia, Malware, SQL e TCP/IP',
    incidence: 'Alta incidência',
    careers: ['PC', 'PF', 'PRF'],
  },
  {
    id: 'ed_rlm_01',
    subjectId: 'raciocinio-logico',
    subjectName: 'Raciocínio Lógico',
    title: 'Proposições, Equivalências Lógicas, Negação e Probabilidade',
    legalBasis: 'Leis de De Morgan e Análise Combinatória',
    incidence: 'Alta incidência',
    careers: ['PC', 'PF', 'PRF', 'PM'],
  },
  {
    id: 'ed_mat_01',
    subjectId: 'matematica',
    subjectName: 'Matemática',
    title: 'Porcentagem, Razão/Proporção, Regra de Três e Geometria Básica',
    legalBasis: 'Matemática Aplicada a Concursos',
    incidence: 'Essencial',
    careers: ['PM', 'PRF', 'Polícia Penal'],
  },
  {
    id: 'ed_atu_01',
    subjectId: 'atualidades',
    subjectName: 'Atualidades',
    title: 'Crimes Cibernéticos, Bodycams, Fronteiras, COAF e LGPD na Segurança Pública',
    legalBasis: 'Lei 14.155/21 e Lei 13.709/18 (Art. 4º)',
    incidence: 'Complementar',
    careers: ['PM', 'PC', 'PF', 'PRF', 'Polícia Penal'],
  },
];
