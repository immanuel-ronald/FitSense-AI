import type { ProductDetection, SiteAdapter } from "./types";
import { amazonAdapter } from "./amazon";
import { hmAdapter } from "./hm";
import { myntraAdapter } from "./myntra";
import { zaraAdapter } from "./zara";
import { detectUniversalProduct, extractUniversalSizeChartData } from "./universal";

export { amazonAdapter, hmAdapter, myntraAdapter, zaraAdapter };
export * from "./types";

export const siteAdapters: SiteAdapter[] = [
  myntraAdapter,
  amazonAdapter,
  hmAdapter,
  zaraAdapter,
];

export function detectProductPage(
  document: Document,
  pageUrl: string,
): ProductDetection | null {
  let url: URL;
  try {
    url = new URL(pageUrl);
  } catch {
    return null;
  }

  const adapter = siteAdapters.find((candidate) => candidate.matches(url));
  const generic = detectUniversalProduct(document, url.href);
  if (!adapter) return generic;

  const specific = adapter.extract(document, url.href);
  if (specific.status !== "detected" || !specific.product) {
    if (generic.status !== "detected" || !generic.product) return specific;
    return { ...generic, site: adapter.site, siteName: adapter.siteName };
  }

  const genericProduct = generic.status === "detected" ? generic.product : null;
  const chartData = extractUniversalSizeChartData(document);
  return {
    ...specific,
    reason: generic.status === "detected" ? generic.reason : specific.reason,
    site: adapter.site,
    siteName: adapter.siteName,
    product: {
      ...specific.product,
      ...(genericProduct ?? {}),
      name: genericProduct?.name ?? specific.product.name,
      brand: genericProduct?.brand ?? specific.product.brand,
      description: genericProduct?.description ?? specific.product.description,
      imageUrl: genericProduct?.imageUrl ?? specific.product.imageUrl,
      price: genericProduct?.price ?? specific.product.price,
      sizes:
        specific.product.sizes.length > 0
          ? specific.product.sizes
          : genericProduct?.sizes ?? specific.product.sizes,
      sizeChart: genericProduct?.sizeChart ?? chartData.sizeChart ?? specific.product.sizeChart,
      sizeChartTextCandidate:
        genericProduct?.sizeChartTextCandidate ??
        chartData.sizeChartTextCandidate ??
        specific.product.sizeChartTextCandidate,
      sizeGuideAvailable:
        Boolean(genericProduct?.sizeGuideAvailable || chartData.sizeGuideAvailable || specific.product.sizeGuideAvailable),
    },
  };
}
