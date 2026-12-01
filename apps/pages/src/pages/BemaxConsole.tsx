import { useNavigate } from "react-router-dom";
import { BemaxHud } from "../components/bemax/BemaxHud";

export default function BemaxConsole() {
  const navigate = useNavigate();
  return (
    <section className="page-shell bemax-console">
      <div className="page-heading">
        <div><div className="eyebrow">PORTAL-OS1 · COMMAND SURFACE</div><h1>BEEMAX Console<span className="title-dot">.</span></h1><p>Prompt-driven access to Portal workspaces and BEEMAX reasoning.</p></div>
        <button type="button" onClick={() => navigate("/hud")}>Open Spatial HUD</button>
      </div>
      <BemaxHud />
    </section>
  );
}
