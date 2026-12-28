"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
  type FormEvent,
} from "react";
import Link from "next/link";
import { HomeHero } from "./home-hero";
import { ThemeToggle } from "./theme-toggle";
import { LanguageToggle, useI18n } from "./language-provider";
import {
  BookOpen,
  Archive,
  CloudSun,
  UserRound,
  Settings2,
  LogOut,
  Search,
  Folder,
  CalendarDays,
  Plus,
  Pencil,
  Trash2,
  MessageCircle,
  Send,
  Save,
  ArrowUp,
  ArrowLeft,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryState, useQueryStates } from "nuqs";
import {
  articleListParsers,
  commentPageParser,
  normalizePageNumber,
  safeRedirectTarget,
} from "@/lib/search-params";
import { formatLocaleDate } from "@/lib/i18n";
import { Markdown } from "./markdown-renderer";
import { MarkdownComposer } from "./markdown-composer";

type User = {
  id: string;
  username: string;
  email: string;
  role: "user" | "admin";
};
type Session = {
  user: User | null;
  csrf: string;
  sessionState?: "new" | "resumed" | "unrecognized" | "https-required";
};
type Article = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  createdAt: string;
  version: number;
};
type Comment = {
  id: string;
  userId: string;
  username: string;
  content: string;
  createdAt: string;
};

const navLinkClass =
  "btn btn-ghost btn-sm h-9 min-h-9 gap-1.5 px-1.5 font-normal text-muted transition-all duration-300 ease-out hover:bg-white/50 hover:text-primary group-data-[theme=dimo-dark]/theme:hover:bg-base-100/50 md:px-3 [&_svg]:opacity-75";
const fieldLabelClass = "block text-sm";
const textInputClass =
  "input mt-[7px] h-[46px] w-full text-[15px] transition-[border-color,box-shadow,background-color] duration-300 ease-out hover:border-primary/40";
const metaRowClass =
  "flex flex-wrap items-center gap-3 text-[13px] text-muted md:gap-4";
const panelCardClass =
  "card rounded-[18px] border border-base-300 bg-base-100 p-9 shadow-none";
const headerClass =
  "group/header sticky top-0 z-50 h-[114px] bg-white/50 backdrop-blur-md backdrop-saturate-150 border-b border-base-300/60 group-data-[theme=dimo-dark]/theme:bg-base-200/55 transition-[background-color,border-color,backdrop-filter] duration-300 ease-out data-[scrolled]:pointer-events-none data-[scrolled]:border-transparent data-[scrolled]:bg-transparent data-[scrolled]:backdrop-blur-none max-md:h-[148px] max-[360px]:h-[184px]";
const headerShellClass = [
  "navbar relative mx-auto w-full max-w-[1120px] min-h-[84px] flex-wrap justify-between gap-4 rounded-none border border-transparent bg-transparent p-[22px] md:min-h-[100px] md:gap-6 md:px-8 md:py-7",
  "transition-[width,max-width,transform,padding,border-radius,background-color,border-color,box-shadow,backdrop-filter] duration-300 ease-out",
  "group-data-[scrolled]/header:w-[calc(100%-32px)] group-data-[scrolled]/header:max-w-[1000px] group-data-[scrolled]/header:min-h-[70px] group-data-[scrolled]/header:gap-3 group-data-[scrolled]/header:rounded-[22px]",
  "group-data-[scrolled]/header:border-base-300/80 group-data-[scrolled]/header:bg-white/55 group-data-[theme=dimo-dark]/theme:group-data-[scrolled]/header:bg-base-200/65 group-data-[scrolled]/header:shadow-[0_16px_45px_#203b301c] group-data-[scrolled]/header:backdrop-blur-xl group-data-[scrolled]/header:backdrop-saturate-150",
  "group-data-[scrolled]/header:px-5 group-data-[scrolled]/header:py-[11px] group-data-[scrolled]/header:translate-y-[10px] group-data-[scrolled]/header:pointer-events-auto",
  "max-md:group-data-[scrolled]/header:w-[calc(100%-20px)] max-md:group-data-[scrolled]/header:min-h-0 max-md:group-data-[scrolled]/header:gap-[5px] max-md:group-data-[scrolled]/header:rounded-[18px]",
  "max-md:group-data-[scrolled]/header:px-[14px] max-md:group-data-[scrolled]/header:py-2 max-md:group-data-[scrolled]/header:translate-y-2",
].join(" ");

async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  csrf?: string,
): Promise<T> {
  const r = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => {
    throw new Error(`服务响应异常（HTTP ${r.status}）`);
  });
  if (path === "/auth/session" && r.ok && !data?.csrf)
    throw new Error("未能获取登录会话，请重新连接。");
  if (!r.ok)
    throw new Error(data.details?.join("；") || data.message || "请求失败");
  return data;
}

