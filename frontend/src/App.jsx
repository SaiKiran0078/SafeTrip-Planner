import { lazy, Suspense, useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import Shell from "./components/Shell.jsx";
import { CardSkeleton, EmptyState } from "./components/Ui.jsx";
import Landing from "./pages/Landing.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";

const Trips = lazy(() => import("./pages/Trips.jsx"));
const NewTrip = lazy(() => import("./pages/NewTrip.jsx"));
const TripDetail = lazy(() => import("./pages/TripDetail.jsx"));
const TripPrint = lazy(() => import("./pages/TripPrint.jsx"));
const PlanTrip = lazy(() => import("./pages/PlanTrip.jsx"));
const Explore = lazy(() => import("./pages/Explore.jsx"));
const CalendarPage = lazy(() => import("./pages/CalendarPage.jsx"));
const Saved = lazy(() => import("./pages/Saved.jsx"));
const MapPage = lazy(() => import("./pages/MapPage.jsx"));
const Help = lazy(() => import("./pages/Help.jsx"));
const Privacy = lazy(() => import("./pages/Privacy.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));

const TITLES = { "/": "Home", "/trips": "My trips", "/calendar": "Calendar", "/saved": "Wishlist", "/settings": "Settings", "/map": "Map and directions", "/explore": "Explore", "/plan": "Trip builder", "/help": "Help", "/privacy": "Privacy", "/login": "Log in", "/register": "Sign up" };
const PRIVATE = [["/trips", Trips], ["/trips/new", NewTrip], ["/trips/:id", TripDetail], ["/trips/:id/print", TripPrint], ["/plan", PlanTrip], ["/explore", Explore], ["/calendar", CalendarPage], ["/saved", Saved], ["/reach", ReachRedirect], ["/map", MapPage], ["/settings", Settings]];

/** Old "How to reach" links open the directions view of the map. */
function ReachRedirect() {
  const { search, state } = useLocation();
  const old = new URLSearchParams(search);
  const next = new URLSearchParams({ mode: "route" });
  if (old.get("lat")) { next.set("to", old.get("to") || "Destination"); next.set("tlat", old.get("lat")); next.set("tlng", old.get("lng")); }
  return <Navigate to={`/map?${next}`} replace state={state} />;
}

function Protected({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <CardSkeleton />;
  return user ? children : <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
}

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${TITLES[pathname] || "Trip"} | SafeTrip`;
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Shell>
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<CardSkeleton />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/help" element={<Help />} />
              <Route path="/privacy" element={<Privacy />} />
              {PRIVATE.map(([path, Page]) => <Route key={path} path={path} element={<Protected><Page /></Protected>} />)}
              <Route path="*" element={<EmptyState icon="pin" title="This page is off the map" action={<Link className="btn" to="/">Back to home</Link>}>The link may be old or mistyped.</EmptyState>} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </Shell>
    </>
  );
}
