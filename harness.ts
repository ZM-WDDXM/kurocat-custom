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

// ?drag=1 → hang still from the scruff; ?drag=swing → synthetic horizontal
// window motion so the body has real inertia to lag behind.
const drag = params.get('drag');
if (drag) {
  engine.setDragging(true);
  if (drag === 'swing') {
    const t0 = performance.now();
    setInterval(() => {
      const t = performance.now() - t0;
      engine.pushDragSample(300 + Math.sin(t / 260) * 40, 200, performance.now());
    }, 16);
  }
  // Screenshots use virtual time, where rAF advances far slower than 60fps, so
  // the lift spring never settles. Snap it to the final pose for capture.
  if (params.get('settle') === '1') {
    setTimeout(() => {
      const e = engine as unknown as {
        dragLift: { set: (v: number) => void };
        leftPaw: { dragWeight: number };
        rightPaw: { dragWeight: number };
      };
      e.dragLift.set(1);
      e.leftPaw.dragWeight = 1;
      e.rightPaw.dragWeight = 1;
    }, 400);
  }
}

// Expose for scripted screenshots.
(window as unknown as { __engine: KuroCatEngine }).__engine = engine;
