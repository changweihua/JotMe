import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from 'glisse';
import { useToast } from '../components/Toast';
import { ScrollToTopButton } from '../components/ScrollToTopButton';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import {
  useThemeStore,
  type Accent,
  type Theme,
  type ThemeSwitchOrigin,
} from '../stores/themeStore';
import { useCalendarSettingsStore } from '../stores/calendarSettingsStore';
import { translate, useI18n, useLanguageStore } from '../stores/languageStore';
import { resolveSystemLanguage, type AppLanguage, type ResolvedLanguage } from '../lib/i18n';
import { TOUCHBAR_DEFAULT_ITEMS, type TouchbarItem } from '../../../shared/touchbar';
import {
  FLOATING_SCALE_KEY,
  FLOATING_SCALE_RANGE,
  normalizeFloatingScale,
} from '../../../shared/floating-scale';
import { loadVoices, TTS_VOLUME_RANGE, TTS_RATE_RANGE, TTS_PITCH_RANGE } from '../hooks/useTTS';
import {
  FONT_FAMILY_SETTING_KEY,
  FONT_SIZES,
  FONT_SIZE_SETTING_KEY,
  DEFAULT_FONT_ID,
  DEFAULT_FONT_SIZE,
  normalizeFontId,
  normalizeFontSize,
  type FontSize,
} from '../../../shared/typography';
import { ALL_NAV_ITEMS, SETTINGS_NAV } from '../settings/nav';
import { getDefaultReportTemplate, getDefaultSystemPrompt } from '../settings/prompt';
import type {
  AppUpdateState,
  RadialMenuItem,
  SettingsController,
  SettingsModuleId,
} from '../settings/types';
import { AppearanceModule, StartupModule } from '../settings/GeneralModules';
import { ReportModule, SearchModule, TtsModule } from '../settings/AssistantModules';
import { ShortcutsModule, WidgetModule } from '../settings/InteractionModules';
import { AboutModule, UpdatesModule } from '../settings/SupportModules';
import { GlisseModule } from '../settings/GlisseModule';
import { AI_FAB_VISIBILITY_EVENT } from '../components/AIFloatingButton';

