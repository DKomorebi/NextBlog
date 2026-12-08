import { test } from "node:test";
import assert from "node:assert/strict";
import type { WeatherReport } from "../types/weather";
import {
  LEGACY_LAST_CITY_STORAGE_KEY,
  LEGACY_WEATHER_HISTORY_STORAGE_KEY,
  MAX_WEATHER_HISTORY,
  WEATHER_HISTORY_STORAGE_KEY,
  clearWeatherHistory,
  parseWeatherHistory,
  readWeatherHistory,
  removeWeatherHistoryItem,
  resolveInitialWeatherQuery,
  upsertWeatherHistory,
  writeWeatherHistory,
  type StorageLike,
} from "./weather-history";

function makeMemoryStorage(initial?: Record<string, string>): StorageLike {
  const store = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function makeReport(overrides: {
  id: string;
  name: string;
  adm1?: string;
  adm2?: string;
  temp?: string;
  text?: string;
  icon?: string;
  mode?: "qweather" | "mock";
}): WeatherReport {
  return {
    mode: overrides.mode ?? "qweather",
    provider: "qweather",
    configured: overrides.mode !== "mock",
    cached: false,
    fetchedAt: "2026-12-04T05:00:00.000Z",
    expiresAt: "2026-12-04T05:10:00.000Z",
    warnings: [],
    location: {
      id: overrides.id,
      name: overrides.name,
      adm1: overrides.adm1 ?? overrides.name,
      adm2: overrides.adm2 ?? overrides.name,
      country: "中国",
      lat: "30.28",
      lon: "120.15",
    },
    now: {
      obsTime: "2026-12-04T13:00+08:00",
      temp: overrides.temp ?? "16",
      feelsLike: "15",
      icon: overrides.icon ?? "101",
      text: overrides.text ?? "多云",
      windDir: "东北风",
      windScale: "3",
      windSpeed: "14",
      humidity: "60",
      precip: "0.0",
      pressure: "1018",
      vis: "20",
      cloud: "40",
    },
    hourly: [],
    daily: [],
  };
}

test("weather-history: 查询后自动记录，重复查询同城市时去重置顶并更新快照", () => {
  const t1 = new Date("2026-12-04T05:00:00.000Z");
  const t2 = new Date("2026-12-04T05:05:00.000Z");
  const t3 = new Date("2026-12-04T05:10:00.000Z");

  let list = upsertWeatherHistory([], makeReport({ id: "101210101", name: "杭州", adm1: "浙江省", temp: "16", text: "多云" }), {
    queriedAt: t1,
  });
  list = upsertWeatherHistory(list, makeReport({ id: "101010100", name: "北京", adm1: "北京市", temp: "7", text: "晴" }), {
    queriedAt: t2,
  });
  list = upsertWeatherHistory(list, makeReport({ id: "101210101", name: "杭州", adm1: "浙江省", temp: "19", text: "晴" }), {
    queriedAt: t3,
  });

  assert.equal(list.length, 2);
  assert.equal(list[0]?.cityName, "杭州");
  assert.equal(list[0]?.locationLabel, "浙江省 · 杭州");
  assert.equal(list[0]?.temp, "19");
  assert.equal(list[0]?.text, "晴");
  assert.equal(list[0]?.queriedAt, t3.toISOString());
  assert.equal(list[1]?.cityName, "北京");
});

test("weather-history: 超过上限自动裁剪为最新 10 条，且支持单条删除与清空", () => {
  let list = [] as ReturnType<typeof upsertWeatherHistory>;
  for (let i = 1; i <= MAX_WEATHER_HISTORY + 3; i += 1) {
    list = upsertWeatherHistory(
      list,
      makeReport({ id: `101000${String(i).padStart(3, "0")}`, name: `城市${i}`, temp: String(10 + i) }),
      { queriedAt: new Date(Date.parse("2026-12-04T05:00:00.000Z") + i * 1000) },
    );
  }

  assert.equal(list.length, MAX_WEATHER_HISTORY);
  assert.equal(list[0]?.cityName, `城市${MAX_WEATHER_HISTORY + 3}`);
  assert.equal(list[MAX_WEATHER_HISTORY - 1]?.cityName, "城市4");

  const removed = removeWeatherHistoryItem(list, list[0].id);
  assert.equal(removed.length, MAX_WEATHER_HISTORY - 1);
  assert.equal(removed[0]?.cityName, `城市${MAX_WEATHER_HISTORY + 2}`);

  const storage = makeMemoryStorage();
  assert.equal(writeWeatherHistory(removed, storage), true);
  assert.equal(readWeatherHistory(storage).length, MAX_WEATHER_HISTORY - 1);

  assert.equal(clearWeatherHistory(storage), true);
  assert.deepEqual(readWeatherHistory(storage), []);
});

test("weather-history: 对损坏 JSON、脏数据与受限存储环境保持安全降级", () => {
  assert.deepEqual(parseWeatherHistory("not-json"), []);
  assert.deepEqual(parseWeatherHistory('{"foo":"bar"}'), []);

  const dirty = JSON.stringify([
    null,
    { cityName: "   " },
    { id: "id:101020100", locationId: "101020100", cityName: "上海", temp: "15", text: "阴", icon: "104", mode: "qweather", queriedAt: "2026-12-04T05:00:00.000Z" },
    { id: "id:101020100", locationId: "101020100", cityName: "上海", temp: "14", text: "多云", icon: "101", mode: "qweather", queriedAt: "2026-12-04T04:00:00.000Z" },
  ]);
  const parsed = parseWeatherHistory(dirty);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.cityName, "上海");
  assert.equal(parsed[0]?.temp, "15");

  const brokenStorage: StorageLike = {
    getItem: () => {
      throw new Error("SecurityError");
    },
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
    removeItem: () => {
      throw new Error("SecurityError");
    },
  };
  assert.deepEqual(readWeatherHistory(brokenStorage), []);
  assert.equal(writeWeatherHistory(parsed, brokenStorage), false);
  assert.equal(clearWeatherHistory(brokenStorage), false);
});

