import './style.css';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import {
  DEFAULT_FACE_TUNING,
  DEFAULT_TAIL_KEY_IDS,
  type FaceTuning,
  type KeyboardOrientation,
  type TailKeyMode,
} from './catEngine';
import { FALLBACK_CATS, type CatFaceTuningData, type CatSkinConfig } from './catSkins';
import type { KeyboardLayoutId } from './keyboardLayout';

interface AppSettings {
  x: number | null;
  y: number | null;
  scale: number;
  alwaysOnTop: boolean;
  clickThroughLocked: boolean;
  showKeyBubbles: boolean;
  soundEnabled: boolean;
  autostart: boolean;
  catBreed: string;
  mcpEnabled: boolean;
  mcpPort: number;
  keyboardLayout: KeyboardLayoutId;
  keyboardOrientation: KeyboardOrientation;
  privacyPasswordGuard: boolean;
  tailKeyMode: TailKeyMode;
  tailKeyIds: string[];
  obsEnabled: boolean;
  obsPort: number;
  obsHidePet: boolean;
  headphoneMode?: 'auto' | 'on' | 'off';
  faceWidth?: number;
  cheekFull?: number;
  crownLift?: number;
  earLift?: number;
  earSpread?: number;
  earScale?: number;
  earAngle?: number;
}

type MenuTabId = 'appearance' | 'system';

const isMacPlatform = (): boolean =>
  /Mac/i.test(navigator.platform) || /Macintosh/i.test(navigator.userAgent);

const TAIL_MODE_LABELS: Record<TailKeyMode, string> = {
  smart: '智能第三只手',
  custom: '自定义按键',
  edge: '近尾边缘区',
  off: '仅摆动',
};

let settings: AppSettings = {
  x: null,
  y: null,
  scale: 1,
  alwaysOnTop: true,
  clickThroughLocked: false,
  showKeyBubbles: true,
  soundEnabled: true,
  autostart: false,
  catBreed: 'black',
  mcpEnabled: true,
  mcpPort: 27420,
  keyboardLayout: '65',
  keyboardOrientation: 'cat',
  privacyPasswordGuard: true,
  tailKeyMode: 'smart',
  tailKeyIds: [...DEFAULT_TAIL_KEY_IDS],
  obsEnabled: false,
  obsPort: 27421,
  obsHidePet: false,
  headphoneMode: 'off',
  faceWidth: 1,
  cheekFull: 0,
  crownLift: 0,
  earLift: 0,
  earSpread: 0,
  earScale: 1,
};

let catList: CatSkinConfig[] = [...FALLBACK_CATS];
let sliderDragging = false;
let appVersion = '5.1.0';
let activeTab: MenuTabId = 'appearance';

interface DisplayInfo {
  id: string | null;
  name: string;
  detail?: string;
  primary: boolean;
  selected: boolean;
}

// System tab mirrors of tray-only state (anti-cheat guard, elevation, monitor pick).
let pauseGuardOn = false;
let elevated = false;
let displayList: DisplayInfo[] = [];

const tabBodyEl = document.getElementById('menu-tab-body') as HTMLDivElement | null;
const breedPillsEl = document.getElementById('breed-pills') as HTMLDivElement;
const scaleSliderEl = document.getElementById('scale-slider') as HTMLInputElement;
const scaleValueEl = document.getElementById('scale-value') as HTMLButtonElement;
const tailModeBadgeEl = document.getElementById('tail-mode-badge') as HTMLSpanElement;
const tailKeysCountEl = document.getElementById('tail-keys-count') as HTMLSpanElement;
const btnObsHideEl = document.getElementById('btn-obs-hide') as HTMLButtonElement;

function switchTab(nextTab: MenuTabId): void {
  activeTab = nextTab;
  if (nextTab !== 'appearance' && myCatOpen) {
    // Must go through the backend so the window shrinks back to 280px; skipping the
    // invoke here left the 536px window with a 280px right-aligned panel.
    setMyCatPanel(false);
  }
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    const isActive = btn.dataset.tab === activeTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  document.querySelectorAll<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.tabPanel !== activeTab);
  });
  if (tabBodyEl) {
    tabBodyEl.scrollTop = 0;
  }
}

function renderVersionLabel(): void {
  const el = document.getElementById('footer-version');
  if (el) el.textContent = `v${appVersion}`;
}

// ---------- "My cat" expandable side panel ----------

let myCatOpen = false;

function applyMyCatUi(open: boolean): void {
  myCatOpen = open;
  document.body.classList.toggle('my-cat-open', open);
  const panel = document.getElementById('my-cat-panel');
  if (panel) panel.hidden = !open;
  const hint = document.getElementById('my-cat-hint');
  if (hint) hint.textContent = open ? '‹ 收起' : '展开 ›';
  const btn = document.getElementById('btn-my-cat');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (!open) {
    closePicker(false);
  }
}

function setMyCatPanel(open: boolean, remote = false): void {
  applyMyCatUi(open);
  if (!remote) {
    void invoke('set_menu_expanded', { expanded: open }).catch(() => {});
  }
}

