import './style.css';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import {
  DEFAULT_TAIL_KEY_IDS,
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
  catBreed: FALLBACK_CATS[0].id,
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
const deleteCatBtnEl = document.getElementById('btn-delete-cat') as HTMLButtonElement | null;

// The settings panel is a plain webview page, so a right-click pops WebView2's
// built-in menu (返回 / 刷新 / 另存为 / 打印) — 刷新 even reloads the panel and
// drops every bit of live state. There is nothing in here worth a browser menu.
document.addEventListener('contextmenu', (event) => event.preventDefault());

function switchTab(nextTab: MenuTabId): void {
  activeTab = nextTab;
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

// ---------- Cattery: deleting MCP-made cats ----------

// The seven shipped cats, snapshotted once at load. Anything else in the rail
// came in through MCP (upsert_cat), so it is the only thing 删除 may remove.
const PRESET_CAT_IDS = new Set(FALLBACK_CATS.map((c) => c.id));
const DELETE_ARM_MS = 3000;

let deleteArmedId: string | null = null;
let deleteArmTimer: number | null = null;

function resetDeleteArm(): void {
  deleteArmedId = null;
  if (deleteArmTimer !== null) {
    window.clearTimeout(deleteArmTimer);
    deleteArmTimer = null;
  }
  if (deleteCatBtnEl) {
    deleteCatBtnEl.textContent = '删除';
    deleteCatBtnEl.classList.remove('is-armed');
  }
}

function syncDeleteButton(): void {
  if (!deleteCatBtnEl) return;
  const cat = catList.find((c) => c.id === settings.catBreed) ?? catList[0] ?? null;
  const removable = Boolean(cat && !PRESET_CAT_IDS.has(cat.id));
  deleteCatBtnEl.disabled = !removable;
  deleteCatBtnEl.title = removable
    ? `删除「${cat?.name || cat?.id}」，这只猫是用 MCP 添加的`
    : '内置的 7 只猫不能删除';
  // Switching cats (or the rail reloading) drops a half-armed confirmation.
  if (deleteArmedId && deleteArmedId !== cat?.id) resetDeleteArm();
}

/** Two taps: the first arms the button for a few seconds, the second deletes. */
async function requestDeleteActiveCat(): Promise<void> {
  const cat = catList.find((c) => c.id === settings.catBreed) ?? catList[0] ?? null;
  if (!cat || PRESET_CAT_IDS.has(cat.id)) return;
  if (deleteArmedId !== cat.id) {
    deleteArmedId = cat.id;
    if (deleteCatBtnEl) {
      deleteCatBtnEl.textContent = '确认删除';
      deleteCatBtnEl.classList.add('is-armed');
    }
    if (deleteArmTimer !== null) window.clearTimeout(deleteArmTimer);
    deleteArmTimer = window.setTimeout(resetDeleteArm, DELETE_ARM_MS);
    return;
  }
  resetDeleteArm();
  try {
    const removed = await invoke<boolean>('delete_cat', { id: cat.id });
    if (removed) {
      // Don't wait on the kuro-cats event: re-read so the rail, the header and
      // the 删除 button are all consistent even if the broadcast is missed.
      const [cats, fresh] = await Promise.all([
        invoke<CatSkinConfig[]>('get_cats'),
        invoke<AppSettings>('get_settings'),
      ]);
      if (Array.isArray(cats) && cats.length > 0) catList = cats;
      if (fresh) settings = fresh;
      syncUI();
      syncCatColorUI();
    }
  } catch (err) {
    console.error('Failed to delete cat:', err);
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
  syncDeleteButton();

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
// The only two colours still editable from the desktop UI: both swatches live
// inside the 配饰 rows now. Everything else is set through MCP upsert_cat.
type CatColorField = 'scarfColor' | 'bellCollarColor';

// Factory colours used the first time an accessory is switched on.
const DEFAULT_SCARF = '#5b4fa8';
const DEFAULT_COLLAR = '#d0574f';

const DEFAULT_COLORS: Record<CatColorField, string> = {
  scarfColor: DEFAULT_SCARF,
  bellCollarColor: DEFAULT_COLLAR,
};

const COLOR_SPECS: Array<{ inputId: string; field: CatColorField; label: string }> = [
  { inputId: 'col-scarf', field: 'scarfColor', label: '围脖' },
  { inputId: 'col-collar', field: 'bellCollarColor', label: '铃铛' },
];

// Snapshot of the factory accessory setup, taken once at load. catList may alias
// FALLBACK_CATS (when the backend call fails) and get patched in place, so the
// reset button must not read its "factory" values back out of the live list.
const FACTORY_ACCESSORIES = new Map(
  FALLBACK_CATS.map((c) => [
    c.id,
    {
      scarfColor: c.scarfColor ?? null,
      scarfPendant: Boolean(c.scarfPendant),
      pendantColor: (c.pendantColor === 'black' ? 'black' : 'gold') as 'gold' | 'black',
      bellCollarColor: c.bellCollarColor ?? null,
    },
  ]),
);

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
  picker.hsv = hexToHsv(/^#[0-9a-fA-F]{6}$/.test(v) ? v : DEFAULT_COLORS[spec.field]);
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
    const swatch = document.getElementById(spec.inputId) as HTMLButtonElement | null;
    if (!swatch) continue;
    swatch.addEventListener('click', (e) => {
      e.stopPropagation();
      if (picker.field === spec.field) {
        closePicker(true);
        return;
      }
      // A dead click on a dimmed swatch is the worst outcome: if the accessory
      // is not worn yet, put it on first (one accessory per neck), then open
      // the palette on the colour it just got.
      const cat = getActiveCat();
      if (cat && !cat[spec.field]) {
        applyCatPatch(
          spec.field === 'scarfColor'
            ? { scarfColor: DEFAULT_SCARF, bellCollarColor: null }
            : { bellCollarColor: DEFAULT_COLLAR, scarfColor: null, scarfPendant: false },
        );
      }
      openPicker(spec, swatch);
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

/** Put the neck gear back to the cat's factory look; headphones always default to auto. */
function resetAccessories(): void {
  const cat = getActiveCat();
  // A custom (MCP-made) cat has no factory row, so it resets to bare — no scarf,
  // no collar, no charm.
  const factory = cat ? FACTORY_ACCESSORIES.get(cat.id) : undefined;
  if (cat) {
    applyCatPatch({
      scarfColor: factory?.scarfColor ?? null,
      scarfPendant: factory?.scarfPendant ?? false,
      pendantColor: factory?.pendantColor ?? 'gold',
      bellCollarColor: factory?.bellCollarColor ?? null,
    });
  }
  if (picker.field) closePicker(false);
  if (settings.headphoneMode !== 'auto') {
    void applySettingsPatch({ headphoneMode: 'auto' });
  }
}

function syncCatColorUI(): void {
  const cat = getActiveCat();
  for (const spec of COLOR_SPECS) {
    const swatch = document.getElementById(spec.inputId) as HTMLButtonElement | null;
    if (!swatch) continue;
    const v = cat ? (cat[spec.field] as string | undefined) || '' : '';
    const worn = /^#[0-9a-fA-F]{6}$/.test(v);
    // Never disable: clicking a dimmed swatch wears the accessory and opens the
    // palette, so the colour entry can't turn into a dead button.
    swatch.style.background = worn ? v : DEFAULT_COLORS[spec.field];
    swatch.classList.toggle('is-off', !worn);
    swatch.title = worn
      ? `${spec.label}颜色`
      : `${spec.label}还没戴上，点击会先戴上再改色`;
  }
  const scarfOn = Boolean(cat && cat.scarfColor);
  document.querySelectorAll<HTMLButtonElement>('[data-scarfstate]').forEach((btn) => {
    const on = btn.dataset.scarfstate === (scarfOn ? 'on' : 'off');
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  });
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
  if (picker.field) {
    drawPickerSv();
  }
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

  wireCatColors();
  wireScarfToggle();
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
      case 'reset-accessories':
        resetAccessories();
        break;
      case 'delete-cat':
        void requestDeleteActiveCat();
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
