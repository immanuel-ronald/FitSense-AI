import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { detectProductPage } from "./index";

function fixture(name: string): Document {
  const html = readFileSync(resolve(process.cwd(), "src", "adapters", "fixtures", name), "utf8");
  return new DOMParser().parseFromString(html, "text/html");
}

describe("supported clothing product adapters", () => {
  it.each([
    ["myntra-product.html", "https://www.myntra.com/shirts/roadster/123", "Myntra", "Roadster"],
    ["amazon-product.html", "https://www.amazon.in/dp/B000000001", "Amazon India", "Northstar"],
    ["hm-product.html", "https://www2.hm.com/en_in/productpage.123.html", "H&M", "H&M"],
    ["zara-product.html", "https://www.zara.com/in/en/straight-jeans-p0001.html", "Zara", null],
  ])("extracts product details from %s", (file, url, siteName, brand) => {
    const result = detectProductPage(fixture(file), url);

    expect(result).toMatchObject({
      status: "detected",
      siteName,
      product: { brand },
    });
    expect(result?.product?.name).toBeTruthy();
    expect(result?.product?.category).toBeTruthy();
    expect(result?.product?.productUrl).toContain(new URL(url).hostname);
  });

  it("uses structured data first and merges real available sizes", () => {
    const result = detectProductPage(
      fixture("myntra-product.html"),
      "https://www.myntra.com/shirts/roadster/123",
    );

    expect(result?.product).toMatchObject({
      brand: "Roadster",
      category: "Tops",
      price: "INR 899",
      sizes: ["M", "L", "S"],
    });
    expect(result?.product?.imageUrl).toBe("https://assets.example.test/navy-shirt.jpg");
  });

  it("uses the currency provided alongside H&M's Open Graph price", () => {
    const result = detectProductPage(
      fixture("hm-product.html"),
      "https://www2.hm.com/en_in/productpage.123.html",
    );

    expect(result?.product?.price).toBe("INR 799");
  });

  it("detects clothing even when a product name and sizes are missing", () => {
    const document = new DOMParser().parseFromString(
      `<meta property="og:type" content="product">
       <meta property="product:category" content="Apparel">
       <div class="pdp-title">Brand label</div>
       <h1 class="pdp-name"></h1>`,
      "text/html",
    );
    const result = detectProductPage(document, "https://www.myntra.com/p/opaque");

    expect(result).toMatchObject({
      status: "detected",
      product: { name: null, sizes: [], category: "Clothing" },
    });
    expect(result?.reason).toContain("no reliable size chart");
  });

  it("does not mistake a non-clothing product or a category page for apparel", () => {
    const electronics = new DOMParser().parseFromString(
      `<script type="application/ld+json">
        {"@type":"Product","name":"Wireless Noise Cancelling Headphones","category":"Electronics"}
      </script><h1 id="productTitle">Wireless Noise Cancelling Headphones</h1>`,
      "text/html",
    );
    const listing = new DOMParser().parseFromString(
      "<h1>Men's shirts</h1><a href='/shirts/one'>Browse shirts</a>",
      "text/html",
    );

    expect(detectProductPage(electronics, "https://www.amazon.in/dp/B000000002")?.status)
      .toBe("not-detected");
    expect(detectProductPage(listing, "https://www.myntra.com/men-shirts")?.status)
      .toBe("not-detected");
  });

  it("does not classify dress shoes as clothing apparel", () => {
    const footwear = new DOMParser().parseFromString(
      `<script type="application/ld+json">
        {"@type":"Product","name":"Men's leather dress shoes","category":"Footwear"}
      </script>`,
      "text/html",
    );

    expect(detectProductPage(footwear, "https://www.amazon.in/dp/B000000003")?.status)
      .toBe("not-detected");
  });

  it("ignores product cards nested in a listing page's structured item list", () => {
    const listing = new DOMParser().parseFromString(
      `<h1>Men's shirts</h1>
       <script type="application/ld+json">
         {"@type":"ItemList","itemListElement":[
           {"@type":"ListItem","item":{"@type":"Product","name":"Cotton Shirt","category":"Shirts"}}
         ]}
       </script>`,
      "text/html",
    );

    expect(detectProductPage(listing, "https://www.myntra.com/men-shirts")?.status)
      .toBe("not-detected");
  });

  it("falls back to Zara page data when its structured data is malformed", () => {
    const result = detectProductPage(
      fixture("zara-product.html"),
      "https://www.zara.com/in/en/straight-jeans-p0001.html",
    );

    expect(result?.product).toMatchObject({
      name: "Straight-leg jeans",
      category: "Bottoms",
      sizes: ["EU 36", "EU 38"],
    });
  });

  it("uses universal extraction on websites without a dedicated retailer adapter", () => {
    const result = detectProductPage(
      fixture("shopify-product.html"),
      "https://shop.example.com/products/cotton-shirt",
    );
    expect(result).toMatchObject({
      status: "detected",
      site: "generic",
      product: { name: "Relaxed Cotton Shirt", category: "Tops" },
    });
  });
});
