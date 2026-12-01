import type {
  ProductCategory,
  ProductDetection,
  ProductInfo,
  SiteAdapter,
  SupportedSite,
} from "./types";

export interface AdapterSelectors {
  productMarkers: string[];
  name: string[];
  brand: string[];
  category: string[];
  image: string[];
  price: string[];
  sizes: string[];
}

interface StructuredProduct {
  name: string | null;
  brand: string | null;
  category: string | null;
  imageUrl: string | null;
  productUrl: string | null;
  price: string | null;
  sizes: string[];
}

const clothingSizePattern =
  /\b(?:EXTRA\s+SMALL|X[-\s]?SMALL|SMALL|MEDIUM|EXTRA\s+LARGE|X[-\s]?LARGE|LARGE|XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[2-4]XL|ONE\s+SIZE|ONE[-\s]SIZE|(?:EU|US|UK)\s*\d{1,2}|\d{1,2}(?:\.\d)?)\b/i;

function cleanText(value: string | null | undefined): string | null {
  const cleaned = value?.replace(/\s+/g, " ").trim();
  return cleaned || null;
}

function asText(value: unknown): string | null {
  if (typeof value === "string" || typeof value === "number") {
    return cleanText(String(value));
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const result = asText(item);
      if (result) return result;
    }
  }
  if (typeof value === "object" && value !== null && "@value" in value) {
    return asText((value as Record<string, unknown>)["@value"]);
  }
  return null;
}

function asImage(value: unknown, baseUrl: string): string | null {
  const candidate =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? asText((value as Record<string, unknown>).url) ??
        asText((value as Record<string, unknown>).contentUrl)
      : asText(value);
  return candidate ? safeUrl(candidate, baseUrl) : null;
}

function safeUrl(value: string, baseUrl: string): string | null {
  try {
    const url = new URL(value, baseUrl);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function meta(document: Document, ...keys: string[]): string | null {
  for (const key of keys) {
    const element = document.querySelector<HTMLMetaElement>(
      `meta[property="${key}"], meta[name="${key}"]`,
    );
    const value = cleanText(element?.content);
    if (value) return value;
  }
  return null;
}

function firstText(document: Document, selectors: string[]): string | null {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (!element || element.closest("[hidden], [aria-hidden='true']")) continue;
    const value = cleanText(element.textContent);
    if (value) return value;
  }
  return null;
}

function firstImage(document: Document, selectors: string[], baseUrl: string): string | null {
  for (const selector of selectors) {
    const element = document.querySelector<HTMLImageElement>(selector);
    if (!element || element.closest("[hidden], [aria-hidden='true']")) continue;
    const source =
      element.getAttribute("content") ??
      element.getAttribute("src") ??
      element.getAttribute("data-src") ??
      element.getAttribute("srcset")?.split(",")[0]?.trim().split(/\s+/)[0];
    if (source) {
      const url = safeUrl(source, baseUrl);
      if (url) return url;
    }
  }
  return null;
}

function collectProductNodes(
  value: unknown,
  output: Record<string, unknown>[],
  ignoreProducts = false,
): void {
  if (Array.isArray(value)) {
    value.forEach((item) => collectProductNodes(item, output, ignoreProducts));
    return;
  }
  if (typeof value !== "object" || value === null) return;

  const node = value as Record<string, unknown>;
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
  if (
    !ignoreProducts &&
    types.some((type) => typeof type === "string" && type.toLowerCase() === "product")
  ) {
    output.push(node);
  }
  for (const [key, child] of Object.entries(node)) {
    const nestedProductsAreSecondary = [
      "itemListElement",
      "hasVariant",
      "isRelatedTo",
      "isSimilarTo",
      "isAccessoryOrSparePartFor",
    ].includes(key);
    collectProductNodes(child, output, ignoreProducts || nestedProductsAreSecondary);
  }
}

function parseStructuredProducts(document: Document, baseUrl: string): StructuredProduct[] {
  const nodes: Record<string, unknown>[] = [];
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      collectProductNodes(JSON.parse(script.textContent ?? ""), nodes);
    } catch {
      // Other structured data and DOM metadata may still provide usable details.
    }
  }

  return nodes.map((node) => {
    const brandValue = node.brand;
    const brand =
      typeof brandValue === "object" && brandValue !== null
        ? asText((brandValue as Record<string, unknown>).name)
        : asText(brandValue);
    return {
      name: asText(node.name),
      brand,
      category: asText(node.category),
      imageUrl: asImage(node.image, baseUrl),
      productUrl: asText(node.url) ? safeUrl(asText(node.url)!, baseUrl) : null,
      price: structuredPrice(node.offers),
      sizes: structuredSizes(node),
    };
  });
}

