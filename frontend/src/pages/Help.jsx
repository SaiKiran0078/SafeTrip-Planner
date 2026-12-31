import { Link } from "react-router-dom";
import { PageHead } from "../components/Ui.jsx";

const QUESTIONS = [
  ["Why can't SafeTrip find my location?", "Allow location for this site in your browser's address bar, then press the target button on the map. Browsers only share location on localhost or on an https:// address. Desktop computers locate you from the network, so the point can be some kilometres out; type your start instead."],
  ["A place is missing or wrong on the map.", "Places come from OpenStreetMap, which volunteers edit. Try another spelling or a nearby town. You can add or correct the place at openstreetmap.org, and it appears here once their data updates."],
  ["How accurate are the travel costs and times?", "They are estimates for comparing options, not fares or live traffic. Check the operator for tickets and timings."],
  ["The route is a straight line.", "No road service answered at that moment. Press “Try again” in the Directions view of the map."],
  ["How do I plan with friends?", "Open a trip and share its invite code, or add a member by the email they signed up with."],
  ["Does it work without internet?", "Trip summaries you have already opened can be read offline. Maps, search and changes need a connection."],
  ["I forgot my password.", "There is no email reset yet. Ask the person who runs this SafeTrip server for help."],
  ["Keyboard shortcuts", "Press Ctrl K (or /) to search pages, trips and destinations."],
];

export default function Help() {
  return (
    <div className="stack-lg narrow">
      <PageHead title="Help">Quick answers about maps, routes and trips.</PageHead>
      <div className="stack faq">{QUESTIONS.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      <p className="small muted">In an emergency, call your local emergency number (112 in India). <Link to="/privacy">Privacy</Link></p>
    </div>
  );
}
