'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  BrainCircuit,
  Calculator,
  Check,
  ChevronRight,
  Code2,
  Dna,
  FlaskConical,
  Globe2,
  Landmark,
  Languages,
  Network,
  Palette,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { LEARNING_SUBJECTS } from '@/lib/learning/subjects';
import type { LearningSubject } from '@/lib/learning/types';

type TopicSearchResult = {
  item: string;
  subject: LearningSubject;
};

type LearningSubjectRadialSelectorProps = {
  subjectId: string;
  expandedSubjectId: string | null;
  topic: string;
  topicSearch: string;
  matchingTopics: TopicSearchResult[];
  onChooseForMe: () => void;
  onSubjectSelect: (subject: LearningSubject) => void;
  onTopicSelect: (subject: LearningSubject, topic: string) => void;
  onReturnToSubjects: () => void;
  onTopicSearchChange: (value: string) => void;
  onClearSelection?: () => void;
};

const subjectIcons: Record<string, LucideIcon> = {
  mathematics: Calculator,
  physics: Atom,
  chemistry: FlaskConical,
  biology: Dna,
  geography: Globe2,
  history: Landmark,
  'arts-design': Palette,
  computing: Code2,
  languages: Languages,
  interdisciplinary: Network,
};

const subjectPalettes: Record<string, { accent: string; surface: string }> = {
  mathematics: { accent: '#667995', surface: '#edf1f6' },
  physics: { accent: '#7869a8', surface: '#f0edf7' },
  chemistry: { accent: '#3d8275', surface: '#eaf4f0' },
  biology: { accent: '#39836e', surface: '#eaf4ef' },
  geography: { accent: '#368699', surface: '#eaf3f5' },
  history: { accent: '#a77d3d', surface: '#f7f1e6' },
  'arts-design': { accent: '#9564a5', surface: '#f3edf5' },
  computing: { accent: '#3d76a0', surface: '#eaf1f6' },
  languages: { accent: '#b87048', surface: '#f7eee8' },
  interdisciplinary: { accent: '#a85f75', surface: '#f5edf0' },
};

const radialPositions = (count: number, radius: number) =>
  Array.from({ length: count }, (_, index) => {
    const angle = (-90 + (360 / count) * index) * (Math.PI / 180);
    return {
      x: 50 + Math.cos(angle) * radius,
      y: 50 + Math.sin(angle) * radius,
    };
  });

