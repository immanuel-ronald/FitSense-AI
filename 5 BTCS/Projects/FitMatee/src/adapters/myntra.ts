import { createSiteAdapter } from "./dom";

export const myntraAdapter = createSiteAdapter(
  "myntra",
  "Myntra",
  ["myntra.com"],
  {
    productMarkers: [".pdp-title", ".pdp-name", ".pdp-price", "[class*='size-buttons-size']"],
    name: [".pdp-name", "[data-testid='pdp-product-name']", "h1"],
    brand: [".pdp-title", "[data-testid='pdp-brand']", "[itemprop='brand']"],
    category: ["ul.breadcrumbs-container", "[data-testid='breadcrumbs']", "nav[aria-label*='breadcrumb' i]"],
    image: ["img.image-grid-image", "[class*='image-grid'] img", "main img"],
    price: [".pdp-price strong", ".pdp-price", "[class*='pdp-price']"],
    sizes: [
      ".size-buttons-size",
      "button[class*='size-buttons-size']",
      "[class*='size-selector']",
      "[data-size]",
    ],
  },
);
