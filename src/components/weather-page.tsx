"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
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
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Umbrella,
  Wind,
} from "lucide-react";
import type { WeatherCity, WeatherReport } from "@/types/weather";

const HOT_CITIES = ["杭州", "北京", "上海", "深圳", "成都", "广州", "西安", "武汉"];
const STORAGE_KEY = "fieldnotes.weather.lastCity";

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

function formatLocationLabel(city: WeatherCity): string {
  const parts = [city.adm1, city.adm2, city.name].filter(Boolean);
  return Array.from(new Set(parts)).join(" · ");
}

export function WeatherPage() {
  const [inputCity, setInputCity] = useState("杭州");
  const [activeCity, setActiveCity] = useState("杭州");
  const [activeLocationId, setActiveLocationId] = useState<string | undefined>(undefined);
  const [report, setReport] = useState<WeatherReport | null>(null);
  const [candidates, setCandidates] = useState<WeatherCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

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
      try {
        localStorage.setItem(STORAGE_KEY, typed.location.name);
      } catch {
        // 忽略受限存储环境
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
    let initial = "杭州";
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && saved.trim()) initial = saved.trim();
    } catch {
      // 忽略受限存储环境
    }
    setInputCity(initial);
    void loadWeather({ city: initial });
    return () => abortRef.current?.abort();
  }, []);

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
        await loadWeather({ city: first.name, locationId: first.id });
      } else {
        await loadWeather({ city: q });
      }
    } finally {
      setSearching(false);
    }
  }

  function handleSelectCity(city: WeatherCity) {
    setCandidates([]);
    void loadWeather({ city: city.name, locationId: city.id });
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
    <div className="weather-page">
      <section className="weather-head">
        <div>
          <p className="weather-kicker">QWeather · 后端代理接入</p>
          <h1>今日天色</h1>
          <p className="weather-lead">
            通过 Express 代理调用和风天气 v7 接口，展示实时气象、逐小时变化与未来七日预报。
          </p>
        </div>
        <div className="weather-head-actions">
          {report && (
            <span
              className={`badge ${report.mode === "qweather" ? "badge-primary" : "badge-outline"}`}
            >
              {report.mode === "qweather" ? "和风天气实时" : "离线演示模式"}
            </span>
          )}
          <button
            type="button"
            className="btn btn-sm btn-ghost weather-refresh-btn"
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

      <section className="weather-toolbar" aria-label="城市查询">
        <form className="weather-search-form" onSubmit={handleSearch}>
          <div className="search weather-search-input">
            <Search size={16} className="search-icon" aria-hidden="true" />
            <input
              type="search"
              className="input input-bordered w-full"
              value={inputCity}
              onChange={(e) => setInputCity(e.target.value)}
              placeholder="输入城市或区县名称，例如：杭州、西湖、北京..."
              maxLength={60}
              aria-label="城市名称"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || searching || !inputCity.trim()}
          >
            {searching ? "检索中..." : "查询天气"}
          </button>
        </form>

        <div className="weather-hot-cities" role="group" aria-label="热门城市快捷切换">
          {HOT_CITIES.map((city) => (
            <button
              key={city}
              type="button"
              className={`weather-chip ${activeCity === city ? "active" : ""}`}
              onClick={() => {
                setCandidates([]);
                void loadWeather({ city });
              }}
            >
              {city}
            </button>
          ))}
        </div>

        {candidates.length > 1 && (
          <div className="weather-candidates" role="region" aria-label="匹配城市候选">
            <span className="weather-candidates-label">匹配到多个地区，可精确选择：</span>
            <div className="weather-candidates-list">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`weather-chip ${activeLocationId === c.id ? "active" : ""}`}
                  onClick={() => handleSelectCity(c)}
                >
                  {formatLocationLabel(c)}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="alert alert-error weather-alert" role="alert">
          <span>{error}</span>
        </div>
      )}

      {report?.warnings.map((w, idx) => (
        <div key={idx} className="weather-notice" role="status">
          {w}
        </div>
      ))}

      {loading && !report ? (
        <section className="weather-skeleton" aria-busy="true" aria-label="正在加载天气数据">
          <div className="weather-skeleton-hero" />
          <div className="weather-metrics-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="weather-skeleton-card" />
            ))}
          </div>
        </section>
      ) : (
        report && (
          <>
            <section className="weather-hero-card">
              <div className="weather-hero-main">
                <div className="weather-location-row">
                  <MapPin size={16} aria-hidden="true" />
                  <span className="weather-city-name">{report.location.name}</span>
                  <span className="weather-city-sub">{formatLocationLabel(report.location)}</span>
                </div>
                <div className="weather-temp-row">
                  <span className="weather-temp-value">{report.now.temp}°</span>
                  <div className="weather-condition">
                    <WeatherIcon code={report.now.icon} size={34} className="weather-main-icon" />
                    <div>
                      <div className="weather-condition-text">{report.now.text}</div>
                      <div className="weather-feels">
                        体感 {report.now.feelsLike}°C
                        {todayForecast
                          ? ` · 今日 ${todayForecast.tempMin}° ~ ${todayForecast.tempMax}°C`
                          : ""}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="weather-hero-meta">
                {todayForecast && (
                  <div className="weather-sun-row">
                    <span>
                      <Sunrise size={15} aria-hidden="true" /> 日出 {todayForecast.sunrise}
                    </span>
                    <span>
                      <Sunset size={15} aria-hidden="true" /> 日落 {todayForecast.sunset}
                    </span>
                  </div>
                )}
                <div className="weather-meta-line">
                  观测时间：{formatDateTime(report.now.obsTime)}
                </div>
                <div className="weather-meta-line">
                  同步状态：{report.cached ? "命中服务端缓存" : "最新拉取"} · 城市 ID{" "}
                  <code>{report.location.id}</code>
                </div>
                {report.fxLink && (
                  <div className="weather-meta-line">
                    <a href={report.fxLink} target="_blank" rel="noopener noreferrer">
                      在和风天气查看完整详情 →
                    </a>
                  </div>
                )}
              </div>
            </section>

            <section className="weather-metrics-grid" aria-label="核心气象指标">
              <article className="weather-metric-card">
                <span className="weather-metric-label">
                  <Droplets size={15} aria-hidden="true" /> 相对湿度
                </span>
                <strong className="weather-metric-value">{report.now.humidity}%</strong>
              </article>
              <article className="weather-metric-card">
                <span className="weather-metric-label">
                  <Wind size={15} aria-hidden="true" /> 风向风力
                </span>
                <strong className="weather-metric-value">
                  {report.now.windDir} {report.now.windScale} 级
                </strong>
                <span className="weather-metric-sub">风速 {report.now.windSpeed} km/h</span>
              </article>
              <article className="weather-metric-card">
                <span className="weather-metric-label">
                  <Umbrella size={15} aria-hidden="true" /> 小时降水
                </span>
                <strong className="weather-metric-value">{report.now.precip} mm</strong>
              </article>
              <article className="weather-metric-card">
                <span className="weather-metric-label">
                  <Gauge size={15} aria-hidden="true" /> 大气压强
                </span>
                <strong className="weather-metric-value">{report.now.pressure} hPa</strong>
              </article>
              <article className="weather-metric-card">
                <span className="weather-metric-label">
                  <Eye size={15} aria-hidden="true" /> 能见度
                </span>
                <strong className="weather-metric-value">{report.now.vis} km</strong>
              </article>
              <article className="weather-metric-card">
                <span className="weather-metric-label">
                  <Thermometer size={15} aria-hidden="true" /> 云量 / 坐标
                </span>
                <strong className="weather-metric-value">{report.now.cloud}%</strong>
                {report.location.lat && report.location.lon && (
                  <span className="weather-metric-sub">
                    <Compass size={12} aria-hidden="true" /> {Number(report.location.lat).toFixed(2)},{" "}
                    {Number(report.location.lon).toFixed(2)}
                  </span>
                )}
              </article>
            </section>

            {report.hourly.length > 0 && (
              <section className="weather-section">
                <div className="weather-section-head">
                  <h2>未来逐小时预报</h2>
                  <span>按小时展示温度与降水概率</span>
                </div>
                <div className="weather-hourly-strip">
                  {report.hourly.map((h) => (
                    <div key={h.fxTime} className="weather-hourly-item">
                      <span className="weather-hourly-time">{formatHour(h.fxTime)}</span>
                      <WeatherIcon code={h.icon} size={22} className="weather-hourly-icon" />
                      <strong className="weather-hourly-temp">{h.temp}°</strong>
                      <span className="weather-hourly-text">{h.text}</span>
                      <span className="weather-hourly-pop">降水 {h.pop}%</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {report.daily.length > 0 && (
              <section className="weather-section">
                <div className="weather-section-head">
                  <h2>未来 7 日预报</h2>
                  <span>区间条以本周最低温（{weekRange.min}°）至最高温（{weekRange.max}°）归一化</span>
                </div>
                <div className="weather-daily-list">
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
                      <div key={d.fxDate} className="weather-daily-row">
                        <div className="weather-daily-date">
                          <strong>{formatWeekday(d.fxDate, idx)}</strong>
                          <span>{d.fxDate.slice(5)}</span>
                        </div>
                        <div className="weather-daily-cond">
                          <WeatherIcon code={d.iconDay} size={20} className="weather-daily-icon" />
                          <span>
                            {d.textDay}
                            {d.textNight && d.textNight !== d.textDay ? ` 转 ${d.textNight}` : ""}
                          </span>
                        </div>
                        <div className="weather-daily-extra">
                          <span>
                            {d.windDirDay} {d.windScaleDay} 级
                          </span>
                          <span>紫外线 {d.uvIndex}</span>
                        </div>
                        <div className="weather-temp-bar-wrap">
                          <span className="weather-temp-min">{d.tempMin}°</span>
                          <div className="weather-temp-track" aria-hidden="true">
                            <div
                              className="weather-temp-fill"
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            />
                          </div>
                          <span className="weather-temp-max">{d.tempMax}°</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <details className="weather-dev-panel">
              <summary>和风天气预留接口与配置说明（开发调试参考）</summary>
              <div className="weather-dev-body">
                <p>
                  前端只请求同源后端代理接口 <code>GET {activeQueryUrl}</code>，由 Express
                  经由 <code>X-QW-Api-Key</code> 请求头调用和风天气，不在浏览器暴露密钥。
                </p>
                <p>
                  在项目根目录 <code>.env</code> 中配置以下两项后重启 <code>pnpm dev</code>
                  ，即可自动从离线演示模式切换为真实和风天气数据：
                </p>
                <pre>
                  <code>{`QWEATHER_API_HOST=https://你的专属前缀.re.qweatherapi.com
QWEATHER_API_KEY=你的和风天气API_KEY`}</code>
                </pre>
                <p className="weather-dev-links">
                  配套接口：<code>GET /api/weather/status</code> ·{" "}
                  <code>GET /api/weather/cities?q=城市</code> ·{" "}
                  <code>GET /api/weather?city=城市&amp;refresh=1</code>
                </p>
              </div>
            </details>
          </>
        )
      )}
    </div>
  );
}
