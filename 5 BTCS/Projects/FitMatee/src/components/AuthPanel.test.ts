import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPanel } from "./AuthPanel";
import { defaultProfile } from "../types/profile";

const callbackUrl = "http://localhost:5173/auth/callback.html";

const mocks = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  requestAccountDeletion: vi.fn(),
  clearLocalAccountData: vi.fn(),
}));

vi.mock("../services/supabaseClient", () => ({
  getAuthRedirectUrl: () => callbackUrl,
  getSupabaseClient: () => ({
    auth: {
      onAuthStateChange: mocks.onAuthStateChange,
      getSession: mocks.getSession,
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
    },
  }),
  getEmailLinkClient: () => ({
    auth: {
      signUp: mocks.signUp,
      resend: mocks.resend,
      resetPasswordForEmail: mocks.resetPasswordForEmail,
    },
  }),
}));

vi.mock("../services/accountDeletion", () => ({
  requestAccountDeletion: mocks.requestAccountDeletion,
  clearLocalAccountData: mocks.clearLocalAccountData,
}));

let container: HTMLDivElement;
let root: Root | undefined;
let authStateListener:
  | ((event: AuthChangeEvent, session: Session | null) => void)
  | undefined;

async function renderAuthPanel(onProfileChange = vi.fn()) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement(AuthPanel, {
        profile: defaultProfile(),
        onProfileChange,
      }),
    );
    await Promise.resolve();
  });
}

