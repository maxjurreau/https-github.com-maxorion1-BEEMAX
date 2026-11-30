import { useNavigate } from "react-router-dom";
import { BemaxHud } from "../components/bemax/BemaxHud";

export default function BemaxConsole() {
  const navigate = useNavigate();
  return (
    <section className="page-shell bemax-console bemax-console--primary">
      <div className="page-heading">
        <div>
          <div className="eyebrow">BEEMAX · PRIMARY HUD</div>
          <h1>BEEMAX<span className="title-dot">.</span></h1>
          <p>Command, discover, reason, and navigate the Portal through one interface.</p>
        </div>
        <button type="button" onClick={() => navigate("/portal/spatial-hud")}>Open Spatial View</button>
      </div>
      <BemaxHud />
    </section>
  );
}
