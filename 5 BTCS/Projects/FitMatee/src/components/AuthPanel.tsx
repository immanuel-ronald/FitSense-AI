import { useEffect, useState, type FormEvent } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { defaultProfile, type MeasurementProfile } from "../types/profile";
import { CloudProfileSync } from "./CloudProfileSync";
import {
  getAuthRedirectUrl,
  getEmailLinkClient,
  getSupabaseClient,
} from "../services/supabaseClient";
import {
  resendSignupConfirmation,
  sendPasswordRecovery,
  signInWithEmail,
  signUpWithEmail,
} from "../services/authFlow";
import {
  clearLocalAccountData,
  requestAccountDeletion,
} from "../services/accountDeletion";

type FormMode = "sign-in" | "sign-up" | "reset";

export function AuthPanel({
  profile,
  onProfileChange,
}: {
  profile: MeasurementProfile;
  onProfileChange: (profile: MeasurementProfile) => void;
}) {
  const [client, setClient] = useState<SupabaseClient<Database> | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [configurationError, setConfigurationError] = useState("");
  const [mode, setMode] = useState<FormMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  useEffect(() => {
    let active = true;
    let supabase: SupabaseClient<Database>;
    try {
      supabase = getSupabaseClient();
      setClient(supabase);
    } catch (error) {
      setConfigurationError(
        error instanceof Error ? error.message : "Supabase configuration is unavailable.",
      );
      setAuthLoading(false);
      return () => {
        active = false;
      };
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (event === "SIGNED_OUT") {
        setPassword("");
        setPasswordVisible(false);
      }
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setErrorNotice(`Could not load your sign-in session: ${error.message}`);
        else setSession(data.session);
        setAuthLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorNotice(error instanceof Error ? error.message : "Could not load your sign-in session.");
        setAuthLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  function clearFeedback() {
    setNotice("");
    setErrorNotice("");
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    setBusy(true);
    clearFeedback();

    try {
      if (mode === "sign-up") {
        const confirmationRequired = await signUpWithEmail(
          getEmailLinkClient().auth,
          email,
          password,
          getAuthRedirectUrl(),
        );
        setNotice(confirmationRequired
          ? "Check your email to confirm your account. After confirmation, return here and sign in."
          : "Your account is ready. You can sign in now.");
      } else if (mode === "sign-in") {
        await signInWithEmail(client.auth, email, password);
        setNotice("You are signed in.");
      } else {
        await sendPasswordRecovery(getEmailLinkClient().auth, email, getAuthRedirectUrl());
        setNotice("If the account exists, a password recovery link has been sent.");
      }
      setPassword("");
      setPasswordVisible(false);
    } catch (error) {
      setErrorNotice(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (!client) return;
    setBusy(true);
    clearFeedback();
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      setNotice("You are signed out. Your local measurements are unchanged.");
    } catch (error) {
      setErrorNotice(error instanceof Error ? error.message : "Sign out failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount() {
    if (!client || !session?.user.email) return;
    if (deleteConfirmation !== "DELETE") {
      setErrorNotice('Type "DELETE" to confirm permanent account deletion.');
      return;
    }

    setBusy(true);
    clearFeedback();
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: session.user.email,
        password: deletePassword,
      });
      if (error) throw error;
      if (!data.session?.access_token || data.user?.id !== session.user.id) {
        throw new Error("Could not verify your password for this account.");
      }

      await requestAccountDeletion(data.session.access_token);

      const cleanupWarnings: string[] = [];
      try {
        const { error: signOutError } = await client.auth.signOut({ scope: "local" });
        if (signOutError) cleanupWarnings.push("the local sign-in session");
      } catch {
        cleanupWarnings.push("the local sign-in session");
      }
      try {
        await clearLocalAccountData();
      } catch {
        cleanupWarnings.push("some locally stored profile or product data");
      }

      setSession(null);
      onProfileChange(defaultProfile());
      setDeleteConfirmationOpen(false);
      setDeletePassword("");
      setDeleteConfirmation("");
      if (cleanupWarnings.length > 0) {
        setErrorNotice(
          `Your account was deleted, but FitSense could not clear ${cleanupWarnings.join(" and ")}. Remove FitSense's stored data from your browser before sharing this device.`,
        );
      } else {
        setNotice("Your FitSense account and synced measurements were deleted. Local FitSense data on this device was cleared.");
      }
    } catch (error) {
      setErrorNotice(
        error instanceof Error ? error.message : "Account deletion could not be confirmed. Please try again.",
      );
    } finally {
      setDeletePassword("");
      setBusy(false);
    }
  }

  async function handleResendConfirmation() {
    if (!client) return;
    if (!email.trim()) {
      setErrorNotice("Enter your email address first.");
      return;
    }

    setBusy(true);
    clearFeedback();
    try {
      await resendSignupConfirmation(getEmailLinkClient().auth, email, getAuthRedirectUrl());
      setNotice("If the account needs confirmation, a new email link has been sent.");
    } catch (error) {
      setErrorNotice(error instanceof Error ? error.message : "Could not resend the confirmation email.");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode: FormMode) {
    setMode(nextMode);
    setPassword("");
    setPasswordVisible(false);
    clearFeedback();
  }

  return (
    <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Optional cloud account</p>
        <h2 className="mt-1 text-lg font-semibold">Sign in &amp; sync</h2>
      </div>

      {configurationError ? (
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900" role="alert">
          {configurationError}
        </p>
      ) : authLoading ? (
        <p className="mt-4 text-sm text-muted" role="status">Checking your sign-in session…</p>
      ) : session ? (
        <div className="mt-4">
          <p className="text-xs text-muted">Signed in as</p>
          <p className="mt-0.5 break-all text-sm font-medium text-ink">{session.user.email}</p>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={busy}
            className="mt-3 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50 disabled:opacity-60"
          >
            {busy ? "Signing out…" : "Sign out"}
          </button>
          <CloudProfileSync profile={profile} onProfileChange={onProfileChange} />
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmationOpen(true);
              clearFeedback();
            }}
            disabled={busy}
            className="mt-4 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
          >
            Delete account
          </button>
          {deleteConfirmationOpen && (
            <div
              className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-4"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-account-heading"
            >
              <h3 id="delete-account-heading" className="text-sm font-semibold text-rose-900">
                Permanently delete your account?
              </h3>
              <p className="mt-2 text-xs leading-5 text-rose-900">
                This deletes your FitSense account and synced measurement profile. After the server confirms deletion, FitSense will clear measurements, fit preference, cached product details, and your sign-in session on this device. Other devices must be cleared separately. This cannot remove operational records retained by third-party services under their own policies.
              </p>
              <label className="mt-3 block text-xs font-medium text-ink">
                Re-enter your password
                <input
                  type="password"
                  name="delete-account-password"
                  autoComplete="current-password"
                  required
                  value={deletePassword}
                  onChange={(event) => setDeletePassword(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-blue-100"
                />
              </label>
              <label className="mt-3 block text-xs font-medium text-ink">
                Type DELETE to confirm
                <input
                  type="text"
                  name="delete-account-confirmation"
                  autoComplete="off"
                  value={deleteConfirmation}
                  onChange={(event) => setDeleteConfirmation(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-blue-100"
                />
              </label>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmationOpen(false);
                    setDeletePassword("");
                    setDeleteConfirmation("");
                    clearFeedback();
                  }}
                  disabled={busy}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-ink disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={busy || !deletePassword || deleteConfirmation !== "DELETE"}
                  className="flex-1 rounded-xl bg-rose-700 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {busy ? "Deleting…" : "Delete permanently"}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {mode !== "reset" && (
            <div className="mt-4 flex rounded-xl bg-slate-100 p-1">
              {(["sign-in", "sign-up"] as const).map((nextMode) => (
                <button
                  key={nextMode}
                  type="button"
                  aria-pressed={mode === nextMode}
                  onClick={() => changeMode(nextMode)}
                  className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold ${
                    mode === nextMode ? "bg-white text-ink shadow-sm" : "text-muted"
                  }`}
                >
                  {nextMode === "sign-in" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={handleAuthSubmit} autoComplete="on" className="mt-4 space-y-3">
            <label className="block text-xs font-medium text-ink">
              Email
              <input
                type="email"
                name="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onInput={(event) => setEmail(event.currentTarget.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-blue-100"
              />
            </label>
            {mode !== "reset" && (
              <label className="block text-xs font-medium text-ink">
                Password
                <span className="relative mt-1.5 block">
                  <input
                    type={passwordVisible ? "text" : "password"}
                    name="password"
                    autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                    minLength={6}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 pr-12 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-blue-100"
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
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-ink px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {busy
                ? "Please wait…"
                : mode === "sign-up"
                  ? "Create account"
                  : mode === "reset"
                    ? "Send recovery link"
                    : "Sign in"}
            </button>
          </form>
          <button
            type="button"
            onClick={() => changeMode(mode === "reset" ? "sign-in" : "reset")}
            className="mt-3 text-xs font-medium text-accent hover:underline"
          >
            {mode === "reset" ? "Back to sign in" : "Forgot password?"}
          </button>
          {mode === "sign-in" && (
            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={busy}
              className="ml-4 mt-3 text-xs font-medium text-accent hover:underline disabled:opacity-60"
            >
              Resend confirmation email
            </button>
          )}
        </>
      )}

      {(notice || errorNotice) && (
        <p
          className={`mt-3 text-xs leading-5 ${errorNotice ? "text-rose-700" : "text-emerald-700"}`}
          role={errorNotice ? "alert" : "status"}
        >
          {errorNotice || notice}
        </p>
      )}
      {!configurationError && !authLoading && (
        <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-5 text-muted">
          Authentication uses Supabase. Measurement data is sent only when you choose a sync action.
        </p>
      )}
    </section>
  );
}
