'use client';

import Image from 'next/image';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  CircleCheck,
  ExternalLink,
  FlaskConical,
  FolderOpen,
  Globe2,
  GraduationCap,
  Lightbulb,
  LoaderCircle,
  MessageCircle,
  Play,
  Rocket,
  Send,
  Sprout,
  type LucideIcon,
} from 'lucide-react';
import {
  TEACHER_MODELS,
  type AvailableTeacherModelId,
  type TeacherModelBrand,
  type TeacherModelOption,
  type TeacherProvider,
} from '@/lib/learning/models';
import { isExplicit3DModelRequest } from '@/lib/learning/modelIntent';
import { LEARNING_SUBJECTS, findLearningSubject } from '@/lib/learning/subjects';
import { buildEditableMeshFromAiData } from '@/lib/aiMeshEnhancer';
import {
  normalizeTeacherResponse,
  type LearningLevel,
  type LearningMessage,
  type LearningProjectState,
  type LearningResearch,
  type LearningResource,
  type LearningSourceArticle,
  type LearningSessionSummary,
  type TeacherActionSuggestion,
  type TeacherApiResponse,
  type TeacherLessonPlan,
  type TeacherLessonUpdate,
  type TeacherQuestion,
  type TeacherRequest,
  type LearningWikipediaArticle,
} from '@/lib/learning/types';
import LearningMindMap from './LearningMindMap';
import LearningStudentLoader from './LearningStudentLoader';
import LearningSubjectRadialSelector from './LearningSubjectRadialSelector';
import { LearningRichText } from './LearningRichText';
import { useEditorStore } from '@/store/editorStore';
import { useExperienceStore } from '@/store/experienceStore';
import { useHistoryStore } from '@/store/historyStore';
import { useLearningStore } from '@/store/learningStore';
import { useMaterialStore } from '@/store/materialStore';
import { usePhysicsStore } from '@/store/physicsStore';
import { useSceneStore } from '@/store/sceneStore';
import { DEFAULT_PHYSICS_CONFIG, type EditorMaterial, type PrimitiveKind, type ScenePhysicsConfig, type Vec3 } from '@/store/types';

type GeneratedMesh = {
  name: string;
  vertices: Vec3[];
  faces: [number, number, number][];
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  visible: boolean;
  parentName?: string;
  material: Partial<Pick<EditorMaterial,
    | 'color'
    | 'metalness'
    | 'roughness'
    | 'emissive'
    | 'emissiveIntensity'
    | 'opacity'
    | 'textureRepeatX'
    | 'textureRepeatY'
    | 'textureOffsetX'
    | 'textureOffsetY'
    | 'textureRotation'
  >>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isVec3 = (value: unknown): value is Vec3 =>
  Array.isArray(value)
  && value.length === 3
  && value.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate));

const isTriangle = (value: unknown): value is [number, number, number] =>
  Array.isArray(value)
  && value.length === 3
  && value.every((index) => typeof index === 'number' && Number.isInteger(index));

const boundedNumber = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : undefined;

const normalizeGeneratedMesh = (value: unknown, index: number): GeneratedMesh => {
  if (!isRecord(value) || typeof value.name !== 'string' || !value.name.trim()) {
    throw new Error(`A malha ${index + 1} retornada pela IA não tem um nome válido.`);
  }

  const vertices = value.vertices;
  const faces = value.faces;
  if (!Array.isArray(vertices) || !vertices.every(isVec3)
    || !Array.isArray(faces) || !faces.every(isTriangle)) {
    throw new Error(`A malha "${value.name}" retornada pela IA está incompleta.`);
  }

  if (vertices.length < 8 || faces.length < 4
    || faces.some((face) => face.some((vertexIndex) => vertexIndex < 0 || vertexIndex >= vertices.length))) {
    throw new Error(`A malha "${value.name}" não contém geometria 3D válida.`);
  }

  const materialSource = isRecord(value.material) ? value.material : {};
  const material: GeneratedMesh['material'] = {};
  for (const key of ['color', 'emissive'] as const) {
    const color = materialSource[key];
    if (typeof color === 'string' && /^#([0-9a-f]{6})$/i.test(color)) material[key] = color;
  }
  const materialNumberRanges = {
    metalness: [0, 1],
    roughness: [0, 1],
    emissiveIntensity: [0, 5],
    opacity: [0, 1],
    textureRepeatX: [0.1, 8],
    textureRepeatY: [0.1, 8],
    textureOffsetX: [-2, 2],
    textureOffsetY: [-2, 2],
    textureRotation: [-Math.PI, Math.PI],
  } as const;
  for (const [key, [min, max]] of Object.entries(materialNumberRanges) as Array<
    [keyof typeof materialNumberRanges, readonly [number, number]]
  >) {
    const parsed = boundedNumber(materialSource[key], min, max);
    if (parsed !== undefined) material[key] = parsed;
  }

  return {
    name: value.name.trim(),
    vertices,
    faces,
    position: isVec3(value.position) ? value.position : [0, 0.5, 0],
    rotation: isVec3(value.rotation) ? value.rotation : [0, 0, 0],
    scale: isVec3(value.scale) ? value.scale : [1, 1, 1],
    visible: typeof value.visible === 'boolean' ? value.visible : true,
    ...(typeof value.parentName === 'string' ? { parentName: value.parentName } : {}),
    material,
  };
};

const parseGeneratedMeshes = (value: unknown): GeneratedMesh[] => {
  if (!isRecord(value) || !Array.isArray(value.objects) || value.objects.length === 0) {
    throw new Error('A IA não retornou objetos para montar a cena.');
  }
  return value.objects.map(normalizeGeneratedMesh);
};

const levelLabels: Record<LearningLevel, string> = {
  beginner: '1ª ano',
  intermediate: '2ª ano',
  advanced: '3ª ano',
};

const levelDetails: Record<LearningLevel, { description: string; tone: string; icon: LucideIcon }> = {
  beginner: {
    description: 'Primeiros contatos, com linguagem simples e exemplos do dia a dia.',
    tone: 'text-[#a33a33]',
    icon: Sprout,
  },
  intermediate: {
    description: 'Para quem já conhece o básico e quer aprofundar conceitos.',
    tone: 'text-slate-900',
    icon: GraduationCap,
  },
  advanced: {
    description: 'Rigor conceitual, nuances e desafios para ir além.',
    tone: 'text-amber-300',
    icon: Rocket,
  },
};

const quickPrompts = [
  'Explique com um exemplo do cotidiano.',
  'Dê uma pista sem entregar a resposta.',
  'Faça um mini quiz sobre isso.',
  'Como isso aparece em uma cena 3D?',
];

const TABUADA_TOPIC = 'Tabuada e divisão';
const POTENCIA_TOPIC = 'Potência e raiz quadrada';
const CONJUNTOS_TOPIC = 'Conjuntos e funções';

type MathLearningModule = {
  topic: string;
  label: string;
  src: string;
};

const MATH_LEARNING_MODULES: Record<string, MathLearningModule> = {
  [TABUADA_TOPIC]: {
    topic: TABUADA_TOPIC,
    label: 'Caderno de Contas · EJA',
    src: '/learning/tabuada/index.html',
  },
  [POTENCIA_TOPIC]: {
    topic: POTENCIA_TOPIC,
    label: 'Caderno de Potências · EJA',
    src: '/learning/potencia-raiz/index.html',
  },
  [CONJUNTOS_TOPIC]: {
    topic: CONJUNTOS_TOPIC,
    label: 'Caderno de Conjuntos · EJA',
    src: '/learning/conjuntos-funcoes/index.html',
  },
};

const stepKindLabels: Record<string, string> = {
  explanation: 'Entender',
  demonstration: 'Observar',
  practice: 'Praticar',
  reflection: 'Refletir',
};

type TeacherModelSelectorProps = {
  modelId: AvailableTeacherModelId;
  onModelChange: (modelId: AvailableTeacherModelId) => void;
};

const TeacherModelSelector = ({ modelId, onModelChange }: TeacherModelSelectorProps) => {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const models: TeacherModelOption[] = [...TEACHER_MODELS];
  const selectedModel = models.find((model) => model.id === modelId)
    ?? models[0];
  const providerName: Record<TeacherProvider, string> = {
    nvidia: 'NVIDIA · IA',
    zai: 'Z.AI · GLM',
    openrouter: 'OpenRouter',
    cloudflare: 'Cloudflare Workers AI',
  };
  const providerDetailName: Record<TeacherProvider, string> = {
    nvidia: 'NVIDIA Nemotron',
    zai: 'Z.AI GLM',
    openrouter: 'OpenRouter',
    cloudflare: 'Workers AI · cota gratuita',
  };
  const providerColor: Record<TeacherProvider, string> = {
    nvidia: 'text-[#76b900]',
    zai: 'text-slate-900',
    openrouter: 'text-[#7624f4]',
    cloudflare: 'text-[#f6821f]',
  };

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !detailsRef.current?.contains(event.target)) {
        detailsRef.current?.removeAttribute('open');
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, []);

  return (
    <details ref={detailsRef} className="relative">
      <summary
        aria-label={`Modelo do Coru: ${providerName[selectedModel.provider]} ${selectedModel.name}`}
        className="flex max-w-64 cursor-pointer list-none items-center gap-2 rounded-full border border-[#e8ded5] bg-[#fffdfa]/85 px-3 py-2 outline-none transition hover:border-[#d7b7ad] hover:bg-[#fffdfa] focus-visible:ring-2 focus-visible:ring-[#b93832]/35 [&::-webkit-details-marker]:hidden"
      >
        <AIModelBrandMark brand={selectedModel.brand} className="size-5 shrink-0" />
        <span className="min-w-0 text-left">
          <span className={`block text-[10px] font-semibold uppercase tracking-[0.1em] ${providerColor[selectedModel.provider]}`}>
            {providerName[selectedModel.provider]}
          </span>
          <span className="block truncate text-[12px] font-medium text-[#403a34]">{selectedModel.name}</span>
        </span>
        <ChevronDown size={14} className="shrink-0 text-[#81776c]" aria-hidden="true" />
      </summary>
      <div
        role="group"
        aria-label="Modelos de IA disponíveis para o Coru"
        className="absolute right-0 top-full z-[80] mt-2 max-h-[18rem] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto overflow-x-hidden rounded-[1.4rem_0.7rem_1.4rem_0.7rem] border border-[#e8ded5] bg-[#fffdfa] p-2 shadow-xl shadow-[#514438]/12"
      >
        <p className="px-2.5 pb-1.5 pt-2 text-[11px] font-semibold text-[#756d63]">
          Escolha o modelo
        </p>
        <p className="px-2.5 pb-2 text-[10px] leading-4 text-[#756d63]">
          Cota gratuita compartilhada pela conta: até 10.000 neurônios por dia.
        </p>
        {models.map((model) => (
          <button
            key={model.id}
            type="button"
            disabled={!model.apiAvailable}
            aria-pressed={model.id === selectedModel.id}
            onClick={() => {
              if (!model.apiAvailable) return;
              onModelChange(model.id);
              if (detailsRef.current) detailsRef.current.open = false;
            }}
            className={`flex w-full items-start gap-2.5 rounded-[1rem_0.55rem_1rem_0.55rem] px-2.5 py-3 text-left transition hover:bg-[#faf6f0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/35 disabled:cursor-not-allowed disabled:opacity-50 ${model.id === selectedModel.id ? 'bg-[#f8eee9]' : ''}`}
          >
            <AIModelBrandMark brand={model.brand} className="mt-0.5 size-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span className={`text-[9px] font-semibold uppercase tracking-[0.1em] ${providerColor[model.provider]}`}>
                  {providerDetailName[model.provider]}
                </span>
                <span className="rounded-full border border-[#e8ded5] bg-[#fffdfa] px-2 py-0.5 text-[10px] text-[#756d63]">{model.badge}</span>
              </span>
              <span className="mt-1 block text-[13px] font-semibold text-[#302d29]">{model.name}</span>
              <span className="mt-1 block text-[12px] leading-5 text-[#756d63]">{model.description}</span>
            </span>
            {model.id === selectedModel.id && <Check size={15} className="mt-1 shrink-0 text-[#b93832]" aria-label="Selecionado" />}
          </button>
        ))}
      </div>
    </details>
  );
};

type LearningLevelSelectorProps = {
  level: LearningLevel;
  onLevelChange: (level: LearningLevel) => void;
};

