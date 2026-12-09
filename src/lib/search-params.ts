import { parseAsInteger, parseAsString } from "nuqs";

/** 文章列表（首页 / 归档 / 后台共用）查询参数 */
export const articleListParsers = {
  q: parseAsString.withDefault(""),
  category: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};

/** 天气页查询参数（保留 null 语义，用于区分 URL 指定城市与 localStorage 恢复） */
export const weatherParsers = {
  city: parseAsString,
  locationId: parseAsString,
};

/** 评论分页参数（在 URL 中映射为 ?cp=2，第 1 页自动省略） */
export const commentPageParser = parseAsInteger.withDefault(1).withOptions({
  history: "push",
  clearOnDefault: true,
});

/** 将 URL 传入页码收敛为 >= 1 的安全正整数，避免 ?page=0 或负数触发后端 400 */
export function normalizePageNumber(raw: number | null | undefined): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 1;
  return Math.max(1, Math.floor(raw));
}

/** 严格校验登录后回跳地址，仅允许站内单斜杠路径，阻断开放重定向漏洞 */
export function safeRedirectTarget(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "/";
  if (/^\/(?!\/|\\)/.test(trimmed)) return trimmed;
  return "/";
}
