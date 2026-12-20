export type RateLimitResult =
  | { ok: true }
  | { ok: false; scope: "visitor" | "global"; retryAfterSeconds: number };

export function createRateLimiter(options: {
  perVisitor: number | null;
  perVisitorWindowMs: number;
  global: number | null;
  globalWindowMs: number;
  now?: () => number;
}): { check(key: string): RateLimitResult } {
  const now = options.now ?? (() => Date.now());
  const visitors = new Map<string, number[]>();
  const globalTimestamps: number[] = [];

  function prune(timestamps: number[], windowMs: number, at: number): number[] {
    return timestamps.filter((t) => at - t < windowMs);
  }

  function retryAfter(timestamps: number[], windowMs: number, at: number): number {
    const oldest = timestamps[0];
    return Math.max(1, Math.ceil((oldest + windowMs - at) / 1000));
  }

  return {
    check(key: string): RateLimitResult {
      const at = now();

      if (visitors.size > 5000) {
        for (const [k, ts] of visitors) {
          const kept = prune(ts, options.perVisitorWindowMs, at);
          if (kept.length === 0) visitors.delete(k);
          else visitors.set(k, kept);
        }
      }

      const keptGlobal = prune(globalTimestamps, options.globalWindowMs, at);
      globalTimestamps.length = 0;
      globalTimestamps.push(...keptGlobal);

      const own = prune(visitors.get(key) ?? [], options.perVisitorWindowMs, at);
      if (own.length === 0) visitors.delete(key);
      else visitors.set(key, own);

      if (options.perVisitor !== null && own.length >= options.perVisitor) {
        return {
          ok: false,
          scope: "visitor",
          retryAfterSeconds: retryAfter(own, options.perVisitorWindowMs, at),
        };
      }
      if (options.global !== null && globalTimestamps.length >= options.global) {
        return {
          ok: false,
          scope: "global",
          retryAfterSeconds: retryAfter(globalTimestamps, options.globalWindowMs, at),
        };
      }

      own.push(at);
      visitors.set(key, own);
      globalTimestamps.push(at);
      return { ok: true };
    },
  };
}
