import type { WeatherCity, WeatherHistoryItem, WeatherReport } from "@/types/weather";

export const WEATHER_HISTORY_STORAGE_KEY = "dimo.weather.history";
export const LEGACY_WEATHER_HISTORY_STORAGE_KEY = "fieldnotes.weather.history";
export const LEGACY_LAST_CITY_STORAGE_KEY = "fieldnotes.weather.lastCity";
export const MAX_WEATHER_HISTORY = 10;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function formatWeatherLocationLabel(
  city: Pick<WeatherCity, "adm1" | "adm2" | "name">,
): string {
  const parts = [city.adm1, city.adm2, city.name]
    .map((part) => part.trim())
    .filter(Boolean);
  return Array.from(new Set(parts)).join(" · ");
}

export function buildWeatherHistoryKey(
  location: Pick<WeatherCity, "id" | "name">,
): string {
  const id = location.id.trim();
  if (id) return `id:${id}`;
  return `city:${location.name.trim().toLowerCase()}`;
}

export function createWeatherHistoryItem(
  report: WeatherReport,
  queriedAt: Date = new Date(),
): WeatherHistoryItem {
  const locationId = report.location.id.trim();
  const cityName = report.location.name.trim() || "未知城市";
  const label = formatWeatherLocationLabel(report.location) || cityName;

  return {
    id: buildWeatherHistoryKey({ id: locationId, name: cityName }),
    locationId,
    cityName,
    locationLabel: label,
    temp: report.now.temp,
    text: report.now.text,
    icon: report.now.icon,
    mode: report.mode,
    queriedAt: queriedAt.toISOString(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sanitizeHistoryItem(raw: unknown): WeatherHistoryItem | null {
  if (!isRecord(raw)) return null;

  const cityName = typeof raw.cityName === "string" ? raw.cityName.trim() : "";
  if (!cityName) return null;

  const locationId = typeof raw.locationId === "string" ? raw.locationId.trim() : "";
  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim()
      : buildWeatherHistoryKey({ id: locationId, name: cityName });
  const locationLabel =
    typeof raw.locationLabel === "string" && raw.locationLabel.trim()
      ? raw.locationLabel.trim()
      : cityName;
  const temp = typeof raw.temp === "string" && raw.temp.trim() ? raw.temp.trim() : "--";
  const text = typeof raw.text === "string" && raw.text.trim() ? raw.text.trim() : "未知";
  const icon = typeof raw.icon === "string" && raw.icon.trim() ? raw.icon.trim() : "999";
  const mode = raw.mode === "qweather" ? "qweather" : "mock";
  const queriedAt =
    typeof raw.queriedAt === "string" && !Number.isNaN(Date.parse(raw.queriedAt))
      ? raw.queriedAt
      : new Date(0).toISOString();

  return {
    id,
    locationId,
    cityName,
    locationLabel,
    temp,
    text,
    icon,
    mode,
    queriedAt,
  };
}

export function parseWeatherHistory(
  raw: string | null,
  maxItems: number = MAX_WEATHER_HISTORY,
): WeatherHistoryItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const items: WeatherHistoryItem[] = [];
    for (const entry of parsed) {
      const sanitized = sanitizeHistoryItem(entry);
      if (!sanitized || seen.has(sanitized.id)) continue;
      seen.add(sanitized.id);
      items.push(sanitized);
      if (items.length >= maxItems) break;
    }
    return items;
  } catch {
    return [];
  }
}

export function upsertWeatherHistory(
  history: WeatherHistoryItem[],
  report: WeatherReport,
  options?: { maxItems?: number; queriedAt?: Date },
): WeatherHistoryItem[] {
  const maxItems = options?.maxItems ?? MAX_WEATHER_HISTORY;
  const nextItem = createWeatherHistoryItem(report, options?.queriedAt);
  const filtered = history.filter(
    (item) =>
      item.id !== nextItem.id &&
      !(nextItem.locationId && item.locationId === nextItem.locationId),
  );
  return [nextItem, ...filtered].slice(0, Math.max(1, maxItems));
}

export function removeWeatherHistoryItem(
  history: WeatherHistoryItem[],
  id: string,
): WeatherHistoryItem[] {
  return history.filter((item) => item.id !== id);
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readWeatherHistory(
  storage: StorageLike | null = getDefaultStorage(),
): WeatherHistoryItem[] {
  if (!storage) return [];
  try {
    const raw =
      storage.getItem(WEATHER_HISTORY_STORAGE_KEY) ??
      storage.getItem(LEGACY_WEATHER_HISTORY_STORAGE_KEY);
    return parseWeatherHistory(raw);
  } catch {
    return [];
  }
}

export function writeWeatherHistory(
  items: WeatherHistoryItem[],
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const normalized = items.slice(0, MAX_WEATHER_HISTORY);
    storage.setItem(WEATHER_HISTORY_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function clearWeatherHistory(
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(WEATHER_HISTORY_STORAGE_KEY);
    storage.removeItem(LEGACY_WEATHER_HISTORY_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function resolveInitialWeatherQuery(
  storage: StorageLike | null = getDefaultStorage(),
  fallbackCity: string = "杭州",
): { city: string; locationId?: string } {
  const history = readWeatherHistory(storage);
  if (history.length > 0) {
    const latest = history[0];
    return {
      city: latest.cityName,
      locationId: latest.locationId || undefined,
    };
  }
  if (storage) {
    try {
      const legacy = storage.getItem(LEGACY_LAST_CITY_STORAGE_KEY)?.trim();
      if (legacy) return { city: legacy };
    } catch {
      // 忽略受限存储环境
    }
  }
  return { city: fallbackCity };
}
