import Institute from "./pages/Institute";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link, Navigate, Outlet } from "react-router-dom";
import { GovernorLayout, useGovernor } from "./layouts/GovernorLayout";
import { MainLayout } from "./layouts/MainLayout";
import PortalDashboard from "./pages/PortalDashboard";
import MissionControlPage from "./pages/mission-control/MissionControlPage";
import HistoricalWorkflowDetailView from "./pages/mission-control/HistoricalWorkflowDetailView";
import SecurityDashboard from "./pages/mission-control/SecurityDashboard";
import Portfolio from "./pages/Portfolio";
import Pipeline from "./pages/Pipeline";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import Approvals from "./pages/Approvals";
import Analytics from "./pages/Analytics";
import Runtime from "./pages/Runtime";
import Orchestration from "./pages/Orchestration";
import Departments from "./pages/Departments";
import Forecasting from "./pages/Forecasting";
import Governance from "./pages/Governance";
import Settings from "./pages/Settings";
import Publishing from "./pages/Publishing";
import Revenue from "./pages/Revenue";
import Recommendations from "./pages/Recommendations";
import Ecosystem from "./pages/Ecosystem";
import DivisionCentre from "./pages/DivisionCentre";
import Intelligence from "./pages/Intelligence";
import ProductTwin from "./pages/ProductTwin";
import TwinGraph from "./pages/TwinGraph";
import ExecutionWorkers from "./pages/ExecutionWorkers";
import MarketplaceOperations from "./pages/MarketplaceOperations";
import GovernorHome from "./pages/GovernorHome";
import BEEMAXHome from "./pages/BEEMAXHome";
import Modules from "./pages/Modules";
import Architect from "./pages/Architect";
import UniverseMax from "./pages/UniverseMax";
import { resolveHome, rolePolicy } from "./security/RolePolicy";
import { BemaxSpatialHUD } from "./pages/BemaxSpatialHUD";
import MaxSim from "./pages/MaxSim";
import MaxSports from "./pages/MaxSports";
import "./style.css";
import "./hud.css";
import "./bemax-console.css";
import "./telemetry.css";

function RoleHome() {
  return <Navigate replace to={resolveHome(useGovernor().role)} />;
}
function GovernorOnly({ children }: { children: React.ReactNode }) {
  return useGovernor().role === "Governor" ? children : <section className="panel"><h1>Governor access required</h1><Link to="/">Return to dashboard</Link></section>;
}
function ArchitectOnly({ children }: { children: React.ReactNode }) {
  return rolePolicy(useGovernor().role).canUseArchitect ? children : <section className="panel"><h1>Governor or Architect access required</h1><Link to="/">Return to dashboard</Link></section>;
}
function AuthenticatedPortal() {
  return <GovernorLayout><a href="#main-content" className="skip-link">Skip to content</a><Outlet /></GovernorLayout>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><BrowserRouter><Routes>
    <Route element={<AuthenticatedPortal />}>
      <Route path="hud" element={<BemaxSpatialHUD />} />
      <Route element={<MainLayout />}>
        <Route index element={<RoleHome />} />
        <Route path="assistant" element={<Navigate to="/portal/bemax" replace />} />
        <Route path="domains" element={<Navigate to="/portal/ecosystem" replace />} />
        <Route path="architect" element={<Navigate to="/beemax/architect" replace />} />
        <Route path="mission-control" element={<Navigate to="/portal/mission-control" replace />} />
        <Route path="mission-control/history/:workflowId" element={<GovernorOnly><HistoricalWorkflowDetailView /></GovernorOnly>} />
        <Route path="governor" element={<Navigate to="/portal/mission-control" replace />} />
        <Route path="governor/security" element={<GovernorOnly><SecurityDashboard /></GovernorOnly>} />
        <Route path="portal/dashboard" element={<PortalDashboard />} />
        <Route path="portal/mission-control" element={<GovernorOnly><MissionControlPage /></GovernorOnly>} />
        <Route path="portal/bemax" element={<BEEMAXHome />} />
        <Route path="portal/products" element={<Products />} />
        <Route path="portal/products/:id" element={<ProductDetail />} />
        <Route path="portal/pipeline" element={<Pipeline />} />
        <Route path="portal/analytics" element={<Analytics />} />
        <Route path="portal/revenue" element={<Revenue />} />
        <Route path="portal/recommendations" element={<Recommendations />} />
        <Route path="portal" element={<Ecosystem />} />
        <Route path="portal/ecosystem" element={<Ecosystem />} />
        <Route path="portal/governor" element={<GovernorOnly><GovernorHome /></GovernorOnly>} />
        <Route path="portal/divisions/:id" element={<DivisionCentre />} />
        <Route path="portal/institute" element={<Institute />} />
        <Route path="portal/intelligence" element={<Intelligence />} />
        <Route path="portal/products/:id/twin" element={<ProductTwin />} />
        <Route path="portal/twin" element={<TwinGraph />} />
        <Route path="portal/workers" element={<ExecutionWorkers />} />
        <Route path="portal/marketplace" element={<MarketplaceOperations />} />
        <Route path="portal/factory" element={<Orchestration />} />
        <Route path="portal/portfolio" element={<Portfolio />} />
        <Route path="portal/publishing" element={<Publishing />} />
        <Route path="portal/departments" element={<Departments />} />
        <Route path="portal/approvals" element={<Approvals />} />
        <Route path="portal/forecasting" element={<Forecasting />} />
        <Route path="portal/max-sim" element={<MaxSim />} />
        <Route path="portal/domains/max-sports" element={<MaxSports />} />
        <Route path="dashboard" element={<PortalDashboard />} />
        <Route path="bemax" element={<BEEMAXHome />} />
        <Route path="beemax" element={<BEEMAXHome />} />
        <Route path="beemax/modules" element={<Modules />} />
        <Route path="beemax/architect" element={<ArchitectOnly><Architect /></ArchitectOnly>} />
        <Route path="beemax/universe" element={<UniverseMax />} />
        <Route path="portfolio" element={<Portfolio />} />
        <Route path="pipeline" element={<Pipeline />} />
        <Route path="products" element={<Products />} />
        <Route path="products/:id" element={<ProductDetail />} />
        <Route path="approvals" element={<Approvals />} />
        <Route path="runtime" element={<Runtime />} />
        <Route path="orchestration" element={<Orchestration />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="departments" element={<Departments />} />
        <Route path="forecasting" element={<Forecasting />} />
        <Route path="governance" element={<GovernorOnly><Governance /></GovernorOnly>} />
        <Route path="publishing" element={<Publishing />} />
        <Route path="revenue" element={<Revenue />} />
        <Route path="recommendations" element={<Recommendations />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<><h1>Page not found</h1><Link to="/">Return to dashboard</Link></>} />
      </Route>
    </Route>
  </Routes></BrowserRouter></StrictMode>,
);