const LearningLevelSelector = ({ level, onLevelChange }: LearningLevelSelectorProps) => {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const SelectedIcon = levelDetails[level].icon;

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !detailsRef.current?.contains(event.target)) {
        detailsRef.current?.removeAttribute('open');
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, []);

  return (
    <details ref={detailsRef} className="relative w-full">
      <summary
        aria-label={`Nível do estudo: ${levelLabels[level]}`}
        className="flex h-12 w-full cursor-pointer list-none items-center gap-2.5 rounded-full border border-[#e4ddd3] bg-white/75 px-4 outline-none shadow-[0_8px_24px_-22px_rgba(43,34,27,0.45)] transition hover:border-[#bd6b60] focus-visible:ring-2 focus-visible:ring-[#b93832] [&::-webkit-details-marker]:hidden"
      >
        <span className={`flex size-7 shrink-0 items-center justify-center rounded-full bg-[#f5eee8] ${levelDetails[level].tone}`}>
          <SelectedIcon size={15} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-[#746d63]">Nível</span>
          <span className="block truncate text-[13px] font-medium text-[#302d29]">{levelLabels[level]}</span>
        </span>
        <ChevronDown size={15} className="shrink-0 text-[#746d63]" aria-hidden="true" />
      </summary>
      <div
        role="group"
        aria-label="Níveis de estudo disponíveis"
        className="absolute left-0 top-full z-[80] mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-[1.5rem_0.75rem_1.5rem_0.75rem] border border-white bg-[#fffdfa] p-2 shadow-xl shadow-[#302d29]/10"
      >
        <p className="px-3 pb-2 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#746d63]">
          Escolha o nível
        </p>
        {(Object.keys(levelDetails) as LearningLevel[]).map((option) => {
          const meta = levelDetails[option];
          const OptionIcon = meta.icon;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={option === level}
              onClick={() => {
                onLevelChange(option);
                if (detailsRef.current) detailsRef.current.open = false;
              }}
              className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#f7f1eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]"
            >
              <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[#f5eee8] ${meta.tone}`}>
                <OptionIcon size={15} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-[#302d29]">{levelLabels[option]}</span>
                <span className="mt-1 block text-[12px] leading-5 text-[#6f6b64]">{meta.description}</span>
              </span>
              {option === level && <Check size={15} className="mt-1 shrink-0 text-[#b93832]" aria-label="Selecionado" />}
            </button>
          );
        })}
      </div>
    </details>
  );
};

type ImageModelBrand = Exclude<TeacherModelBrand, 'nvidia'>;

const modelBrandLogoSrc: Record<ImageModelBrand, string> = {
  google: '/google-logo.svg',
  zai: '/zai-logo.svg',
  recursive: '/recursive-logo.png',
  particle: '/particle-logo.svg',
  liquid: '/liquid-icon.svg',
  moonshot: '/moonshot-logo.svg',
  openai: '/openai-logo.svg',
  ibm: '/ibm-logo.svg',
  qwen: '/qwen-logo.svg',
};

const AIModelBrandMark = ({ brand, className }: { brand: TeacherModelBrand; className: string }) => (
  brand === 'nvidia' ? (
    <svg className={`${className} text-[#76b900]`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.398 0-.787-.062-1.158-.185v-4.346c1.528.185 1.837.857 2.747 2.385l2.04-1.714s-1.492-1.952-4-1.952a6.016 6.016 0 0 0-.796.035m0-4.735v2.138l.424-.027c5.45-.185 9.01 4.47 9.01 4.47s-4.08 4.964-8.33 4.964c-.37 0-.733-.035-1.095-.097v1.325c.3.035.61.062.91.062 3.957 0 6.82-2.023 9.593-4.408.459.371 2.34 1.263 2.73 1.652-2.633 2.208-8.772 3.984-12.253 3.984-.335 0-.653-.018-.971-.053v1.864H24V4.063zm0 10.326v1.131c-3.657-.654-4.673-4.46-4.673-4.46s1.758-1.944 4.673-2.262v1.237H8.94c-1.528-.186-2.73 1.245-2.73 1.245s.68 2.412 2.739 3.11M2.456 10.9s2.164-3.197 6.5-3.533V6.201C4.153 6.59 0 10.653 0 10.653s2.35 6.802 8.948 7.42v-1.237c-4.84-.6-6.492-5.936-6.492-5.936z" />
    </svg>
  ) : (
    <Image src={modelBrandLogoSrc[brand]} alt="" width={24} height={24} className={`${className} object-contain`} />
  )
);

const CoruAvatar = ({ className }: { className: string }) => (
  <Image
    src="/coru.png"
    alt="Coru"
    width={64}
    height={64}
    className={`${className} object-contain`}
  />
);

const LearningPartnerLogos = ({ className = '' }: { className?: string }) => (
  <div className={`flex items-center gap-4 sm:gap-5 ${className}`}>
    <Image
      src="/logo-governo-bahia.png"
      alt="Governo do Estado da Bahia — Secretaria da Educação"
      width={800}
      height={359}
      className="h-12 w-auto sm:h-[clamp(4.5rem,5vw,5rem)]"
    />
    <Image
      src="/logo-estudo-mais.png"
      alt="Estudo+ — Juntos aprendemos mais"
      width={391}
      height={129}
      className="h-12 w-auto sm:h-[clamp(4.5rem,5vw,5rem)]"
    />
  </div>
);

const MAX_CLIENT_RESPONSE_CHARS = 80_000;

const callTeacher = async (request: TeacherRequest, signal?: AbortSignal): Promise<TeacherApiResponse> => {
  const response = await fetch('/api/ai/teacher', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });
  const raw = await response.text();
  if (raw.length > MAX_CLIENT_RESPONSE_CHARS) throw new Error('A resposta do Coru excedeu o limite permitido.');
  let payload: unknown = null;
  try {
    payload = raw ? JSON.parse(raw) as unknown : null;
  } catch {
    throw new Error('O Coru retornou uma resposta inválida.');
  }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : 'Não foi possível falar com o Coru.';
    const debugCode = typeof payload === 'object' && payload !== null && 'debugCode' in payload && typeof payload.debugCode === 'string'
      ? ` (${payload.debugCode})`
      : '';
    throw new Error(`${message}${debugCode}`);
  }
  return normalizeTeacherResponse(payload);
};

const builtInActions = (subjectId: string, topic: string): TeacherActionSuggestion[] => {
  const normalized = topic.toLocaleLowerCase('pt-BR');
  if (subjectId === 'physics' && /gravidade|queda|colis|movimento/.test(normalized)) {
    return [{
      id: 'builtin-gravity-experiment',
      type: 'gravity_experiment',
      label: 'Investigar a queda dos corpos',
      description: 'Montar um piso, uma esfera e um cubo na mesma altura. A cena usará o motor de física Rapier do editor.',
    }];
  }
  if (subjectId === 'mathematics' && /geometr|sólido|volume|área/.test(normalized)) {
    return [{
      id: 'builtin-geometry-demo',
      type: 'geometry_demo',
      label: 'Explorar sólidos geométricos',
      description: 'Adicionar cubo, esfera, cilindro e cone à cena para comparar formas e propriedades.',
    }];
  }
  return [];
};

const applyLessonUpdate = (
  lesson: TeacherLessonPlan,
  update?: TeacherLessonUpdate,
  research?: TeacherApiResponse['research'],
): TeacherLessonPlan => {
  const additions = update?.addQuestions ?? [];
  const existingQuestionIds = new Set(lesson.questions.map((question) => question.id));
  const newQuestions = additions.filter((question) => !existingQuestionIds.has(question.id));
  const questions = [...lesson.questions, ...newQuestions].slice(0, 12);
  const currentResources = lesson.resources ?? [];
  const researchedResources = research?.resources ?? [];
  const concreteResources = researchedResources.filter((resource) => resource.kind !== 'search');
  const resourcesToAdd = concreteResources.length > 0 ? concreteResources : researchedResources;
  const resources = Array.from(new Map(
    [...resourcesToAdd, ...currentResources].map((resource) => [resource.url, resource]),
  ).values()).slice(0, 12);
  const wikipediaArticles = research?.wikipediaArticles?.length
    ? research.wikipediaArticles
    : lesson.wikipediaArticles;
  const sourceArticles = research?.sourceArticles?.length
    ? research.sourceArticles
    : lesson.sourceArticles;
  return {
    ...lesson,
    ...(update?.explanation ? { explanation: update.explanation } : {}),
    ...(newQuestions.length > 0 ? { questions } : {}),
    ...(update?.mindMap ? { mindMap: update.mindMap } : {}),
    ...(resources.length > 0 ? { resources } : {}),
    ...(wikipediaArticles?.length ? { wikipediaArticles } : {}),
    ...(sourceArticles?.length ? { sourceArticles } : {}),
  };
};

const addPrimitive = (
  name: string,
  primitive: PrimitiveKind,
  position: [number, number, number],
  color: string,
  scale?: [number, number, number],
  physics?: ScenePhysicsConfig,
) => {
  const sceneStore = useSceneStore.getState();
  const object = sceneStore.addObject({
    name,
    kind: 'primitive',
    primitive,
    position,
    scale: scale ?? [1, 1, 1],
    ...(physics ? { metadata: { physics } } : {}),
  });
  const materials = useMaterialStore.getState();
  const material = materials.createMaterialForObject(object.uuid, object.materialId, `Material · ${name}`);
  materials.updateMaterial(material.uuid, { color, roughness: 0.48 });
  return object;
};

const createGeometryDemo = () => {
  const items = [
    addPrimitive('Cubo · faces planas', 'box', [-3.2, 0.55, 0], '#0369a1'),
    addPrimitive('Esfera · superfície curva', 'sphere', [-1.1, 0.55, 0], '#a78bfa'),
    addPrimitive('Cilindro · duas bases', 'cylinder', [1.1, 0.55, 0], '#0369a1'),
    addPrimitive('Cone · base circular', 'cone', [3.2, 0.55, 0], '#fbbf24'),
  ];
  return items[0];
};

const physicsConfig = (bodyType: 'static' | 'dynamic', colliderType: 'box' | 'sphere'): ScenePhysicsConfig => ({
  ...DEFAULT_PHYSICS_CONFIG,
  enabled: true,
  bodyType,
  colliderType,
  mass: bodyType === 'static' ? 0 : 1,
  friction: 0.65,
  restitution: 0.15,
  lockTranslation: { ...DEFAULT_PHYSICS_CONFIG.lockTranslation },
  lockRotation: { ...DEFAULT_PHYSICS_CONFIG.lockRotation },
});

const createGravityExperiment = () => {
  addPrimitive('Piso estático do experimento', 'box', [0, -0.25, 0], '#64748b', [12, 0.5, 10], physicsConfig('static', 'box'));
  const sphere = addPrimitive('Esfera · massa 1', 'sphere', [-1.2, 4.5, 0], '#0369a1', [1, 1, 1], physicsConfig('dynamic', 'sphere'));
  addPrimitive('Cubo · massa 1', 'box', [1.2, 4.5, 0], '#fb923c', [1, 1, 1], physicsConfig('dynamic', 'box'));
  return sphere;
};

const learningWikipediaImageKey = (title: string) => title
  .replace(/^(?:File|Ficheiro|Arquivo):/i, '')
  .replace(/_/g, ' ')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('pt-BR')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

