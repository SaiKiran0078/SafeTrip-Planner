import { useState } from "react";
import { Photo } from "./Art.jsx";
import Icon, { Logo } from "./Icon.jsx";

export default function AuthShell({ children }) {
  return (
    <div className="auth-shell">
      <aside className="auth-art">
        <Logo size={44} />
        <div className="auth-photos">
          {[["Hampi", "museum"], ["Varanasi", "temple"], ["Munnar", "tree"], ["Palolem Beach", "wave"]].map(([q, i]) => <Photo key={q} query={q} icon={i} />)}
        </div>
        <ul>
          <li><Icon name="wand" size={18} /> Timed, routed day plans</li>
          <li><Icon name="users" size={18} /> Shared with your whole group</li>
          <li><Icon name="shield" size={18} /> Private documents and offline summaries</li>
        </ul>
      </aside>
      <div className="auth-card">{children}</div>
    </div>
  );
}

export function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <span className="password">
      <input {...props} type={show ? "text" : "password"} />
      <button type="button" className="icon-btn" aria-pressed={show} aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((v) => !v)}><Icon name="eye" size={18} /></button>
    </span>
  );
}