function structuredPrice(offers: unknown): string | null {
  const offer = Array.isArray(offers) ? offers[0] : offers;
  if (typeof offer !== "object" || offer === null) return null;
  const object = offer as Record<string, unknown>;
  const specification = object.priceSpecification;
  const spec = Array.isArray(specification) ? specification[0] : specification;
  const priceObject =
    typeof spec === "object" && spec !== null ? (spec as Record<string, unknown>) : object;
  const price = asText(priceObject.price ?? object.lowPrice);
  if (!price) return null;
  const currency = asText(priceObject.priceCurrency ?? object.priceCurrency);
  return currency ? `${currency} ${price}` : price;
}

function normalizeSize(value: string | null): string | null {
  if (!value) return null;
  const candidate = value.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  const match = candidate.match(clothingSizePattern);
  if (!match) return null;
  const label = match[0].replace(/\s+/g, " ").toUpperCase();
  const aliases: Record<string, string> = {
    "EXTRA SMALL": "XS",
    "X SMALL": "XS",
    "SMALL": "S",
    "MEDIUM": "M",
    "EXTRA LARGE": "XL",
    "X LARGE": "XL",
    "LARGE": "L",
  };
  const size = aliases[label] ?? label;
  if (/^\d/.test(size)) {
    const numeric = Number.parseFloat(size.replace(/^(?:EU|US|UK)\s*/, ""));
    if (numeric > 60) return null;
  }
  return size;
}

function structuredSizes(product: Record<string, unknown>): string[] {
  const values: string[] = [];
  const directSize = asText(product.size);
  if (directSize) values.push(directSize);

  const properties = Array.isArray(product.additionalProperty)
    ? product.additionalProperty
    : [product.additionalProperty];
  for (const property of properties) {
    if (typeof property !== "object" || property === null) continue;
    const item = property as Record<string, unknown>;
    if (/size/i.test(asText(item.name) ?? "")) {
      const size = asText(item.value);
      if (size) values.push(size);
    }
  }

  const variants = Array.isArray(product.hasVariant) ? product.hasVariant : [product.hasVariant];
  for (const variant of variants) {
    if (typeof variant !== "object" || variant === null) continue;
    const size = asText((variant as Record<string, unknown>).size);
    if (size) values.push(size);
  }

  return uniqueSizes(values);
}

function uniqueSizes(values: string[]): string[] {
  const sizes: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const size = normalizeSize(value);
    if (size && !seen.has(size)) {
      seen.add(size);
      sizes.push(size);
    }
  }
  return sizes;
}

function isUnavailable(element: Element): boolean {
  return (
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true" ||
    /\b(?:disabled|sold[- ]?out|unavailable|out[- ]of[- ]stock)\b/i.test(
      `${element.className} ${element.getAttribute("data-state") ?? ""}`,
    )
  );
}

function readDomSizes(document: Document, selectors: string[]): string[] {
  const values: string[] = [];
  const seenElements = new Set<Element>();
  const sizeContainers = new Set<Element>();

  for (const selector of selectors) {
    for (const element of document.querySelectorAll(selector)) {
      seenElements.add(element);
      const className = typeof element.className === "string" ? element.className : "";
      if (/size/i.test(`${className} ${element.id} ${element.getAttribute("data-testid") ?? ""}`)) {
        sizeContainers.add(element);
      }
    }
  }

  const candidateSelector =
    'button, [role="option"], [role="radio"], label, option, [data-size], [data-size-value], [aria-label*="size" i]';
  for (const container of sizeContainers) {
    if (container.matches(candidateSelector)) seenElements.add(container);
    container.querySelectorAll(candidateSelector).forEach((element) => seenElements.add(element));
  }

  for (const element of seenElements) {
    if (isUnavailable(element) || element.closest("[hidden], [aria-hidden='true']")) continue;
    const candidates = [
      element.getAttribute("data-size"),
      element.getAttribute("data-size-value"),
      element.getAttribute("aria-label"),
      element.getAttribute("value"),
      element.textContent,
    ];
    for (const candidate of candidates) {
      const size = normalizeSize(candidate);
      if (size) values.push(size);
    }
  }

  return uniqueSizes(values);
}

