import type {
  ProductCategory,
  ProductDetection,
  ProductInfo,
  SizeChart,
  SizeChartRow,
  SizeChartMeasurementKey,
  SupportedSite,
} from "./types";

type JsonRecord = Record<string, unknown>;

const SIZE_PATTERN =
  /^(?:(?:US|UK|EU|AU|IT|FR|JP)\s*)?(?:EXTRA\s+SMALL|X\s+SMALL|SMALL|MEDIUM|EXTRA\s+LARGE|X\s+LARGE|LARGE|XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|XXXXL|[2-5]XL|ONE\s+SIZE|OS|(?:0{1,2}|[1-9]\d{0,2})(?:\.\d+)?)$/i;

const measurementAliases: Record<SizeChartMeasurementKey, RegExp> = {
  chest: /\b(chest|bust|torso|brust|poitrine|busto|pecho|petto)\b/i,
  shoulder: /\b(across[\s-]+shoulders?|shoulder|shoulders|shoulder width|schulter|épaule|hombro|spalla)\b/i,
  waist: /\b(waist|waistline|taille|bund|cintura|talle)\b/i,
  hip: /\b(hip|hips|seat|hipline|hüfte|hanche|cadera|fianco)\b/i,
  neck: /\b(neck|collar|hals|cou|cuello|collo)\b/i,
  armLength: /\b(arm length|arms length|armlänge|longueur de bras|largo de brazo)\b/i,
  sleeveLength: /\b(sleeve|sleeve length|ärmel|manche|manga)\b/i,
  inseam: /\b(inseam|inside leg|inner leg|schrittlänge|entrejambe|entrepierna)\b/i,
  height: /\b(height|body height|größe|hauteur|estatura|statura)\b/i,
  outseam: /\b(outseam|outside leg|outer leg)\b/i,
  frontLength: /\b(front length|body length|length)\b/i,
};

const sizeHeaderPattern =
  /\b(size|sizes|size name|size label|taille|größe|talla|taglia|tamanho|maat|サイズ)\b/i;
const clothingWords =
  /\b(clothing|apparel|garments?|shirts?|tees?|tops?|blouses?|sweaters?|hoodies?|jumpers?|jackets?|coats?|blazers?|dress(?:es)?|gowns?|skirts?|trousers?|pants?|jeans|shorts?|leggings?|joggers?|chinos?|kurt[ai]|sarees?|salwar|fashion|wear|underwear|lingerie|swimwear|ropa|vestidos?|camisas?|prendas?|vêtement|robe|chemise|bekleidung|kleidung|hemd|kleid|abbigliamento|camicia|vestito|roupa|camiseta|kleding|jurk|kledingstuk)\b/i;

function toCm(amount: number, unit: "cm" | "in"): number {
  return Math.round((unit === "in" ? amount * 2.54 : amount) * 10) / 10;
}

function text(value: unknown): string | null {
  if (typeof value === "string" || typeof value === "number") {
    const result = String(value).replace(/\s+/g, " ").trim();
    return result || null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const result = text(item);
      if (result) return result;
    }
  }
  if (typeof value === "object" && value !== null && "@value" in value) {
    return text((value as JsonRecord)["@value"]);
  }
  return null;
}

function safeHttpUrl(value: string | null, baseUrl: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, baseUrl);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function metadata(document: Document, ...names: string[]): string | null {
  for (const name of names) {
    const item = document.querySelector<HTMLMetaElement>(
      `meta[property="${name}"],meta[name="${name}"],meta[itemprop="${name}"]`,
    );
    const value = text(item?.content);
    if (value) return value;
  }
  return null;
}

function isVisible(element: Element): boolean {
  if (element.closest("[hidden],[aria-hidden='true']")) return false;
  const view = element.ownerDocument.defaultView;
  if (!view) return true;
  for (let current: Element | null = element; current; current = current.parentElement) {
    const style = view.getComputedStyle(current);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse" ||
      style.opacity === "0"
    ) {
      return false;
    }
  }
  return true;
}

function firstVisibleText(document: Document, selector: string): string | null {
  for (const item of document.querySelectorAll(selector)) {
    if (!isVisible(item)) continue;
    const value = text(item.textContent);
    if (value) return value;
  }
  return null;
}

