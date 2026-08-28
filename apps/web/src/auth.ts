const STORAGE_KEY = "agent-circle.access-token";

export function getAccessToken(): string | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)?.trim();
    return value || null;
  } catch {
    return null;
  }
}

export function setAccessToken(token: string): void {
  localStorage.setItem(STORAGE_KEY, token.trim());
}

export function clearAccessToken(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function captureTokenFromUrl(): boolean {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token")?.trim();
  if (!token) return false;
  setAccessToken(token);
  params.delete("token");
  const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}${window.location.hash}`;
  window.history.replaceState({}, "", next);
  return true;
}

export function authHeaders(): HeadersInit {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function withAccessToken(path: string): string {
  const token = getAccessToken();
  if (!token) return path;
  const url = new URL(path, window.location.origin);
  url.searchParams.set("access_token", token);
  return `${url.pathname}${url.search}`;
}
