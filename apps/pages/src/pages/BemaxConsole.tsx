import { Link, useNavigate } from "react-router-dom";
import { BemaxOperations } from "../components/bemax/BemaxOperations";
import { BemaxHud } from "../components/bemax/BemaxHud";
import { useGovernor } from "../layouts/GovernorLayout";
import { rolePolicy } from "../security/RolePolicy";

export default function BemaxConsole() {
  const navigate = useNavigate();
  const policy = rolePolicy(useGovernor().role);
  return (
    <section className="page-shell bemax-console">
      <div className="page-heading">
        <div><div className="eyebrow">PORTAL-OS1 · COMMAND SURFACE</div><h1>BEEMAX Console<span className="title-dot">.</span></h1><p>Prompt-driven access to Portal workspaces and BEEMAX reasoning.</p></div>
        <button type="button" onClick={() => navigate("/hud")}>Open Spatial HUD</button>
      </div>
      <section className="bemax-mission" aria-label="Mission">
        <strong>Mission</strong>
        <span>Coordinate the MAX ecosystem through evidence and governed decisions.</span>
      </section>
      <nav className="bemax-domain-rail" aria-label="BEEMAX workspaces">
        <Link to="/portal/domains/max-sports">MAX-SPORTS <span>Recorded scenarios</span></Link>
        <Link to="/portal/divisions/max-games">MAX-GAMES <span>Division centre</span></Link>
        <Link to="/beemax/modules">Modules <span>Explore catalog</span></Link>
        <Link to="/beemax/universe">Universe-MAX <span>Workspace</span></Link>
        {policy.canUseArchitect && <Link to="/beemax/architect">Architect <span>Kernel visibility</span></Link>}
        <Link to="/runtime">Runtime <span>Stored process states</span></Link>
      </nav>
      <div className="bemax-workspace"><BemaxHud /><BemaxOperations /></div>
    </section>
  );
}
