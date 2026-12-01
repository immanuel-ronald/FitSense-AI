import { createSiteAdapter } from "./dom";

export const hmAdapter = createSiteAdapter(
  "hm",
  "H&M",
  ["hm.com"],
  {
    productMarkers: [
      "[data-testid='product-name']",
      "[data-testid*='product-detail']",
      ".product-name",
      "[class*='pdp-description']",
    ],
    name: ["[data-testid='product-name']", ".product-name", ".pdp-description-headline", "h1"],
    brand: ["[data-testid='product-brand']", ".brand-name", "[class*='brand-name']"],
    category: [
      "[data-testid='breadcrumb']",
      "[class*='breadcrumb']",
      "nav[aria-label*='breadcrumb' i]",
    ],
    image: ["[data-testid='product-image'] img", "[class*='product-detail'] img", "main img"],
    price: ["[data-testid='price']", ".price-value", "[class*='price-value']"],
    sizes: [
      "[data-testid*='size']",
      "[class*='size-selector']",
      "[class*='size-list']",
      "[data-size]",
    ],
  },
);
