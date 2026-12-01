import type {
  ProductCategory,
  ProductDetection,
  SizeChart,
  SizeChartMeasurementKey,
} from "../adapters/types";
import { parseManualSizeChart } from "../adapters/universal";
import {
  diagnoseSizeChart,
  recommendSize,
  type FitPreference,
  type SizeRecommendation,
} from "../recommendation/engine";
import type { MeasurementProfile } from "../types/profile";

const HOST_ID = "fitsense-ai-overlay";
const FIT_KEY = "fitsense.fitPreference.v1";
const FIT_OPTIONS: FitPreference[] = ["slim", "regular", "relaxed", "oversized"];
const measurementLabels: Record<SizeChartMeasurementKey, string> = {
  chest: "Chest / bust",
  shoulder: "Shoulder width",
  waist: "Waist",
  hip: "Hip",
  neck: "Neck",
  armLength: "Arm length",
  sleeveLength: "Sleeve length",
  inseam: "Inseam",
  height: "Height",
  frontLength: "Front/body length",
  outseam: "Outseam",
};

let host: HTMLDivElement | null = null;
let shadow: ShadowRoot | null = null;
let expanded = true;
let currentDetection: ProductDetection | null = null;
let currentProfile: MeasurementProfile | null = null;
let preference: FitPreference = "regular";
let manualChart: SizeChart | null = null;
let manualChartDraft = "";
let manualChartKind: SizeChart["kind"] = "unknown";
let statusMessage = "";

function createOverlay(): ShadowRoot {
  if (shadow) return shadow;
  host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText = "all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647";
  shadow = host.attachShadow({ mode: "closed" });
  document.documentElement.append(host);
  return shadow;
}

function recommendation(): SizeRecommendation | null {
  const product = currentDetection?.product;
  if (!product || !currentProfile || !product.sizeChart) return null;
  return recommendSize(
    currentProfile,
    manualChart ?? product.sizeChart,
    product.category,
    preference,
    product.sizes,
  );
}

function profileHasMeasurements(profile: MeasurementProfile | null): boolean {
  return Boolean(
    profile &&
      Object.values(profile.measurements).some((value) => typeof value === "number" && value > 0),
  );
}

function displayRecommendation(result: SizeRecommendation | null): void {
  if (!shadow || !result) return;
  const recommendationNode = shadow.querySelector<HTMLElement>("[data-recommendation]");
  const alternativeNode = shadow.querySelector<HTMLElement>("[data-alternative]");
  const confidenceNode = shadow.querySelector<HTMLElement>("[data-confidence]");
  const explanationNode = shadow.querySelector<HTMLElement>("[data-explanation]");
  const comparisonsNode = shadow.querySelector<HTMLElement>("[data-comparisons]");
  const warningsNode = shadow.querySelector<HTMLElement>("[data-warnings]");

  if (recommendationNode) {
    recommendationNode.textContent = result.recommendedSize ?? "No reliable match";
  }
  if (alternativeNode) {
    alternativeNode.textContent = result.alternativeSize
      ? `Alternative: ${result.alternativeSize}`
      : "No alternative size available";
  }
  if (confidenceNode) confidenceNode.textContent = `${result.confidence} confidence`;
  if (explanationNode) explanationNode.textContent = result.explanation;
  if (comparisonsNode) {
    comparisonsNode.replaceChildren(
      ...result.comparisons.map((item) => {
        const row = document.createElement("li");
        row.textContent =
          `${item.measurement}: ${item.bodyCm} cm body · ${item.chartCm} cm chart · ` +
          `${item.differenceCm > 0 ? "+" : ""}${item.differenceCm} cm from target`;
        return row;
      }),
    );
  }
  if (warningsNode) {
    warningsNode.replaceChildren(
      ...result.missingInformation.map((warning) => {
        const row = document.createElement("li");
        row.textContent = warning;
        return row;
      }),
    );
  }
}