test("weather-history: 优先按历史记录恢复城市与 locationId，兼容旧版 lastCity 键", () => {
  const emptyStorage = makeMemoryStorage();
  assert.deepEqual(resolveInitialWeatherQuery(emptyStorage), { city: "杭州" });

  const legacyStorage = makeMemoryStorage({
    [LEGACY_LAST_CITY_STORAGE_KEY]: "成都",
  });
  assert.deepEqual(resolveInitialWeatherQuery(legacyStorage), { city: "成都" });

  const legacyHistoryStorage = makeMemoryStorage({
    [LEGACY_WEATHER_HISTORY_STORAGE_KEY]: JSON.stringify([
      {
        id: "id:101010100",
        locationId: "101010100",
        cityName: "北京",
        locationLabel: "北京市 · 北京",
        temp: "8",
        text: "晴",
        icon: "100",
        mode: "qweather",
        queriedAt: "2026-12-04T04:00:00.000Z",
      },
    ]),
  });
  assert.deepEqual(resolveInitialWeatherQuery(legacyHistoryStorage), {
    city: "北京",
    locationId: "101010100",
  });

  const historyStorage = makeMemoryStorage({
    [LEGACY_LAST_CITY_STORAGE_KEY]: "成都",
    [WEATHER_HISTORY_STORAGE_KEY]: JSON.stringify([
      {
        id: "id:101210113",
        locationId: "101210113",
        cityName: "西湖",
        locationLabel: "浙江省 · 杭州 · 西湖",
        temp: "17",
        text: "晴",
        icon: "100",
        mode: "qweather",
        queriedAt: "2026-12-04T05:00:00.000Z",
      },
    ]),
  });
  assert.deepEqual(resolveInitialWeatherQuery(historyStorage), {
    city: "西湖",
    locationId: "101210113",
  });
});
