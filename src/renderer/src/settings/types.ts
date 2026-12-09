import type { AppLanguage, ResolvedLanguage, TranslationKey } from '../lib/i18n';
import type { Accent, ControlSize, Theme, ThemeSwitchOrigin } from '../stores/themeStore';
import type { FontSize } from '../../../shared/typography';
import type { TouchbarItem } from '../../../shared/touchbar';

/** 设置页的模块标识，与左侧导航一一对应 */
export type SettingsModuleId =
  | 'appearance'
  | 'glisse'
  | 'startup'
  | 'report'
  | 'tts'
  | 'search'
  | 'shortcuts'
  | 'widget'
  | 'updates'
  | 'about';

export type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

export interface RadialMenuItem {
  key: string;
  label: string;
  emoji?: string;
  icon?: string;
  enabled: boolean;
  type?: 'builtin' | 'program';
  programPath?: string;
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not_available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface AppUpdateState {
  status: UpdateStatus;
  currentVersion: string;
  version?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  progress?: number;
  error?: string;
  canInstall?: boolean;
}

/**
 * 设置页控制器：所有模块共享同一份状态与操作入口。
 * 页面组件负责持有状态和副作用，模块组件只负责展示与触发。
 */
export interface SettingsController {
  t: Translate;
  appLanguage: AppLanguage;
  resolvedLanguage: ResolvedLanguage;
  modifierLabel: string;

  // 报告偏好
  reportLanguage: string;
  style: string;
  systemPrompt: string;
  reportTemplate: string;
  changeReportLanguage: (value: string) => Promise<void>;
  changeReportStyle: (value: string) => Promise<void>;
  changeSystemPrompt: (value: string) => void;
  blurSystemPrompt: () => Promise<void>;
  resetSystemPrompt: () => Promise<void>;
  changeReportTemplate: (value: string) => void;
  blurReportTemplate: () => Promise<void>;
  resetReportTemplate: () => Promise<void>;

  // 快捷键
  shortcutLog: string;
  shortcutTask: string;
  changeShortcut: (
    key: 'shortcut_quick_log' | 'shortcut_quick_task',
    value: string,
    setter: (value: string) => void,
  ) => Promise<void>;
  setShortcutLog: (value: string) => void;
  setShortcutTask: (value: string) => void;

  // 搜索
  searchMode: 'vector' | 'like';
  changeSearchMode: (mode: 'vector' | 'like') => Promise<void>;

  // 外观
  theme: Theme;
  accent: Accent;
  material: string;
  previewMaterial: string | null;
  fontId: string;
  fontSize: FontSize;
  changeAppLanguage: (value: AppLanguage) => Promise<void>;
  changeTheme: (value: Theme, origin?: ThemeSwitchOrigin) => Promise<void>;
  changeAccent: (value: Accent) => Promise<void>;
  controlSize: ControlSize;
  changeControlSize: (value: ControlSize) => Promise<void>;
  previewWindowMaterial: (value: string) => void;
  cancelMaterialPreview: () => void;
  applyMaterialPreview: () => Promise<void>;
  changeFontFamily: (value: string) => void;
  changeFontSize: (value: FontSize) => void;

  // 启动与行为
  autoLaunch: boolean;
  loadingAutoLaunch: boolean;
  closeAction: string;
  reminderEnabled: boolean;
  reminderLead: string;
  dailySummaryEnabled: boolean;
  calendarLogByTag: boolean;
  aiFabEnabled: boolean;
  toggleAutoLaunch: () => Promise<void>;
  changeCloseAction: (action: string) => Promise<void>;
  toggleReminder: () => Promise<void>;
  changeReminderLead: (value: string) => Promise<void>;
  toggleDailySummary: () => Promise<void>;
  toggleCalendarLogByTag: () => Promise<void>;
  toggleAiFab: () => Promise<void>;

  // 悬浮窗
  widgetMode: 'radial' | 'touchbar';
  radialEnabled: boolean;
  radialItems: RadialMenuItem[];
  touchbarItems: TouchbarItem[];
  addingProgram: boolean;
  floatingScale: number;
  changeWidgetMode: (mode: 'radial' | 'touchbar') => Promise<void>;
  toggleRadialEnabled: (enabled: boolean) => Promise<void>;
  saveRadialItems: (items: RadialMenuItem[]) => Promise<void>;
  saveTouchbarItems: (items: TouchbarItem[]) => Promise<void>;
  addProgram: () => Promise<void>;
  removeProgram: (key: string) => void;
  changeFloatingScale: (value: number) => Promise<void>;

  // 语音播报
  ttsSupported: boolean;
  ttsVoice: string;
  ttsVolume: number;
  ttsRate: number;
  ttsPitch: number;
  ttsVoices: SpeechSynthesisVoice[];
  changeTtsVoice: (value: string) => Promise<void>;
  changeTtsRange: (
    key: 'tts_volume' | 'tts_rate' | 'tts_pitch',
    setter: (value: number) => void,
    value: number,
  ) => Promise<void>;
  setTtsVolume: (value: number) => void;
  setTtsRate: (value: number) => void;
  setTtsPitch: (value: number) => void;
  previewTts: () => void;

  // 更新与关于
  currentVersion: string;
  updateState: AppUpdateState;
  isCheckingUpdate: boolean;
  updateMessage: string;
  checkUpdates: () => Promise<void>;
  installUpdate: () => Promise<void>;
  openBackupDir: () => Promise<void>;
}
