import type { ExtensionMessage, ExtensionResponse } from "../shared/messages";

const PRODUCT_PREFIX = "fitsense.product.tab.";

function productKey(tabId: number): string {
  return `${PRODUCT_PREFIX}${tabId}`;
}

async function injectForGrantedSite(tabId: number): Promise<boolean> {
  const tab = await chrome.tabs.get(tabId);
  if (!tab.url) return false;
  const url = new URL(tab.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const originPattern = `${url.protocol}//${url.hostname}/*`;
  const granted = await chrome.permissions.contains({ origins: [originPattern] });
  if (!granted) return false;
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["assets/content.js"],
  });
  return true;
}

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, sender, sendResponse: (response: ExtensionResponse) => void) => {
    if (message.type === "FITSENSE_PING") {
      sendResponse({ type: "FITSENSE_PONG", version: chrome.runtime.getManifest().version });
      return false;
    }

    if (message.type === "FITSENSE_PRODUCT_UPDATE") {
      const tabId = sender.tab?.id;
      if (tabId === undefined) {
        sendResponse({ type: "FITSENSE_ERROR", message: "Product update has no tab context." });
        return false;
      }

      const update = message.detection
        ? chrome.storage.session.set({ [productKey(tabId)]: message.detection })
        : chrome.storage.session.remove(productKey(tabId));
      update
        .then(() => {
          sendResponse({ type: "FITSENSE_ACK" });
          chrome.runtime
            .sendMessage({
              type: "FITSENSE_PRODUCT_STATE_CHANGED",
              tabId,
              detection: message.detection,
            })
            .catch(() => undefined);
        })
        .catch((error: unknown) => {
          console.error("FitSense could not store product details.", error);
          sendResponse({ type: "FITSENSE_ERROR", message: "Product details could not be stored." });
        });
      return true;
    }

    if (message.type === "FITSENSE_ENABLE_SITE") {
      injectForGrantedSite(message.tabId)
        .then((granted) => sendResponse({ type: "FITSENSE_SITE_PERMISSION", granted }))
        .catch((error: unknown) => {
          console.warn("FitSense could not start on this site.", error);
          sendResponse({
            type: "FITSENSE_ERROR",
            message: "FitSense could not start on this page. The site may restrict extension scripts.",
          });
        });
      return true;
    }

    if (message.type === "FITSENSE_DISABLE_SITE") {
      chrome.tabs
        .get(message.tabId)
        .then(async (activeTab) => {
          if (!activeTab.url) return;
          const activeUrl = new URL(activeTab.url);
          const tabs = await chrome.tabs.query({});
          const matchingTabs = tabs.filter((tab) => {
            if (tab.id === undefined || !tab.url) return false;
            try {
              const url = new URL(tab.url);
              return url.protocol === activeUrl.protocol && url.hostname === activeUrl.hostname;
            } catch {
              return false;
            }
          });
          await Promise.all(
            matchingTabs.map(async (tab) => {
              if (tab.id === undefined) return;
              await chrome.tabs
                .sendMessage(
                  tab.id,
                  { type: "FITSENSE_CONTENT_DISABLED" } satisfies ExtensionMessage,
                )
                .catch(() => undefined);
              await chrome.storage.session.remove(productKey(tab.id)).catch((error: unknown) => {
                console.error("FitSense could not clear disabled-site product state.", error);
              });
            }),
          );
          sendResponse({ type: "FITSENSE_ACK" });
        })
        .catch((error: unknown) => {
          console.warn("FitSense could not disable this site.", error);
          sendResponse({ type: "FITSENSE_ERROR", message: "The site could not be disabled." });
        });
      return true;
    }

    if (message.type === "FITSENSE_GET_ACTIVE_PRODUCT") {
      chrome.tabs
        .query({ active: true, lastFocusedWindow: true })
        .then(async (tabs) => {
          const tabId = tabs[0]?.id;
          if (tabId === undefined) {
            sendResponse({ type: "FITSENSE_PRODUCT_STATE", tabId: null, detection: null });
            return;
          }
          const stored = await chrome.storage.session.get(productKey(tabId));
          const detection = stored[productKey(tabId)] as
            | Extract<ExtensionResponse, { type: "FITSENSE_PRODUCT_STATE" }>["detection"]
            | undefined;
          sendResponse({ type: "FITSENSE_PRODUCT_STATE", tabId, detection: detection ?? null });
        })
        .catch((error: unknown) => {
          console.error("FitSense could not load product details.", error);
          sendResponse({ type: "FITSENSE_ERROR", message: "Product details could not be loaded." });
        });
      return true;
    }

    return false;
  },
);

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(productKey(tabId)).catch((error: unknown) => {
    console.error("FitSense could not clear closed-tab product details.", error);
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    chrome.storage.session.remove(productKey(tabId)).catch((error: unknown) => {
      console.error("FitSense could not clear navigating-tab product details.", error);
    });
  }
  if (changeInfo.status === "complete") {
    injectForGrantedSite(tabId).catch((error: unknown) => {
      console.warn("FitSense could not initialize on a granted site.", error);
    });
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  injectForGrantedSite(tabId).catch((error: unknown) => {
    console.warn("FitSense could not initialize on the active site.", error);
  });
});
