import { useState } from "react";
import { Link } from "react-router-dom";
import { errorMessage } from "../api/client.js";
import Icon from "../components/Icon.jsx";
import { PageHead } from "../components/Ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { LOOKS, useTheme } from "../context/ThemeContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { usePins, usePlanDefaults, useWishlist } from "../lib/local.js";
import { downloadText } from "../lib/share.js";

export default function Settings() {
  const { user, logout } = useAuth();
  const { look, setLook, motion, setMotion } = useTheme();
  const [defaults, setDefaults] = usePlanDefaults();
  const { list } = useWishlist();
  const { pins } = usePins();
  const toast = useToast();
  const set = (key, value) => setDefaults((d) => ({ ...d, [key]: value }));

  return (
    <div className="stack-lg narrow">
      <PageHead title="Settings">Theme and planning defaults are saved on this device.</PageHead>

      <section className="card stack">
        <h2>Appearance</h2>
        <div className="themes" role="group" aria-label="Theme">
          {LOOKS.map(([key, name]) => (
            <button key={key} type="button" data-palette={key} className={`theme-card ${look === key ? "selected" : ""}`} aria-pressed={look === key} onClick={() => setLook(key)}>
              <b className="theme-swatch" aria-hidden="true" />
              <span>{name}<i aria-hidden="true" /></span>
            </button>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={motion === "reduced"} onChange={(e) => setMotion(e.target.checked ? "reduced" : "full")} /> Reduce motion and animations</label>
      </section>

      <section className="card stack">
        <h2>Planning defaults</h2>
        <p className="muted small">The trip builder and new trips start from these.</p>
        <div className="form-grid">
          <label>Travellers<input type="number" min="1" max="30" value={defaults.people} onChange={(e) => set("people", Math.max(1, Math.min(30, Number(e.target.value) || 1)))} /></label>
          <label>Travel style<select value={defaults.style} onChange={(e) => set("style", e.target.value)}><option value="budget">Budget friendly</option><option value="balanced">Balanced</option><option value="comfort">Comfort</option></select></label>
          <label>Pace<select value={defaults.pace} onChange={(e) => set("pace", e.target.value)}><option value="relaxed">Relaxed</option><option value="balanced">Balanced</option><option value="packed">Packed</option></select></label>
        </div>
        <label className="check"><input type="checkbox" checked={defaults.includeMeals} onChange={(e) => set("includeMeals", e.target.checked)} /> Suggest lunch and dinner</label>
      </section>

      <section className="card stack">
        <h2>Account</h2>
        <p><strong>{user.name}</strong><br /><span className="muted">{user.email}</span></p>
        <div className="row wrap">
          <button type="button" className="btn btn-outline" onClick={() => { downloadText("safetrip-preferences.json", JSON.stringify({ wishlist: list, pinnedTrips: pins, defaults }, null, 2), "application/json"); toast.success("Preferences downloaded"); }}><Icon name="download" size={18} /> Download my preferences</button>
          <button type="button" className="btn btn-ghost" onClick={logout}><Icon name="logout" size={18} /> Log out</button>
        </div>
      </section>

      <PasswordCard />
      <DeleteCard />

      <p className="small muted"><Link to="/help">Help</Link> · <Link to="/privacy">Privacy</Link></p>
    </div>
  );
}

function PasswordCard() {
  const { changePassword } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (next !== again) { setError("The two new passwords do not match."); return; }
    setBusy(true);
    setError("");
    try {
      await changePassword(current, next);
      setCurrent(""); setNext(""); setAgain("");
      toast.success("Password changed. Other devices are now logged out.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Change password</h2>
      <div className="form-grid">
        <label>Current password<input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
        <label>New password<input type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} /></label>
        <label>Repeat new password<input type="password" autoComplete="new-password" required minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row"><button type="submit" className="btn" disabled={busy}>{busy ? "Saving…" : "Change password"}</button></div>
    </form>
  );
}

function DeleteCard() {
  const { deleteAccount } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await deleteAccount(password);
      toast.success("Your account has been deleted");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <section className="card stack danger-card">
      <h2>Delete account</h2>
      <p className="muted small">Trips you own are deleted for everyone on them, along with their files. In other people's trips you appear as “Former member” wherever shared expenses still need your share. This cannot be undone.</p>
      {!open ? (
        <div className="row"><button type="button" className="btn btn-outline danger" onClick={() => setOpen(true)}>Delete my account</button></div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <label>Enter your password to confirm<input type="password" autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row wrap">
            <button type="submit" className="btn danger-solid" disabled={busy}>{busy ? "Deleting…" : "Delete permanently"}</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setPassword(""); setError(""); }}>Keep my account</button>
          </div>
        </form>
      )}
    </section>
  );
}
