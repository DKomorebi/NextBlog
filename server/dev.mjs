import { createServer } from "node:net";
import { once } from "node:events";
import { config } from "dotenv";
import concurrently from "concurrently";

// 只读取开发端口，其他 .env 配置仍由 Next 和 Express 各自加载。
const local = config({ processEnv: {}, quiet: true }).parsed;
const host = "127.0.0.1";
const preferred = Number(process.env.API_PORT || local?.API_PORT || 4000);

async function availablePort(port) {
  const probe = createServer();
  probe.listen(port, host);
  await once(probe, "listening");
  const chosen = probe.address().port;
  probe.close();
  await once(probe, "close");
  return chosen;
}

const port = await availablePort(preferred).catch(error => {
  if (error.code !== "EADDRINUSE") throw error;
  console.warn(`端口 ${preferred} 已占用，将为本次开发服务分配空闲端口。`);
  return availablePort(0);
});

// 两个子进程必须使用同一地址，避免 Next 把登录请求转给旧服务或 Docker。
process.env.NODE_ENV = "development";
process.env.API_HOST = host;
process.env.API_PORT = String(port);
process.env.API_ORIGIN = `http://${host}:${port}`;
console.log("开发模式 /api →", process.env.API_ORIGIN);
const { result } = concurrently(["pnpm dev:api", "pnpm dev:web"], {
  killOthersOn: ["failure", "success"],
});
await result.catch(() => { process.exitCode = 1; });
