import React, { useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { JellyFlavorId, SequenceSlide } from '../types/studio';
import { extractPixelGridAndPreview, JELLY_FLAVORS } from '../utils/presets';
import { playToyPop } from '../utils/soundFx';

interface SequencePanelProps {
  slides: SequenceSlide[];
  activeSlideIndex: number;
  onSelectSlide: (idx: number) => void;
  onUpdateSlide: (idx: number, patch: Partial<SequenceSlide>) => void;
  onAddSlides: (newSlides: SequenceSlide[]) => void;
  onMoveSlide: (idx: number, dir: -1 | 1) => void;
  onDuplicateSlide: (idx: number) => void;
  onDeleteSlide: (idx: number) => void;
  soundEnabled: boolean;
}

const FLAVOR_LIST = Object.values(JELLY_FLAVORS);

export const SequencePanel: React.FC<SequencePanelProps> = ({
  slides,
  activeSlideIndex,
  onSelectSlide,
  onUpdateSlide,
  onAddSlides,
  onMoveSlide,
  onDuplicateSlide,
  onDeleteSlide,
  soundEnabled,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeSlide = slides[activeSlideIndex] || slides[0];

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const loadedSlides: SequenceSlide[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = url;
        });
        const { pixelData, previewDataUrl } = extractPixelGridAndPreview(img);
        const cleanName = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[-_]+/g, ' ')
          .trim()
          .slice(0, 22)
          .toUpperCase();

        const flavorKeys = Object.keys(JELLY_FLAVORS) as JellyFlavorId[];
        const flavor = flavorKeys[(slides.length + i) % flavorKeys.length];

        loadedSlides.push({
          id: `custom-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          titleIntro: 'ADIVINHA QUEM É?',
          revealName: cleanName || `SURPRESA ${slides.length + i + 1}`,
          flavor,
          previewDataUrl,
          pixelData,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    if (loadedSlides.length > 0) {
      if (soundEnabled) playToyPop();
      onAddSlides(loadedSlides);
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Add Multiple Images CTA */}
      <div className="rounded-3xl border-2 border-purple-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-indigo-950">
              Sequência de Imagens ({slides.length})
            </h3>
            <p className="text-sm text-indigo-900/70">
              Envie várias imagens para criar um vídeo completo com vários desafios seguidos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="toy-btn inline-flex min-h-[48px] items-center gap-2.5 rounded-2xl border-b-4 border-pink-700 bg-pink-500 px-5 py-3 font-display text-base font-bold text-white hover:bg-pink-400 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ImagePlus className="h-5 w-5" />
            Adicionar Imagens
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
          />
        </div>

        {/* Slide List */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {slides.map((slide, idx) => {
            const isSelected = idx === activeSlideIndex;
            const flavor = JELLY_FLAVORS[slide.flavor] || JELLY_FLAVORS.uva;
            return (
              <div
                key={slide.id}
                className={`flex items-center gap-3 rounded-2xl border-2 p-3 transition-colors ${
                  isSelected
                    ? 'border-purple-600 bg-purple-50'
                    : 'border-amber-200/80 bg-amber-50/40 hover:border-purple-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (soundEnabled) playToyPop();
                    onSelectSlide(idx);
                  }}
                  className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 border-white shadow cursor-pointer group"
                  title="Tocar este desafio"
                >
                  <img
                    src={slide.previewDataUrl}
                    alt={slide.revealName}
                    className="h-full w-full object-cover"
                  />
                  <span
                    className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white shadow"
                    style={{ backgroundColor: flavor.swatch }}
                  >
                    {idx + 1}
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (soundEnabled) playToyPop();
                      onSelectSlide(idx);
                    }}
                    className="block w-full text-left cursor-pointer"
                  >
                    <p className="truncate font-display text-base font-bold text-indigo-950">
                      {slide.revealName || 'Sem nome'}
                    </p>
                    <p className="truncate text-xs font-semibold text-indigo-900/60">
                      {slide.titleIntro} · {flavor.label}
                    </p>
                  </button>

                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectSlide(idx)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-purple-600 px-2.5 text-xs font-bold text-white hover:bg-purple-500 cursor-pointer"
                      title="Ver no palco"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Abrir
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveSlide(idx, -1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-50 disabled:opacity-40 cursor-pointer"
                      title="Subir na sequência"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => onMoveSlide(idx, 1)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-50 disabled:opacity-40 cursor-pointer"
                      title="Descer na sequência"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateSlide(idx)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-50 cursor-pointer"
                      title="Duplicar slide"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={slides.length <= 1}
                      onClick={() => onDeleteSlide(idx)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                      title="Remover slide"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Slide Editor */}
      {activeSlide && (
        <div className="rounded-3xl border-2 border-sky-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            <h3 className="font-display text-lg font-bold text-indigo-950">
              Editar Desafio #{activeSlideIndex + 1}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-bold text-indigo-950">
              Pergunta Inicial (no vídeo)
              <input
                type="text"
                maxLength={36}
                value={activeSlide.titleIntro}
                onChange={(e) =>
                  onUpdateSlide(activeSlideIndex, { titleIntro: e.target.value })
                }
                placeholder="Ex: ADIVINHA QUEM É?"
                className="rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-base font-semibold text-indigo-950 focus:border-purple-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-bold text-indigo-950">
              Nome Revelado no Final
              <input
                type="text"
                maxLength={24}
                value={activeSlide.revealName}
                onChange={(e) =>
                  onUpdateSlide(activeSlideIndex, { revealName: e.target.value })
                }
                placeholder="Ex: DINO FELIZ"
                className="rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-base font-semibold text-indigo-950 focus:border-purple-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-sm font-bold text-indigo-950">
              Cor / Sabor da Gelatina
            </p>
            <div className="flex flex-wrap gap-2.5">
              {FLAVOR_LIST.map((fl) => {
                const active = activeSlide.flavor === fl.id;
                return (
                  <button
                    key={fl.id}
                    type="button"
                    onClick={() => {
                      if (soundEnabled) playToyPop();
                      onUpdateSlide(activeSlideIndex, { flavor: fl.id });
                    }}
                    className={`toy-btn flex min-h-[44px] items-center gap-2 rounded-2xl border-2 px-3.5 py-2 text-sm font-bold cursor-pointer ${
                      active
                        ? 'border-indigo-950 bg-indigo-950 text-white shadow-md'
                        : 'border-indigo-100 bg-amber-50/50 text-indigo-950 hover:border-indigo-300'
                    }`}
                  >
                    <span
                      className="h-5 w-5 rounded-full border-2 border-white shadow-sm"
                      style={{ backgroundColor: fl.swatch }}
                    />
                    {fl.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
