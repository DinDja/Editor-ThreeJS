import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeAiText } from './richText.ts';
import { DEFAULT_TEACHER_MODEL_ID, isAvailableTeacherModelId, TEACHER_MODELS } from './models.ts';
import { normalizeLearningProject, normalizeLearningResearch, normalizeTeacherResponse } from './types.ts';

test('teacher model availability rejects unregistered Gemini IDs', () => {
  assert.equal(isAvailableTeacherModelId('gemini/gemini-2.5-flash'), false);
  assert.equal(isAvailableTeacherModelId('glm-4.7-flash'), true);
});

test('teacher selector includes the requested OpenRouter and Cloudflare model IDs', () => {
  const expectedOpenRouterModels = [
    'google/gemma-4-26b-a4b-it:free',
    'recursive/flint-v1.1:free',
    'particle-ai/particle-1:free',
    'liquid/lfm-3-1.7b',
  ];
  const expectedCloudflareModels = [
    '@cf/ibm-granite/granite-4.0-h-micro',
    '@cf/google/gemma-4-26b-a4b-it',
    '@cf/openai/gpt-oss-20b',
    '@cf/qwen/qwen3.8-27b',
  ];
  const expectedModels = [...expectedOpenRouterModels, ...expectedCloudflareModels];

  assert.equal(DEFAULT_TEACHER_MODEL_ID, expectedOpenRouterModels[0]);
  for (const modelId of expectedModels) {
    assert.equal(isAvailableTeacherModelId(modelId), true, `${modelId} should be selectable`);
  }
  assert.equal(new Set(TEACHER_MODELS.map((model) => model.id)).size, TEACHER_MODELS.length);
  assert.equal(TEACHER_MODELS.find((model) => model.id === expectedOpenRouterModels[1])?.badge, 'Programação');
  assert.equal(TEACHER_MODELS.find((model) => model.id === expectedOpenRouterModels[2])?.badge, 'Agentes e ferramentas');
  assert.equal(TEACHER_MODELS.find((model) => model.id === expectedOpenRouterModels[3])?.badge, 'Tarefas simples');
  assert.deepEqual(
    TEACHER_MODELS.filter((model) => model.provider === 'cloudflare').map((model) => model.id),
    expectedCloudflareModels,
  );
  assert.ok(TEACHER_MODELS.filter((model) => model.provider === 'cloudflare').every((model) => model.id.startsWith('@cf/')));
  for (const modelId of [
    'google/gemini-4-hydrogen',
    'z-ai/glm-5.3',
    'cloudflare/moonshotai/kimi-k3.1-pro',
    '@cf/zai-org/glm-5.3',
    '@cf/deepseek-ai/deepseek-v4.1-flash-1017',
    '@cf/meta/llama-3.2-3b-instruct',
    '@cf/qwen/qwen3-30b-a3b-fp8',
  ]) {
    assert.equal(isAvailableTeacherModelId(modelId), false, `${modelId} should not be selectable`);
  }
  assert.equal(
    normalizeLearningProject({ modelId: '@cf/zai-org/glm-5.3' }).modelId,
    DEFAULT_TEACHER_MODEL_ID,
  );

  const expectedBrands = {
    [expectedOpenRouterModels[0]]: 'google',
    [expectedOpenRouterModels[1]]: 'recursive',
    [expectedOpenRouterModels[2]]: 'particle',
    [expectedOpenRouterModels[3]]: 'liquid',
    [expectedCloudflareModels[0]]: 'ibm',
    [expectedCloudflareModels[1]]: 'google',
    [expectedCloudflareModels[2]]: 'openai',
    [expectedCloudflareModels[3]]: 'qwen',
  };
  for (const [modelId, brand] of Object.entries(expectedBrands)) {
    assert.equal(TEACHER_MODELS.find((model) => model.id === modelId)?.brand, brand);
  }
  assert.ok(TEACHER_MODELS.every((model) => typeof model.brand === 'string'));
});

test('rich text restores JSON-corrupted LaTeX commands and delimiters', () => {
  const broken = 'Calcule $2\times 2$ e use $\frac{1}{2}$. Compare $a \neq b$. Veja também \\(x^2\\) e \\[x+y\\].';
  const normalized = normalizeAiText(broken);

  assert.match(normalized, /\$2\\times 2\$/);
  assert.match(normalized, /\$\\frac\{1\}\{2\}\$/);
  assert.match(normalized, /\$a \\neq b\$/);
  assert.match(normalized, /\$x\^2\$/);
  assert.match(normalized, /\$\$x\+y\$\$/);
});

