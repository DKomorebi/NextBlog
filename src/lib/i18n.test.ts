import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LOCALE_KEY,
  MESSAGES,
  formatLocaleDate,
  formatLocaleWeekday,
  getMessages,
  normalizeLocale,
  readStoredLocale,
  resolveLocaleTransitionOrigin,
  toHtmlLang,
  writeStoredLocale,
} from "./i18n";

test("i18n: normalizeLocale 与 toHtmlLang 能安全归一化未知输入", () => {
  assert.equal(normalizeLocale(null), "zh");
  assert.equal(normalizeLocale(""), "zh");
  assert.equal(normalizeLocale("zh-CN"), "zh");
  assert.equal(normalizeLocale("fr-FR"), "zh");
  assert.equal(normalizeLocale("ja"), "ja");
  assert.equal(normalizeLocale("ja-JP"), "ja");
  assert.equal(normalizeLocale(" JA "), "ja");

  assert.equal(toHtmlLang("zh"), "zh-CN");
  assert.equal(toHtmlLang("ja"), "ja");
});

test("i18n: readStoredLocale 与 writeStoredLocale 支持持久化并在存储抛错时优雅回退", () => {
  const bag = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => bag.get(k) ?? null,
    setItem: (k: string, v: string) => {
      bag.set(k, v);
    },
  };

  assert.equal(readStoredLocale(mockStorage), "zh");
  writeStoredLocale("ja", mockStorage);
  assert.equal(bag.get(LOCALE_KEY), "ja");
  assert.equal(readStoredLocale(mockStorage), "ja");

  const brokenStorage = {
    getItem: () => {
      throw new Error("QuotaExceeded");
    },
    setItem: () => {
      throw new Error("QuotaExceeded");
    },
  };
  assert.equal(readStoredLocale(brokenStorage), "zh");
  assert.doesNotThrow(() => writeStoredLocale("ja", brokenStorage));
});

test("i18n: 中日日期与星期格式化输出符合各自语言习惯", () => {
  assert.equal(formatLocaleWeekday("2026-12-18", 0, "zh"), "今天");
  assert.equal(formatLocaleWeekday("2026-12-18", 0, "ja"), "今日");
  assert.equal(formatLocaleWeekday("2026-12-19", 1, "zh"), "明天");
  assert.equal(formatLocaleWeekday("2026-12-19", 1, "ja"), "明日");
  // 2026-12-20 为周日
  assert.equal(formatLocaleWeekday("2026-12-20", 2, "zh"), "周日");
  assert.equal(formatLocaleWeekday("2026-12-20", 2, "ja"), "日曜");

  const zhDate = formatLocaleDate("2026-12-18T08:00:00Z", "zh");
  const jaDate = formatLocaleDate("2026-12-18T08:00:00Z", "ja");
  assert.ok(zhDate.includes("2026"));
  assert.ok(jaDate.includes("2026"));
});

test("i18n: 中日双语词典分组结构与动态插值函数一一对齐", () => {
  const zhKeys = Object.keys(MESSAGES.zh).sort();
  const jaKeys = Object.keys(MESSAGES.ja).sort();
  assert.deepEqual(zhKeys, jaKeys);

  for (const section of zhKeys as Array<keyof typeof MESSAGES.zh>) {
    const subZh = Object.keys(MESSAGES.zh[section]).sort();
    const subJa = Object.keys(MESSAGES.ja[section]).sort();
    assert.deepEqual(subZh, subJa, `词典分组 ${section} 键名不一致`);
  }

  assert.equal(getMessages("zh").articles.pageOf(2, 5), "第 2 / 5 页");
  assert.equal(getMessages("ja").articles.pageOf(2, 5), "2 / 5 ページ");
});

test("i18n: 语言切换过渡坐标归一化与全屏水墨字印词条完备", () => {
  assert.deepEqual(
    resolveLocaleTransitionOrigin({ x: 980.4, y: 41.8 }, { width: 1280, height: 720 }),
    { x: 980, y: 42 },
  );
  assert.deepEqual(
    resolveLocaleTransitionOrigin(undefined, { width: 1280, height: 720 }),
    { x: 640, y: 360 },
  );
  assert.deepEqual(
    resolveLocaleTransitionOrigin({ x: Number.NaN, y: undefined }, { width: 1000, height: 600 }),
    { x: 500, y: 300 },
  );

  assert.equal(getMessages("zh").nav.localeGlyph, "文");
  assert.equal(getMessages("ja").nav.localeGlyph, "日");
  assert.equal(getMessages("zh").nav.localeName, "简体中文");
  assert.equal(getMessages("ja").nav.localeName, "日本語");
});