function render(): void {
  const root = createOverlay();
  const detection = currentDetection;
  if (!detection?.product) {
    host?.remove();
    host = null;
    shadow = null;
    return;
  }

  const product = detection.product;
  const result = recommendation();
  root.innerHTML = `
    <style>
      :host{all:initial}
      *{box-sizing:border-box}
      .launcher{border:0;border-radius:999px;background:#10223d;color:white;padding:11px 16px;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 6px 24px #10223d40;cursor:pointer}
      .panel{width:min(360px,calc(100vw - 32px));max-height:min(78vh,700px);overflow:auto;border:1px solid #dce5ef;border-radius:18px;background:#fff;color:#13243d;box-shadow:0 12px 40px #10223d30;font:13px/1.45 system-ui,sans-serif}
      .head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:#10223d;color:#fff}
      .brand{font-weight:750;letter-spacing:.02em}.close{border:0;background:transparent;color:#fff;font-size:20px;cursor:pointer}
      .body{padding:14px 16px}.label{margin:0 0 5px;color:#52708f;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
      h2{margin:0 0 5px;font-size:15px;line-height:1.35}.meta{margin:0 0 12px;color:#52647a;font-size:12px}
      .result{border-radius:13px;background:#f1f6fc;padding:12px;margin:10px 0}
      .size{font-size:27px;font-weight:750;line-height:1.1}.confidence{float:right;color:#406994;font-size:11px;text-transform:capitalize}
      .text{margin:8px 0;color:#465b73;font-size:12px}.list{margin:6px 0 0;padding-left:17px;color:#52647a;font-size:11px}
      .warn{margin:8px 0;padding:9px 10px;border-radius:10px;background:#fff8e8;color:#765718;font-size:11px}
      label{display:block;margin:10px 0 4px;color:#324862;font-size:11px;font-weight:650}
      select,textarea{width:100%;border:1px solid #d5dfeb;border-radius:9px;background:#fff;color:#13243d;padding:8px;font:12px system-ui,sans-serif}
      textarea{min-height:74px;resize:vertical}.button{width:100%;margin-top:8px;border:0;border-radius:10px;background:#2465bd;color:#fff;padding:10px;font:650 12px system-ui,sans-serif;cursor:pointer}
      .small{color:#60748b;font-size:10px}.chart-info{white-space:pre-line}.sizes{display:flex;flex-wrap:wrap;gap:5px;margin:7px 0}
      .chip{border:1px solid #dce5ef;border-radius:7px;padding:3px 7px;font-size:11px}
      .link{color:#2465bd;font-size:11px}
      ${expanded ? ".panel{display:block}.launcher{display:none}" : ".panel{display:none}.launcher{display:block}"}
    </style>
    <button class="launcher" type="button" aria-label="Open FitSense AI">FitSense AI</button>
    <section class="panel" aria-label="FitSense AI size assistant">
      <header class="head"><span class="brand">FitSense AI</span><button class="close" type="button" aria-label="Close size assistant">×</button></header>
      <div class="body">
        <p class="label">Product detected · ${detection.siteName}</p>
        <h2 data-name></h2>
        <p class="meta" data-meta></p>
        <div class="sizes" data-sizes></div>
        <p class="small chart-info" data-chart-status></p>
        <div class="result" data-result>
          <span class="confidence" data-confidence></span>
          <p class="label">Recommended size</p>
          <div class="size" data-recommendation></div>
          <p class="text" data-alternative></p>
          <p class="text" data-explanation></p>
          <ul class="list" data-comparisons></ul>
          <ul class="list" data-warnings></ul>
        </div>
        <p class="warn" data-profile-warning></p>
        <label for="fitsense-fit">Fit preference</label>
        <select id="fitsense-fit">
          <option value="slim">Slim</option><option value="regular">Regular</option>
          <option value="relaxed">Relaxed</option><option value="oversized">Oversized</option>
        </select>
        <div data-chart-entry>
          <label for="fitsense-chart">Add a size chart manually</label>
          <select id="fitsense-chart-kind" aria-label="Chart measurement type">
            <option value="unknown">Type not stated</option><option value="body">Body measurements</option>
            <option value="garment">Finished garment measurements</option>
          </select>
          <textarea id="fitsense-chart" aria-describedby="fitsense-chart-help fitsense-chart-status" placeholder="Size,Chest (cm),Waist (cm)&#10;M,96,80"></textarea>
          <p class="small" id="fitsense-chart-help">Chart text stays on this device. Use explicit cm or inches in each column header.</p>
          <button class="button" type="button" data-parse-chart>Use this chart</button>
          <p class="small" id="fitsense-chart-status" role="status" aria-live="polite" data-status></p>
        </div>
        <a class="link" data-product-link target="_blank" rel="noreferrer">View product page</a>
      </div>
    </section>
  `;

  const nameNode = root.querySelector<HTMLElement>("[data-name]");
  if (nameNode) nameNode.textContent = product.name ?? "Product name unavailable";
  const metaNode = root.querySelector<HTMLElement>("[data-meta]");
  if (metaNode) {
    metaNode.textContent = [product.brand, product.category, product.price]
      .filter(Boolean)
      .join(" · ");
  }
  const sizesNode = root.querySelector<HTMLElement>("[data-sizes]");
  if (sizesNode) {
    sizesNode.replaceChildren(
      ...product.sizes.map((size) => {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = size;
        return chip;
      }),
    );
    if (product.sizes.length === 0) sizesNode.textContent = "Available sizes not found";
  }
  const chartStatus = root.querySelector<HTMLElement>("[data-chart-status]");
  if (chartStatus) {
    const chart = manualChart ?? product.sizeChart;
    if (!chart) {
      chartStatus.textContent = product.sizeGuideAvailable
        ? "Chart not detected yet. Open the size guide and FitSense will rescan its visible page content."
        : "No reliable size chart was found. FitSense will not invent missing measurements.";
    } else {
      const diagnostics = diagnoseSizeChart(
        currentProfile,
        chart,
        product.category,
        product.sizes,
      );
      const recognized = diagnostics.recognizedMeasurements
        .map((key) => measurementLabels[key]);
      const comparable = diagnostics.comparableMeasurements
        .map((key) => measurementLabels[key]);
      const matchingLabel = diagnostics.matchingAvailableSizes.length > 0
        ? diagnostics.matchingAvailableSizes.join(", ")
        : "none";
      const lines = [
        `Chart detected: ${chart.kind === "unknown" ? "measurement type unknown" : `${chart.kind} measurements`}.`,
        `Recognized measurement columns: ${recognized.length > 0 ? recognized.join(", ") : "none"}.`,
        `Size rows extracted: ${diagnostics.extractedRows}.`,
        `Rows matching available sizes: ${diagnostics.matchingAvailableSizes.length}/${product.sizes.length || 0}${product.sizes.length > 0 ? ` (${matchingLabel})` : " (available sizes not detected)"}.`,
        `Comparable for ${product.category}: ${comparable.length > 0 ? comparable.join(", ") : "none"}.`,
      ];
      if (diagnostics.missingProfileMeasurements.length > 0) {
        lines.push(
          `Missing body measurements: ${diagnostics.missingProfileMeasurements.map((key) => measurementLabels[key]).join(", ")}.`,
        );
      }
      if (diagnostics.missingChartMeasurements.length > 0) {
        lines.push(
          `Not present in this chart: ${diagnostics.missingChartMeasurements.map((key) => measurementLabels[key]).join(", ")}.`,
        );
      }
      if (!result?.recommendedSize) {
        lines.push(`Recommendation withheld: ${result?.explanation ?? "add comparable body measurements to your profile."}`);
      }
      chartStatus.textContent = lines.join("\n");
    }
  }
  const resultNode = root.querySelector<HTMLElement>("[data-result]");
  if (resultNode && !result) resultNode.hidden = true;
  displayRecommendation(result);
  const profileWarning = root.querySelector<HTMLElement>("[data-profile-warning]");
  if (profileWarning) {
    profileWarning.textContent = profileHasMeasurements(currentProfile)
      ? ""
      : "Add body measurements in your FitSense extension popup to receive a recommendation.";
    profileWarning.hidden = profileHasMeasurements(currentProfile);
  }
  const entryNode = root.querySelector<HTMLElement>("[data-chart-entry]");
  if (entryNode) entryNode.hidden = false;
  const chartTextarea = root.querySelector<HTMLTextAreaElement>("#fitsense-chart");
  if (chartTextarea) {
    chartTextarea.value = manualChartDraft;
    chartTextarea.addEventListener("input", () => {
      manualChartDraft = chartTextarea.value;
    });
  }
  const chartKindSelect = root.querySelector<HTMLSelectElement>("#fitsense-chart-kind");
  if (chartKindSelect) {
    chartKindSelect.value = manualChartKind;
    chartKindSelect.addEventListener("change", () => {
      const selected = chartKindSelect.value;
      manualChartKind = selected === "body" || selected === "garment" ? selected : "unknown";
    });
  }
  const select = root.querySelector<HTMLSelectElement>("#fitsense-fit");
  if (select) {
    select.value = preference;
    select.addEventListener("change", () => {
      const selected = select.value;
      if (!FIT_OPTIONS.includes(selected as FitPreference)) return;
      preference = selected as FitPreference;
      chrome.storage.local.set({ [FIT_KEY]: preference }).catch((error: unknown) => {
        console.warn("FitSense could not save the fit preference.", error);
      });
      render();
    });
  }
  root.querySelector(".close")?.addEventListener("click", () => {
    expanded = false;
    render();
  });
  root.querySelector(".launcher")?.addEventListener("click", () => {
    expanded = true;
    render();
  });
  root.querySelector("[data-parse-chart]")?.addEventListener("click", () => {
    manualChartDraft = chartTextarea?.value ?? manualChartDraft;
    const parsed = parseManualSizeChart(manualChartDraft, manualChartKind);
    if (!parsed) {
      statusMessage = "Chart not accepted. Use a Size column, measurement columns with cm or in units, and at least one numeric row.";
      render();
      return;
    }
    manualChart = parsed;
    const productWithChart = {
      ...product,
      sizeChart: manualChart,
    };
    currentDetection = { ...detection, product: productWithChart };
    statusMessage = product.sizes.length === 0
      ? `Chart accepted locally (${parsed.rows.length} size row${parsed.rows.length === 1 ? "" : "s"}). No recommendation will be shown until available product sizes are detected.`
      : `Chart accepted locally (${parsed.rows.length} size row${parsed.rows.length === 1 ? "" : "s"}). FitSense recalculated the recommendation using your saved measurements and detected available sizes.`;
    render();
  });
  const link = root.querySelector<HTMLAnchorElement>("[data-product-link]");
  if (link) link.href = product.productUrl;
  const status = root.querySelector<HTMLElement>("[data-status]");
  if (status && statusMessage) status.textContent = statusMessage;
}

