export type WeatherCity = {
  id: string;
  name: string;
  adm1: string;
  adm2: string;
  country: string;
  lat: string;
  lon: string;
};

export type WeatherNow = {
  obsTime: string;
  temp: string;
  feelsLike: string;
  icon: string;
  text: string;
  windDir: string;
  windScale: string;
  windSpeed: string;
  humidity: string;
  precip: string;
  pressure: string;
  vis: string;
  cloud: string;
};

export type WeatherHourly = {
  fxTime: string;
  temp: string;
  icon: string;
  text: string;
  windDir: string;
  windScale: string;
  pop: string;
  humidity: string;
};

export type WeatherDaily = {
  fxDate: string;
  sunrise: string;
  sunset: string;
  tempMax: string;
  tempMin: string;
  iconDay: string;
  textDay: string;
  iconNight: string;
  textNight: string;
  windDirDay: string;
  windScaleDay: string;
  humidity: string;
  precip: string;
  uvIndex: string;
};

export type WeatherReport = {
  mode: "qweather" | "mock";
  provider: "qweather";
  configured: boolean;
  cached: boolean;
  fetchedAt: string;
  expiresAt: string;
  warnings: string[];
  location: WeatherCity;
  now: WeatherNow;
  hourly: WeatherHourly[];
  daily: WeatherDaily[];
  fxLink?: string;
};

export type WeatherStatus = {
  provider: "qweather";
  mode: "qweather" | "mock";
  configured: boolean;
  hostConfigured: boolean;
  mockFallback: boolean;
  cacheTtlMs: number;
  endpoints: {
    status: string;
    cities: string;
    weather: string;
  };
};

export type WeatherService = {
  getStatus: () => WeatherStatus;
  searchCities: (query: string) => Promise<{ mode: "qweather" | "mock"; items: WeatherCity[] }>;
  getWeather: (params: {
    city?: string;
    locationId?: string;
    refresh?: boolean;
  }) => Promise<WeatherReport>;
};

export class WeatherError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type FetchLike = typeof fetch;

type QWeatherGeoResponse = {
  code?: string;
  location?: Array<{
    id?: string;
    name?: string;
    adm1?: string;
    adm2?: string;
    country?: string;
    lat?: string;
    lon?: string;
  }>;
};

type QWeatherNowResponse = {
  code?: string;
  updateTime?: string;
  fxLink?: string;
  now?: Partial<WeatherNow>;
};

type QWeatherHourlyResponse = {
  code?: string;
  hourly?: Array<Partial<WeatherHourly>>;
};

type QWeatherDailyResponse = {
  code?: string;
  daily?: Array<Partial<WeatherDaily>>;
};

const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
const MAX_CACHE_ENTRIES = 64;

