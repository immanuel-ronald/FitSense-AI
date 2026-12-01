import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearLocalAccountData,
  requestAccountDeletion,
} from "./accountDeletion";

describe("account deletion service", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends a bearer-authenticated deletion request without a client-selected user ID", async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: true, status: 204 } as Response);

    await expect(
      requestAccountDeletion("fresh-token", "https://api.fitsense.example"),
    ).resolves.toBeUndefined();

    expect(fetch).toHaveBeenCalledOnce();
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("https://api.fitsense.example/v1/account/delete");
    expect(options?.method).toBe("POST");
    expect(options?.headers).toEqual({
      Authorization: "Bearer fresh-token",
      "Content-Type": "application/json",
    });
    expect(options?.body).toBe("{}");
  });

  it("does not claim success when the API rejects deletion", async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: false, status: 503 } as Response);
    await expect(
      requestAccountDeletion("fresh-token", "https://api.fitsense.example"),
    ).rejects.toThrow("No deletion was confirmed");
  });

  it("refuses insecure non-local API URLs before making a request", async () => {
    await expect(
      requestAccountDeletion("fresh-token", "http://api.fitsense.example"),
    ).rejects.toThrow("must be an HTTPS origin");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("clears local profile, fit preference, and extension product caches", async () => {
    window.localStorage.setItem("fitsense.measurementProfile.v1", "{}");
    window.localStorage.setItem("fitsense.fitPreference.v1", "relaxed");

    await clearLocalAccountData();

    expect(window.localStorage.getItem("fitsense.measurementProfile.v1")).toBeNull();
    expect(window.localStorage.getItem("fitsense.fitPreference.v1")).toBeNull();
  });

  it("removes account-specific extension storage without clearing unrelated session data", async () => {
    const localRemove = vi.fn().mockResolvedValue(undefined);
    const sessionRemove = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("chrome", {
      storage: {
        local: { remove: localRemove },
        session: {
          get: vi.fn().mockResolvedValue({
            "fitsense.product.tab.12": { product: "temporary" },
            "another.extension.key": "keep",
          }),
          remove: sessionRemove,
        },
      },
    });

    await clearLocalAccountData();

    expect(localRemove).toHaveBeenCalledWith([
      "fitsense.measurementProfile.v1",
      "fitsense.fitPreference.v1",
    ]);
    expect(sessionRemove).toHaveBeenCalledWith(["fitsense.product.tab.12"]);
  });
});