function wireMyCatPanel(): void {
  document.getElementById('btn-my-cat')?.addEventListener('click', () => setMyCatPanel(!myCatOpen));
  document.getElementById('btn-my-cat-close')?.addEventListener('click', () => setMyCatPanel(false));
  void listen<boolean>('kuro-menu-expanded', (ev) => {
    if (ev.payload !== myCatOpen) {
      applyMyCatUi(ev.payload);
    }
  });
}

function closeMenu(): void {
  void invoke('close_context_menu');
}

// ---------- System tab: anti-cheat guard, elevation, monitor pick ----------

function syncGuardUI(): void {
  const chk = document.getElementById('chk-pause-guard');
  if (chk) chk.textContent = pauseGuardOn ? '✓' : '';

  const btn = document.getElementById('btn-restart-admin') as HTMLButtonElement | null;
  const lbl = document.getElementById('lbl-restart-admin');
  const hint = document.getElementById('hint-restart-admin');
  if (lbl) lbl.textContent = elevated ? '已以管理员运行' : '以管理员身份重启';
  if (hint) hint.textContent = elevated ? '就绪' : '游戏键鼠';
  if (btn) {
    btn.disabled = elevated;
    btn.title = elevated
      ? '当前已是管理员权限，无需重启'
      : '以管理员权限重新启动，才能捕获管理员权限游戏的键鼠';
  }
}

function renderDisplays(): void {
  const row = document.getElementById('display-row');
  const wrap = document.getElementById('display-pills');
  if (!row || !wrap) return;
  if (displayList.length === 0) {
    row.classList.add('hidden');
    return;
  }
  row.classList.remove('hidden');
  wrap.innerHTML = '';
  for (const display of displayList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `kb-pill${display.selected ? ' active' : ''}`;
    btn.textContent = display.name;
    btn.title = display.detail ? `${display.name} · ${display.detail}` : display.name;
    btn.addEventListener('click', () => {
      void selectDisplay(display.id);
    });
    wrap.appendChild(btn);
  }
}

async function refreshDisplays(): Promise<void> {
  try {
    const list = await invoke<DisplayInfo[]>('list_displays');
    if (Array.isArray(list)) {
      displayList = list;
      renderDisplays();
    }
  } catch {
    displayList = [];
    renderDisplays();
  }
}

async function selectDisplay(id: string | null): Promise<void> {
  await invoke('select_display', { id }).catch(() => undefined);
  await refreshDisplays();
}

async function refreshSystemExtras(): Promise<void> {
  try {
    pauseGuardOn = await invoke<boolean>('get_pause_guard');
  } catch {
    pauseGuardOn = false;
  }
  try {
    elevated = await invoke<boolean>('is_elevated');
  } catch {
    elevated = false;
  }
  syncGuardUI();
  await refreshDisplays();
}

function wireSystemExtras(): void {
  void listen<boolean>('kuro-pause-guard', (ev) => {
    pauseGuardOn = Boolean(ev.payload);
    syncGuardUI();
  });
}

function updateScaleSliderVisual(scaleVal: number): void {
  const pctNum = Math.round(Math.max(20, Math.min(150, scaleVal * 100)));
  if (scaleSliderEl) {
    scaleSliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (150 - 20)) * 100;
    scaleSliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (scaleValueEl) {
    scaleValueEl.textContent = `${pctNum}%`;
  }
}

const FACE_TUNE_SPECS: Array<{ key: keyof FaceTuning; inputId: string; valueId: string; factor: number }> = [
  { key: 'faceWidth', inputId: 'tune-face-width', valueId: 'tune-face-width-v', factor: 100 },
  { key: 'cheekFull', inputId: 'tune-cheek', valueId: 'tune-cheek-v', factor: 100 },
  { key: 'crownLift', inputId: 'tune-crown', valueId: 'tune-crown-v', factor: 1 },
  { key: 'earLift', inputId: 'tune-ear-lift', valueId: 'tune-ear-lift-v', factor: 1 },
  { key: 'earSpread', inputId: 'tune-ear-spread', valueId: 'tune-ear-spread-v', factor: 1 },
  { key: 'earScale', inputId: 'tune-ear-scale', valueId: 'tune-ear-scale-v', factor: 100 },
];

function faceTuningFromSettings(s: AppSettings): FaceTuning {
  return {
    faceWidth: s.faceWidth ?? DEFAULT_FACE_TUNING.faceWidth,
    cheekFull: s.cheekFull ?? DEFAULT_FACE_TUNING.cheekFull,
    crownLift: s.crownLift ?? DEFAULT_FACE_TUNING.crownLift,
    earLift: s.earLift ?? DEFAULT_FACE_TUNING.earLift,
    earSpread: s.earSpread ?? DEFAULT_FACE_TUNING.earSpread,
    earScale: s.earScale ?? DEFAULT_FACE_TUNING.earScale,
    earAngle: s.earAngle ?? DEFAULT_FACE_TUNING.earAngle,
  };
}

function setTuneSliderVisual(input: HTMLInputElement, out: HTMLElement | null, raw: number, factor: number): void {
  input.value = String(raw);
  const min = Number(input.min);
  const max = Number(input.max);
  const pct = ((raw - min) / (max - min)) * 100;
  input.style.setProperty('--pct', `${pct.toFixed(1)}%`);
  if (out) out.textContent = factor === 100 ? `${Math.round(raw)}%` : raw > 0 ? `+${raw.toFixed(1)}` : raw.toFixed(1);
}

