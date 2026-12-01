import { describe, expect, it, vi } from "vitest";
import { detectProductPage } from "../adapters";
import { watchProductPage } from "./monitor";

describe("dynamic product detection", () => {
  it("rescans after a product is inserted into the page", async () => {
    const document = new DOMParser().parseFromString("<main></main>", "text/html");
    const url = "https://www.myntra.com/p/late-product";
    const publish = vi.fn();
    const stop = watchProductPage(
      document,
      () => url,
      detectProductPage,
      publish,
      { debounceMs: 5, maxScans: 5 },
    );

    expect(publish).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "not-detected", site: "myntra" }),
    );

    document.querySelector("main")!.innerHTML =
      '<h1 class="pdp-name">Classic Cotton Shirt</h1><div class="size-buttons-size">M</div>';
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(publish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "detected",
        product: expect.objectContaining({ name: "Classic Cotton Shirt", sizes: ["M"] }),
      }),
    );
    stop();
  });

  it("rescans when SPA navigation changes the current product URL", async () => {
    const document = new DOMParser().parseFromString(
      '<h1 class="pdp-name">Classic Cotton Shirt</h1>',
      "text/html",
    );
    let url = "https://www.myntra.com/p/first";
    const publish = vi.fn();
    const stop = watchProductPage(
      document,
      () => url,
      detectProductPage,
      publish,
      { debounceMs: 5, maxScans: 5 },
    );

    url = "https://www.myntra.com/p/second";
    document.querySelector("h1")!.textContent = "Relaxed Fit Hoodie";
    window.dispatchEvent(new PopStateEvent("popstate"));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(publish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "detected",
        pageUrl: url,
        product: expect.objectContaining({ name: "Relaxed Fit Hoodie" }),
      }),
    );
    stop();
  });

  it("detects a dynamically rendered product on a non-adapter ecommerce domain", async () => {
    const document = new DOMParser().parseFromString("<main></main>", "text/html");
    const url = "https://independent.example/products/cotton-shirt";
    const publish = vi.fn();
    const stop = watchProductPage(
      document,
      () => url,
      detectProductPage,
      publish,
      { debounceMs: 5, maxScans: 8 },
    );

    document.querySelector("main")!.innerHTML =
      `<meta property="og:type" content="product">
       <meta property="product:category" content="Clothing">
       <h1>Cotton Shirt</h1><span class="price">$35</span>
       <label>Size <select name="size"><option>M</option></select></label>`;
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(publish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "detected",
        site: "generic",
        product: expect.objectContaining({ name: "Cotton Shirt", sizes: ["M"] }),
      }),
    );
    stop();
  });

  it("rescans after History API navigation without a full page reload", async () => {
    const document = new DOMParser().parseFromString("<main></main>", "text/html");
    let url = "https://spa.example.test/products/one";
    const publish = vi.fn();
    const stop = watchProductPage(
      document,
      () => url,
      detectProductPage,
      publish,
      { debounceMs: 5, maxScans: 5 },
    );

    url = "https://spa.example.test/products/two";
    window.history.replaceState({}, "", "/products/two");
    document.querySelector("main")!.innerHTML =
      `<meta property="og:type" content="product">
       <meta property="og:title" content="SPA Cotton Shirt">
       <meta property="product:category" content="Clothing">
       <h1>SPA Cotton Shirt</h1><span class="price">$30</span>
       <button aria-label="Size M">M</button>`;
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(publish).toHaveBeenCalled();
    stop();
  });

  it("rescans after opening a size guide and detects its dynamically inserted chart", async () => {
    const document = new DOMParser().parseFromString(
      `<meta property="og:type" content="product">
       <meta property="og:title" content="Cotton Shirt">
       <meta property="product:category" content="Clothing">
       <main><h1>Cotton Shirt</h1><button id="guide">SIZE CHART</button>
       <button aria-label="Size M">M</button></main>`,
      "text/html",
    );
    const publish = vi.fn();
    const stop = watchProductPage(
      document,
      () => "https://shop.example.test/products/shirt",
      detectProductPage,
      publish,
      { debounceMs: 5, maxScans: 1 },
    );

    document.querySelector("#guide")!.dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
    const chart = document.createElement("div");
    chart.innerHTML = `<div role="table">
      <div role="row"><span role="columnheader">Measurement</span><span role="columnheader">S</span><span role="columnheader">M</span></div>
      <div role="row"><span role="rowheader">Chest (cm)</span><span role="cell">88</span><span role="cell">94</span></div>
    </div>`;
    document.body.append(chart);
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(publish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "detected",
        product: expect.objectContaining({
          sizeChart: expect.objectContaining({
            rows: [{ size: "S", measurementsCm: { chest: 88 } }, { size: "M", measurementsCm: { chest: 94 } }],
          }),
        }),
      }),
    );
    stop();
  });
});
