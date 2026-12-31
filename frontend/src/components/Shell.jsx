import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { LOOKS, useTheme } from "../context/ThemeContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useOnline } from "../hooks/useOnline.js";
import { useWishlist } from "../lib/local.js";
import { initials } from "../utils.js";
import CommandPalette from "./CommandPalette.jsx";
import Icon, { Logo } from "./Icon.jsx";

const NAV = [
  ["Plan", [["/", "Home", "home"], ["/trips", "My trips", "suitcase"], ["/calendar", "Calendar", "calendar"], ["/plan", "Trip builder", "wand"]]],
  ["Discover", [["/map", "Map & directions", "pin"], ["/explore", "Explore", "compass"], ["/saved", "Wishlist", "heart"]]],
];
const DOCK = [["/", "Home", "home"], ["/trips", "Trips", "suitcase"], ["/plan", "Plan", "wand"], ["/map", "Map", "pin"]];

function ThemeButton() {
  const { look, nextLook } = useTheme();
  const name = LOOKS.find(([key]) => key === look)?.[1];
  return (
    <button type="button" className="icon-btn" onClick={nextLook} title={`Theme: ${name}. Click for the next one.`} aria-label={`Theme: ${name}. Change theme.`}>
      <Icon name="palette" />
    </button>
  );
}

const Brand = () => (
  <Link to="/" className="brand" aria-label="SafeTrip home"><Logo /><span>SafeTrip</span></Link>
);

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const online = useOnline();
  const { list } = useWishlist();
  const [open, setOpen] = useState(false); // mobile drawer
  const [palette, setPalette] = useState(false);
  const [mini, setMini] = useState(() => {
    try { return localStorage.getItem("safetrip_rail") === "mini"; } catch { return false; }
  });

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    try { localStorage.setItem("safetrip_rail", mini ? "mini" : "full"); } catch { /* private mode */ }
  }, [mini]);
  useEffect(() => {
    if (!user) return undefined;
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [user]);

  const offline = !online && <div className="offline-banner no-print" role="status">You are offline. Saved trip summaries still open; other changes will need a connection.</div>;

  if (!user) {
    return (
      <div className="shell shell-public">
        <header className="topnav no-print">
          <Brand />
          <div className="row">
            <ThemeButton />
            <Link to="/login" className="btn btn-ghost btn-small">Log in</Link>
            <Link to="/register" className="btn btn-small">Get started</Link>
          </div>
        </header>
        {offline}
        <main id="main" className="page">{children}</main>
      </div>
    );
  }

  return (
    <div className={`shell ${mini ? "rail-mini" : ""}`}>
      <aside className={`sidebar no-print ${open ? "open" : ""}`}>
        <Brand />
        <Link to="/trips/new" className="btn new-trip" title="New trip"><Icon name="plus" /><span>New trip</span></Link>
        <nav aria-label="Main">
          {NAV.map(([group, items]) => (
            <div className="nav-group" key={group}>
              <p>{group}</p>
              {items.map(([to, label, icon]) => (
                <NavLink key={to} to={to} end={to === "/" || to === "/trips"} title={label} className="nav-item">
                  <Icon name={icon} /><span>{label}</span>
                  {to === "/saved" && list.length > 0 && <em className="count">{list.length}</em>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <NavLink to="/help" className="nav-item" title="Help"><Icon name="shield" /><span>Help</span></NavLink>
          <NavLink to="/settings" className="nav-item" title="Settings"><Icon name="settings" /><span>Settings</span></NavLink>
          <button type="button" className="nav-item" title="Collapse menu" onClick={() => setMini((v) => !v)}><Icon name="panel" /><span>Collapse menu</span></button>
          <p className="app-version small muted">Version {__APP_VERSION__}</p>
          <div className="side-user">
            <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
            <span className="side-name"><b>{user.name}</b><small>{user.email}</small></span>
            <button type="button" className="icon-btn" aria-label="Log out" title="Log out" onClick={() => { logout(); navigate("/"); }}><Icon name="logout" /></button>
          </div>
        </div>
      </aside>
      {open && <button type="button" className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}

      <div className={`stage ${pathname === "/map" ? "stage-full" : ""}`}>
        <header className="topbar no-print">
          <button type="button" className="icon-btn only-mobile" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" /></button>
          {pathname !== "/" && (
            // key is "default" when the page was opened directly, so there is no in-app page to go back to.
            <button type="button" className="icon-btn" aria-label="Back" title="Back" onClick={() => (key === "default" ? navigate("/") : navigate(-1))}><Icon name="back" /></button>
          )}
          <button type="button" className="search-trigger" onClick={() => setPalette(true)}>
            <Icon name="search" size={18} /><span>Search pages, trips or a destination</span><kbd>Ctrl K</kbd>
          </button>
          <ThemeButton />
        </header>
        {offline}
        <main id="main" className="page">{children}</main>
      </div>

      <nav className="dock no-print" aria-label="Main (mobile)">
        {DOCK.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === "/" || to === "/trips"}><Icon name={icon} />{label}</NavLink>
        ))}
        <button type="button" onClick={() => setOpen(true)}><Icon name="menu" />More</button>
      </nav>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
