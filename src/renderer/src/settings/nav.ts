import {
  Droplets,
  FileText,
  Info,
  Keyboard,
  Palette,
  PanelBottom,
  Power,
  RefreshCw,
  Search,
  Volume2,
  type LucideIcon,
} from 'lucide-react';
import type { TranslationKey } from '../lib/i18n';
import type { SettingsModuleId } from './types';

export interface SettingsNavItem {
  id: SettingsModuleId;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  icon: LucideIcon;
}

export interface SettingsNavGroup {
  id: string;
  labelKey: TranslationKey;
  items: SettingsNavItem[];
}

/** 设置模块的分组导航：顺序即展示顺序 */
export const SETTINGS_NAV: SettingsNavGroup[] = [
  {
    id: 'general',
    labelKey: 'settings.groupGeneral',
    items: [
      {
        id: 'appearance',
        labelKey: 'settings.navAppearance',
        descriptionKey: 'settings.descAppearance',
        icon: Palette,
      },
      {
        id: 'glisse',
        labelKey: 'settings.navGlisse',
        descriptionKey: 'settings.descGlisse',
        icon: Droplets,
      },
      {
        id: 'startup',
        labelKey: 'settings.navStartup',
        descriptionKey: 'settings.descStartup',
        icon: Power,
      },
    ],
  },
  {
    id: 'assistant',
    labelKey: 'settings.groupAssistant',
    items: [
      {
        id: 'report',
        labelKey: 'settings.navReport',
        descriptionKey: 'settings.descReport',
        icon: FileText,
      },
      {
        id: 'tts',
        labelKey: 'settings.navTts',
        descriptionKey: 'settings.descTts',
        icon: Volume2,
      },
      {
        id: 'search',
        labelKey: 'settings.navSearch',
        descriptionKey: 'settings.descSearch',
        icon: Search,
      },
    ],
  },
  {
    id: 'interaction',
    labelKey: 'settings.groupInteraction',
    items: [
      {
        id: 'shortcuts',
        labelKey: 'settings.shortcuts',
        descriptionKey: 'settings.descShortcuts',
        icon: Keyboard,
      },
      {
        id: 'widget',
        labelKey: 'settings.navWidget',
        descriptionKey: 'settings.descWidget',
        icon: PanelBottom,
      },
    ],
  },
  {
    id: 'support',
    labelKey: 'settings.groupSupport',
    items: [
      {
        id: 'updates',
        labelKey: 'settings.navUpdates',
        descriptionKey: 'settings.descUpdates',
        icon: RefreshCw,
      },
      {
        id: 'about',
        labelKey: 'settings.navAbout',
        descriptionKey: 'settings.descAbout',
        icon: Info,
      },
    ],
  },
];

export const ALL_NAV_ITEMS: SettingsNavItem[] = SETTINGS_NAV.flatMap((group) => group.items);