/** 读取百分比设置：缺省或越界时保留默认值，避免 Number(null) 被当成 0 */
async function readPercentSetting(
  key: string,
  range: { min: number; max: number },
): Promise<number | null> {
  const raw = await window.api.settings.get(key);
  if (raw === null || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= range.min && value <= range.max ? value : null;
}

function SettingsPage(): ReactNode {
  const isMac = navigator.userAgent.includes('Mac');
  const modifierLabel = isMac ? 'Cmd' : 'Ctrl';
  const { language: appLanguage, resolvedLanguage, t } = useI18n();
  const setAppLanguage = useLanguageStore((s) => s.setLanguage);
  const toast = useToast();
  const { theme, setTheme, accent, setAccent } = useThemeStore(
    useShallow((s) => ({
      theme: s.theme,
      setTheme: s.setTheme,
      accent: s.accent,
      setAccent: s.setAccent,
    })),
  );

  // 记住上次查看的模块，避免每次进入设置都回到第一项
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const setContentScrollNode = useRubberBandScroll(contentScrollRef);
  const setNavScrollNode = useRubberBandScroll();

  const [activeModule, setActiveModule] = useState<SettingsModuleId>(() => {
    try {
      const saved = localStorage.getItem('workpulse.settings.module');
      if (saved && ALL_NAV_ITEMS.some((item) => item.id === saved)) {
        return saved as SettingsModuleId;
      }
    } catch {
      // 隐私模式下 localStorage 不可用时回退到默认模块
    }
    return 'appearance';
  });

  const [reportLanguage, setReportLanguage] = useState(
    resolvedLanguage === 'zh' ? '中文' : 'English',
  );
  const [style, setStyle] = useState(t('settings.styleConcise'));
  const [systemPrompt, setSystemPrompt] = useState(getDefaultSystemPrompt(resolvedLanguage));
  const [reportTemplate, setReportTemplate] = useState(getDefaultReportTemplate(resolvedLanguage));
  const [shortcutLog, setShortcutLog] = useState('CmdOrCtrl+Shift+L');
  const [shortcutTask, setShortcutTask] = useState('CmdOrCtrl+Shift+T');
  const [searchMode, setSearchMode] = useState<'vector' | 'like'>('vector');

  // 开机启动状态
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [loadingAutoLaunch, setLoadingAutoLaunch] = useState(true);

  // 关闭行为设置
  const [closeAction, setCloseAction] = useState('minimize');

  // 会议提醒设置
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderLead, setReminderLead] = useState('10');

  // 每日摘要设置
  const [dailySummaryEnabled, setDailySummaryEnabled] = useState(true);

  // AI 悬浮入口是否显示
  const [aiFabEnabled, setAiFabEnabled] = useState(true);

  // 日程页日志胶囊：是否按标签分类（与日程页共享同一份状态）
  const calendarLogByTag = useCalendarSettingsStore((s) => s.logGroupByTag);

  // 悬浮窗设置
  const [widgetMode, setWidgetMode] = useState<'radial' | 'touchbar'>('radial');
  const [radialEnabled, setRadialEnabled] = useState(true);
  const [radialItems, setRadialItems] = useState<RadialMenuItem[]>([
    { key: 'log', label: '工作日志', emoji: '📝', enabled: true, type: 'builtin' },
    { key: 'task', label: '任务管理', emoji: '📋', enabled: true, type: 'builtin' },
    { key: 'meeting', label: '会议记录', emoji: '📅', enabled: true, type: 'builtin' },
    { key: 'ai', label: 'AI 生成', emoji: '🤖', enabled: true, type: 'builtin' },
    { key: 'screenshot', label: '截图标注', emoji: '📸', enabled: true, type: 'builtin' },
  ]);
  const [touchbarItems, setTouchbarItems] = useState<TouchbarItem[]>(TOUCHBAR_DEFAULT_ITEMS);
  const [addingProgram, setAddingProgram] = useState(false);
  // 收起态悬浮球尺寸（百分比，仅径向菜单收起态）
  const [floatingScale, setFloatingScale] = useState<number>(FLOATING_SCALE_RANGE.default);

  // ── 语音播报（TTS）──
  // 音色存 voiceURI（空=自动匹配）；音量/语速/音调存百分比整数
  const [ttsVoice, setTtsVoice] = useState('');
  const [ttsVolume, setTtsVolume] = useState<number>(TTS_VOLUME_RANGE.default);
  const [ttsRate, setTtsRate] = useState<number>(TTS_RATE_RANGE.default);
  const [ttsPitch, setTtsPitch] = useState<number>(TTS_PITCH_RANGE.default);
  const [ttsVoices, setTtsVoices] = useState<SpeechSynthesisVoice[]>([]);
  const ttsSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;

  // 更新状态
  const [appVersion, setAppVersion] = useState('');
  const [updateState, setUpdateState] = useState<AppUpdateState>({
    status: 'idle',
    currentVersion: '',
  });

  // ── 窗口材质 ──
  // material = 已保存值；previewMaterial = 预览中的值（null 表示无预览）
  const [material, setMaterial] = useState<string>('');
  const [previewMaterial, setPreviewMaterial] = useState<string | null>(null);
  const materialRef = useRef(material);
  const previewMaterialRef = useRef(previewMaterial);

  // ── 全局字体 ──
  const [fontId, setFontId] = useState<string>(DEFAULT_FONT_ID);
  const [fontSize, setFontSize] = useState<FontSize>(DEFAULT_FONT_SIZE);

  // loadSettings 的兜底默认值在挂载时取一次，保证 useCallback 引用稳定
  const [defaultReportLanguage] = useState(() => (resolvedLanguage === 'zh' ? '中文' : 'English'));
  const [defaultStyle] = useState(() => t('settings.styleConcise'));

  const loadSettings = useCallback(async (): Promise<void> => {
    const l = await window.api.settings.get('report_language');
    if (l) {
      setReportLanguage(l);
    } else {
      setReportLanguage(defaultReportLanguage);
      // 默认值也要落盘：界面显示的值与生成报告时读取的值必须一致
      void window.api.settings.set('report_language', defaultReportLanguage).catch(() => {});
    }
    const s = await window.api.settings.get('report_style');
    if (s) {
      setStyle(s);
    } else {
      setStyle(defaultStyle);
      void window.api.settings.set('report_style', defaultStyle).catch(() => {});
    }
    const sp = await window.api.settings.get('system_prompt');
    if (sp) setSystemPrompt(sp);
    const rt = await window.api.settings.get('report_template');
    if (rt) setReportTemplate(rt);
    const sl = await window.api.settings.get('shortcut_quick_log');
    if (sl) setShortcutLog(sl);
    const st = await window.api.settings.get('shortcut_quick_task');
    if (st) setShortcutTask(st);
    const sm = await window.api.settings.get('search_mode');
    if (sm === 'vector' || sm === 'like') setSearchMode(sm);

    // 语音播报配置
    const tv = await window.api.settings.get('tts_voice');
    if (tv) setTtsVoice(tv);
    const volume = await readPercentSetting('tts_volume', TTS_VOLUME_RANGE);
    if (volume !== null) setTtsVolume(volume);
    const rate = await readPercentSetting('tts_rate', TTS_RATE_RANGE);
    if (rate !== null) setTtsRate(rate);
    const pitch = await readPercentSetting('tts_pitch', TTS_PITCH_RANGE);
    if (pitch !== null) setTtsPitch(pitch);
    // 系统语音列表（Chrome 下异步就绪，loadVoices 内部已处理）
    if (ttsSupported) void loadVoices().then(setTtsVoices);
  }, [defaultReportLanguage, defaultStyle, ttsSupported]);

  useEffect(() => {
    // async IIFE 包裹：仍在同一 tick 内同步发起加载，行为与直接调用一致，
    // 仅避免「effect 内同步 setState」告警
    void (async () => {
      await loadSettings();
    })();

    void window.api.app.getVersion().then(setAppVersion);
    void window.api.app.getUpdateState().then(setUpdateState);
    const unsubscribeUpdateStatus = window.api.on.updateStatus(setUpdateState);

    void window.api.app
      .getAutoLaunch()
      .then((enabled: boolean) => {
        setAutoLaunch(enabled);
        setLoadingAutoLaunch(false);
      })
      .catch(() => setLoadingAutoLaunch(false));

    void window.api.app
      .getCloseAction()
      .then(setCloseAction)
      .catch(() => {});

    void window.api.settings.get('reminder_enabled').then((value) => {
      if (value !== null) setReminderEnabled(value === '1');
    });
    void window.api.settings.get('reminder_lead').then((value) => {
      if (value !== null) setReminderLead(value);
    });
    void window.api.settings.get('daily_summary_enabled').then((value) => {
      if (value !== null) setDailySummaryEnabled(value === '1');
    });
    void window.api.settings.get('ai_fab_enabled').then((value) => {
      if (value !== null) setAiFabEnabled(value === '1');
    });
    void useCalendarSettingsStore.getState().init();

    // 加载径向菜单设置
    void window.api.settings.get('radial_enabled').then((value) => {
      if (value !== null) setRadialEnabled(value === '1');
    });
    void window.api.settings.get('radial_items').then((value) => {
      if (!value) return;
      try {
        const saved: RadialMenuItem[] = JSON.parse(value);
        const builtinDefaults: RadialMenuItem[] = [
          { key: 'log', label: '工作日志', emoji: '📝', enabled: true, type: 'builtin' },
          { key: 'task', label: '任务管理', emoji: '📋', enabled: true, type: 'builtin' },
          { key: 'meeting', label: '会议记录', emoji: '📅', enabled: true, type: 'builtin' },
          { key: 'ai', label: 'AI 生成', emoji: '🤖', enabled: true, type: 'builtin' },
          { key: 'screenshot', label: '截图标注', emoji: '📸', enabled: true, type: 'builtin' },
        ];
        const savedKeys = new Set(saved.map((item) => item.key));
        const newBuiltins = builtinDefaults.filter((item) => !savedKeys.has(item.key));
        setRadialItems([...newBuiltins, ...saved]);
      } catch {
        // 配置损坏时保留默认项
      }
    });

    void window.api.settings.get('widget_mode').then((value) => {
      if (value === 'radial' || value === 'touchbar') setWidgetMode(value);
    });
    void window.api.settings.get(FLOATING_SCALE_KEY).then((value) => {
      setFloatingScale(normalizeFloatingScale(value));
    });
    void window.api.settings.get('touchbar_items').then((value) => {
      if (!value) return;
      try {
        // media 媒体控制组已整体移除：旧配置里可能仍残留该项，加载时过滤掉
        const saved: TouchbarItem[] = (JSON.parse(value) as TouchbarItem[]).filter(
          (item) => item.key !== 'media',
        );
        const savedKeys = new Set(saved.map((item) => item.key));
        const newDefaults = TOUCHBAR_DEFAULT_ITEMS.filter((item) => !savedKeys.has(item.key));
        setTouchbarItems([...newDefaults, ...saved]);
      } catch {
        // 配置损坏时保留默认项
      }
    });

    return () => {
      unsubscribeUpdateStatus();
    };
  }, [loadSettings]);

  // ref 在 commit 后同步，cleanup 只在卸载时读取，避免闭包拿到旧值
  useEffect(() => {
    materialRef.current = material;
    previewMaterialRef.current = previewMaterial;
  }, [material, previewMaterial]);

  useEffect(() => {
    window.api?.window
      ?.getMaterial?.()
      .then(setMaterial)
      .catch(() => {});
  }, []);

  // 卸载/离开页面时若仍在预览态，恢复到已保存值
  useEffect(() => {
    return () => {
      if (previewMaterialRef.current !== null) {
        window.api?.window?.previewMaterial?.(materialRef.current)?.catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('workpulse.settings.module', activeModule);
    } catch {
      // 隐私模式下忽略持久化失败
    }
  }, [activeModule]);

  useEffect(() => {
    window.api?.settings
      ?.get?.(FONT_FAMILY_SETTING_KEY)
      .then((value) => setFontId(normalizeFontId(value)))
      .catch(() => {});
    window.api?.settings
      ?.get?.(FONT_SIZE_SETTING_KEY)
      .then((value) => setFontSize(normalizeFontSize(value)))
      .catch(() => {});
  }, []);

  // ── 报告偏好 ──
  const changeReportLanguage = async (value: string): Promise<void> => {
    setReportLanguage(value);
    await window.api.settings.set('report_language', value);
  };

  const changeReportStyle = async (value: string): Promise<void> => {
    setStyle(value);
    await window.api.settings.set('report_style', value);
  };

  const changeSystemPrompt = (value: string): void => setSystemPrompt(value);

  const blurSystemPrompt = async (): Promise<void> => {
    if (systemPrompt.trim() === getDefaultSystemPrompt(resolvedLanguage).trim()) {
      await window.api.settings.delete('system_prompt');
    } else {
      await window.api.settings.set('system_prompt', systemPrompt);
    }
  };

  const resetSystemPrompt = async (): Promise<void> => {
    setSystemPrompt(getDefaultSystemPrompt(resolvedLanguage));
    await window.api.settings.delete('system_prompt');
    toast.success(t('settings.systemPromptReset'));
  };

  const changeReportTemplate = (value: string): void => setReportTemplate(value);

  const blurReportTemplate = async (): Promise<void> => {
    if (reportTemplate.trim() === getDefaultReportTemplate(resolvedLanguage).trim()) {
      await window.api.settings.delete('report_template');
    } else {
      await window.api.settings.set('report_template', reportTemplate);
    }
  };

  const resetReportTemplate = async (): Promise<void> => {
    setReportTemplate(getDefaultReportTemplate(resolvedLanguage));
    await window.api.settings.delete('report_template');
    toast.success(t('settings.templateReset'));
  };

  // ── 快捷键与搜索 ──
  const changeShortcut = async (
    key: 'shortcut_quick_log' | 'shortcut_quick_task',
    value: string,
    setter: (value: string) => void,
  ): Promise<void> => {
    const updated = await window.api.shortcut.update(key, value);
    if (!updated) {
      toast.error(t('settings.shortcutTaken'));
      return;
    }
    setter(value);
    toast.success(t('settings.shortcutSaved'));
  };

  const changeSearchMode = async (mode: 'vector' | 'like'): Promise<void> => {
    setSearchMode(mode);
    await window.api.settings.set('search_mode', mode);
  };

  // ── 语言与外观 ──
  const changeAppLanguage = async (value: AppLanguage): Promise<void> => {
    const nextResolved: ResolvedLanguage =
      value === 'system' ? resolveSystemLanguage(navigator.language) : value;

    if (nextResolved !== resolvedLanguage) {
      // 只同步「仍是默认值」的报告偏好，用户自定义值保持不动
      const previousLanguageDefault = resolvedLanguage === 'zh' ? '中文' : 'English';
      const nextLanguageDefault = nextResolved === 'zh' ? '中文' : 'English';
      if (reportLanguage === previousLanguageDefault && reportLanguage !== nextLanguageDefault) {
        setReportLanguage(nextLanguageDefault);
        await window.api.settings.set('report_language', nextLanguageDefault);
      }

      const previousStyleDefault = translate(resolvedLanguage, 'settings.styleConcise');
      if (style === previousStyleDefault) {
        const nextStyle = translate(nextResolved, 'settings.styleConcise');
        setStyle(nextStyle);
        await window.api.settings.set('report_style', nextStyle);
      }

      const previousPrompt = getDefaultSystemPrompt(resolvedLanguage);
      if (systemPrompt.trim() === previousPrompt.trim()) {
        const nextPrompt = getDefaultSystemPrompt(nextResolved);
        setSystemPrompt(nextPrompt);
        await window.api.settings.set('system_prompt', nextPrompt);
      }

      const previousTemplate = getDefaultReportTemplate(resolvedLanguage);
      if (reportTemplate.trim() === previousTemplate.trim()) {
        const nextTemplate = getDefaultReportTemplate(nextResolved);
        setReportTemplate(nextTemplate);
        await window.api.settings.set('report_template', nextTemplate);
      }
    }

    await setAppLanguage(value);
  };

  const changeTheme = async (value: Theme, origin?: ThemeSwitchOrigin): Promise<void> => {
    await setTheme(value, origin);
    toast.success(t('settings.themeChanged'));
  };

  // 点击选项只预览不落盘，「应用」才保存
  const cancelMaterialPreview = (): void => {
    window.api?.window?.previewMaterial?.(material)?.catch(() => {});
    setPreviewMaterial(null);
  };

  const previewWindowMaterial = (value: string): void => {
    if (value === material) {
      cancelMaterialPreview();
      return;
    }
    setPreviewMaterial(value);
    window.api?.window?.previewMaterial?.(value)?.catch(() => {});
  };

  // preload 的 invoke 已 unwrap IpcResult，失败时直接 throw
  const applyMaterialPreview = async (): Promise<void> => {
    if (previewMaterial === null) return;
    try {
      await window.api.window.setMaterial(previewMaterial);
      setMaterial(previewMaterial);
      setPreviewMaterial(null);
      toast.success(t('settings.materialChanged'));
    } catch {
      toast.error(t('settings.toastMaterialFailed'));
    }
  };

  const persistFont = useCallback(
    async (key: string, value: string): Promise<void> => {
      try {
        await window.api.settings.set(key, value);
        toast.success(t('settings.fontChanged'));
      } catch {
        toast.error(t('settings.toastFontFailed'));
      }
    },
    [t, toast],
  );

  const changeFontFamily = (value: string): void => {
    setFontId(value);
    void persistFont(FONT_FAMILY_SETTING_KEY, value);
  };

  const changeFontSize = (value: FontSize): void => {
    setFontSize(value);
    void persistFont(FONT_SIZE_SETTING_KEY, String(value));
  };

  // ── 启动与行为 ──
  const toggleAutoLaunch = async (): Promise<void> => {
    const next = !autoLaunch;
    setAutoLaunch(next);
    try {
      await window.api.app.setAutoLaunch(next);
      toast.success(next ? t('settings.toastAutoLaunchOn') : t('settings.toastAutoLaunchOff'));
    } catch (error) {
      setAutoLaunch(!next);
      toast.error(t('settings.toastOperationFailed'));
      console.error('切换开机自启失败：', error);
    }
  };

  const changeCloseAction = async (action: string): Promise<void> => {
    const previous = closeAction;
    setCloseAction(action);
    try {
      await window.api.app.setCloseAction(action);
      toast.success(
        action === 'quit' ? t('settings.toastCloseQuit') : t('settings.toastCloseMinimize'),
      );
    } catch (error) {
      setCloseAction(previous);
      toast.error(t('settings.toastOperationFailed'));
      console.error('修改关闭行为失败：', error);
    }
  };

  const toggleReminder = async (): Promise<void> => {
    const next = !reminderEnabled;
    setReminderEnabled(next);
    try {
      await window.api.settings.set('reminder_enabled', next ? '1' : '0');
      toast.success(next ? t('settings.toastReminderOn') : t('settings.toastReminderOff'));
    } catch (error) {
      setReminderEnabled(!next);
      toast.error(t('settings.toastOperationFailed'));
      console.error('切换提醒开关失败：', error);
    }
  };

  const changeReminderLead = async (value: string): Promise<void> => {
    const previous = reminderLead;
    setReminderLead(value);
    try {
      await window.api.settings.set('reminder_lead', value);
    } catch (error) {
      setReminderLead(previous);
      toast.error(t('settings.toastOperationFailed'));
      console.error('修改提醒提前量失败：', error);
    }
  };

  const toggleDailySummary = async (): Promise<void> => {
    const next = !dailySummaryEnabled;
    setDailySummaryEnabled(next);
    try {
      await window.api.settings.set('daily_summary_enabled', next ? '1' : '0');
      toast.success(next ? t('settings.toastDailySummaryOn') : t('settings.toastDailySummaryOff'));
    } catch (error) {
      setDailySummaryEnabled(!next);
      toast.error(t('settings.toastOperationFailed'));
      console.error('切换每日总结失败：', error);
    }
  };

  const toggleAiFab = async (): Promise<void> => {
    const next = !aiFabEnabled;
    setAiFabEnabled(next);
    try {
      await window.api.settings.set('ai_fab_enabled', next ? '1' : '0');
      // 广播给已挂载的悬浮按钮，免重启即时生效
      window.dispatchEvent(new CustomEvent(AI_FAB_VISIBILITY_EVENT, { detail: next }));
      toast.success(next ? t('settings.toastAiFabOn') : t('settings.toastAiFabOff'));
    } catch (error) {
      setAiFabEnabled(!next);
      toast.error(t('settings.toastOperationFailed'));
      console.error('切换 AI 悬浮按钮失败：', error);
    }
  };

  const toggleCalendarLogByTag = async (): Promise<void> => {
    await useCalendarSettingsStore.getState().setLogGroupByTag(!calendarLogByTag);
  };

  // ── 悬浮窗 ──
  const changeWidgetMode = async (mode: 'radial' | 'touchbar'): Promise<void> => {
    setWidgetMode(mode);
    try {
      // 先持久化，保证主进程下次读取 widget_mode 时生效
      await window.api.settings.set('widget_mode', mode);
      // 再通知主进程即时切换并广播
      await window.api.touchbar?.setMode?.(mode);
    } catch (error) {
      console.error('切换挂件模式失败：', error);
    }
  };

  const toggleRadialEnabled = async (enabled: boolean): Promise<void> => {
    setRadialEnabled(enabled);
    try {
      // radial:set-enabled 已持久化设置
      await window.api.radial?.setEnabled?.(enabled);
    } catch {
      setRadialEnabled(!enabled);
    }
  };

  const saveRadialItems = async (items: RadialMenuItem[]): Promise<void> => {
    try {
      await window.api.settings.set('radial_items', JSON.stringify(items));
      setRadialItems(items);
      await window.api.radial?.setConfig?.(items);
    } catch (error) {
      console.error('保存径向菜单项失败：', error);
    }
  };

  const saveTouchbarItems = async (items: TouchbarItem[]): Promise<void> => {
    try {
      await window.api.settings.set('touchbar_items', JSON.stringify(items));
      setTouchbarItems(items);
      await window.api.touchbar?.setConfig?.(items);
    } catch (error) {
      console.error('保存触控栏项目失败：', error);
    }
  };

  const addProgram = async (): Promise<void> => {
    if (!window.api.radial?.pickProgram) return;
    setAddingProgram(true);
    try {
      const result = await window.api.radial.pickProgram();
      if (!result) return;

      let icon: string | undefined;
      if (window.api.radial?.getFileIcon) {
        icon = (await window.api.radial.getFileIcon(result.path)) ?? undefined;
      }

      const newItem: RadialMenuItem = {
        key: `program_${Date.now()}`,
        label: result.name,
        icon,
        enabled: true,
        type: 'program',
        programPath: result.path,
      };
      await saveRadialItems([...radialItems, newItem]);
    } finally {
      setAddingProgram(false);
    }
  };

  const removeProgram = (key: string): void => {
    void saveRadialItems(radialItems.filter((item) => item.key !== key));
  };

  const changeFloatingScale = async (value: number): Promise<void> => {
    const next = normalizeFloatingScale(String(value));
    setFloatingScale(next);
    await window.api.settings.set(FLOATING_SCALE_KEY, String(next));
  };

  // ── 语音播报 ──
  const changeTtsVoice = async (value: string): Promise<void> => {
    setTtsVoice(value);
    await window.api.settings.set('tts_voice', value);
  };

  const changeTtsRange = async (
    key: 'tts_volume' | 'tts_rate' | 'tts_pitch',
    setter: (value: number) => void,
    value: number,
  ): Promise<void> => {
    setter(value);
    await window.api.settings.set(key, String(value));
  };

  // 试听：用当前表单值（含未保存调整）朗读示例文本
  const previewTts = (): void => {
    if (!ttsSupported) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(t('settings.ttsPreviewText'));
    utterance.lang = resolvedLanguage === 'zh' ? 'zh-CN' : 'en-US';
    if (ttsVoice) {
      const chosen = ttsVoices.find((voice) => voice.voiceURI === ttsVoice);
      if (chosen) utterance.voice = chosen;
    }
    utterance.volume = ttsVolume / 100;
    utterance.rate = ttsRate / 100;
    utterance.pitch = ttsPitch / 100;
    synth.speak(utterance);
  };

  // ── 更新与关于 ──
  const checkUpdates = async (): Promise<void> => {
    const state = await window.api.app.checkForUpdates();
    setUpdateState(state);

    if (state.status === 'not_available') {
      toast.success(t('settings.updateNotAvailable'));
    } else if (state.status === 'error') {
      toast.error(t('settings.updateError', { message: state.error || '' }));
    }
  };

  const installUpdate = async (): Promise<void> => {
    await window.api.app.installUpdate();
  };

  const openBackupDir = async (): Promise<void> => {
    await window.api.app.openBackupDir();
  };

  const getUpdateMessage = (): string => {
    switch (updateState.status) {
      case 'checking':
        return t('settings.checkingUpdates');
      case 'available':
        return updateState.downloadUrl
          ? t('settings.updateAvailableManual', { version: updateState.version || '' })
          : t('settings.updateAvailable', { version: updateState.version || '' });
      case 'downloading':
        return t('settings.updateDownloading', { progress: updateState.progress ?? 0 });
      case 'downloaded':
        return t('settings.updateDownloaded');
      case 'not_available':
        return t('settings.updateNotAvailable');
      case 'error':
        return t('settings.updateCheckFailed');
      case 'idle':
      default:
        return t('settings.updateIdle');
    }
  };

  const controller: SettingsController = {
    t,
    appLanguage,
    resolvedLanguage,
    modifierLabel,
    reportLanguage,
    style,
    systemPrompt,
    reportTemplate,
    changeReportLanguage,
    changeReportStyle,
    changeSystemPrompt,
    blurSystemPrompt,
    resetSystemPrompt,
    changeReportTemplate,
    blurReportTemplate,
    resetReportTemplate,
    shortcutLog,
    shortcutTask,
    changeShortcut,
    setShortcutLog,
    setShortcutTask,
    searchMode,
    changeSearchMode,
    theme,
    accent,
    material,
    previewMaterial,
    fontId,
    fontSize,
    changeAppLanguage,
    changeTheme,
    changeAccent: async (value: Accent) => setAccent(value),
    previewWindowMaterial,
    cancelMaterialPreview,
    applyMaterialPreview,
    changeFontFamily,
    changeFontSize,
    autoLaunch,
    loadingAutoLaunch,
    closeAction,
    reminderEnabled,
    reminderLead,
    dailySummaryEnabled,
    calendarLogByTag,
    aiFabEnabled,
    toggleAutoLaunch,
    changeCloseAction,
    toggleReminder,
    changeReminderLead,
    toggleDailySummary,
    toggleCalendarLogByTag,
    toggleAiFab,
    widgetMode,
    radialEnabled,
    radialItems,
    touchbarItems,
    addingProgram,
    floatingScale,
    changeWidgetMode,
    toggleRadialEnabled,
    saveRadialItems,
    saveTouchbarItems,
    addProgram,
    removeProgram,
    changeFloatingScale,
    ttsSupported,
    ttsVoice,
    ttsVolume,
    ttsRate,
    ttsPitch,
    ttsVoices,
    changeTtsVoice,
    changeTtsRange,
    setTtsVolume,
    setTtsRate,
    setTtsPitch,
    previewTts,
    currentVersion: appVersion || updateState.currentVersion || '-',
    updateState,
    isCheckingUpdate: updateState.status === 'checking' || updateState.status === 'downloading',
    updateMessage: getUpdateMessage(),
    checkUpdates,
    installUpdate,
    openBackupDir,
  };

  const renderModule = (): ReactNode => {
    switch (activeModule) {
      case 'appearance':
        return <AppearanceModule c={controller} />;
      case 'glisse':
        return <GlisseModule c={controller} />;
      case 'startup':
        return <StartupModule c={controller} />;
      case 'report':
        return <ReportModule c={controller} />;
      case 'tts':
        return <TtsModule c={controller} />;
      case 'search':
        return <SearchModule c={controller} />;
      case 'shortcuts':
        return <ShortcutsModule c={controller} />;
      case 'widget':
        return <WidgetModule c={controller} />;
      case 'updates':
        return <UpdatesModule c={controller} />;
      case 'about':
        return <AboutModule c={controller} />;
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-transparent">
      <main className="flex-1 min-h-0 overflow-hidden">
        <div className="h-full px-6 py-4">
          <div className="flex h-full min-h-0 flex-col gap-4 lg:flex-row lg:gap-5">
            <aside className="shrink-0 lg:w-52">
              <div className="surface-card flex h-full min-h-0 flex-col p-2">
                <p className="hidden px-2 py-2 text-caption font-semibold uppercase tracking-wider text-text-tertiary lg:block">
                  {t('settings.title')}
                </p>
                <nav
                  ref={setNavScrollNode}
                  aria-label={t('settings.settingsNavAria')}
                  className="flex gap-1 overflow-x-auto lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto"
                >
                  {SETTINGS_NAV.map((group) => (
                    <div key={group.id} className="lg:mb-2">
                      <p className="hidden px-2 py-1 text-caption font-semibold uppercase tracking-wider text-text-tertiary lg:block">
                        {t(group.labelKey)}
                      </p>
                      <SidebarMenu className="flex gap-0.5 lg:flex-col">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = item.id === activeModule;
                          return (
                            <SidebarMenuItem key={item.id}>
                              <SidebarMenuButton
                                type="button"
                                isActive={active}
                                onClick={() => setActiveModule(item.id)}
                                className={`flex items-center gap-2 px-2.5! py-2! min-h-[var(--lg-control-size)]! rounded-[var(--radius-md)]! text-body! whitespace-nowrap transition-colors! ${
                                  active
                                    ? 'bg-[var(--color-blue-50)]! text-[var(--color-blue-700)]! dark:bg-[var(--color-blue-900)]/30! dark:text-[var(--color-blue-300)]! font-medium!'
                                    : 'text-text-tertiary! dark:text-text-tertiary! font-normal! hover:bg-zinc-500/[0.06]! dark:hover:bg-zinc-100/[0.04]!'
                                }`}
                              >
                                <Icon className="w-4! h-4! shrink-0 text-inherit!" />
                                {t(item.labelKey)}
                              </SidebarMenuButton>
                            </SidebarMenuItem>
                          );
                        })}
                      </SidebarMenu>
                    </div>
                  ))}
                </nav>
              </div>
            </aside>

            <div className="min-h-0 flex-1 overflow-hidden rounded-md">
              <div ref={setContentScrollNode} className="h-full overflow-y-auto pr-1">
                {renderModule()}
              </div>
            </div>
          </div>
        </div>
        <ScrollToTopButton scrollRef={contentScrollRef} />
      </main>
    </div>
  );
}

export default SettingsPage;
