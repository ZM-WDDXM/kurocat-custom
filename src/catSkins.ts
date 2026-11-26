export interface CatSpot {
  part: 'head' | 'body' | 'leftArm' | 'rightArm';
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation?: number;
  color: string;
  opacity?: number;
}

export type CatPattern = 'solid' | 'bicolor' | 'tuxedo' | 'tabby' | 'calico' | 'siamese';

/** Per-cat face/ear tuning snapshot (faceTuning on a CatSkinConfig). */
export interface CatFaceTuningData {
  faceWidth: number;
  cheekFull: number;
  crownLift: number;
  earLift: number;
  earSpread: number;
  earScale: number;
  earAngle: number;
}

export interface CatSkinConfig {
  id: string;
  name: string;

  furColor: string;
  furSecondaryColor?: string;
  outlineColor?: string;
  legLineColor?: string;

  pattern?: CatPattern;
  maskColor?: string;
  foreheadBridgeColor?: string;
  flankColor?: string;
  bellyBibColor?: string;
  stripeColor?: string;
  calicoPatchColor?: string;

  earOuterColor?: string;
  earTipColor?: string;
  earInnerColor?: string;
  earTuftColor?: string;

  tailColor?: string;
  tailTipColor?: string;
  tailFluffy?: boolean;
  tailStripes?: boolean;

  eyeColorTop: string;
  eyeColorBottom?: string;
  pupilColor?: string;
  eyeCatchlight?: boolean;
  eyeRimColor?: string;
  squintColor?: string;
  squintGlowColor?: string;
  noseColor?: string;
  mouthColor?: string;
  blushColor?: string;
  whiskerColor?: string;

  armColor?: string;
  pawColor?: string;
  pawOutlineColor?: string;
  armCreaseColor?: string;

  accentColor?: string;
  accentSideColor?: string;
  /** Mouse right-click highlight override (falls back to auto complementary colour). */
  rmbColor?: string;
  scarfColor?: string | null;
  /** Bass-clef charm dangling from the knit scarf (needs scarfColor). */
  scarfPendant?: boolean;
  /** Charm metal: 'gold' (default) or 'black' graphite. */
  pendantColor?: string;
  /** Bell collar strap colour; null/empty = no collar (the bell is always gold). */
  bellCollarColor?: string | null;
  /** Key-press bubble top-face colour (defaults to white). */
  bubbleColor?: string;
  /** Saved face/ear tuning for this cat; switching cats loads this. */
  faceTuning?: CatFaceTuningData | null;

  spots?: CatSpot[];
}

export interface ResolvedSkin {
  id: string;
  name: string;
  isDarkBase: boolean;
  furColor: string;
  furSecondaryColor: string;
  outlineColor: string | null;
  legLineColor: string;
  pattern: CatPattern;
  maskColor: string | null;
  foreheadBridgeColor: string | null;
  flankColor: string | null;
  bellyBibColor: string | null;
  stripeColor: string | null;
  calicoPatchColor: string | null;
  earOuterColor: string;
  earTipColor: string | null;
  earInnerColor: string | null;
  earTuftColor: string | null;
  tailColor: string;
  tailTipColor: string;
  tailFluffy: boolean;
  tailStripes: boolean;
  eyeColorTop: string;
  eyeColorBottom: string;
  pupilColor: string;
  eyeCatchlight: boolean;
  eyeRimColor: string | null;
  squintColor: string;
  squintGlowColor: string | null;
  noseColor: string | null;
  mouthColor: string | null;
  blushColor: string | null;
  whiskerColor: string;
  armColor: string;
  pawColor: string;
  pawOutlineColor: string | null;
  armCreaseColor: string | null;
  accentColor: string;
  accentSideColor: string;
  rmbColor: string | null;
  scarfColor: string | null;
  scarfPendant: boolean;
  pendantColor: 'gold' | 'black';
  bellCollarColor: string | null;
  bubbleColor: string;
  spots: CatSpot[];
}

