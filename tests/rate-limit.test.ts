import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rate-limit";

describe("createRateLimiter", () => {
  it("refuses a visitor over its own limit and recovers after the window", () => {
    let t = 0;
    const limiter = createRateLimiter({
      perVisitor: 2,
      perVisitorWindowMs: 60_000,
      global: null,
      globalWindowMs: 60_000,
      now: () => t,
    });

    expect(limiter.check("k").ok).toBe(true);
    t = 10_000;
    expect(limiter.check("k").ok).toBe(true);
    t = 20_000;
    expect(limiter.check("k")).toEqual({
      ok: false,
      scope: "visitor",
      retryAfterSeconds: 40,
    });
    t = 61_000;
    expect(limiter.check("k").ok).toBe(true);
  });

  it("keeps visitors independent", () => {
    const limiter = createRateLimiter({
      perVisitor: 1,
      perVisitorWindowMs: 60_000,
      global: null,
      globalWindowMs: 60_000,
      now: () => 0,
    });

    expect(limiter.check("a").ok).toBe(true);
    expect(limiter.check("a").ok).toBe(false);
    expect(limiter.check("b").ok).toBe(true);
  });

  it("enforces the global limit across keys", () => {
    const limiter = createRateLimiter({
      perVisitor: null,
      perVisitorWindowMs: 60_000,
      global: 3,
      globalWindowMs: 60_000,
      now: () => 0,
    });

    expect(limiter.check("a").ok).toBe(true);
    expect(limiter.check("b").ok).toBe(true);
    expect(limiter.check("c").ok).toBe(true);
    expect(limiter.check("d")).toMatchObject({ ok: false, scope: "global" });
  });

  it("checks the visitor before the global limit", () => {
    const limiter = createRateLimiter({
      perVisitor: 1,
      perVisitorWindowMs: 60_000,
      global: 1,
      globalWindowMs: 60_000,
      now: () => 0,
    });

    expect(limiter.check("a").ok).toBe(true);
    expect(limiter.check("a")).toMatchObject({ ok: false, scope: "visitor" });
  });

  it("never refuses when both limits are off", () => {
    const limiter = createRateLimiter({
      perVisitor: null,
      perVisitorWindowMs: 60_000,
      global: null,
      globalWindowMs: 60_000,
      now: () => 0,
    });

    for (let i = 0; i < 50; i++) {
      expect(limiter.check("k").ok).toBe(true);
    }
  });
});
