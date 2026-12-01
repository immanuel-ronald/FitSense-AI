import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

let client: SupabaseClient<Database> | null = null;
let emailLinkClient: SupabaseClient<Database> | null = null;
let callbackClient: SupabaseClient<Database> | null = null;

function createSupabaseClient(options: {
  flowType: "pkce" | "implicit";
  persistSession: boolean;
  detectSessionInUrl: boolean;
  autoRefreshToken: boolean;
}): SupabaseClient<Database> {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) {
    throw new Error(
      "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local, then rebuild.",
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("VITE_SUPABASE_URL must be a valid Supabase project URL.");
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.hostname !== "localhost") {
    throw new Error("VITE_SUPABASE_URL must use HTTPS (HTTP is allowed for localhost).");
  }

  return createClient<Database>(url, publishableKey, {
    auth: {
      autoRefreshToken: options.autoRefreshToken,
      detectSessionInUrl: options.detectSessionInUrl,
      flowType: options.flowType,
      persistSession: options.persistSession,
    },
  });
}

export function getSupabaseClient(): SupabaseClient<Database> {
  if (client) return client;
  client = createSupabaseClient({
    flowType: "pkce",
    persistSession: true,
    detectSessionInUrl: true,
    autoRefreshToken: true,
  });
  return client;
}

export function getEmailLinkClient(): SupabaseClient<Database> {
  if (emailLinkClient) return emailLinkClient;
  emailLinkClient = createSupabaseClient({
    flowType: "implicit",
    persistSession: false,
    detectSessionInUrl: false,
    autoRefreshToken: false,
  });
  return emailLinkClient;
}

export function getAuthCallbackClient(): SupabaseClient<Database> {
  if (callbackClient) return callbackClient;
  callbackClient = createSupabaseClient({
    flowType: "pkce",
    persistSession: false,
    detectSessionInUrl: false,
    autoRefreshToken: false,
  });
  return callbackClient;
}

export function getAuthRedirectUrl(): string {
  const currentOrigin = typeof window === "undefined" ? undefined : window.location.origin;
  return resolveAuthRedirectUrl(
    import.meta.env.VITE_SUPABASE_CONFIRMATION_CALLBACK_URL,
    currentOrigin,
  );
}

export function resolveAuthRedirectUrl(
  configuredValue: string | undefined,
  currentOrigin: string | undefined,
): string {
  const configuredUrl = configuredValue?.trim();
  if (configuredUrl) {
    let callbackUrl: URL;
    try {
      callbackUrl = new URL(configuredUrl);
    } catch {
      throw new Error("VITE_SUPABASE_CONFIRMATION_CALLBACK_URL must be a valid URL.");
    }
    const isLocalhost =
      callbackUrl.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(callbackUrl.hostname);
    if (callbackUrl.protocol !== "https:" && !isLocalhost) {
      throw new Error("The Supabase auth callback must use HTTPS (HTTP is allowed for localhost).");
    }
    if (
      callbackUrl.pathname !== "/auth/callback.html" ||
      callbackUrl.search ||
      callbackUrl.hash
    ) {
      throw new Error(
        "VITE_SUPABASE_CONFIRMATION_CALLBACK_URL must use the exact /auth/callback.html path without a query or fragment.",
      );
    }
    return callbackUrl.href;
  }

  if (currentOrigin) {
    const originUrl = new URL(currentOrigin);
    if (
      originUrl.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(originUrl.hostname)
    ) {
      return new URL("/auth/callback.html", originUrl.origin).href;
    }
  }

  throw new Error(
    "Set VITE_SUPABASE_CONFIRMATION_CALLBACK_URL to the local callback for extension testing or a hosted HTTPS callback before signing up.",
  );
}
