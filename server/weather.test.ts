import { test } from "node:test";
import assert from "node:assert/strict";
import { createWeatherService, WeatherError } from "./weather";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("weather: 未配置 QWEATHER Key 时默认返回演示数据且不泄露敏感配置", async () => {
  const service = createWeatherService({ env: {} });
  const status = service.getStatus();
  assert.equal(status.mode, "mock");
  assert.equal(status.configured, false);
  assert.equal(status.provider, "qweather");

  const cities = await service.searchCities("杭");
  assert.equal(cities.mode, "mock");
  assert.equal(cities.items[0]?.id, "101210101");

  const report = await service.getWeather({ city: "杭州" });
  assert.equal(report.mode, "mock");
  assert.equal(report.location.name, "杭州");
  assert.equal(report.hourly.length, 12);
  assert.equal(report.daily.length, 7);
  assert.ok(report.warnings.length > 0);
});

test("weather: 关闭演示回退且未配置 Key 时返回 503", async () => {
  const service = createWeatherService({
    env: { WEATHER_MOCK_FALLBACK: "false" },
  });
  await assert.rejects(
    () => service.getWeather({ city: "杭州" }),
    (err: unknown) => err instanceof WeatherError && err.status === 503,
  );
});

test("weather: 配置和风天气后经由 X-QW-Api-Key 聚合实时/24h/7d，并支持 TTL 缓存与强制刷新", async () => {
  let at = Date.parse("2026-12-02T09:00:00+08:00");
  const calledUrls: string[] = [];
  const calledKeys: Array<string | null> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calledUrls.push(url);
    const headers = new Headers(init?.headers);
    calledKeys.push(headers.get("X-QW-Api-Key"));

    if (url.includes("/geo/v2/city/lookup")) {
      return jsonResponse({
        code: "200",
        location: [
          {
            id: "101210101",
            name: "杭州",
            adm1: "浙江省",
            adm2: "杭州",
            country: "中国",
            lat: "30.28746",
            lon: "120.15358",
          },
        ],
      });
    }
    if (url.includes("/v7/weather/now")) {
      return jsonResponse({
        code: "200",
        updateTime: "2026-12-02T09:00+08:00",
        fxLink: "https://www.qweather.com/weather/hangzhou-101210101.html",
        now: {
          obsTime: "2026-12-02T08:55+08:00",
          temp: "17",
          feelsLike: "16",
          icon: "101",
          text: "多云",
          windDir: "东北风",
          windScale: "3",
          windSpeed: "14",
          humidity: "60",
          precip: "0.0",
          pressure: "1019",
          vis: "20",
          cloud: "40",
        },
      });
    }
    if (url.includes("/v7/weather/24h")) {
      return jsonResponse({
        code: "200",
        hourly: [
          {
            fxTime: "2026-12-02T10:00+08:00",
            temp: "18",
            icon: "100",
            text: "晴",
            windDir: "东北风",
            windScale: "2",
            pop: "10",
            humidity: "55",
          },
        ],
      });
    }
    if (url.includes("/v7/weather/7d")) {
      return jsonResponse({
        code: "200",
        daily: [
          {
            fxDate: "2026-12-02",
            sunrise: "06:40",
            sunset: "17:02",
            tempMax: "20",
            tempMin: "11",
            iconDay: "101",
            textDay: "多云",
            iconNight: "150",
            textNight: "晴",
            windDirDay: "东北风",
            windScaleDay: "3",
            humidity: "60",
            precip: "0.0",
            uvIndex: "5",
          },
        ],
      });
    }
    return jsonResponse({ code: "404" }, 404);
  };

  const service = createWeatherService({
    env: {
      QWEATHER_API_HOST: "demo.re.qweatherapi.com",
      QWEATHER_API_KEY: "secret-qweather-key",
      WEATHER_CACHE_TTL_MS: "60000",
    },
    fetchImpl: mockFetch,
    now: () => new Date(at),
  });

  const status = service.getStatus();
  assert.equal(status.mode, "qweather");
  assert.equal(status.configured, true);
  assert.equal(JSON.stringify(status).includes("secret-qweather-key"), false);

  const first = await service.getWeather({ city: "杭州" });
  assert.equal(first.mode, "qweather");
  assert.equal(first.cached, false);
  assert.equal(first.now.temp, "17");
  assert.equal(first.hourly.length, 1);
  assert.equal(first.daily.length, 1);
  assert.equal(calledUrls.length, 4);
  assert.ok(calledUrls.every((u) => u.startsWith("https://demo.re.qweatherapi.com/")));
  assert.ok(calledKeys.every((k) => k === "secret-qweather-key"));

  // TTL 内命中缓存，不再请求上游
  at += 30_000;
  const cached = await service.getWeather({ city: "杭州" });
  assert.equal(cached.cached, true);
  assert.equal(calledUrls.length, 4);

  // 强制刷新跳过缓存
  const refreshed = await service.getWeather({ city: "杭州", refresh: true });
  assert.equal(refreshed.cached, false);
  assert.equal(calledUrls.length, 8);

  // 超过 TTL 后自动失效并重新拉取
  at += 61_000;
  const expired = await service.getWeather({ city: "杭州" });
  assert.equal(expired.cached, false);
  assert.equal(calledUrls.length, 12);
});

test("weather: 24h 预报无权限时优雅降级，和风 401 鉴权错误映射为 502", async () => {
  let failAuth = false;
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (failAuth) return jsonResponse({ code: "401" }, 401);
    if (url.includes("/geo/v2/city/lookup")) {
      return jsonResponse({ code: "200", location: [{ id: "101010100", name: "北京" }] });
    }
    if (url.includes("/v7/weather/now")) {
      return jsonResponse({ code: "200", now: { temp: "9", text: "晴", icon: "100" } });
    }
    if (url.includes("/v7/weather/24h")) {
      return jsonResponse({ code: "403" }, 403);
    }
    if (url.includes("/v7/weather/7d")) {
      return jsonResponse({ code: "200", daily: [{ fxDate: "2026-12-02", tempMax: "12", tempMin: "1" }] });
    }
    return jsonResponse({ code: "404" }, 404);
  };

  const service = createWeatherService({
    env: {
      QWEATHER_API_HOST: "https://demo.re.qweatherapi.com",
      QWEATHER_API_KEY: "test-key",
    },
    fetchImpl: mockFetch,
  });

  const degraded = await service.getWeather({ city: "北京" });
  assert.equal(degraded.now.temp, "9");
  assert.equal(degraded.hourly.length, 0);
  assert.equal(degraded.daily.length, 1);
  assert.equal(degraded.warnings.length, 1);

  failAuth = true;
  await assert.rejects(
    () => service.getWeather({ city: "上海" }),
    (err: unknown) => err instanceof WeatherError && err.status === 502,
  );
});
