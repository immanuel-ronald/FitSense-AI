import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { BrandMark } from "../components/BrandMark";
import {
  type AuthCallbackType,
  type AuthCallback,
  confirmationErrorMessage,
  parseAuthCallback,
  processAuthCallback,
  updateRecoveredPassword,
} from "../services/authFlow";
import { getAuthCallbackClient } from "../services/supabaseClient";
import "../popup/style.css";

type CallbackState =
  | { status: "checking-link" }
  | { status: "verifying"; type: AuthCallbackType }
  | { status: "confirmed" }
  | { status: "recovery" }
  | { status: "password-updated" }
  | { status: "error"; message: string };

function invalidLinkMessage(
  reason: Extract<AuthCallback, { status: "invalid" }>["reason"],
): string {
  if (reason === "missing-response") {
    return "This link did not return a confirmation response. Use the latest email link.";
  }
  if (reason === "incomplete-session") {
    return "The confirmation response was incomplete. Request a fresh email link and try again.";
  }
  if (reason === "unsupported-type") {
    return "This email link type isn't supported. Use the latest FitSense AI confirmation or recovery email.";
  }
  return "This email link is not valid. Request a new link from the FitSense AI extension.";
}

function ConfirmationCallback() {
  const [state, setState] = useState<CallbackState>({ status: "checking-link" });
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const callbackStarted = useRef(false);

  useEffect(() => {
    document.getElementById("callback-fallback")?.setAttribute("hidden", "");
    if (callbackStarted.current) return;
    callbackStarted.current = true;
    const callback = parseAuthCallback(window.location.href);
    window.history.replaceState(null, document.title, window.location.pathname);

    if (callback.status === "invalid") {
      setState({ status: "error", message: invalidLinkMessage(callback.reason) });
      return;
    }
    if (callback.status === "error") {
      setState({ status: "error", message: callback.message });
      return;
    }

    void completeCallback(callback);
  }, []);

  async function completeCallback(callback: Extract<AuthCallback, { status: "code" | "session" }>) {
    const { type } = callback;
    setState({ status: "verifying", type });
    try {
      await processAuthCallback(getAuthCallbackClient().auth, callback);
      setState({ status: type === "recovery" ? "recovery" : "confirmed" });
    } catch (error) {
      const configurationMessage =
        error instanceof Error && error.message.startsWith("Supabase is not configured")
          ? error.message
          : confirmationErrorMessage(error);
      setState({ status: "error", message: configurationMessage });
    }
  }

  async function handlePasswordUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setPasswordError("");
    try {
      const client = getAuthCallbackClient();
      await updateRecoveredPassword(client.auth, password);
      setPassword("");
      setPasswordVisible(false);
      setState({ status: "password-updated" });
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : "The password could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-5 py-10 text-ink">
      <section className="w-full max-w-lg rounded-3xl border border-slate-100 bg-white p-7 shadow-soft sm:p-9">
        <BrandMark />
        {state.status === "checking-link" ? (
          <div className="mt-8" role="status">
            <h1 className="text-2xl font-semibold">Checking your email link…</h1>
            <p className="mt-3 text-sm leading-6 text-muted">Reading Supabase’s confirmation response.</p>
          </div>
        ) : state.status === "verifying" ? (
          <div className="mt-8" role="status">
            <h1 className="text-2xl font-semibold">
              {state.type === "recovery" ? "Completing password recovery…" : "Confirming your email…"}
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              {state.type === "recovery"
                ? "Supabase has verified the recovery link. Preparing a temporary session so you can set a new password."
                : "Validating Supabase’s confirmation response. You will still sign in separately in the extension."}
            </p>
          </div>
        ) : state.status === "confirmed" ? (
          <div className="mt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Email confirmed</p>
            <h1 className="mt-2 text-2xl font-semibold">Your account is ready.</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              Return to the FitSense AI extension and sign in with your confirmed email and password.
              This confirmation page does not upload or change your measurements.
            </p>
          </div>
        ) : state.status === "recovery" ? (
          <div className="mt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Password recovery</p>
            <h1 className="mt-2 text-2xl font-semibold">Choose a new password.</h1>
            <form onSubmit={handlePasswordUpdate} className="mt-5 space-y-4">
              <label className="block text-sm font-medium">
                New password
                <span className="relative mt-2 block">
                  <input
                    type={passwordVisible ? "text" : "password"}
                    name="password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 pr-12 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    aria-label={passwordVisible ? "Hide password" : "Show password"}
                    aria-pressed={passwordVisible}
                    onClick={() => setPasswordVisible((visible) => !visible)}
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-inset focus:ring-accent"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
                      {passwordVisible ? (
                        <>
                          <path d="M3 3l18 18" />
                          <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                          <path d="M9.9 5.2A10.7 10.7 0 0112 5c5.5 0 9 7 9 7a15.7 15.7 0 01-3.1 3.8M6.2 6.2C3.9 7.7 3 12 3 12s3.5 7 9 7a9.7 9.7 0 004.1-.9" />
                        </>
                      ) : (
                        <>
                          <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6z" />
                          <circle cx="12" cy="12" r="2.5" />
                        </>
                      )}
                    </svg>
                  </button>
                </span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? "Updating…" : "Update password"}
              </button>
              {passwordError && <p className="text-sm text-rose-700" role="alert">{passwordError}</p>}
            </form>
          </div>
        ) : state.status === "password-updated" ? (
          <div className="mt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Password updated</p>
            <h1 className="mt-2 text-2xl font-semibold">You’re all set.</h1>
            <p className="mt-3 text-sm leading-6 text-muted">
              Return to the FitSense AI extension and sign in with your new password.
            </p>
          </div>
        ) : (
          <div className="mt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-700">Link not accepted</p>
            <h1 className="mt-2 text-2xl font-semibold">We couldn’t verify this link.</h1>
            <p className="mt-3 text-sm leading-6 text-muted" role="alert">{state.message}</p>
            <p className="mt-3 text-sm leading-6 text-muted">
              If you already used this link, try signing in in the extension. Otherwise, request a fresh email link.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<ConfirmationCallback />);
