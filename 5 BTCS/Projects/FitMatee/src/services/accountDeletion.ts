import { fetchWithTimeout } from "./apiRequest";
import { clearLocalProfileAndPreferences } from "./profileStorage";

const PRODUCT_CACHE_PREFIX = "fitsense.product.tab.";

export async function requestAccountDeletion(
  accessToken: string,
  apiUrl = import.meta.env.VITE_FITSENSE_API_URL?.trim(),
): Promise<void> {
  if (!accessToken) throw new Error("A current sign-in session is required to delete your account.");
  if (!apiUrl) {
    throw new Error("Account deletion is unavailable because the FitSense API is not configured.");
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(apiUrl);
  } catch {
    throw new Error("The FitSense API URL is invalid. Account deletion was not requested.");
  }
  const isLocalhost =
    baseUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(baseUrl.hostname);
  if (
    (baseUrl.protocol !== "https:" && !isLocalhost) ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.search ||
    baseUrl.hash ||
    baseUrl.pathname !== "/"
  ) {
    throw new Error("The FitSense API URL must be an HTTPS origin. Account deletion was not requested.");
  }

  let response: Response;
  try {
    response = await fetchWithTimeout(new URL("/v1/account/delete", baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
  } catch {
    throw new Error(
      "FitSense could not confirm account deletion. Check your account status before retrying.",
    );
  }

  if (!response.ok) {
    const message = response.status === 401
      ? "Your sign-in session expired. Sign in again; no deletion was confirmed."
      : response.status === 503
        ? "Account deletion is temporarily unavailable. No deletion was confirmed."
        : "FitSense could not confirm account deletion. Check your account status before retrying.";
    throw new Error(message);
  }
}

export async function clearLocalAccountData(): Promise<void> {
  const failures: string[] = [];

  try {
    await clearLocalProfileAndPreferences();
  } catch {
    failures.push("measurement profile and fit preference");
  }

  try {
    if (typeof chrome !== "undefined" && chrome.storage?.session) {
      const cached = await chrome.storage.session.get(null);
      const productKeys = Object.keys(cached).filter((key) =>
        key.startsWith(PRODUCT_CACHE_PREFIX),
      );
      if (productKeys.length > 0) await chrome.storage.session.remove(productKeys);
    }
  } catch {
    failures.push("temporary product data");
  }

  if (failures.length > 0) {
    throw new Error(`Could not clear local ${failures.join(" and ")}.`);
  }
}