function parseHexLuminance(hex: string): number {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return 0.5;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function isLightColor(hex: string): boolean {
  return parseHexLuminance(hex) > 0.48;
}

export function resolveCustomSkin(raw: CatSkinConfig): ResolvedSkin {
  const fur = raw.furColor || '#f2a452';
  const darkBase = !isLightColor(fur);
  const pattern: CatPattern = raw.pattern || 'solid';
  const defaultOutline = darkBase ? null : '#524840';
  const outlineColor = raw.outlineColor !== undefined ? (raw.outlineColor || null) : defaultOutline;
  const pawColor = raw.pawColor || (pattern === 'tuxedo' ? '#faf9f5' : fur);
  const armColor = raw.armColor || fur;
  const pawIsLight = isLightColor(pawColor);
  // One accessory per neck: the bell collar displaces the knit scarf.
  const bellCollar = raw.bellCollarColor?.trim() || null;
  const scarf = raw.scarfColor?.trim() || null;

  return {
    id: raw.id,
    name: raw.name || raw.id,
    isDarkBase: darkBase,
    furColor: fur,
    furSecondaryColor: raw.furSecondaryColor || fur,
    outlineColor,
    legLineColor:
      raw.legLineColor || (darkBase ? 'rgba(214, 218, 224, 0.62)' : 'rgba(82, 72, 64, 0.62)'),
    pattern,
    maskColor: raw.maskColor || (pattern === 'siamese' ? '#4a382c' : pattern === 'bicolor' ? '#9e8e7f' : null),
    foreheadBridgeColor: raw.foreheadBridgeColor || null,
    flankColor: raw.flankColor || null,
    bellyBibColor:
      raw.bellyBibColor || (pattern === 'tuxedo' ? '#faf9f5' : null),
    stripeColor:
      raw.stripeColor || (pattern === 'tabby' ? '#9e5318' : null),
    calicoPatchColor:
      raw.calicoPatchColor || (pattern === 'calico' ? '#3a3533' : null),
    earOuterColor: raw.earOuterColor || raw.maskColor || fur,
    earTipColor: raw.earTipColor || null,
    earInnerColor: raw.earInnerColor || (darkBase ? null : '#efc4c8'),
    earTuftColor: raw.earTuftColor || null,
    tailColor: raw.tailColor || raw.earOuterColor || raw.maskColor || fur,
    tailTipColor: raw.tailTipColor || raw.earTipColor || raw.tailColor || fur,
    tailFluffy: Boolean(raw.tailFluffy),
    tailStripes: Boolean(raw.tailStripes || pattern === 'tabby'),
    eyeColorTop: raw.eyeColorTop || '#5a94d6',
    eyeColorBottom: raw.eyeColorBottom || raw.eyeColorTop || '#a3d2f2',
    pupilColor: raw.pupilColor || '#10141e',
    eyeCatchlight: raw.eyeCatchlight ?? !darkBase,
    eyeRimColor: raw.eyeRimColor || (darkBase ? null : 'rgba(42, 46, 58, 0.78)'),
    squintColor: raw.squintColor || (darkBase ? raw.eyeColorTop || '#d4f044' : '#2c2928'),
    squintGlowColor: raw.squintGlowColor || null,
    noseColor: raw.noseColor !== undefined ? (raw.noseColor || null) : (darkBase ? null : '#ee8e9e'),
    mouthColor: raw.mouthColor || (darkBase ? null : 'rgba(72, 68, 76, 0.78)'),
    blushColor: raw.blushColor || (darkBase ? null : '#f492a6'),
    whiskerColor:
      raw.whiskerColor || (darkBase ? 'rgba(210, 214, 220, 0.56)' : 'rgba(84, 76, 70, 0.56)'),
    armColor,
    pawColor,
    pawOutlineColor:
      raw.pawOutlineColor !== undefined
        ? (raw.pawOutlineColor || null)
        : (pawIsLight ? outlineColor || '#524840' : null),
    armCreaseColor:
      raw.armCreaseColor !== undefined
        ? (raw.armCreaseColor || null)
        : (!pawIsLight ? 'rgba(216, 218, 222, 0.62)' : null),
    accentColor: raw.accentColor || '#d2f244',
    accentSideColor: raw.accentSideColor || '#8cb014',
    rmbColor: raw.rmbColor?.trim() || null,
    // The scarf and the bell collar fight for the same spot on the neck, so only
    // one may render (the bell wins if a config somehow carries both).
    scarfColor: bellCollar ? null : scarf,
    // The charm only exists as part of the scarf, so it can never float alone.
    scarfPendant: Boolean(raw.scarfPendant) && Boolean(scarf) && !bellCollar,
    pendantColor: raw.pendantColor === 'black' ? 'black' : 'gold',
    bellCollarColor: bellCollar,
    bubbleColor: raw.bubbleColor?.trim() || '#ffffff',
    spots: Array.isArray(raw.spots) ? raw.spots : [],
  };
}

/// The shipped colour presets. The Rust backend owns the authoritative list
/// (`preset_cats()` in `src-tauri/src/cats.rs`) and this array mirrors it: the menu
/// paints it before the backend answers, and the website/Android builds run without
/// a backend at all, so both lists must stay in sync (same ids, same order, same colours).
/// These are plain skins: an edit is stored as a custom cat with the same id and wins.
export const FALLBACK_CATS: CatSkinConfig[] = [
  {
    id: 'puff',
    name: '泡芙',
    furColor: '#ffffff',
    furSecondaryColor: '#f5f1ec',
    outlineColor: '#8a8178',
    legLineColor: 'rgba(140, 130, 120, 0.45)',
    pattern: 'solid',
    bellyBibColor: '#fcfcfc',
    earOuterColor: '#fafafa',
    earTipColor: '#ffdbcd',
    earInnerColor: '#ffbbc3',
    earTuftColor: '#ffffff',
    tailColor: '#ffffff',
    tailTipColor: '#f3ede4',
    tailFluffy: true,
    tailStripes: false,
    eyeColorTop: '#93bdd4',
    eyeColorBottom: '#e4f6fd',
    pupilColor: '#1a232e',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(58, 74, 90, 0.80)',
    squintColor: '#2a3340',
    squintGlowColor: 'rgba(150, 206, 236, 0.70)',
    noseColor: '#f4a9b4',
    mouthColor: 'rgba(96, 88, 90, 0.72)',
    blushColor: '#fadfe2',
    whiskerColor: 'rgba(140, 130, 122, 0.58)',
    armColor: '#fffefd',
    pawColor: '#ffffff',
    pawOutlineColor: '#8a8178',
    armCreaseColor: 'rgba(160, 150, 140, 0.40)',
    accentColor: '#a58bd6',
    accentSideColor: '#7a63b8',
    spots: [],
    rmbColor: '#e7814e',
    scarfColor: '#5b4fa8',
    scarfPendant: true,
    pendantColor: 'gold',
    bubbleColor: '#a58bd6',
    faceTuning: {
      faceWidth: 0.95,
      cheekFull: 0.2,
      crownLift: 1,
      earLift: 2.5,
      earSpread: 0.5,
      earScale: 1.05,
      earAngle: 10,
    },
  },
  {
    id: 'black',
    name: '小黑',
    furColor: '#141314',
    legLineColor: 'rgba(210, 212, 216, 0.64)',
    pattern: 'solid',
    bellyBibColor: '#141314',
    earOuterColor: '#141314',
    earTipColor: '#141314',
    earInnerColor: '#141314',
    tailColor: '#141314',
    tailFluffy: false,
    tailStripes: false,
    eyeColorTop: '#d4f044',
    eyeColorBottom: '#d4f044',
    pupilColor: '#0e0e10',
    eyeCatchlight: false,
    squintColor: '#d4f044',
    whiskerColor: 'rgba(205, 208, 214, 0.54)',
    armColor: '#141314',
    pawColor: '#141314',
    armCreaseColor: 'rgba(216, 218, 222, 0.64)',
    accentColor: '#d2f244',
    accentSideColor: '#8cb014',
    spots: [],
    rmbColor: '#ff8347',
    scarfPendant: false,
    pendantColor: 'gold',
    bellCollarColor: '#d0574f',
    bubbleColor: '#d4f044',
    faceTuning: {
      faceWidth: 0.9,
      cheekFull: 0,
      crownLift: 0.5,
      earLift: 5.5,
      earSpread: -3.5,
      earScale: 0.9,
      earAngle: 10,
    },
  },
  {
    id: 'calico',
    name: '三花',
    furColor: '#fcfaf5',
    furSecondaryColor: '#f1ece2',
    outlineColor: '#4f4640',
    legLineColor: 'rgba(79, 70, 64, 0.60)',
    pattern: 'calico',
    maskColor: '#ea9446',
    calicoPatchColor: '#3c3634',
    earOuterColor: '#3c3634',
    earInnerColor: '#ecb0b6',
    tailColor: '#ffffff',
    tailTipColor: '#ea9446',
    tailFluffy: false,
    tailStripes: false,
    eyeColorTop: '#4ac091',
    eyeColorBottom: '#c9e87c',
    pupilColor: '#101412',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(46, 44, 42, 0.80)',
    squintColor: '#383230',
    noseColor: '#ef95a2',
    mouthColor: 'rgba(76, 68, 66, 0.80)',
    blushColor: '#f498a8',
    whiskerColor: 'rgba(86, 76, 70, 0.56)',
    armColor: '#fcfaf5',
    pawColor: '#fcfaf5',
    pawOutlineColor: '#4f4640',
    accentColor: '#ffa6c1',
    accentSideColor: '#cc6c8b',
    spots: [],
    rmbColor: '#58c7ff',
    scarfPendant: false,
    pendantColor: 'gold',
    bubbleColor: '#ffa6c1',
    faceTuning: {
      faceWidth: 0.92,
      cheekFull: 0,
      crownLift: -1.5,
      earLift: 4,
      earSpread: -1,
      earScale: 0.9,
      earAngle: 10,
    },
  },
  {
    id: 'cow',
    name: '奶牛',
    furColor: '#1d1f24',
    furSecondaryColor: '#15171b',
    outlineColor: '#141519',
    legLineColor: 'rgba(120, 126, 138, 0.58)',
    pattern: 'tuxedo',
    bellyBibColor: '#ececec',
    earOuterColor: '#1d1f24',
    earInnerColor: '#dfb6bc',
    tailColor: '#1d1f24',
    tailTipColor: '#faf9f5',
    tailFluffy: false,
    tailStripes: false,
    eyeColorTop: '#71cc94',
    eyeColorBottom: '#d8f568',
    pupilColor: '#0e1012',
    eyeCatchlight: true,
    squintColor: '#c8f052',
    noseColor: '#ee9aa6',
    mouthColor: 'rgba(56, 60, 68, 0.78)',
    blushColor: '#f492a6',
    whiskerColor: 'rgba(214, 218, 224, 0.62)',
    armColor: '#1d1f24',
    pawColor: '#faf9f5',
    pawOutlineColor: '#2c2f38',
    armCreaseColor: 'rgba(216, 218, 222, 0.56)',
    accentColor: '#7ee8a6',
    accentSideColor: '#3aa666',
    spots: [],
    rmbColor: '#ffe95c',
    scarfPendant: false,
    pendantColor: 'gold',
    bubbleColor: '#7ee8a6',
    faceTuning: {
      faceWidth: 0.92,
      cheekFull: 0.06,
      crownLift: 0.5,
      earLift: 5.5,
      earSpread: -1,
      earScale: 0.95,
      earAngle: 10,
    },
  },
  {
    id: 'siamese',
    name: '暹罗',
    furColor: '#f3eadb',
    furSecondaryColor: '#e2d4be',
    outlineColor: '#4c3b30',
    legLineColor: 'rgba(76, 59, 48, 0.58)',
    pattern: 'siamese',
    maskColor: '#4a382c',
    flankColor: '#cbb9a0',
    earOuterColor: '#b9a588',
    earTipColor: '#2c2018',
    earInnerColor: '#bfa494',
    tailColor: '#fad9c3',
    tailTipColor: '#2c2018',
    tailFluffy: false,
    tailStripes: false,
    eyeColorTop: '#3d5e94',
    eyeColorBottom: '#8ad4ff',
    pupilColor: '#0e1320',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(28, 22, 18, 0.80)',
    squintColor: '#8ad4ff',
    noseColor: '#3c2b22',
    mouthColor: 'rgba(56, 42, 34, 0.78)',
    blushColor: '#e89aa6',
    whiskerColor: 'rgba(98, 82, 70, 0.58)',
    armColor: '#5a4638',
    pawColor: '#3c2c22',
    pawOutlineColor: '#2c2018',
    armCreaseColor: 'rgba(220, 208, 194, 0.45)',
    accentColor: '#72c4ff',
    accentSideColor: '#3a84c8',
    spots: [],
    rmbColor: '#e082db',
    scarfPendant: false,
    pendantColor: 'gold',
    bellCollarColor: '#aa65a7',
    bubbleColor: '#72c4ff',
    faceTuning: {
      faceWidth: 0.94,
      cheekFull: 0.22,
      crownLift: 0,
      earLift: 2,
      earSpread: -1.5,
      earScale: 0.92,
      earAngle: 10,
    },
  },
  {
    id: 'orange',
    name: '大橘',
    furColor: '#f2a452',
    furSecondaryColor: '#e38c38',
    outlineColor: '#6b4322',
    legLineColor: 'rgba(107, 67, 34, 0.60)',
    pattern: 'tabby',
    bellyBibColor: '#fdf6e8',
    stripeColor: '#b85d19',
    earOuterColor: '#e38c38',
    earInnerColor: '#fdf6e8',
    tailColor: '#eeb881',
    tailTipColor: '#b85d19',
    tailFluffy: false,
    tailStripes: true,
    eyeColorTop: '#ffffff',
    eyeColorBottom: '#ffd369',
    pupilColor: '#141210',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(82, 52, 24, 0.78)',
    squintColor: '#523318',
    noseColor: '#ee8d98',
    mouthColor: 'rgba(92, 62, 36, 0.80)',
    blushColor: '#f596a2',
    whiskerColor: 'rgba(107, 67, 34, 0.56)',
    armColor: '#f2a452',
    pawColor: '#fdf6e8',
    pawOutlineColor: '#6b4322',
    accentColor: '#ffb347',
    accentSideColor: '#cc7a16',
    spots: [],
    rmbColor: '#69d6f8',
    scarfPendant: false,
    pendantColor: 'gold',
    bubbleColor: '#ffb347',
    faceTuning: {
      faceWidth: 0.93,
      cheekFull: 0.34,
      crownLift: -2,
      earLift: 0.5,
      earSpread: 1,
      earScale: 0.97,
      earAngle: 10,
    },
  },
  {
    id: 'ragdoll',
    name: '布偶',
    furColor: '#fbf9f3',
    furSecondaryColor: '#e8e2d6',
    outlineColor: '#5d5148',
    legLineColor: 'rgba(93, 81, 72, 0.65)',
    pattern: 'bicolor',
    maskColor: '#9e8e7f',
    foreheadBridgeColor: '#d0c2b0',
    flankColor: '#8a7b6c',
    bellyBibColor: '#fbf9f3',
    earOuterColor: '#8b7c6e',
    earTipColor: '#463b33',
    earInnerColor: '#dec4be',
    earTuftColor: '#fcf9f2',
    tailColor: '#a5917e',
    tailTipColor: '#584b40',
    tailFluffy: true,
    tailStripes: false,
    eyeColorTop: '#2c5594',
    eyeColorBottom: '#a3d2f2',
    pupilColor: '#101624',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(34, 39, 54, 0.85)',
    squintColor: '#212533',
    squintGlowColor: 'rgba(174, 224, 255, 0.72)',
    noseColor: '#ee8e9e',
    mouthColor: 'rgba(72, 77, 92, 0.80)',
    blushColor: '#f492a6',
    whiskerColor: 'rgba(98, 86, 76, 0.52)',
    armColor: '#f9f6ef',
    pawColor: '#fcfaf4',
    pawOutlineColor: '#5d5148',
    accentColor: '#7ac7ff',
    accentSideColor: '#4690d8',
    spots: [],
    rmbColor: '#ff8d83',
    scarfPendant: false,
    pendantColor: 'gold',
    bubbleColor: '#7ac7ff',
    faceTuning: {
      faceWidth: 0.97,
      cheekFull: 0.21,
      crownLift: -1.5,
      earLift: 2,
      earSpread: 0.5,
      earScale: 0.99,
      earAngle: 10,
    },
  },
];