const PRESET_MOCK_CITIES: Array<{
  city: WeatherCity;
  baseTemp: number;
  feelsDelta: number;
  icon: string;
  text: string;
  humidity: number;
  windDir: string;
  windScale: string;
  windSpeed: number;
  pressure: number;
  vis: number;
  cloud: number;
}> = [
  {
    city: { id: "101210101", name: "杭州", adm1: "浙江省", adm2: "杭州", country: "中国", lat: "30.28746", lon: "120.15358" },
    baseTemp: 16, feelsDelta: -1, icon: "101", text: "多云", humidity: 64, windDir: "东北风", windScale: "3", windSpeed: 14, pressure: 1018, vis: 18, cloud: 45,
  },
  {
    city: { id: "101010100", name: "北京", adm1: "北京市", adm2: "北京", country: "中国", lat: "39.90499", lon: "116.40529" },
    baseTemp: 7, feelsDelta: -3, icon: "100", text: "晴", humidity: 32, windDir: "西北风", windScale: "3", windSpeed: 16, pressure: 1025, vis: 25, cloud: 10,
  },
  {
    city: { id: "101020100", name: "上海", adm1: "上海市", adm2: "上海", country: "中国", lat: "31.23171", lon: "121.47264" },
    baseTemp: 15, feelsDelta: -1, icon: "104", text: "阴", humidity: 70, windDir: "东风", windScale: "3", windSpeed: 15, pressure: 1019, vis: 15, cloud: 80,
  },
  {
    city: { id: "101280601", name: "深圳", adm1: "广东省", adm2: "深圳", country: "中国", lat: "22.54700", lon: "114.08595" },
    baseTemp: 23, feelsDelta: 1, icon: "100", text: "晴", humidity: 58, windDir: "东南风", windScale: "2", windSpeed: 10, pressure: 1014, vis: 22, cloud: 18,
  },
  {
    city: { id: "101270101", name: "成都", adm1: "四川省", adm2: "成都", country: "中国", lat: "30.65946", lon: "104.06574" },
    baseTemp: 13, feelsDelta: -1, icon: "305", text: "小雨", humidity: 82, windDir: "北风", windScale: "2", windSpeed: 8, pressure: 1016, vis: 9, cloud: 92,
  },
  {
    city: { id: "101280101", name: "广州", adm1: "广东省", adm2: "广州", country: "中国", lat: "23.12518", lon: "113.28064" },
    baseTemp: 22, feelsDelta: 0, icon: "101", text: "多云", humidity: 65, windDir: "南风", windScale: "2", windSpeed: 9, pressure: 1015, vis: 19, cloud: 40,
  },
  {
    city: { id: "101110101", name: "西安", adm1: "陕西省", adm2: "西安", country: "中国", lat: "34.26316", lon: "108.94802" },
    baseTemp: 10, feelsDelta: -2, icon: "101", text: "多云", humidity: 48, windDir: "东北风", windScale: "2", windSpeed: 11, pressure: 1022, vis: 16, cloud: 35,
  },
  {
    city: { id: "101200101", name: "武汉", adm1: "湖北省", adm2: "武汉", country: "中国", lat: "30.58435", lon: "114.29857" },
    baseTemp: 14, feelsDelta: -1, icon: "100", text: "晴", humidity: 55, windDir: "北风", windScale: "2", windSpeed: 10, pressure: 1020, vis: 20, cloud: 15,
  },
];

function normalizeHost(raw?: string): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

function mapQWeatherCode(code: string | undefined, scope: string): WeatherError {
  switch (code) {
    case "204":
    case "404":
      return new WeatherError(404, `未找到匹配的${scope}数据，请检查城市名称或 LocationID`);
    case "400":
      return new WeatherError(400, "天气查询参数不符合和风天气接口要求");
    case "401":
      return new WeatherError(502, "和风天气鉴权失败，请检查后端 QWEATHER_API_KEY 配置");
    case "402":
      return new WeatherError(429, "和风天气调用额度已达上限，请稍后再试");
    case "403":
      return new WeatherError(502, "和风天气接口无访问权限，请核对控制台订阅计划与专属 API Host");
    case "429":
      return new WeatherError(429, "和风天气请求过于频繁，请稍后重试");
    default:
      return new WeatherError(502, `和风天气上游服务返回异常状态（code: ${code ?? "unknown"}）`);
  }
}

function formatOffsetIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:00+08:00`;
}

function formatDateYmd(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function buildMockReport(
  cityQuery: string | undefined,
  locationId: string | undefined,
  nowDate: Date,
  cacheTtlMs: number,
): WeatherReport {
  const q = (cityQuery ?? "").trim();
  const matched =
    PRESET_MOCK_CITIES.find(
      (item) =>
        (locationId && item.city.id === locationId) ||
        (q && (item.city.name.includes(q) || item.city.adm1.includes(q) || q.includes(item.city.name))),
    ) ?? {
      ...PRESET_MOCK_CITIES[0],
      city: q
        ? {
            id: locationId || "101210101",
            name: q,
            adm1: "演示区域",
            adm2: q,
            country: "中国",
            lat: "30.28746",
            lon: "120.15358",
          }
        : PRESET_MOCK_CITIES[0].city,
    };

  const hourlyCurve = [0, 1, 2, 2, 1, 0, -1, -2, -3, -3, -2, -1];
  const hourly: WeatherHourly[] = hourlyCurve.map((delta, idx) => {
    const t = new Date(nowDate.getTime() + (idx + 1) * 3600 * 1000);
    const isRain = matched.icon.startsWith("3") || idx === 5;
    return {
      fxTime: formatOffsetIso(t),
      temp: String(matched.baseTemp + delta),
      icon: isRain ? "305" : matched.icon,
      text: isRain ? "小雨" : matched.text,
      windDir: matched.windDir,
      windScale: matched.windScale,
      pop: isRain ? "60" : String(10 + (idx % 3) * 5),
      humidity: String(Math.min(95, matched.humidity + (isRain ? 10 : idx % 5))),
    };
  });

  const dailyPresets = [
    { offsetMin: -4, offsetMax: 4, iconDay: matched.icon, textDay: matched.text, iconNight: "150", textNight: "晴", precip: matched.icon.startsWith("3") ? "3.2" : "0.0", uv: "5" },
    { offsetMin: -3, offsetMax: 5, iconDay: "100", textDay: "晴", iconNight: "150", textNight: "晴", precip: "0.0", uv: "7" },
    { offsetMin: -2, offsetMax: 3, iconDay: "101", textDay: "多云", iconNight: "151", textNight: "多云", precip: "0.0", uv: "5" },
    { offsetMin: -3, offsetMax: 1, iconDay: "305", textDay: "小雨", iconNight: "305", textNight: "小雨", precip: "6.4", uv: "2" },
    { offsetMin: -5, offsetMax: 2, iconDay: "104", textDay: "阴", iconNight: "151", textNight: "多云", precip: "0.4", uv: "3" },
    { offsetMin: -4, offsetMax: 4, iconDay: "101", textDay: "多云", iconNight: "150", textNight: "晴", precip: "0.0", uv: "6" },
    { offsetMin: -3, offsetMax: 6, iconDay: "100", textDay: "晴", iconNight: "150", textNight: "晴", precip: "0.0", uv: "7" },
  ];

  const daily: WeatherDaily[] = dailyPresets.map((preset, idx) => {
    const d = new Date(nowDate.getTime() + idx * 24 * 3600 * 1000);
    return {
      fxDate: formatDateYmd(d),
      sunrise: "06:42",
      sunset: "17:18",
      tempMax: String(matched.baseTemp + preset.offsetMax),
      tempMin: String(matched.baseTemp + preset.offsetMin),
      iconDay: preset.iconDay,
      textDay: preset.textDay,
      iconNight: preset.iconNight,
      textNight: preset.textNight,
      windDirDay: matched.windDir,
      windScaleDay: matched.windScale,
      humidity: String(matched.humidity),
      precip: preset.precip,
      uvIndex: preset.uv,
    };
  });

  const fetchedAt = nowDate.toISOString();
  const expiresAt = new Date(nowDate.getTime() + cacheTtlMs).toISOString();

  return {
    mode: "mock",
    provider: "qweather",
    configured: false,
    cached: false,
    fetchedAt,
    expiresAt,
    warnings: [
      "当前后端尚未配置 QWEATHER_API_KEY 与 QWEATHER_API_HOST，正在展示符合和风天气 v7 契约的离线演示数据。配置 .env 后无需修改前端代码即可自动切换为实时天气。",
    ],
    location: matched.city,
    now: {
      obsTime: formatOffsetIso(nowDate),
      temp: String(matched.baseTemp),
      feelsLike: String(matched.baseTemp + matched.feelsDelta),
      icon: matched.icon,
      text: matched.text,
      windDir: matched.windDir,
      windScale: matched.windScale,
      windSpeed: String(matched.windSpeed),
      humidity: String(matched.humidity),
      precip: matched.icon.startsWith("3") ? "1.2" : "0.0",
      pressure: String(matched.pressure),
      vis: String(matched.vis),
      cloud: String(matched.cloud),
    },
    hourly,
    daily,
  };
}

export function createWeatherService(options?: {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
  now?: () => Date;
}): WeatherService {
  const env = options?.env ?? process.env;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const now = options?.now ?? (() => new Date());

  const apiKey = (env.QWEATHER_API_KEY ?? "").trim();
  const apiHost = normalizeHost(env.QWEATHER_API_HOST);
  const geoHost = normalizeHost(env.QWEATHER_GEO_HOST) || apiHost;
  const mockFallback = (env.WEATHER_MOCK_FALLBACK ?? "true").toLowerCase() !== "false";
  const cacheTtlMs = parsePositiveInt(env.WEATHER_CACHE_TTL_MS, DEFAULT_CACHE_TTL_MS);
  const configured = Boolean(apiKey && apiHost);

  const cache = new Map<string, { expiresAtMs: number; report: WeatherReport }>();

  async function requestJson<T>(url: string): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: {
          "X-QW-Api-Key": apiKey,
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      const text = await response.text();
      let payload: T;
      try {
        payload = JSON.parse(text) as T;
      } catch {
        throw new WeatherError(502, `和风天气返回了无法解析的响应（HTTP ${response.status}）`);
      }
      if (!response.ok) {
        const code = (payload as { code?: string; error?: { status?: number } }).code;
        if (code) throw mapQWeatherCode(code, "天气");
        if (response.status === 401 || response.status === 403)
          throw mapQWeatherCode(String(response.status), "天气");
        if (response.status === 429) throw mapQWeatherCode("429", "天气");
        throw new WeatherError(502, `和风天气服务响应异常（HTTP ${response.status}）`);
      }
      return payload;
    } catch (error) {
      if (error instanceof WeatherError) throw error;
      if ((error as { name?: string })?.name === "AbortError") {
        throw new WeatherError(504, "请求和风天气超时，请稍后重试");
      }
      throw new WeatherError(502, "无法连接到和风天气服务，请检查网络或 API Host 配置");
    } finally {
      clearTimeout(timer);
    }
  }

  function putCache(key: string, report: WeatherReport, expiresAtMs: number) {
    if (cache.size >= MAX_CACHE_ENTRIES) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }
    cache.set(key, { report, expiresAtMs });
  }

  function getStatus(): WeatherStatus {
    return {
      provider: "qweather",
      mode: configured ? "qweather" : "mock",
      configured,
      hostConfigured: Boolean(apiHost),
      mockFallback,
      cacheTtlMs,
      endpoints: {
        status: "/api/weather/status",
        cities: "/api/weather/cities?q=杭州",
        weather: "/api/weather?city=杭州",
      },
    };
  }

  async function searchCities(query: string): Promise<{ mode: "qweather" | "mock"; items: WeatherCity[] }> {
    const q = query.trim();
    if (!configured) {
      if (!mockFallback) {
        throw new WeatherError(503, "未配置和风天气 QWEATHER_API_KEY 或 QWEATHER_API_HOST");
      }
      const items = PRESET_MOCK_CITIES.map((item) => item.city).filter(
        (c) => c.name.includes(q) || c.adm1.includes(q) || c.adm2.includes(q),
      );
      return { mode: "mock", items };
    }

    const url = `${geoHost}/geo/v2/city/lookup?location=${encodeURIComponent(q)}&number=8&lang=zh`;
    const data = await requestJson<QWeatherGeoResponse>(url);
    if (data.code === "404" || data.code === "204") {
      return { mode: "qweather", items: [] };
    }
    if (data.code !== "200") {
      throw mapQWeatherCode(data.code, "城市");
    }

    const items: WeatherCity[] = (data.location ?? [])
      .filter((item) => item.id && item.name)
      .map((item) => ({
        id: String(item.id),
        name: String(item.name),
        adm1: String(item.adm1 ?? ""),
        adm2: String(item.adm2 ?? ""),
        country: String(item.country ?? ""),
        lat: String(item.lat ?? ""),
        lon: String(item.lon ?? ""),
      }));
    return { mode: "qweather", items };
  }

  async function getWeather(params: {
    city?: string;
    locationId?: string;
    refresh?: boolean;
  }): Promise<WeatherReport> {
    const currentNow = now();
    const nowMs = currentNow.getTime();
    const cityName = (params.city ?? "").trim() || "杭州";
    const locationId = (params.locationId ?? "").trim();

    if (!configured) {
      if (!mockFallback) {
        throw new WeatherError(503, "未配置和风天气 QWEATHER_API_KEY 或 QWEATHER_API_HOST");
      }
      return buildMockReport(cityName, locationId || undefined, currentNow, cacheTtlMs);
    }

    const cacheKey = locationId ? `id:${locationId}` : `city:${cityName.toLowerCase()}`;
    if (!params.refresh) {
      const hit = cache.get(cacheKey);
      if (hit && hit.expiresAtMs > nowMs) {
        return { ...hit.report, cached: true };
      }
    }

    let resolvedCity: WeatherCity;
    if (locationId) {
      // 如果传入了 locationId，尝试补充城市元数据；失败时不阻塞实时天气查询
      const lookup = await searchCities(locationId).catch(() => ({ mode: "qweather" as const, items: [] }));
      resolvedCity = lookup.items[0] ?? {
        id: locationId,
        name: cityName,
        adm1: "",
        adm2: "",
        country: "",
        lat: "",
        lon: "",
      };
    } else {
      const lookup = await searchCities(cityName);
      if (!lookup.items.length) {
        throw new WeatherError(404, `未找到城市“${cityName}”，请尝试输入常见城市或区县名`);
      }
      resolvedCity = lookup.items[0];
    }

    const targetLoc = encodeURIComponent(resolvedCity.id);
    const [nowRes, hourlyRes, dailyRes] = await Promise.allSettled([
      requestJson<QWeatherNowResponse>(`${apiHost}/v7/weather/now?location=${targetLoc}&lang=zh`),
      requestJson<QWeatherHourlyResponse>(`${apiHost}/v7/weather/24h?location=${targetLoc}&lang=zh`),
      requestJson<QWeatherDailyResponse>(`${apiHost}/v7/weather/7d?location=${targetLoc}&lang=zh`),
    ]);

    if (nowRes.status === "rejected") {
      throw nowRes.reason;
    }
    if (nowRes.value.code !== "200" || !nowRes.value.now) {
      throw mapQWeatherCode(nowRes.value.code, "实时天气");
    }

    const warnings: string[] = [];
    let hourly: WeatherHourly[] = [];
    if (hourlyRes.status === "fulfilled" && hourlyRes.value.code === "200") {
      hourly = (hourlyRes.value.hourly ?? []).slice(0, 12).map((h) => ({
        fxTime: String(h.fxTime ?? ""),
        temp: String(h.temp ?? "--"),
        icon: String(h.icon ?? "999"),
        text: String(h.text ?? "未知"),
        windDir: String(h.windDir ?? "--"),
        windScale: String(h.windScale ?? "--"),
        pop: String(h.pop ?? "0"),
        humidity: String(h.humidity ?? "--"),
      }));
    } else {
      warnings.push("逐小时预报（/v7/weather/24h）暂未获取到数据，已自动保留实时天气展示。");
    }

    let daily: WeatherDaily[] = [];
    if (dailyRes.status === "fulfilled" && dailyRes.value.code === "200") {
      daily = (dailyRes.value.daily ?? []).slice(0, 7).map((d) => ({
        fxDate: String(d.fxDate ?? ""),
        sunrise: String(d.sunrise ?? "--:--"),
        sunset: String(d.sunset ?? "--:--"),
        tempMax: String(d.tempMax ?? "--"),
        tempMin: String(d.tempMin ?? "--"),
        iconDay: String(d.iconDay ?? "999"),
        textDay: String(d.textDay ?? "未知"),
        iconNight: String(d.iconNight ?? "999"),
        textNight: String(d.textNight ?? "未知"),
        windDirDay: String(d.windDirDay ?? "--"),
        windScaleDay: String(d.windScaleDay ?? "--"),
        humidity: String(d.humidity ?? "--"),
        precip: String(d.precip ?? "0.0"),
        uvIndex: String(d.uvIndex ?? "--"),
      }));
    } else {
      warnings.push("未来 7 天预报（/v7/weather/7d）暂未获取到数据，请核对当前和风天气订阅权限。");
    }

    const rawNow = nowRes.value.now;
    const expiresAtMs = nowMs + cacheTtlMs;
    const report: WeatherReport = {
      mode: "qweather",
      provider: "qweather",
      configured: true,
      cached: false,
      fetchedAt: currentNow.toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      warnings,
      location: resolvedCity,
      now: {
        obsTime: String(rawNow.obsTime ?? nowRes.value.updateTime ?? currentNow.toISOString()),
        temp: String(rawNow.temp ?? "--"),
        feelsLike: String(rawNow.feelsLike ?? "--"),
        icon: String(rawNow.icon ?? "999"),
        text: String(rawNow.text ?? "未知"),
        windDir: String(rawNow.windDir ?? "--"),
        windScale: String(rawNow.windScale ?? "--"),
        windSpeed: String(rawNow.windSpeed ?? "--"),
        humidity: String(rawNow.humidity ?? "--"),
        precip: String(rawNow.precip ?? "0.0"),
        pressure: String(rawNow.pressure ?? "--"),
        vis: String(rawNow.vis ?? "--"),
        cloud: String(rawNow.cloud ?? "--"),
      },
      hourly,
      daily,
      fxLink: nowRes.value.fxLink,
    };

    putCache(cacheKey, report, expiresAtMs);
    putCache(`id:${resolvedCity.id}`, report, expiresAtMs);
    return report;
  }

  return { getStatus, searchCities, getWeather };
}
