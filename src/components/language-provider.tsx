"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Languages } from "lucide-react";
import {
  DEFAULT_LOCALE,
  LOCALE_KEY,
  getMessages,
  readStoredLocale,
  toHtmlLang,
  writeStoredLocale,
  type Locale,
  type Messages,
} from "@/lib/i18n";

type LanguageContextValue = {
  locale: Locale;
  t: Messages;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
};

const LanguageContext = createContext<LanguageContextValue>({
  locale: DEFAULT_LOCALE,
  t: getMessages(DEFAULT_LOCALE),
  setLocale: () => {},
  toggleLocale: () => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  // 首帧保持 DEFAULT_LOCALE ("zh") 以确保与 Next.js SSR 预渲染输出完全一致，零 Hydration Mismatch
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  const applyLocale = useCallback((next: Locale, persist: boolean) => {
    setLocaleState(next);
    if (typeof document !== "undefined") {
      document.documentElement.lang = toHtmlLang(next);
      document.documentElement.dataset.locale = next;
    }
    if (persist) {
      writeStoredLocale(next);
    }
  }, []);

  useEffect(() => {
    applyLocale(readStoredLocale(), false);

    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCALE_KEY || event.key === null) {
        applyLocale(readStoredLocale(), false);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [applyLocale]);

  const setLocale = useCallback(
    (next: Locale) => {
      applyLocale(next, true);
    },
    [applyLocale],
  );

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === "zh" ? "ja" : "zh";
      if (typeof document !== "undefined") {
        document.documentElement.lang = toHtmlLang(next);
        document.documentElement.dataset.locale = next;
      }
      writeStoredLocale(next);
      return next;
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      t: getMessages(locale),
      setLocale,
      toggleLocale,
    }),
    [locale, setLocale, toggleLocale],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n(): LanguageContextValue {
  return useContext(LanguageContext);
}

/**
 * 位于主题切换按钮旁的中日语言切换按钮。
 * 展示紧凑直观的「中 / 日」高亮指示，兼容桌面端与移动端悬浮导航胶囊。
 */
export function LanguageToggle() {
  const { locale, t, toggleLocale } = useI18n();
  const isJa = locale === "ja";
  const label = isJa ? t.nav.switchToZh : t.nav.switchToJa;

  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={label}
      title={label}
      className="btn btn-ghost btn-sm h-9 min-h-9 shrink-0 gap-1 rounded-full px-2.5 font-normal text-base-content transition-all duration-300 ease-out hover:bg-white/50 hover:text-primary group-data-[theme=dimo-dark]/theme:hover:bg-base-100/50"
    >
      <Languages size={15} className="opacity-75" aria-hidden="true" />
      <span className="inline-flex items-center gap-0.5 font-mono text-xs tracking-tight">
        <span className={!isJa ? "font-semibold text-primary" : "text-muted"}>中</span>
        <span className="text-muted/50" aria-hidden="true">/</span>
        <span className={isJa ? "font-semibold text-primary" : "text-muted"}>日</span>
      </span>
    </button>
  );
}
