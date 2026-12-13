import { JellyFlavor, JellyFlavorId, SequenceSlide } from '../types/studio';

export const GRID_SIZE = 128;

export const JELLY_FLAVORS: Record<JellyFlavorId, JellyFlavor> = {
  uva: {
    id: 'uva',
    label: 'Uva Roxa',
    swatch: '#7C3AED',
    baseRgb: [0.34, 0.18, 0.86],
    topRgb: [0.55, 0.36, 0.96],
    specularHex: 0x9988ff,
  },
  morango: {
    id: 'morango',
    label: 'Morango',
    swatch: '#EC4899',
    baseRgb: [0.84, 0.14, 0.45],
    topRgb: [0.98, 0.36, 0.65],
    specularHex: 0xffb3d9,
  },
  limao: {
    id: 'limao',
    label: 'Limão Verde',
    swatch: '#10B981',
    baseRgb: [0.06, 0.58, 0.42],
    topRgb: [0.22, 0.85, 0.62],
    specularHex: 0x99ffd6,
  },
  ceu: {
    id: 'ceu',
    label: 'Céu Azul',
    swatch: '#0EA5E9',
    baseRgb: [0.04, 0.46, 0.82],
    topRgb: [0.22, 0.72, 0.98],
    specularHex: 0x99ddff,
  },
  manga: {
    id: 'manga',
    label: 'Manga Doce',
    swatch: '#F97316',
    baseRgb: [0.88, 0.35, 0.06],
    topRgb: [0.99, 0.58, 0.18],
    specularHex: 0xffd199,
  },
  chiclete: {
    id: 'chiclete',
    label: 'Chiclete',
    swatch: '#A855F7',
    baseRgb: [0.58, 0.16, 0.78],
    topRgb: [0.82, 0.42, 0.98],
    specularHex: 0xeeb3ff,
  },
};

export function extractPixelGridAndPreview(
  source: HTMLImageElement | HTMLCanvasElement
): { pixelData: Float32Array; previewDataUrl: string } {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  const minSide = Math.max(1, Math.min(sw, sh));
  const sx = (sw - minSide) / 2;
  const sy = (sh - minSide) / 2;

  // High-res 512x512 square preview for UI and Thumbnail Generator
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = 512;
  previewCanvas.height = 512;
  const pCtx = previewCanvas.getContext('2d')!;
  pCtx.imageSmoothingEnabled = true;
  pCtx.imageSmoothingQuality = 'high';
  pCtx.drawImage(source, sx, sy, minSide, minSide, 0, 0, 512, 512);
  const previewDataUrl = previewCanvas.toDataURL('image/png');

  // 128x128 RGB float array for 3D slicing mesh
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = GRID_SIZE;
  gridCanvas.height = GRID_SIZE;
  const gCtx = gridCanvas.getContext('2d')!;
  gCtx.imageSmoothingEnabled = true;
  gCtx.imageSmoothingQuality = 'high';
  gCtx.drawImage(source, sx, sy, minSide, minSide, 0, 0, GRID_SIZE, GRID_SIZE);

  const imgData = gCtx.getImageData(0, 0, GRID_SIZE, GRID_SIZE).data;
  const pixelData = new Float32Array(GRID_SIZE * GRID_SIZE * 3);
  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
    pixelData[i * 3] = imgData[i * 4] / 255;
    pixelData[i * 3 + 1] = imgData[i * 4 + 1] / 255;
    pixelData[i * 3 + 2] = imgData[i * 4 + 2] / 255;
  }

  return { pixelData, previewDataUrl };
}

