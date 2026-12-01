import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWithTimeout } from "./apiRequest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("backend request timeout", () => {
  it("aborts stalled requests with a clear error", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          }),
      ),
    );

    const request = fetchWithTimeout("https://api.example.test", {}, 25);
    const assertion = expect(request).rejects.toThrow("FitSense API request timed out");
    await vi.advanceTimersByTimeAsync(25);
    await assertion;
  });

  it("does not rewrite unrelated network errors", async () => {
    const networkError = new TypeError("Network unavailable");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(networkError));

    await expect(fetchWithTimeout("https://api.example.test", {}, 1000)).rejects.toBe(
      networkError,
    );
  });
});
