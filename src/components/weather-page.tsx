"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Droplets,
  Eye,
  Gauge,
  History,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Trash2,
  Umbrella,
  Wind,
  X,
} from "lucide-react";
import { useQueryStates } from "nuqs";
import {
  LEGACY_LAST_CITY_STORAGE_KEY,
  LEGACY_WEATHER_HISTORY_STORAGE_KEY,
  MAX_WEATHER_HISTORY,
  WEATHER_HISTORY_STORAGE_KEY,
  clearWeatherHistory,
  formatWeatherLocationLabel,
  readWeatherHistory,
  removeWeatherHistoryItem,
  resolveInitialWeatherQuery,
  upsertWeatherHistory,
  writeWeatherHistory,
} from "@/lib/weather-history";
import { weatherParsers } from "@/lib/search-params";
import type { WeatherCity, WeatherHistoryItem, WeatherReport } from "@/types/weather";

const HOT_CITIES = ["杭州", "北京", "上海", "深圳", "成都", "广州", "西安", "武汉"];

const chipClass = (active: boolean) =>
  `btn btn-ghost min-h-8 h-8 rounded-full border px-3.5 text-[13px] transition-[background-color,border-color,color,transform,box-shadow] duration-300 ease-out hover:-translate-y-0.5 ${
    active
      ? "border-primary bg-primary text-primary-content"
      : "border-base-300 bg-base-100 text-base-content hover:border-primary hover:bg-white/60 hover:text-primary group-data-[theme=dimo-dark]/theme:hover:bg-base-200/65"
  }`;

const weatherSurfaceClass =
  "motion-safe:transition-[transform,border-color,background-color,box-shadow,backdrop-filter] motion-safe:duration-300 motion-safe:ease-out hover:-translate-y-0.5 hover:border-primary/45 hover:bg-white/50 hover:backdrop-blur-md hover:shadow-[0_12px_28px_#19382c12] group-data-[theme=dimo-dark]/theme:hover:bg-base-200/55";
const metricCardClass =
  `${weatherSurfaceClass} grid gap-1.5 rounded-[14px] border border-base-300 bg-base-100 px-[18px] py-4`;

function WeatherIcon({
  code,
  size = 24,
  className = "",
}: {
  code: string;
  size?: number;
  className?: string;
}) {
  const num = Number(code);
  const props = { size, className, "aria-hidden": true as const };
  if (num === 100) return <Sun {...props} />;
  if (num === 150) return <Moon {...props} />;
  if ((num >= 101 && num <= 103) || (num >= 151 && num <= 153))
    return <CloudSun {...props} />;
  if (num === 104) return <Cloud {...props} />;
  if (num === 302 || num === 303 || num === 304) return <CloudLightning {...props} />;
  if (num >= 300 && num < 400) return <CloudRain {...props} />;
  if (num >= 400 && num < 500) return <CloudSnow {...props} />;
  if (num >= 500 && num < 600) return <CloudFog {...props} />;
  return <CloudSun {...props} />;
}

