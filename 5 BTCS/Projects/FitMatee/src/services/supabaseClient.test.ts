import { describe, expect, it, vi } from "vitest";
import { resolveAuthRedirectUrl } from "./supabaseClient";

const createClientMock = vi.hoisted(() => vi.fn());

vi.mock("@supabase/supabase-js", () => ({ createClient: createClientMock }));

describe("Supabase confirmation callback URL", () => {
  it("uses the configured localhost callback for extension builds", () => {
    expect(
      resolveAuthRedirectUrl(
        "http://localhost:5173/auth/callback.html",
        "chrome-extension://extension-id",
      ),
    ).toBe("http://localhost:5173/auth/callback.html");
  });

  it("uses a configured HTTPS callback for production", () => {
    expect(
      resolveAuthRedirectUrl(
        "https://fitsense.example/auth/callback.html",
        "chrome-extension://extension-id",
      ),
    ).toBe("https://fitsense.example/auth/callback.html");
  });

  it("defaults web preview to localhost but refuses direct extension redirects", () => {
    expect(resolveAuthRedirectUrl(undefined, "http://localhost:5173"))
      .toBe("http://localhost:5173/auth/callback.html");
    expect(() => resolveAuthRedirectUrl(undefined, "chrome-extension://extension-id"))
      .toThrow("hosted HTTPS callback");
  });

  it("rejects non-HTTPS production callback URLs", () => {
    expect(() =>
      resolveAuthRedirectUrl("http://fitsense.example/auth/callback.html", undefined),
    ).toThrow("must use HTTPS");
  });

  it("rejects a root or modified URL instead of the exact callback path", () => {
    expect(() => resolveAuthRedirectUrl("http://localhost:5173", undefined))
      .toThrow("exact /auth/callback.html path");
    expect(() =>
      resolveAuthRedirectUrl("https://fitsense.example/auth/callback.html?next=/", undefined),
    ).toThrow("without a query or fragment");
  });
});

describe("Supabase auth client session policies", () => {
  it("persists extension sign-in sessions and isolates email-link and callback sessions", async () => {
    vi.resetModules();
    createClientMock.mockReset().mockReturnValue({});
    const {
      getSupabaseClient,
      getEmailLinkClient,
      getAuthCallbackClient,
    } = await import("./supabaseClient");

    getSupabaseClient();
    getEmailLinkClient();
    getAuthCallbackClient();

    expect(createClientMock).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.any(String),
      { auth: { autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", persistSession: true } },
    );
    expect(createClientMock).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.any(String),
      { auth: { autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit", persistSession: false } },
    );
    expect(createClientMock).toHaveBeenNthCalledWith(
      3,
      expect.any(String),
      expect.any(String),
      { auth: { autoRefreshToken: false, detectSessionInUrl: false, flowType: "pkce", persistSession: false } },
    );
  });
});
