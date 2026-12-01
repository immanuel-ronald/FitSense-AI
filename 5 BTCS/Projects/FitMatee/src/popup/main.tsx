import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { ProductDetection } from "../adapters/types";
import { BrandMark } from "../components/BrandMark";
import { ProductCard } from "../components/ProductCard";
import { loadProfile } from "../services/profileStorage";
import { getSupabaseClient } from "../services/supabaseClient";
import { interpretChartWithAI } from "../services/aiChart";
import { explainRecommendationWithAI } from "../services/aiExplanation";
import type { ExtensionMessage, ExtensionResponse } from "../shared/messages";
import { measurementFields, type MeasurementProfile } from "../types/profile";
import type { SizeRecommendation } from "../recommendation/engine";
import "./style.css";

function getExtensionRuntime(): typeof chrome.runtime | undefined {
  return typeof chrome === "undefined" ? undefined : chrome.runtime;
}

function Popup() {
  const [profile, setProfile] = useState<MeasurementProfile | null>(null);
  const [error, setError] = useState("");
  const [productState, setProductState] = useState<"loading" | "ready">("loading");
  const [detection, setDetection] = useState<ProductDetection | null>(null);
  const [productError, setProductError] = useState("");
  const [analysisMessage, setAnalysisMessage] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [recommendation, setRecommendation] = useState<SizeRecommendation | null>(null);
  const [aiExplanation, setAiExplanation] = useState("");
  const [siteOrigin, setSiteOrigin] = useState("");
  const [sitePermissionPattern, setSitePermissionPattern] = useState("");
  const [siteEnabled, setSiteEnabled] = useState(false);
  const [siteMessage, setSiteMessage] = useState("");
  const [sitePermissionLoading, setSitePermissionLoading] = useState(false);
  const activeTabId = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const runtime = getExtensionRuntime();
    let listeningForMessages = false;
    const handleMessage = (message: ExtensionMessage) => {
      if (
        message.type === "FITSENSE_PRODUCT_STATE_CHANGED" &&
        (activeTabId.current === null || message.tabId === activeTabId.current)
      ) {
        setDetection(message.detection);
        setRecommendation(null);
        setAiExplanation("");
        setProductState("ready");
        setProductError("");
      }
    };

    if (runtime?.onMessage) {
      runtime.onMessage.addListener(handleMessage);
      listeningForMessages = true;
    }
    loadProfile().then(setProfile).catch(() => setError("Profile unavailable"));
    if (!runtime?.sendMessage) {
      setProductError("Product detection is available when you open FitSense AI from its Chrome or Edge extension.");
      setProductState("ready");
    } else {
      if (typeof chrome !== "undefined" && chrome.tabs?.query && chrome.permissions?.contains) {
        chrome.tabs
          .query({ active: true, lastFocusedWindow: true })
          .then(async (tabs) => {
            const tab = tabs[0];
            activeTabId.current = tab?.id ?? null;
            if (!tab?.url || !tab.id) return;
            let url: URL;
            try {
              url = new URL(tab.url);
            } catch {
              return;
            }
            if (url.protocol !== "http:" && url.protocol !== "https:") return;
            setSiteOrigin(url.origin);
            const originPattern = `${url.protocol}//${url.hostname}/*`;
            setSitePermissionPattern(originPattern);
            const granted = await chrome.permissions.contains({
              origins: [originPattern],
            });
            if (active) setSiteEnabled(granted);
          })
          .catch(() => {
            if (active) setSiteMessage("The active website could not be checked.");
          });
      }
      void runtime.sendMessage({ type: "FITSENSE_PING" }).catch(() => undefined);
      runtime
        .sendMessage({ type: "FITSENSE_GET_ACTIVE_PRODUCT" })
        .then((response: ExtensionResponse) => {
          if (!active) return;
          if (response.type === "FITSENSE_PRODUCT_STATE") {
            activeTabId.current = response.tabId;
            setDetection(response.detection);
            setProductState("ready");
          } else if (response.type === "FITSENSE_ERROR") {
            setProductError(response.message);
            setProductState("ready");
          }
        })
        .catch(() => {
          if (active) {
            setProductError("Product details are temporarily unavailable.");
            setProductState("ready");
          }
        });
    }

    return () => {
      active = false;
      if (listeningForMessages) runtime?.onMessage.removeListener(handleMessage);
    };
  }, []);

  const count = profile
    ? measurementFields.filter((field) => profile.measurements[field] !== null).length
    : 0;

  async function handleAnalyze() {
    setAnalysisMessage("");
    if (!profile || count === 0) {
      await openOptionsPage();
      return;
    }
    if (
      activeTabId.current === null ||
      typeof chrome === "undefined" ||
      !chrome.tabs?.sendMessage
    ) {
      setAnalysisMessage("Enable FitSense on this website to show its on-page recommendation.");
      return;
    }
    try {
      const response = await chrome.tabs.sendMessage(activeTabId.current, {
        type: "FITSENSE_GET_RECOMMENDATION",
      } satisfies ExtensionMessage);
      if (response.type !== "FITSENSE_RECOMMENDATION") {
        throw new Error("FitSense could not analyze this product.");
      }
      setRecommendation(response.recommendation);
      setAiExplanation("");
      setAnalysisMessage(
        response.recommendation?.recommendedSize
          ? "Recommendation calculated from the visible chart and your local measurements."
          : "No reliable recommendation is available. Open the size guide or add a chart in the on-page assistant.",
      );
    } catch {
      setAnalysisMessage("FitSense is not active on this page. Enable it for this website first.");
    }
  }

  async function handleExplainRecommendation() {
    const product = detection?.product;
    if (!product || !recommendation) return;
    setAiLoading(true);
    setAnalysisMessage("");
    try {
      const { data, error: sessionError } = await getSupabaseClient().auth.getSession();
      if (sessionError) throw new Error(`Could not verify your FitSense session: ${sessionError.message}`);
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Sign in to FitSense before requesting an AI explanation.");
      const explanation = await explainRecommendationWithAI(
        product,
        recommendation,
        accessToken,
      );
      setAiExplanation(explanation);
    } catch (error) {
      setAnalysisMessage(
        error instanceof Error ? error.message : "The AI explanation failed; the deterministic explanation remains available.",
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleInterpretChart() {
    const product = detection?.product;
    if (!product) return;
    setAiLoading(true);
    setAnalysisMessage("");
    try {
      const { data, error: sessionError } = await getSupabaseClient().auth.getSession();
      if (sessionError) throw new Error(`Could not verify your FitSense session: ${sessionError.message}`);
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Sign in to FitSense before using AI chart interpretation.");
      const sizeChart = await interpretChartWithAI(product, accessToken);
      const updatedProduct = {
        ...product,
        category: sizeChart.suggestedCategory ?? product.category,
        sizeChart,
      };
      const updatedDetection = { ...detection, product: updatedProduct };
      setDetection(updatedDetection);
      setRecommendation(null);
      setAiExplanation("");
      if (activeTabId.current !== null && typeof chrome !== "undefined" && chrome.tabs?.sendMessage) {
        await chrome.tabs.sendMessage(activeTabId.current, {
          type: "FITSENSE_APPLY_CHART",
          sizeChart,
          suggestedCategory: sizeChart.suggestedCategory,
        } satisfies ExtensionMessage);
      }
      setAnalysisMessage("The chart was interpreted and its size labels and measurements were checked against the page text.");
    } catch (error) {
      setAnalysisMessage(
        error instanceof Error ? error.message : "AI chart interpretation failed. Enter the chart manually instead.",
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleToggleSite() {
    if (
      !siteOrigin ||
      !sitePermissionPattern ||
      activeTabId.current === null ||
      typeof chrome === "undefined" ||
      !chrome.permissions ||
      !chrome.runtime?.sendMessage
    ) {
      setSiteMessage("This page cannot be enabled from the extension.");
      return;
    }

    const originPattern = sitePermissionPattern;
    setSitePermissionLoading(true);
    setSiteMessage("");
    let permissionWasNewlyGranted = false;
    try {
      if (siteEnabled) {
        const disabled = await chrome.runtime.sendMessage({
          type: "FITSENSE_DISABLE_SITE",
          tabId: activeTabId.current,
        } satisfies ExtensionMessage);
        if (disabled.type !== "FITSENSE_ACK") {
          throw new Error("FitSense could not disable this site.");
        }
        const removed = await chrome.permissions.remove({ origins: [originPattern] });
        if (!removed) throw new Error("FitSense could not remove this website's permission.");
        setSiteEnabled(false);
        setDetection(null);
        setSiteMessage("FitSense is disabled on this site.");
        return;
      }

      const granted = await chrome.permissions.request({ origins: [originPattern] });
      if (!granted) {
        setSiteMessage("Site access was not granted. FitSense did not scan this page.");
        return;
      }
      permissionWasNewlyGranted = true;
      const response = await chrome.runtime.sendMessage({
        type: "FITSENSE_ENABLE_SITE",
        tabId: activeTabId.current,
      } satisfies ExtensionMessage);
      if (response.type === "FITSENSE_ERROR") throw new Error(response.message);
      if (response.type !== "FITSENSE_SITE_PERMISSION" || !response.granted) {
        throw new Error("FitSense could not start on this page.");
      }
      setSiteEnabled(true);
      setProductError("");
      setProductState("loading");
      setSiteMessage("FitSense is enabled for this website.");
    } catch (error) {
      if (permissionWasNewlyGranted) {
        await chrome.permissions.remove({ origins: [originPattern] }).catch(() => false);
      }
      setSiteMessage(
        error instanceof Error ? error.message : "The site permission could not be updated.",
      );
    } finally {
      setSitePermissionLoading(false);
    }
  }

  async function openOptionsPage() {
    const runtime = getExtensionRuntime();
    if (!runtime?.openOptionsPage) {
      setAnalysisMessage("Settings are available when you open FitSense AI from its Chrome or Edge extension.");
      return;
    }
    try {
      await runtime.openOptionsPage();
    } catch {
      setAnalysisMessage("Open FitSense settings to manage your measurements.");
    }
  }

  return (
    <main className="w-[360px] bg-canvas p-5 text-ink">
      <header className="flex items-center justify-between">
        <BrandMark />
        <span className="rounded-full bg-mint px-2.5 py-1 text-[10px] font-semibold text-emerald-800">BETA</span>
      </header>
      <section className="mt-6 rounded-2xl bg-ink p-5 text-white">
        <p className="text-xs font-medium text-blue-200">YOUR FIT PROFILE</p>
        <h1 className="mt-2 text-xl font-semibold">Find your feel-good fit.</h1>
        <p className="mt-2 text-sm leading-5 text-slate-300">
          {error || (profile ? `${count} of 9 measurements added` : "Loading your profile…")}
        </p>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-blue-300" style={{ width: `${(count / 9) * 100}%` }} />
        </div>
      </section>
      {productState === "loading" ? (
        <section className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 text-sm text-muted" role="status">
          Checking this page for a clothing product…
        </section>
      ) : productError ? (
        <section className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900" role="alert">
          {productError}
        </section>
      ) : detection?.status === "detected" && detection.product ? (
        <ProductCard
          detection={detection}
          onAnalyze={handleAnalyze}
          recommendation={recommendation}
          aiExplanation={aiExplanation}
          onExplain={() => void handleExplainRecommendation()}
          aiLoading={aiLoading}
          onInterpretChart={() => void handleInterpretChart()}
        />
      ) : detection?.status === "not-detected" ? (
        <section className="mt-4 rounded-2xl border border-slate-100 bg-white p-4">
          <p className="text-xs font-semibold text-ink">No clothing product detected</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            {detection.reason} Supported site: {detection.siteName}.
          </p>
        </section>
      ) : (
        <section className="mt-4 rounded-2xl border border-slate-100 bg-white p-4">
          <p className="text-sm font-semibold">Ready when you are</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            Enable FitSense on a shopping website to detect clothing products and visible size charts.
          </p>
        </section>
      )}
      {siteOrigin && (
        <section className="mt-3 rounded-2xl border border-slate-100 bg-white p-3">
          <p className="truncate text-[11px] text-muted">{siteOrigin}</p>
          <button
            type="button"
            disabled={sitePermissionLoading}
            onClick={() => void handleToggleSite()}
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-ink transition hover:bg-slate-50 disabled:opacity-50"
          >
            {sitePermissionLoading
              ? "Updating site access…"
              : siteEnabled
                ? "Disable FitSense on this site"
                : "Enable FitSense on this site"}
          </button>
          <p className="mt-2 text-[10px] leading-4 text-muted">
            Access is requested only for this website, after you choose to enable it.
          </p>
          {siteMessage && <p className="mt-1 text-[10px] text-muted" role="status">{siteMessage}</p>}
        </section>
      )}
      {analysisMessage && (
        <p className="mt-2 text-xs leading-5 text-muted" role="status">{analysisMessage}</p>
      )}
      <button
        type="button"
        onClick={() => void openOptionsPage()}
        className="mt-4 w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200"
      >
        {count > 0 ? "Edit my measurements" : "Set up my profile"}
      </button>
      <p className="mt-3 text-center text-[11px] text-muted">Measurements stay on this device.</p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