const radialConnectorPath = (x: number, y: number, index: number) => {
  const dx = x - 50;
  const dy = y - 50;
  const bend = index % 2 === 0 ? 1 : -1;
  const controlX = 50 + dx * 0.58 - dy * 0.055 * bend;
  const controlY = 50 + dy * 0.58 + dx * 0.055 * bend;
  return `M 50 50 Q ${controlX.toFixed(2)} ${controlY.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
};

const orbitalShape = (index: number) => {
  if (index % 3 === 1) return '46% 54% 57% 43% / 51% 44% 56% 49%';
  if (index % 3 === 2) return '55% 45% 45% 55% / 46% 54% 50% 50%';
  return '50%';
};

export default function LearningSubjectRadialSelector({
  subjectId,
  expandedSubjectId,
  topic,
  topicSearch,
  matchingTopics,
  onChooseForMe,
  onSubjectSelect,
  onTopicSelect,
  onReturnToSubjects,
  onTopicSearchChange,
  onClearSelection,
}: LearningSubjectRadialSelectorProps) {
  const firstSubjectDesktopRef = useRef<HTMLButtonElement | null>(null);
  const firstSubjectMobileRef = useRef<HTMLButtonElement | null>(null);
  const firstTopicDesktopRef = useRef<HTMLButtonElement | null>(null);
  const firstTopicMobileRef = useRef<HTMLButtonElement | null>(null);
  const previousExpandedSubjectIdRef = useRef(expandedSubjectId);
  const activeSubject = LEARNING_SUBJECTS.find((subject) => subject.id === expandedSubjectId);
  const isTopicLevel = Boolean(activeSubject);
  const subjectPositions = radialPositions(LEARNING_SUBJECTS.length, 38);
  const [lastSubject, setLastSubject] = useState<LearningSubject | null>(null);
  const topicSubject = activeSubject ?? lastSubject;
  const topicPositions = radialPositions(topicSubject?.topics.length ?? 0, 38);
  const normalizedTopicSearch = topicSearch.trim();

  const selectSubject = (subject: LearningSubject) => {
    setLastSubject(subject);
    onSubjectSelect(subject);
  };

  const selectTopic = (subject: LearningSubject, item: string) => {
    setLastSubject(subject);
    onTopicSelect(subject, item);
  };

  const returnToSubjects = () => {
    if (activeSubject) setLastSubject(activeSubject);
    onReturnToSubjects();
  };

  useEffect(() => {
    if (activeSubject || !lastSubject) return;
    const timeout = window.setTimeout(() => setLastSubject(null), 520);
    return () => window.clearTimeout(timeout);
  }, [activeSubject, lastSubject]);

  useEffect(() => {
    if (previousExpandedSubjectIdRef.current === expandedSubjectId) return;
    previousExpandedSubjectIdRef.current = expandedSubjectId;
    const isRadialLayout = window.matchMedia('(min-width: 640px)').matches;
    if (expandedSubjectId) {
      (isRadialLayout ? firstTopicDesktopRef : firstTopicMobileRef).current?.focus();
    } else {
      (isRadialLayout ? firstSubjectDesktopRef : firstSubjectMobileRef).current?.focus();
    }
  }, [expandedSubjectId]);

  const renderSubjectButton = (subject: LearningSubject, index: number, compact = false) => {
    const Icon = subjectIcons[subject.id] ?? BookOpen;
    const palette = subjectPalettes[subject.id] ?? { accent: '#756d62', surface: '#f1eee8' };
    const isSelected = subjectId === subject.id;
    const position = subjectPositions[index];
    const diameter = subject.name.length > 13 ? 120 : index % 3 === 0 ? 108 : index % 3 === 1 ? 96 : 102;
    const style = compact
      ? {
          backgroundColor: isSelected ? palette.accent : palette.surface,
          borderColor: isSelected ? palette.accent : '#ffffff',
          borderRadius: orbitalShape(index),
          boxShadow: isSelected
            ? `0 10px 24px -18px ${palette.accent}aa`
            : '0 8px 22px -20px rgba(59,48,39,0.36)',
          color: isSelected ? '#ffffff' : palette.accent,
        }
      : {
          left: `${position.x}%`,
          top: `${position.y}%`,
          width: `${diameter}px`,
          height: `${diameter}px`,
          backgroundColor: isSelected ? palette.accent : palette.surface,
          borderColor: '#ffffff',
          borderRadius: orbitalShape(index),
          boxShadow: isSelected
            ? `0 0 0 2px ${palette.accent}33, 0 16px 34px -20px ${palette.accent}99`
            : '0 10px 24px -20px rgba(59,48,39,0.4)',
          color: isSelected ? '#ffffff' : palette.accent,
          animationDelay: `${Math.min(index * 38, 342)}ms`,
        };

    return (
      <button
        key={subject.id}
        ref={index === 0 ? compact ? firstSubjectMobileRef : firstSubjectDesktopRef : undefined}
        type="button"
        onClick={() => selectSubject(subject)}
        title={subject.description}
        aria-label={`${subject.name}, ${subject.topics.length} assuntos`}
        aria-pressed={isSelected}
        aria-expanded={expandedSubjectId === subject.id}
        tabIndex={isTopicLevel ? -1 : undefined}
        className={compact
          ? 'learning-orbit-node group relative flex min-h-[7.5rem] flex-col items-center justify-center gap-1.5 border-2 p-3 text-center transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_15px_28px_-20px_rgba(49,40,34,0.32)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 motion-reduce:transition-none'
          : 'learning-orbit-node absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1.5 border-2 p-2 text-center transition duration-300 ease-out hover:z-20 hover:scale-[1.06] focus-visible:z-20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 motion-reduce:transition-none'}
        style={style}
      >
        <span className={'flex size-8 shrink-0 items-center justify-center rounded-full ' + (isSelected ? 'bg-white/20' : 'bg-white/80')}>
          <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span
          lang="pt-BR"
          className="block w-full min-w-0 max-w-full whitespace-normal text-balance text-[11px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#292723]"
          style={{ color: isSelected ? '#ffffff' : '#292723', whiteSpace: 'normal', overflowWrap: 'anywhere', hyphens: 'auto' }}
        >
          {subject.name}
        </span>
        <span className="text-[10px] font-medium leading-3.5 opacity-75" style={{ color: isSelected ? '#ffffff' : palette.accent }}>
          {subject.topics.length} assuntos
        </span>
        {isSelected && <Check size={13} className="absolute right-3 top-3" strokeWidth={2.7} aria-hidden="true" />}
      </button>
    );
  };

  const renderTopicButton = (
    subject: LearningSubject,
    item: string,
    index: number,
    compact = false,
    position?: { x: number; y: number },
  ) => {
    const palette = subjectPalettes[subject.id] ?? { accent: '#756d62', surface: '#f1eee8' };
    const isSelected = topic === item && subjectId === subject.id;
    const diameter = item.length > 32 ? 132 : item.length > 21 ? 124 : 116;
    const style = compact
      ? {
          backgroundColor: isSelected ? palette.accent : palette.surface,
          borderColor: isSelected ? palette.accent : '#ffffff',
          borderRadius: orbitalShape(index + 1),
          boxShadow: isSelected ? `0 10px 24px -18px ${palette.accent}aa` : '0 8px 22px -20px rgba(59,48,39,0.34)',
          color: isSelected ? '#ffffff' : '#292723',
        }
      : {
          left: `${position?.x ?? 50}%`,
          top: `${position?.y ?? 50}%`,
          width: `${diameter}px`,
          height: `${diameter}px`,
          backgroundColor: isSelected ? palette.accent : palette.surface,
          borderColor: '#ffffff',
          borderRadius: orbitalShape(index + 1),
          boxShadow: isSelected
            ? `0 0 0 2px ${palette.accent}33, 0 16px 34px -20px ${palette.accent}99`
            : '0 10px 24px -20px rgba(59,48,39,0.38)',
          color: isSelected ? '#ffffff' : '#292723',
          animationDelay: `${Math.min(index * 42, 336)}ms`,
        };

    return (
      <button
        key={subject.id + '-' + item}
        ref={index === 0 ? compact ? firstTopicMobileRef : firstTopicDesktopRef : undefined}
        type="button"
        onClick={() => selectTopic(subject, item)}
        title={item}
        aria-pressed={isSelected}
        tabIndex={isTopicLevel ? undefined : -1}
        className={compact
          ? 'learning-orbit-node group relative flex min-h-[8rem] flex-col items-center justify-center gap-2 border-2 px-3 py-3 text-center transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_15px_28px_-20px_rgba(49,40,34,0.32)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 motion-reduce:transition-none'
          : 'learning-orbit-node absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1.5 border-2 p-2.5 text-center transition duration-300 ease-out hover:z-20 hover:scale-[1.05] focus-visible:z-20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 motion-reduce:transition-none'}
        style={style}
      >
        <span className={'flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ' + (isSelected ? 'bg-white/20 text-white' : 'bg-white/80')} style={!isSelected ? { color: palette.accent } : undefined}>
          {isSelected ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : index + 1}
        </span>
        <span
          lang="pt-BR"
          className={'block w-full min-w-0 max-w-full whitespace-normal text-balance text-[11px] font-medium leading-[1.2] ' + (isSelected ? 'text-white' : 'text-[#34312d]')}
          style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', hyphens: 'auto' }}
        >
          {item}
        </span>
      </button>
    );
  };

  return (
    <section className="min-w-0 py-2 xl:border-l xl:border-[#e7e1d9]/75 xl:pl-8 xl:pt-0" aria-labelledby="learning-map-title">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-[#a33a33]">
            <span className="flex size-6 items-center justify-center rounded-full bg-[#f6e7e2] text-[10px] tracking-normal">02</span>
            MAPA DE IDEIAS
          </p>
          <h2 id="learning-map-title" className="mt-2 font-serif text-[1.7rem] tracking-tight text-[#252320] sm:text-[1.95rem]">
            Explore por onde <span className="italic text-[#a33a33]">começar</span>
          </h2>
          {/* <p className="mt-2 max-w-xl text-[14px] leading-6 text-[#6f6b64]">
            Siga uma curiosidade e veja os assuntos se conectarem.
          </p> */}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="shrink-0 pb-1 text-[12px] text-[#6f6b64]">
            {LEARNING_SUBJECTS.length} áreas <span className="mx-1 text-[#c8a9a1]">·</span> {LEARNING_SUBJECTS.reduce((total, subject) => total + subject.topics.length, 0)} assuntos
          </span>
          {(subjectId !== 'general' || topic.trim() || expandedSubjectId) && onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Limpar seleção de área e assunto"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#a33a33] transition hover:bg-[#f8e9e4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]"
            >
              <X size={13} aria-hidden="true" /> Limpar
            </button>
          )}
        </div>
      </header>

      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <label className="flex min-w-0 flex-1 items-center gap-3 rounded-full border border-[#e1dbd1] bg-white/75 px-4 py-2.5 shadow-[0_8px_24px_-22px_rgba(43,34,27,0.45)] transition focus-within:border-[#bd6b60] focus-within:shadow-[0_0_0_3px_rgba(185,56,50,0.08)]">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f6eee7] text-[#a33a33]">
            <Search size={15} aria-hidden="true" />
          </span>
          <input
            type="text"
            value={topicSearch}
            onChange={(event) => onTopicSearchChange(event.target.value)}
            placeholder="Encontre uma disciplina ou assunto"
            aria-label="Buscar disciplina ou assunto"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-[#292723] outline-none placeholder:text-[#827c73]"
          />
          {topicSearch && (
            <button
              type="button"
              onClick={() => onTopicSearchChange('')}
              aria-label="Limpar busca"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#736d64] transition hover:bg-[#f7ebe7] hover:text-[#a33a33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={onChooseForMe}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[#f6e8e3] px-4 text-[12px] font-semibold text-[#843c35] shadow-[0_8px_22px_-20px_rgba(126,41,34,0.6)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#f0dbd4] hover:text-[#74302b] hover:shadow-[0_12px_22px_-18px_rgba(126,41,34,0.62)] active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]/55 motion-reduce:transition-none"
        >
          <span className="flex size-9 items-center justify-center rounded-full shadow-sm shadow-[#762a25]/25" style={{ backgroundColor: '#b93832', color: '#ffffff' }}>
            <BrainCircuit size={18} strokeWidth={2.2} aria-hidden="true" />
          </span>
          Deixe o Coru escolher
        </button>
      </div>

      {normalizedTopicSearch && (
        <div role="region" aria-label="Resultados da busca" aria-live="polite" className="mt-3 max-h-64 overflow-y-auto rounded-[1.6rem_0.75rem_1.6rem_0.75rem] border border-white/90 bg-[#fffdfa]/95 p-2 shadow-[0_16px_42px_-30px_rgba(50,41,35,0.32)]">
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <p className="text-[12px] font-semibold text-[#49453f]">Resultados da busca</p>
            <span className="text-[11px] text-[#6f6b64]">{matchingTopics.length} encontrado{matchingTopics.length === 1 ? '' : 's'}</span>
          </div>
          {matchingTopics.length > 0 ? (
            <div className="space-y-1">
              {matchingTopics.map(({ item, subject }) => {
                const isSelected = topic === item && subjectId === subject.id;
                const Icon = subjectIcons[subject.id] ?? BookOpen;
                const palette = subjectPalettes[subject.id] ?? { accent: '#756d62', surface: '#f1eee8' };
                return (
                  <button
                    key={subject.id + '-' + item}
                    type="button"
                    onClick={() => selectTopic(subject, item)}
                    aria-pressed={isSelected}
                    className={'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#b93832] motion-reduce:transition-none ' + (isSelected ? 'bg-[#fbefec]' : 'hover:bg-white')}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: palette.surface, color: palette.accent }}>
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-[#302d29]">{item}</span>
                      <span className="mt-0.5 block text-[12px] text-[#6f6b64]">{subject.name}</span>
                    </span>
                    {isSelected ? <Check size={15} className="shrink-0 text-[#b93832]" aria-hidden="true" /> : <ArrowRight size={15} className="shrink-0 text-[#99948a]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="px-3 py-5 text-center text-[12px] leading-5 text-[#6f6b64]">Nenhum assunto encontrado. Tente outra busca ou escreva um tema livre.</p>
          )}
        </div>
      )}

      <nav className="mt-5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px]" aria-label="Seu percurso no mapa">
        <span className="font-medium text-[#716b62]">Seu percurso</span>
        <ChevronRight size={13} className="shrink-0 text-[#c0b8ad]" aria-hidden="true" />
        {activeSubject ? (
          <>
            <button type="button" onClick={returnToSubjects} className="rounded-full px-2 py-1 font-medium text-[#716b62] transition hover:bg-white hover:text-[#a33a33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]">Áreas</button>
            <ChevronRight size={13} className="shrink-0 text-[#c0b8ad]" aria-hidden="true" />
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-1 font-semibold text-[#302d29]">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: subjectPalettes[activeSubject.id]?.accent ?? '#a33a33' }} />
              <span className="truncate">{activeSubject.name}</span>
            </span>
          </>
        ) : (
          <span className="font-semibold text-[#302d29]">Áreas do conhecimento</span>
        )}
        {activeSubject && (
          <button
            type="button"
            onClick={returnToSubjects}
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#a33a33] transition hover:bg-[#f8e9e4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b93832]"
          >
            <ArrowLeft size={13} aria-hidden="true" /> Trocar área
          </button>
        )}
      </nav>

      <div className="hidden min-[640px]:block" role="group" aria-label="Mapa radial de disciplinas e assuntos">
        <div className="relative mx-auto mt-1 aspect-square w-full max-w-[660px]">
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
            <circle cx="50" cy="50" r="48" fill="none" stroke="#efe8df" strokeWidth="0.32" />
            <circle cx="50" cy="50" r="38" fill="none" stroke="#e8e0d7" strokeWidth="0.35" strokeDasharray="0.7 1.8" />
          </svg>

          <div
            className={
              'absolute inset-0 origin-center '
              + (isTopicLevel
                ? 'learning-radial-spin-out pointer-events-none'
                : 'learning-radial-spin-in pointer-events-auto')
            }
            aria-hidden={isTopicLevel}
          >
            <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
              {subjectPositions.map((position, index) => {
                const subject = LEARNING_SUBJECTS[index];
                const palette = subject
                  ? subjectPalettes[subject.id] ?? { accent: '#756d62', surface: '#f1eee8' }
                  : { accent: '#756d62', surface: '#f1eee8' };
                const isSelectedConnection = subjectId === subject?.id;
                return (
                  <path
                    key={'subject-connector-' + (subject?.id ?? index)}
                    d={radialConnectorPath(position.x, position.y, index)}
                    fill="none"
                    stroke={isSelectedConnection ? palette.accent : '#d5cdc2'}
                    strokeWidth={isSelectedConnection ? '0.55' : '0.34'}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className="transition-[stroke,stroke-width] duration-500"
                  />
                );
              })}
            </svg>
            {LEARNING_SUBJECTS.map((subject, index) => renderSubjectButton(subject, index))}
            <button
              type="button"
              onClick={() => firstSubjectDesktopRef.current?.focus()}
              aria-label="Focar na primeira disciplina"
              tabIndex={isTopicLevel ? -1 : 0}
              className="absolute left-1/2 top-1/2 z-20 flex size-[clamp(10.25rem,22vw,11rem)] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-[52%_48%_39%_61%/48%_58%_42%_52%] border border-[#edc9c1] bg-[#fff9f6] px-4 text-center shadow-[0_20px_42px_-30px_rgba(122,55,46,0.34)] transition duration-300 hover:rotate-[-2deg] hover:scale-[1.025] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 motion-reduce:transition-none"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-[#f5e6e1] text-[#a33a33]"><BookOpen size={19} aria-hidden="true" /></span>
              <span className="mt-1 font-serif text-[16px] leading-5 text-[#302d29]">Uma ideia abre caminhos</span>
            </button>
          </div>

          {topicSubject && (
            <div
              key={topicSubject.id}
              className={
                'absolute inset-0 origin-center '
                + (isTopicLevel
                  ? 'learning-radial-spin-in pointer-events-auto'
                  : 'learning-radial-spin-out pointer-events-none')
              }
              aria-hidden={!isTopicLevel}
            >
              <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
                {topicPositions.map((position, index) => {
                  const palette = subjectPalettes[topicSubject.id] ?? { accent: '#756d62', surface: '#f1eee8' };
                  const isSelectedConnection = topic === topicSubject.topics[index];
                  return (
                    <path
                      key={'topic-connector-' + topicSubject.id + '-' + index}
                      d={radialConnectorPath(position.x, position.y, index)}
                      fill="none"
                      stroke={isSelectedConnection ? palette.accent : `${palette.accent}46`}
                      strokeWidth={isSelectedConnection ? '0.55' : '0.34'}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      className="transition-[stroke,stroke-width] duration-500"
                    />
                  );
                })}
              </svg>
              {topicSubject.topics.map((item, index) => renderTopicButton(topicSubject, item, index, false, topicPositions[index]))}
              <button
                type="button"
                onClick={returnToSubjects}
                aria-label={'Voltar às disciplinas a partir de ' + topicSubject.name}
                tabIndex={isTopicLevel ? 0 : -1}
                className="absolute left-1/2 top-1/2 z-20 flex size-[clamp(10.25rem,22vw,11rem)] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-[46%_54%_55%_45%/54%_46%_58%_42%] px-5 text-center text-white shadow-[0_18px_42px_-28px_rgba(49,40,34,0.42)] transition duration-300 hover:rotate-[2deg] hover:scale-[1.025] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 motion-reduce:transition-none"
                style={{ backgroundColor: subjectPalettes[topicSubject.id]?.accent ?? '#a33a33' }}
              >
                {(() => {
                  const Icon = subjectIcons[topicSubject.id] ?? BookOpen;
                  return <span className="flex size-10 items-center justify-center rounded-full bg-white/20"><Icon size={19} aria-hidden="true" /></span>;
                })()}
                <span className="font-serif text-[17px] leading-5">{topicSubject.name}</span>
                <span className="text-[11px] text-white/80">{topicSubject.topics.length} assuntos · voltar</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 min-[640px]:hidden">
        {activeSubject ? (
          <div>
            <div className="mb-3 flex items-center gap-2.5">
              {(() => {
                const Icon = subjectIcons[activeSubject.id] ?? BookOpen;
                const palette = subjectPalettes[activeSubject.id] ?? { accent: '#756d62', surface: '#f1eee8' };
                return <span className="flex size-10 items-center justify-center rounded-full" style={{ backgroundColor: palette.surface, color: palette.accent }}><Icon size={18} aria-hidden="true" /></span>;
              })()}
              <div>
                <p className="text-[14px] font-semibold text-[#302d29]">{activeSubject.name}</p>
                <p className="text-[12px] text-[#6f6b64]">{activeSubject.topics.length} assuntos para explorar</p>
              </div>
            </div>
            <div role="group" className="grid grid-cols-2 gap-2.5" aria-label={'Assuntos de ' + activeSubject.name}>
              {activeSubject.topics.map((item, index) => renderTopicButton(activeSubject, item, index, true))}
            </div>
          </div>
        ) : (
          <div role="group" className="grid grid-cols-2 gap-2.5" aria-label="Disciplinas disponíveis">
            {LEARNING_SUBJECTS.map((subject, index) => renderSubjectButton(subject, index, true))}
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-3 border-t border-[#e7e2da]/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] leading-5 text-[#6f6b64]" role="status" aria-live="polite">
          {activeSubject
            ? topic.trim()
              ? topic === activeSubject.name
                ? 'Área selecionada: ' + activeSubject.name + '. Comece por aqui ou escolha um assunto.'
                : 'Assunto selecionado: ' + topic
              : 'Explore os assuntos de ' + activeSubject.name + ' e escolha por onde começar.'
            : subjectId === 'general' ? 'Você também pode escrever qualquer tema e deixar o Coru encontrar uma área.' : 'Escolha uma área para ver seus assuntos.'}
        </p>
        {activeSubject && (
          <button
            type="submit"
            form="learning-start-form"
            disabled={!topic.trim()}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#b93832]/40 bg-white/65 px-4 text-[12px] font-semibold text-[#a33a33] transition hover:border-[#b93832] hover:bg-[#fff5f2] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b93832]/20 disabled:cursor-not-allowed disabled:border-[#e4dfd8] disabled:bg-[#e4dfd8] disabled:text-[#77736c] motion-reduce:transition-none"
          >
            <BookOpen size={15} aria-hidden="true" /> {topic === activeSubject.name ? 'Começar por esta área' : 'Começar com este assunto'}
          </button>
        )}
      </div>
    </section>
  );
}