export async function initializeOverlayPreference(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get(FIT_KEY);
    const value = stored[FIT_KEY];
    if (typeof value === "string" && FIT_OPTIONS.includes(value as FitPreference)) {
      preference = value as FitPreference;
    }
  } catch (error) {
    console.warn("FitSense could not load the fit preference.", error);
  }
}

export function updateOverlay(
  detection: ProductDetection | null,
  profile: MeasurementProfile | null,
): void {
  if (currentDetection?.product?.productUrl !== detection?.product?.productUrl) {
    manualChart = null;
    manualChartDraft = "";
    manualChartKind = "unknown";
    statusMessage = "";
  }
  currentDetection = detection;
  currentProfile = profile;
  if (!detection?.product) {
    currentProfile = null;
    manualChart = null;
    manualChartDraft = "";
    manualChartKind = "unknown";
    statusMessage = "";
    host?.remove();
    host = null;
    shadow = null;
    return;
  }
  render();
}

export function openOverlay(): void {
  expanded = true;
  render();
}

export function getOverlayRecommendation(): SizeRecommendation | null {
  return recommendation();
}

export function applyOverlayChart(
  chart: SizeChart,
  suggestedCategory?: ProductCategory,
): ProductDetection | null {
  const detection = currentDetection;
  if (!detection?.product) return null;
  const product = {
    ...detection.product,
    category: suggestedCategory ?? detection.product.category,
    sizeChart: chart,
  };
  currentDetection = { ...detection, product };
  render();
  return currentDetection;
}

export function removeOverlay(): void {
  host?.remove();
  host = null;
  shadow = null;
  currentDetection = null;
  currentProfile = null;
  manualChart = null;
  statusMessage = "";
}
