import { useEffect, useState } from "react";
import Icon from "./Icon.jsx";

export function Skeleton({ h = 16, w = "100%", r = 8, style }) {
  return <span className="skeleton" style={{ height: h, width: w, borderRadius: r, ...style }} aria-hidden="true" />;
}

export function CardSkeleton({ lines = 3 }) {
  return (
    <div className="card stack" aria-busy="true" aria-label="Loading">
      <Skeleton h={22} w="45%" />
      {Array.from({ length: lines }, (_, i) => <Skeleton key={i} w={`${90 - i * 12}%`} />)}
    </div>
  );
}

export function EmptyState({ icon = "compass", title, children, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Icon name={icon} size={28} /></div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorNote({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="notice notice-error" role="alert">
      <span>{message}</span>
      {onRetry && <button type="button" className="btn btn-small btn-outline" onClick={onRetry}>Try again</button>}
    </div>
  );
}

/** "Updated 12s ago": a visible promise that the page is live. */
export function Synced({ at, onRefresh }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);
  if (!at) return null;
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  const label = s < 8 ? "Up to date" : s < 60 ? `Updated ${s}s ago` : `Updated ${Math.round(s / 60)} min ago`;
  return (
    <button type="button" className="synced" onClick={onRefresh} title="Refresh now">
      <span className="synced-dot" aria-hidden="true" /> {label}
    </button>
  );
}

export function Progress({ value, max, danger = false, label }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`bar-fill ${danger ? "danger" : ""}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Circular gauge used for readiness and countdowns. */
export function Ring({ value, max = 100, size = 120, stroke = 10, label, children }) {
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="ring-track" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="ring-value" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - pct)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div>{children}</div>
    </div>
  );
}

export function PageHead({ eyebrow, title, children, actions }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {children && <p className="lead">{children}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </header>
  );
}
