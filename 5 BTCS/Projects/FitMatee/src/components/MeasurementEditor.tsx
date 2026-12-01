import { useEffect, useMemo, useState } from "react";
import {
  measurementFields,
  measurementHints,
  measurementLabels,
  emptyMeasurements,
  type MeasurementKey,
  type MeasurementProfile,
  type Unit,
} from "../types/profile";
import { fromCentimeters, formatMeasurement, toCentimeters } from "../utils/units";
import { validateMeasurements } from "../utils/validation";
import { deleteProfile, loadProfile, saveProfile } from "../services/profileStorage";
import { AuthPanel } from "./AuthPanel";
import { BrandMark } from "./BrandMark";

const groupings: { title: string; fields: MeasurementKey[] }[] = [
  { title: "Upper body", fields: ["chest", "shoulder", "neck", "armLength", "sleeveLength"] },
  { title: "Lower body", fields: ["waist", "hip", "inseam"] },
  { title: "At a glance", fields: ["height"] },
];

export function MeasurementEditor() {
  const [profile, setProfile] = useState<MeasurementProfile | null>(null);
  const [errors, setErrors] = useState<Partial<Record<MeasurementKey, string>>>({});
  const [notice, setNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadProfile()
      .then(setProfile)
      .catch(() => setErrorNotice("Your profile could not be loaded. Please try again."));
  }, []);

  const completed = useMemo(
    () => profile ? measurementFields.filter((field) => profile.measurements[field] !== null).length : 0,
    [profile],
  );

  if (!profile) {
    return (
      <main className="grid min-h-screen place-items-center bg-canvas text-sm text-muted">
        {errorNotice || "Loading your measurement profile…"}
      </main>
    );
  }

  const currentProfile = profile;

  function changeUnit(unit: Unit) {
    setProfile((current) => current && { ...current, unit });
    setNotice("");
  }

  function changeMeasurement(field: MeasurementKey, value: string) {
    const entered = value.trim() === "" ? null : Number(value);
    const next = entered === null || !Number.isFinite(entered)
      ? null
      : toCentimeters(entered, currentProfile.unit);
    const measurements = { ...currentProfile.measurements, [field]: next };
    setProfile({ ...currentProfile, measurements });
    setErrors(validateMeasurements(measurements));
    setNotice("");
  }

  async function handleSave() {
    const nextErrors = validateMeasurements(currentProfile.measurements);
    setErrors(nextErrors);
    setErrorNotice("");
    setNotice("");

    if (Object.keys(nextErrors).length > 0) {
      setErrorNotice("Review the highlighted measurements before saving.");
      return;
    }

    setBusy(true);
    try {
      const saved = { ...currentProfile, updatedAt: new Date().toISOString() };
      await saveProfile(saved);
      setProfile(saved);
      setNotice("Your measurements are saved on this device.");
    } catch {
      setErrorNotice("We couldn't save your measurements. Check browser storage and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Delete all saved measurements from this device? This cannot be undone.")) {
      return;
    }
    setBusy(true);
    setErrorNotice("");
    setNotice("");
    try {
      await deleteProfile();
      setProfile((current) => current && { ...current, measurements: emptyMeasurements(), updatedAt: null });
      setErrors({});
      setNotice("Your saved measurements have been deleted.");
    } catch {
      setErrorNotice("We couldn't delete your measurements. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-canvas px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between gap-4">
          <a href="./index.html" aria-label="FitSense AI home" className="no-underline">
            <BrandMark />
          </a>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-muted">
            Private by design
          </span>
        </header>

        <section className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Your fit profile</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Measurements that make sense.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
              Add what you know; you can leave any field blank. Measurements stay on this device unless
              you explicitly choose to sync them to your account.
            </p>

            <div className="mt-8 rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <h2 className="font-semibold">Body measurements</h2>
                  <p className="mt-1 text-xs text-muted">Enter your body, not the garment.</p>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 p-1" aria-label="Measurement unit">
                  {(["cm", "in"] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      aria-pressed={profile.unit === unit}
                      onClick={() => changeUnit(unit)}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                        profile.unit === unit ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
                      }`}
                    >
                      {unit === "cm" ? "Centimetres" : "Inches"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {groupings.map((group) => (
                  <section key={group.title} className="py-6 first:pt-5 last:pb-2">
                    <h3 className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                      {group.title}
                    </h3>
                    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                      {group.fields.map((field) => (
                        <label key={field} className="block">
                          <span className="flex items-center justify-between gap-2 text-sm font-medium">
                            {measurementLabels[field]}
                            <span className="text-[11px] font-normal text-muted">{profile.unit}</span>
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.1"
                            value={formatMeasurement(profile.measurements[field], profile.unit)}
                            onChange={(event) => changeMeasurement(field, event.target.value)}
                            aria-invalid={Boolean(errors[field])}
                            aria-describedby={`${field}-hint ${field}-error`}
                            placeholder="Not added"
                            className={`mt-2 w-full rounded-xl border bg-white px-3.5 py-3 text-sm outline-none transition focus:ring-4 focus:ring-blue-100 ${
                              errors[field] ? "border-rose-400 focus:border-rose-400" : "border-slate-200 focus:border-accent"
                            }`}
                          />
                          <span id={`${field}-hint`} className="mt-1.5 block text-xs leading-5 text-muted">
                            {measurementHints[field]}
                          </span>
                          {errors[field] && (
                            <span id={`${field}-error`} className="mt-1 block text-xs text-rose-600">
                              {errors[field]}
                            </span>
                          )}
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>

              <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={busy || completed === 0}
                  className="rounded-xl px-3 py-2 text-left text-sm font-medium text-muted transition hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Delete saved measurements
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={busy}
                  className="rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:opacity-60"
                >
                  {busy ? "Saving…" : "Save measurements"}
                </button>
              </div>
              {(notice || errorNotice) && (
                <p role={errorNotice ? "alert" : "status"} className={`mt-4 text-sm ${errorNotice ? "text-rose-700" : "text-emerald-700"}`}>
                  {errorNotice || notice}
                </p>
              )}
            </div>
          </div>

          <aside className="space-y-4 lg:pt-10">
            <div className="rounded-3xl bg-ink p-6 text-white shadow-soft">
              <span className="text-xs font-medium text-blue-200">PROFILE PROGRESS</span>
              <div className="mt-4 flex items-end gap-2">
                <span className="text-4xl font-semibold">{completed}</span>
                <span className="pb-1 text-sm text-slate-300">of {measurementFields.length} measurements</span>
              </div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-blue-300 transition-all" style={{ width: `${(completed / measurementFields.length) * 100}%` }} />
              </div>
              <p className="mt-4 text-sm leading-6 text-slate-300">
                A few measurements are enough to get started. Add more whenever you’re ready.
              </p>
            </div>
            <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
              <h2 className="font-semibold">A better measurement</h2>
              <ol className="mt-4 space-y-3 text-sm leading-5 text-muted">
                <li><span className="mr-2 font-semibold text-accent">01</span>Use a soft, flexible tape.</li>
                <li><span className="mr-2 font-semibold text-accent">02</span>Keep it level and comfortably snug.</li>
                <li><span className="mr-2 font-semibold text-accent">03</span>Ask someone to help with hard-to-reach points.</li>
              </ol>
            </div>
            <p className="px-2 text-xs leading-5 text-muted">
              No photos or camera access are used. You control what you enter and can remove it at any time.
            </p>
            <AuthPanel
              profile={profile}
              onProfileChange={(cloudProfile) => {
                setProfile(cloudProfile);
                setErrors(validateMeasurements(cloudProfile.measurements));
              }}
            />
          </aside>
        </section>
      </div>
    </main>
  );
}
