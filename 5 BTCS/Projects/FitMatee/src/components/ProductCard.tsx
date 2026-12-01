import { useState } from "react";
import type { ProductDetection } from "../adapters/types";
import type { SizeRecommendation } from "../recommendation/engine";

export function ProductCard({
  detection,
  onAnalyze,
  recommendation,
  aiExplanation,
  onExplain,
  aiLoading,
  onInterpretChart,
}: {
  detection: ProductDetection;
  onAnalyze: () => void;
  recommendation: SizeRecommendation | null;
  aiExplanation: string;
  onExplain: () => void;
  aiLoading: boolean;
  onInterpretChart: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const product = detection.product;
  if (!product) return null;

  return (
    <section className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
          <span className="text-xs font-semibold text-emerald-800">Clothing product detected</span>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-muted">
          {detection.siteName}
        </span>
      </header>

      <div className="mt-4 flex gap-3">
        {product.imageUrl && !imageFailed ? (
          <img
            src={product.imageUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="h-24 w-[72px] shrink-0 rounded-xl bg-slate-100 object-cover"
          />
        ) : (
          <div
            className="grid h-24 w-[72px] shrink-0 place-items-center rounded-xl bg-slate-100 text-[10px] text-muted"
            aria-label="Product image unavailable"
          >
            Image unavailable
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-accent">
            {product.brand ?? "Brand not available"}
          </p>
          <h2 className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-ink">
            {product.name ?? "Product name unavailable"}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {product.category}{product.price ? ` · ${product.price}` : ""}
          </p>
          {product.description && (
            <p className="mt-2 line-clamp-2 text-[11px] leading-4 text-muted">{product.description}</p>
          )}
        </div>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-muted">Available sizes</span>
          {product.sizes.length > 0 ? (
            <div className="flex flex-wrap justify-end gap-1.5" aria-label="Available sizes">
              {product.sizes.map((size) => (
                <span key={size} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-ink">
                  {size}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-right text-[11px] text-muted">Not found on this page</span>
          )}
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-4 text-muted">
        {product.sizeChart
          ? `Size chart found (${product.sizeChart.kind} measurements).`
          : product.sizeGuideAvailable
            ? "Open the size guide on the product page to let FitSense inspect it."
            : "No reliable chart found. FitSense will not guess measurements."}
      </p>
      <a
        href={product.productUrl}
        target="_blank"
        rel="noreferrer"
        className="mt-3 block truncate text-[11px] text-accent hover:underline"
      >
        View product page
      </a>
      <button
        type="button"
        onClick={onAnalyze}
        className="mt-3 w-full rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-200"
      >
        Analyze Product
      </button>
      {recommendation && (
        <div className="mt-3 rounded-xl bg-slate-50 p-3" aria-live="polite">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-accent">Recommendation</span>
            <span className="text-[10px] capitalize text-muted">{recommendation.confidence} confidence</span>
          </div>
          <p className="mt-1 text-lg font-bold text-ink">
            {recommendation.recommendedSize ?? "No reliable match"}
          </p>
          {recommendation.alternativeSize && (
            <p className="text-xs text-muted">Alternative: {recommendation.alternativeSize}</p>
          )}
          <p className="mt-1 text-[11px] leading-4 text-muted">{recommendation.explanation}</p>
          {aiExplanation && (
            <p className="mt-2 border-t border-slate-200 pt-2 text-[11px] leading-4 text-muted">
              AI explanation: {aiExplanation}
            </p>
          )}
          {recommendation.recommendedSize && import.meta.env.VITE_FITSENSE_API_URL && (
            <>
              <button
                type="button"
                onClick={onExplain}
                disabled={aiLoading}
                className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-ink hover:bg-white disabled:opacity-50"
              >
                {aiLoading ? "Working…" : "Explain comparison with AI"}
              </button>
              <p className="mt-2 text-[10px] leading-4 text-muted">
                Only after you click, the selected size comparison values are sent to the backend for explanation. FitSense does not send your full profile.
              </p>
            </>
          )}
        </div>
      )}
      {product.sizeChartTextCandidate && (
        <div className="mt-3">
          {import.meta.env.VITE_FITSENSE_API_URL ? (
            <>
              <button
                type="button"
                onClick={onInterpretChart}
                disabled={aiLoading}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-ink transition hover:bg-slate-50 disabled:opacity-50"
              >
                {aiLoading ? "Interpreting chart…" : "Interpret chart with AI"}
              </button>
              <p className="mt-2 text-[10px] leading-4 text-muted">
                Only the product name, category and visible chart text are sent to the configured backend. Your body measurements are not sent.
              </p>
            </>
          ) : (
            <p className="text-[10px] leading-4 text-muted">
              AI chart interpretation is not configured in this build. You can enter a chart manually in the on-page FitSense assistant.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
