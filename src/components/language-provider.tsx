"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { Languages } from "lucide-react";
import {
  DEFAULT_LOCALE,
  LOCALE_KEY,
  getMessages,
  readStoredLocale,
  resolveLocaleTransitionOrigin,
  toHtmlLang,
  writeStoredLocale,
  type Locale,
  type LocaleTransitionOrigin,
  type Messages,
} from "@/lib/i18n";

const CURTAIN_DURATION_MS = 680;
const FALLBACK_SWAP_MS = 210;

type CurtainState = {
  id: number;
  target: Locale;
  x: number;
  y: number;
};

type LanguageContextValue = {
  locale: Locale;
  t: Messages;
  isTransitioning: boolean;
  setLocale: (next: Locale, origin?: Partial<LocaleTransitionOrigin>) => void;
  toggleLocale: (origin?: Partial<LocaleTransitionOrigin>) => void;
};

const LanguageContext = createContext<LanguageContextValue>({
  locale: DEFAULT_LOCALE,
  t: getMessages(DEFAULT_LOCALE),
  isTransitioning: false,
  setLocale: () => {},
  toggleLocale: () => {},
});

function LocaleCurtain({ curtain }: { curtain: CurtainState }) {
  const targetMessages = getMessages(curtain.target);
  const style = {
    "--locale-x": `${curtain.x}px`,
    "--locale-y": `${curtain.y}px`,
    viewTransitionName: "locale-curtain",
  } as CSSProperties;

  return (
    <div
      key={curtain.id}
      aria-hidden="true"
      style={style}
      className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center overflow-hidden select-none"
    >
      <div className="locale-curtain-veil absolute inset-0 backdrop-blur-[5px]" />
      <div className="locale-curtain-seal relative flex flex-col items-center justify-center px-6 text-center">
        <span className="locale-curtain-glyph pointer-events-none absolute font-serif text-[clamp(7.5rem,20vw,12rem)] leading-none font-semibold text-primary/[0.12] group-data-[theme=dimo-dark]/theme:text-primary/[0.16]">
          {targetMessages.nav.localeGlyph}
        </span>
        <span className="relative text-xs tracking-[0.32em] text-primary/85">
          {targetMessages.nav.localePair}
        </span>
        <span className="relative mt-2.5 font-serif text-[clamp(1.75rem,3.6vw,2.5rem)] leading-tight font-semibold tracking-[0.18em] text-base-content">
          {targetMessages.nav.localeName}
        </span>
        <span className="relative mt-2.5 h-px w-12 bg-primary/35" />
        <span className="relative mt-2.5 text-[13px] tracking-[0.08em] text-muted">
          {targetMessages.nav.localeNotice}
        </span>
      </div>
    </div>
  );
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  // 首帧保持 DEFAULT_LOCALE ("zh") 以确保与 Next.js SSR 预渲染输出完全一致，零 Hydration Mismatch
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [curtain, setCurtain] = useState<CurtainState | null>(null);

  const localeRef = useRef<Locale>(DEFAULT_LOCALE);
  const inFlightRef = useRef(false);
  const seqRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const applyLocale = useCallback((next: Locale, persist: boolean) => {
    localeRef.current = next;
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
    return () => {
      window.removeEventListener("storage", onStorage);
      clearTimers();
      if (typeof document !== "undefined" && document.documentElement.dataset.transition === "locale") {
        delete document.documentElement.dataset.transition;
      }
    };
  }, [applyLocale, clearTimers]);

  const runLocaleTransition = useCallback(
    (next: Locale, rawOrigin?: Partial<LocaleTransitionOrigin>) => {
      if (typeof window === "undefined" || typeof document === "undefined") {
        applyLocale(next, true);
        return;
      }
      if (next === localeRef.current) return;
      const root = document.documentElement;
      if (inFlightRef.current || root.dataset.transition) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        applyLocale(next, true);
        return;
      }

      const { x, y } = resolveLocaleTransitionOrigin(rawOrigin, {
        width: window.innerWidth,
        height: window.innerHeight,
      });

      clearTimers();
      inFlightRef.current = true;
      setIsTransitioning(true);
      root.dataset.transition = "locale";
      const startedAt = Date.now();
      const id = ++seqRef.current;
      const nextCurtain: CurtainState = { id, target: next, x, y };

      const finish = () => {
        const elapsed = Date.now() - startedAt;
        const remaining = Math.max(0, CURTAIN_DURATION_MS - elapsed);
        const timerId = window.setTimeout(() => {
          setCurtain((curr) => (curr?.id === id ? null : curr));
          if (root.dataset.transition === "locale") {
            delete root.dataset.transition;
          }
          inFlightRef.current = false;
          setIsTransitioning(false);
        }, remaining);
        timersRef.current.push(timerId);
      };

      if (typeof document.startViewTransition === "function") {
        try {
          const transition = document.startViewTransition(() => {
            flushSync(() => {
              applyLocale(next, true);
              setCurtain(nextCurtain);
            });
          });
          void transition.finished.catch(() => {}).finally(finish);
          return;
        } catch {
          applyLocale(next, true);
          setCurtain(nextCurtain);
          finish();
          return;
        }
      }

      // 不支持 View Transitions API 的浏览器：先展开全屏水墨轻纱，在峰值遮罩瞬间无痕换词
      setCurtain(nextCurtain);
      const swapTimer = window.setTimeout(() => {
        applyLocale(next, true);
      }, FALLBACK_SWAP_MS);
      timersRef.current.push(swapTimer);
      finish();
    },
    [applyLocale, clearTimers],
  );

  const setLocale = useCallback(
    (next: Locale, origin?: Partial<LocaleTransitionOrigin>) => {
      runLocaleTransition(next, origin);
    },
    [runLocaleTransition],
  );

  const toggleLocale = useCallback(
    (origin?: Partial<LocaleTransitionOrigin>) => {
      const next: Locale = localeRef.current === "zh" ? "ja" : "zh";
      runLocaleTransition(next, origin);
    },
    [runLocaleTransition],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      t: getMessages(locale),
      isTransitioning,
      setLocale,
      toggleLocale,
    }),
    [locale, isTransitioning, setLocale, toggleLocale],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
      {curtain ? <LocaleCurtain curtain={curtain} /> : null}
    </LanguageContext.Provider>
  );
}

