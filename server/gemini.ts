import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const TUTOR_SYSTEM_INSTRUCTION = `Você é o Tutor Sentinela, especialista em concursos policiais brasileiros (PM, PC, PF, PRF, Polícia Penal e Guardas).
Responda sempre em português do Brasil (pt-BR), com rigor jurídico atualizado (Constituição Federal, CP, CPP, Leis Penais Especiais, Direito Administrativo, Português, Raciocínio Lógico e Informática), linguagem clara, objetiva e disciplinada.
Nunca invente números de súmulas ou artigos de lei se não tiver certeza absoluta.`;

export async function askAiTutor(prompt: string, context?: string): Promise<string> {
  const ai = getClient();
  const fullPrompt = context ? `Contexto do estudante:\n${context}\n\nPergunta:\n${prompt}` : prompt;
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: fullPrompt,
    config: {
      systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  return (response.text ?? '').trim() || 'Não foi possível gerar uma resposta no momento.';
}

export async function explainQuestionWithAi(input: {
  statement: string;
  options: string[];
  correctIndex: number;
  selectedIndex?: number;
  subjectName: string;
  topic: string;
}): Promise<string> {
  const ai = getClient();
  const letters = ['A', 'B', 'C', 'D', 'E'];
  const optionsText = input.options.map((opt, idx) => `${letters[idx]}) ${opt}`).join('\n');
  const studentChoice =
    typeof input.selectedIndex === 'number'
      ? `O candidato marcou a alternativa ${letters[input.selectedIndex]}.`
      : 'O candidato pediu uma explicação preventiva da questão.';

  const prompt = `Disciplina: ${input.subjectName} — Assunto: ${input.topic}
Enunciado: ${input.statement}

Alternativas:
${optionsText}

Gabarito oficial: ${letters[input.correctIndex]}
${studentChoice}

Explique de forma didática e direta:
1) Por que a alternativa ${letters[input.correctIndex]} está correta (com base legal ou regra aplicável).
2) O erro específico das demais alternativas (especialmente da marcada pelo candidato, se diferente).
3) Uma dica rápida de memorização para a prova policial.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  return (response.text ?? '').trim();
}

export async function generateTopicSummaryWithAi(subjectName: string, topic: string, targetCareer: string): Promise<string> {
  const ai = getClient();
  const prompt = `Crie um resumo tático de alto rendimento sobre "${topic}" na disciplina de ${subjectName}, focado no concurso de ${targetCareer}.
Estruture com:
- Conceito central em 2 frases
- Pontos mais cobrados em prova (pegadinhas de banca)
- Base legal / regras essenciais
- 3 itens de revisão rápida (checklist mental).`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  return (response.text ?? '').trim();
}

export async function generateSmartStudyPlanWithAi(input: {
  targetCareer: string;
  dailyHours: number;
  prioritySubjects: string[];
  weakTopics: string[];
}): Promise<{
  aiSummary: string;
  tasks: Array<{
    dayLabel: string;
    subjectName: string;
    topic: string;
    durationMin: number;
    taskType: 'questoes' | 'teoria' | 'revisao' | 'simulado';
  }>;
}> {
  const ai = getClient();
  const prompt = `Monte um plano de estudos semanal realista para candidato à carreira policial: ${input.targetCareer}.
Horas disponíveis por dia: ${input.dailyHours}h (${Math.round(input.dailyHours * 60)} min/dia).
Matérias prioritárias: ${input.prioritySubjects.join(', ') || 'Todas as básicas policiais'}.
Pontos fracos identificados no caderno de erros: ${input.weakTopics.join(', ') || 'Ainda sem histórico de erros'}.

Gere de 7 a 12 blocos táticos distribuídos de Segunda a Domingo, mesclando teoria, questões, revisão de erros e simulado, além de uma orientação estratégica objetiva.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          aiSummary: {
            type: Type.STRING,
            description: 'Diagnóstico estratégico e recomendações de revisão em até 600 caracteres.',
          },
          tasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dayLabel: { type: Type.STRING, description: 'Dia da semana (ex: Segunda, Terça...)' },
                subjectName: { type: Type.STRING },
                topic: { type: Type.STRING },
                durationMin: { type: Type.INTEGER },
                taskType: { type: Type.STRING, description: 'questoes | teoria | revisao | simulado' },
              },
              required: ['dayLabel', 'subjectName', 'topic', 'durationMin', 'taskType'],
            },
          },
        },
        required: ['aiSummary', 'tasks'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    aiSummary?: string;
    tasks?: Array<{
      dayLabel: string;
      subjectName: string;
      topic: string;
      durationMin: number;
      taskType: string;
    }>;
  };

  const validTypes = new Set(['questoes', 'teoria', 'revisao', 'simulado']);
  return {
    aiSummary: parsed.aiSummary || 'Plano semanal otimizado para constância e revisão de pontos fracos.',
    tasks: (parsed.tasks || []).slice(0, 14).map((t) => ({
      dayLabel: String(t.dayLabel || 'Segunda'),
      subjectName: String(t.subjectName || 'Direito Penal'),
      topic: String(t.topic || 'Revisão dirigida'),
      durationMin: Math.max(20, Math.min(240, Number(t.durationMin) || 45)),
      taskType: (validTypes.has(t.taskType) ? t.taskType : 'questoes') as 'questoes' | 'teoria' | 'revisao' | 'simulado',
    })),
  };
}

export async function generateTrainingQuestionsWithAi(input: {
  subjectName: string;
  topic: string;
  difficulty: 'Fácil' | 'Médio' | 'Difícil';
  count: number;
}): Promise<
  Array<{
    statement: string;
    options: [string, string, string, string, string];
    correctIndex: number;
    explanation: string;
  }>
> {
  const ai = getClient();
  const safeCount = Math.max(1, Math.min(5, input.count));
  const prompt = `Crie ${safeCount} questão(ões) INÉDITAS de treinamento (nunca finja que são de prova oficial) para concursos policiais no Brasil.
Disciplina: ${input.subjectName}
Assunto: ${input.topic}
Dificuldade: ${input.difficulty}
Cada questão deve ter enunciado claro, exatamente 5 alternativas (A a E), índice da resposta correta (0 a 4) e explicação detalhada.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            statement: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['statement', 'options', 'correctIndex', 'explanation'],
        },
      },
    },
  });

  const raw = (response.text ?? '[]').trim();
  const parsed = JSON.parse(raw) as Array<{
    statement: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;

  return parsed.slice(0, safeCount).map((q) => {
    const opts = (q.options || []).slice(0, 5);
    while (opts.length < 5) opts.push('Nenhuma das anteriores.');
    return {
      statement: String(q.statement),
      options: opts as [string, string, string, string, string],
      correctIndex: Math.max(0, Math.min(4, Number(q.correctIndex) || 0)),
      explanation: String(q.explanation),
    };
  });
}
