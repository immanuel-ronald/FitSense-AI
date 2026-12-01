import type { ProductDetection } from "../adapters/types";

export type ProductDetector = (
  document: Document,
  pageUrl: string,
) => ProductDetection | null;

export interface MonitorOptions {
  debounceMs?: number;
  maxScans?: number;
}

export function watchProductPage(
  document: Document,
  getPageUrl: () => string,
  detect: ProductDetector,
  publish: (detection: ProductDetection | null) => void,
  options: MonitorOptions = {},
): () => void {
  const debounceMs = options.debounceMs ?? 400;
  const maxScans = options.maxScans ?? 20;
  let pageUrl = getPageUrl();
  let scans = 0;
  let lastResult = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  const delayedScans = new Set<ReturnType<typeof setTimeout>>();
  const root = document.documentElement;

  const scan = (force = false) => {
    timer = null;
    const nextUrl = getPageUrl();
    if (nextUrl !== pageUrl) {
      pageUrl = nextUrl;
      scans = 0;
      lastResult = "";
    }
    if (!force && scans >= maxScans) return;

    scans += 1;
    const detection = detect(document, pageUrl);
    const signature = JSON.stringify(detection);
    if (signature !== lastResult) {
      lastResult = signature;
      publish(detection);
    }
  };

  const scheduleScan = (delay = debounceMs, force = false) => {
    if (timer !== null) clearTimeout(timer);
    if (force || scans < maxScans) timer = setTimeout(() => scan(force), delay);
  };

  const observer = new MutationObserver((records) => {
    if (records.every((record) =>
      record.target instanceof Element &&
      (record.target.id === "fitsense-ai-overlay" || record.target.closest("#fitsense-ai-overlay")),
    )) return;
    if (getPageUrl() !== pageUrl) {
      scheduleScan(0);
    } else {
      scheduleScan();
    }
  });

  const onNavigation = () => scheduleScan(0);
  const onSizeGuideClick = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element) || target.closest("#fitsense-ai-overlay")) return;
    const control = target.closest("button,a,[role='button'],[aria-expanded]");
    if (!control) return;
    const label = [
      control.textContent,
      control.getAttribute("aria-label"),
      control.getAttribute("title"),
      control.getAttribute("data-testid"),
    ].filter(Boolean).join(" ");
    if (!/\b(size\s*(?:chart|guide)|sizing\s*guide|guide\s*des\s*tailles)\b/i.test(label)) return;
    for (const delay of [0, 250, 800]) {
      const scanTimer = setTimeout(() => {
        delayedScans.delete(scanTimer);
        scan(true);
      }, delay);
      delayedScans.add(scanTimer);
    }
  };
  scan();
  if (root) observer.observe(root, { childList: true, subtree: true, characterData: true });
  window.addEventListener("popstate", onNavigation);
  window.addEventListener("hashchange", onNavigation);
  document.addEventListener("click", onSizeGuideClick, true);

  const history = window.history as History & { __fitsenseHistoryPatched?: boolean };
  if (!history.__fitsenseHistoryPatched) {
    const originalPushState = history.pushState.bind(history);
    const originalReplaceState = history.replaceState.bind(history);
    history.pushState = ((...args: Parameters<History["pushState"]>) => {
      const result = originalPushState(...args);
      scheduleScan(0);
      return result;
    }) as History["pushState"];
    history.replaceState = ((...args: Parameters<History["replaceState"]>) => {
      const result = originalReplaceState(...args);
      scheduleScan(0);
      return result;
    }) as History["replaceState"];
    Object.defineProperty(history, "__fitsenseHistoryPatched", {
      value: true,
      configurable: false,
      writable: false,
    });
  }

  return () => {
    if (timer !== null) clearTimeout(timer);
    delayedScans.forEach(clearTimeout);
    delayedScans.clear();
    observer.disconnect();
    window.removeEventListener("popstate", onNavigation);
    window.removeEventListener("hashchange", onNavigation);
    document.removeEventListener("click", onSizeGuideClick, true);
  };
}
