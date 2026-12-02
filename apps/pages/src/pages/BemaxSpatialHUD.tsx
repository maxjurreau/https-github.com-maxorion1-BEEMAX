import { SpatialHUDPage } from "./SpatialHUDPage";
import { BemaxHud } from "../components/bemax/BemaxHud";

export function BemaxSpatialHUD() {
  return (
    <>
      <SpatialHUDPage />
      <aside className="bemax-spatial-panel" aria-label="BEEMAX command panel">
        <BemaxHud />
      </aside>
    </>
  );
}
