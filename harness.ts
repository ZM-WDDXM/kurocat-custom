import { KuroCatEngine } from './src/catEngine';
import type { CatSkinConfig } from './src/catSkins';
import skin from './harness-skin.json';

const params = new URLSearchParams(location.search);
const cfg: CatSkinConfig = { ...(skin as CatSkinConfig) };
const accessory = params.get('scarf');
if (accessory === 'gold' || accessory === 'black') {
  cfg.scarfColor = '#5b4fa8';
  cfg.scarfPendant = true;
  cfg.pendantColor = accessory;
} else if (accessory === 'plain') {
  cfg.scarfColor = '#5b4fa8';
} else if (accessory === 'bell') {
  cfg.bellCollarColor = '#d0574f';
}

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new KuroCatEngine(canvas, { embedded: true });
engine.resize();
engine.setCatAppearance(cfg.id, cfg);
engine.start();

// Expose for scripted screenshots.
(window as unknown as { __engine: KuroCatEngine }).__engine = engine;
