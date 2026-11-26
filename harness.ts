import { KuroCatEngine } from './src/catEngine';
import { FALLBACK_CATS, type CatSkinConfig } from './src/catSkins';
import skin from './harness-skin.json';

const params = new URLSearchParams(location.search);

// `?cat=puff|black|calico|cow|siamese|orange|ragdoll` renders one of the shipped
// presets; without it the standalone harness-skin.json is used.
const wanted = params.get('cat');
const preset = wanted ? FALLBACK_CATS.find((c) => c.id === wanted) : undefined;
const cfg: CatSkinConfig = { ...(preset ?? (skin as CatSkinConfig)) };
if (preset) {
  // Start from the preset untouched, then let the accessory switches below win.
  cfg.scarfColor = preset.scarfColor ?? null;
  cfg.scarfPendant = preset.scarfPendant ?? false;
  cfg.bellCollarColor = preset.bellCollarColor ?? null;
}
const accessory = params.get('scarf');
if (accessory === 'gold' || accessory === 'black') {
  cfg.scarfColor = '#5b4fa8';
  cfg.scarfPendant = true;
  cfg.pendantColor = accessory;
  cfg.bellCollarColor = null;
} else if (accessory === 'plain') {
  cfg.scarfColor = '#5b4fa8';
  cfg.scarfPendant = false;
  cfg.bellCollarColor = null;
} else if (accessory === 'bell') {
  cfg.bellCollarColor = '#d0574f';
  cfg.scarfColor = null;
  cfg.scarfPendant = false;
}

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new KuroCatEngine(canvas, { embedded: true });
engine.resize();
engine.setCatAppearance(cfg.id, cfg);
engine.start();

// Expose for scripted screenshots.
(window as unknown as { __engine: KuroCatEngine }).__engine = engine;