function jsonProducts(value: unknown, found: JsonRecord[], nestedListing = false): void {
  if (Array.isArray(value)) {
    value.forEach((item) => jsonProducts(item, found, nestedListing));
    return;
  }
  if (typeof value !== "object" || value === null) return;
  const record = value as JsonRecord;
  const types = Array.isArray(record["@type"]) ? record["@type"] : [record["@type"]];
  if (!nestedListing && types.some((type) => typeof type === "string" && type.toLowerCase() === "product")) {
    found.push(record);
  }
  for (const [key, child] of Object.entries(record)) {
    jsonProducts(child, found, nestedListing || key === "itemListElement");
  }
}

function structuredProducts(document: Document): JsonRecord[] {
  const found: JsonRecord[] = [];
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      jsonProducts(JSON.parse(script.textContent ?? ""), found);
    } catch {
      continue;
    }
  }
  return found;
}

function structuredBrand(value: unknown): string | null {
  if (typeof value === "object" && value !== null) {
    return text((value as JsonRecord).name);
  }
  return text(value);
}

function structuredImage(value: unknown, baseUrl: string): string | null {
  const candidate =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? text((value as JsonRecord).url) ?? text((value as JsonRecord).contentUrl)
      : text(value);
  return safeHttpUrl(candidate, baseUrl);
}

function structuredPrice(value: unknown): string | null {
  const offers = Array.isArray(value) ? value[0] : value;
  if (typeof offers !== "object" || offers === null) return null;
  const offer = offers as JsonRecord;
  const price = text(offer.price ?? offer.lowPrice);
  const currency = text(offer.priceCurrency);
  return price ? (currency ? `${currency} ${price}` : price) : null;
}

export function normalizeSizeLabel(value: string | null): string | null {
  if (!value) return null;
  const candidate = value
    .normalize("NFKC")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!SIZE_PATTERN.test(candidate)) return null;
  const regionalPrefix = candidate.match(/^(US|UK|EU|AU|IT|FR|JP)\s+/i)?.[1]?.toUpperCase();
  const regionalPrefixRemoved = candidate.replace(/^(?:US|UK|EU|AU|IT|FR|JP)\s+/i, "").trim();
  const upper = regionalPrefixRemoved.toUpperCase();
  const aliases: Record<string, string> = {
    "EXTRA SMALL": "XS",
    "X SMALL": "XS",
    SMALL: "S",
    MEDIUM: "M",
    "EXTRA LARGE": "XL",
    "X LARGE": "XL",
    LARGE: "L",
    "ONE SIZE": "OS",
  };
  const normalized = aliases[upper] ?? upper;
  return regionalPrefix && /^\d/.test(normalized)
    ? `${regionalPrefix} ${normalized}`
    : normalized;
}

function selectorSizes(document: Document): string[] {
  const elements = new Set<Element>();
  const controls = document.querySelectorAll(
    'select,button,[role="option"],[role="radio"],[data-size],[data-size-value],[aria-label*="size" i]',
  );
  for (const element of controls) {
    if (!isVisible(element)) continue;
    const context = [
      element.getAttribute("name"),
      element.getAttribute("aria-label"),
      element.getAttribute("data-testid"),
      element.id,
      element.parentElement?.textContent,
      element.closest("fieldset")?.textContent,
      element.closest("label")?.textContent,
    ].join(" ");
    if (sizeHeaderPattern.test(context)) {
      elements.add(element);
      element.querySelectorAll("option").forEach((option) => elements.add(option));
    } else if (
      element.matches("[data-size],[data-size-value],[aria-label*='size' i]") &&
      (element.hasAttribute("data-size") || element.hasAttribute("data-size-value"))
    ) {
      elements.add(element);
    }
  }

  const values: string[] = [];
  for (const element of elements) {
    if (
      element.hasAttribute("disabled") ||
      element.getAttribute("aria-disabled") === "true" ||
      element.closest("[hidden],[aria-hidden='true']")
    ) {
      continue;
    }
    const candidates = [
      element.getAttribute("data-size"),
      element.getAttribute("data-size-value"),
      element.getAttribute("value"),
      element.getAttribute("aria-label"),
      element.textContent,
    ];
    const size = candidates
      .map(normalizeSizeLabel)
      .find((candidate): candidate is string => candidate !== null);
    if (size) values.push(size);
  }
  return [...new Set(values)];
}