function syncTuningUI(t: FaceTuning): void {
  for (const spec of FACE_TUNE_SPECS) {
    const input = document.getElementById(spec.inputId) as HTMLInputElement | null;
    if (!input) continue;
    setTuneSliderVisual(input, document.getElementById(spec.valueId), t[spec.key] * spec.factor, spec.factor);
  }
}

function tuneFromSlider(key: keyof FaceTuning, factor: number, input: HTMLInputElement): FaceTuning {
  return { [key]: Number(input.value) / factor } as unknown as FaceTuning;
}

function wireFaceTuning(): void {
  for (const spec of FACE_TUNE_SPECS) {
    const input = document.getElementById(spec.inputId) as HTMLInputElement | null;
    if (!input) continue;
    input.addEventListener('input', () => {
      const patch = tuneFromSlider(spec.key, spec.factor, input);
      const raw = Number(input.value);
      setTuneSliderVisual(input, document.getElementById(spec.valueId), raw, spec.factor);
      void emit('kuro-face-preview', patch);
    });
    input.addEventListener('change', () => {
      const tunePatch = tuneFromSlider(spec.key, spec.factor, input);
      void (async () => {
        await applySettingsPatch(tunePatch as unknown as Partial<AppSettings>);
        const cat = getActiveCat();
        if (cat) {
          await invoke('save_cat', { cat: { ...cat, faceTuning: faceTuningFromSettings(settings) } });
        }
      })();
    });
    // Double-click the numeric readout to reset just this one slider.
    const out = document.getElementById(spec.valueId);
    if (out) {
      out.title = '双击复位这一项';
      out.addEventListener('dblclick', () => {
        const def = (DEFAULT_FACE_TUNING[spec.key] ?? 0) * spec.factor;
        input.value = String(def);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
  }
}

function renderBreedPills(): void {
  if (!breedPillsEl) return;
  breedPillsEl.innerHTML = '';
  for (const cat of catList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'breed-pill';
    btn.dataset.breed = cat.id;
    btn.textContent = cat.name;
    const accent = cat.accentColor || (cat.id === 'ragdoll' ? '#7ac7ff' : '#f2a25c');
    btn.style.setProperty('--pill-accent', accent);
    btn.classList.toggle('active', cat.id === settings.catBreed);
    breedPillsEl.appendChild(btn);
  }
}

function syncUI(): void {
  const setCheck = (id: string, on: boolean) => {
    const el = document.getElementById(id);
    if (el) el.textContent = on ? '✓' : '';
  };

  setCheck('chk-privacy', settings.privacyPasswordGuard !== false);
  setCheck('chk-bubbles', settings.showKeyBubbles);
  setCheck('chk-lock', settings.clickThroughLocked);
  setCheck('chk-sound', settings.soundEnabled);
  setCheck('chk-top', settings.alwaysOnTop);
  setCheck('chk-autostart', settings.autostart);
  setCheck('chk-mcp', settings.mcpEnabled);
  setCheck('chk-obs', Boolean(settings.obsEnabled));
  setCheck('chk-obs-hide', Boolean(settings.obsEnabled && settings.obsHidePet));

  if (btnObsHideEl) {
    btnObsHideEl.classList.toggle('hidden', !settings.obsEnabled);
  }
  const obsHint = document.getElementById('obs-copy-hint');
  if (obsHint && !obsHint.classList.contains('copied')) {
    obsHint.textContent = settings.obsEnabled ? `:${settings.obsPort || 27421}` : '免抠像';
  }

  if (!sliderDragging) {
    updateScaleSliderVisual(settings.scale);
  }

  const kbLayout: KeyboardLayoutId = settings.keyboardLayout === '108' ? '108' : '65';
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  document.querySelectorAll<HTMLButtonElement>('[data-kblayout]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kblayout === kbLayout);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-kborient]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kborient === kbOrient);
  });

  const tailMode: TailKeyMode =
    settings.tailKeyMode === 'custom' ||
    settings.tailKeyMode === 'edge' ||
    settings.tailKeyMode === 'off'
      ? settings.tailKeyMode
      : 'smart';
  const tailIds = Array.isArray(settings.tailKeyIds) ? settings.tailKeyIds : [...DEFAULT_TAIL_KEY_IDS];
  document.querySelectorAll<HTMLButtonElement>('[data-tailmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tailmode === tailMode);
  });
  if (tailModeBadgeEl) {
    tailModeBadgeEl.textContent = TAIL_MODE_LABELS[tailMode];
  }
  if (tailKeysCountEl) {
    tailKeysCountEl.textContent = `${tailIds.length} 键`;
  }

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  renderBreedPills();

  syncTuningUI(faceTuningFromSettings(settings));

  const headphoneMode =
    settings.headphoneMode === 'auto' || settings.headphoneMode === 'on'
      ? settings.headphoneMode
      : 'off';
  const hpLabels: Record<string, string> = { off: '关闭', auto: '自动', on: '常戴' };
  document.querySelectorAll<HTMLButtonElement>('[data-headphonemode]').forEach((btn) => {
    const on = btn.dataset.headphonemode === headphoneMode;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  });

  const headerEl = document.getElementById('menu-header');
  if (headerEl && activeCat) {
    headerEl.textContent = activeCat.name;
    headerEl.style.setProperty('--cat-accent', activeCat.accentColor || '#d99a4e');
  }
}


// ---------- Cat colour customisation & named save ----------
type CatColorField =
  | 'furColor'
  | 'earOuterColor'
  | 'earInnerColor'
  | 'earTipColor'
  | 'eyeColorTop'
  | 'accentColor'
  | 'rmbColor'
  | 'bellyBibColor'
  | 'scarfColor'
  | 'bellCollarColor'
  | 'tailColor'
  | 'bubbleColor';

// Factory colours used the first time an accessory is switched on.
const DEFAULT_SCARF = '#5b4fa8';
const DEFAULT_COLLAR = '#d0574f';

const COLOR_SPECS: Array<{ inputId: string; field: CatColorField }> = [
  { inputId: 'col-fur', field: 'furColor' },
  { inputId: 'col-ear-outer', field: 'earOuterColor' },
  { inputId: 'col-ear-inner', field: 'earInnerColor' },
  { inputId: 'col-ear-tip', field: 'earTipColor' },
  { inputId: 'col-eye', field: 'eyeColorTop' },
  { inputId: 'col-tail', field: 'tailColor' },
  { inputId: 'col-belly', field: 'bellyBibColor' },
  { inputId: 'col-scarf', field: 'scarfColor' },
  { inputId: 'col-collar', field: 'bellCollarColor' },
  { inputId: 'col-accent', field: 'accentColor' },
  { inputId: 'col-rmb', field: 'rmbColor' },
  { inputId: 'col-bubble', field: 'bubbleColor' },
];

// Preset cats can be fully reset (colours + tuning snap back to factory look);
// user-saved custom cats have no factory look, so reset stays disabled for them.
const PRESET_CAT_IDS = new Set(['black', 'ragdoll', 'orange-tabby', 'calico', 'tuxedo', 'siamese', 'xiaopaofu']);

function getActiveCat(): CatSkinConfig | null {
  return catList.find((c) => c.id === settings.catBreed) ?? catList[0] ?? null;
}

async function saveActiveCat(patch: Partial<CatSkinConfig>): Promise<void> {
  const cat = getActiveCat();
  if (!cat) return;
  try {
    await invoke('save_cat', { cat: { ...cat, ...patch } });
  } catch (err) {
    console.error('save_cat failed:', err);
  }
}

/** Optimistic per-cat patch: paint the UI at once, then persist and broadcast. */
function applyCatPatch(patch: Partial<CatSkinConfig>): void {
  const cat = getActiveCat();
  if (!cat) return;
  const idx = catList.findIndex((c) => c.id === cat.id);
  if (idx >= 0) catList[idx] = { ...catList[idx], ...patch };
  void saveActiveCat(patch);
  void emit('kuro-cat-preview', { id: cat.id, patch });
  syncCatColorUI();
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  let r = 0;
  let g = 0;
  let b = 0;
  if (m) {
    const n = parseInt(m[1], 16);
    r = ((n >> 16) & 255) / 255;
    g = ((n >> 8) & 255) / 255;
    b = (n & 255) / 255;
  }
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const hp = (h % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const m = v - c;
  const to = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${to(rgb[0])}${to(rgb[1])}${to(rgb[2])}`;
}

// In-panel HSV picker: a small popover anchored under the swatch, always
// rendered inside the menu window so it can never spill out and cover the pet.
const picker: {
  field: CatColorField | null;
  swatch: HTMLElement | null;
  hsv: { h: number; s: number; v: number };
  mode: 'hsv' | 'rgb' | 'hex';
} = { field: null, swatch: null, hsv: { h: 0, s: 0, v: 0 }, mode: 'hsv' };

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const m = v - c;
  const seg = Math.floor(hp) % 6;
  const table: Array<[number, number, number]> = [
    [c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x],
  ];
  const [r, g, b] = table[seg];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function pickerHex(): string {
  return hsvToHex(picker.hsv.h, picker.hsv.s, picker.hsv.v);
}

function drawPickerSv(): void {
  const canvas = document.getElementById('color-sv') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, hsvToHex(picker.hsv.h, 1, 1));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const dark = ctx.createLinearGradient(0, 0, 0, h);
  dark.addColorStop(0, 'rgba(0,0,0,0)');
  dark.addColorStop(1, '#000000');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, w, h);
  const px = picker.hsv.s * w;
  const py = (1 - picker.hsv.v) * h;
  ctx.beginPath();
  ctx.arc(px, py, 6.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function syncPickerUI(): void {
  const hex = pickerHex();
  const hexInput = document.getElementById('color-hex') as HTMLInputElement | null;
  if (hexInput) hexInput.value = hex;
  const hue = document.getElementById('color-hue') as HTMLInputElement | null;
  if (hue) hue.value = String(Math.round(picker.hsv.h));
  const [r, g, b] = hsvToRgb(picker.hsv.h, picker.hsv.s, picker.hsv.v);
  for (const [id, v] of [
    ['rgb-r', r],
    ['rgb-g', g],
    ['rgb-b', b],
  ] as const) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) {
      el.value = String(v);
      el.style.setProperty('--pct', `${((v / 255) * 100).toFixed(1)}%`);
    }
    const lab = document.getElementById(`${id}-v`);
    if (lab) lab.textContent = String(v);
  }
  drawPickerSv();
}

function applyPickerColor(commit: boolean): void {
  if (!picker.field) return;
  const hex = pickerHex();
  if (picker.swatch) picker.swatch.style.background = hex;
  syncPickerUI();
  const cat = getActiveCat();
  if (cat) {
    void emit('kuro-cat-preview', { id: cat.id, patch: { [picker.field]: hex } });
  }
  if (commit) {
    void saveActiveCat({ [picker.field]: hex } as Partial<CatSkinConfig>);
  }
}

function openPicker(spec: { inputId: string; field: CatColorField }, swatch: HTMLElement): void {
  picker.field = spec.field;
  picker.swatch = swatch;
  const cat = getActiveCat();
  const v = cat ? (cat[spec.field] as string | undefined) || '' : '';
  picker.hsv = hexToHsv(/^#[0-9a-fA-F]{6}$/.test(v) ? v : '#c8c8c8');
  const pop = document.getElementById('color-pop');
  if (pop) pop.hidden = false;
  setColorMode(picker.mode);
  applyPickerColor(false);
}

function setColorMode(mode: 'hsv' | 'rgb' | 'hex'): void {
  picker.mode = mode;
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-colormode]')) {
    btn.classList.toggle('active', btn.dataset.colormode === mode);
  }
  for (const pane of document.querySelectorAll<HTMLElement>('.color-mode')) {
    pane.hidden = pane.dataset.mode !== mode;
  }
  syncPickerUI();
}

function closePicker(commit: boolean): void {
  if (!picker.field) return;
  if (commit) applyPickerColor(true);
  picker.field = null;
  picker.swatch = null;
  const pop = document.getElementById('color-pop');
  if (pop) pop.hidden = true;
}

function wireCatColors(): void {
  const pop = document.getElementById('color-pop');
  for (const spec of COLOR_SPECS) {
    const swatch = document.getElementById(spec.inputId);
    if (!swatch) continue;
    swatch.addEventListener('click', (e) => {
      e.stopPropagation();
      if (picker.field === spec.field) {
        closePicker(true);
        return;
      }
      openPicker(spec, swatch as HTMLElement);
    });
  }

  const canvas = document.getElementById('color-sv') as HTMLCanvasElement | null;
  if (canvas) {
    const pickAt = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      picker.hsv.s = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      picker.hsv.v = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
      drawPickerSv();
      applyPickerColor(false);
    };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      pickAt(e);
      const move = (ev: PointerEvent) => pickAt(ev);
      const up = () => {
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', up);
        applyPickerColor(true);
      };
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
    });
  }

  const hue = document.getElementById('color-hue') as HTMLInputElement | null;
  hue?.addEventListener('input', () => {
    picker.hsv.h = Number(hue.value);
    drawPickerSv();
    applyPickerColor(false);
  });
  hue?.addEventListener('change', () => applyPickerColor(true));

  const hexInput = document.getElementById('color-hex') as HTMLInputElement | null;
  hexInput?.addEventListener('change', () => {
    const v = hexInput.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      picker.hsv = hexToHsv(v);
      const hueEl = document.getElementById('color-hue') as HTMLInputElement | null;
      if (hueEl) hueEl.value = String(Math.round(picker.hsv.h));
      drawPickerSv();
      applyPickerColor(true);
    } else {
      hexInput.value = pickerHex();
    }
  });

  for (const id of ['rgb-r', 'rgb-g', 'rgb-b'] as const) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) continue;
    el.addEventListener('input', () => {
      const r = Number((document.getElementById('rgb-r') as HTMLInputElement).value);
      const g = Number((document.getElementById('rgb-g') as HTMLInputElement).value);
      const b = Number((document.getElementById('rgb-b') as HTMLInputElement).value);
      picker.hsv = rgbToHsv(r, g, b);
      el.style.setProperty('--pct', `${((Number(el.value) / 255) * 100).toFixed(1)}%`);
      applyPickerColor(false);
    });
    el.addEventListener('change', () => applyPickerColor(true));
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-colormode]')) {
    btn.addEventListener('click', () => setColorMode(btn.dataset.colormode as 'hsv' | 'rgb' | 'hex'));
  }

  document.getElementById('color-close')?.addEventListener('click', () => closePicker(true));

  document.getElementById('context-menu')?.addEventListener('click', (e) => {
    if (!picker.field || !pop || pop.hidden) return;
    const t = e.target as HTMLElement;
    if (!pop.contains(t) && !t.closest('.color-swatch')) {
      closePicker(true);
    }
  });
}

function wireScarfToggle(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-scarfstate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = getActiveCat();
      if (!cat) return;
      const wantOn = btn.dataset.scarfstate === 'on';
      // Swallow clicks on the state that is already active.
      if (wantOn === Boolean(cat.scarfColor)) return;
      // Turning the scarf on pushes the bell collar off: one accessory per neck.
      applyCatPatch(
        wantOn
          ? { scarfColor: cat.scarfColor || DEFAULT_SCARF, bellCollarColor: null }
          : { scarfColor: null, scarfPendant: false },
      );
    });
  });
}

function syncCatColorUI(): void {
  const cat = getActiveCat();
  for (const spec of COLOR_SPECS) {
    const swatch = document.getElementById(spec.inputId);
    if (!swatch) continue;
    const v = cat ? (cat[spec.field] as string | undefined) || '' : '';
    swatch.style.background = /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#c8c8c8';
  }
  const scarfOn = Boolean(cat && cat.scarfColor);
  document.querySelectorAll<HTMLButtonElement>('[data-scarfstate]').forEach((btn) => {
    const on = btn.dataset.scarfstate === (scarfOn ? 'on' : 'off');
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  const scarfSwatch = document.getElementById('col-scarf') as HTMLButtonElement | null;
  if (scarfSwatch) scarfSwatch.disabled = !scarfOn;

  // Charm sub-row: only meaningful while the scarf is on.
  const pendantOn = scarfOn && Boolean(cat?.scarfPendant);
  const pendantMetal = cat?.pendantColor === 'black' ? 'black' : 'gold';
  const pendantRow = document.getElementById('pendant-row');
  if (pendantRow) {
    pendantRow.classList.toggle('is-disabled', !scarfOn);
    pendantRow.setAttribute('aria-disabled', scarfOn ? 'false' : 'true');
  }
  document.querySelectorAll<HTMLButtonElement>('[data-pendant]').forEach((btn) => {
    const value = btn.dataset.pendant;
    const on = value === 'off' ? !pendantOn : pendantOn && value === pendantMetal;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    btn.tabIndex = scarfOn ? 0 : -1;
  });

  const collarOn = Boolean(cat && cat.bellCollarColor);
  document.querySelectorAll<HTMLButtonElement>('[data-collar]').forEach((btn) => {
    const on = btn.dataset.collar === (collarOn ? 'on' : 'off');
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  const collarSwatch = document.getElementById('col-collar') as HTMLButtonElement | null;
  if (collarSwatch) collarSwatch.disabled = !collarOn;
  const delBtn = document.getElementById('btn-delete-cat') as HTMLButtonElement | null;
  if (delBtn) {
    const isCustom = Boolean(cat && !PRESET_CAT_IDS.has(cat.id));
    delBtn.disabled = !isCustom;
    delBtn.title = isCustom ? '删除这只自定义猫' : '内置预设猫不可删除，可切换或复位';
  }
  const resetBtn = document.querySelector<HTMLButtonElement>('[data-action="reset-face"]');
  if (resetBtn) {
    const isPreset = Boolean(cat && PRESET_CAT_IDS.has(cat.id));
    resetBtn.disabled = !isPreset;
    resetBtn.title = isPreset
      ? '恢复这只猫的出厂样子：脸型、全部颜色、花纹、围脖'
      : '自定义猫没有出厂外观，复位不可用（可删除后重新挑选预设）';
  }
  if (picker.field) {
    drawPickerSv();
  }
}

function wireCatSave(): void {
  const nameInput = document.getElementById('cat-name-input') as HTMLInputElement | null;
  document.getElementById('btn-save-cat')?.addEventListener('click', () => {
    const cat = getActiveCat();
    if (!cat) return;
    const rawName = (nameInput?.value ?? '').trim() || `${cat.name}·副本`;
    const id =
      rawName
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 36) || `custom-${Date.now().toString(36)}`;
    const clone: CatSkinConfig = { ...cat, id, name: rawName, faceTuning: faceTuningFromSettings(settings) };
    void (async () => {
      await invoke('save_cat', { cat: clone });
      await applySettingsPatch({ catBreed: id });
      if (nameInput) nameInput.value = '';
    })();
  });
  document.getElementById('btn-delete-cat')?.addEventListener('click', () => {
    void (async () => {
      await invoke('delete_cat', { id: settings.catBreed });
      await applySettingsPatch({ catBreed: 'black' });
    })();
  });
}

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  settings = { ...settings, ...patch };
  syncUI();
  settings = await invoke<AppSettings>('update_settings', { patch: settings });
  syncUI();
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

async function copyMcpConfig(): Promise<void> {
  const hint = document.getElementById('mcp-copy-hint');
  try {
    const jsonText = await invoke<string>('get_mcp_config');
    await copyText(jsonText);
    if (hint) {
      hint.textContent = '✓ 已复制';
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = 'AI 捏猫';
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy MCP config:', err);
  }
}

async function copyObsUrl(): Promise<void> {
  const hint = document.getElementById('obs-copy-hint');
  try {
    if (!settings.obsEnabled) {
      await applySettingsPatch({ obsEnabled: true });
    }
    const url = await invoke<string>('get_obs_url');
    await copyText(url);
    if (hint) {
      hint.textContent = '✓ 已复制';
      hint.classList.add('copied');
      setTimeout(() => {
        hint.classList.remove('copied');
        hint.textContent = settings.obsEnabled ? `:${settings.obsPort || 27421}` : '免抠像';
      }, 2000);
    }
  } catch (err) {
    console.error('Failed to copy OBS url:', err);
  }
}

async function createDesktopShortcut(): Promise<void> {
  const hint = document.getElementById('shortcut-hint');
  try {
    await invoke<string>('create_desktop_shortcut');
    if (hint) {
      hint.textContent = '✓ 已创建';
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = 'KuroCat';
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to create shortcut:', err);
    if (hint) {
      hint.textContent = '失败';
      setTimeout(() => {
        hint.textContent = 'KuroCat';
      }, 1800);
    }
  }
}

async function bootstrap(): Promise<void> {
  if (isMacPlatform()) {
    const shortcutBtn = document.getElementById('btn-desktop-shortcut');
    if (shortcutBtn) shortcutBtn.classList.add('hidden');
    const lockLbl = document.getElementById('lbl-toggle-lock');
    if (lockLbl) lockLbl.textContent = '锁定鼠标穿透（Option 解锁）';
    const lockBtn = document.getElementById('btn-toggle-lock');
    if (lockBtn) lockBtn.title = '开启后重启保持锁定，按住 Option 或在菜单栏可随时解锁';
  }

  try {
    const [loadedSettings, loadedCats, ver] = await Promise.all([
      invoke<AppSettings>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<string>('get_app_version'),
    ]);
    settings = loadedSettings;
    if (Array.isArray(loadedCats) && loadedCats.length > 0) {
      catList = loadedCats;
    }
    if (ver) {
      appVersion = ver;
    }
  } catch (err) {
    console.error('Failed to load menu state:', err);
  }
  syncUI();
  syncCatColorUI();
  renderVersionLabel();
  switchTab('appearance');

  const isWin7 = await invoke<boolean>('is_win7_ulw_mode').catch(() => false);
  if (isWin7) {
    document.documentElement.classList.add('win7-ulw-mode');
  }

  document.getElementById('btn-close-menu')?.addEventListener('click', () => closeMenu());

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });

  wireFaceTuning();
  wireCatColors();
  wireScarfToggle();
  wireMyCatPanel();
  wireCatSave();
  wireSystemExtras();
  void refreshSystemExtras();

  if (scaleSliderEl) {
    scaleSliderEl.addEventListener('pointerdown', () => {
      sliderDragging = true;
    });
    scaleSliderEl.addEventListener('input', () => {
      sliderDragging = true;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      updateScaleSliderVisual(nextScale);
      void invoke('preview_scale', { scale: nextScale });
    });
    const commitSliderScale = () => {
      sliderDragging = false;
      const nextScale = Math.max(0.2, Math.min(1.5, Number(scaleSliderEl.value) / 100));
      void applySettingsPatch({ scale: nextScale });
    };
    scaleSliderEl.addEventListener('change', commitSliderScale);
    scaleSliderEl.addEventListener('pointerup', () => {
      sliderDragging = false;
    });
  }

  if (scaleValueEl) {
    scaleValueEl.addEventListener('click', (e) => {
      e.stopPropagation();
      sliderDragging = false;
      updateScaleSliderVisual(1.0);
      void applySettingsPatch({ scale: 1.0 });
    });
  }

  // Delegate on body: the "my cat" panel is a sibling of #context-menu, so a
  // menu-only listener silently swallowed every action button inside it —
  // that is why 复位 appeared to do nothing at all.
  document.body.addEventListener('click', (e) => {
    const tabBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
    if (tabBtn) {
      const t = tabBtn.dataset.tab;
      if (t === 'appearance' || t === 'system') {
        switchTab(t);
      }
      return;
    }

    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-action], [data-breed], [data-headphonemode], [data-collar], [data-pendant], [data-kblayout], [data-kborient], [data-tailmode]',
    );
    if (!target) return;

    const collarAttr = target.dataset.collar;
    if (collarAttr === 'off' || collarAttr === 'on') {
      const cat = getActiveCat();
      if (!cat) return;
      const next = collarAttr === 'on' ? cat.bellCollarColor || DEFAULT_COLLAR : null;
      if (next === (cat.bellCollarColor || null)) return;
      // The collar takes the neck, so the scarf and its charm step aside.
      applyCatPatch(
        next
          ? { bellCollarColor: next, scarfColor: null, scarfPendant: false }
          : { bellCollarColor: null },
      );
      return;
    }

    const pendantAttr = target.dataset.pendant;
    if (pendantAttr === 'off' || pendantAttr === 'gold' || pendantAttr === 'black') {
      const cat = getActiveCat();
      if (!cat || !cat.scarfColor) return;
      if (pendantAttr === 'off') {
        if (!cat.scarfPendant) return;
        applyCatPatch({ scarfPendant: false });
      } else {
        const metal = cat.pendantColor === 'black' ? 'black' : 'gold';
        if (cat.scarfPendant && metal === pendantAttr) return;
        applyCatPatch({ scarfPendant: true, pendantColor: pendantAttr });
      }
      return;
    }

    const headphoneAttr = target.dataset.headphonemode;
    if (headphoneAttr === 'auto' || headphoneAttr === 'on' || headphoneAttr === 'off') {
      void applySettingsPatch({ headphoneMode: headphoneAttr });
      return;
    }

    const kbLayoutAttr = target.dataset.kblayout;
    if (kbLayoutAttr === '65' || kbLayoutAttr === '108') {
      void applySettingsPatch({ keyboardLayout: kbLayoutAttr });
      return;
    }

    const kbOrientAttr = target.dataset.kborient;
    if (kbOrientAttr === 'cat' || kbOrientAttr === 'viewer') {
      void applySettingsPatch({ keyboardOrientation: kbOrientAttr });
      return;
    }

    const tailModeAttr = target.dataset.tailmode;
    if (
      tailModeAttr === 'smart' ||
      tailModeAttr === 'custom' ||
      tailModeAttr === 'edge' ||
      tailModeAttr === 'off'
    ) {
      void applySettingsPatch({ tailKeyMode: tailModeAttr });
      return;
    }

    const breedAttr = target.dataset.breed;
    if (breedAttr) {
      void applySettingsPatch({ catBreed: breedAttr });
      return;
    }

    switch (target.dataset.action) {
      case 'reset-face': {
        // Preset cats: wipe the saved override so face shape, every colour, the
        // pattern and accessories all fall back to the factory look. Then pull the
        // fresh list explicitly instead of trusting the kuro-cats broadcast order.
        // Custom cats: button is disabled in syncCatColorUI, this is a guard.
        const cat = getActiveCat();
        if (!cat || !PRESET_CAT_IDS.has(cat.id)) break;
        void (async () => {
          await invoke('delete_cat', { id: cat.id }).catch(() => undefined);
          try {
            const fresh = await invoke<CatSkinConfig[]>('get_cats');
            if (Array.isArray(fresh) && fresh.length > 0) catList = fresh;
          } catch {
            /* fall back to whatever the kuro-cats event delivers */
          }
          await applySettingsPatch({ ...DEFAULT_FACE_TUNING });
          syncCatColorUI();
        })();
        break;
      }
      case 'toggle-pause-guard':
        void (async () => {
          pauseGuardOn = await invoke<boolean>('set_pause_guard', { enabled: !pauseGuardOn });
          syncGuardUI();
        })();
        break;
      case 'restart-admin':
        void invoke('restart_as_admin').catch(() => undefined);
        break;
      case 'toggle-privacy':
        void applySettingsPatch({ privacyPasswordGuard: !(settings.privacyPasswordGuard !== false) });
        break;
      case 'toggle-bubbles':
        void applySettingsPatch({ showKeyBubbles: !settings.showKeyBubbles });
        break;
      case 'toggle-lock':
        void applySettingsPatch({ clickThroughLocked: !settings.clickThroughLocked });
        closeMenu();
        break;
      case 'toggle-sound':
        void applySettingsPatch({ soundEnabled: !settings.soundEnabled });
        break;
      case 'toggle-top':
        void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
        break;
      case 'toggle-autostart':
        void applySettingsPatch({ autostart: !settings.autostart });
        break;
      case 'toggle-obs': {
        const nextObs = !settings.obsEnabled;
        void applySettingsPatch({
          obsEnabled: nextObs,
          obsHidePet: nextObs ? settings.obsHidePet : false,
        });
        break;
      }
      case 'copy-obs':
        void copyObsUrl();
        break;
      case 'toggle-obs-hide':
        void applySettingsPatch({ obsHidePet: !settings.obsHidePet });
        if (!settings.obsHidePet) {
          closeMenu();
        }
        break;
      case 'toggle-mcp':
        void applySettingsPatch({ mcpEnabled: !settings.mcpEnabled });
        break;
      case 'copy-mcp':
        void copyMcpConfig();
        break;
      case 'open-tail-picker':
        void invoke('open_tail_picker_from_menu');
        break;
      case 'desktop-shortcut':
        void createDesktopShortcut();
        break;
      case 'reset-pos':
        void invoke('reset_position');
        closeMenu();
        break;
      case 'quit':
        void invoke('quit_app');
        break;
    }
  });

  await listen<AppSettings>('kuro-settings', (ev) => {
    settings = ev.payload;
    syncUI();
    syncCatColorUI();
  });

  await listen<CatSkinConfig[]>('kuro-cats', (ev) => {
    if (Array.isArray(ev.payload) && ev.payload.length > 0) {
      catList = ev.payload;
      syncUI();
      syncCatColorUI();
    }
  });

  await listen('kuro-menu-opened', async () => {
    try {
      const [latestSettings, latestCats] = await Promise.all([
        invoke<AppSettings>('get_settings'),
        invoke<CatSkinConfig[]>('get_cats'),
      ]);
      settings = latestSettings;
      if (Array.isArray(latestCats) && latestCats.length > 0) {
        catList = latestCats;
      }
      syncUI();
      syncCatColorUI();
      renderVersionLabel();
      if (tabBodyEl) tabBodyEl.scrollTop = 0;
      void refreshSystemExtras();
    } catch {}
  });
}

void bootstrap();