function inferCategory(values: Array<string | null>): ProductCategory | null {
  const text = values.filter(Boolean).join(" ").toLowerCase();
  if (/\b(footwear|shoes?|sneakers?|sandals?|boots?)\b/.test(text)) return null;
  if (/\bdress\s+shirts?\b/.test(text)) return "Tops";
  if (/\b(dresses?|gowns?|jumpsuits?|rompers?)\b/.test(text)) return "Dresses & one-pieces";
  if (/\b(jackets?|coats?|blazers?|cardigans?|outerwear|vests?)\b/.test(text)) return "Outerwear";
  if (/\b(activewear|sports?\s+bras?|gym\s+wear|training\s+wear)\b/.test(text)) return "Activewear";
  if (/\b(jeans?|trousers?|pants?|shorts?|skirts?|leggings?|joggers?|chinos?)\b/.test(text)) {
    return "Bottoms";
  }
  if (
    /\b(t[\s-]?shirts?|tees?|shirts?|blouses?|tops?|sweaters?|hoodies?|sweatshirts?|polos?|kurtas?|camisoles?|tank\s+tops?)\b/.test(
      text,
    )
  ) {
    return "Tops";
  }
  if (/\b(clothing|apparel|garments?)\b/.test(text)) return "Clothing";
  return null;
}

function metadataPrice(document: Document): string | null {
  const amount = meta(document, "product:price:amount", "og:price:amount");
  if (!amount) return null;
  const currency = meta(document, "product:price:currency", "og:price:currency");
  return currency ? `${currency} ${amount}` : amount;
}

function siteMatches(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function createSiteAdapter(
  site: SupportedSite,
  siteName: string,
  domains: string[],
  selectors: AdapterSelectors,
): SiteAdapter {
  return {
    site,
    siteName,
    matches(url) {
      return domains.some((domain) => siteMatches(url.hostname.toLowerCase(), domain));
    },
    extract(document, pageUrl) {
      const safePageUrl = safeUrl(pageUrl, pageUrl) ?? pageUrl;
      const parsedUrl = new URL(safePageUrl);
      if (!this.matches(parsedUrl)) {
        return {
          status: "not-detected",
          site,
          siteName,
          pageUrl: safePageUrl,
          reason: "This page is outside the supported site.",
          product: null,
        };
      }

      const structuredProducts = parseStructuredProducts(document, safePageUrl);
      const structured = structuredProducts.find((item) =>
        inferCategory([item.category, item.name]) !== null,
      ) ?? structuredProducts[0] ?? null;

      const ogTitle = meta(document, "og:title", "twitter:title");
      const domName = firstText(document, selectors.name);
      const visibleName = firstText(document, ["h1", "main h2"]);
      const name = structured?.name ?? ogTitle ?? domName ?? visibleName;
      const categoryText = firstText(document, selectors.category);
      const ogCategory = meta(document, "product:category", "article:section");
      const category = inferCategory([
        structured?.category ?? null,
        structured?.name ?? null,
        ogCategory,
        categoryText,
        name,
      ]);

      const hasProductSignal =
        structuredProducts.length > 0 ||
        meta(document, "og:type")?.toLowerCase() === "product" ||
        selectors.productMarkers.some((selector) => document.querySelector(selector) !== null);

      const resultBase = { site, siteName, pageUrl: safePageUrl };
      if (!hasProductSignal) {
        return {
          ...resultBase,
          status: "not-detected",
          reason: "No product details were found on this page.",
          product: null,
        };
      }
      if (!category) {
        return {
          ...resultBase,
          status: "not-detected",
          reason: "This page doesn't provide enough information to confirm it is clothing.",
          product: null,
        };
      }

      const brand =
        structured?.brand ??
        meta(document, "product:brand", "brand") ??
        firstText(document, selectors.brand);
      const imageUrl =
        structured?.imageUrl ??
        asImage(meta(document, "og:image", "twitter:image"), safePageUrl) ??
        firstImage(document, selectors.image, safePageUrl);
      const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
      const structuredUrl = structured?.productUrl;
      const productUrl =
        structuredUrl && new URL(structuredUrl).hostname === parsedUrl.hostname
          ? structuredUrl
          : canonical && new URL(canonical, safePageUrl).hostname === parsedUrl.hostname
            ? new URL(canonical, safePageUrl).href
            : safePageUrl;
      const sizes = uniqueSizes([
        ...(structured?.sizes ?? []),
        ...readDomSizes(document, selectors.sizes),
      ]);
      const price =
        structured?.price ??
        metadataPrice(document) ??
        firstText(document, selectors.price);

      const product: ProductInfo = {
        name,
        brand,
        category,
        description: null,
        imageUrl,
        productUrl,
        sizes,
        price,
        sizeChart: null,
        sizeChartTextCandidate: null,
        sizeGuideAvailable: false,
      };

      return {
        ...resultBase,
        status: "detected",
        reason: sizes.length > 0
          ? "Clothing product details detected."
          : "Product detected; available sizes were not found on the page.",
        product,
      };
    },
  };
}
