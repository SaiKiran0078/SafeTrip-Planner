import { PageHead } from "../components/Ui.jsx";

export default function Privacy() {
  return (
    <div className="stack-lg narrow prose">
      <PageHead title="Privacy">What SafeTrip stores and which outside services it uses.</PageHead>
      <section className="card">
        <h2>Stored on this server</h2>
        <ul>
          <li>Your name, email and a scrambled (hashed) copy of your password.</li>
          <li>Trips you create or join: plans, expenses, packing lists, bookings, notes and uploaded files. Members of a trip can see its contents.</li>
          <li>Ordinary server logs, which can include searched text and map coordinates.</li>
        </ul>
      </section>
      <section className="card">
        <h2>Stored in your browser</h2>
        <p>Your login, appearance and planning choices, wishlist, and copies of trip summaries for offline reading. Logging out removes the offline copies.</p>
      </section>
      <section className="card">
        <h2>Outside services</h2>
        <ul>
          <li>Map images: OpenStreetMap (or CARTO), OpenTopoMap for terrain and Esri for satellite. Your browser loads them directly, so they receive your network address and the area shown.</li>
          <li>Search, nearby places and roads: Photon, Overpass and OSRM receive the text or coordinates being looked up. If the server cannot get a route, your browser asks OSRM itself.</li>
          <li>Weather and guides: Open-Meteo, Wikipedia and Wikivoyage.</li>
          <li>Fonts: Google Fonts. Links you open in Google Maps follow Google's policy.</li>
        </ul>
        <p>Your live location is used only while you have allowed it, to centre maps, rank searches and draw routes. It is saved only if you save it as part of a trip.</p>
      </section>
      <section className="card">
        <h2>Your choices</h2>
        <p>You can turn location off in your browser, change your password, or delete your account in Settings.</p>
      </section>
    </div>
  );
}
