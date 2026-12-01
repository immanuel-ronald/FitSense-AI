import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProfile } from "../types/profile";
import { CloudProfileSync } from "./CloudProfileSync";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  fetch: vi.fn(),
  deleteCloud: vi.fn(),
  saveLocal: vi.fn(),
}));

vi.mock("../services/cloudProfile", () => ({
  uploadMeasurementProfile: mocks.upload,
  fetchMeasurementProfile: mocks.fetch,
  deleteCloudMeasurementProfile: mocks.deleteCloud,
}));

vi.mock("../services/profileStorage", () => ({
  saveProfile: mocks.saveLocal,
}));

let container: HTMLDivElement;
let root: Root | undefined;

async function renderSync(onProfileChange = vi.fn()) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement(CloudProfileSync, {
        profile: defaultProfile(),
        onProfileChange,
      }),
    );
    await Promise.resolve();
  });
  return onProfileChange;
}

function buttonWithText(text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button"))
    .find((candidate) => candidate.textContent?.includes(text));
  if (!button) throw new Error(`Could not find the "${text}" button.`);
  return button;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  mocks.upload.mockResolvedValue(undefined);
  mocks.fetch.mockResolvedValue(null);
  mocks.deleteCloud.mockResolvedValue(undefined);
  mocks.saveLocal.mockResolvedValue(undefined);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("explicit cloud measurement sync", () => {
  it("does not upload, restore, or delete data until the user chooses an action", async () => {
    await renderSync();
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.deleteCloud).not.toHaveBeenCalled();
  });

  it("uploads local measurements only after explicit user action", async () => {
    await renderSync();
    await act(async () => {
      buttonWithText("Upload local measurements").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.upload).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("uploaded to your account");
  });

  it("restores only after confirmation and saves the cloud profile locally", async () => {
    const restoredProfile = {
      ...defaultProfile(),
      measurements: { ...defaultProfile().measurements, chest: 91 },
    };
    const onProfileChange = await renderSync();
    mocks.fetch.mockResolvedValue(restoredProfile);

    await act(async () => {
      buttonWithText("Restore cloud measurements").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(window.confirm).toHaveBeenCalledWith(
      "Replace this device's measurements with the cloud profile?",
    );
    expect(mocks.saveLocal).toHaveBeenCalledWith(restoredProfile);
    expect(onProfileChange).toHaveBeenCalledWith(restoredProfile);
  });

  it("deletes only the cloud copy after explicit confirmation", async () => {
    await renderSync();
    await act(async () => {
      buttonWithText("Delete cloud measurements").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(window.confirm).toHaveBeenCalledWith(
      "Delete your cloud measurement profile? Your local measurements will not change.",
    );
    expect(mocks.deleteCloud).toHaveBeenCalledOnce();
    expect(mocks.saveLocal).not.toHaveBeenCalled();
  });
});