function WikipediaImageFigure({
  image,
  className = '',
}: {
  image: LearningWikipediaArticle['images'][number];
  className?: string;
}) {
  return (
    <figure className={'min-w-0 overflow-hidden rounded-[1.3rem_0.7rem_1.3rem_0.7rem] border border-[#e8ded5] bg-[#faf6f0] ' + className}>
      <a href={image.filePageUrl} target="_blank" rel="noreferrer" aria-label={'Abrir cr\u00e9ditos da imagem: ' + image.caption}>
        <div className="relative aspect-[16/10] bg-[#f4f0e9]">
          <Image
            src={image.thumbnailUrl}
            alt={image.caption}
            fill
            unoptimized
            sizes="(max-width: 640px) 42vw, 260px"
            className="object-contain"
          />
        </div>
      </a>
      <figcaption className="p-3">
        <p className="line-clamp-2 text-[12px] leading-5 text-[#51483f]">{image.caption}</p>
        <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-[#756d63]">
          {image.artist && <span>Autor: {image.artist}</span>}
          {image.licenseUrl ? (
            <a href={image.licenseUrl} target="_blank" rel="noreferrer" className="text-[#a33a33] hover:text-[#7f2d27]">
              {image.license || 'Licen\u00e7a'}
            </a>
          ) : image.license ? <span>{image.license}</span> : null}
          <a href={image.filePageUrl} target="_blank" rel="noreferrer" className="text-[#a33a33] hover:text-[#7f2d27]">{'Cr\u00e9ditos'}</a>
        </div>
      </figcaption>
    </figure>
  );
}

function WikipediaArticleContent({ article }: { article: LearningWikipediaArticle }) {
  const imagesByTitle = new Map<string, LearningWikipediaArticle['images'][number]>();
  article.images.forEach((image) => imagesByTitle.set(learningWikipediaImageKey(image.fileTitle), image));
  const usedImages = new Set<string>();
  const parts: Array<
    | { kind: 'text'; id: string; content: string }
    | { kind: 'image'; id: string; image: LearningWikipediaArticle['images'][number] }
  > = [];
  const markerPattern = /\[\[WIKI_IMAGE:([^\]]+)\]\]/g;
  let cursor = 0;
  let partIndex = 0;
  let marker: RegExpExecArray | null;

  while ((marker = markerPattern.exec(article.excerpt))) {
    const textBefore = article.excerpt.slice(cursor, marker.index).trim();
    if (textBefore) parts.push({ kind: 'text', id: 'text-' + partIndex++, content: textBefore });
    cursor = markerPattern.lastIndex;

    try {
      const imageTitle = decodeURIComponent(marker[1]);
      const imageKey = learningWikipediaImageKey(imageTitle);
      const image = imagesByTitle.get(imageKey);
      if (image && !usedImages.has(imageKey)) {
        usedImages.add(imageKey);
        parts.push({ kind: 'image', id: 'image-' + partIndex++ + '-' + imageKey, image });
      }
    } catch {
      // Ignore malformed placement tokens and keep rendering the article text.
    }
  }

  const remainingText = article.excerpt.slice(cursor).trim();
  if (remainingText) parts.push({ kind: 'text', id: 'text-' + partIndex++, content: remainingText });

  return (
    <>
      <div className="mt-2">
        {parts.map((part) => part.kind === 'text'
          ? <LearningRichText key={part.id} className="text-[13px] leading-6 text-[#5c544b]">{part.content}</LearningRichText>
          : <WikipediaImageFigure key={part.id} image={part.image} className="mx-auto my-3 w-full max-w-md" />)}
      </div>
    </>
  );
}

