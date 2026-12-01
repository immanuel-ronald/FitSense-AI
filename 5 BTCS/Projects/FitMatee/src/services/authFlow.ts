export type AuthCallbackType = "signup" | "recovery";
type AuthFailure = { message: string };
type ErrorResult = { error: AuthFailure | null };

export interface SignupAuth {
  signUp(credentials: {
    email: string;
    password: string;
    options: { emailRedirectTo: string };
  }): Promise<{ data: { session: unknown | null }; error: AuthFailure | null }>;
}

export interface LoginAuth {
  signInWithPassword(credentials: { email: string; password: string }): Promise<ErrorResult>;
}

export interface ResendAuth {
  resend(credentials: {
    type: "signup";
    email: string;
    options: { emailRedirectTo: string };
  }): Promise<ErrorResult>;
}

export interface ResetAuth {
  resetPasswordForEmail(email: string, options: { redirectTo: string }): Promise<ErrorResult>;
}

export interface UpdatePasswordAuth {
  updateUser(attributes: { password: string }): Promise<ErrorResult>;
}

export interface AuthCallbackProcessor {
  exchangeCodeForSession(code: string, options?: { flowId?: string }): Promise<ErrorResult>;
  getUser(jwt: string): Promise<ErrorResult>;
  setSession(tokens: { access_token: string; refresh_token: string }): Promise<ErrorResult>;
}

export type AuthCallback =
  | { status: "code"; code: string; flowId?: string; type: AuthCallbackType }
  | {
      status: "session";
      accessToken: string;
      refreshToken: string;
      type: AuthCallbackType;
    }
  | { status: "error"; message: string }
  | {
      status: "invalid";
      reason: "invalid-url" | "missing-response" | "incomplete-session" | "unsupported-type";
    };

function getCallbackType(type: string | null): AuthCallbackType | null {
  if (type === "recovery") return "recovery";
  if (type === "signup" || type === "email") return "signup";
  return null;
}

export async function signUpWithEmail(
  auth: SignupAuth,
  email: string,
  password: string,
  callbackUrl: string,
): Promise<boolean> {
  const { data, error } = await auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: callbackUrl },
  });
  if (error) throw error;
  return data.session === null;
}

export async function signInWithEmail(
  auth: LoginAuth,
  email: string,
  password: string,
): Promise<void> {
  const { error } = await auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

export async function resendSignupConfirmation(
  auth: ResendAuth,
  email: string,
  callbackUrl: string,
): Promise<void> {
  const { error } = await auth.resend({
    type: "signup",
    email: email.trim(),
    options: { emailRedirectTo: callbackUrl },
  });
  if (error) throw error;
}

export async function sendPasswordRecovery(
  auth: ResetAuth,
  email: string,
  callbackUrl: string,
): Promise<void> {
  const { error } = await auth.resetPasswordForEmail(email.trim(), { redirectTo: callbackUrl });
  if (error) throw error;
}

export function parseAuthCallback(url: string): AuthCallback {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return { status: "invalid", reason: "invalid-url" };
  }

  const fragment = new URLSearchParams(parsedUrl.hash.slice(1));
  const query = parsedUrl.searchParams;
  const readParam = (name: string) => query.get(name) ?? fragment.get(name);
  const errorCode = readParam("error_code") ?? readParam("error");
  const errorDescription = readParam("error_description");
  if (errorCode || errorDescription) {
    const errorText = `${errorCode ?? ""} ${errorDescription ?? ""}`;
    return {
      status: "error",
      message: /expired|invalid|otp|flow_state/i.test(errorText)
        ? "This email link has expired or is no longer valid. Request a fresh link from FitSense AI."
        : "Supabase could not complete this email link. Request a fresh link from FitSense AI and try again.",
    };
  }

  const typeValue = readParam("type");
  const callbackType = getCallbackType(typeValue);
  const code = readParam("code")?.trim();
  if (code) {
    if (typeValue && !callbackType) {
      return { status: "invalid", reason: "unsupported-type" };
    }
    const flowId = readParam("sb_flow_id")?.trim();
    return {
      status: "code",
      code,
      ...(flowId ? { flowId } : {}),
      type: callbackType ?? "signup",
    };
  }

  const accessToken = readParam("access_token")?.trim();
  const refreshToken = readParam("refresh_token")?.trim();
  if (!accessToken && !refreshToken) {
    return { status: "invalid", reason: "missing-response" };
  }
  if (!accessToken || !refreshToken) {
    return { status: "invalid", reason: "incomplete-session" };
  }
  if (!callbackType) {
    return { status: "invalid", reason: "unsupported-type" };
  }

  return {
    status: "session",
    accessToken,
    refreshToken,
    type: callbackType,
  };
}

export async function processAuthCallback(
  auth: AuthCallbackProcessor,
  callback: Extract<AuthCallback, { status: "code" | "session" }>,
): Promise<void> {
  const { error } = callback.status === "code"
    ? await auth.exchangeCodeForSession(
        callback.code,
        callback.flowId ? { flowId: callback.flowId } : undefined,
      )
    : callback.type === "recovery"
      ? await auth.setSession({
          access_token: callback.accessToken,
          refresh_token: callback.refreshToken,
        })
      : await auth.getUser(callback.accessToken);
  if (error) throw error;
}

export async function updateRecoveredPassword(
  auth: UpdatePasswordAuth,
  password: string,
): Promise<void> {
  const { error } = await auth.updateUser({ password });
  if (error) throw error;
}

export function confirmationErrorMessage(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "";

  if (/\b(expired|invalid|already|used|otp|token)\b/i.test(message)) {
    return "This link may be expired, invalid, or already used. Return to FitSense AI and try signing in. If the email is not confirmed, request a new confirmation email.";
  }
  if (/pkce|verifier/i.test(message)) {
    return "This confirmation link needs a PKCE verifier that is not available in this browser. Request a fresh confirmation email from the extension.";
  }
  return "We couldn't complete confirmation. Check your connection and try the latest email link again.";
}
