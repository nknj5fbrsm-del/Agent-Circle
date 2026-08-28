import { getSession } from "../repos/sessions";
import type { OrchestratorEngine } from "./engine";

type WaitUntilFn = (promise: Promise<unknown>) => void;

let cachedWaitUntil: WaitUntilFn | null | undefined;

async function getWaitUntil(): Promise<WaitUntilFn | null> {
  if (cachedWaitUntil !== undefined) {
    return cachedWaitUntil;
  }
  if (!process.env.VERCEL) {
    cachedWaitUntil = null;
    return null;
  }
  try {
    const mod = await import("@vercel/functions");
    cachedWaitUntil = mod.waitUntil;
    return cachedWaitUntil;
  } catch {
    cachedWaitUntil = null;
    return null;
  }
}

function ticksPerBurst(): number {
  if (process.env.VERCEL) {
    return 1;
  }
  return Number.POSITIVE_INFINITY;
}

export async function runSessionTicks(
  sessionId: string,
  engine: OrchestratorEngine,
  maxTicks = ticksPerBurst()
): Promise<void> {
  let ticks = 0;
  while (ticks < maxTicks) {
    const session = await getSession(sessionId);
    if (!session || session.status !== "running" || session.pendingGate) {
      return;
    }
    await engine.tick(sessionId);
    ticks += 1;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

export function scheduleSessionRun(
  sessionId: string,
  createEngine: () => OrchestratorEngine
): void {
  const engine = createEngine();

  const step = async (): Promise<void> => {
    await runSessionTicks(sessionId, engine, ticksPerBurst());
    const session = await getSession(sessionId);
    if (session?.status !== "running" || session.pendingGate) {
      return;
    }
    const waitUntil = await getWaitUntil();
    if (waitUntil) {
      waitUntil(step());
      return;
    }
    setImmediate(() => {
      void step();
    });
  };

  void step();
}
