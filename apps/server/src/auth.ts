import type { Context, Next } from "hono";

export function accessToken(): string {
  return process.env.ACCESS_TOKEN?.trim() ?? "";
}

export function isAccessAuthEnabled(): boolean {
  return accessToken().length > 0;
}

function readToken(c: Context): string | null {
  const auth = c.req.header("authorization");
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice("Bearer ".length).trim();
    if (token) return token;
  }
  const query = c.req.query("access_token")?.trim();
  if (query) return query;
  return null;
}

export async function accessAuth(c: Context, next: Next): Promise<Response | void> {
  const required = accessToken();
  if (!required) {
    await next();
    return;
  }
  if (readToken(c) === required) {
    await next();
    return;
  }
  return c.json({ error: "Nicht autorisiert" }, 401);
}
