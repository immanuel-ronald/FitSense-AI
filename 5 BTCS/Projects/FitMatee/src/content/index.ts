import { detectProductPage } from "../adapters";
import {
  updateOverlay,
  removeOverlay,
  initializeOverlayPreference,
  openOverlay,
  applyOverlayChart,
  getOverlayRecommendation,
} from "./overlay";
import { watchProductPage } from "./monitor";
import type { MeasurementProfile, MeasurementKey } from "../types/profile";
import type { ExtensionMessage } from "../shared/messages";

const PROFILE_KEY = "fitsense.measurementProfile.v1";
const CONTROLLER_KEY = "__fitsenseUniversalController";
const measurementKeys: MeasurementKey[] = [
  "chest",
  "shoulder",
  "waist",
  "hip",
  "neck",
  "armLength",
  "sleeveLength",
  "inseam",
  "height",
];

interface ContentController {
  start(): void;
  stop(): void;
}

declare global {
  interface Window {
    __fitsenseUniversalController?: ContentController;
  }
}

function isMeasurementProfile(value: unknown): value is MeasurementProfile {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<MeasurementProfile>;
  if (
    (candidate.unit !== "cm" && candidate.unit !== "in") ||
    typeof candidate.measurements !== "object" ||
    candidate.measurements === null
  ) {
    return false;
  }
  const values = candidate.measurements as Record<string, unknown>;
  return measurementKeys.every(
    (field) =>
      values[field] === null ||
      (typeof values[field] === "number" && Number.isFinite(values[field])),
  );
}

function emptyProfile(): MeasurementProfile {
  return {
    unit: "cm",
    measurements: {
      chest: null,
      shoulder: null,
      waist: null,
      hip: null,
      neck: null,
      armLength: null,
      sleeveLength: null,
      inseam: null,
      height: null,
    },
    updatedAt: null,
  };
}

async function loadLocalProfile(): Promise<MeasurementProfile> {
  const stored = await chrome.storage.local.get(PROFILE_KEY);
  const value = stored[PROFILE_KEY];
  return value === undefined
    ? emptyProfile()
    : isMeasurementProfile(value)
      ? value
      : emptyProfile();
}

const existingController = window[CONTROLLER_KEY];
if (existingController) {
  existingController.start();
} else {
  let stopWatching: (() => void) | null = null;
  let active = false;
  let profile = emptyProfile();

  const publish = (detection: ReturnType<typeof detectProductPage>) => {
    if (!active) return;
    if (!detection?.product) {
      updateOverlay(detection, null);
      chrome.runtime
        .sendMessage({ type: "FITSENSE_PRODUCT_UPDATE", detection })
        .catch((error: unknown) => {
          console.warn("FitSense could not send page status to the extension.", error);
        });
      return;
    }
    void loadLocalProfile()
      .then((loaded) => {
        if (!active) return;
        profile = loaded;
        updateOverlay(detection, profile);
      })
      .catch((error: unknown) => {
        console.warn("FitSense could not load measurements for this page.", error);
        updateOverlay(detection, null);
      });

    chrome.runtime
      .sendMessage({ type: "FITSENSE_PRODUCT_UPDATE", detection })
      .catch((error: unknown) => {
        console.warn("FitSense could not send product details to the extension.", error);
      });
  };

  const start = () => {
    if (active) return;
    active = true;
    void initializeOverlayPreference();
    stopWatching = watchProductPage(
      document,
      () => window.location.href,
      detectProductPage,
      publish,
      { maxScans: 40 },
    );
  };

  const stop = () => {
    active = false;
    stopWatching?.();
    stopWatching = null;
    removeOverlay();
  };

  window[CONTROLLER_KEY] = { start, stop };
  chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === "FITSENSE_CONTENT_DISABLED") {
      stop();
      chrome.runtime
        .sendMessage({ type: "FITSENSE_PRODUCT_UPDATE", detection: null })
        .catch((error: unknown) => {
          console.warn("FitSense could not clear disabled-site state.", error);
        });
      sendResponse({ type: "FITSENSE_ACK" });
      return false;
    }
    if (message.type === "FITSENSE_SHOW_OVERLAY") {
      openOverlay();
      sendResponse({ type: "FITSENSE_ACK" });
      return false;
    }
    if (message.type === "FITSENSE_GET_RECOMMENDATION") {
      openOverlay();
      void loadLocalProfile()
        .then((loaded) => {
          if (!active) return;
          profile = loaded;
          const detection = detectProductPage(document, window.location.href);
          updateOverlay(detection, profile);
          sendResponse({
            type: "FITSENSE_RECOMMENDATION",
            recommendation: getOverlayRecommendation(),
          });
        })
        .catch(() => {
          sendResponse({
            type: "FITSENSE_RECOMMENDATION",
            recommendation: null,
          });
        });
      return true;
    }
    if (message.type === "FITSENSE_APPLY_CHART") {
      const detection = applyOverlayChart(message.sizeChart, message.suggestedCategory);
      if (detection) {
        chrome.runtime
          .sendMessage({ type: "FITSENSE_PRODUCT_UPDATE", detection })
          .catch((error: unknown) => {
            console.warn("FitSense could not update the interpreted size chart.", error);
          });
      }
      sendResponse({ type: "FITSENSE_ACK" });
      return false;
    }
    return false;
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (!active || area !== "local" || !changes[PROFILE_KEY]) return;
    void loadLocalProfile()
      .then((loaded) => {
        if (!active) return;
        profile = loaded;
        const detection = detectProductPage(document, window.location.href);
        updateOverlay(detection, profile);
      })
      .catch((error: unknown) => {
        console.warn("FitSense could not refresh measurements for this page.", error);
      });
  });
  start();
}