function drawCuteDino(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#38BDF8');
  bg.addColorStop(1, '#BAE6FD');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  // Sun & clouds
  g.fillStyle = '#FDE047';
  g.beginPath();
  g.arc(92, 92, 48, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = 'rgba(255,255,255,0.88)';
  [[380, 95, 36], [415, 95, 42], [448, 102, 30]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  });

  // Ground
  g.fillStyle = '#4ADE80';
  g.fillRect(0, 410, 512, 102);

  // Back spikes
  g.fillStyle = '#FB923C';
  [[140, 210], [128, 260], [134, 315], [150, 365]].forEach(([x, y]) => {
    g.beginPath();
    g.moveTo(x + 28, y - 20);
    g.lineTo(x - 14, y + 6);
    g.lineTo(x + 26, y + 26);
    g.closePath();
    g.fill();
  });

  // Tail & Body
  g.fillStyle = '#22C55E';
  g.beginPath();
  g.moveTo(100, 390);
  g.quadraticCurveTo(140, 360, 180, 320);
  g.lineTo(190, 430);
  g.quadraticCurveTo(120, 430, 100, 390);
  g.fill();

  g.beginPath();
  g.ellipse(268, 355, 112, 108, 0, 0, Math.PI * 2);
  g.fill();

  // Belly
  g.fillStyle = '#FEF08A';
  g.beginPath();
  g.ellipse(292, 365, 68, 76, 0, 0, Math.PI * 2);
  g.fill();

  // Head
  g.fillStyle = '#22C55E';
  g.beginPath();
  g.arc(260, 200, 106, 0, Math.PI * 2);
  g.fill();

  // Cute spots
  g.fillStyle = '#15803D';
  [[195, 160, 14], [176, 200, 10], [210, 340, 13]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  });

  // Eyes
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(235, 182, 26, 0, Math.PI * 2);
  g.arc(308, 182, 26, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#1E1B4B';
  g.beginPath();
  g.arc(240, 182, 14, 0, Math.PI * 2);
  g.arc(312, 182, 14, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(245, 176, 5, 0, Math.PI * 2);
  g.arc(317, 176, 5, 0, Math.PI * 2);
  g.fill();

  // Cheeks
  g.fillStyle = '#F472B6';
  g.globalAlpha = 0.6;
  g.beginPath();
  g.arc(204, 218, 16, 0, Math.PI * 2);
  g.arc(338, 218, 16, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;

  // Big smile
  g.strokeStyle = '#1E1B4B';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(272, 216, 44, 0.25, Math.PI - 0.25);
  g.stroke();

  return c;
}

function drawSpaceRobot(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#312E81');
  bg.addColorStop(1, '#1E1B4B');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  // Stars & planet
  g.fillStyle = '#FDE047';
  [[70, 80, 6], [420, 110, 8], [130, 410, 6], [440, 380, 7], [350, 65, 5]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  });

  // Antenna
  g.strokeStyle = '#FBBF24';
  g.lineWidth = 14;
  g.beginPath();
  g.moveTo(256, 120);
  g.lineTo(256, 62);
  g.stroke();
  g.fillStyle = '#EC4899';
  g.beginPath();
  g.arc(256, 56, 22, 0, Math.PI * 2);
  g.fill();

  // Ears
  g.fillStyle = '#F59E0B';
  g.fillRect(104, 175, 36, 70);
  g.fillRect(372, 175, 36, 70);

  // Head
  g.fillStyle = '#38BDF8';
  g.beginPath();
  g.roundRect(132, 118, 248, 180, 42);
  g.fill();

  // Visor screen
  g.fillStyle = '#0F172A';
  g.beginPath();
  g.roundRect(158, 146, 196, 108, 26);
  g.fill();

  // Glowing happy eyes
  g.fillStyle = '#2DD4BF';
  g.beginPath();
  g.arc(212, 195, 22, 0, Math.PI * 2);
  g.arc(300, 195, 22, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(218, 188, 7, 0, Math.PI * 2);
  g.arc(306, 188, 7, 0, Math.PI * 2);
  g.fill();

  // Smile
  g.strokeStyle = '#FDE047';
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(256, 218, 30, 0.25, Math.PI - 0.25);
  g.stroke();

  // Body
  g.fillStyle = '#0EA5E9';
  g.beginPath();
  g.roundRect(156, 314, 200, 165, 34);
  g.fill();

  // Heart panel on chest
  g.fillStyle = '#FDE047';
  g.beginPath();
  g.roundRect(196, 348, 120, 88, 18);
  g.fill();

  g.fillStyle = '#EC4899';
  g.beginPath();
  g.arc(240, 386, 18, 0, Math.PI * 2);
  g.arc(272, 386, 18, 0, Math.PI * 2);
  g.moveTo(223, 392);
  g.lineTo(256, 424);
  g.lineTo(289, 392);
  g.fill();

  return c;
}

function drawRainbowKitty(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#FDF2F8');
  bg.addColorStop(1, '#FCE7F3');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  // Rainbow arc behind
  const colors = ['#F87171', '#FB923C', '#FACC15', '#4ADE80', '#38BDF8', '#A855F7'];
  colors.forEach((col, idx) => {
    g.strokeStyle = col;
    g.lineWidth = 24;
    g.beginPath();
    g.arc(256, 360, 220 - idx * 22, Math.PI, 0);
    g.stroke();
  });

  // Ears
  g.fillStyle = '#FB923C';
  g.beginPath();
  g.moveTo(136, 200);
  g.lineTo(148, 86);
  g.lineTo(226, 152);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(376, 200);
  g.lineTo(364, 86);
  g.lineTo(286, 152);
  g.closePath();
  g.fill();

  g.fillStyle = '#F472B6';
  g.beginPath();
  g.moveTo(154, 180);
  g.lineTo(160, 115);
  g.lineTo(208, 156);
  g.closePath();
  g.fill();

  g.beginPath();
  g.moveTo(358, 180);
  g.lineTo(352, 115);
  g.lineTo(304, 156);
  g.closePath();
  g.fill();

  // Body & Head
  g.fillStyle = '#FDBA74';
  g.beginPath();
  g.ellipse(256, 420, 108, 100, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = '#FB923C';
  g.beginPath();
  g.arc(256, 245, 122, 0, Math.PI * 2);
  g.fill();

  // White muzzle
  g.fillStyle = '#FFF7ED';
  g.beginPath();
  g.ellipse(256, 286, 60, 44, 0, 0, Math.PI * 2);
  g.fill();

  // Eyes
  g.fillStyle = '#1E1B4B';
  g.beginPath();
  g.arc(204, 232, 22, 0, Math.PI * 2);
  g.arc(308, 232, 22, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(211, 224, 8, 0, Math.PI * 2);
  g.arc(315, 224, 8, 0, Math.PI * 2);
  g.fill();

  // Pink nose & whiskers
  g.fillStyle = '#EC4899';
  g.beginPath();
  g.arc(256, 272, 14, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = '#7C2D12';
  g.lineWidth = 6;
  g.lineCap = 'round';
  [[158, 260, 112, 250], [158, 282, 110, 288], [354, 260, 400, 250], [354, 282, 402, 288]].forEach(([x1, y1, x2, y2]) => {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  });

  // Bowtie
  g.fillStyle = '#EC4899';
  g.beginPath();
  g.moveTo(256, 376);
  g.lineTo(206, 350);
  g.lineTo(206, 402);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(256, 376);
  g.lineTo(306, 350);
  g.lineTo(306, 402);
  g.closePath();
  g.fill();
  g.fillStyle = '#FACC15';
  g.beginPath();
  g.arc(256, 376, 15, 0, Math.PI * 2);
  g.fill();

  return c;
}

function drawMagicUnicorn(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 512, 512);
  bg.addColorStop(0, '#A855F7');
  bg.addColorStop(1, '#EC4899');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  // Sparkle circles
  g.fillStyle = 'rgba(255,255,255,0.22)';
  [[80, 110, 44], [430, 130, 56], [420, 400, 38], [95, 390, 48]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  });

  // Mane
  g.fillStyle = '#38BDF8';
  g.beginPath();
  g.arc(170, 210, 68, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#FDE047';
  g.beginPath();
  g.arc(165, 290, 64, 0, Math.PI * 2);
  g.fill();

  // Golden horn
  g.fillStyle = '#FACC15';
  g.beginPath();
  g.moveTo(240, 148);
  g.lineTo(272, 46);
  g.lineTo(298, 152);
  g.closePath();
  g.fill();

  // Ears
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.moveTo(190, 175);
  g.lineTo(175, 95);
  g.lineTo(235, 145);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(322, 175);
  g.lineTo(344, 98);
  g.lineTo(286, 145);
  g.closePath();
  g.fill();

  // Neck & Head
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.roundRect(195, 320, 128, 192, 40);
  g.fill();

  g.beginPath();
  g.arc(262, 238, 108, 0, Math.PI * 2);
  g.fill();

  // Pink snout
  g.fillStyle = '#FBCFE8';
  g.beginPath();
  g.ellipse(270, 294, 72, 48, 0, 0, Math.PI * 2);
  g.fill();

  // Happy eyes
  g.fillStyle = '#1E1B4B';
  g.beginPath();
  g.arc(216, 224, 20, 0, Math.PI * 2);
  g.arc(312, 224, 20, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(222, 217, 7, 0, Math.PI * 2);
  g.arc(318, 217, 7, 0, Math.PI * 2);
  g.fill();

  // Smile
  g.strokeStyle = '#BE185D';
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(270, 292, 32, 0.25, Math.PI - 0.25);
  g.stroke();

  return c;
}

export function createDefaultSequence(): SequenceSlide[] {
  const presets: Array<{
    id: string;
    titleIntro: string;
    revealName: string;
    flavor: JellyFlavorId;
    draw: () => HTMLCanvasElement;
  }> = [
    {
      id: 'preset-dino',
      titleIntro: 'ADIVINHA QUEM É?',
      revealName: 'DINO FELIZ',
      flavor: 'uva',
      draw: drawCuteDino,
    },
    {
      id: 'preset-robo',
      titleIntro: 'QUEM ESTÁ AQUI?',
      revealName: 'ROBÔ ESTRELA',
      flavor: 'ceu',
      draw: drawSpaceRobot,
    },
    {
      id: 'preset-kitty',
      titleIntro: 'SURPRESA FOFA!',
      revealName: 'GATINHO ARCO-ÍRIS',
      flavor: 'morango',
      draw: drawRainbowKitty,
    },
    {
      id: 'preset-unicorn',
      titleIntro: 'DESAFIO MÁGICO!',
      revealName: 'UNICÓRNIO DOCE',
      flavor: 'limao',
      draw: drawMagicUnicorn,
    },
  ];

  return presets.map((p) => {
    const canvas = p.draw();
    const { pixelData, previewDataUrl } = extractPixelGridAndPreview(canvas);
    return {
      id: p.id,
      titleIntro: p.titleIntro,
      revealName: p.revealName,
      flavor: p.flavor,
      previewDataUrl,
      pixelData,
    };
  });
}