export function useI18n(): LanguageContextValue {
  return useContext(LanguageContext);
}

/**
 * 位于主题切换按钮旁的双语滑块胶囊控件。
 * 内置滑动墨青底衬指示器，点击时以按钮坐标为圆心触发全屏宣纸水墨化墨切换动画。
 */
export function LanguageToggle() {
  const { locale, t, isTransitioning, toggleLocale } = useI18n();
  const isJa = locale === "ja";
  const label = isJa ? t.nav.switchToZh : t.nav.switchToJa;

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.detail === 0 ? rect.left + rect.width / 2 : event.clientX;
    const y = event.detail === 0 ? rect.top + rect.height / 2 : event.clientY;
    toggleLocale({ x, y });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={label}
      title={label}
      disabled={isTransitioning}
      className="group/lang relative inline-flex h-9 min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-base-300/75 bg-base-100/60 pr-1 pl-2.5 text-base-content backdrop-blur-sm transition-[border-color,background-color,box-shadow,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-primary/45 hover:bg-white/80 disabled:cursor-default disabled:opacity-90 group-data-[theme=dimo-dark]/theme:bg-base-200/60 group-data-[theme=dimo-dark]/theme:hover:bg-base-100/75"
    >
      <Languages
        size={14}
        aria-hidden="true"
        className={`shrink-0 text-muted transition-[transform,color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/lang:text-primary ${
          isJa ? "rotate-12 text-primary" : "rotate-0"
        }`}
      />
      <span
        aria-hidden="true"
        className="relative grid h-7 w-[52px] grid-cols-2 items-center rounded-full bg-base-200/75 p-0.5 group-data-[theme=dimo-dark]/theme:bg-base-300/55"
      >
        <span
          className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-primary shadow-[0_2px_8px_color-mix(in_srgb,var(--color-primary)_35%,transparent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isJa ? "translate-x-full" : "translate-x-0"
          }`}
        />
        <span
          className={`relative z-10 text-center font-serif text-[12px] leading-none transition-colors duration-300 ${
            !isJa ? "font-semibold text-primary-content" : "text-muted"
          }`}
        >
          中
        </span>
        <span
          className={`relative z-10 text-center font-serif text-[12px] leading-none transition-colors duration-300 ${
            isJa ? "font-semibold text-primary-content" : "text-muted"
          }`}
        >
          日
        </span>
      </span>
    </button>
  );
}
