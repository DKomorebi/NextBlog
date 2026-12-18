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
import {
  HOT_CITY_ITEMS,
  formatLocaleDateTime,
  formatLocaleHour,
  formatLocaleWeekday,
} from "@/lib/i18n";
import { useI18n } from "@/components/language-provider";
import { weatherParsers } from "@/lib/search-params";
import type { WeatherCity, WeatherHistoryItem, WeatherReport } from "@/types/weather";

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

export function WeatherPage() {
  const { locale, t } = useI18n();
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
      const data = await res.json().catch(() => ({ message: t.weather.serviceError }));
      if (!res.ok) {
        throw new Error(data.details?.join("；") || data.message || t.weather.fetchFailed);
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
      setError((e as Error).message || t.weather.fetchFailed);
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
            {t.weather.kicker}
          </p>
          <h1 className="m-0">{t.weather.title}</h1>
          <p className="mt-2 mb-0 text-[15px] text-muted">{t.weather.lead}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {report && (
            <span
              className={`badge ${report.mode === "qweather" ? "badge-primary" : "badge-outline"}`}
            >
              {report.mode === "qweather" ? t.weather.liveBadge : t.weather.mockBadge}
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
            {t.weather.refresh}
          </button>
        </div>
      </section>

      <section className="grid gap-3" aria-label={t.weather.searchSectionAria}>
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
              placeholder={t.weather.inputPlaceholder}
              maxLength={60}
              aria-label={t.weather.inputAria}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary h-[46px] font-medium"
            disabled={loading || searching || !inputCity.trim()}
          >
            {searching ? t.weather.searching : t.weather.searchBtn}
          </button>
        </form>

        <div className="flex flex-wrap gap-2" role="group" aria-label={t.weather.hotCitiesAria}>
          {HOT_CITY_ITEMS.map((item) => (
            <button
              key={item.query}
              type="button"
              className={chipClass(activeCity === item.query)}
              onClick={() => {
                setCandidates([]);
                if (urlQuery.city === item.query && !urlQuery.locationId) {
                  void loadWeather({ city: item.query });
                } else {
                  void setUrlQuery({ city: item.query, locationId: null });
                }
              }}
            >
              {locale === "ja" ? item.ja : item.zh}
            </button>
          ))}
        </div>

        {candidates.length > 1 && (
          <div
            className="grid gap-2 rounded-xl border border-base-300 bg-base-200 px-3.5 py-3"
            role="region"
            aria-label={t.weather.candidatesAria}
          >
            <span className="text-[13px] text-muted">{t.weather.candidatesLabel}</span>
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
            aria-label={t.weather.historyAria}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-base-content">
                  <History size={15} className="text-primary" aria-hidden="true" />
                  {t.weather.historyTitle}
                </span>
                <span className="badge badge-sm badge-ghost font-mono text-xs text-muted">
                  {history.length}/{MAX_WEATHER_HISTORY}
                </span>
                <span className="text-xs text-muted">{t.weather.historyHint}</span>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  className="btn btn-xs btn-ghost inline-flex items-center gap-1 text-muted hover:text-error"
                  onClick={handleClearHistory}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  {t.weather.clearHistory}
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="m-0 text-[13px] text-muted">{t.weather.emptyHistory}</p>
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
                                  {t.weather.mockTag}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-muted">
                              <span className="truncate">{item.locationLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex shrink-0 items-center gap-1">
                                <Clock size={11} aria-hidden="true" />
                                {formatLocaleDateTime(item.queriedAt, locale)}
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
                        aria-label={t.weather.deleteHistoryAria(item.cityName)}
                        title={t.weather.deleteHistoryTitle}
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
        <section className="grid gap-[18px]" aria-busy="true" aria-label={t.weather.loadingAria}>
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
            <section
              className={`${weatherSurfaceClass} flex flex-wrap items-stretch justify-between gap-6 rounded-[18px] border border-base-300 bg-base-200 bg-[radial-gradient(circle_at_90%_10%,color-mix(in_srgb,var(--color-primary)_12%,transparent),transparent_48%)] p-5 md:p-7`}
            >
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
                        {t.weather.feelsLike(
                          report.now.feelsLike,
                          todayForecast
                            ? { min: todayForecast.tempMin, max: todayForecast.tempMax }
                            : undefined,
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-end gap-2 text-[13px] text-muted">
                {todayForecast && (
                  <div className="flex flex-wrap gap-4 text-base-content">
                    <span className="inline-flex items-center gap-1.5">
                      <Sunrise size={15} aria-hidden="true" /> {t.weather.sunrise}{" "}
                      {todayForecast.sunrise}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sunset size={15} aria-hidden="true" /> {t.weather.sunset}{" "}
                      {todayForecast.sunset}
                    </span>
                  </div>
                )}
                <div>
                  {t.weather.obsTime}
                  {formatLocaleDateTime(report.now.obsTime, locale)}
                </div>
                <div>
                  {t.weather.syncStatus}
                  {report.cached ? t.weather.cacheHit : t.weather.freshFetch} · {t.weather.cityId}{" "}
                  <code className="font-mono">{report.location.id}</code>
                </div>
                {report.fxLink && (
                  <div>
                    <a
                      className="btn btn-ghost btn-sm -ml-3 font-normal"
                      href={report.fxLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t.weather.viewOnQWeather}
                    </a>
                  </div>
                )}
              </div>
            </section>

            <section
              className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3.5"
              aria-label={t.weather.metricsAria}
            >
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Droplets size={15} aria-hidden="true" /> {t.weather.humidity}
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.humidity}%
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Wind size={15} aria-hidden="true" /> {t.weather.wind}
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.windDir} {report.now.windScale} {t.weather.windScaleUnit}
                </strong>
                <span className="inline-flex items-center gap-1 text-xs text-muted">
                  {t.weather.windSpeed(report.now.windSpeed)}
                </span>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Umbrella size={15} aria-hidden="true" /> {t.weather.precip}
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.precip} mm
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Gauge size={15} aria-hidden="true" /> {t.weather.pressure}
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.pressure} hPa
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Eye size={15} aria-hidden="true" /> {t.weather.visibility}
                </span>
                <strong className="font-serif text-xl font-semibold text-base-content">
                  {report.now.vis} km
                </strong>
              </article>
              <article className={metricCardClass}>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                  <Thermometer size={15} aria-hidden="true" /> {t.weather.cloudCoord}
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
                  <h2 className="m-0 text-xl">{t.weather.hourlyTitle}</h2>
                  <span className="text-[13px] text-muted">{t.weather.hourlySub}</span>
                </div>
                <div className="grid auto-cols-[minmax(92px,1fr)] grid-flow-col gap-2.5 overflow-x-auto pb-1.5">
                  {report.hourly.map((h) => (
                    <div
                      key={h.fxTime}
                      className={`${weatherSurfaceClass} grid justify-items-center gap-1.5 rounded-[14px] border border-base-300 bg-base-100 px-2.5 py-3.5`}
                    >
                      <span className="text-[12.5px] text-muted">
                        {formatLocaleHour(h.fxTime, locale)}
                      </span>
                      <WeatherIcon code={h.icon} size={22} className="text-primary" />
                      <strong className="font-serif text-lg">{h.temp}°</strong>
                      <span className="text-[12.5px]">{h.text}</span>
                      <span className="text-[11.5px] text-muted">{t.weather.pop(h.pop)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {report.daily.length > 0 && (
              <section className="grid gap-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="m-0 text-xl">{t.weather.dailyTitle}</h2>
                  <span className="text-[13px] text-muted">
                    {t.weather.dailySub(weekRange.min, weekRange.max)}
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
                          <strong>{formatLocaleWeekday(d.fxDate, idx, locale)}</strong>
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
                            {d.textNight && d.textNight !== d.textDay
                              ? ` ${t.weather.turnTo} ${d.textNight}`
                              : ""}
                          </span>
                        </div>
                        <div className="col-span-full flex flex-wrap gap-2.5 text-[12.5px] text-muted md:col-span-1">
                          <span>
                            {d.windDirDay} {d.windScaleDay} {t.weather.windScaleUnit}
                          </span>
                          <span>{t.weather.uvIndex(d.uvIndex)}</span>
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

            <details
              className={`${weatherSurfaceClass} rounded-[14px] border border-base-300 bg-base-200 px-[18px] py-3.5 text-[13.5px]`}
            >
              <summary className="cursor-pointer font-semibold text-base-content">
                {t.weather.devSummary}
              </summary>
              <div className="mt-3 grid gap-2.5 text-muted">
                <p className="m-0">
                  {t.weather.devLine1Prefix}{" "}
                  <code className="font-mono text-base-content">GET {activeQueryUrl}</code>
                  {t.weather.devLine1Middle}{" "}
                  <code className="font-mono text-base-content">X-QW-Api-Key</code>{" "}
                  {t.weather.devLine1Suffix}
                </p>
                <p className="m-0">
                  {t.weather.devLine2Prefix}{" "}
                  <code className="font-mono text-base-content">.env</code>{" "}
                  {t.weather.devLine2Middle}{" "}
                  <code className="font-mono text-base-content">pnpm dev</code>
                  {t.weather.devLine2Suffix}
                </p>
                <pre className="m-0 overflow-x-auto rounded-[10px] border border-base-300 bg-base-100 px-3.5 py-3 text-base-content">
                  <code className="font-mono">{`QWEATHER_API_HOST=https://your-prefix.re.qweatherapi.com
QWEATHER_API_KEY=your-qweather-api-key`}</code>
                </pre>
                <p className="m-0">
                  {t.weather.devEndpointsPrefix}
                  <code className="font-mono">GET /api/weather/status</code> ·{" "}
                  <code className="font-mono">GET /api/weather/cities?q=杭州</code> ·{" "}
                  <code className="font-mono">GET /api/weather?city=杭州&amp;refresh=1</code>
                </p>
              </div>
            </details>
          </>
        )
      )}
    </div>
  );
}
