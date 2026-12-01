import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const rootDir = dirname(fileURLToPath(import.meta.url));

function containsPlaceholder(value: string): boolean {
  return /YOUR_[A-Z0-9_]+|REPLACE_ME|example\.invalid/i.test(value);
}

function isSupabaseServiceRoleKey(value: string): boolean {
  if (value.startsWith("sb_secret_")) return true;
  const payloadSegment = value.split(".")[1];
  if (!payloadSegment) return false;
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(payloadSegment, "base64url").toString("utf8"),
    );
    return (
      typeof payload === "object" &&
      payload !== null &&
      "role" in payload &&
      payload.role === "service_role"
    );
  } catch {
    return false;
  }
}

function extensionManifestPlugin(
  supabaseUrl: string | undefined,
  supabasePublishableKey: string | undefined,
  callbackUrlValue: string | undefined,
  apiUrlValue: string | undefined,
  productionBuild: boolean,
): Plugin {
  return {
    name: "fitsense-extension-manifest",
    generateBundle() {
      if (supabasePublishableKey && isSupabaseServiceRoleKey(supabasePublishableKey)) {
        throw new Error(
          "A Supabase service-role/secret key must never be embedded in the extension.",
        );
      }
      if (productionBuild) {
        if (!supabaseUrl || !supabasePublishableKey) {
          throw new Error(
            "Production builds require VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
          );
        }
        if (!callbackUrlValue) {
          throw new Error(
            "Production builds require VITE_SUPABASE_CONFIRMATION_CALLBACK_URL.",
          );
        }
        if (
          [supabaseUrl, supabasePublishableKey, callbackUrlValue, apiUrlValue ?? ""].some(
            containsPlaceholder,
          )
        ) {
          throw new Error("Replace all example placeholders before creating a production build.");
        }
      }

      const manifest = JSON.parse(
        readFileSync(resolve(rootDir, "public/manifest.json"), "utf8"),
      ) as Record<string, unknown>;
      const hostPermissions = Array.isArray(manifest.host_permissions)
        ? manifest.host_permissions.filter(
            (permission): permission is string => typeof permission === "string",
          )
        : [];

      if (supabaseUrl) {
        let projectUrl: URL;
        try {
          projectUrl = new URL(supabaseUrl);
        } catch {
          throw new Error("VITE_SUPABASE_URL must be a valid URL before building the extension.");
        }
        if (
          productionBuild &&
          (projectUrl.protocol !== "https:" ||
            ["localhost", "127.0.0.1"].includes(projectUrl.hostname))
        ) {
          throw new Error("Production builds require an HTTPS Supabase URL.");
        }
        if (projectUrl.protocol !== "https:" && projectUrl.hostname !== "localhost") {
          throw new Error("Supabase extension access requires HTTPS (HTTP is allowed for localhost).");
        }
        hostPermissions.push(`${projectUrl.origin}/*`);
      }

      if (callbackUrlValue) {
        let callbackUrl: URL;
        try {
          callbackUrl = new URL(callbackUrlValue);
        } catch {
          throw new Error("VITE_SUPABASE_CONFIRMATION_CALLBACK_URL must be a valid URL.");
        }
        const isLocalhost =
          callbackUrl.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(callbackUrl.hostname);
        const callbackUsesLocalhost = ["localhost", "127.0.0.1"].includes(
          callbackUrl.hostname,
        );
        if (productionBuild && callbackUsesLocalhost) {
          throw new Error(
            "Production builds cannot use a localhost Supabase callback URL.",
          );
        }
        if (callbackUrl.protocol !== "https:" && !isLocalhost) {
          throw new Error("The auth callback must use HTTPS (HTTP is allowed for localhost).");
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
      }

      if (apiUrlValue) {
        let apiUrl: URL;
        try {
          apiUrl = new URL(apiUrlValue);
        } catch {
          throw new Error("VITE_FITSENSE_API_URL must be a valid URL.");
        }
        const isLocalhost = ["localhost", "127.0.0.1"].includes(apiUrl.hostname);
        if (productionBuild && isLocalhost) {
          throw new Error("Production builds cannot use a localhost FitSense API URL.");
        }
        if (apiUrl.protocol !== "https:" && !(apiUrl.protocol === "http:" && isLocalhost)) {
          throw new Error("The FitSense API must use HTTPS (HTTP is allowed for localhost).");
        }
        if (apiUrl.pathname !== "/" || apiUrl.search || apiUrl.hash) {
          throw new Error("VITE_FITSENSE_API_URL must contain only the API server origin.");
        }
        hostPermissions.push(`${apiUrl.origin}/*`);
      }

      if (hostPermissions.length > 0) {
        manifest.host_permissions = [...new Set(hostPermissions)];
      }
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, "VITE_");
  return {
    publicDir: false,
    plugins: [
      react(),
      extensionManifestPlugin(
        env.VITE_SUPABASE_URL,
        env.VITE_SUPABASE_PUBLISHABLE_KEY,
        env.VITE_SUPABASE_CONFIRMATION_CALLBACK_URL,
        env.VITE_FITSENSE_API_URL,
        mode === "production",
      ),
    ],
    build: {
      rollupOptions: {
        input: {
          popup: resolve(rootDir, "index.html"),
          options: resolve(rootDir, "options.html"),
          authCallback: resolve(rootDir, "auth/callback.html"),
          background: resolve(rootDir, "src/background/index.ts"),
          content: resolve(rootDir, "src/content/index.ts"),
        },
        output: {
          entryFileNames: "assets/[name].js",
          chunkFileNames: "assets/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash][extname]",
        },
      },
    },
  };
});
