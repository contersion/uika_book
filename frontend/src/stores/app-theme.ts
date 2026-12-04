import { defineStore } from "pinia";

export type AppThemeMode = "light" | "dark";

const APP_THEME_STORAGE_KEY = "uika_book.app-theme";
const LEGACY_READER_PREFERENCES_KEY = "uika_book.preferences";
const APP_THEME_CLASS_PREFIX = "app-theme--";

function normalizeTheme(value: unknown): AppThemeMode {
  return value === "dark" ? "dark" : "light";
}

function readThemeFromStorage(): {
  theme: AppThemeMode;
  hasStoredPreference: boolean;
} {
  if (typeof window === "undefined") {
    return {
      theme: "light",
      hasStoredPreference: false,
    };
  }

  try {
    const storedTheme = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
    if (storedTheme) {
      return {
        theme: normalizeTheme(storedTheme),
        hasStoredPreference: true,
      };
    }

    const legacyReaderPreferences = window.localStorage.getItem(LEGACY_READER_PREFERENCES_KEY);
    if (!legacyReaderPreferences) {
      return {
        theme: "light",
        hasStoredPreference: false,
      };
    }

    const parsed = JSON.parse(legacyReaderPreferences) as {
      theme?: AppThemeMode;
    };

    return {
      theme: normalizeTheme(parsed.theme),
      hasStoredPreference: false,
    };
  } catch {
    return {
      theme: "light",
      hasStoredPreference: false,
    };
  }
}

function persistTheme(theme: AppThemeMode) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(APP_THEME_STORAGE_KEY, theme);
}

function applyThemeToDocument(theme: AppThemeMode) {
  if (typeof document === "undefined") {
    return;
  }

  const nextThemeClass = `${APP_THEME_CLASS_PREFIX}${theme}`;
  document.body.classList.remove(`${APP_THEME_CLASS_PREFIX}light`, `${APP_THEME_CLASS_PREFIX}dark`);
  document.body.classList.add(nextThemeClass);
  document.documentElement.style.colorScheme = theme;
  // 与 index.html 首帧内联脚本共用：html[data-theme] 决定根背景色（安全区域/过度滚动区域）。
  document.documentElement.setAttribute("data-theme", theme);

  // 动态更新 theme-color meta，使 PWA 状态栏/导航栏颜色与当前主题匹配
  // 避免暗色模式下系统 UI 显示浅色产生白线/色边
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      "content",
      theme === "dark" ? "#0D0B14" : "#F8F6FF",
    );
  }
}

interface AppThemeState {
  theme: AppThemeMode;
  initialized: boolean;
  hasStoredPreference: boolean;
}

export const useAppThemeStore = defineStore("app-theme", {
  state: (): AppThemeState => ({
    theme: "light",
    initialized: false,
    hasStoredPreference: false,
  }),
  actions: {
    initialize() {
      const { theme, hasStoredPreference } = readThemeFromStorage();
      this.theme = theme;
      this.initialized = true;
      this.hasStoredPreference = hasStoredPreference;
      applyThemeToDocument(theme);
    },
    setTheme(theme: AppThemeMode, markAsStoredPreference = true) {
      const normalizedTheme = normalizeTheme(theme);
      this.theme = normalizedTheme;

      if (markAsStoredPreference) {
        this.hasStoredPreference = true;
        persistTheme(normalizedTheme);
      }

      applyThemeToDocument(normalizedTheme);
    },
    toggleTheme() {
      this.setTheme(this.theme === "dark" ? "light" : "dark");
    },
  },
});
