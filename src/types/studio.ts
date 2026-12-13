export type AspectFormat = '16:9' | '9:16';

export type JellyFlavorId = 'uva' | 'morango' | 'limao' | 'ceu' | 'manga' | 'chiclete';

export interface JellyFlavor {
  id: JellyFlavorId;
  label: string;
  swatch: string;
  baseRgb: [number, number, number];
  topRgb: [number, number, number];
  specularHex: number;
}

export interface SequenceSlide {
  id: string;
  titleIntro: string;
  revealName: string;
  flavor: JellyFlavorId;
  previewDataUrl: string;
  pixelData: Float32Array;
}

export type ThumbnailBgTheme = 'raios' | 'arcoiris' | 'galaxia' | 'pop' | 'doce';
export type ThumbnailLayoutMode = 'split_mystery' | 'mosaic_zoom' | 'double_reveal';

export interface ThumbnailConfig {
  headline: string;
  badgeText: string;
  bgTheme: ThumbnailBgTheme;
  layoutMode: ThumbnailLayoutMode;
  showArrow: boolean;
  showQuestionMarks: boolean;
  showPixelBadge: boolean;
  showConfetti: boolean;
  headlineColor: string;
  use3DCapture: boolean;
  selectedSlideIndex: number;
}