test('teacher response keeps only registered editor actions', () => {
  const response = normalizeTeacherResponse({
    reply: 'Vamos investigar as formas.',
    lesson: {
      title: 'Sólidos',
      subjectId: 'mathematics',
      subjectName: 'Matemática',
      topic: 'Geometria espacial',
      level: 'beginner',
      explanation: 'Um sólido geométrico ocupa espaço e possui três dimensões. O cubo tem faces quadradas, enquanto a esfera apresenta uma superfície curva. Comparar essas propriedades permite classificar os objetos pela forma e compreender como as dimensões se relacionam.',
      steps: [{ id: 'step-1', title: 'Observe', content: 'Compare os objetos.', kind: 'explanation' }],
      actions: [
        { id: 'unsafe', type: 'run_script', label: 'Executar código', description: 'Código arbitrário.' },
        { id: 'geometry', type: 'geometry_demo', label: 'Ver sólidos', description: 'Criar sólidos conhecidos.' },
      ],
    },
  });

  assert.equal(response.lesson?.actions.length, 1);
  assert.equal(response.lesson?.actions[0].type, 'geometry_demo');
  assert.match(response.lesson?.explanation ?? '', /três dimensões/);
  assert.equal(response.lesson?.mindMap.label, 'Geometria espacial');
  assert.ok((response.lesson?.mindMap.children.length ?? 0) > 0);
});

test('teacher response limits lesson content and rejects empty replies', () => {
  const response = normalizeTeacherResponse({
    reply: 'Sua aula está pronta.',
    lesson: {
      steps: Array.from({ length: 12 }, (_, index) => ({ id: `step-${index}`, title: `Etapa ${index}`, content: 'Observe e descreva.' })),
      questions: Array.from({ length: 8 }, (_, index) => ({ id: `question-${index}`, prompt: `Pergunta ${index}` })),
    },
  });

  assert.equal(response.lesson?.steps.length, 8);
  assert.equal(response.lesson?.questions.length, 6);
  assert.throws(() => normalizeTeacherResponse({ reply: '   ' }), /resposta vazia/i);
});

test('teacher response keeps model and failover telemetry', () => {
  const response = normalizeTeacherResponse({
    reply: 'A resposta veio de uma alternativa segura.',
    modelInfo: {
      requestedModelId: 'nvidia/primary',
      requestedModelName: 'Modelo escolhido',
      respondedModelId: 'glm-4.7-flash',
      respondedModelName: 'GLM-4.7-Flash',
      didFailover: true,
      failedAttempts: [{
        modelId: 'nvidia/primary',
        modelName: 'Modelo escolhido',
        provider: 'nvidia',
        reasonCode: 'provider_timeout',
      }],
    },
  });

  assert.equal(response.modelInfo?.respondedModelName, 'GLM-4.7-Flash');
  assert.equal(response.modelInfo?.didFailover, true);
  assert.equal(response.modelInfo?.failedAttempts[0].reasonCode, 'provider_timeout');
});

test('teacher response normalizes lesson updates for the right panel', () => {
  const response = normalizeTeacherResponse({
    reply: 'Atualizei a aula.',
    lessonUpdate: {
      explanation: 'Uma explicação ampliada com mais contexto, exemplos e relações entre os conceitos para apoiar o estudo.',
      addQuestions: [{ id: 'new-question', prompt: 'Como você explicaria essa relação?', learningObjective: 'Conectar ideias.' }],
      mindMap: {
        id: 'mind-map-root',
        label: 'Tema central',
        summary: 'Visão geral.',
        children: [{ id: 'branch-1', label: 'Ramo novo', summary: 'Detalhe.', children: [] }],
      },
    },
  });

  assert.equal(response.lessonUpdate?.addQuestions.length, 1);
  assert.equal(response.lessonUpdate?.mindMap?.children[0].label, 'Ramo novo');
});

test('teacher lesson keeps safe researched resources for the lesson cards', () => {
  const response = normalizeTeacherResponse({
    reply: 'Encontrei materiais para continuar estudando.',
    research: {
      query: 'Física: Gravidade',
      providers: ['YouTube', 'Wikipedia'],
      resources: [
        { id: 'video-1', provider: 'YouTube', kind: 'video', title: 'Aula sobre gravidade', description: 'Uma explicação visual.', url: 'https://www.youtube.com/watch?v=abc123' },
        { id: 'unsafe', provider: 'Web', kind: 'reference', title: 'Script', description: 'não deve passar', url: 'javascript:alert(1)' },
      ],
    },
    lesson: {
      explanation: 'A gravidade é uma interação fundamental que influencia o movimento dos corpos e pode ser observada em situações cotidianas e experimentos didáticos.\n\nEla será explorada com exemplos e perguntas ao longo da aula para conectar o conceito à cena 3D.',
      steps: [{ id: 'step-1', title: 'Observe', content: 'Compare os movimentos.', kind: 'explanation' }],
      resources: [{ id: 'video-1', provider: 'YouTube', kind: 'video', title: 'Aula sobre gravidade', description: 'Uma explicação visual.', url: 'https://www.youtube.com/watch?v=abc123' }],
    },
  });

  assert.equal(response.research?.resources.length, 1);
  assert.equal(response.lesson?.resources?.[0].provider, 'YouTube');
});

