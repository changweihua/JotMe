import { create } from 'zustand';

/**
 * Glisse 玻璃外观配置。
 * 数值字段为 null 表示不覆盖，沿用 glisse 内置默认值；
 * 应用时以行内样式写到 html，行内优先级高于 glisse 的 :where 零特异性声明。
 */
export interface GlisseSettings {
  /** 磨砂模糊 --lg-blur（px），glisse 默认 16 */
  blur: number | null;
  /** 边缘高光 --lg-rim-shine（0-1），默认 0.3（暗色 0.13） */
  rimShine: number | null;
  /** 色散 --lg-glass-dispersion（0-1），默认 0.6，0 关闭 */
  dispersion: number | null;
  /** 折射弯曲 --lg-glass-bend（份额），默认 2 */
  bend: number | null;
  /** 圆角形状 --lg-corner-shape */
  cornerShape: 'round' | 'squircle';
  /** 应用自有表面的连续曲率圆角（备选方案，默认关闭）；开启时在 html 挂 data-continuous-corners */
  continuousCorners: boolean;
  /** 按压拉伸 --lg-press-stretch */
  pressStretch: 'normal' | 'none';
  /** 玻璃折射开关：false 时在 html 挂 data-glisse-refraction="off"，默认开启 */
  refraction: boolean;
  /** 侧栏展开宽度 --lg-sidebar-width（px），默认 240 */
  sidebarWidth: number | null;
  /** 侧栏收起宽度 --lg-sidebar-width-icon（px），默认 64（项目 index.css 覆盖值） */
  sidebarIconWidth: number | null;
}

export const GLISSE_DEFAULTS: GlisseSettings = {
  blur: null,
  rimShine: null,
  dispersion: null,
  bend: null,
  cornerShape: 'round',
  continuousCorners: false,
  pressStretch: 'normal',
  refraction: true,
  sidebarWidth: null,
  sidebarIconWidth: null,
};

/** 把配置写到 html：数值为 null 即移除行内声明、回退默认 */
function applyGlisse(s: GlisseSettings): void {
  const root = document.documentElement;
  const setLen = (name: string, v: number | null, unit: string): void => {
    if (v === null) root.style.removeProperty(name);
    else root.style.setProperty(name, `${v}${unit}`);
  };
  setLen('--lg-blur', s.blur, 'px');
  setLen('--lg-rim-shine', s.rimShine, '');
  setLen('--lg-glass-dispersion', s.dispersion, '');
  setLen('--lg-glass-bend', s.bend, '');
  setLen('--lg-sidebar-width', s.sidebarWidth, 'px');
  setLen('--lg-sidebar-width-icon', s.sidebarIconWidth, 'px');
  root.style.setProperty('--lg-corner-shape', s.cornerShape);
  root.toggleAttribute('data-continuous-corners', s.continuousCorners);
  root.style.setProperty('--lg-press-stretch', s.pressStretch);
  if (s.refraction) root.removeAttribute('data-glisse-refraction');
  else root.setAttribute('data-glisse-refraction', 'off');
}

const STORAGE_KEY = 'ui_glisse';

interface GlisseStore {
  settings: GlisseSettings;
  /** 局部更新，立即生效并持久化 */
  update: (patch: Partial<GlisseSettings>) => Promise<void>;
  /** 恢复 glisse 内置默认 */
  reset: () => Promise<void>;
  /** 启动时回放持久化配置 */
  init: () => Promise<void>;
}

export const useGlisseStore = create<GlisseStore>((set, get) => ({
  settings: GLISSE_DEFAULTS,
  update: async (patch) => {
    const settings = { ...get().settings, ...patch };
    applyGlisse(settings);
    set({ settings });
    await window.api.settings.set(STORAGE_KEY, JSON.stringify(settings));
  },
  reset: async () => {
    applyGlisse(GLISSE_DEFAULTS);
    set({ settings: GLISSE_DEFAULTS });
    await window.api.settings.set(STORAGE_KEY, JSON.stringify(GLISSE_DEFAULTS));
  },
  init: async () => {
    try {
      const saved = (await window.api.settings.get(STORAGE_KEY)) as string | null;
      const settings: GlisseSettings = {
        ...GLISSE_DEFAULTS,
        ...(saved ? (JSON.parse(saved) as Partial<GlisseSettings>) : {}),
      };
      applyGlisse(settings);
      set({ settings });
    } catch {
      applyGlisse(GLISSE_DEFAULTS);
    }
  },
}));