function formatHour(iso: string): string {
  const match = iso.match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatWeekday(ymd: string, index: number): string {
  if (index === 0) return "今天";
  if (index === 1) return "明天";
  const d = new Date(`${ymd}T00:00:00+08:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  const names = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return names[d.getDay()] ?? ymd;
}

export function WeatherPage() {
  const [urlQuery, setUrlQuery] = useQueryStates(weatherParsers, {
    history: "push",
  });
  const [inputCity, setInputCity] = useState(urlQuery.city || "杭州");
  const [activeCity, setActiveCity] = useState(urlQuery.city || "杭州");
  const [activeLocationId, setActiveLocationId] = useState<string | undefined>(
    urlQuery.locationId || undefined,
  );
  const [report, setReport] = useState<WeatherReport | null>(null);
  const [candidates, setCandidates] = useState<WeatherCity[]>([]);
  const [history, setHistory] = useState<WeatherHistoryItem[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const historyRef = useRef<WeatherHistoryItem[]>([]);
  const skipNextUrlKeyRef = useRef<string | null>(null);

  function commitHistory(next: WeatherHistoryItem[]) {
    historyRef.current = next;
    setHistory(next);
    writeWeatherHistory(next);
  }

  async function loadWeather(options: {
    city?: string;
    locationId?: string;
    refresh?: boolean;
  }) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestIdRef.current;

    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (options.locationId) qs.set("locationId", options.locationId);
      if (options.city) qs.set("city", options.city);
      if (options.refresh) qs.set("refresh", "1");

      const res = await fetch(`/api/weather?${qs.toString()}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({ message: "天气服务响应异常" }));
      if (!res.ok) {
        throw new Error(data.details?.join("；") || data.message || "获取天气失败");
      }
      if (reqId !== requestIdRef.current) return;

      const typed = data as WeatherReport;
      setReport(typed);
      setActiveCity(typed.location.name);
      setActiveLocationId(typed.location.id);
      setInputCity(typed.location.name);
      commitHistory(upsertWeatherHistory(historyRef.current, typed));
      try {
        localStorage.setItem(LEGACY_LAST_CITY_STORAGE_KEY, typed.location.name);
      } catch {
        // 忽略受限存储环境
      }

      // 将标准化的城市名与精确 locationId 静默回写至 URL，便于分享与刷新保持
      if (
        urlQuery.city !== typed.location.name ||
        urlQuery.locationId !== typed.location.id
      ) {
        skipNextUrlKeyRef.current = `${typed.location.name}|${typed.location.id}`;
        void setUrlQuery(
          { city: typed.location.name, locationId: typed.location.id },
          { history: "replace" },
        );
      }
    } catch (e) {
      if ((e as { name?: string })?.name === "AbortError") return;
      if (reqId !== requestIdRef.current) return;
      setError((e as Error).message || "获取天气失败，请稍后重试");
    } finally {
      if (reqId === requestIdRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    const savedHistory = readWeatherHistory();
    historyRef.current = savedHistory;
    setHistory(savedHistory);
    setHistoryReady(true);

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === WEATHER_HISTORY_STORAGE_KEY ||
        event.key === LEGACY_WEATHER_HISTORY_STORAGE_KEY
      ) {
        const latest = readWeatherHistory();
        historyRef.current = latest;
        setHistory(latest);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => {
      abortRef.current?.abort();
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    const urlCity = urlQuery.city?.trim() || undefined;
    const urlLocId = urlQuery.locationId?.trim() || undefined;

    if (urlCity || urlLocId) {
      const currentKey = `${urlCity ?? ""}|${urlLocId ?? ""}`;
      if (skipNextUrlKeyRef.current === currentKey) {
        skipNextUrlKeyRef.current = null;
        return;
      }
      if (urlCity) setInputCity(urlCity);
      void loadWeather({ city: urlCity, locationId: urlLocId });
      return;
    }

    // URL 未指定城市时，回退使用 localStorage 历史记录恢复上次查询的城市
    const initial = resolveInitialWeatherQuery();
    setInputCity(initial.city);
    void loadWeather(initial);
  }, [urlQuery.city, urlQuery.locationId]);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = inputCity.trim();
    if (!q) return;
    setSearching(true);
    setCandidates([]);
    try {
      const res = await fetch(`/api/weather/cities?q=${encodeURIComponent(q)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.items) && data.items.length > 1) {
        setCandidates(data.items as WeatherCity[]);
        const first = data.items[0] as WeatherCity;
        if (urlQuery.city === first.name && urlQuery.locationId === first.id) {
          await loadWeather({ city: first.name, locationId: first.id });
        } else {
          await setUrlQuery({ city: first.name, locationId: first.id });
        }
      } else {
        if (urlQuery.city === q && !urlQuery.locationId) {
          await loadWeather({ city: q });
        } else {
          await setUrlQuery({ city: q, locationId: null });
        }
      }
    } finally {
      setSearching(false);
    }
  }

  function handleSelectCity(city: WeatherCity) {
    setCandidates([]);
    if (urlQuery.city === city.name && urlQuery.locationId === city.id) {
      void loadWeather({ city: city.name, locationId: city.id });
    } else {
      void setUrlQuery({ city: city.name, locationId: city.id });
    }
  }

  function handleSelectHistory(item: WeatherHistoryItem) {
    setCandidates([]);
    const nextLocId = item.locationId || null;
    if (urlQuery.city === item.cityName && urlQuery.locationId === nextLocId) {
      void loadWeather({
        city: item.cityName,
        locationId: item.locationId || undefined,
      });
    } else {
      void setUrlQuery({ city: item.cityName, locationId: nextLocId });
    }
  }

  function handleRemoveHistory(id: string) {
    commitHistory(removeWeatherHistoryItem(historyRef.current, id));
  }

  function handleClearHistory() {
    historyRef.current = [];
    setHistory([]);
    clearWeatherHistory();
  }

  const weekRange = useMemo(() => {
    if (!report?.daily.length) return { min: 0, max: 30 };
    const mins = report.daily.map((d) => Number(d.tempMin)).filter(Number.isFinite);
    const maxs = report.daily.map((d) => Number(d.tempMax)).filter(Number.isFinite);
    if (!mins.length || !maxs.length) return { min: 0, max: 30 };
    return { min: Math.min(...mins), max: Math.max(...maxs) };
  }, [report]);

  const todayForecast = report?.daily[0];
  const activeQueryUrl = activeLocationId
    ? `/api/weather?locationId=${encodeURIComponent(activeLocationId)}&city=${encodeURIComponent(activeCity)}`
    : `/api/weather?city=${encodeURIComponent(activeCity)}`;

  return (
    <div className="grid gap-6 pt-2">
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-base-300 pb-[18px]">
        <div>
          <p className="m-0 mb-1.5 text-xs tracking-[0.14em] text-primary uppercase">
            QWeather · 后端代理接入
          </p>
          <h1 className="m-0">今日天色</h1>
          <p className="mt-2 mb-0 text-[15px] text-muted">
            通过 Express 代理调用和风天气 v7 接口，展示实时气象、逐小时变化与未来七日预报。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {report && (
            <span
              className={`badge ${report.mode === "qweather" ? "badge-primary" : "badge-outline"}`}
            >
              {report.mode === "qweather" ? "和风天气实时" : "离线演示模式"}
            </span>
          )}
          <button
            type="button"
            className="btn btn-sm btn-ghost inline-flex items-center gap-1.5 font-medium"
            onClick={() =>
              void loadWeather({
                city: activeCity,
                locationId: activeLocationId,
                refresh: true,
              })
            }
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            刷新数据
          </button>
        </div>
      </section>

      <section className="grid gap-3" aria-label="城市查询">
        <form className="flex flex-wrap gap-2.5" onSubmit={handleSearch}>
          <div className="relative flex-1 basis-[260px]">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              className="input input-bordered h-[46px] w-full pl-[42px] text-[15px] hover:border-primary/40"
              value={inputCity}
              onChange={(e) => setInputCity(e.target.value)}
              placeholder="输入城市或区县名称，例如：杭州、西湖、北京..."
              maxLength={60}
              aria-label="城市名称"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary h-[46px] font-medium"
            disabled={loading || searching || !inputCity.trim()}
          >
            {searching ? "检索中..." : "查询天气"}
          </button>
        </form>

        <div className="flex flex-wrap gap-2" role="group" aria-label="热门城市快捷切换">
          {HOT_CITIES.map((city) => (
            <button
              key={city}
              type="button"
              className={chipClass(activeCity === city)}
              onClick={() => {
                setCandidates([]);
                if (urlQuery.city === city && !urlQuery.locationId) {
                  void loadWeather({ city });
                } else {
                  void setUrlQuery({ city, locationId: null });
                }
              }}
            >
              {city}
            </button>
          ))}
        </div>

        {candidates.length > 1 && (
          <div
            className="grid gap-2 rounded-xl border border-base-300 bg-base-200 px-3.5 py-3"
            role="region"
            aria-label="匹配城市候选"
          >
            <span className="text-[13px] text-muted">匹配到多个地区，可精确选择：</span>
            <div className="flex flex-wrap gap-2">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={chipClass(activeLocationId === c.id)}
                  onClick={() => handleSelectCity(c)}
                >
                  {formatWeatherLocationLabel(c)}
                </button>
              ))}
            </div>
          </div>
        )}

        {historyReady && (
          <div
            className="grid gap-3 rounded-2xl border border-base-300 bg-base-200/60 p-3.5 sm:p-4"
            role="region"
            aria-label="历史查询记录"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-base-content">
                  <History size={15} className="text-primary" aria-hidden="true" />
                  历史查询记录
                </span>
                <span className="badge badge-sm badge-ghost font-mono text-xs text-muted">
                  {history.length}/{MAX_WEATHER_HISTORY}
                </span>
                <span className="text-xs text-muted">点击任意记录可快速重新查询</span>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  className="btn btn-xs btn-ghost inline-flex items-center gap-1 text-muted hover:text-error"
                  onClick={handleClearHistory}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  清空记录
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="m-0 text-[13px] text-muted">
                暂无历史查询记录，查询任意城市后将自动记录在这里。
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {history.map((item) => {
                  const isActive = Boolean(
                    (activeLocationId && item.locationId && activeLocationId === item.locationId) ||
                      (!item.locationId && activeCity === item.cityName),
                  );
                  return (
                    <div
                      key={item.id}
                      className={`flex items-stretch overflow-hidden rounded-xl border motion-safe:transition-[transform,border-color,background-color,box-shadow,backdrop-filter] motion-safe:duration-300 motion-safe:ease-out hover:-translate-y-0.5 hover:shadow-[0_12px_28px_#19382c12] ${
                        isActive
                          ? "border-primary bg-primary/10"
                          : "border-base-300 bg-base-100 hover:border-primary/60 hover:bg-white/50 hover:backdrop-blur-md group-data-[theme=dimo-dark]/theme:hover:bg-base-200/55"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectHistory(item)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 px-3 py-2.5 text-left transition-colors duration-300 ease-out hover:bg-primary/5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <WeatherIcon
                            code={item.icon}
                            size={20}
                            className="shrink-0 text-primary"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-base-content">
                                {item.cityName}
                              </span>
                              {item.mode === "mock" && (
                                <span className="rounded bg-base-200 px-1.5 py-0.5 text-[10px] text-muted">
                                  演示
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-muted">
                              <span className="truncate">{item.locationLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex shrink-0 items-center gap-1">
                                <Clock size={11} aria-hidden="true" />
                                {formatDateTime(item.queriedAt)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-serif text-base leading-tight font-semibold text-base-content">
                            {item.temp}°
                          </div>
                          <div className="text-[11.5px] text-muted">{item.text}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveHistory(item.id)}
                        aria-label={`删除 ${item.cityName} 的历史记录`}
                        title="删除此条记录"
                        className="flex shrink-0 cursor-pointer items-center border-l border-base-300/70 px-2.5 text-muted transition-colors duration-300 ease-out hover:bg-error/10 hover:text-error"
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {error && (
        <div className="alert alert-error block text-sm shadow-none" role="alert">
          <span>{error}</span>
        </div>
      )}

      {report?.warnings.map((w, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-[13.5px] text-base-content"
          role="status"
        >
          {w}
        </div>
      ))}

      {loading && !report ? (
        <section className="grid gap-[18px]" aria-busy="true" aria-label="正在加载天气数据">
          <div className="h-[176px] animate-pulse rounded-[18px] bg-base-200" />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-[92px] animate-pulse rounded-[14px] bg-base-200" />
            ))}
          </div>
        </section>
      ) : (
        report && (
          <>
            <section className={`${weatherSurfaceClass} flex flex-wrap items-stretch justify-between gap-6 rounded-[18px] border border-base-300 bg-base-200 bg-[radial-gradient(circle_at_90%_10%,color-mix(in_srgb,var(--color-primary)_12%,transparent),transparent_48%)] p-5 md:p-7`}>
              <div className="grid gap-3.5">
                <div className="flex flex-wrap items-center gap-2 text-primary">
                  <MapPin size={16} aria-hidden="true" />
                  <span className="font-serif text-[22px] font-semibold text-base-content">
                    {report.location.name}
                  </span>
                  <span className="text-[13px] text-muted">
                    {formatWeatherLocationLabel(report.location)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-[22px]">
                  <span className="font-serif text-[clamp(54px,7vw,72px)] leading-none font-semibold text-base-content">
                    {report.now.temp}°
                  </span>
                  <div className="flex items-center gap-3">
                    <WeatherIcon code={report.now.icon} size={34} className="text-primary" />
                    <div>
                      <div className="font-serif text-xl font-semibold">{report.now.text}</div>
                      <div className="text-[13.5px] text-muted">
                        体感 {report.now.feelsLike}°C
                        {todayForecast
                          ? ` · 今日 ${todayForecast.tempMin}° ~ ${todayForecast.tempMax}°C`
                          : ""}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-end gap-2 text-[13px] text-muted">
                {todayForecast && (
                  <div className="flex flex-wrap gap-4 text-base-content">
                    <span className="inline-flex items-center gap-1.5">
                      <Sunrise size={15} aria-hidden="true" /> 日出 {todayForecast.sunrise}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sunset size={15} aria-hidden="true" /> 日落 {todayForecast.sunset}
                    </span>
                  </div>
                )}
                <div>观测时间：{formatDateTime(report.now.obsTime)}</div>
                <div>
                  同步状态：{report.cached ? "命中服务端缓存" : "最新拉取"} · 城市 ID{" "}
                  <code className="font-mono">{report.location.id}</code>
                </div>
                {report.fxLink && (
                  <div>
                    <a className="btn btn-ghost btn-sm -ml-3 font-normal" href={report.fxLink} target="_blank" rel="noopener noreferrer">
                      在和风天气查看完整详情 →
                    </a>
                  </div>
                )}
              </div>
            </section>

            <section
              className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3.5"
              aria-label="核心气象指标"
            >
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Droplets size={15} aria-hidden="true" /> 相对湿度
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.humidity}%
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Wind size={15} aria-hidden="true" /> 风向风力
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.windDir} {report.now.windScale} 级
                </strong>
                <span className="inline-flex items-center gap-1 text-xs text-muted">
                  风速 {report.now.windSpeed} km/h
                </span>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Umbrella size={15} aria-hidden="true" /> 小时降水
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.precip} mm
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Gauge size={15} aria-hidden="true" /> 大气压强
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.pressure} hPa
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Eye size={15} aria-hidden="true" /> 能见度
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.vis} km
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Thermometer size={15} aria-hidden="true" /> 云量 / 坐标
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.cloud}%
                </strong>
                {report.location.lat && report.location.lon && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted">
                    <Compass size={12} aria-hidden="true" /> {Number(report.location.lat).toFixed(2)},{" "}
                    {Number(report.location.lon).toFixed(2)}
                  </span>
                )}
              </article>
            </section>

            {report.hourly.length > 0 && (
              <section className="grid gap-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="m-0 text-xl">未来逐小时预报</h2>
                  <span className="text-[13px] text-muted">按小时展示温度与降水概率</span>
                </div>
                <div className="grid auto-cols-[minmax(92px,1fr)] grid-flow-col gap-2.5 overflow-x-auto pb-1.5">
                  {report.hourly.map((h) => (
                    <div
                      key={h.fxTime}
                      className={`${weatherSurfaceClass} grid justify-items-center gap-1.5 rounded-[14px] border border-base-300 bg-base-100 px-2.5 py-3.5`}
                    >
                      <span className="text-[12.5px] text-muted">{formatHour(h.fxTime)}</span>
                      <WeatherIcon code={h.icon} size={22} className="text-primary" />
                      <strong className="font-serif text-lg">{h.temp}°</strong>
                      <span className="text-[12.5px]">{h.text}</span>
                      <span className="text-[11.5px] text-muted">降水 {h.pop}%</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {report.daily.length > 0 && (
              <section className="grid gap-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="m-0 text-xl">未来 7 日预报</h2>
                  <span className="text-[13px] text-muted">
                    区间条以本周最低温（{weekRange.min}°）至最高温（{weekRange.max}°）归一化
                  </span>
                </div>
                <div className="grid overflow-hidden rounded-2xl border border-base-300 bg-base-100 divide-y divide-base-300">
                  {report.daily.map((d, idx) => {
                    const span = Math.max(1, weekRange.max - weekRange.min);
                    const minVal = Number(d.tempMin);
                    const maxVal = Number(d.tempMax);
                    const leftPct = Number.isFinite(minVal)
                      ? ((minVal - weekRange.min) / span) * 100
                      : 0;
                    const widthPct =
                      Number.isFinite(minVal) && Number.isFinite(maxVal)
                        ? Math.max(8, ((maxVal - minVal) / span) * 100)
                        : 25;

                    return (
                      <div
                        key={d.fxDate}
                        className="grid grid-cols-2 items-center gap-2.5 px-[18px] py-3.5 transition-colors duration-300 ease-out hover:bg-primary/5 md:grid-cols-[96px_minmax(120px,1.2fr)_minmax(130px,1fr)_minmax(170px,1.4fr)] md:gap-3.5"
                      >
                        <div className="grid">
                          <strong>{formatWeekday(d.fxDate, idx)}</strong>
                          <span className="text-xs text-muted">{d.fxDate.slice(5)}</span>
                        </div>
                        <div className="inline-flex items-center gap-2 text-sm">
                          <WeatherIcon
                            code={d.iconDay}
                            size={20}
                            className="shrink-0 text-primary"
                          />
                          <span>
                            {d.textDay}
                            {d.textNight && d.textNight !== d.textDay ? ` 转 ${d.textNight}` : ""}
                          </span>
                        </div>
                        <div className="col-span-full flex flex-wrap gap-2.5 text-[12.5px] text-muted md:col-span-1">
                          <span>
                            {d.windDirDay} {d.windScaleDay} 级
                          </span>
                          <span>紫外线 {d.uvIndex}</span>
                        </div>
                        <div className="col-span-full flex items-center gap-2.5 text-[13px] md:col-span-1">
                          <span className="min-w-[30px] text-right text-muted">{d.tempMin}°</span>
                          <div
                            className="relative h-[7px] flex-1 overflow-hidden rounded-full bg-base-200"
                            aria-hidden="true"
                          >
                            <div
                              className="absolute inset-y-0 rounded-full bg-gradient-to-r from-info to-primary"
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            />
                          </div>
                          <span className="min-w-[30px] font-semibold">{d.tempMax}°</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <details className={`${weatherSurfaceClass} rounded-[14px] border border-base-300 bg-base-200 px-[18px] py-3.5 text-[13.5px]`}>
              <summary className="cursor-pointer font-semibold text-base-content">
                和风天气预留接口与配置说明（开发调试参考）
              </summary>
              <div className="mt-3 grid gap-2.5 text-muted">
                <p className="m-0">
                  前端只请求同源后端代理接口{" "}
                  <code className="font-mono text-base-content">GET {activeQueryUrl}</code>，由
                  Express 经由 <code className="font-mono text-base-content">X-QW-Api-Key</code>{" "}
                  请求头调用和风天气，不在浏览器暴露密钥。
                </p>
                <p className="m-0">
                  在项目根目录 <code className="font-mono text-base-content">.env</code>{" "}
                  中配置以下两项后重启 <code className="font-mono text-base-content">pnpm dev</code>
                  ，即可自动从离线演示模式切换为真实和风天气数据：
                </p>
                <pre className="m-0 overflow-x-auto rounded-[10px] border border-base-300 bg-base-100 px-3.5 py-3 text-base-content">
                  <code className="font-mono">{`QWEATHER_API_HOST=https://你的专属前缀.re.qweatherapi.com
QWEATHER_API_KEY=你的和风天气API_KEY`}</code>
                </pre>
                <p className="m-0">
                  配套接口：<code className="font-mono">GET /api/weather/status</code> ·{" "}
                  <code className="font-mono">GET /api/weather/cities?q=城市</code> ·{" "}
                  <code className="font-mono">GET /api/weather?city=城市&amp;refresh=1</code>
                </p>
              </div>
            </details>
          </>
        )
      )}
    </div>
  );
}
