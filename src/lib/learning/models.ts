export const DEFAULT_TEACHER_MODEL_ID = 'google/gemma-4-26b-a4b-it:free' as const;

export const TEACHER_MODELS = [
  {
    id: DEFAULT_TEACHER_MODEL_ID,
    provider: 'openrouter',
    brand: 'google',
    name: 'Gemma 4 26B A4B',
    description: 'Modelo principal para explicações e conversas gerais.',
    badge: 'IA principal',
    apiAvailable: true,
  },
  {
    id: 'nvidia/nemotron-3.5-bolt-e4b',
    provider: 'nvidia',
    brand: 'nvidia',
    name: 'Nemotron 3.5 Bolt E4B',
    description: 'Opção NVIDIA compacta para respostas rápidas e chat.',
    badge: 'NVIDIA NIM',
    apiAvailable: true,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    provider: 'nvidia',
    brand: 'nvidia',
    name: 'Nemotron 3.5 Super VL 120B',
    description: 'Equilíbrio recomendado para aulas, raciocínio e conteúdo multimodal.',
    badge: 'Recomendado',
    apiAvailable: true,
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    provider: 'nvidia',
    brand: 'nvidia',
    name: 'Nemotron 3.5 Lightning 30B A3B',
    description: 'Resposta rápida para conversa e feedback formativo.',
    badge: 'Mais rápido',
    apiAvailable: true,
  },
  {
    id: 'nvidia/nemotron-3-nano-30b-a3b',
    provider: 'nvidia',
    brand: 'nvidia',
    name: 'Nemotron 3 Nano 30B A3B',
    description: 'Modelo MoE eficiente para respostas ágeis e raciocínio.',
    badge: 'Rápido',
    apiAvailable: true,
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b',
    provider: 'nvidia',
    brand: 'nvidia',
    name: 'Nemotron 3 Ultra 550B A55B',
    description: 'Raciocínio avançado, tarefas complexas e português brasileiro.',
    badge: 'Raciocínio avançado',
    apiAvailable: true,
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    provider: 'nvidia',
    brand: 'moonshot',
    name: 'Kimi K3.1 Pro',
    description: 'Raciocínio avançado para programação, agentes e modelagem 3D.',
    badge: 'NVIDIA NIM',
    apiAvailable: true,
  },
  {
    id: 'glm-4.7-flash',
    provider: 'zai',
    brand: 'zai',
    name: 'GLM-4.7-Flash',
    description: 'Modelo gratuito para aulas e conversa.',
    badge: 'Gratuito',
    apiAvailable: true,
  },
  {
    id: 'glm-4.5-flash',
    provider: 'zai',
    brand: 'zai',
    name: 'GLM-4.5-Flash',
    description: 'Alternativa gratuita para respostas.',
    badge: 'Gratuito',
    apiAvailable: true,
  },
  {
    id: 'recursive/flint-v1.1:free',
    provider: 'openrouter',
    brand: 'recursive',
    name: 'Flint 1.1',
    description: 'Modelo especializado em programação e tarefas de engenharia.',
    badge: 'Programação',
    apiAvailable: true,
  },
  {
    id: 'particle-ai/particle-1:free',
    provider: 'openrouter',
    brand: 'particle',
    name: 'Particle-1',
    description: 'Modelo voltado a agentes, ferramentas e tarefas em várias etapas.',
    badge: 'Agentes e ferramentas',
    apiAvailable: true,
  },
  {
    id: 'liquid/lfm-3-1.7b',
    provider: 'openrouter',
    brand: 'liquid',
    name: 'LFM3 1.7B',
    description: 'Modelo compacto para solicitações simples e respostas rápidas.',
    badge: 'Tarefas simples',
    apiAvailable: true,
  },
  {
    id: '@cf/ibm-granite/granite-4.0-h-micro',
    provider: 'cloudflare',
    brand: 'ibm',
    name: 'Granite 4 Micro (Workers AI)',
    description: 'Modelo leve; 1.542 neurônios/M entrada e 10.158/M saída.',
    badge: 'Mais econômico',
    apiAvailable: true,
  },
  {
    id: '@cf/google/gemma-4-26b-a4b-it',
    provider: 'cloudflare',
    brand: 'google',
    name: 'Gemma 4 26B (Workers AI)',
    description: 'Modelo geral com raciocínio; 9.091 neurônios/M entrada e 27.273/M saída.',
    badge: 'IA principal',
    apiAvailable: true,
  },
  {
    id: '@cf/openai/gpt-oss-20b',
    provider: 'cloudflare',
    brand: 'openai',
    name: 'GPT-OSS 20B (Workers AI)',
    description: 'Raciocínio e chamadas de função; 18.182 neurônios/M entrada e 27.273/M saída.',
    badge: 'Raciocínio',
    apiAvailable: true,
  },
  {
    id: '@cf/qwen/qwen3.8-27b',
    provider: 'cloudflare',
    brand: 'qwen',
    name: 'Qwen 3.8 27B (Workers AI)',
    description: 'Raciocínio, visão e ferramentas; 40.909 neurônios/M entrada e 290.909/M saída.',
    badge: 'Visão e ferramentas',
    apiAvailable: true,
  },
] as const;

export type GeminiTeacherModelId = `gemini/${string}`;

export type GeminiTeacherModel = {
  id: GeminiTeacherModelId;
  provider: 'gemini';
  name: string;
  description: string;
  badge: 'Gemini API';
  apiAvailable: true;
};

export type TeacherProvider = 'nvidia' | 'zai' | 'openrouter' | 'cloudflare';
export type TeacherModelOption = (typeof TEACHER_MODELS)[number];
export type TeacherModelBrand = (typeof TEACHER_MODELS)[number]['brand'];
export type TeacherModelId = (typeof TEACHER_MODELS)[number]['id'];
export type AvailableTeacherModelId = Extract<
  (typeof TEACHER_MODELS)[number],
  { apiAvailable: true }
>['id'];

export const isGeminiTeacherModelId = (value: unknown): value is GeminiTeacherModelId =>
  typeof value === 'string' && /^gemini\/[A-Za-z0-9._-]+$/.test(value);

export const isAvailableTeacherModelId = (value: unknown): value is AvailableTeacherModelId =>
  TEACHER_MODELS.some((model) => model.id === value && model.apiAvailable);
