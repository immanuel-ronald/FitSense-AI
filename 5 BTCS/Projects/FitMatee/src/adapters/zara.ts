import { createSiteAdapter } from "./dom";

export const zaraAdapter = createSiteAdapter(
  "zara",
  "Zara",
  ["zara.com"],
  {
    productMarkers: [
      "[data-qa-qualifier*='product-detail-info-name']",
      ".product-detail-info__header-name",
      "[data-qa-action*='size']",
    ],
    name: [
      "[data-qa-qualifier='product-detail-info-name']",
      ".product-detail-info__header-name",
      "h1",
    ],
    brand: ["[itemprop='brand']", "[data-qa-qualifier='product-detail-brand']"],
    category: ["[data-qa-qualifier*='breadcrumb']", "[class*='breadcrumb']", "nav[aria-label*='breadcrumb' i]"],
    image: ["[data-qa-qualifier='media-image'] img", "[class*='product-detail'] img", "main img"],
    price: ["[data-qa-qualifier*='price']", "[class*='price__amount']", "[class*='price']"],
    sizes: [
      "[data-qa-action*='size']",
      "[data-qa-qualifier*='size']",
      "[class*='size-selector']",
      "[class*='size-list']",
      "[data-size]",
    ],
  },
);
