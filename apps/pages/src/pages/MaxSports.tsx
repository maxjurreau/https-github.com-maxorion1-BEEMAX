import { Link } from "react-router-dom";
import MaxSim from "./MaxSim";

export default function MaxSports() {
  return (
    <section aria-label="MAX-SPORTS workspace">
      <Link to="/portal/bemax">← BEEMAX Console</Link>
      <div className="page-heading">
        <div>
          <div className="eyebrow">DOMAIN WORKSPACE</div>
          <h1>MAX-SPORTS<span className="title-dot">.</span></h1>
          <p>Explore recorded sports scenarios by game ID.</p>
        </div>
      </div>
      <MaxSim embedded />
    </section>
  );
}
