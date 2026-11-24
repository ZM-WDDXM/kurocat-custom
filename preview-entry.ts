import { KuroCatEngine } from './src/catEngine';
import type { CatSkinConfig } from './src/catSkins';
import skin from './harness-skin.json';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new KuroCatEngine(canvas, { embedded: true });
engine.resize();
engine.setCatAppearance((skin as CatSkinConfig).id, skin as CatSkinConfig);
engine.start();

// Expose for scripted screenshots / manual pokes.
(window as unknown as { __engine: KuroCatEngine }).__engine = engine;
