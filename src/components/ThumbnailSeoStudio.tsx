import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Hash,
  Sparkles,
  Tag,
  Type,
  Wand2,
} from 'lucide-react';
import {
  SequenceSlide,
  ThumbnailBgTheme,
  ThumbnailConfig,
  ThumbnailLayoutMode,
} from '../types/studio';
import { JELLY_FLAVORS } from '../utils/presets';
import { playToyPop } from '../utils/soundFx';
import { formatTimestamp, SLIDE_DURATION } from '../utils/timeline';

interface ThumbnailSeoStudioProps {
  slides: SequenceSlide[];
  activeSlideIndex: number;
  channelHandle: string;
  onCapture3DFrame: () => string | null;
  initial3DCapture?: string | null;
  soundEnabled: boolean;
}

const BG_THEMES: Array<{
  id: ThumbnailBgTheme;
  label: string;
  c1: string;
  c2: string;
  ray: string;
}> = [
  { id: 'raios', label: 'Sol Explosivo', c1: '#F97316', c2: '#FACC15', ray: 'rgba(255,255,255,0.25)' },
  { id: 'arcoiris', label: 'Arco-Íris', c1: '#EC4899', c2: '#38BDF8', ray: 'rgba(255,255,255,0.22)' },
  { id: 'galaxia', label: 'Galáxia Pop', c1: '#4C1D95', c2: '#2563EB', ray: 'rgba(56,189,248,0.22)' },
  { id: 'pop', label: 'Céu Brilhante', c1: '#0284C7', c2: '#2DD4BF', ray: 'rgba(254,240,138,0.24)' },
  { id: 'doce', label: 'Algodão Doce', c1: '#DB2777', c2: '#A855F7', ray: 'rgba(253,224,71,0.22)' },
];

const LAYOUT_MODES: Array<{ id: ThumbnailLayoutMode; label: string }> = [
  { id: 'split_mystery', label: 'Mistério + Seta' },
  { id: 'double_reveal', label: '1 PX vs 16.384 PX' },
  { id: 'mosaic_zoom', label: 'Super Zoom 3D' },
];

const HEADLINE_PRESETS = [
  'QUEM É ESSE?!',
  '16.384 PIXELS!',
  'ADIVINHA AGORA!',
  'GELATINA MÁGICA!',
  'NÍVEL IMPOSSÍVEL!',
];

const BADGE_PRESETS = ['DESAFIO KIDS', 'NOVO VÍDEO!', 'ADIVINHA!', 'SUPER FÁCIL'];

const KIDS_TAG_PACKS = [
  'adivinha quem é',
  'youtube kids brasil',
  'fatiador de pixels',
  'gelatina colorida',
  'desafios infantis',
  'jogos educativos crianças',
  'pixel art infantil',
  'asmr infantil',
  'brincadeiras divertidas',
  'descubra o personagem',
  'cores para crianças',
  'vídeo infantil educativo',
];

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
}

function drawRoundedCardImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  x: number,
  y: number,
  size: number,
  angleRad: number,
  borderColor: string,
  pixelateBlocks?: number
) {
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(angleRad);

  // Drop shadow
  ctx.shadowColor = 'rgba(15, 23, 42, 0.48)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 14;

  // White/bright outer frame
  ctx.fillStyle = borderColor;
  ctx.beginPath();
  ctx.roundRect(-size / 2 - 14, -size / 2 - 14, size + 28, size + 28, 34);
  ctx.fill();

  ctx.shadowColor = 'transparent';

  // Inner clip
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, 22);
  ctx.clip();

  if (pixelateBlocks && pixelateBlocks > 0) {
    const tmp = document.createElement('canvas');
    tmp.width = pixelateBlocks;
    tmp.height = pixelateBlocks;
    const tctx = tmp.getContext('2d')!;
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(img, 0, 0, pixelateBlocks, pixelateBlocks);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, -size / 2, -size / 2, size, size);
    ctx.imageSmoothingEnabled = true;

    // Subtle mosaic grid lines for toy feel
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    const step = size / pixelateBlocks;
    for (let k = 1; k < pixelateBlocks; k++) {
      ctx.beginPath();
      ctx.moveTo(-size / 2 + k * step, -size / 2);
      ctx.lineTo(-size / 2 + k * step, size / 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-size / 2, -size / 2 + k * step);
      ctx.lineTo(size / 2, -size / 2 + k * step);
      ctx.stroke();
    }
  } else {
    const iw = img instanceof HTMLImageElement ? img.naturalWidth || img.width : img.width;
    const ih = img instanceof HTMLImageElement ? img.naturalHeight || img.height : img.height;
    const m = Math.min(iw, ih);
    ctx.drawImage(img, (iw - m) / 2, (ih - m) / 2, m, m, -size / 2, -size / 2, size, size);
  }

  ctx.restore();
}