function WikipediaCuration({ articles }: { articles: LearningWikipediaArticle[] }) {
  if (articles.length === 0) return null;

  return (
    <section className="mt-5 border-t border-[#e8ded5] pt-4" aria-label="Leituras relacionadas">
      <header className="mb-3 flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[48%_52%_44%_56%] bg-[#f6e7e2] text-[#a33a33]"><BookOpen size={15} aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[#302d29]">Leituras relacionadas</p>
          <p className="text-[11px] leading-4 text-[#756d63]">Trechos selecionados para aprofundar a explicação.</p>
        </div>
      </header>
      <div className="grid gap-3">
        {articles.map((article) => (
          <article key={article.url} className="min-w-0 rounded-[1.35rem_0.7rem_1.35rem_0.7rem] border border-[#ebe2d9] bg-[#fbf7f2] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a href={article.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1.5 text-[11px] font-semibold text-[#a33a33] transition hover:text-[#7f2d27]">
                Abrir artigo completo <ExternalLink size={11} />
              </a>
            </div>
            <h3 className="mt-2 font-serif text-[16px] font-medium leading-5 text-[#302d29]">{article.title}</h3>
            <p className="mt-1 text-[11px] leading-5 text-[#756d63]">{'Trecho selecionado do artigo; acesse o link para ler a \u00edntegra.'}</p>
            <WikipediaArticleContent article={article} />
          </article>
        ))}
      </div>
    </section>
  );
}

function PdfBookMockup({ pdfUrl, title }: { pdfUrl: string; title: string }) {
  const coverUrl = `${pdfUrl}#page=1&toolbar=0&navpanes=0&scrollbar=0`;
  return (
    <div className="my-4 flex flex-col items-center">
      <a
        href={pdfUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={'Abrir o PDF: ' + title}
        className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#a33a33] focus-visible:ring-offset-4"
      >
        <div
          className="relative h-[17rem] w-[13rem] transition-transform duration-300 group-hover:-translate-y-1"
          style={{ transform: 'perspective(900px) rotateY(-12deg)', transformStyle: 'preserve-3d' }}
        >
          <div className="absolute inset-y-1 left-0 z-20 w-5 rounded-l-sm bg-[#a33a33] shadow-inner" />
          <div className="absolute inset-y-0 left-4 right-1 overflow-hidden rounded-r-md border border-[#e1d6ca] bg-[#fffdfa] shadow-xl shadow-[#514438]/15">
            <iframe
              src={coverUrl}
              title={'Capa do PDF: ' + title}
              loading="lazy"
              tabIndex={-1}
              className="pointer-events-none h-full w-full border-0 bg-white"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#29231f]/70" />
            <span className="absolute right-2 top-2 rounded-sm bg-[#a33a33] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-white shadow">PDF</span>
            <span className="absolute bottom-3 left-3 right-3 line-clamp-3 text-left text-[11px] font-semibold leading-4 text-white drop-shadow-md">{title}</span>
          </div>
          <div className="absolute bottom-1 right-0 top-1 w-2 rounded-r-sm bg-gradient-to-r from-[#e7e5e4] to-white shadow-sm" />
        </div>
      </a>
      <p className="mt-2 text-[11px] text-[#756d63]">{'Capa do PDF \u00b7 clique para abrir o documento'}</p>
    </div>
  );
}

function EducationalSourceCuration({ articles }: { articles: LearningSourceArticle[] }) {
  if (articles.length === 0) return null;

  return (
    <section className="mt-5 border-t border-[#e8ded5] pt-4" aria-label={'Conte\u00fados de fontes educacionais'}>
      <header className="mb-3 flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[48%_52%_44%_56%] bg-[#f6e7e2] text-[#a33a33]"><Globe2 size={15} aria-hidden="true" /></span>
        <div>
          <h3 className="text-[13px] font-semibold text-[#302d29]">Outras fontes para estudar</h3>
          <p className="text-[11px] leading-4 text-[#756d63]">Materiais externos citados nesta resposta.</p>
        </div>
      </header>
      <div className="grid gap-3">
        {articles.map((article) => (
          <article key={article.url} className="min-w-0 rounded-[1.35rem_0.7rem_1.35rem_0.7rem] border border-[#ebe2d9] bg-[#fbf7f2] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a33a33]">{article.provider}</span>
              <a href={article.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#a33a33] transition hover:text-[#7f2d27]">
                Abrir fonte <ExternalLink size={11} />
              </a>
            </div>
            <h3 className="mt-2 font-serif text-[16px] font-medium leading-5 text-[#302d29]">{article.title}</h3>
            {(article.author || article.license) && (
              <p className="mt-1 text-[11px] leading-5 text-[#756d63]">
                {article.author && <>Autor: {article.author}</>}
                {article.author && article.license && ' \u00b7 '}
                {article.license && <>{'Licen\u00e7a ou termo de uso: '}{article.license}</>}
              </p>
            )}
            <LearningRichText className="mt-2 text-[13px] leading-6 text-[#5c544b]">{article.excerpt}</LearningRichText>
            {article.pdfUrl && <PdfBookMockup pdfUrl={article.pdfUrl} title={article.title} />}
            {article.images.map((image) => (
              <div key={image.url}>
                <WikipediaImageFigure image={image} className="mx-auto my-3 w-full max-w-md" />
                <p className="text-center text-[10px] leading-4 text-[#756d63]">{'Pr\u00e9via do portal. As imagens podem ter condi\u00e7\u00f5es pr\u00f3prias; confira os cr\u00e9ditos na origem.'}</p>
              </div>
            ))}
            <p className="mt-2 text-[10px] leading-4 text-[#756d63]">{'Confira os cr\u00e9ditos e as condi\u00e7\u00f5es de uso deste material na p\u00e1gina original.'}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function ResearchResourceCuration({
  resources,
  summarizedArticles,
}: {
  resources: LearningResource[];
  summarizedArticles: Array<LearningWikipediaArticle | LearningSourceArticle>;
}) {
  const summarizedUrls = new Set(summarizedArticles.map((article) => article.url));
  const resourcesToSummarize = resources.filter((resource) => {
    const provider = resource.provider.toLocaleLowerCase('pt-BR');
    return resource.kind !== 'search'
      && !provider.includes('wikipedia')
      && !provider.includes('youtube')
      && !summarizedUrls.has(resource.url)
      && resource.description.trim().length >= 45;
  });
  if (resourcesToSummarize.length === 0) return null;

  return (
    <section className="mt-5 border-t border-[#e8ded5] pt-4" aria-label="Resumos de outras fontes">
      <header className="mb-3 flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[48%_52%_44%_56%] bg-[#f6e7e2] text-[#a33a33]"><Globe2 size={15} aria-hidden="true" /></span>
        <div>
          <h3 className="text-[13px] font-semibold text-[#302d29]">Outras fontes para estudar</h3>
          <p className="text-[11px] leading-4 text-[#756d63]">Resumos dos resultados encontrados na pesquisa.</p>
        </div>
      </header>
      <div className="grid gap-3">
        {resourcesToSummarize.map((resource) => (
          <article key={resource.url} className="min-w-0 rounded-[1.35rem_0.7rem_1.35rem_0.7rem] border border-[#ebe2d9] bg-[#fbf7f2] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#a33a33]">{resource.provider}</span>
              <a href={resource.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#a33a33] transition hover:text-[#7f2d27]">
                Abrir fonte <ExternalLink size={11} />
              </a>
            </div>
            <h3 className="mt-2 font-serif text-[16px] font-medium leading-5 text-[#302d29]">{resource.title}</h3>
            <LearningRichText className="mt-2 text-[13px] leading-6 text-[#5c544b]">{resource.description}</LearningRichText>
          </article>
        ))}
      </div>
    </section>
  );
}

function MessageBubble({
  message,
  wikipediaArticles,
  sourceArticles,
  researchResources,
  messageRef,
}: {
  message: LearningMessage;
  wikipediaArticles?: LearningWikipediaArticle[];
  sourceArticles?: LearningSourceArticle[];
  researchResources?: LearningResource[];
  messageRef?: (element: HTMLElement | null) => void;
}) {
  const isTeacher = message.role === 'teacher';
  const assessment = message.assessment;
  const modelInfo = isTeacher ? message.modelInfo : undefined;
  const failedModels = modelInfo?.failedAttempts.map((attempt) => attempt.modelName).filter(Boolean) ?? [];
  const assessmentTone = assessment?.result === 'correct'
    ? 'border-[#d9e1d2] bg-[#f1f5ec] text-[#40513b]'
    : assessment?.result === 'incorrect'
      ? 'border-[#ead7c4] bg-[#fbf3e9] text-[#76583d]'
      : 'border-[#e9ded1] bg-[#f8f4ed] text-[#5f5548]';
  const assessmentTextTone = assessment?.result === 'correct'
    ? 'text-[#40513b]'
    : assessment?.result === 'incorrect'
      ? 'text-[#76583d]'
      : 'text-[#5f5548]';
  return (
    <article ref={messageRef} className={`flex min-w-0 items-start gap-3 sm:gap-3.5 ${isTeacher ? '' : 'flex-row-reverse'}`}>
      <div className={`mt-0.5 flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[52%_48%_43%_57%] ${isTeacher ? 'bg-[#b93832] text-white shadow-[0_8px_18px_-12px_rgba(126,41,34,0.8)]' : 'border border-[#eadbd3] bg-[#f6eae4] text-[#8f3c33]'}`}>
        {isTeacher ? <CoruAvatar className="size-8" /> : <MessageCircle size={15} />}
      </div>
      <div className={`min-w-0 max-w-[min(100%,760px)] rounded-[1.65rem_0.8rem_1.65rem_0.8rem] border px-4 py-4 sm:px-5 ${isTeacher ? 'border-[#ece3da] bg-[#fffdfa]/95 shadow-[0_14px_34px_-30px_rgba(64,48,36,0.38)]' : 'border-[#eadbd3] bg-[#f7ebe6]'}`}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#756d63]">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span>{isTeacher ? 'Coru' : 'Você'}</span>
            {modelInfo?.respondedModelName && (
              <span className="flex max-w-full items-center gap-1.5 rounded-full border border-[#e8ded5] bg-[#f8f3ed] px-2.5 py-1 text-[10px] font-medium text-[#62594f]" title={`Modelo que respondeu: ${modelInfo.respondedModelName}`}>
                {modelInfo.respondedModelName}
              </span>
            )}
          </span>
          <time className="shrink-0 text-[10px] font-medium text-[#8a8177]">{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
        </div>
        {modelInfo?.didFailover && (
          <div className="mb-3 flex items-start gap-2 rounded-[1rem_0.55rem_1rem_0.55rem] border border-[#ead7c4] bg-[#fbf3e9] px-3 py-2.5 text-[12px] leading-5 text-[#76583d]" role="status">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#9b6d40]" />
            <span>
              {/* Modelo escolhido falhou: <strong>{failedModels.join(', ') || modelInfo.requestedModelName}</strong>. */}
              {' '}Resposta gerada por <strong>{modelInfo.respondedModelName}</strong>.
            </span>
          </div>
        )}
        <LearningRichText className={isTeacher ? 'text-[14px] leading-7 text-[#484139]' : 'text-[14px] leading-6 text-[#51483f]'}>{message.content}</LearningRichText>
        {isTeacher && wikipediaArticles && <WikipediaCuration articles={wikipediaArticles} />}
        {isTeacher && sourceArticles && <EducationalSourceCuration articles={sourceArticles} />}
        {isTeacher && researchResources && (
          <ResearchResourceCuration
            resources={researchResources}
            summarizedArticles={[...(wikipediaArticles ?? []), ...(sourceArticles ?? [])]}
          />
        )}
        {assessment && (
          <div className={`mt-4 rounded-[1.25rem_0.65rem_1.25rem_0.65rem] border p-3.5 ${assessmentTone}`}>
            <div className="mb-1 flex items-center gap-2 text-[13px] font-semibold">
              {assessment.result === 'correct' ? <CircleCheck size={14} /> : <Lightbulb size={14} />}
              {assessment.result === 'correct' ? 'Você compreendeu esta questão' : assessment.result === 'partial' ? 'Tem uma parte importante no caminho' : 'Vamos tentar outro caminho'}
            </div>
            <LearningRichText className={`text-[13px] leading-6 ${assessmentTextTone}`}>{assessment.feedback}</LearningRichText>
            {assessment.hint && (
              <div className="mt-2 text-[13px] leading-6 text-[#5f5548]">
                <strong>Pista:</strong>
                <LearningRichText className={`text-[13px] leading-6 ${assessmentTextTone}`}>{assessment.hint}</LearningRichText>
              </div>
            )}
            {assessment.understood.length > 0 && (
              <LearningRichText className={`mt-2 text-[12px] ${assessmentTextTone}`}>Já entendeu: {assessment.understood.join(' · ')}</LearningRichText>
            )}
            {assessment.revisit.length > 0 && (
              <LearningRichText className={`mt-1 text-[12px] ${assessmentTextTone}`}>Vale revisar: {assessment.revisit.join(' · ')}</LearningRichText>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

const extractYouTubeVideoId = (value: string) => {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '').toLocaleLowerCase('en-US');
    if (host === 'youtu.be') return url.pathname.split('/').filter(Boolean)[0] ?? null;
    if (host !== 'youtube.com' && host !== 'm.youtube.com') return null;
    if (url.pathname === '/watch') return url.searchParams.get('v');
    const pathParts = url.pathname.split('/').filter(Boolean);
    if (['embed', 'shorts', 'live'].includes(pathParts[0] ?? '')) return pathParts[1] ?? null;
    return null;
  } catch {
    return null;
  }
};

function LearningResourceCard({
  resource,
  onPlayVideo,
  isSelected,
}: {
  resource: LearningResource;
  onPlayVideo?: (resource: LearningResource) => void;
  isSelected?: boolean;
}) {
  const [imageError, setImageError] = useState(false);
  const isVideo = resource.kind === 'video' || resource.provider.toLocaleLowerCase('pt-BR').includes('youtube');
  const youtubeVideoId = isVideo ? extractYouTubeVideoId(resource.url) : null;
  const canPlayInline = Boolean(youtubeVideoId && onPlayVideo);
  const host = (() => {
    try {
      return new URL(resource.url).hostname.replace(/^www\./, '');
    } catch {
      return resource.provider;
    }
  })();
  const hasThumbnail = Boolean(resource.thumbnailUrl && !imageError);
  const content = (
    <>
      <span className={`relative block aspect-[16/8] overflow-hidden ${isVideo ? 'bg-[#f8e9e4]' : 'bg-[#f4f0e9]'}`}>
        {hasThumbnail ? (
          <Image
            src={resource.thumbnailUrl as string}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 640px) 100vw, 320px"
            className="object-cover transition duration-500 group-hover:scale-105"
            onError={() => setImageError(true)}
          />
        ) : (
          <span className={`absolute inset-0 flex flex-col items-center justify-center gap-2 ${isVideo ? 'text-[#a33a33]' : 'text-[#6b6259]'}`}>
            <span className={`flex size-11 items-center justify-center rounded-[48%_52%_44%_56%] border ${isVideo ? 'border-[#ebc9c0] bg-[#f6e4de]' : 'border-[#e4dbd1] bg-[#f8f4ed]'}`}>
              {isVideo ? <Play size={20} fill="currentColor" /> : <Globe2 size={20} />}
            </span>
            <span className="max-w-[80%] truncate text-[11px] font-medium text-[#6f665d]">{isVideo ? 'Prévia do vídeo' : host}</span>
          </span>
        )}
        <span className="absolute left-2.5 top-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-full border border-white/80 bg-[#fffdfa]/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5e554d] backdrop-blur-sm">{resource.provider}</span>
        <span className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-[#fffdfa]/95 px-2.5 py-1.5 text-[10px] font-semibold text-[#8f352e] shadow-sm backdrop-blur-sm">
          {isVideo ? <Play size={10} fill="currentColor" /> : <ExternalLink size={10} />}
          {isVideo ? 'Assistir' : 'Abrir fonte'}
        </span>
      </span>
      <span className="block min-w-0 p-4">
        <span className="block line-clamp-2 font-serif text-[15px] font-medium leading-5 text-[#302d29] transition-colors group-hover:text-[#a33a33]">{resource.title}</span>
        <span className="mt-1 block truncate text-[11px] text-[#756d63]">{resource.author || host}</span>
        <span className="mt-2 block line-clamp-2 text-[12px] leading-5 text-[#5f584f]">{resource.description}</span>
      </span>
    </>
  );
  if (canPlayInline) {
    return (
      <button
        type="button"
        onClick={() => onPlayVideo?.(resource)}
        aria-pressed={isSelected}
        className={`group min-w-0 w-full overflow-hidden rounded-[1.5rem_0.75rem_1.5rem_0.75rem] border bg-[#fffdfa] text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#d7aaa0] hover:shadow-[0_14px_28px_-24px_rgba(82,53,43,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/35 ${isSelected ? 'border-[#b93832] ring-1 ring-[#f0d4cd]' : 'border-[#e8dfd6]'}`}
      >
        {content}
      </button>
    );
  }
  return (
    <a
      href={resource.url}
      target="_blank"
      rel="noreferrer"
      className="group min-w-0 overflow-hidden rounded-[1.5rem_0.75rem_1.5rem_0.75rem] border border-[#e8dfd6] bg-[#fffdfa] transition duration-200 hover:-translate-y-0.5 hover:border-[#d7aaa0] hover:shadow-[0_14px_28px_-24px_rgba(82,53,43,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/35"
    >
      {content}
    </a>
  );
}

function LearningResearchResults({
  resources,
  description,
  query,
}: {
  resources: LearningResource[];
  description: string;
  query?: string;
}) {
  const [selectedVideoUrl, setSelectedVideoUrl] = useState<string | null>(null);
  if (resources.length === 0) return null;

  const selectedVideo = resources.find((resource) => resource.url === selectedVideoUrl) ?? null;
  const selectedVideoId = selectedVideo ? extractYouTubeVideoId(selectedVideo.url) : null;
  const resourceGroups = resources.reduce<Array<{ provider: string; resources: LearningResource[] }>>((groups, resource) => {
    const provider = resource.provider.trim() || 'Outras fontes';
    const existing = groups.find((group) => group.provider === provider);
    if (existing) existing.resources.push(resource);
    else groups.push({ provider, resources: [resource] });
    return groups;
  }, []).sort((left, right) => {
    if (left.provider === 'YouTube') return -1;
    if (right.provider === 'YouTube') return 1;
    return left.provider.localeCompare(right.provider, 'pt-BR');
  });

  return (
    <section className="border-t border-[#e8ded5] py-5 sm:py-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#302d29]"><Globe2 size={16} className="text-[#a33a33]" /> Materiais para continuar</h3>
          <p className="mt-1 text-[12px] leading-5 text-[#756d63]">{description}</p>
          {query && <p className="mt-1 text-[11px] text-[#756d63]">Busca: {query}</p>}
        </div>
        <span className="shrink-0 rounded-full border border-[#e8ded5] bg-[#f8f3ed] px-2.5 py-1 text-[11px] font-medium text-[#62594f]">{resources.length} fontes</span>
      </div>

      {selectedVideoId && selectedVideo && (
        <div className="mb-4 overflow-hidden rounded-[1.65rem_0.8rem_1.65rem_0.8rem] border border-[#e8ded5] bg-[#fffdfa] shadow-[0_14px_32px_-26px_rgba(64,48,36,0.4)]">
          <div className="aspect-video w-full bg-[#302a25]">
            <iframe
              key={selectedVideoId}
              src={`https://www.youtube-nocookie.com/embed/${selectedVideoId}?rel=0&modestbranding=1`}
              title={selectedVideo.title}
              className="size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <p className="min-w-0 truncate font-serif text-[14px] font-medium text-[#302d29]">{selectedVideo.title}</p>
            <a href={selectedVideo.url} target="_blank" rel="noreferrer" className="shrink-0 text-[11px] font-semibold text-[#a33a33] underline-offset-2 hover:text-[#7f2d27] hover:underline">Abrir no YouTube</a>
          </div>
        </div>
      )}

      {resourceGroups.map((group, index) => (
        <div key={group.provider} className={index > 0 ? 'mt-4' : ''}>
          <p className={`mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] ${group.provider.toLocaleLowerCase('pt-BR').includes('youtube') ? 'text-[#a33a33]' : 'text-[#62594f]'}`}>{group.provider}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {group.resources.map((resource, resourceIndex) => (
              <LearningResourceCard
                key={`${resource.id}-${resource.url}-${resourceIndex}`}
                resource={resource}
                onPlayVideo={group.provider.toLocaleLowerCase('pt-BR').includes('youtube') ? (item) => setSelectedVideoUrl(item.url) : undefined}
                isSelected={selectedVideoUrl === resource.url}
              />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}



function LessonDetails({
  onAskAssessment,
  busyQuestionId,
  answers,
  setAnswer,
  onPrepareAction,
  preparedActionId,
  onApplyAction,
  onCancelAction,
  currentSession,
}: {
  onAskAssessment: (question: TeacherQuestion) => void;
  busyQuestionId: string | null;
  answers: Record<string, string>;
  setAnswer: (id: string, value: string) => void;
  onPrepareAction: (id: string) => void;
  preparedActionId: string | null;
  onApplyAction: (action: TeacherActionSuggestion) => void;
  onCancelAction: () => void;
  currentSession: NonNullable<ReturnType<typeof useLearningStore.getState>['project']['currentSession']>;
}) {
  const lesson = currentSession.lesson;
  if (!lesson) {
    return <LearningStudentLoader />;
  }
  const doneSteps = new Set(currentSession.completedStepIds);
  const doneQuestions = new Set(currentSession.completedQuestionIds);
  const appliedActions = new Set(currentSession.appliedActionIds);
  const progressTotal = lesson.steps.length + lesson.questions.length;
  const progressDone = doneSteps.size + doneQuestions.size;
  const progressPercent = progressTotal > 0 ? Math.round((progressDone / progressTotal) * 100) : 0;
  const nextStepId = lesson.steps.find((step) => !doneSteps.has(step.id))?.id;
  const researchResources = lesson.resources ?? [];
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[2rem_1rem_2rem_1rem] border border-[#e8ded5] bg-[#fffdfa] p-4 shadow-[0_18px_42px_-38px_rgba(64,48,36,0.4)] sm:p-5">
        <div className="relative">
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[52%_48%_43%_57%] border border-[#efdad3] bg-[#f8e9e4] shadow-sm shadow-[#6b5548]/10">
              <CoruAvatar className="size-11" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#a33a33]">Trilha guiada · {lesson.subjectName}</p>
              <LearningRichText className="mt-1 font-serif text-[1.45rem] font-medium leading-tight tracking-tight text-[#302d29]">{lesson.title}</LearningRichText>
              <p className="mt-1 truncate text-[12px] text-[#756d63]">{lesson.topic} · nível {levelLabels[lesson.level].toLowerCase()}</p>
            </div>
          </div>

          <div className="mt-5 rounded-[1.35rem_0.7rem_1.35rem_0.7rem] border border-[#eee5dc] bg-[#faf6f0] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#756d63]">Seu progresso</p>
                <p className="mt-1 text-[12px] text-[#51483f]">{progressDone} de {progressTotal} desafios concluídos</p>
              </div>
              <span className="text-lg font-semibold text-[#b93832]">{progressPercent}%</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e9ded4]" role="progressbar" aria-label={`${progressPercent}% da aula concluída`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
              <div className="h-full rounded-full bg-[#b93832] transition-all duration-500" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>

          <div className="mt-3 rounded-[1.25rem_0.65rem_1.25rem_0.65rem] border-l-2 border-[#b93832] bg-[#fbf1ee] px-4 py-3">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8f352e]"><Lightbulb size={14} /> Ao final, você vai conseguir</p>
            <LearningRichText className="mt-1 text-[14px] leading-6 text-[#4b443c]">{lesson.objective}</LearningRichText>
          </div>

          {lesson.prerequisites.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#756d63]">Antes de começar:</span>
              {lesson.prerequisites.map((item) => (
                <span key={item} className="rounded-full border border-[#e8ded5] bg-[#fffdfa] px-2.5 py-1 text-[11px] text-[#62594f]">{item}</span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="border-t border-[#e8ded5] py-5 sm:py-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#302d29]"><BookOpen size={16} className="text-[#b93832]" /> Conteúdo principal</h3>
            <p className="mt-1 text-[12px] text-[#756d63]">Leia no seu ritmo; depois avance pelo roteiro.</p>
          </div>
          <span className="rounded-full border border-[#e9dfd6] bg-[#f8f3ed] px-2.5 py-1 text-[10px] font-medium text-[#665d54]">Leitura guiada</span>
        </div>
        <div className="rounded-[1.5rem_0.75rem_1.5rem_0.75rem] border border-[#eee5dc]/80 bg-[#fffdfa]/65 p-4 pl-12 sm:p-5 sm:pl-14">
          <LearningRichText className="text-[14px] leading-7 text-[#484139]">{lesson.explanation}</LearningRichText>
        </div>
      </section>

      <LearningMindMap
        key={currentSession.id}
        root={lesson.mindMap}
        marks={currentSession.mindMapMarks}
        notes={currentSession.mindMapNotes}
        onMark={(nodeId, mark) => useLearningStore.getState().setMindMapMark(nodeId, mark)}
        onNote={(nodeId, note) => useLearningStore.getState().setMindMapNote(nodeId, note)}
      />

      <LearningResearchResults
        resources={researchResources}
        description="Pesquisados antes da aula e usados como apoio para montar esta explicação."
      />

      <section className="border-t border-[#e8ded5] py-5 sm:py-6">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#302d29]"><CircleCheck size={16} className="text-[#b93832]" /> Roteiro para estudar</h3>
            <p className="mt-1 text-[12px] text-[#756d63]">Pequenos passos para transformar leitura em prática.</p>
          </div>
              <span className="shrink-0 rounded-full bg-[#f6e7e2] px-2.5 py-1 text-[11px] font-semibold text-[#8f352e]">{doneSteps.size}/{lesson.steps.length}</span>
        </div>
        <div className="space-y-2">
          {lesson.steps.map((step, index) => {
            const completed = doneSteps.has(step.id);
            const isNext = step.id === nextStepId;
            return (
              <button
                type="button"
                key={step.id}
                onClick={() => useLearningStore.getState().markStepComplete(step.id)}
                aria-pressed={completed}
                className={`group flex w-full gap-3 rounded-[1.4rem_0.7rem_1.4rem_0.7rem] border p-3.5 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/30 ${completed ? 'border-[#efddd7] bg-[#fcf5f2]' : isNext ? 'border-[#d7b7ad] bg-[#fffaf7] shadow-[0_10px_24px_-22px_rgba(126,41,34,0.4)]' : 'border-[#eee5dc] bg-[#fffdfa] hover:border-[#dcc7ba] hover:bg-[#fdf9f4]'}`}
              >
                <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[48%_52%_45%_55%] text-[11px] font-semibold ${completed ? 'bg-[#b93832] text-white' : isNext ? 'bg-[#f6e7e2] text-[#8f352e] ring-1 ring-[#e8d0c8]' : 'border border-[#e8ded5] text-[#756d63]'}`}>
                  {completed ? <Check size={12} /> : <span className="text-[10px]">{index + 1}</span>}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <LearningRichText className="text-[13px] font-semibold text-[#302d29]">{step.title}</LearningRichText>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${completed ? 'bg-[#f5e7e1] text-[#963c33]' : isNext ? 'bg-[#f2ece4] text-[#5c5147]' : 'bg-[#f4f0ea] text-[#746b61]'}`}>
                      {completed ? 'Concluído' : isNext ? 'Próximo passo' : stepKindLabels[step.kind] ?? step.kind}
                    </span>
                  </div>
                  <LearningRichText className="mt-1 text-[13px] leading-5 text-[#62594f]">{step.content}</LearningRichText>
                </div>
                {!completed && <ArrowRight size={14} className="mt-1 shrink-0 text-[#9d9083] transition group-hover:translate-x-0.5 group-hover:text-[#b93832]" />}
              </button>
            );
          })}
        </div>
      </section>

      {lesson.actions.length > 0 && (
        <section className="border-t border-[#e8ded5] py-5 sm:py-6">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#302d29]"><FlaskConical size={16} className="text-[#a33a33]" /> Aprender no editor</h3>
              <p className="mt-1 text-[12px] text-[#756d63]">Experimente o conceito na cena quando fizer sentido.</p>
            </div>
            <span className="rounded-full border border-[#e8ded5] bg-[#f8f3ed] px-2.5 py-1 text-[11px] font-medium text-[#62594f]">3D</span>
          </div>
          <div className="space-y-2">
            {lesson.actions.map((action) => {
              const applied = appliedActions.has(action.id);
              const prepared = preparedActionId === action.id;
              return (
                <div key={action.id} className="rounded-[1.4rem_0.7rem_1.4rem_0.7rem] border border-[#ebe2d9] bg-[#fffdfa] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <LearningRichText className="text-[13px] font-semibold text-[#302d29]">{action.label}</LearningRichText>
                    {applied && <CircleCheck size={15} className="shrink-0 text-[#b93832]" />}
                  </div>
                  <LearningRichText className="mt-1 text-[13px] leading-5 text-[#62594f]">{action.description}</LearningRichText>
                  {action.type === 'gravity_experiment' && <p className="mt-2 text-[11px] leading-5 text-[#756d63]">Prévia: piso estático, esfera e cubo na mesma altura, gravidade do Rapier habilitada.</p>}
                  {action.type === 'geometry_demo' && <p className="mt-2 text-[11px] leading-5 text-[#756d63]">Prévia: quatro sólidos com materiais coloridos e nomes visíveis na árvore da cena.</p>}
                  {applied ? (
                    <div className="mt-3 flex items-center gap-1.5 text-[12px] font-semibold text-[#8f352e]">Criada na cena</div>
                  ) : prepared ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => onApplyAction(action)} className="rounded-full bg-[#b93832] px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-[#9e302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/35">Confirmar e criar</button>
                      <button type="button" onClick={onCancelAction} className="rounded-full border border-[#e5dcd2] bg-[#fffdfa] px-4 py-2 text-[12px] font-medium text-[#62594f] transition hover:bg-[#f8f3ed]">Cancelar</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => onPrepareAction(action.id)} className="mt-3 flex items-center gap-1.5 rounded-full border border-[#e5dcd2] bg-[#f8f3ed] px-4 py-2 text-[12px] font-semibold text-[#62594f] transition hover:border-[#d7b7ad] hover:bg-[#f6eae4] hover:text-[#8f352e]">Preparar demonstração <ArrowRight size={13} /></button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {lesson.activities.length > 0 && (
        <section className="rounded-[1.7rem_0.8rem_1.7rem_0.8rem] border border-[#ead9c7] bg-[#fbf4e9] p-4 shadow-[0_14px_32px_-28px_rgba(91,65,37,0.28)] sm:p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#302d29]"><ClipboardCheck size={16} className="text-[#a06c39]" /> Atividade prática</h3>
            <p className="mt-1 text-[12px] text-[#756d63]">Agora é sua vez de testar a ideia.</p>
          </div>
          <span className="rounded-full border border-[#e7d5c1] bg-[#fffaf3] px-2.5 py-1 text-[11px] font-medium text-[#805c39]">Mão na massa</span>
        </div>
          {lesson.activities.map((activity) => (
            <div key={activity.id} className="mb-3 rounded-[1.25rem_0.65rem_1.25rem_0.65rem] border border-[#ebdfcf] bg-[#fffdfa] p-3.5 last:mb-0">
              <LearningRichText className="text-[13px] font-semibold text-[#302d29]">{activity.title}</LearningRichText>
              <LearningRichText className="mt-1 text-[13px] leading-5 text-[#62594f]">{activity.instructions}</LearningRichText>
            </div>
          ))}
        </section>
      )}

      {lesson.questions.length > 0 && (
        <section className="border-t border-[#e8ded5] py-5 sm:py-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#302d29]"><Lightbulb size={16} className="text-[#a33a33]" /> Verifique o que aprendeu</h3>
              <p className="mt-1 text-[12px] text-[#756d63]">Responda com suas palavras; o Coru ajuda a ajustar o raciocínio.</p>
            </div>
            <span className="rounded-full border border-[#e8ded5] bg-[#f8f3ed] px-2.5 py-1 text-[11px] font-medium text-[#62594f]">Desafio</span>
          </div>
          <div className="space-y-4">
            {lesson.questions.map((question, index) => {
              const completed = doneQuestions.has(question.id);
              const busy = busyQuestionId === question.id;
              return (
                <div key={question.id} className="rounded-[1.4rem_0.7rem_1.4rem_0.7rem] border border-[#ebe2d9] bg-[#fffdfa] p-4">
                  <div className="flex gap-3 text-[13px] leading-6 text-[#51483f]">
                    <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[48%_52%_45%_55%] text-[11px] font-semibold ${completed ? 'bg-[#b93832] text-white' : 'bg-[#f6eee7] text-[#8f352e]'}`}>
                      {completed ? <Check size={12} /> : index + 1}
                    </span>
                    <div className="min-w-0">
                    <LearningRichText className="inline text-[13px] leading-6 text-[#51483f]">{question.prompt}</LearningRichText>
                    </div>
                  </div>
                  <textarea
                    aria-label={`Sua resposta para a questão ${index + 1}`}
                    value={answers[question.id] ?? ''}
                    onChange={(event) => setAnswer(question.id, event.target.value)}
                    placeholder="Escreva seu raciocínio..."
                    rows={3}
                    className="mt-3 w-full resize-y rounded-[1.1rem_0.55rem_1.1rem_0.55rem] border border-[#e4d9cf] bg-[#fffdfa] p-3.5 text-[13px] leading-6 text-[#403a34] outline-none placeholder:text-[#968a7e] focus:border-[#bd7566] focus:ring-2 focus:ring-[#b93832]/10"
                  />
                  <button
                    type="button"
                    onClick={() => onAskAssessment(question)}
                    disabled={busy || !answers[question.id]?.trim()}
                    className="mt-3 flex items-center gap-2 rounded-full bg-[#b93832] px-4 py-2.5 text-[12px] font-semibold text-white transition hover:bg-[#9e302b] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 disabled:cursor-not-allowed disabled:bg-[#f0e5df] disabled:text-[#81766d] disabled:opacity-100"
                  >
                    {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Check size={13} />}
                    {busy ? 'Analisando resposta' : completed ? 'Responder novamente' : 'Receber feedback'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function LearningHistoryPanel({
  history,
  currentSession,
  onResume,
  onUseTopic,
}: {
  history: LearningProjectState['history'];
  currentSession: LearningProjectState['currentSession'];
  onResume: () => void;
  onUseTopic: (item: LearningSessionSummary) => void;
}) {
  const currentProgressTotal = currentSession?.lesson
    ? currentSession.lesson.steps.length + currentSession.lesson.questions.length
    : 0;
  const currentProgressDone = currentSession
    ? currentSession.completedStepIds.length + currentSession.completedQuestionIds.length
    : 0;
  const currentProgressPercent = currentProgressTotal > 0
    ? Math.min(100, Math.round((currentProgressDone / currentProgressTotal) * 100))
    : 0;

  return (
    <section className="border-t border-[#e7e1d9] pt-5" aria-labelledby="learning-history-title">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-[0.9rem] bg-[#f4e8e2] text-[#a33a33]"><FolderOpen size={18} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 id="learning-history-title" className="font-serif text-[1.35rem] tracking-tight text-[#302d29]">Minhas aulas</h2>
            <p className="mt-0.5 text-[12px] leading-4 text-[#6f6b64]">Seus caminhos de aprendizagem.</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-[#e8ded4] bg-white px-3 py-1.5 text-[11px] font-semibold tabular-nums text-[#5e584f]">
          {history.length + (currentSession ? 1 : 0)} aulas
        </span>
      </div>

      <div className="mt-4 max-h-[22rem] space-y-2 overflow-y-auto pr-1">
        {currentSession && (
          <button
            type="button"
            onClick={onResume}
            className="group relative flex w-full items-start gap-3 overflow-hidden rounded-[1.8rem_0.85rem_1.8rem_0.85rem] border border-white bg-[#fff8f4]/90 px-4 py-4 text-left shadow-[0_16px_36px_-30px_rgba(127,55,44,0.45)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_38px_-28px_rgba(127,55,44,0.48)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832] motion-reduce:transition-none"
          >
            <span aria-hidden="true" className="absolute -right-5 -top-8 size-24 rounded-full bg-[#f4dfd8]/70 transition-transform duration-500 group-hover:scale-110" />
            <span className="relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f1dfd9] text-[#a33a33]"><BookOpen size={17} aria-hidden="true" /></span>
            <span className="relative min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-[#3a302c]">{currentSession.topic}</span>
              <span className="mt-1 block truncate text-[12px] text-[#6f625b]">{currentSession.subjectName} · {currentSession.lesson ? 'Continuar estudando' : 'Aula em preparação'}</span>
              <span className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#5f5951]">
                <span className="rounded-full bg-white/80 px-2.5 py-1">{levelLabels[currentSession.level]}</span>
                {currentProgressTotal > 0 && <span>{currentProgressPercent}% concluído</span>}
              </span>
              {currentProgressTotal > 0 && (
                <span className="mt-2.5 block h-1.5 w-full max-w-56 overflow-hidden rounded-full bg-[#eaded7]" role="progressbar" aria-label={`${currentProgressPercent}% da aula concluída`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={currentProgressPercent}>
                  <span className="block h-full rounded-full bg-[#bd6257] transition-[width] duration-500" style={{ width: `${currentProgressPercent}%` }} />
                </span>
              )}
            </span>
            <span className="relative mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#a33a33] transition group-hover:translate-x-0.5">
              <ArrowRight size={15} aria-hidden="true" />
            </span>
          </button>
        )}

        {[...history].reverse().slice(0, 5).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onUseTopic(item)}
            className="group flex w-full items-center gap-3 rounded-[1.2rem_0.7rem_1.2rem_0.7rem] px-3 py-3 text-left transition hover:bg-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f1eee8] text-[#756d62] transition group-hover:bg-[#f7eae5] group-hover:text-[#a33a33]"><BookOpen size={16} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-[#38352f]">{item.topic}</span>
              <span className="mt-1 block truncate text-[12px] text-[#6f6b64]">{item.subjectName} · {item.status === 'completed' ? 'Concluída' : 'Pausada'}</span>
            </span>
            <ArrowRight size={15} className="shrink-0 text-[#aaa49b] transition group-hover:translate-x-0.5 group-hover:text-[#a33a33]" aria-hidden="true" />
          </button>
        ))}

        {!currentSession && history.length === 0 && (
          <div className="flex items-start gap-3 rounded-[1.2rem] border border-dashed border-[#dfd3c8] bg-[#faf7f3] px-3.5 py-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[0.85rem] bg-[#f1e5dd] text-[#9a5142]"><FolderOpen size={18} aria-hidden="true" /></span>
            <div>
              <p className="text-[13px] font-semibold text-[#49453f]">Sua pasta de aulas está vazia.</p>
              <p className="mt-1 text-[12px] leading-5 text-[#6f6b64]">As aulas que você começar vão ficar reunidas aqui.</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function LearningWorkspace() {
  const project = useLearningStore((state) => state.project);
  const setModelId = useLearningStore((state) => state.setModelId);
  const startSession = useLearningStore((state) => state.startSession);
  const addMessage = useLearningStore((state) => state.addMessage);
  const setLesson = useLearningStore((state) => state.setLesson);
  const addActions = useLearningStore((state) => state.addActions);
  const markQuestionComplete = useLearningStore((state) => state.markQuestionComplete);
  const markActionApplied = useLearningStore((state) => state.markActionApplied);
  const setSessionStatus = useLearningStore((state) => state.setSessionStatus);
  const setActiveMode = useExperienceStore((state) => state.setActiveMode);
  const selectedObjectIds = useEditorStore((state) => state.selectedObjectIds);
  const setSelectedObject = useEditorStore((state) => state.setSelectedObject);
  const setActiveTool = useEditorStore((state) => state.setActiveTool);
  const objects = useSceneStore((state) => state.objects);
  const addObject = useSceneStore((state) => state.addObject);
  const updateObject = useSceneStore((state) => state.updateObject);
  const createMaterialForObject = useMaterialStore((state) => state.createMaterialForObject);
  const updateMaterial = useMaterialStore((state) => state.updateMaterial);
  const pushSnapshot = useHistoryStore((state) => state.pushSnapshot);

  const [subjectId, setSubjectId] = useState('general');
  const [level, setLevel] = useState<LearningLevel>('beginner');
  const [topic, setTopic] = useState('');
  const [draft, setDraft] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isSending, setIsSending] = useState(false);
  const [isResearching, setIsResearching] = useState(false);
  const [isGeneratingModel, setIsGeneratingModel] = useState(false);
  const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [researchPreview, setResearchPreview] = useState<LearningResearch | null>(null);
  const [homeSessionId, setHomeSessionId] = useState<string | null>(null);
  const [preparedActionId, setPreparedActionId] = useState<string | null>(null);
  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [topicSearch, setTopicSearch] = useState('');
  const latestMessageRef = useRef<HTMLElement | null>(null);
  const teacherAbortRef = useRef<AbortController | null>(null);
  const session = project.currentSession;
  const firstTeacherMessageId = project.messages.find((message) => message.role === 'teacher')?.id;
  const latestMessageId = project.messages[project.messages.length - 1]?.id;

  useEffect(() => {
    latestMessageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [project.messages.length, isSending]);

  useEffect(() => () => {
    teacherAbortRef.current?.abort();
    teacherAbortRef.current = null;
  }, []);

  const beginTeacherRequest = () => {
    if (teacherAbortRef.current) return null;
    const controller = new AbortController();
    teacherAbortRef.current = controller;
    return controller;
  };

  const finishTeacherRequest = (controller: AbortController) => {
    if (teacherAbortRef.current === controller) teacherAbortRef.current = null;
  };

  const isAbortError = (value: unknown) => value instanceof Error && value.name === 'AbortError';

  const showHome = !session || homeSessionId === session.id;

  const getSceneContext = () => {
    const selected = new Set(selectedObjectIds);
    const chosen = selectedObjectIds.length > 0
      ? objects.filter((object) => selected.has(object.uuid))
      : objects.slice(0, 5);
    return chosen.slice(0, 8).map((object) => ({
      name: object.name,
      kind: object.kind,
      primitive: object.primitive,
      position: object.position,
      selected: selected.has(object.uuid),
    }));
  };

  const teacherHistory = () => useLearningStore.getState().project.messages.slice(-8).map((message) => ({
    role: message.role,
    content: message.content,
  }));

  const learningProgress = (current: NonNullable<typeof session>) => ({
    currentStepTitle: current.lesson?.steps.find((step) => !current.completedStepIds.includes(step.id))?.title ?? '',
    completedSteps: current.completedStepIds.length,
    completedQuestions: current.completedQuestionIds.length,
    appliedDemonstrations: current.appliedActionIds.length,
  });

  const createModelFromPrompt = async (prompt: string, current: NonNullable<typeof session>, signal: AbortSignal) => {
    const modelContext = `\nContexto: ${current.topic} (${current.subjectName}).`;
    const instruction = '\nGere o modelo do pedido; se ele for genérico, modele o contexto.';
    const suffix = `${modelContext}${instruction}`;
    const modelPrompt = `${prompt.slice(0, Math.max(0, 800 - suffix.length))}${suffix}`;
    const response = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: modelPrompt }),
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_CLIENT_RESPONSE_CHARS) throw new Error('A resposta do gerador 3D excedeu o limite permitido.');
    let payload: unknown = null;
    try {
      payload = raw ? JSON.parse(raw) as unknown : null;
    } catch {
      throw new Error('O gerador 3D retornou uma resposta inválida.');
    }
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === 'string'
        ? payload.error
        : 'Não foi possível gerar o modelo 3D.';
      throw new Error(message);
    }

    const generatedMeshes = parseGeneratedMeshes(payload).map((item) => ({
      ...item,
      editableMesh: buildEditableMeshFromAiData(item.vertices, item.faces),
    }));
    pushSnapshot();
    let lastObjectId: string | null = null;
    const createdObjects: Array<{
      uuid: string;
      name: string;
      parentName?: string;
      position: Vec3;
    }> = [];

    generatedMeshes.forEach((item) => {
      const object = addObject({
        name: item.name,
        kind: 'mesh',
        position: item.position,
        rotation: item.rotation,
        scale: item.scale,
        visible: item.visible,
        editableMesh: item.editableMesh,
      });
      createMaterialForObject(object.uuid, object.materialId, `Material ${item.name}`);
      updateMaterial(object.materialId, item.material);
      createdObjects.push({ uuid: object.uuid, name: item.name, parentName: item.parentName, position: item.position });
      lastObjectId = object.uuid;
    });

    const nameToPosition = new Map(createdObjects.map((item) => [item.name.toLocaleLowerCase('pt-BR'), item.position]));
    const nameToId = new Map(createdObjects.map((item) => [item.name.toLocaleLowerCase('pt-BR'), item.uuid]));
    createdObjects.forEach((item) => {
      if (!item.parentName) return;
      const parentKey = item.parentName.toLocaleLowerCase('pt-BR');
      const parentId = nameToId.get(parentKey);
      if (!parentId || parentId === item.uuid) return;
      const parentPosition = nameToPosition.get(parentKey);
      const position: Vec3 = parentPosition
        ? [
            Number((item.position[0] - parentPosition[0]).toFixed(3)),
            Number((item.position[1] - parentPosition[1]).toFixed(3)),
            Number((item.position[2] - parentPosition[2]).toFixed(3)),
          ]
        : item.position;
      updateObject(item.uuid, { parent: parentId, position });
    });

    if (lastObjectId) setSelectedObject(lastObjectId);
    setActiveTool('translate');
    setActiveMode('scene');
    addMessage({
      role: 'teacher',
      content: `Criei o modelo 3D solicitado e adicionei ${generatedMeshes.length} partes à cena. Você já pode explorá-lo no editor.`,
    });
  };

  const requestLesson = async (subject: { id: string; name: string }, lessonTopic: string, lessonLevel: LearningLevel, create = true) => {
    const controller = beginTeacherRequest();
    if (!controller) return;
    setIsSending(true);
    setIsResearching(true);
    setError('');
    setResearchPreview(null);
    try {
      const targetSession = create
        ? startSession({ subjectId: subject.id, subjectName: subject.name, topic: lessonTopic, level: lessonLevel })
        : useLearningStore.getState().project.currentSession;
      if (!targetSession) throw new Error('Não há uma sessão para retomar.');
      const result = await callTeacher({
        mode: 'lesson',
        modelId: project.modelId,
        subjectId: targetSession.subjectId,
        subjectName: targetSession.subjectName,
        topic: targetSession.topic,
        level: targetSession.level,
        scene: getSceneContext(),
      }, controller.signal);
      if (!result.lesson) {
        if (result.research) {
          setResearchPreview(result.research);
          setError(result.reply);
          return;
        }
        throw new Error('O Coru não conseguiu montar o plano da aula.');
      }
      setResearchPreview(null);
      const wikipediaArticles = result.research?.wikipediaArticles
        ?? result.lesson.wikipediaArticles
        ?? targetSession.lesson?.wikipediaArticles;
      const sourceArticles = result.research?.sourceArticles
        ?? result.lesson.sourceArticles
        ?? targetSession.lesson?.sourceArticles;
      const lesson = {
        ...result.lesson,
        ...(wikipediaArticles?.length ? { wikipediaArticles } : {}),
        ...(sourceArticles?.length ? { sourceArticles } : {}),
        actions: result.lesson.actions.length > 0
          ? result.lesson.actions
          : builtInActions(result.lesson.subjectId, targetSession.topic),
      };
      setLesson(lesson);
      addMessage({ role: 'teacher', content: result.reply, modelInfo: result.modelInfo });
      addActions(result.actions ?? []);
    } catch (requestError) {
      if (!isAbortError(requestError)) {
        setError(requestError instanceof Error ? requestError.message : 'Não foi possível iniciar a aula.');
      }
    } finally {
      finishTeacherRequest(controller);
      setIsSending(false);
      setIsResearching(false);
    }
  };

  const handleStartLesson = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const mathModule = MATH_LEARNING_MODULES[topic.trim()];
    if (subjectId === 'mathematics' && mathModule) {
      window.location.assign(mathModule.src);
      return;
    }
    const selectedSubject = subjectId === 'general'
      ? { id: 'general', name: 'A combinar' }
      : findLearningSubject(subjectId);
    void requestLesson(selectedSubject, topic, level);
  };

  const sendPrompt = async (prompt: string) => {
    const current = useLearningStore.getState().project.currentSession;
    if (!current || !prompt.trim() || isSending) return;
    const controller = beginTeacherRequest();
    if (!controller) return;
    const trimmedPrompt = prompt.trim();
    const requestsModel = isExplicit3DModelRequest(trimmedPrompt);
    addMessage({ role: 'student', content: trimmedPrompt });
    setDraft('');
    setIsSending(true);
    setIsGeneratingModel(requestsModel);
    setError('');
    try {
      if (requestsModel) {
        await createModelFromPrompt(trimmedPrompt, current, controller.signal);
        return;
      }
      const response = await callTeacher({
        mode: 'chat',
        modelId: project.modelId,
        subjectId: current.subjectId,
        subjectName: current.subjectName,
        topic: current.topic,
        level: current.level,
        messages: teacherHistory(),
        prompt: trimmedPrompt,
        progress: learningProgress(current),
        lessonContext: current.lesson ? {
          ...current.lesson,
          explanation: current.lesson.explanation.slice(0, 7000),
          steps: current.lesson.steps.slice(0, 8),
          questions: current.lesson.questions.slice(0, 12),
          resources: undefined,
          wikipediaArticles: undefined,
          sourceArticles: undefined,
        } : undefined,
        scene: getSceneContext(),
      }, controller.signal);
      if (current.lesson && (response.lessonUpdate || response.research)) {
        setLesson(applyLessonUpdate(current.lesson, response.lessonUpdate, response.research));
      }
      addMessage({ role: 'teacher', content: response.reply, modelInfo: response.modelInfo });
      addActions(response.actions ?? []);
    } catch (requestError) {
      if (!isAbortError(requestError)) {
        setError(requestError instanceof Error ? requestError.message : 'O Coru não conseguiu responder.');
      }
    } finally {
      finishTeacherRequest(controller);
      setIsSending(false);
      setIsGeneratingModel(false);
    }
  };

  const assessAnswer = async (question: TeacherQuestion) => {
    const answer = answers[question.id]?.trim();
    const current = useLearningStore.getState().project.currentSession;
    if (!current || !answer || busyQuestionId) return;
    const controller = beginTeacherRequest();
    if (!controller) return;
    addMessage({ role: 'student', content: `Minha resposta: ${answer}` });
    setBusyQuestionId(question.id);
    setError('');
    try {
      const response = await callTeacher({
        mode: 'assess',
        modelId: project.modelId,
        subjectId: current.subjectId,
        subjectName: current.subjectName,
        topic: current.topic,
        level: current.level,
        messages: teacherHistory(),
        question,
        answer,
        progress: learningProgress(current),
        scene: getSceneContext(),
      }, controller.signal);
      addMessage({ role: 'teacher', content: response.reply, assessment: response.assessment, modelInfo: response.modelInfo });
      if (response.assessment?.result === 'correct') markQuestionComplete(question.id);
    } catch (requestError) {
      if (!isAbortError(requestError)) {
        setError(requestError instanceof Error ? requestError.message : 'Não foi possível avaliar a resposta.');
      }
    } finally {
      finishTeacherRequest(controller);
      setBusyQuestionId(null);
    }
  };

  const applyAction = (action: TeacherActionSuggestion) => {
    useHistoryStore.getState().pushSnapshot();
    usePhysicsStore.getState().stopSimulation();
    let firstObject;
    if (action.type === 'geometry_demo') {
      firstObject = createGeometryDemo();
    } else {
      firstObject = createGravityExperiment();
      usePhysicsStore.getState().setGravityEnabled(true);
      usePhysicsStore.getState().playSimulation();
    }
    useEditorStore.getState().setSelectedObject(firstObject.uuid);
    setActiveTool('translate');
    setActiveMode('scene');
    markActionApplied(action.id);
    setPreparedActionId(null);
  };

  const startNewStudy = () => {
    if (session) setSessionStatus('paused');
    setTopic('');
    setSubjectId('general');
    setExpandedSubjectId(null);
    setTopicSearch('');
    setHomeSessionId(session?.id ?? null);
    setError('');
    setResearchPreview(null);
  };

  const handleResumeRequest = () => {
    if (!session) return;
    if (session.lesson) {
      setSessionStatus('active');
      setHomeSessionId(null);
      return;
    }
    setHomeSessionId(null);
    void requestLesson({ id: session.subjectId, name: session.subjectName }, session.topic, session.level, false);
  };

  const submitChat = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendPrompt(draft);
  };

  const selectedSubject = LEARNING_SUBJECTS.find((item) => item.id === subjectId);
  const selectedMathModule = subjectId === 'mathematics'
    ? MATH_LEARNING_MODULES[topic.trim()]
    : undefined;
  const normalizedTopicSearch = topicSearch.trim().toLocaleLowerCase('pt-BR');
  const matchingTopics = normalizedTopicSearch
    ? LEARNING_SUBJECTS.flatMap((subject) => subject.topics
      .filter((item) => `${subject.name} ${item}`.toLocaleLowerCase('pt-BR').includes(normalizedTopicSearch))
      .map((item) => ({ item, subject })))
    : [];
  const progressTotal = session?.lesson
    ? session.lesson.steps.length + session.lesson.questions.length
    : 0;
  const progressDone = session
    ? session.completedStepIds.length + session.completedQuestionIds.length
    : 0;
  const progressPercent = progressTotal > 0
    ? Math.min(100, Math.round((progressDone / progressTotal) * 100))
    : 0;
  const chooseLearningTopic = () => {
    const choices = LEARNING_SUBJECTS.flatMap((subject) => subject.topics.map((item) => ({ item, subject })));
    const alternatives = choices.filter(({ item }) => item !== topic.trim());
    const availableChoices = alternatives.length > 0 ? alternatives : choices;
    const choice = availableChoices[Math.floor(Math.random() * availableChoices.length)];
    if (!choice) return;
    setSubjectId(choice.subject.id);
    setTopic(choice.item);
    setExpandedSubjectId(choice.subject.id);
    setTopicSearch('');
    setError('');
  };

  return (
    <div
      className="relative flex h-full min-h-0 flex-col bg-[#fbfaf8] text-[#292723]"
      style={{
        backgroundImage: "url('/background_leaning.png')",
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: 'cover',
      }}
      data-tutorial="learning-workspace"
    >
      <header className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#e7e1d9]/80 bg-[#fffdfa]/75 px-4 py-3 backdrop-blur-md lg:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[58%_42%_52%_48%/47%_55%_45%_53%] bg-[#b93832]"><CoruAvatar className="size-10" /></div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold tracking-tight text-[#292723]">Coru</p>
            <p className="truncate text-[12px] text-[#6f6b64]">Aprender construindo · conhecimento em movimento</p>
          </div>
               {/* <h1 className="mt-2 max-w-4xl font-serif text-[2rem] leading-[1.1] tracking-tight text-[#292723] sm:text-[2.65rem]">O que você quer <span className="italic text-[#a33a33]">aprender hoje?</span></h1> */}
        </div>
        <div className="flex items-center gap-2">
          <TeacherModelSelector modelId={project.modelId} onModelChange={setModelId} />
        </div>
      </header>

      {showHome || !session ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1520px] px-5 pb-10 pt-6 sm:px-7 lg:px-9 lg:pt-8">
            <div className="mb-8 max-w-[62rem]">
              {/* <h1 className="mt-2 max-w-4xl font-serif text-[2rem] leading-[1.1] tracking-tight text-[#292723] sm:text-[2.65rem]">O que você quer <span className="italic text-[#a33a33]">aprender hoje?</span></h1> */}
              {/* <p className="mt-3 max-w-3xl text-[15px] leading-6 text-[#625d55]">
                Comece por uma curiosidade. O Coru organiza uma aula, propõe atividades e, quando ajuda, prepara uma demonstração dentro do editor.
              </p> */}
            </div>

            <div className="grid items-start gap-9 xl:grid-cols-[minmax(19rem,0.82fr)_minmax(0,1.48fr)] xl:gap-16">
              <div className="flex min-w-0 flex-col">
                <div className="min-w-0 rounded-[1.75rem] border border-[#e3dbd2] bg-[#fffdfa] p-4 shadow-[0_16px_38px_-32px_rgba(43,34,27,0.35)] sm:p-5">
                  <form id="learning-start-form" onSubmit={handleStartLesson} className="border-b border-[#e9e0d7] pb-6">
                    <div className="mb-5 flex items-start gap-3">
                      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f7e9e4] text-[11px] font-semibold text-[#a33a33]">01</span>
                      <div>
                        <p className="mb-1 text-[11px] font-semibold tracking-[0.12em] text-[#a33a33]">DEFINA O TEMA</p>
                        <h2 className="font-serif text-[1.45rem] tracking-tight text-[#302d29]">Comece pelo tema</h2>
                        <p className="mt-1.5 text-[13px] leading-5 text-[#6f6b64]">Uma pergunta, uma ideia ou algo que você queira entender melhor.</p>
                      </div>
                    </div>

                    <label htmlFor="learning-topic" className="block pl-1 text-[13px] font-semibold text-[#49453f]">Tema de estudo</label>
                    <div className="mt-2 flex min-h-14 items-center gap-3 rounded-[1.5rem_0.7rem_1.5rem_0.7rem] border border-[#e2dbd1] bg-[#fffdfa]/90 px-3.5 shadow-[0_10px_28px_-26px_rgba(43,34,27,0.46)] transition focus-within:border-[#bd6b60] focus-within:shadow-[0_0_0_3px_rgba(185,56,50,0.08)]">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f5e7e1] text-[#a33a33"><BookOpen size={17} aria-hidden="true" /></span>
                      <input
                        id="learning-topic"
                        value={topic}
                        onChange={(event) => setTopic(event.target.value)}
                        maxLength={180}
                        placeholder="Ex.: como funciona a gravidade?"
                        className="min-w-0 flex-1 bg-transparent py-3 text-[15px] text-[#292723] outline-none placeholder:text-[#827c73]"
                        required
                      />
                    </div>
                    <p className="mt-2 pl-1 text-[12px] leading-5 text-[#6f6b64]">O assunto escolhido no mapa também aparece aqui e pode ser ajustado.</p>

                    <div className="mt-5 grid gap-2.5 sm:grid-cols-[0.9fr_1.1fr]">
                      <LearningLevelSelector level={level} onLevelChange={setLevel} />
                      <button
                        type="submit"
                        disabled={isSending}
                        aria-busy={isSending}
                        className="flex min-h-12 w-full appearance-none items-center justify-center gap-2 rounded-full border border-transparent bg-[#b93832] px-4 text-[13px] font-semibold text-white shadow-[0_10px_22px_-16px_rgba(126,41,34,0.82)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#a12f2a] hover:shadow-[0_14px_24px_-15px_rgba(126,41,34,0.78)] active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/25 disabled:cursor-not-allowed disabled:opacity-100 disabled:bg-[#a12f2a] disabled:text-white disabled:shadow-none disabled:hover:translate-y-0 disabled:hover:scale-100 disabled:hover:bg-[#a12f2a] motion-reduce:transition-none"
                        style={{
                          backgroundColor: isSending ? '#a12f2a' : '#b93832',
                          color: '#ffffff',
                          opacity: 1,
                        }}
                      >
                        {isSending ? <LoaderCircle size={16} className="animate-spin" /> : <BookOpen size={16} aria-hidden="true" />}
                        <span aria-live="polite">{isSending ? (isResearching ? 'Pesquisando fontes…' : 'Preparando sua aula…') : selectedMathModule ? 'Abrir módulo' : 'Começar a aprender'}</span>
                      </button>
                    </div>

                    {selectedSubject && <p className="mt-3 flex items-start gap-2 rounded-xl px-1 py-1 text-[12px] leading-5 text-[#6f6b64]"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#bd7566]" />{selectedSubject.description}</p>}
                    {error && <p role="alert" className="mt-3 rounded-[1.1rem_0.65rem_1.1rem_0.65rem] border border-red-200/80 bg-red-50/90 px-4 py-3 text-[13px] leading-5 text-red-800">{error}</p>}
                  </form>

                  <div className="mt-5">
                    <LearningHistoryPanel
                      history={project.history}
                      currentSession={project.currentSession}
                      onResume={handleResumeRequest}
                      onUseTopic={(item) => {
                        const historySubject = LEARNING_SUBJECTS.find((subject) => subject.name === item.subjectName);
                        setTopic(item.topic);
                        setSubjectId(historySubject?.id ?? 'general');
                        setExpandedSubjectId(historySubject?.id ?? null);
                        setTopicSearch('');
                      }}
                    />
                  </div>
                </div>
                <LearningPartnerLogos className="mt-5 px-1" />
              </div>

              <LearningSubjectRadialSelector
                subjectId={subjectId}
                expandedSubjectId={expandedSubjectId}
                topic={topic}
                topicSearch={topicSearch}
                matchingTopics={matchingTopics}
                onChooseForMe={chooseLearningTopic}
                onSubjectSelect={(subject) => {
                  const currentTopic = topic.trim();
                  const previousSubject = LEARNING_SUBJECTS.find((item) => item.id === subjectId);
                  const topicBelongsToPreviousSubject = previousSubject
                    && (previousSubject.name === currentTopic || previousSubject.topics.includes(currentTopic));
                  setSubjectId(subject.id);
                  if (!currentTopic) {
                    setTopic(subject.name);
                  } else if (subjectId !== subject.id && !subject.topics.includes(currentTopic) && topicBelongsToPreviousSubject) {
                    setTopic(subject.name);
                  }
                  setExpandedSubjectId(subject.id);
                  setTopicSearch('');
                }}
                onTopicSelect={(subject, selectedTopic) => {
                  setSubjectId(subject.id);
                  setTopic(selectedTopic);
                  setExpandedSubjectId(subject.id);
                  setTopicSearch('');
                }}
                onReturnToSubjects={() => setExpandedSubjectId(null)}
                onTopicSearchChange={setTopicSearch}
                onClearSelection={() => {
                  setSubjectId('general');
                  setTopic('');
                  setExpandedSubjectId(null);
                  setTopicSearch('');
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
          <section className="flex min-h-[45%] min-w-0 flex-1 flex-col bg-[#fffdfa] xl:basis-1/2 xl:min-h-0 xl:border-r xl:border-[#e8ded5]">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e8ded5] bg-[#fffdfa]/90 px-4 py-3 lg:px-6">
              <div className="min-w-0">
                <p className="truncate font-serif text-[17px] font-medium leading-5 text-[#302d29]">{session.subjectName} · {session.topic}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#756d63]">
                  <span>Nível {levelLabels[session.level].toLowerCase()} · {project.messages.length} mensagens</span>
                  {progressTotal > 0 && <span className="text-[#a33a33]">{progressPercent}% concluído</span>}
                </div>
                {progressTotal > 0 && (
                  <div className="mt-2 h-1.5 max-w-64 overflow-hidden rounded-full bg-[#e9ded4]" aria-label={`${progressPercent}% da aula concluída`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
                    <div className="h-full rounded-full bg-[#b93832] transition-all" style={{ width: `${progressPercent}%` }} />
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => setHomeSessionId(session.id)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#e6ddd4] bg-[#fffdfa] px-3 text-[11px] font-medium text-[#62594f] transition hover:border-[#d7b7ad] hover:bg-[#fbf3ee] hover:text-[#8f352e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/35">
                  <FolderOpen size={14} aria-hidden="true" /> <span className="hidden sm:inline">Minhas aulas</span><span className="sm:hidden">Aulas</span>
                </button>
                <button type="button" onClick={() => setActiveMode('scene')} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#e6ddd4] bg-[#fffdfa] px-3 text-[11px] font-medium text-[#62594f] transition hover:border-[#d7b7ad] hover:bg-[#fbf3ee] hover:text-[#8f352e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/35">
                  <ArrowRight size={14} aria-hidden="true" /> Abrir cena
                </button>
              </div>
            </div>
            <div
              className="min-h-0 flex-1 overflow-y-auto bg-[#fffdfb] px-4 py-5 lg:px-8"
              style={{
                backgroundImage: 'radial-gradient(circle, rgba(137, 111, 94, 0.18) 1px, transparent 1.2px)',
                backgroundSize: '22px 22px',
              }}
            >
              <div className="mx-auto flex max-w-4xl flex-col gap-5">
                {project.messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    messageRef={message.id === latestMessageId ? (element) => { latestMessageRef.current = element; } : undefined}
                    wikipediaArticles={message.id === firstTeacherMessageId ? session.lesson?.wikipediaArticles : undefined}
                    sourceArticles={message.id === firstTeacherMessageId ? session.lesson?.sourceArticles : undefined}
                    researchResources={message.id === firstTeacherMessageId ? session.lesson?.resources : undefined}
                  />
                ))}
                {isSending && (
                  <div className="flex items-center gap-3 text-[13px] text-[#62594f]"><span className="flex size-9 items-center justify-center overflow-hidden rounded-[52%_48%_43%_57%] bg-[#b93832] text-white"><CoruAvatar className="size-8" /></span><LoaderCircle size={15} className="animate-spin text-[#a33a33]" /> {isGeneratingModel ? 'Criando seu modelo 3D...' : isResearching ? 'Pesquisando fontes e montando sua aula...' : 'Coru está pensando...'}</div>
                )}
                {error && (
                  <div role="alert" className="ml-11 rounded-[1.1rem_0.6rem_1.1rem_0.6rem] border border-[#edc9c1] bg-[#fff2ee] px-4 py-3 text-[13px] leading-5 text-[#8f352e]">
                    <span>{error}</span>
                    {session && !session.lesson && <button type="button" onClick={() => void requestLesson({ id: session.subjectId, name: session.subjectName }, session.topic, session.level, false)} className="ml-3 font-semibold underline underline-offset-2">Tentar novamente</button>}
                  </div>
                )}
                {researchPreview && (
                  <MessageBubble
                    key={`research-${session.id}`}
                    message={{
                      id: `research-${session.id}`,
                      role: 'teacher',
                      content: 'A busca encontrou estas fontes para o tema. Os trechos abaixo foram extraídos das páginas e não dependem da resposta da IA.',
                      createdAt: researchPreview.searchedAt,
                    }}
                    wikipediaArticles={researchPreview.wikipediaArticles}
                    sourceArticles={researchPreview.sourceArticles}
                    researchResources={researchPreview.resources}
                  />
                )}
                {project.messages.length === 0 && session.lesson && <p className="ml-12 max-w-xl text-[13px] leading-6 text-[#756d63]">Sua aula está pronta. Comece pela explicação ou escolha uma etapa no plano ao lado.</p>}
              </div>
            </div>
            <div className="shrink-0 border-t border-[#e8ded5] bg-[#fffdfa] px-3 py-3.5 lg:px-6">
              <div className="mx-auto max-w-4xl">
                <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                  {quickPrompts.map((prompt) => <button key={prompt} type="button" disabled={isSending} onClick={() => void sendPrompt(prompt)} className="shrink-0 rounded-full border border-[#e9dfd6] bg-[#fbf7f2] px-3.5 py-2 text-[11px] font-medium text-[#62594f] transition hover:border-[#d7b7ad] hover:bg-[#f8ece6] hover:text-[#8f352e] disabled:cursor-not-allowed disabled:opacity-50">{prompt}</button>)}
                </div>
                <form onSubmit={submitChat} className="flex items-end gap-2 rounded-[1.5rem_0.7rem_1.5rem_0.7rem] border border-[#e5dbd1] bg-[#fffdfa] p-2 shadow-[0_12px_30px_-28px_rgba(64,48,36,0.5)] focus-within:border-[#bd7566] focus-within:ring-4 focus-within:ring-[#b93832]/[0.08]">
                  <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendPrompt(draft); } }} placeholder="Pergunte, explique seu raciocínio ou conte o que observou..." rows={1} maxLength={1800} className="max-h-32 min-h-11 min-w-0 flex-1 resize-y bg-transparent px-3 py-2.5 text-[13px] leading-5 text-[#403a34] outline-none placeholder:text-[#91867a]" />
                  <button type="submit" disabled={isSending || !draft.trim()} aria-label="Enviar mensagem" className="flex size-10 shrink-0 items-center justify-center rounded-[46%_54%_44%_56%] bg-[#b93832] text-white transition duration-200 hover:scale-[1.04] hover:bg-[#9e302b] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 disabled:cursor-not-allowed disabled:bg-[#f0e5df] disabled:text-[#81766d] disabled:opacity-100"><Send size={15} /></button>
                </form>
                <p className="mt-2 text-center text-[10px] leading-4 text-[#82786e]">A IA pode cometer erros. Demonstrações e modelos visuais são recursos didáticos.</p>
              </div>
            </div>
          </section>
          <aside
            className="min-h-0 min-w-0 flex-1 overflow-y-auto border-t border-[#e8ded5] bg-[#fffaf6] p-3 lg:p-5 xl:basis-1/2 xl:border-l-0 xl:border-t-0"
            style={{
              backgroundImage: 'linear-gradient(to right, transparent 35px, rgba(185, 56, 50, 0.12) 35px, rgba(185, 56, 50, 0.12) 36px, transparent 36px), repeating-linear-gradient(to bottom, transparent 0, transparent 31px, rgba(140, 120, 102, 0.12) 32px, transparent 33px)',
            }}
          >
            {researchPreview ? (
              <LearningResearchResults
                resources={researchPreview.resources}
                description="Pesquisados antes da aula e mantidos disponíveis mesmo sem resposta da IA."
                query={researchPreview.query}
              />
            ) : (
              <LessonDetails
                onAskAssessment={(question) => void assessAnswer(question)}
                busyQuestionId={busyQuestionId}
                answers={answers}
                setAnswer={(id, value) => setAnswers((previous) => ({ ...previous, [id]: value }))}
                onPrepareAction={setPreparedActionId}
                preparedActionId={preparedActionId}
                onApplyAction={applyAction}
                onCancelAction={() => setPreparedActionId(null)}
                currentSession={session}
              />
            )}
            {session.status === 'paused' && (
              <button type="button" onClick={handleResumeRequest} className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#b93832] px-4 py-3 text-[13px] font-semibold text-white shadow-[0_10px_24px_-16px_rgba(126,41,34,0.72)] transition hover:bg-[#9e302b] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20"><Play size={14} /> Retomar estudo</button>
            )}
            {session.lesson && session.status !== 'completed' && (
              <button type="button" onClick={() => setSessionStatus('completed')} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-[#e4d9cf] bg-[#fffdfa] px-4 py-3 text-[13px] font-medium text-[#62594f] transition hover:border-[#d7b7ad] hover:bg-[#fbf3ee] hover:text-[#8f352e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/30"><Check size={14} /> Concluir esta aula</button>
            )}
            {session.status === 'completed' && (
              <div className="mt-3 rounded-[1.25rem_0.65rem_1.25rem_0.65rem] border border-[#d9e1d2] bg-[#f1f5ec] px-3 py-3.5 text-center text-[13px] text-[#40513b]"><CircleCheck size={16} className="mx-auto mb-1" />Aula concluída. Seu progresso foi salvo no projeto.</div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
