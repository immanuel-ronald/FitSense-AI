import { createSiteAdapter } from "./dom";

export const amazonAdapter = createSiteAdapter(
  "amazon-india",
  "Amazon India",
  ["amazon.in"],
  {
    productMarkers: ["#productTitle", "#centerCol #titleSection", "#variation_size_name"],
    name: ["#productTitle", "h1"],
    brand: ["#bylineInfo", "#brand", "[data-brand]"],
    category: ["#wayfinding-breadcrumbs_container", "#breadcrumb-back-link", "nav[aria-label*='breadcrumb' i]"],
    image: ["#landingImage", "#imgTagWrapperId img", "#main-image-container img"],
    price: [
      "#corePriceDisplay_desktop_feature_div .a-offscreen",
      "#corePrice_feature_div .a-offscreen",
      "#priceblock_ourprice",
      ".a-price .a-offscreen",
    ],
    sizes: [
      "#variation_size_name",
      "#inline-twister-row-size_name",
      "[id*='variation_size']",
      "[data-csa-c-slot-id*='size']",
    ],
  },
);
