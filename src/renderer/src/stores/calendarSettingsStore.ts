import { create } from 'zustand';
import { CALENDAR_LOG_GROUP_BY_TAG_KEY } from '../../../shared/calendar-settings';

interface CalendarSettingsStore {
  logGroupByTag: boolean;
  loaded: boolean;
  init: () => Promise<void>;
  setLogGroupByTag: (value: boolean) => Promise<void>;
}

/**
 * 设置页与日程页共享同一份开关状态：
 * 设置页切换后日程页立即更新，无需重新进入页面。
 */
export const useCalendarSettingsStore = create<CalendarSettingsStore>()((set, get) => ({
  logGroupByTag: false,
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    try {
      const saved = await window.api.settings.get(CALENDAR_LOG_GROUP_BY_TAG_KEY);
      set({ logGroupByTag: saved === '1', loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  setLogGroupByTag: async (value) => {
    set({ logGroupByTag: value });
    try {
      await window.api.settings.set(CALENDAR_LOG_GROUP_BY_TAG_KEY, value ? '1' : '0');
    } catch {
      set({ logGroupByTag: !value });
    }
  },
}));