async function setInputValue(input: HTMLInputElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!valueSetter) throw new Error("The input value setter is unavailable in this test environment.");
  await act(async () => {
    valueSetter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submitForm() {
  const form = container.querySelector("form");
  if (!form) throw new Error("The authentication form is not mounted.");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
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
  authStateListener = undefined;
  mocks.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  mocks.onAuthStateChange.mockImplementation((listener) => {
    authStateListener = listener;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signInWithPassword.mockResolvedValue({
    data: { session: null, user: null },
    error: null,
  });
  mocks.signOut.mockImplementation(async () => {
    authStateListener?.("SIGNED_OUT", null);
    return { error: null };
  });
  mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
  mocks.resend.mockResolvedValue({ error: null });
  mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
  mocks.requestAccountDeletion.mockResolvedValue(undefined);
  mocks.clearLocalAccountData.mockResolvedValue(undefined);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  vi.unstubAllGlobals();
});

describe("authentication UI", () => {
  it("uses email autocomplete and synchronizes a selected browser suggestion into React state", async () => {
    await renderAuthPanel();
    const emailInput = container.querySelector<HTMLInputElement>('input[name="email"]');
    expect(emailInput).not.toBeNull();
    expect(emailInput?.type).toBe("email");
    expect(emailInput?.autocomplete).toBe("email");
    expect(emailInput?.required).toBe(true);

    await setInputValue(emailInput!, "suggested@example.com");
    await setInputValue(container.querySelector<HTMLInputElement>('input[name="password"]')!, "valid-password");
    await submitForm();

    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "suggested@example.com",
      password: "valid-password",
    });
  });

  it("toggles password visibility accessibly and keeps native length validation", async () => {
    await renderAuthPanel();
    const passwordInput = container.querySelector<HTMLInputElement>('input[name="password"]');
    expect(passwordInput?.type).toBe("password");
    expect(passwordInput?.required).toBe(true);
    expect(passwordInput?.minLength).toBe(6);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Show password"]')?.click();
    });
    expect(passwordInput?.type).toBe("text");
    expect(container.querySelector('[aria-label="Hide password"]')?.getAttribute("aria-pressed"))
      .toBe("true");
  });

  it("registers with the exact callback URL and keeps sign-up separate from sign-in", async () => {
    await renderAuthPanel();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-pressed="false"]')?.click();
    });
    await setInputValue(container.querySelector<HTMLInputElement>('input[name="email"]')!, "new@example.com");
    await setInputValue(container.querySelector<HTMLInputElement>('input[name="password"]')!, "safe-password");
    await submitForm();

    expect(mocks.signUp).toHaveBeenCalledWith({
      email: "new@example.com",
      password: "safe-password",
      options: { emailRedirectTo: callbackUrl },
    });
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Check your email to confirm your account");
  });

  it("resends confirmation and starts password recovery with the callback URL", async () => {
    await renderAuthPanel();
    await setInputValue(container.querySelector<HTMLInputElement>('input[name="email"]')!, "user@example.com");
    await act(async () => {
      buttonWithText("Resend confirmation email").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "user@example.com",
      options: { emailRedirectTo: callbackUrl },
    });

    await act(async () => {
      buttonWithText("Forgot password?").click();
    });
    await submitForm();
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith(
      "user@example.com",
      { redirectTo: callbackUrl },
    );
  });

  it("restores a saved session from the auth client and signs out on explicit action", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { user: { email: "signed-in@example.com" } } },
      error: null,
    });
    await renderAuthPanel();
    expect(container.textContent).toContain("signed-in@example.com");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[type="button"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("You are signed out.");
    expect(container.textContent).not.toContain("signed-in@example.com");
  });

  it("requires password and typed confirmation, deletes the verified account, then clears local data", async () => {
    const onProfileChange = vi.fn();
    mocks.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "old-access-token",
          user: { id: "user-1", email: "signed-in@example.com" },
        },
      },
      error: null,
    });
    mocks.signInWithPassword.mockResolvedValue({
      data: {
        session: { access_token: "fresh-access-token" },
        user: { id: "user-1" },
      },
      error: null,
    });
    await renderAuthPanel(onProfileChange);
    await act(async () => buttonWithText("Delete account").click());

    expect(container.textContent).toContain("synced measurement profile");
    const deleteButton = buttonWithText("Delete permanently");
    expect(deleteButton.disabled).toBe(true);

    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-password"]')!,
      "fresh-password",
    );
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-confirmation"]')!,
      "DELETE",
    );
    expect(buttonWithText("Delete permanently").disabled).toBe(false);

    await act(async () => {
      buttonWithText("Delete permanently").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "signed-in@example.com",
      password: "fresh-password",
    });
    expect(mocks.requestAccountDeletion).toHaveBeenCalledWith("fresh-access-token");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mocks.clearLocalAccountData).toHaveBeenCalledOnce();
    expect(onProfileChange).toHaveBeenCalledWith(defaultProfile());
    expect(container.textContent).toContain("Your FitSense account and synced measurements were deleted");
    expect(container.textContent).not.toContain("signed-in@example.com");
  });

  it("does not clear local data or report deletion when the backend cannot confirm it", async () => {
    mocks.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "old-access-token",
          user: { id: "user-1", email: "signed-in@example.com" },
        },
      },
      error: null,
    });
    mocks.signInWithPassword.mockResolvedValue({
      data: {
        session: { access_token: "fresh-access-token" },
        user: { id: "user-1" },
      },
      error: null,
    });
    mocks.requestAccountDeletion.mockRejectedValue(
      new Error("FitSense could not confirm account deletion."),
    );
    await renderAuthPanel();
    await act(async () => buttonWithText("Delete account").click());
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-password"]')!,
      "fresh-password",
    );
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-confirmation"]')!,
      "DELETE",
    );
    await act(async () => {
      buttonWithText("Delete permanently").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.clearLocalAccountData).not.toHaveBeenCalled();
    expect(container.textContent).toContain("FitSense could not confirm account deletion.");
    expect(container.textContent).toContain("signed-in@example.com");
    expect(container.textContent).not.toContain("Your FitSense account and synced measurements were deleted");
  });

  it("does not submit deletion if fresh authentication resolves to a different account", async () => {
    mocks.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "old-access-token",
          user: { id: "user-1", email: "signed-in@example.com" },
        },
      },
      error: null,
    });
    mocks.signInWithPassword.mockResolvedValue({
      data: {
        session: { access_token: "other-user-token" },
        user: { id: "user-2" },
      },
      error: null,
    });
    await renderAuthPanel();
    await act(async () => buttonWithText("Delete account").click());
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-password"]')!,
      "fresh-password",
    );
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-confirmation"]')!,
      "DELETE",
    );
    await act(async () => {
      buttonWithText("Delete permanently").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.requestAccountDeletion).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Could not verify your password for this account.");
  });

  it("reports incomplete local cleanup after server-confirmed deletion", async () => {
    mocks.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "old-access-token",
          user: { id: "user-1", email: "signed-in@example.com" },
        },
      },
      error: null,
    });
    mocks.signInWithPassword.mockResolvedValue({
      data: {
        session: { access_token: "fresh-access-token" },
        user: { id: "user-1" },
      },
      error: null,
    });
    mocks.clearLocalAccountData.mockRejectedValue(new Error("storage unavailable"));
    await renderAuthPanel();
    await act(async () => buttonWithText("Delete account").click());
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-password"]')!,
      "fresh-password",
    );
    await setInputValue(
      container.querySelector<HTMLInputElement>('input[name="delete-account-confirmation"]')!,
      "DELETE",
    );
    await act(async () => {
      buttonWithText("Delete permanently").click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.requestAccountDeletion).toHaveBeenCalledOnce();
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(container.textContent).toContain("Your account was deleted, but FitSense could not clear");
    expect(container.textContent).not.toContain("signed-in@example.com");
  });
});
