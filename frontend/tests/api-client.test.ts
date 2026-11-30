import { afterEach, describe, expect, it, vi } from "vitest";

import { apiRequest, ApiError, hasApiStatus, queryString, VersionConflictError } from "../src/services/api-client";

afterEach(() => vi.unstubAllGlobals());

describe("shared API client", () => {
  it("preserves structured validation issues", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      detail: [{ loc: ["body", "title"], msg: "Title is required", type: "missing" }],
    }, { status: 422 })));

    const error = await apiRequest("/api/v1/example").catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, message: "Title is required" });
    expect((error as ApiError).issues).toHaveLength(1);
  });

  it("exposes version conflicts and the current server version", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      error: { code: "conflict", message: "Task has changed", retryable: false, current_version: 7 },
    }, { status: 409 })));

    const error = await apiRequest("/api/v1/example").catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(VersionConflictError);
    expect(error).toMatchObject({ status: 409, currentVersion: 7 });
  });

  it("serializes only defined query values and dates", () => {
    expect(queryString({
      limit: 25,
      query: "release plan",
      status: undefined,
      occurred_from: new Date("2026-11-27T10:00:00.000Z"),
    })).toBe("?limit=25&query=release+plan&occurred_from=2026-11-27T10%3A00%3A00.000Z");
  });

  it("classifies permission responses without treating other failures as forbidden", () => {
    expect(hasApiStatus(new ApiError("Restricted", 403), 403)).toBe(true);
    expect(hasApiStatus(new ApiError("Missing", 404), 403)).toBe(false);
    expect(hasApiStatus(new Error("Offline"), 403)).toBe(false);
  });

  it("coalesces concurrent session refreshes before replaying requests", async () => {
    let protectedCalls = 0;
    let refreshCalls = 0;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/refresh")) {
        refreshCalls += 1;
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        return Response.json({ message: "Session refreshed", next: "/dashboard" });
      }
      protectedCalls += 1;
      if (protectedCalls <= 2) return Response.json({ detail: "Expired" }, { status: 401 });
      return Response.json({ ok: true });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(Promise.all([
      apiRequest<{ ok: boolean }>("/api/v1/one"),
      apiRequest<{ ok: boolean }>("/api/v1/two"),
    ])).resolves.toEqual([{ ok: true }, { ok: true }]);
    expect(refreshCalls).toBe(1);
    expect(protectedCalls).toBe(4);
  });

  it("does not refresh public authentication requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ detail: "Invalid credentials" }, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    const error = await apiRequest("/api/v1/auth/login", {
      method: "POST",
      json: { email: "maya@example.com", password: "wrong" },
      refresh: false,
    }).catch((reason: unknown) => reason);

    expect(error).toMatchObject({ status: 401, message: "Invalid credentials" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