const Context = createContext<{
  session: Session;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  setSession: (s: Session) => void;
}>({
  session: { user: null, csrf: "" },
  loading: true,
  error: "",
  refresh: async () => {},
  setSession: () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ user: null, csrf: "" }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  // 首次访问还没有 Cookie。并发初始化可能创建两条会话，令牌和 Cookie 会错配。
  const pendingSession = useRef<Promise<Session> | null>(null);
  async function refresh() {
    try {
      pendingSession.current ??= api<Session>("/auth/session");
      setSession(await pendingSession.current);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      pendingSession.current = null;
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <Context.Provider value={{ session, loading, error, refresh, setSession }}>
      {children}
    </Context.Provider>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return message ? (
    <p
      className="alert alert-error pointer-events-auto my-[18px] block text-sm shadow-none"
      role="alert"
    >
      {message}
    </p>
  ) : null;
}

export function Header() {
  const { session, loading, refresh, setSession } = useContext(Context);
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setError("");
    try {
      // 同一站点的标签页共享 Cookie，但页面保存的令牌可能已经过期。
      const current = await api<Session>("/auth/session");
      if (current.user?.id !== session.user?.id) {
        setSession(current);
        // 其他标签页已退出，或者切换了账号。不要误退新账号。
        if (current.user) setError(t.nav.accountChanged);
        return;
      }
      await api("/auth/logout", "POST", undefined, current.csrf);
      // 已收到 204。即使获取匿名令牌失败，也不再显示旧账号。
      setSession({ user: null, csrf: "" });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoggingOut(false);
    }
  }
  return (
    <header data-site-header className={headerClass}>
      <div className={headerShellClass}>
        <Link
          className="inline-flex items-baseline gap-2 font-serif text-[27px] tracking-[0.12em] text-base-content no-underline transition-colors duration-300 ease-out hover:text-primary hover:no-underline md:text-[30px] group-data-[scrolled]/header:text-[23px] md:group-data-[scrolled]/header:text-[25px]"
          href="/"
        >
          <span>{t.common.brand}</span>
          <span className="font-mono text-xs font-normal tracking-[0.18em] text-muted uppercase">
            dimo
          </span>
        </Link>
        <nav
          aria-label={t.nav.ariaLabel}
          className="flex w-full flex-wrap items-center gap-1 text-sm md:w-auto md:gap-5 md:group-data-[scrolled]/header:gap-3"
        >
          <Link href="/" className={navLinkClass}>
            <BookOpen size={16} aria-hidden="true" />
            {t.nav.articles}
          </Link>
          <Link href="/archive" className={navLinkClass}>
            <Archive size={16} aria-hidden="true" />
            {t.nav.archive}
          </Link>
          <Link href="/weather" className={navLinkClass}>
            <CloudSun size={16} aria-hidden="true" />
            {t.nav.weather}
          </Link>
          <Link href="/about" className={navLinkClass}>
            <UserRound size={16} aria-hidden="true" />
            {t.nav.about}
          </Link>
          {session.user?.role === "admin" && (
            <Link href="/admin" className={navLinkClass}>
              <Settings2 size={16} aria-hidden="true" />
              {t.nav.admin}
            </Link>
          )}
          {loading ? (
            <span className="px-1.5 text-muted">{t.nav.loading}</span>
          ) : session.user ? (
            <>
              <span className="max-w-[110px] truncate">
                {session.user.username}
              </span>
              <button
                className="btn btn-ghost btn-sm font-medium"
                onClick={logout}
                disabled={loggingOut}
              >
                <LogOut size={16} aria-hidden="true" />
                {t.nav.logout}
              </button>
            </>
          ) : (
            <Link
              className="btn btn-ghost btn-sm px-1.5 font-medium text-muted md:px-3"
              href="/login"
            >
              <UserRound size={16} aria-hidden="true" />
              <span className="sm:hidden">{t.nav.loginShort}</span>
              <span className="hidden sm:inline">{t.nav.loginRegister}</span>
            </Link>
          )}
          <div className="inline-flex items-center gap-0.5 transition-all duration-300 ease-out max-md:absolute max-md:top-[22px] max-md:right-[18px] max-md:group-data-[scrolled]/header:top-2 max-md:group-data-[scrolled]/header:right-2.5 md:gap-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </nav>
      </div>
      <ErrorMessage message={error} />
    </header>
  );
}

export function ArticleList({
  archive = false,
  manage = false,
}: {
  archive?: boolean;
  manage?: boolean;
}) {
  const { session, loading } = useContext(Context);
  const { locale, t } = useI18n();
  const [{ q, category, page: rawPage }, setQuery] = useQueryStates(
    articleListParsers,
    {
      clearOnDefault: true,
      history: "replace",
    },
  );
  const page = normalizePageNumber(rawPage);
  // 公开页不传 mine，管理页等到身份确认后再查。
  const canLoad = !manage || (!loading && session.user?.role === "admin");
  const accountId = manage ? session.user?.id : undefined;
  const [draftQ, setDraftQ] = useState(q);
  const [items, setItems] = useState<Article[]>([]),
    [categories, setCategories] = useState<{ name: string }[]>([]),
    [total, setTotal] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    setDraftQ(q);
  }, [q]);
  useEffect(() => {
    if (draftQ === q) return;
    const timer = window.setTimeout(() => {
      void setQuery({ q: draftQ, page: 1 });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftQ, q, setQuery]);
  useEffect(() => {
    if (!canLoad) return;
    let alive = true;
    const mine = manage ? "&mine=1" : ""; // 前面已经有 ?q=
    setItems([]);
    setTotal(0);
    setBusy(true);
    api<{ items: Article[]; total: number }>(
      `/articles?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}&page=${page}${mine}`,
    )
      .then((r) => {
        if (alive) {
          setItems(r.items);
          setTotal(r.total);
          setError("");
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [q, category, page, revision, manage, canLoad, accountId]);
  useEffect(() => {
    if (!canLoad) return;
    let alive = true;
    setCategories([]);
    // 这里没有其他查询参数，第一个参数用问号。
    api<{ name: string }[]>(manage ? "/categories?mine=1" : "/categories")
      .then((rows) => {
        if (alive) setCategories(rows);
      })
      .catch(() => {
        if (alive) setCategories([]);
      });
    return () => {
      alive = false;
    };
  }, [revision, manage, canLoad, accountId]);
  async function remove(a: Article) {
    if (!confirm(t.articles.confirmDelete(a.title))) return;
    try {
      await api("/articles/" + a.id, "DELETE", undefined, session.csrf);
      if (items.length === 1 && page > 1) await setQuery({ page: page - 1 });
      setRevision((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (manage && loading) return <p>{t.articles.verifying}</p>;
  if (manage && session.user?.role !== "admin")
    return (
      <section className={panelCardClass}>
        <h1>{t.articles.adminOnlyManage}</h1>
        <Link href="/login">{t.articles.loginAccount}</Link>
      </section>
    );
  return (
    <>
      {!manage && !archive ? (
        <HomeHero />
      ) : (
        <section className="pt-10 pb-6 md:pt-[60px] md:pb-[44px]">
          <h1 className="m-0 mb-6">
            {manage ? t.articles.manageTitle : t.articles.archiveTitle}
          </h1>
          {manage && (
            <Link className="btn btn-primary font-medium" href="/admin/new">
              <Plus size={17} aria-hidden="true" />
              {t.articles.writeArticle}
            </Link>
          )}
        </section>
      )}
      <div id="articles" className="mb-5 scroll-mt-36 md:mb-6 md:scroll-mt-28">
        <h2 className="m-0 text-2xl">
          {manage
            ? t.articles.myArticles
            : archive
              ? t.articles.allArticles
              : t.articles.latestArticles}
        </h2>
      </div>
      <div className="mb-[30px] flex flex-wrap items-center gap-3.5 md:flex-nowrap">
        <label className="relative block min-w-[170px] flex-1 text-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-muted"
            size={18}
            aria-hidden="true"
          />
          <span className="sr-only">{t.articles.searchLabel}</span>
          <input
            className="input m-0 h-[46px] w-full bg-transparent pl-[42px] text-[15px] hover:border-primary/40"
            placeholder={t.articles.searchPlaceholder}
            value={draftQ}
            onChange={(e) => setDraftQ(e.target.value)}
          />
        </label>
        <label className="block flex-1 text-sm md:flex-none">
          <span className="sr-only">{t.articles.categoryLabel}</span>
          <select
            className="select h-[46px] w-full min-w-[140px] bg-transparent text-[15px] hover:border-primary/40"
            value={category}
            onChange={(e) => {
              void setQuery(
                { category: e.target.value, page: 1 },
                { history: "push" },
              );
            }}
          >
            <option value="">{t.articles.allCategories}</option>
            {categories.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
        </label>
      </div>
      <ErrorMessage message={error} />
      {error && (
        <button
          className="btn btn-ghost btn-sm font-medium"
          onClick={() => setRevision((n) => n + 1)}
        >
          {t.articles.reload}
        </button>
      )}
      <p className="sr-only" aria-live="polite">
        {busy ? t.articles.loadingLive : t.articles.countLive(total)}
      </p>
      {!busy && !error && !items.length && (
        <div className="px-4 py-[60px] text-center">
          <h2>{t.articles.emptyTitle}</h2>
          <p className="text-muted">{t.articles.emptyDesc}</p>
          <button
            className="btn btn-ghost btn-sm font-medium"
            onClick={() => {
              setDraftQ("");
              void setQuery(null);
            }}
          >
            {t.articles.clearFilters}
          </button>
        </div>
      )}
      <div
        className={
          archive
            ? "grid gap-[18px]"
            : "grid grid-cols-1 gap-6 md:grid-cols-2"
        }
      >
        {!error &&
          items.map((a) => (
            <article
              className="group/card card gap-0 rounded-[var(--radius-box)] border border-base-300 bg-surface p-6 shadow-none transition-[background-color,border-color,transform,box-shadow,backdrop-filter] duration-300 ease-out hover:-translate-y-1 hover:border-primary/60 hover:bg-white/50 hover:shadow-[0_16px_38px_#203b3018] hover:backdrop-blur-md hover:backdrop-saturate-150 focus-within:border-primary/60 focus-within:bg-white/50 focus-within:shadow-[0_16px_38px_#203b3018] focus-within:backdrop-blur-md group-data-[theme=dimo-dark]/theme:hover:bg-base-200/55 group-data-[theme=dimo-dark]/theme:focus-within:bg-base-200/55 md:p-7"
              key={a.id}
            >
              <div className={metaRowClass}>
                <span className="badge badge-soft badge-primary h-auto px-2.5 py-[5px] text-[13px] font-normal transition-colors duration-300 ease-out">
                  <Folder size={13} aria-hidden="true" />
                  {a.category}
                </span>
                <time className="inline-flex items-center gap-1.5">
                  <CalendarDays size={13} aria-hidden="true" />
                  {formatLocaleDate(a.createdAt, locale)}
                </time>
              </div>
              <h2 className="mt-[18px] mb-3 text-[23px] leading-[1.6] md:text-2xl">
                <Link
                  className="text-base-content transition-colors duration-300 ease-out hover:text-primary hover:no-underline group-hover/card:text-primary group-focus-within/card:text-primary"
                  href={"/posts/" + a.slug}
                >
                  {a.title}
                </Link>
              </h2>
              {!archive && (
                <p className="m-0 line-clamp-3 text-base leading-[1.95] text-muted">
                  {a.excerpt}
                </p>
              )}
              {manage && (
                <div className="mt-auto pt-6">
                  <div className="flex items-center gap-4 text-sm">
                    <Link
                      className="btn btn-ghost btn-sm -ml-3 gap-2 font-normal"
                      href={`/admin/${a.id}?slug=${encodeURIComponent(a.slug)}`}
                    >
                      <Pencil size={15} aria-hidden="true" />
                      {t.articles.edit}
                    </Link>
                    <button
                      className="btn btn-ghost btn-sm font-medium text-error"
                      onClick={() => remove(a)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      {t.articles.delete}
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
      </div>
      {total > 10 && (
        <div className="my-10 flex items-center justify-center gap-5 text-sm">
          <button
            className="btn btn-ghost btn-sm font-medium"
            disabled={busy || page === 1}
            onClick={() =>
              void setQuery({ page: Math.max(1, page - 1) }, { history: "push" })
            }
          >
            {t.articles.prevPage}
          </button>
          <span>
            {t.articles.pageOf(page, Math.max(1, Math.ceil(total / 10)))}
          </span>
          <button
            className="btn btn-ghost btn-sm font-medium"
            disabled={busy || page * 10 >= total}
            onClick={() =>
              void setQuery({ page: page + 1 }, { history: "push" })
            }
          >
            {t.articles.nextPage}
          </button>
        </div>
      )}
    </>
  );
}

export function AuthForm({ register = false, reset = false }: { register?: boolean; reset?: boolean }) {
  const verify = register || reset;
  const [done, setDone] = useState(false);
  const {
    session,
    setSession,
    loading,
    error: connection,
    refresh,
  } = useContext(Context);
  const { t } = useI18n();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [remaining, setRemaining] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const authErrorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error && !busy) authErrorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error, busy]);
  const sendingRef = useRef(false);
  const retryAt = useRef(0);
  useEffect(() => {
    if (!verify) return;
    const timer = window.setInterval(() => {
      setRemaining(
        Math.max(0, Math.ceil((retryAt.current - Date.now()) / 1000)),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verify]);
  const router = useRouter();
  const [nextPath] = useQueryState("next", parseAsString);
  const redirectTarget = safeRedirectTarget(nextPath);
  function sessionFailure(current: Session) {
    switch (current.sessionState) {
      case "https-required": return t.auth.httpsRequired;
      case "new": return t.auth.noCookie;
      case "unrecognized": return t.auth.unknownSession;
      default: return t.auth.cookieUnavailable;
    }
  }
  // 其他标签页登录、退出或会话过期后，表单里的旧令牌不再对应当前 Cookie。
  // 先核实当前会话，只提交一次密码或验证码，避免自动重发邮件。
  async function currentGuestSession() {
    let current = await api<Session>("/auth/session");
    if (current.sessionState === "https-required") throw new Error(t.auth.httpsRequired);
    if (!current.user && current.csrf !== session.csrf) {
      // 令牌刚发生变化时再确认一次，区分会话轮换和 Cookie 无法保存。
      const confirmed = await api<Session>("/auth/session");
      if (!confirmed.user && confirmed.csrf !== current.csrf)
        throw new Error(t.auth.beforeLogin + sessionFailure(confirmed));
      current = confirmed;
    }
    setSession(current);
    if (!current.user) return current;
    // 其他标签页已登录时明确提示，不能把已有会话当成本次密码验证成功。
    setError(t.auth.alreadySignedIn);
    return null;
  }
  async function sendCode() {
    if (sendingRef.current || Date.now() < retryAt.current) return;
    const email = formRef.current?.elements.namedItem("email");
    if (!(email instanceof HTMLInputElement) || !email.reportValidity()) return;
    sendingRef.current = true;
    setSending(true);
    setError("");
    setNotice("");
    try {
      const guest = await currentGuestSession();
      if (!guest) return;
      const result = await api<{ message: string; retryAfter: number }>(
        reset ? "/auth/reset-password/code" : "/auth/register/code",
        "POST",
        { email: email.value },
        guest.csrf,
      );
      retryAt.current = Date.now() + result.retryAfter * 1000;
      setRemaining(result.retryAfter);
      setNotice(reset ? t.auth.resetNotice : result.message);
    } catch (e) {
      setError((e as Error).message);
      await refresh();
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = f.get("password");
    // 自动填充时浏览器可能跳过 minlength 校验。
    if (typeof password !== "string" || password.length < 10 ||
        new TextEncoder().encode(password).length > 72) {
      setError(t.auth.invalidPasswordLength);
      return;
    }
    // 前端即时提示；后端仍会独立校验，不能仅信任网页。
    if (verify && password !== f.get("confirmPassword")) {
      setError(t.auth.passwordMismatch);
      const confirmation = e.currentTarget.elements.namedItem("confirmPassword");
      if (confirmation instanceof HTMLInputElement) confirmation.focus();
      return;
    }
    setError("");
    setBusy(true);
    try {
      const guest = await currentGuestSession();
      if (!guest) return;
      if (reset) {
        await api<void>("/auth/reset-password", "POST", {
          email: f.get("email"), password,
          confirmPassword: f.get("confirmPassword"),
          verificationCode: f.get("verificationCode"),
        }, guest.csrf);
        setDone(true);
        await refresh();
        return;
      }
      const signedIn = await api<Session>(
        register ? "/auth/register" : "/auth/login",
        "POST",
        {
          email: f.get("email"),
          password,
          ...(register
            ? {
                username: f.get("username"),
                confirmPassword: f.get("confirmPassword"),
                verificationCode: f.get("verificationCode"),
              }
            : {}),
        },
        guest.csrf,
      );
      // 只有浏览器带回新 Cookie 后，才确认登录成功。
      const confirmed = await api<Session>("/auth/session");
      setSession(confirmed);
      if (!confirmed.user) throw new Error(t.auth.afterLogin + sessionFailure(confirmed));
      if (confirmed.user.id !== signedIn.user?.id) throw new Error(t.auth.alreadySignedIn);
      router.replace(redirectTarget);
    } catch (e) {
      // 下次提交会重新获取会话，失败时直接保留提示和表单。
      setError((e as Error).message || t.auth.submitFailed);
    } finally {
      setBusy(false);
    }
  }
  const suffix = redirectTarget === "/" ? "" : "?next=" + encodeURIComponent(redirectTarget);
  return (
    <section className="card mx-0 my-[25px] max-w-[470px] rounded-[18px] border border-base-300 bg-base-100 p-6 shadow-none md:mx-auto md:mt-[60px] md:mb-[45px] md:p-9">
      <h1 className="my-3 text-[32px]">
        {reset ? t.auth.resetTitle : register ? t.auth.welcomeRegister : t.auth.welcomeLogin}
      </h1>
      <ErrorMessage message={session.user || done ? error || connection : connection} />
      {connection && (
        <button className="btn btn-ghost btn-sm font-medium" onClick={refresh}>
          {t.auth.reconnect}
        </button>
      )}
      {done ? (
        <div className="grid gap-4">
          <p role="status">{t.auth.resetSuccess}</p>
          <Link className="btn btn-primary" href={"/login" + suffix}>{t.auth.goLogin}</Link>
        </div>
      ) : session.user ? (
        <p>
          {t.auth.loggedInPrefix(session.user.username)}{" "}
          <Link href="/">{t.common.backHome}</Link>
        </p>
      ) : (
        <form
          ref={formRef}
          onSubmit={submit}
          onInvalid={(event) => {
            const field = event.target;
            if (field instanceof HTMLInputElement)
              setError(field.name === "password" && field.validity.tooShort
                ? t.auth.invalidPasswordLength : field.validationMessage);
          }}
          className="mt-[25px] grid gap-[18px]"
        >
          {reset && <p className="m-0 text-sm text-muted">{t.auth.resetIntro}</p>}
          {register && (
            <label className={fieldLabelClass}>
              {t.auth.nickname}
              <input
                className={textInputClass}
                name="username"
                minLength={2}
                maxLength={40}
                autoComplete="nickname"
                required
              />
            </label>
          )}
          <label className={fieldLabelClass}>
            {t.auth.email}
            <input
              className={textInputClass}
              name="email"
              type="email"
              autoComplete="email"
              readOnly={sending || busy}
              onChange={() => {
                setNotice("");
                const code =
                  formRef.current?.elements.namedItem("verificationCode");
                if (code instanceof HTMLInputElement) code.value = "";
              }}
              maxLength={255}
              required
            />
          </label>
          <div>
            <label className={fieldLabelClass}>
              {reset ? t.auth.newPassword : t.auth.password}
              <input
                className={textInputClass}
                name="password"
                type="password"
                minLength={10}
                maxLength={72}
                autoComplete={verify ? "new-password" : "current-password"}
                required
              />
            </label>
            <p className="mt-1.5 mb-0 text-sm text-muted">
              {t.auth.passwordHint}
            </p>
          </div>
          {verify && (
            <label className={fieldLabelClass}>
              {t.auth.confirmPassword}
              <input
                className={textInputClass}
                name="confirmPassword"
                type="password"
                minLength={10}
                maxLength={72}
                autoComplete="new-password"
                required
              />
            </label>
          )}
          {verify && (
            <div className="grid gap-3">
              <label className={fieldLabelClass} htmlFor="registration-code">
                {t.auth.emailCode}
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  className="input h-[46px] min-w-0 flex-1 text-[15px] hover:border-primary/40"
                  id="registration-code"
                  name="verificationCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  placeholder={t.auth.codePlaceholder}
                  aria-describedby="registration-code-notice"
                  required
                />
                <button
                  className="btn btn-outline h-[46px] font-medium"
                  type="button"
                  onClick={sendCode}
                  disabled={
                    sending || busy || loading || !session.csrf || remaining > 0
                  }
                >
                  {sending
                    ? t.auth.sendingCode
                    : remaining > 0
                      ? t.auth.resendIn(remaining)
                      : t.auth.sendCode}
                </button>
              </div>
              <p
                id="registration-code-notice"
                className="m-0 text-sm text-muted"
                role="status"
              >
                {notice || t.auth.codeNoticeDefault}
              </p>
            </div>
          )}
          {error && (
            <p ref={authErrorRef} role="alert" className="m-0 rounded-lg border border-error/40 bg-error/10 px-3 py-2 text-sm font-medium text-base-content">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn btn-primary mt-1 w-full font-medium"
            disabled={busy || sending || loading || !session.csrf}
          >
            {busy
              ? t.auth.pleaseWait
              : reset ? t.auth.resetSubmit : register
                ? t.auth.submitRegister
                : t.auth.submitLogin}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              {verify ? t.auth.hasAccount : t.auth.noAccount}{" "}
              <Link className="link link-hover" href={(verify ? "/login" : "/register") + suffix}>
                {verify ? t.auth.goLogin : t.auth.createAccount}
              </Link>
            </span>
            {!verify && (
              <Link className="btn btn-ghost btn-sm" href={"/forgot-password" + suffix}>
                {t.auth.forgot}
              </Link>
            )}
          </div>
        </form>
      )}
    </section>
  );
}

export function ArticleReader({ slug }: { slug: string }) {
  const { locale, t } = useI18n();
  const [article, setArticle] = useState<Article | null>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 120);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    let alive = true;
    setArticle(null);
    api<Article>("/articles/" + encodeURIComponent(slug))
      .then((a) => {
        if (alive) {
          setArticle(a);
          setError("");
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [slug, revision]);
  return (
    <div className="mx-auto mt-[25px] max-w-[740px] md:my-[15px]">
      <Link
        href="/"
        className="btn btn-ghost btn-sm -ml-3 font-normal text-muted hover:text-primary"
      >
        {t.reader.backToList}
      </Link>
      <ErrorMessage message={error} />
      {error && (
        <button
          className="btn btn-ghost btn-sm font-medium"
          onClick={() => setRevision((n) => n + 1)}
        >
          {t.reader.retry}
        </button>
      )}
      {!article && !error && <p>{t.reader.opening}</p>}
      {article && (
        <>
          <article>
            <header className="mb-8 border-b border-base-300 pt-10 pb-[30px]">
              <div className={metaRowClass}>
                <span className="text-primary">{article.category}</span>
                <time>{formatLocaleDate(article.createdAt, locale)}</time>
              </div>
              <h1 className="my-[18px]">{article.title}</h1>
              <p className="text-muted">{article.excerpt}</p>
            </header>
            <Markdown content={article.content} />
          </article>
          <Comments articleId={article.id} articleSlug={article.slug} />
        </>
      )}
      <button
        type="button"
        className={`btn btn-circle fixed right-[clamp(1rem,4vw,3.5rem)] bottom-[clamp(1.25rem,4vw,3rem)] z-40 border border-base-300 bg-white/60 text-primary shadow-[0_9px_28px_#162f251a] backdrop-blur-md transition-[opacity,transform,background-color,border-color] duration-300 ease-out hover:-translate-y-[3px] hover:border-primary/50 hover:bg-white/80 group-data-[theme=dimo-dark]/theme:bg-base-200/70 group-data-[theme=dimo-dark]/theme:hover:bg-base-200/90 ${showBackToTop ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}
        onClick={() =>
          window.scrollTo({
            top: 0,
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "auto"
              : "smooth",
          })
        }
        aria-label={t.common.backToTop}
        title={t.common.backToTop}
        tabIndex={showBackToTop ? 0 : -1}
        aria-hidden={!showBackToTop}
      >
        <ArrowUp size={19} aria-hidden="true" />
      </button>
    </div>
  );
}

function Comments({
  articleId,
  articleSlug,
}: {
  articleId: string;
  articleSlug: string;
}) {
  const { session } = useContext(Context);
  const { locale, t } = useI18n();
  const [rawPage, setPage] = useQueryState("cp", commentPageParser);
  const page = normalizePageNumber(rawPage);
  const [items, setItems] = useState<Comment[]>([]),
    [total, setTotal] = useState(0),
    [content, setContent] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let alive = true;
    api<{ items: Comment[]; total: number }>(
      `/articles/${articleId}/comments?page=${page}`,
    )
      .then((r) => {
        if (alive) {
          setItems(r.items);
          setTotal(r.total);
          setError("");
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [articleId, page, revision]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(
        `/articles/${articleId}/comments`,
        "POST",
        { content },
        session.csrf,
      );
      setContent("");
      await setPage(1);
      setRevision((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    if (!confirm(t.reader.confirmDeleteComment)) return;
    try {
      await api("/comments/" + id, "DELETE", undefined, session.csrf);
      await setPage(1);
      setRevision((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="mt-[60px] border-t border-base-300 pt-[25px]">
      <h2 className="flex items-center gap-2">
        <MessageCircle size={21} aria-hidden="true" />
        {t.reader.commentsTitle} <span className="text-sm text-muted">{total}</span>
      </h2>
      <ErrorMessage message={error} />
      {session.user ? (
        <form onSubmit={submit} className="mt-4">
          <label className={fieldLabelClass} htmlFor="comment">
            {t.reader.commentAs(session.user.username)}
          </label>
          <textarea
            className="textarea mt-[7px] min-h-[110px] w-full text-[15px]"
            id="comment"
            required
            maxLength={2000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t.reader.commentPlaceholder}
          />
          <button
            className="btn btn-primary mt-3 font-medium"
            disabled={busy || !content.trim()}
          >
            <Send size={16} aria-hidden="true" />
            {busy ? t.reader.publishing : t.reader.publishComment}
          </button>
        </form>
      ) : (
        <p className="alert my-[18px] block text-sm shadow-none [&_a]:mx-[3px]">
          <Link href={`/login?next=${encodeURIComponent("/posts/" + articleSlug)}`}>
            {t.reader.loginPromptLogin}
          </Link>
          {t.reader.loginPromptMiddle}
          <Link href={`/register?next=${encodeURIComponent("/posts/" + articleSlug)}`}>
            {t.reader.loginPromptRegister}
          </Link>
          {t.reader.loginPromptEnd}
        </p>
      )}
      {items.map((c) => (
        <article key={c.id} className="border-b border-base-300 py-[22px]">
          <div className={metaRowClass}>
            <strong className="text-base-content">{c.username}</strong>
            <time>{formatLocaleDate(c.createdAt, locale)}</time>
            {(session.user?.id === c.userId ||
              session.user?.role === "admin") && (
              <button
                className="btn btn-ghost btn-sm font-medium text-error"
                onClick={() => remove(c.id)}
              >
                <Trash2 size={15} aria-hidden="true" />
                {t.articles.delete}
              </button>
            )}
          </div>
          <p className="my-2.5 break-words whitespace-pre-wrap">{c.content}</p>
        </article>
      ))}
      {!items.length && !error && (
        <p className="mt-4 text-sm text-muted">{t.reader.emptyComments}</p>
      )}
      {total > 30 && (
        <div className="my-10 flex items-center justify-center gap-5 text-sm">
          <button
            className="btn btn-ghost btn-sm font-medium"
            disabled={page === 1}
            onClick={() => void setPage(Math.max(1, page - 1))}
          >
            {t.articles.prevPage}
          </button>
          <span>
            {page} / {Math.max(1, Math.ceil(total / 30))}
          </span>
          <button
            className="btn btn-ghost btn-sm font-medium"
            disabled={page * 30 >= total}
            onClick={() => void setPage(page + 1)}
          >
            {t.articles.nextPage}
          </button>
        </div>
      )}
    </section>
  );
}

const blank = {
  title: "",
  slug: "",
  excerpt: "",
  category: "随笔",
  content: "",
};

export function Editor({ id }: { id?: string }) {
  const { session, loading } = useContext(Context);
  const { t } = useI18n();
  const [slug] = useQueryState("slug", parseAsString);
  const router = useRouter();
  const [nextPath] = useQueryState("next", parseAsString);
  const redirectTarget = safeRedirectTarget(nextPath);
  const [form, setForm] = useState(blank),
    [version, setVersion] = useState(1),
    [ready, setReady] = useState(!id),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [contentRevision, setContentRevision] = useState(0);
  const dirty = useRef(false);
  useEffect(() => {
    if (!id) return; // 新建页不需要加载旧文章
    setReady(false);
    setError("");
    if (loading || session.user?.role !== "admin") return;
    let alive = true;
    if (!slug) {
      setError(t.editor.enterFromAdmin);
      return;
    }
    api<Article>("/articles/" + encodeURIComponent(slug) + "?mine=1")
      .then((a) => {
        if (a.id !== id) throw new Error(t.editor.idMismatch);
        if (alive) {
          setForm({
            title: a.title,
            slug: a.slug,
            excerpt: a.excerpt,
            category: a.category,
            content: a.content,
          });
          setVersion(a.version);
          setContentRevision((current) => current + 1);
          setReady(true);
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [id, slug, loading, session.user?.id, session.user?.role, t.editor.enterFromAdmin, t.editor.idMismatch]);
  useEffect(() => {
    const listener = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", listener);
    return () => window.removeEventListener("beforeunload", listener);
  }, []);
  function change(key: keyof typeof blank, value: string) {
    dirty.current = true;
    setForm((f) => ({ ...f, [key]: value }));
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form.content.trim()) {
      setError(t.editor.contentRequired);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const a = await api<Article>(
        id ? "/articles/" + id : "/articles",
        id ? "PUT" : "POST",
        { ...form, ...(id ? { version } : {}) },
        session.csrf,
      );
      dirty.current = false;
      router.push(redirectTarget !== "/" ? redirectTarget : "/posts/" + a.slug);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <p>{t.articles.verifying}</p>;
  if (session.user?.role !== "admin")
    return (
      <section className={panelCardClass}>
        <h1>{t.editor.adminOnlyEdit}</h1>
        <Link href="/login">{t.articles.loginAccount}</Link>
      </section>
    );
  return (
    <div className="mx-auto max-w-[1080px] pb-16">
      <div className="mb-8">
        <div>
          <Link
            href="/admin"
            className="btn btn-ghost btn-sm -ml-2 gap-2 font-normal text-muted"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            {t.editor.backToAdmin}
          </Link>
          <h1 className="mb-0 mt-5">
            {id ? t.editor.editTitle : t.editor.newTitle}
          </h1>
        </div>
      </div>
      <ErrorMessage message={error} />
      {!ready && !error && <p>{t.editor.loadingArticle}</p>}
      {ready && (
        <form onSubmit={save} className="space-y-6">
          <section className="rounded-[24px] border border-base-300 bg-surface px-5 py-6 shadow-[0_12px_40px_#203b3008] sm:px-8 sm:py-8">
            <label
              htmlFor="article-title"
              className="mb-1 block text-xs tracking-[0.15em] text-muted"
            >
              {t.editor.titleLabel}
            </label>
            <input
              id="article-title"
              className="w-full border-0 border-b border-base-300 bg-transparent py-3 font-serif text-2xl font-semibold leading-snug outline-none placeholder:text-muted/50 focus:border-primary sm:text-3xl"
              value={form.title}
              required
              maxLength={160}
              onChange={(e) => change("title", e.target.value)}
              placeholder={t.editor.titlePlaceholder}
            />
            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <label className="block text-sm text-muted">
                {t.editor.categoryLabel}
                <input
                  className="input mt-2 h-11 w-full bg-base-100 text-base-content hover:border-primary/40"
                  value={form.category}
                  required
                  maxLength={40}
                  onChange={(e) => change("category", e.target.value)}
                />
              </label>
              <label className="block text-sm text-muted">
                {t.editor.slugLabel}
                <input
                  className="input mt-2 h-11 w-full bg-base-100 font-mono text-sm text-base-content hover:border-primary/40"
                  value={form.slug}
                  required
                  maxLength={120}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  onChange={(e) => change("slug", e.target.value)}
                  placeholder="lowercase-with-hyphens"
                />
              </label>
            </div>
            <label className="mt-5 block text-sm text-muted">
              {t.editor.excerptLabel}
              <textarea
                className="textarea mt-2 min-h-[88px] w-full bg-base-100 text-[15px] text-base-content hover:border-primary/40"
                value={form.excerpt}
                maxLength={500}
                onChange={(e) => change("excerpt", e.target.value)}
                placeholder={t.editor.excerptPlaceholder}
              />
            </label>
          </section>
          <MarkdownComposer
            key={contentRevision}
            value={form.content}
            onChange={(value) => change("content", value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-base-300 pt-5">
            <label className="btn btn-ghost btn-sm gap-2 font-normal text-muted">
              <Upload size={16} aria-hidden="true" />
              {t.editor.importMarkdown}
              <input
                className="sr-only"
                type="file"
                accept=".md,.markdown,text/markdown,text/plain"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 200000) {
                    setError(t.editor.fileTooLarge);
                    return;
                  }
                  change("content", await file.text());
                  setContentRevision((current) => current + 1);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              className="btn btn-primary min-w-36 gap-2 font-medium"
              disabled={busy || !session.csrf}
            >
              <Save size={16} aria-hidden="true" />
              {busy
                ? t.editor.saving
                : id
                  ? t.editor.saveChanges
                  : t.editor.publishArticle}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
