import { describe, expect, it, vi } from "vitest";
import {
  type AuthCallbackProcessor,
  confirmationErrorMessage,
  parseAuthCallback,
  processAuthCallback,
  signInWithEmail,
  signUpWithEmail,
  updateRecoveredPassword,
} from "./authFlow";

const callbackUrl = "http://localhost:5173/auth/callback.html";

describe("Supabase standard email confirmation flow", () => {
  it("uses the localhost callback URL for signup while keeping confirmation pending", async () => {
    const signUp = vi.fn<Parameters<typeof signUpWithEmail>[0]["signUp"]>();
    signUp.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    const confirmationRequired = await signUpWithEmail(
      { signUp },
      " user@example.com ",
      "safe-password",
      callbackUrl,
    );

    expect(confirmationRequired).toBe(true);
    expect(signUp).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "safe-password",
      options: { emailRedirectTo: callbackUrl },
    });
  });

  it("parses standard implicit session tokens from the URL fragment", () => {
    expect(
      parseAuthCallback(
        `${callbackUrl}#access_token=access-token&refresh_token=refresh-token&expires_in=3600&token_type=bearer&type=signup`,
      ),
    ).toEqual({
      status: "session",
      accessToken: "access-token",
      refreshToken: "refresh-token",
      type: "signup",
    });
  });

  it("accepts Supabase session tokens in the query string as well as the fragment", () => {
    expect(
      parseAuthCallback(
        `${callbackUrl}?access_token=access-token&refresh_token=refresh-token&type=signup`,
      ),
    ).toEqual({
      status: "session",
      accessToken: "access-token",
      refreshToken: "refresh-token",
      type: "signup",
    });
  });

  it("treats Supabase's standard email callback type as signup confirmation", () => {
    expect(
      parseAuthCallback(
        `${callbackUrl}#access_token=access-token&refresh_token=refresh-token&type=email`,
      ),
    ).toMatchObject({ status: "session", type: "signup" });
  });

  it("parses PKCE codes and their flow ID from the query string", () => {
    expect(
      parseAuthCallback(`${callbackUrl}?code=auth-code&sb_flow_id=flow-id`),
    ).toEqual({
      status: "code",
      code: "auth-code",
      flowId: "flow-id",
      type: "signup",
    });
  });

  it("handles recovery callbacks and reports expired or incomplete responses", () => {
    expect(
      parseAuthCallback(
        `${callbackUrl}#access_token=access-token&refresh_token=refresh-token&type=recovery`,
      ),
    ).toMatchObject({ status: "session", type: "recovery" });
    expect(
      parseAuthCallback(
        `${callbackUrl}?error=access_denied&error_code=otp_expired&error_description=Email+link+expired`,
      ),
    ).toEqual({
      status: "error",
      message: "This email link has expired or is no longer valid. Request a fresh link from FitSense AI.",
    });
    expect(parseAuthCallback(`${callbackUrl}#access_token=partial`)).toEqual({
      status: "invalid",
      reason: "incomplete-session",
    });
    expect(
      parseAuthCallback(`${callbackUrl}#access_token=a&refresh_token=b&type=invite`),
    ).toEqual({ status: "invalid", reason: "unsupported-type" });
  });

  it("exchanges PKCE codes or validates confirmation tokens without persisting a sign-in", async () => {
    const exchangeCodeForSession =
      vi.fn<AuthCallbackProcessor["exchangeCodeForSession"]>().mockResolvedValue({ error: null });
    const getUser =
      vi.fn<AuthCallbackProcessor["getUser"]>().mockResolvedValue({ error: null });
    const setSession =
      vi.fn<AuthCallbackProcessor["setSession"]>().mockResolvedValue({ error: null });
    const auth = { exchangeCodeForSession, getUser, setSession };

    const codeCallback = parseAuthCallback(`${callbackUrl}?code=auth-code&sb_flow_id=flow-id`);
    const sessionCallback = parseAuthCallback(
      `${callbackUrl}#access_token=access-token&refresh_token=refresh-token&type=email`,
    );
    if (codeCallback.status !== "code" || sessionCallback.status !== "session") {
      throw new Error("Expected valid Supabase callback responses.");
    }

    await processAuthCallback(auth, codeCallback);
    await processAuthCallback(auth, sessionCallback);

    expect(exchangeCodeForSession).toHaveBeenCalledWith("auth-code", { flowId: "flow-id" });
    expect(getUser).toHaveBeenCalledWith("access-token");
    expect(setSession).not.toHaveBeenCalled();
  });

  it("installs a non-persistent session only for password recovery", async () => {
    const setSession =
      vi.fn<AuthCallbackProcessor["setSession"]>().mockResolvedValue({ error: null });
    const recovery = parseAuthCallback(
      `${callbackUrl}#access_token=access-token&refresh_token=refresh-token&type=recovery`,
    );
    if (recovery.status !== "session") throw new Error("Expected a valid recovery callback.");

    await processAuthCallback(
      {
        exchangeCodeForSession: vi.fn(),
        getUser: vi.fn(),
        setSession,
      },
      recovery,
    );

    expect(setSession).toHaveBeenCalledWith({
      access_token: "access-token",
      refresh_token: "refresh-token",
    });
  });

  it("keeps sign-in as a separate user action after the callback succeeds", async () => {
    let callbackProcessed = false;
    const getUser =
      vi.fn<AuthCallbackProcessor["getUser"]>().mockImplementation(async () => {
        callbackProcessed = true;
        return { error: null };
      });
    const signInWithPassword =
      vi.fn<Parameters<typeof signInWithEmail>[0]["signInWithPassword"]>()
        .mockImplementation(async () => ({
          error: callbackProcessed ? null : { message: "Email not confirmed" },
        }));

    await expect(
      signInWithEmail({ signInWithPassword }, "user@example.com", "safe-password"),
    ).rejects.toMatchObject({ message: "Email not confirmed" });

    const callback = parseAuthCallback(
      `${callbackUrl}#access_token=access-token&refresh_token=refresh-token&type=signup`,
    );
    if (callback.status !== "session") throw new Error("Expected a valid session callback.");
    await processAuthCallback(
      { exchangeCodeForSession: vi.fn(), getUser, setSession: vi.fn() },
      callback,
    );
    await expect(
      signInWithEmail({ signInWithPassword }, "user@example.com", "safe-password"),
    ).resolves.toBeUndefined();
  });

  it("maps expired links and PKCE verifier errors to actionable messages", () => {
    expect(confirmationErrorMessage(new Error("Token has expired or is invalid")))
      .toContain("already used");
    expect(confirmationErrorMessage(new Error("PKCE code verifier not found in storage")))
      .toContain("PKCE verifier");
    expect(confirmationErrorMessage(new Error("Network unavailable")))
      .toContain("Check your connection");
  });

  it("updates a password only after the recovery callback has produced a session", async () => {
    const updateUser = vi.fn().mockResolvedValue({ error: null });
    await updateRecoveredPassword({ updateUser }, "new-safe-password");
    expect(updateUser).toHaveBeenCalledWith({ password: "new-safe-password" });
  });
});
