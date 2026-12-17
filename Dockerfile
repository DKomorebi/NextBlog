# syntax=docker/dockerfile:1
# ==============================================================================
# 滴墨（NextBlog）全栈一体生产镜像 Dockerfile
# 在同一容器内构建并运行 Next.js 16 前端（3000）与 Express 5 服务端（127.0.0.1:4000）
# ==============================================================================

# ---------- 阶段 1：安装锁定依赖 ----------
FROM node:22-alpine AS deps
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* .npmrc* ./
RUN pnpm install --frozen-lockfile

# ---------- 阶段 2：编译 Next.js 生产产物 (.next-fullstack) ----------
FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG API_ORIGIN=http://127.0.0.1:4000
ENV API_ORIGIN=${API_ORIGIN}
ENV NEXT_TELEMETRY_DISABLED=1

RUN pnpm build

# ---------- 阶段 3：最小化非 root 生产运行环境 ----------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_HOST=127.0.0.1
ENV API_PORT=4000
ENV PORT=3000
ENV TZ=Asia/Shanghai

RUN apk add --no-cache tzdata && corepack enable

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next-fullstack ./.next-fullstack
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/server ./server
COPY --from=builder --chown=node:node /app/src/lib/posts.ts ./src/lib/posts.ts
COPY --from=builder --chown=node:node /app/src/types/post.ts ./src/types/post.ts
COPY --from=builder --chown=node:node /app/package.json /app/next.config.ts /app/tsconfig.json ./

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "-c", "if [ \"${AUTO_MIGRATE:-true}\" = \"true\" ]; then ./node_modules/.bin/tsx server/manage.ts migrate; fi && exec pnpm start"]
