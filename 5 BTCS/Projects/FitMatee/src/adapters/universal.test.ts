import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { detectProductPage } from "./index";
import { normalizeSizeLabel, parseManualSizeChart } from "./universal";
import { defaultProfile } from "../types/profile";
import { diagnoseSizeChart, recommendSize } from "../recommendation/engine";

function fixture(name: string): Document {
  const html = readFileSync(
    resolve(process.cwd(), "src", "adapters", "fixtures", name),
    "utf8",
  );
  return new DOMParser().parseFromString(html, "text/html");
}

describe("universal ecommerce extraction", () => {
  it("extracts Shopify-style JSON-LD products and converts an inch body chart to centimetres", () => {
    const result = detectProductPage(
      fixture("shopify-product.html"),
      "https://shop.example.test/products/relaxed-cotton-shirt",
    );

    expect(result).toMatchObject({
      status: "detected",
      site: "generic",
      siteName: "shop.example.test",
      product: {
        name: "Relaxed Cotton Shirt",
        brand: "Northstar",
        category: "Tops",
        price: "USD 48.00",
        sizeGuideAvailable: false,
        sizeChart: {
          kind: "body",
          source: "html-table",
          rows: [
            { size: "S", measurementsCm: { chest: 91.4, waist: 76.2 } },
            { size: "M", measurementsCm: { chest: 99.1, waist: 83.8 } },
          ],
        },
      },
    });
    expect(result?.product?.sizes).toEqual(expect.arrayContaining(["M", "L"]));
  });

  it("extracts WooCommerce-style size selectors and body measurement tables", () => {
    const result = detectProductPage(
      fixture("woocommerce-product.html"),
      "https://store.example.test/product/linen-dress",
    );

    expect(result?.product).toMatchObject({
      name: "Linen Blend Dress",
      category: "Dresses & one-pieces",
      sizeGuideAvailable: true,
      sizeChart: {
        kind: "body",
        rows: [
          { size: "S", measurementsCm: { chest: 86, waist: 68, hip: 94 } },
          { size: "M", measurementsCm: { chest: 92, waist: 74, hip: 100 } },
        ],
      },
    });
    expect(result?.product?.sizes).toEqual(expect.arrayContaining(["S", "M"]));
  });

  it("extracts custom product metadata and distinguishes finished garment measurements", () => {
    const result = detectProductPage(
      fixture("custom-product.html"),
      "https://fieldworks.example.test/catalog/trail-jacket",
    );

    expect(result?.product).toMatchObject({
      name: "Waterproof Trail Jacket",
      brand: "Fieldworks",
      category: "Outerwear",
      price: "GBP 125",
      sizeChart: {
        kind: "garment",
        rows: [
          { size: "S", measurementsCm: { chest: 100, shoulder: 42, sleeveLength: 62 } },
          { size: "M", measurementsCm: { chest: 108, shoulder: 45, sleeveLength: 64 } },
        ],
      },
    });
  });

  it("extracts a Magento-style itemprop product with swatch sizes and a garment chart", () => {
    const result = detectProductPage(
      fixture("magento-product.html"),
      "https://magento.example.test/relaxed-fit-jacket.html",
    );
    expect(result?.product).toMatchObject({
      name: "Relaxed Fit Jacket",
      brand: "Fieldworks",
      category: "Outerwear",
      sizeGuideAvailable: true,
      sizeChart: {
        kind: "garment",
        rows: [
          { size: "S", measurementsCm: { chest: 100, shoulder: 42, sleeveLength: 62 } },
          { size: "M", measurementsCm: { chest: 108, shoulder: 45, sleeveLength: 64 } },
        ],
      },
    });
    expect(result?.product?.sizes).toEqual(expect.arrayContaining(["S", "M"]));
  });

  it("reports a missing chart and discovers a linked size guide without fabricating values", () => {
    const result = detectProductPage(
      fixture("custom-no-chart.html"),
      "https://independent.example.test/products/classic-tee",
    );

    expect(result?.product).toMatchObject({
      name: "Classic Cotton Tee",
      sizeChart: null,
      sizeGuideAvailable: true,
      sizes: [],
    });
    expect(result?.reason).toContain("Open the size guide");
  });

  it("ignores malformed JSON-LD and still uses valid Open Graph and semantic product data", () => {
    const document = new DOMParser().parseFromString(
      `<meta property="og:type" content="product">
       <meta property="og:title" content="Cotton Work Shirt">
       <meta property="product:category" content="Clothing">
       <script type="application/ld+json">{broken json</script>
       <main><h1>Cotton Work Shirt</h1></main>`,
      "text/html",
    );
    const result = detectProductPage(document, "https://tailor.example.test/item/shirt");
    expect(result).toMatchObject({
      status: "detected",
      product: { name: "Cotton Work Shirt", category: "Tops", sizeChart: null },
    });
  });

  it("extracts structured measurement properties from product variants", () => {
    const document = new DOMParser().parseFromString(
      `<script type="application/ld+json">
        {"@type":"Product","name":"Classic Cotton Shirt","category":"Clothing",
         "description":"Body measurements in centimetres",
         "hasVariant":[{"@type":"Product","size":"M","additionalProperty":[
           {"@type":"PropertyValue","name":"Chest","value":96,"unitCode":"CMT"},
           {"@type":"PropertyValue","name":"Waist","value":82,"unitText":"cm"}
         ]}]}
       </script>`,
      "text/html",
    );
    const result = detectProductPage(document, "https://structured.example.test/products/shirt");
    expect(result?.product?.sizeChart).toMatchObject({
      source: "structured-data",
      rows: [{ size: "M", measurementsCm: { chest: 96, waist: 82 } }],
    });
  });

  it("does not mistake a clothing category listing for a product page", () => {
    const document = new DOMParser().parseFromString(
      "<main><h1>Men's shirts</h1><a href='/item/1'>Browse shirts</a></main>",
      "text/html",
    );
    expect(detectProductPage(document, "https://shop.example.test/men/shirts"))
      .toMatchObject({ status: "not-detected", product: null });
  });

  it("parses a user-provided tabular chart and normalizes inches", () => {
    const chart = parseManualSizeChart("Size,Chest (in),Waist (cm)\nM,38,82", "body");
    expect(chart).toMatchObject({
      kind: "body",
      source: "manual",
      rows: [{ size: "M", measurementsCm: { chest: 96.5, waist: 82 } }],
    });
    expect(parseManualSizeChart("not a chart")).toBeNull();
  });

  it("parses vertical size-chart tables and ignores charts inside hidden elements", () => {
    const document = new DOMParser().parseFromString(
      `<main>
        <meta property="og:type" content="product">
        <meta property="og:title" content="Vertical Cotton Shirt">
        <meta property="product:category" content="Clothing">
        <h1>Vertical Cotton Shirt</h1><span class="price">$40</span>
        <button aria-label="Size M">M</button>
        <table>
          <tr><th>Measurement</th><th>S</th><th>M</th><th>L</th></tr>
          <tr><th>Chest (cm)</th><td>88</td><td>94</td><td>100</td></tr>
          <tr><th>Waist (cm)</th><td>68</td><td>74</td><td>80</td></tr>
        </table>
        <div hidden><table><tr><th>Size</th><th>Chest (cm)</th></tr><tr><td>XS</td><td>82</td></tr></table></div>
      </main>`,
      "text/html",
    );
    const result = detectProductPage(
      document,
      "https://vertical.example.test/products/cotton-shirt",
    );
    expect(result?.product?.sizeChart?.rows).toEqual(
      expect.arrayContaining([
        { size: "S", measurementsCm: { chest: 88, waist: 68 } },
        { size: "M", measurementsCm: { chest: 94, waist: 74 } },
      ]),
    );
  });

  it("preserves numeric regional prefixes so only like sizing systems match", () => {
    const document = new DOMParser().parseFromString(
      `<script type="application/ld+json">
        {"@type":"Product","name":"Regional Cotton Shirt","category":"Clothing","size":"US 32"}
      </script>
      <main><h1>Regional Cotton Shirt</h1></main>`,
      "text/html",
    );
    const result = detectProductPage(document, "https://regional.example.test/products/shirt");
    expect(result?.product?.sizes).toContain("US 32");
  });

  it("attaches a dynamically available generic chart to an adapter-detected product", () => {
    const document = new DOMParser().parseFromString(
      `<main>
        <div class="pdp-name">Essential Cotton</div>
        <div class="pdp-price">₹599</div>
        <ul class="breadcrumbs-container"><li>Men </li><li> T-shirts</li></ul>
        <button class="size-buttons-size">M</button>
        <button>SIZE CHART</button>
        <div role="dialog">
          <div role="table">
            <div role="row"><span role="columnheader">Measurement</span><span role="columnheader">M</span></div>
            <div role="row"><span role="rowheader">Chest (cm)</span><span role="cell">96</span></div>
            <div role="row"><span role="rowheader">Waist (cm)</span><span role="cell">80</span></div>
          </div>
        </div>
      </main>`,
      "text/html",
    );
    const result = detectProductPage(
      document,
      "https://www.myntra.com/tshirts/essential-cotton/123/buy",
    );
    expect(result).toMatchObject({
      status: "detected",
      site: "myntra",
      product: {
        name: "Essential Cotton",
        sizes: ["M"],
        sizeChart: {
          source: "html-table",
          rows: [
            { size: "M", measurementsCm: { chest: 96, waist: 80 } },
          ],
        },
      },
    });
  });

  it("extracts the exact Levi's chart, matches available sizes, and does not infer a size", () => {
    const result = detectProductPage(
      fixture("myntra-levis-size-chart.html"),
      "https://www.myntra.com/tshirts/levis/soft-cotton-tshirt/123/buy",
    );
    const chart = result?.product?.sizeChart;

    expect(result?.product?.sizes).toEqual(["S", "M", "L", "XL"]);
    expect(chart).toMatchObject({
      kind: "garment",
      rows: [
        { size: "S", measurementsCm: { frontLength: 68.1, shoulder: 41.9 } },
        { size: "M", measurementsCm: { frontLength: 70.6, shoulder: 43.9 } },
        { size: "L", measurementsCm: { frontLength: 72.9, shoulder: 46 } },
        { size: "XL", measurementsCm: { frontLength: 75.4, shoulder: 48 } },
      ],
    });

    const diagnostics = diagnoseSizeChart(
      defaultProfile(),
      chart ?? null,
      "Tops",
      result?.product?.sizes ?? [],
    );
    expect(diagnostics).toMatchObject({
      recognizedMeasurements: ["frontLength", "shoulder"],
      extractedRows: 4,
      matchingAvailableSizes: ["S", "M", "L", "XL"],
      comparableMeasurements: ["shoulder"],
      missingProfileMeasurements: ["shoulder"],
    });
    const recommendation = recommendSize(
      defaultProfile(),
      chart ?? null,
      "Tops",
      "regular",
      ["S", "M", "L", "XL"],
    );
    expect(recommendation.recommendedSize).toBeNull();
    expect(recommendation.missingInformation.join(" ")).toContain("chest");
  });

  it("normalizes whitespace, regional labels, aliases, and compatibility Unicode without merging distinct sizes", () => {
    expect(normalizeSizeLabel("  UK extra–large ")).toBe("XL");
    expect(normalizeSizeLabel("ｍ")).toBe("M");
    expect(normalizeSizeLabel("Medium")).toBe("M");
    expect(normalizeSizeLabel("EU 48")).toBe("EU 48");
    expect(normalizeSizeLabel("EU 48")).not.toBe(normalizeSizeLabel("US 48"));
    expect(normalizeSizeLabel("US 48")).toBe(normalizeSizeLabel("US 48 "));
    expect(normalizeSizeLabel("XXL")).not.toBe(normalizeSizeLabel("XL"));
    expect(normalizeSizeLabel("M/L")).toBeNull();
  });

  it("normalizes common length, shoulder, outseam, and bust chart labels", () => {
    const chart = parseManualSizeChart(
      "Size,Body Length (cm),Across Shoulder (in),Outseam (in),Bust (cm)\nM,70,17,40,95",
      "garment",
    );
    expect(chart?.rows).toEqual([
      {
        size: "M",
        measurementsCm: {
          frontLength: 70,
          shoulder: 43.2,
          outseam: 101.6,
          chest: 95,
        },
      },
    ]);
  });
});
