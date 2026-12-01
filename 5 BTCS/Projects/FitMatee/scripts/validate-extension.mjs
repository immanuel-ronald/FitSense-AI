import { readdir, readFile, stat } from "node:fs/promises";
import { resolve, relative } from "node:path";

const distDir = resolve("dist");
const manifest = JSON.parse(await readFile(resolve(distDir, "manifest.json"), "utf8"));

if (manifest.manifest_version !== 3) {
  throw new Error("The built extension must use Manifest V3.");
}
if (manifest.content_scripts?.length) {
  throw new Error("FitSense must not install a content script on every site.");
}
if (!Array.isArray(manifest.permissions) || !Array.isArray(manifest.optional_host_permissions)) {
  throw new Error("The built extension is missing its permission declarations.");
}
if (
  (manifest.host_permissions ?? []).some((permission) =>
    /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/)/i.test(permission),
  )
) {
  throw new Error("A localhost origin remains in the built extension's required host permissions.");
}
if (manifest.permissions.some((permission) => !["storage", "scripting", "activeTab"].includes(permission))) {
  throw new Error("The built extension requests an unreviewed permission.");
}
if (
  manifest.optional_host_permissions.some(
    (permission) => !["http://*/*", "https://*/*"].includes(permission),
  )
) {
  throw new Error("Optional site access must remain limited to HTTP(S) sites.");
}
if (manifest.content_security_policy?.extension_pages !== "script-src 'self'; object-src 'self'") {
  throw new Error("The extension page Content Security Policy is not the expected restrictive policy.");
}

for (const file of [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  manifest.options_page,
]) {
  if (typeof file !== "string" || !(await exists(resolve(distDir, file)))) {
    throw new Error(`The built extension is missing a manifest entry file: ${String(file)}`);
  }
}

const files = await listFiles(distDir);
for (const file of files) {
  if (!/\.(?:html|js|css)$/.test(file)) continue;
  const text = (await readFile(file)).toString("utf8");
  if (/http:\/\/localhost:(?:5173|8000)(?=\/|["'])/i.test(text)) {
    throw new Error(`A configured local callback or API URL remains in ${relative(distDir, file)}.`);
  }
  if (/OPENROUTER_API_KEY/i.test(text)) {
    throw new Error(`A server-side credential marker appears in ${relative(distDir, file)}.`);
  }
  if (/<script[^>]+src=["']https?:\/\//i.test(text)) {
    throw new Error(`A remotely hosted script appears in ${relative(distDir, file)}.`);
  }
}

console.log(`Validated Manifest V3 extension package (${files.length} files).`);

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = await Promise.all(
    entries.map((entry) => {
      const path = resolve(directory, entry.name);
      return entry.isDirectory() ? listFiles(path) : [path];
    }),
  );
  return paths.flat();
}
