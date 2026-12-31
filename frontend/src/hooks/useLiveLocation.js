import { useCallback, useEffect, useState } from "react";

const PROBLEMS = {
  1: "Location is blocked. Allow it from the icon in the address bar, or type your starting point.",
  2: "Your location is not available right now. Type your starting point instead.",
  3: "Finding your location took too long. Try the location button again.",
};

/** Follows the device position while the page is open. `me` is {lat, lng, accuracy} or null. */
export function useLiveLocation() {
  const [me, setMe] = useState(null);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!navigator.geolocation) {
      setProblem("This browser cannot share your location.");
      return undefined;
    }
    setProblem("");
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setProblem("");
        // Ignore jitter of a few metres so the map is not redrawn constantly.
        setMe((old) => (old && Math.abs(old.lat - coords.latitude) < 0.0002 && Math.abs(old.lng - coords.longitude) < 0.0002 ? old : { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }));
      },
      (err) => setProblem(PROBLEMS[err.code] || PROBLEMS[2]),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { me, problem, retry };
}
