import { afterEach, describe, expect, it, vi } from "vitest";

import { confirmPasswordReset, requestPasswordReset } from "../src/services/auth-api";

afterEach(() => vi.unstubAllGlobals());

describe("password recovery API", () => {
  it("requests and confirms recovery without placing tokens in URLs", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ message: "If an account exists", next: "/login" }))
      .mockResolvedValueOnce(Response.json({ message: "Password updated", next: "/login" }));
    vi.stubGlobal("fetch", fetchMock);

    await requestPasswordReset("maya@example.com");
    await confirmPasswordReset("one-time-secret-token-value-that-is-long", "new secure passphrase");

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://localhost:8000/api/v1/auth/password-reset/request");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ email: "maya@example.com" });
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe("http://localhost:8000/api/v1/auth/password-reset/confirm");
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      token: "one-time-secret-token-value-that-is-long",
      new_password: "new secure passphrase",
    });
  });
});