export const ThumbnailSeoStudio: React.FC<ThumbnailSeoStudioProps> = ({
  slides,
  activeSlideIndex,
  channelHandle,
  onCapture3DFrame,
  initial3DCapture = null,
  soundEnabled,
}) => {
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [captured3DUrl, setCaptured3DUrl] = useState<string | null>(initial3DCapture);

  const [config, setConfig] = useState<ThumbnailConfig>({
    headline: 'QUEM É ESSE?!',
    badgeText: 'DESAFIO KIDS',
    bgTheme: 'raios',
    layoutMode: 'split_mystery',
    showArrow: true,
    showQuestionMarks: true,
    showPixelBadge: true,
    showConfetti: true,
    headlineColor: '#FDE047',
    use3DCapture: false,
    selectedSlideIndex: activeSlideIndex,
  });

  // SEO State
  const primarySlide = slides[config.selectedSlideIndex] || slides[0];
  const [seoTitle, setSeoTitle] = useState(
    `Adivinha Quem Está na Gelatina! 1 até 16.384 Pixels (${slides.length} Desafios Kids)`
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([
    'adivinha quem é',
    'youtube kids brasil',
    'fatiador de pixels',
    'gelatina colorida',
    'desafios infantis',
    'jogos educativos crianças',
    'pixel art infantil',
    'descubra o personagem',
  ]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadedThumb, setDownloadedThumb] = useState(false);

  // Keep selectedSlideIndex valid if slides shrink
  useEffect(() => {
    if (config.selectedSlideIndex >= slides.length) {
      setConfig((prev) => ({ ...prev, selectedSlideIndex: 0 }));
    }
  }, [slides.length, config.selectedSlideIndex]);

  const titleTemplates = useMemo(() => {
    const names = slides
      .slice(0, 3)
      .map((s) => s.revealName)
      .filter(Boolean)
      .join(', ');
    const first = primarySlide?.revealName || 'SURPRESA';
    return [
      `Adivinha Quem Está na Gelatina! 1 até 16.384 Pixels (${slides.length} Desafios)`,
      `Você Consegue Adivinhar ${first}? Desafio dos Pixels Kids!`,
      `Cortando Gelatina até 16.384 Pixels! Quem é? (${names || 'Kids'})`,
      `Jogo da Adivinhação Infantil: ${slides.length} Personagens Secretos nos Pixels!`,
      `1 Pixel vs 16.384 Pixels! Desafio Divertido para Crianças`,
    ];
  }, [slides, primarySlide]);

  const generatedDescription = useMemo(() => {
    const chapters = slides
      .map((s, idx) => `${formatTimestamp(idx * SLIDE_DURATION)} - Desafio ${idx + 1}: ${s.titleIntro} (${s.revealName})`)
      .join('\n');

    return [
      `Vamos brincar de adivinhar quem está escondido dentro da gelatina colorida? Cada corte transforma 1 pixel gigante até chegar em 16.384 pixels!`,
      ``,
      `Escreva nos comentários quantos personagens você acertou antes da revelação final!`,
      ``,
      `CAPÍTULOS DO VÍDEO:`,
      chapters,
      ``,
      `Inscreva-se no canal ${channelHandle || '@CanalKids'} para mais desafios mágicos, cores e jogos educativos infantis!`,
      ``,
      `#YouTubeKids #AdivinhaQuemE #PixelArt #DesafiosInfantis #VideoInfantil`,
    ].join('\n');
  }, [slides, channelHandle]);

  // Draw 1280x720 Thumbnail Canvas whenever config or source image changes
  useEffect(() => {
    const canvas = thumbCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const slide = slides[config.selectedSlideIndex] || slides[0];
    if (!slide) return;

    const srcUrl =
      config.use3DCapture && captured3DUrl ? captured3DUrl : slide.previewDataUrl;

    const img = new Image();
    img.onload = () => {
      const W = 1280;
      const H = 720;
      const theme = BG_THEMES.find((t) => t.id === config.bgTheme) || BG_THEMES[0];

      // 1. Base vibrant gradient
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, theme.c1);
      bgGrad.addColorStop(1, theme.c2);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // 2. Explosive Sunburst Rays / Rainbow Stripes
      if (config.bgTheme === 'arcoiris') {
        const stripeColors = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#38BDF8', '#A855F7'];
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate(-0.22);
        const sw = 180;
        for (let i = -6; i <= 6; i++) {
          ctx.fillStyle = stripeColors[((i % stripeColors.length) + stripeColors.length) % stripeColors.length];
          ctx.globalAlpha = 0.35;
          ctx.fillRect(i * sw, -900, sw, 1800);
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      } else {
        ctx.save();
        ctx.translate(W * 0.52, H * 0.5);
        ctx.fillStyle = theme.ray;
        const numRays = 18;
        for (let i = 0; i < numRays; i++) {
          const a1 = (i * 2 * Math.PI) / numRays;
          const a2 = ((i + 0.5) * 2 * Math.PI) / numRays;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a1) * 1100, Math.sin(a1) * 1100);
          ctx.lineTo(Math.cos(a2) * 1100, Math.sin(a2) * 1100);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Soft bright radial glow behind subject
      const centerGlow = ctx.createRadialGradient(W * 0.65, H * 0.52, 40, W * 0.65, H * 0.52, 520);
      centerGlow.addColorStop(0, 'rgba(255,255,255,0.48)');
      centerGlow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, W, H);

      // 3. Confetti & Sparkles
      if (config.showConfetti) {
        const dots = [
          [90, 120, '#FDE047', 16],
          [1170, 110, '#FFFFFF', 18],
          [120, 610, '#5EEAD4', 15],
          [1160, 600, '#FDE047', 20],
          [640, 80, '#F472B6', 14],
          [590, 650, '#FFFFFF', 16],
          [280, 645, '#FDE047', 13],
          [960, 95, '#5EEAD4', 15],
        ] as const;
        dots.forEach(([x, y, col, r]) => {
          ctx.save();
          ctx.fillStyle = col;
          drawStar(ctx, x, y, 5, r * 1.4, r * 0.6);
          ctx.fill();
          ctx.restore();
        });
      }

      // 4. Layout Compositions
      const flavorSwatch = (JELLY_FLAVORS[slide.flavor] || JELLY_FLAVORS.uva).swatch;

      if (config.layoutMode === 'split_mystery') {
        // Left mystery pixelated card
        drawRoundedCardImage(ctx, img, 80, 230, 355, -0.055, '#FFFFFF', 7);
        // Right clear character or 3D capture card
        drawRoundedCardImage(ctx, img, 795, 215, 385, 0.045, '#FDE047');

        if (config.showQuestionMarks) {
          ctx.save();
          ctx.translate(255, 408);
          ctx.rotate(-0.055);
          ctx.font = '700 170px Fredoka, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 18;
          ctx.strokeStyle = '#1E1B4B';
          ctx.strokeText('?', 0, 0);
          ctx.fillStyle = '#FDE047';
          ctx.fillText('?', 0, 0);
          ctx.restore();
        }

        if (config.showArrow) {
          // Big bold curved comic arrow from left card to right card
          ctx.save();
          ctx.translate(610, 415);
          ctx.rotate(-0.04);
          ctx.shadowColor = 'rgba(0,0,0,0.4)';
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 8;

          ctx.beginPath();
          ctx.moveTo(-125, -28);
          ctx.lineTo(30, -28);
          ctx.lineTo(30, -72);
          ctx.lineTo(135, 0);
          ctx.lineTo(30, 72);
          ctx.lineTo(30, 28);
          ctx.lineTo(-125, 28);
          ctx.closePath();

          ctx.lineWidth = 14;
          ctx.strokeStyle = '#1E1B4B';
          ctx.stroke();
          ctx.fillStyle = '#EF4444';
          ctx.fill();
          ctx.restore();
        }
      } else if (config.layoutMode === 'double_reveal') {
        // Side-by-side 1px vs 16,384px
        drawRoundedCardImage(ctx, img, 95, 235, 375, -0.04, '#FFFFFF', 4);
        drawRoundedCardImage(ctx, img, 810, 235, 375, 0.04, '#FFFFFF');

        // Bottom labels on cards
        const drawTag = (tx: number, ty: number, txt: string, bg: string) => {
          ctx.save();
          ctx.fillStyle = bg;
          ctx.strokeStyle = '#1E1B4B';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.roundRect(tx - 115, ty - 28, 230, 56, 28);
          ctx.fill();
          ctx.stroke();
          ctx.font = '700 28px Fredoka, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(txt, tx, ty + 2);
          ctx.restore();
        };
        drawTag(282, 625, '4 PIXELS', flavorSwatch);
        drawTag(998, 625, '16.384 PIXELS', '#10B981');

        // VS starburst in center
        ctx.save();
        ctx.fillStyle = '#EF4444';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 10;
        drawStar(ctx, 640, 420, 12, 92, 66);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 58px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#1E1B4B';
        ctx.lineWidth = 8;
        ctx.strokeText('VS', 640, 424);
        ctx.fillText('VS', 640, 424);
        ctx.restore();
      } else {
        // mosaic_zoom: Big feature card on right + pixel mini inset
        drawRoundedCardImage(ctx, img, 720, 145, 470, 0.035, '#FFFFFF');
        drawRoundedCardImage(ctx, img, 555, 420, 215, -0.08, '#FDE047', 6);

        if (config.showQuestionMarks) {
          ctx.save();
          ctx.font = '700 110px Fredoka, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#1E1B4B';
          ctx.lineWidth = 12;
          ctx.strokeText('???', 662, 540);
          ctx.fillText('???', 662, 540);
          ctx.restore();
        }
      }

      // 5. Giant Impact Headline
      ctx.save();
      const headline = (config.headline || 'QUEM É ESSE?!').toUpperCase();
      if (config.layoutMode === 'mosaic_zoom') {
        // Left-aligned stacked headline
        const words = headline.split(' ');
        const line1 = words.slice(0, Math.ceil(words.length / 2)).join(' ');
        const line2 = words.slice(Math.ceil(words.length / 2)).join(' ');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '700 84px Fredoka, sans-serif';
        ctx.lineJoin = 'round';

        const drawBigText = (txt: string, x: number, y: number, col: string) => {
          ctx.shadowColor = 'rgba(15, 23, 42, 0.55)';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 10;
          ctx.lineWidth = 20;
          ctx.strokeStyle = '#1E1B4B';
          ctx.strokeText(txt, x, y);
          ctx.shadowColor = 'transparent';
          ctx.fillStyle = col;
          ctx.fillText(txt, x, y);
        };

        drawBigText(line1, 72, 260, config.headlineColor);
        if (line2) drawBigText(line2, 72, 360, '#FFFFFF');
      } else {
        // Centered top banner headline
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fontSize = headline.length > 16 ? 82 : 98;
        ctx.font = `700 ${fontSize}px Fredoka, sans-serif`;
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(15, 23, 42, 0.55)';
        ctx.shadowOffsetY = 10;
        ctx.lineWidth = 22;
        ctx.strokeStyle = '#1E1B4B';
        ctx.strokeText(headline, W / 2, 108);
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = config.headlineColor;
        ctx.fillText(headline, W / 2, 108);
      }
      ctx.restore();

      // 6. Top/Corner Impact Badge
      if (config.badgeText.trim()) {
        ctx.save();
        const bx = config.layoutMode === 'mosaic_zoom' ? 235 : 195;
        const by = config.layoutMode === 'mosaic_zoom' ? 125 : 645;
        ctx.translate(bx, by);
        ctx.rotate(-0.04);
        ctx.fillStyle = '#EC4899';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 6;
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.roundRect(-155, -34, 310, 68, 34);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.stroke();

        ctx.font = '700 30px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(config.badgeText.toUpperCase(), 0, 2);
        ctx.restore();
      }

      // 7. Pixel Counter Sticker
      if (config.showPixelBadge && config.layoutMode !== 'double_reveal') {
        ctx.save();
        ctx.translate(640, 648);
        ctx.fillStyle = '#1E1B4B';
        ctx.strokeStyle = '#2DD4BF';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(-175, -30, 350, 60, 30);
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 28px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#5EEAD4';
        ctx.fillText('1 → 16.384 PIXELS', 0, 2);
        ctx.restore();
      }

      // Crisp inner safe border
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
    };
    img.src = srcUrl;
  }, [config, slides, captured3DUrl]);

  const handleCapture3D = () => {
    const snap = onCapture3DFrame();
    if (snap) {
      if (soundEnabled) playToyPop();
      setCaptured3DUrl(snap);
      setConfig((prev) => ({ ...prev, use3DCapture: true }));
    }
  };

  const handleDownloadThumbnail = () => {
    const canvas = thumbCanvasRef.current;
    if (!canvas) return;
    if (soundEnabled) playToyPop();
    const link = document.createElement('a');
    link.download = `thumbnail-kids-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setDownloadedThumb(true);
    window.setTimeout(() => setDownloadedThumb(false), 2400);
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (soundEnabled) playToyPop();
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const toggleTag = (tag: string) => {
    if (soundEnabled) playToyPop();
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customTagInput.trim().toLowerCase();
    if (!cleaned) return;
    if (!selectedTags.includes(cleaned)) {
      setSelectedTags((prev) => [...prev, cleaned]);
    }
    setCustomTagInput('');
  };

  // SEO Checklist items
  const seoChecks = [
    {
      label: 'Título curto e forte (até 65 caracteres)',
      ok: seoTitle.trim().length >= 15 && seoTitle.trim().length <= 65,
    },
    {
      label: 'Palavra-chave "Adivinha" ou "Pixels" no título',
      ok: /adivinha|pixel|gelatina|kids/i.test(seoTitle),
    },
    {
      label: 'Pelo menos 8 tags infantis selecionadas',
      ok: selectedTags.length >= 8,
    },
    {
      label: 'Descrição com capítulos automáticos da sequência',
      ok: slides.length >= 1 && generatedDescription.includes('00:00'),
    },
    {
      label: 'Thumbnail 1280×720 pronta com texto curto e contraste',
      ok: config.headline.trim().length > 0 && config.headline.trim().length <= 22,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Thumbnail Designer (7 cols) */}
      <div className="xl:col-span-7 flex flex-col gap-5">
        <div className="rounded-3xl border-2 border-amber-300 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-indigo-950">
                Criador de Thumbnail Chamativa
              </h2>
              <p className="text-sm text-indigo-900/70">
                Formato oficial YouTube HD (1280 × 720 px) pronto para clicar!
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadThumbnail}
              className="toy-btn inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-b-4 border-emerald-700 bg-emerald-500 px-5 py-3 font-display text-base font-bold text-white hover:bg-emerald-400 cursor-pointer whitespace-nowrap shrink-0"
            >
              {downloadedThumb ? <Check className="h-5 w-5" /> : <Download className="h-5 w-5" />}
              {downloadedThumb ? 'Thumbnail Baixada!' : 'Baixar PNG HD'}
            </button>
          </div>

          {/* 16:9 Canvas Preview */}
          <div className="overflow-hidden rounded-2xl border-4 border-indigo-950 bg-indigo-950 shadow-lg">
            <canvas
              ref={thumbCanvasRef}
              width={1280}
              height={720}
              className="block w-full h-auto aspect-video"
            />
          </div>

          {/* Source & Layout Controls */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-bold text-indigo-950">Estilo da Thumbnail</p>
              <div className="flex flex-wrap gap-2">
                {LAYOUT_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (soundEnabled) playToyPop();
                      setConfig((p) => ({ ...p, layoutMode: m.id }));
                    }}
                    className={`toy-btn min-h-[42px] rounded-xl border-2 px-3.5 py-2 text-sm font-bold cursor-pointer ${
                      config.layoutMode === m.id
                        ? 'border-purple-600 bg-purple-600 text-white'
                        : 'border-indigo-100 bg-amber-50/60 text-indigo-950 hover:border-purple-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold text-indigo-950">Imagem de Destaque</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCapture3D}
                  className="toy-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl border-b-4 border-sky-700 bg-sky-500 px-3.5 py-2 text-sm font-bold text-white hover:bg-sky-400 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Capturar Palco 3D
                </button>
                {captured3DUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((p) => ({ ...p, use3DCapture: !p.use3DCapture }))
                    }
                    className={`min-h-[42px] rounded-xl border-2 px-3 py-2 text-xs font-bold cursor-pointer ${
                      config.use3DCapture
                        ? 'border-amber-500 bg-amber-100 text-amber-950'
                        : 'border-indigo-100 bg-white text-indigo-900'
                    }`}
                  >
                    {config.use3DCapture ? 'Usando 3D' : 'Usar 3D'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Pick Slide Thumbnail Source */}
          <div className="mt-4">
            <p className="mb-2 text-sm font-bold text-indigo-950">
              Personagem da Sequência na Capa
            </p>
            <div className="flex flex-wrap gap-2.5">
              {slides.map((s, idx) => {
                const selected = !config.use3DCapture && config.selectedSlideIndex === idx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (soundEnabled) playToyPop();
                      setConfig((p) => ({
                        ...p,
                        selectedSlideIndex: idx,
                        use3DCapture: false,
                      }));
                    }}
                    className={`flex items-center gap-2 rounded-2xl border-2 p-1.5 pr-3 cursor-pointer transition-all ${
                      selected
                        ? 'border-pink-500 bg-pink-50 shadow-sm'
                        : 'border-indigo-100 bg-white hover:border-indigo-300'
                    }`}
                  >
                    <img
                      src={s.previewDataUrl}
                      alt={s.revealName}
                      className="h-10 w-10 rounded-xl object-cover"
                    />
                    <span className="text-xs font-bold text-indigo-950">
                      {s.revealName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Background Theme & Headline Colors */}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-bold text-indigo-950">Fundo Vibrante</p>
              <div className="flex flex-wrap gap-2">
                {BG_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (soundEnabled) playToyPop();
                      setConfig((p) => ({ ...p, bgTheme: t.id }));
                    }}
                    className={`toy-btn flex min-h-[40px] items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      config.bgTheme === t.id
                        ? 'border-indigo-950 bg-indigo-950 text-white'
                        : 'border-indigo-100 bg-white text-indigo-950 hover:border-indigo-300'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-white"
                      style={{
                        background: `linear-gradient(135deg, ${t.c1}, ${t.c2})`,
                      }}
                    />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold text-indigo-950">Cor do Texto Principal</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { hex: '#FDE047', name: 'Amarelo Sol' },
                  { hex: '#FFFFFF', name: 'Branco' },
                  { hex: '#F472B6', name: 'Rosa Chiclete' },
                  { hex: '#5EEAD4', name: 'Menta' },
                ].map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setConfig((p) => ({ ...p, headlineColor: c.hex }))}
                    className={`toy-btn flex min-h-[40px] items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      config.headlineColor === c.hex
                        ? 'border-indigo-950 bg-indigo-950 text-white'
                        : 'border-indigo-100 bg-white text-indigo-950'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-indigo-900/20"
                      style={{ backgroundColor: c.hex }}
                    />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Headline & Badge Inputs */}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="flex flex-col gap-1.5 text-sm font-bold text-indigo-950">
                Texto Gigante da Capa
                <input
                  type="text"
                  maxLength={24}
                  value={config.headline}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, headline: e.target.value }))
                  }
                  className="rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-base font-bold text-indigo-950 focus:border-purple-500 focus:outline-none"
                />
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {HEADLINE_PRESETS.map((hp) => (
                  <button
                    key={hp}
                    type="button"
                    onClick={() => setConfig((p) => ({ ...p, headline: hp }))}
                    className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-950 hover:bg-amber-200 cursor-pointer"
                  >
                    {hp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex flex-col gap-1.5 text-sm font-bold text-indigo-950">
                Etiqueta de Destaque
                <input
                  type="text"
                  maxLength={18}
                  value={config.badgeText}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, badgeText: e.target.value }))
                  }
                  className="rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-base font-bold text-indigo-950 focus:border-purple-500 focus:outline-none"
                />
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {BADGE_PRESETS.map((bp) => (
                  <button
                    key={bp}
                    type="button"
                    onClick={() => setConfig((p) => ({ ...p, badgeText: bp }))}
                    className="rounded-lg bg-pink-100 px-2.5 py-1 text-xs font-bold text-pink-900 hover:bg-pink-200 cursor-pointer"
                  >
                    {bp}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Stickers Toggles */}
          <div className="mt-4">
            <p className="mb-2 text-sm font-bold text-indigo-950">Adesivos Divertidos</p>
            <div className="flex flex-wrap gap-2.5">
              {[
                { key: 'showArrow' as const, label: 'Seta Vermelha' },
                { key: 'showQuestionMarks' as const, label: 'Interrogações ???' },
                { key: 'showPixelBadge' as const, label: 'Selo 16.384 PX' },
                { key: 'showConfetti' as const, label: 'Estrelas Brilhantes' },
              ].map((st) => {
                const active = config[st.key];
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => {
                      if (soundEnabled) playToyPop();
                      setConfig((p) => ({ ...p, [st.key]: !p[st.key] }));
                    }}
                    className={`toy-btn min-h-[44px] rounded-2xl border-2 px-4 py-2 text-sm font-bold cursor-pointer ${
                      active
                        ? 'border-teal-600 bg-teal-500 text-white'
                        : 'border-indigo-100 bg-white text-indigo-900'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right: YouTube Kids SEO Toolkit (5 cols) */}
      <div className="xl:col-span-5 flex flex-col gap-5">
        {/* Title Optimizer */}
        <div className="rounded-3xl border-2 border-purple-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Type className="h-5 w-5 text-purple-600" />
              <h3 className="font-display text-xl font-bold text-indigo-950">
                SEO: Título & Alcance Kids
              </h3>
            </div>
            <button
              type="button"
              onClick={() => copyText('title', seoTitle)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-purple-100 px-3 py-1.5 text-xs font-bold text-purple-900 hover:bg-purple-200 cursor-pointer"
            >
              {copiedKey === 'title' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedKey === 'title' ? 'Copiado!' : 'Copiar'}
            </button>
          </div>

          <input
            type="text"
            maxLength={100}
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            className="w-full rounded-xl border-2 border-indigo-100 bg-amber-50/40 px-3.5 py-2.5 text-sm font-bold text-indigo-950 focus:border-purple-500 focus:outline-none"
          />
          <div className="mt-1.5 flex items-center justify-between text-xs font-semibold text-indigo-900/60">
            <span>Ideal para YouTube Kids: até 65 caracteres</span>
            <span
              className={`font-mono-num font-bold ${
                seoTitle.length > 65 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {seoTitle.length}/100
            </span>
          </div>

          <p className="mt-3 mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-900/60">
            <Wand2 className="h-3.5 w-3.5" />
            Modelos Prontos para Testar
          </p>
          <div className="flex flex-col gap-1.5">
            {titleTemplates.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => {
                  if (soundEnabled) playToyPop();
                  setSeoTitle(tpl);
                }}
                className="rounded-xl border border-indigo-100 bg-amber-50/40 px-3 py-2 text-left text-xs font-bold text-indigo-950 hover:border-purple-300 hover:bg-purple-50 cursor-pointer"
              >
                {tpl}
              </button>
            ))}
          </div>
        </div>

        {/* Description with Auto Chapters */}
        <div className="rounded-3xl border-2 border-sky-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-sky-600" />
              <h3 className="font-display text-lg font-bold text-indigo-950">
                Descrição + Capítulos da Sequência
              </h3>
            </div>
            <button
              type="button"
              onClick={() => copyText('desc', generatedDescription)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-100 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-200 cursor-pointer"
            >
              {copiedKey === 'desc' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedKey === 'desc' ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
          <textarea
            readOnly
            rows={7}
            value={generatedDescription}
            className="w-full rounded-xl border-2 border-indigo-100 bg-slate-50 p-3 text-xs font-semibold leading-relaxed text-indigo-950 focus:outline-none"
          />
        </div>

        {/* Tags Generator */}
        <div className="rounded-3xl border-2 border-pink-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-pink-600" />
              <h3 className="font-display text-lg font-bold text-indigo-950">
                Tags de Busca ({selectedTags.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => copyText('tags', selectedTags.join(', '))}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-pink-100 px-3 py-1.5 text-xs font-bold text-pink-900 hover:bg-pink-200 cursor-pointer"
            >
              {copiedKey === 'tags' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedKey === 'tags' ? 'Copiado!' : 'Copiar Tags'}
            </button>
          </div>

          <form onSubmit={addCustomTag} className="mb-3 flex gap-2">
            <div className="relative flex-1">
              <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-400" />
              <input
                type="text"
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                placeholder="Adicionar palavra-chave..."
                className="w-full rounded-xl border-2 border-indigo-100 bg-amber-50/40 py-2 pl-9 pr-3 text-xs font-bold text-indigo-950 focus:border-pink-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="toy-btn rounded-xl border-b-4 border-pink-700 bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-400 cursor-pointer"
            >
              Incluir
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {Array.from(
              new Set([
                ...KIDS_TAG_PACKS,
                ...slides.map((s) => s.revealName.toLowerCase()).filter(Boolean),
                ...selectedTags,
              ])
            ).map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'border-pink-500 bg-pink-500 text-white'
                      : 'border-indigo-100 bg-amber-50/50 text-indigo-900/75 hover:border-pink-300'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* SEO Checklist */}
        <div className="rounded-3xl border-2 border-emerald-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 font-display text-lg font-bold text-indigo-950">
            Checklist YouTube Kids
          </h3>
          <ul className="space-y-2">
            {seoChecks.map((item) => (
              <li
                key={item.label}
                className="flex items-start gap-2.5 text-sm font-semibold text-indigo-950"
              >
                {item.ok ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                )}
                <span className={item.ok ? 'text-indigo-950' : 'text-indigo-900/70'}>
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-950">
            Dica: Ao publicar no YouTube Studio, lembre-se de marcar a opção &ldquo;Sim, é conteúdo para crianças&rdquo;.
          </p>
        </div>
      </div>
    </div>
  );
};