test('learning research keeps multiple Wikipedia article excerpts', () => {
  const longExcerpt = `${'Conceito completo. '.repeat(900)}Frase interrompida`;
  const research = normalizeLearningResearch({
    query: 'Geografia: Placas tectônicas e terremotos',
    resources: [],
    wikipediaArticles: Array.from({ length: 4 }, (_, index) => ({
      title: `Artigo ${index + 1}`,
      url: `https://pt.wikipedia.org/wiki/Artigo_${index + 1}`,
      excerpt: index === 0 ? longExcerpt : `Trecho completo do artigo ${index + 1}.`,
      images: [],
    })),
    sourceArticles: [{
      provider: 'Brasil Escola',
      title: 'Artigo relacionado',
      url: 'https://brasilescola.uol.com.br/geografia/artigo-relacionado.htm',
      excerpt: 'Trecho completo. Esta frase foi interrompida...',
      images: [],
    }],
  });

  assert.equal(research?.wikipediaArticles?.length, 3);
  assert.ok((research?.wikipediaArticles?.[0].excerpt.length ?? 14000) < 14000);
  assert.match(research?.wikipediaArticles?.[0].excerpt ?? '', /completo\.$/);
  assert.equal(research?.sourceArticles?.[0].excerpt, 'Trecho completo.');
  assert.equal(research?.wikipediaArticles?.[2].title, 'Artigo 3');
});

test('teacher mind map normalizes memory-oriented node kinds', () => {
  const response = normalizeTeacherResponse({
    reply: 'Mapa pronto.',
    lesson: {
      explanation: 'A fotossíntese converte luz em energia química e conecta a planta ao ambiente.',
      steps: [{ id: 'step-1', title: 'Observe', content: 'Acompanhe o processo.', kind: 'explanation' }],
      mindMap: {
        id: 'mind-map-root',
        label: 'Fotossíntese',
        summary: 'Como a planta produz energia a partir da luz.',
        kind: 'concept',
        children: [
          { id: 'definition', label: 'O que é?', summary: 'Processo de conversão de luz em energia.', kind: 'definição', children: [] },
          { id: 'memory', label: 'Gancho', summary: 'Luz + água + gás carbônico.', kind: 'mnemonic', children: [] },
          { id: 'unknown', label: 'Outro', summary: 'Detalhe.', kind: 'weird', children: [] },
        ],
      },
    },
  });

  const children = response.lesson?.mindMap.children ?? [];
  assert.equal(children[0].kind, 'definition');
  assert.equal(children[1].kind, 'memory');
  assert.equal(children[2].kind, 'concept');
});

test('learning project migration keeps mind map marks and notes', () => {
  const migrated = normalizeLearningProject({
    currentSession: {
      topic: 'Fotossíntese',
      mindMapMarks: { 'node-1': 'mastered', 'node-2': 'review', 'node-3': 'invalid' },
      mindMapNotes: { 'node-1': 'luz + água + gás carbônico', 'node-2': '' },
    },
  });

  assert.deepEqual(migrated.currentSession?.mindMapMarks, { 'node-1': 'mastered', 'node-2': 'review' });
  assert.deepEqual(migrated.currentSession?.mindMapNotes, { 'node-1': 'luz + água + gás carbônico' });
});

test('learning project migration keeps valid progress and filters invalid messages', () => {
  const migrated = normalizeLearningProject({
    currentSession: {
      id: 'session-1',
      subjectId: 'physics',
      subjectName: 'Física',
      topic: 'Gravidade',
      level: 'intermediate',
      status: 'paused',
      completedStepIds: ['step-1'],
      completedQuestionIds: ['question-1'],
      appliedActionIds: ['gravity'],
      startedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:10:00.000Z',
    },
    messages: [
      {
        id: 'good',
        role: 'teacher',
        content: 'A massa não alterou a aceleração.',
        createdAt: '2026-01-01T00:01:00.000Z',
        modelInfo: {
          requestedModelId: 'nvidia/primary',
          requestedModelName: 'Escolhido',
          respondedModelId: 'zai/fallback',
          respondedModelName: 'Fallback',
          didFailover: true,
          failedAttempts: [{ modelId: 'nvidia/primary', modelName: 'Escolhido', provider: 'nvidia', reasonCode: 'provider_timeout' }],
        },
      },
      { id: 'invalid', role: 'system', content: 'não aceito', createdAt: '2026-01-01T00:02:00.000Z' },
    ],
    history: [],
  });

  assert.equal(migrated.currentSession?.status, 'paused');
  assert.deepEqual(migrated.currentSession?.completedQuestionIds, ['question-1']);
  assert.deepEqual(migrated.currentSession?.appliedActionIds, ['gravity']);
  assert.equal(migrated.messages.length, 1);
  assert.equal(migrated.messages[0].modelInfo?.respondedModelName, 'Fallback');
});
