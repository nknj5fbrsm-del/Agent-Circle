# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build -w @agent-circle/web

FROM node:22-bookworm-slim AS run
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8787
ENV DB_PATH=/data/agent-circle.db
ENV WEB_DIST_PATH=apps/web/dist
COPY package.json package-lock.json ./
COPY packages/shared packages/shared
COPY apps/server apps/server
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace @agent-circle/server --include-workspace-root
COPY --from=build /app/apps/web/dist apps/web/dist
RUN npm rebuild better-sqlite3 -w @agent-circle/server
VOLUME /data
EXPOSE 8787
CMD ["npm", "run", "start", "-w", "@agent-circle/server"]
