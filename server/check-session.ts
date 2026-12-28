import "dotenv/config";
import { appOrigins } from "./origins";

// 仅使用新建的匿名会话，不读取浏览器 Cookie，也不跟随重定向。
async function check(origin: string) {
  async function read(cookie?: string) {
    const response = await fetch(origin + "/api/auth/session", {
      headers: cookie ? { Cookie: cookie } : {},
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status !== 200) throw new Error("会话接口返回 HTTP " + response.status);
    const body = await response.json().catch(() => null);
    if (!body?.csrf) throw new Error("会话响应无效，请检查 Next.js 的 API_ORIGIN");
    if (body.sessionState === "https-required")
      throw new Error("后端要求 HTTPS，请检查 NODE_ENV、API_ORIGIN 和反向代理");
    const header = response.headers.getSetCookie().find(value => value.startsWith("dimo.sid="));
    return { csrf: body.csrf, header };
  }

  const first = await read();
  if (!first.header) throw new Error("未收到 Set-Cookie，请检查代理和服务启动模式");
  if (origin.startsWith("http:") && /;\s*Secure\b/i.test(first.header))
    throw new Error("HTTP 地址收到了 Secure Cookie，请检查 HTTPS 配置");
  const second = await read(first.header.split(";")[0]);
  if (second.csrf !== first.csrf)
    throw new Error("回传 Cookie 后会话仍变化，请检查代理、SESSION_SECRET 和会话数据库");
  console.log(origin, "匿名会话正常。此检查不经过 Edge，也没有验证密码。");
}

async function main() {
  const allowed = appOrigins(process.env.APP_ORIGIN);
  const origin = new URL(process.argv[2] || allowed[0]).origin;
  if (!allowed.includes(origin)) throw new Error("请先将访问地址加入 .env 的 APP_ORIGIN，重启 pnpm dev");
  await check(origin);
}

main().catch(error => {
  console.error("会话检查失败", error.message);
  process.exitCode = 1;
});
