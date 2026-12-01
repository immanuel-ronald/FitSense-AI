import type { ProductCategory, ProductDetection, SizeChart } from "../adapters/types";
import type { SizeRecommendation } from "../recommendation/engine";

export type ExtensionMessage =
  | { type: "FITSENSE_PING" }
  | { type: "FITSENSE_PRODUCT_UPDATE"; detection: ProductDetection | null }
  | { type: "FITSENSE_GET_ACTIVE_PRODUCT" }
  | { type: "FITSENSE_ENABLE_SITE"; tabId: number }
  | { type: "FITSENSE_DISABLE_SITE"; tabId: number }
  | { type: "FITSENSE_CONTENT_DISABLED" }
  | { type: "FITSENSE_SHOW_OVERLAY" }
  | { type: "FITSENSE_GET_RECOMMENDATION" }
  | {
      type: "FITSENSE_APPLY_CHART";
      sizeChart: SizeChart;
      suggestedCategory?: ProductCategory;
    }
  | {
      type: "FITSENSE_PRODUCT_STATE_CHANGED";
      tabId: number;
      detection: ProductDetection | null;
    };

export type ExtensionResponse =
  | { type: "FITSENSE_PONG"; version: string }
  | { type: "FITSENSE_PRODUCT_STATE"; tabId: number | null; detection: ProductDetection | null }
  | { type: "FITSENSE_SITE_PERMISSION"; granted: boolean }
  | { type: "FITSENSE_RECOMMENDATION"; recommendation: SizeRecommendation | null }
  | { type: "FITSENSE_ACK" }
  | { type: "FITSENSE_ERROR"; message: string };