function structuredSizes(product: JsonRecord | null): string[] {
  if (!product) return [];
  const values: string[] = [];
  const directSize = text(product.size);
  if (directSize) values.push(directSize);
  const properties = Array.isArray(product.additionalProperty)
    ? product.additionalProperty
    : [product.additionalProperty];
  for (const property of properties) {
    if (typeof property !== "object" || property === null) continue;
    const item = property as JsonRecord;
    if (/size/i.test(text(item.name) ?? "")) {
      const value = text(item.value);
      if (value) values.push(value);
    }
  }
  const variants = Array.isArray(product.hasVariant) ? product.hasVariant : [product.hasVariant];
  for (const variant of variants) {
    if (typeof variant !== "object" || variant === null) continue;
    const item = variant as JsonRecord;
    const availability = text(
      typeof item.offers === "object" && item.offers !== null
        ? (item.offers as JsonRecord).availability
        : null,
    );
    if (availability && /outofstock|soldout/i.test(availability)) continue;
    const value = text(item.size);
    if (value) values.push(value);
  }
  return [...new Set(values.map(normalizeSizeLabel).filter((value): value is string => value !== null))];
}

function unitFrom(value: string): "cm" | "in" | null {
  if (/\b(?:cm|cmt|centimeters?|centimetres?)\b/i.test(value)) return "cm";
  if (/\b(?:in|inh|inch(?:es)?)\b|["″”]/i.test(value)) return "in";
  return null;
}

function measurementKey(label: string): SizeChartMeasurementKey | null {
  for (const [key, pattern] of Object.entries(measurementAliases) as [
    SizeChartMeasurementKey,
    RegExp,
  ][]) {
    if (pattern.test(label)) return key;
  }
  return null;
}

function headerText(cell: Element): string {
  return `${cell.textContent ?? ""} ${cell.getAttribute("aria-label") ?? ""}`.replace(/\s+/g, " ").trim();
}

function parseNumericCell(value: string): number | null {
  const normalized = value.replace(/,/g, "").trim();
  if (!/^\d{1,3}(?:\.\d+)?\s*(?:cm|in|inch(?:es)?|["″”])?$/i.test(normalized)) return null;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 300 ? parsed : null;
}

function chartKind(context: string): SizeChart["kind"] {
  if (/\b(body measurements?|your measurements?|body size|measurements of the body|mesures du corps|medidas corporales)\b/i.test(context)) {
    return "body";
  }
  if (/\b(garment measurements?|finished measurements?|product dimensions?|actual garment|item measurements?|front length|body length|across[\s-]+shoulders?|mesures du vêtement)\b/i.test(context)) {
    return "garment";
  }
  return "unknown";
}

function tableContext(table: Element): string {
  const caption = table.querySelector("caption")?.textContent ?? "";
  const heading = table.previousElementSibling?.textContent ?? "";
  const containerHeading = table.parentElement?.querySelector("h1,h2,h3,h4,[role='heading']")?.textContent ?? "";
  return `${caption} ${heading} ${containerHeading} ${table.textContent ?? ""}`;
}

function extractTableChart(document: Document): SizeChart | null {
  for (const table of document.querySelectorAll("table,[role='table'],[role='grid']")) {
    if (!isVisible(table)) continue;
    const rows = [...table.querySelectorAll("tr,[role='row']")];
    if (rows.length < 2) continue;

    const headerRowIndex = rows.findIndex((row) => {
      const values = [...row.querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")].map(headerText).join(" ");
      return sizeHeaderPattern.test(values) &&
        [...row.querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")].some((cell) => measurementKey(headerText(cell)) !== null);
    });
    if (headerRowIndex >= 0) {
      const headers = [...rows[headerRowIndex].querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")].map(headerText);
      const sizeIndex = headers.findIndex((header) => sizeHeaderPattern.test(header));
      const columns = headers
        .map((header, index) => ({ index, key: measurementKey(header), unit: unitFrom(header) }))
        .filter((column): column is { index: number; key: SizeChartMeasurementKey; unit: "cm" | "in" | null } =>
          column.key !== null,
        );
      if (sizeIndex >= 0 && columns.length > 0) {
        const context = tableContext(table);
        const defaultUnit = unitFrom(`${headers.join(" ")} ${context}`);
        const chartRows: SizeChartRow[] = [];
        for (const row of rows.slice(headerRowIndex + 1)) {
          const cells = [...row.querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")];
          const size = normalizeSizeLabel(cells[sizeIndex]?.textContent ?? null);
          if (!size) continue;
          const measurements: SizeChartRow["measurementsCm"] = {};
          for (const column of columns) {
            const raw = cells[column.index]?.textContent ?? "";
            const amount = parseNumericCell(raw);
            const unit = column.unit ?? unitFrom(raw) ?? defaultUnit;
            if (amount === null || !unit) continue;
            measurements[column.key] = toCm(amount, unit);
          }
          if (Object.keys(measurements).length > 0) chartRows.push({ size, measurementsCm: measurements });
        }
        if (chartRows.length > 0) {
          return { kind: chartKind(context), rows: chartRows, source: "html-table" };
        }
      }
    }

    const headerRow = rows.find((row) => {
      const cells = [...row.querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")];
      return cells.some((cell) => sizeHeaderPattern.test(headerText(cell))) ||
        cells.filter((cell) => normalizeSizeLabel(cell.textContent)).length >= 2 ||
      (cells[0] !== undefined &&
        /^(?:measurements?|body measurements?|dimensions?|body part)$/i.test(headerText(cells[0])) &&
          cells.slice(1).some((cell) => normalizeSizeLabel(headerText(cell)) !== null));
    });
    if (!headerRow) continue;
    const headerCells = [...headerRow.querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")];
    const sizeColumns = headerCells
      .map((cell, index) => ({ size: normalizeSizeLabel(headerText(cell)), index }))
      .filter((item): item is { size: string; index: number } => item.size !== null);
    if (sizeColumns.length === 0) continue;

    const verticalContext = tableContext(table);
    const verticalDefaultUnit = unitFrom(verticalContext);
    const verticalRows: SizeChartRow[] = [];
    for (const row of rows) {
      if (row === headerRow) continue;
      const cells = [...row.querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")];
      const key = measurementKey(headerText(cells[0]));
      if (!key) continue;
      for (const column of sizeColumns) {
        const raw = cells[column.index]?.textContent ?? "";
        const amount = parseNumericCell(raw);
        const unit = unitFrom(`${raw} ${verticalContext}`) ?? verticalDefaultUnit;
        if (amount === null || !unit) continue;
        let chartRow = verticalRows.find((item) => item.size === column.size);
        if (!chartRow) {
          chartRow = { size: column.size, measurementsCm: {} };
          verticalRows.push(chartRow);
        }
        chartRow.measurementsCm[key] = toCm(amount, unit);
      }
    }
    if (verticalRows.length > 0) {
      return { kind: chartKind(verticalContext), rows: verticalRows, source: "html-table" };
    }
  }
  return null;
}

function extractStructuredChart(product: JsonRecord | null): SizeChart | null {
  if (!product) return null;
  const variants = Array.isArray(product.hasVariant) ? product.hasVariant : [product];
  const rows: SizeChartRow[] = [];
  const context = `${text(product.description) ?? ""} ${text(product.category) ?? ""}`;

  for (const variant of variants) {
    if (typeof variant !== "object" || variant === null) continue;
    const item = variant as JsonRecord;
    const size = normalizeSizeLabel(text(item.size));
    if (!size) continue;
    const availability = text(
      typeof item.offers === "object" && item.offers !== null
        ? (item.offers as JsonRecord).availability
        : null,
    );
    if (availability && /outofstock|soldout/i.test(availability)) continue;
    const properties = Array.isArray(item.additionalProperty)
      ? item.additionalProperty
      : [item.additionalProperty];
    const measurements: SizeChartRow["measurementsCm"] = {};
    for (const property of properties) {
      if (typeof property !== "object" || property === null) continue;
      const measurement = property as JsonRecord;
      const key = measurementKey(text(measurement.name) ?? "");
      if (!key) continue;
      const rawValue = text(measurement.value);
      const amount = parseNumericCell(rawValue ?? "");
      const unit = unitFrom(
        `${rawValue ?? ""} ${text(measurement.unitText) ?? ""} ${text(measurement.unitCode) ?? ""}`,
      );
      if (amount === null || !unit) continue;
      measurements[key] = toCm(amount, unit);
    }
    if (Object.keys(measurements).length > 0) rows.push({ size, measurementsCm: measurements });
  }
  if (rows.length === 0) return null;
  return {
    kind: chartKind(context),
    rows,
    source: "structured-data",
  };
}

function extractTableTextCandidate(document: Document): string | null {
  for (const table of document.querySelectorAll("table,[role='table'],[role='grid']")) {
    if (!isVisible(table)) continue;
    const tableText = ((table as HTMLElement).innerText || table.textContent || "").replace(/\s+/g, " ").trim();
    if (!tableText || tableText.length > 6000) continue;
    const headers = [...table.querySelectorAll("th,td,[role='columnheader'],[role='rowheader'],[role='cell'],[role='gridcell']")].map(headerText).join(" ");
    const hasMeasurement = Object.values(measurementAliases).some((pattern) => pattern.test(headers));
    if (sizeHeaderPattern.test(headers) && (hasMeasurement || unitFrom(tableText))) {
      return tableText;
    }
  }
  return null;
}

function discoverSizeGuide(document: Document): boolean {
  const guideWords =
    /\b(size guide|size chart|size help|find (?:my|your) size|sizing guide|guide des tailles|guía de tallas|größentabelle|guida alle taglie|maattabel|tabela de tamanhos|サイズガイド)\b/i;
  return [...document.querySelectorAll("a,button,[role='button']")].some((element) => {
    if (!isVisible(element)) return false;
    const labels = `${element.textContent ?? ""} ${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("title") ?? ""}`;
    const href = element.getAttribute("href") ?? "";
    return guideWords.test(labels) || /(?:size[-_/]?(?:guide|chart)|sizing)/i.test(href);
  });
}

export interface UniversalSizeChartData {
  sizeChart: SizeChart | null;
  sizeChartTextCandidate: string | null;
  sizeGuideAvailable: boolean;
}

export function extractUniversalSizeChartData(document: Document): UniversalSizeChartData {
  const product = bestProduct(structuredProducts(document));
  return {
    sizeChart: extractTableChart(document) ?? extractStructuredChart(product),
    sizeChartTextCandidate: extractTableTextCandidate(document),
    sizeGuideAvailable: discoverSizeGuide(document),
  };
}

function inferCategory(values: Array<string | null>): ProductCategory | null {
  const value = values.filter(Boolean).join(" ").toLowerCase();
  if (!value || !clothingWords.test(value)) return null;
  if (/\b(shoes?|footwear|sneakers?|sandals?|boots?|heels?)\b/i.test(value)) return null;
  if (/\b(dress(?:es)?|gowns?|jumpsuits?|rompers?|robe|vestido)\b/i.test(value)) return "Dresses & one-pieces";
  if (/\b(jackets?|coats?|blazers?|outerwear|jacke|manteau)\b/i.test(value)) return "Outerwear";
  if (/\b(activewear|sportswear|gym wear|training wear)\b/i.test(value)) return "Activewear";
  if (/\b(jeans?|trousers?|pants?|shorts?|skirts?|leggings?|joggers?|chinos?)\b/i.test(value)) return "Bottoms";
  if (/\b(shirts?|tees?|tops?|blouses?|sweaters?|hoodies?|jumpers?|kurt[ai]|camisas?|camisetas?)\b/i.test(value)) return "Tops";
  return "Clothing";
}

function productNodeEvidence(product: JsonRecord | null): Array<string | null> {
  if (!product) return [];
  const category = text(product.category);
  const description = text(product.description);
  return [text(product.name), category, description];
}

function bestProduct(products: JsonRecord[]): JsonRecord | null {
  return products.find((product) => inferCategory(productNodeEvidence(product)) !== null) ??
    products[0] ??
    null;
}

function knownProductSignal(
  document: Document,
  product: JsonRecord | null,
  name: string | null,
  sizes: string[],
  hasSizeGuide: boolean,
): boolean {
  return Boolean(
    product ||
      metadata(document, "og:type")?.toLowerCase() === "product" ||
      document.querySelector('[itemtype*="schema.org/Product" i]') ||
      (name &&
        document.querySelector("main h1,h1") &&
        document.querySelector(
          '[itemprop="price"],[data-product-price],[class*="price" i],meta[property="product:price:amount"]',
        ) &&
        (sizes.length > 0 || hasSizeGuide)),
  );
}

export function detectUniversalProduct(
  document: Document,
  pageUrl: string,
): ProductDetection {
  let url: URL;
  try {
    url = new URL(pageUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Unsupported protocol");
  } catch {
    return {
      status: "not-detected",
      site: "generic",
      siteName: "This website",
      pageUrl,
      reason: "This page does not have a supported web address.",
      product: null,
    };
  }

  const siteName = url.hostname.replace(/^www\./i, "");
  const structured = bestProduct(structuredProducts(document));
  const name =
    text(structured?.name) ??
    metadata(document, "og:title", "twitter:title", "name") ??
    firstVisibleText(document, "main h1,h1,[itemprop='name']");
  const description =
    text(structured?.description) ??
    metadata(document, "og:description", "description", "twitter:description");
  const category =
    inferCategory(productNodeEvidence(structured)) ??
    inferCategory([
      name,
      description,
      metadata(document, "product:category", "article:section"),
      firstVisibleText(document, "[itemprop='category'],[data-product-category]"),
    ]);

  const sizes = [...new Set([...structuredSizes(structured), ...selectorSizes(document)])];
  const sizeGuideAvailable = discoverSizeGuide(document);
  if (!knownProductSignal(document, structured, name, sizes, sizeGuideAvailable) || !category) {
    return {
      status: "not-detected",
      site: "generic",
      siteName,
      pageUrl: url.href,
      reason: category
        ? "No reliable product-page signals were found."
        : "This page does not provide enough evidence to identify a clothing product.",
      product: null,
    };
  }

  const brand =
    structuredBrand(structured?.brand) ??
    metadata(document, "product:brand", "brand", "brand:name") ??
    firstVisibleText(document, "[itemprop='brand'],[data-product-brand]");
  const image =
    structuredImage(structured?.image, url.href) ??
    safeHttpUrl(metadata(document, "og:image", "twitter:image"), url.href) ??
    safeHttpUrl(document.querySelector<HTMLImageElement>("main img")?.currentSrc ?? null, url.href);
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null;
  const structuredUrl = safeHttpUrl(text(structured?.url), url.href);
  const productUrl = [structuredUrl, safeHttpUrl(canonical, url.href)].find((value) => {
    if (!value) return false;
    try {
      return new URL(value).hostname === url.hostname;
    } catch {
      return false;
    }
  }) ?? url.href;
  const offerPrice = structuredPrice(structured?.offers);
  const metaPrice = metadata(document, "product:price:amount", "og:price:amount");
  const currency = metadata(document, "product:price:currency", "og:price:currency");
  const price =
    offerPrice ??
    (metaPrice ? (currency ? `${currency} ${metaPrice}` : metaPrice) : null) ??
    firstVisibleText(document, '[itemprop="price"],[data-product-price]');
  const chartData = extractUniversalSizeChartData(document);
  const product: ProductInfo = {
    name,
    brand,
    category,
    description,
    imageUrl: image,
    productUrl,
    sizes: [...new Set(sizes)],
    price,
    ...chartData,
  };

  const reason = chartData.sizeChart
    ? `Clothing product and a ${chartData.sizeChart.kind === "unknown" ? "" : `${chartData.sizeChart.kind} `}size chart were detected.`
    : chartData.sizeGuideAvailable
      ? "Clothing product detected. Open the size guide on the page to let FitSense inspect its chart."
      : "Clothing product detected; no reliable size chart was found. Measurements will not be guessed.";

  return {
    status: "detected",
    site: "generic" satisfies SupportedSite,
    siteName,
    pageUrl: url.href,
    reason,
    product,
  };
}

export function parseManualSizeChart(
  input: string,
  kind: SizeChart["kind"] = "unknown",
): SizeChart | null {
  const lines = input.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const delimiter = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(delimiter).map((cell) => cell.trim());
  const sizeIndex = headers.findIndex((header) => sizeHeaderPattern.test(header));
  const columns = headers
    .map((header, index) => ({ index, key: measurementKey(header), unit: unitFrom(header) }))
    .filter((column): column is { index: number; key: SizeChartMeasurementKey; unit: "cm" | "in" | null } =>
      column.key !== null,
    );
  if (sizeIndex < 0 || columns.length === 0) return null;
  const defaultUnit = unitFrom(headers.join(" "));
  const rows: SizeChartRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(delimiter).map((cell) => cell.trim());
    const size = normalizeSizeLabel(cells[sizeIndex] ?? null);
    if (!size) continue;
    const measurementsCm: SizeChartRow["measurementsCm"] = {};
    for (const column of columns) {
      const amount = parseNumericCell(cells[column.index] ?? "");
      const unit = column.unit ?? defaultUnit;
      if (amount !== null && unit) {
        measurementsCm[column.key] = toCm(amount, unit);
      }
    }
    if (Object.keys(measurementsCm).length > 0) rows.push({ size, measurementsCm });
  }
  return rows.length > 0 ? { kind, rows, source: "manual" } : null;
}
