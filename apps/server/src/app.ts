import { existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import { accessAuth } from "./auth";
import { createSessionApp } from "./routes/sessions";

const here = dirname(fileURLToPath(import.meta.url));

function resolveWebDist(): string | null {
  const candidates = [
    process.env.WEB_DIST_PATH,
    resolve(here, "../../web/dist"),
    resolve(here, "../../../apps/web/dist"),
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    if (existsSync(resolve(candidate, "index.html"))) {
      return candidate;
    }
  }
  return null;
}

export function createApiApp(options?: Parameters<typeof createSessionApp>[0]): Hono {
  const app = new Hono();

  app.get("/api/health", (c) =>
    c.json({
      ok: true,
      auth: Boolean(process.env.ACCESS_TOKEN?.trim()),
    })
  );

  app.use("/api/*", async (c, next) => {
    if (c.req.path === "/api/health") {
      await next();
      return;
    }
    return accessAuth(c, next);
  });
  app.route("/", createSessionApp(options));

  return app;
}

export function createServerApp(options?: Parameters<typeof createSessionApp>[0]): Hono {
  const app = createApiApp(options);

  const webDist = resolveWebDist();
  if (webDist) {
    app.use(
      "/assets/*",
      serveStatic({
        root: webDist,
      })
    );
    app.get("/favicon.ico", serveStatic({ path: "favicon.ico", root: webDist }));
    app.get("*", async (c, next) => {
      if (c.req.path.startsWith("/api/")) {
        return next();
      }
      return serveStatic({ path: "index.html", root: webDist })(c, next);
    });
  }

  return app;
}
