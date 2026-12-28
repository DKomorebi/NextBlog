// 与 production.ts 对应，避免开发时继承公司电脑或 .env 的生产模式。
Object.assign(process.env, { NODE_ENV: "development" });
void import("./index");
