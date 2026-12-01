import { useState } from "react";
import type { MeasurementProfile } from "../types/profile";
import {
  deleteCloudMeasurementProfile,
  fetchMeasurementProfile,
  uploadMeasurementProfile,
} from "../services/cloudProfile";
import { saveProfile } from "../services/profileStorage";

export function CloudProfileSync({
  profile,
  onProfileChange,
}: {
  profile: MeasurementProfile;
  onProfileChange: (profile: MeasurementProfile) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");

  async function handleUpload() {
    setBusy(true);
    setNotice("");
    setErrorNotice("");
    try {
      await uploadMeasurementProfile(profile);
      setNotice("Your local measurements were uploaded to your account.");
    } catch (error) {
      setErrorNotice(error instanceof Error ? error.message : "Cloud upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    setBusy(true);
    setNotice("");
    setErrorNotice("");
    try {
      const cloudProfile = await fetchMeasurementProfile();
      if (!cloudProfile) {
        setNotice("There is no cloud measurement profile for this account yet.");
        return;
      }
      if (!window.confirm("Replace this device's measurements with the cloud profile?")) return;
      await saveProfile(cloudProfile);
      onProfileChange(cloudProfile);
      setNotice("Cloud measurements were restored to this device.");
    } catch (error) {
      setErrorNotice(error instanceof Error ? error.message : "Cloud profile could not be restored.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCloud() {
    if (!window.confirm("Delete your cloud measurement profile? Your local measurements will not change.")) {
      return;
    }

    setBusy(true);
    setNotice("");
    setErrorNotice("");
    try {
      await deleteCloudMeasurementProfile();
      setNotice("Your cloud measurement profile was deleted. Local measurements were kept.");
    } catch (error) {
      setErrorNotice(error instanceof Error ? error.message : "Cloud profile could not be deleted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 border-t border-slate-100 pt-4">
      <h3 className="text-sm font-semibold">Measurement sync</h3>
      <p className="mt-1 text-xs leading-5 text-muted">
        Nothing is uploaded automatically. Choose an action to send, restore, or delete your cloud copy.
      </p>
      <div className="mt-3 grid gap-2">
        <button
          type="button"
          onClick={handleUpload}
          disabled={busy}
          className="rounded-xl bg-accent px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
        >
          Upload local measurements
        </button>
        <button
          type="button"
          onClick={handleRestore}
          disabled={busy}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-ink transition hover:bg-slate-50 disabled:opacity-60"
        >
          Restore cloud measurements
        </button>
        <button
          type="button"
          onClick={handleDeleteCloud}
          disabled={busy}
          className="rounded-xl px-3 py-2 text-xs font-medium text-muted transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60"
        >
          Delete cloud measurements
        </button>
      </div>
      {notice && <p className="mt-3 text-xs leading-5 text-emerald-700" role="status">{notice}</p>}
      {errorNotice && <p className="mt-3 text-xs leading-5 text-rose-700" role="alert">{errorNotice}</p>}
    </div>
  );
}
