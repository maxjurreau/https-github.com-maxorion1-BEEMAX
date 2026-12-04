import type { Env } from "../types.js";
import { staffIdentity } from "../access.js";
import { providers as listProviders } from "../providers.js";
import { BriefService } from "./briefs/index.js";
import { RiskService } from "./risks/index.js";
import { OpportunityService } from "./opportunities/index.js";
import { PortfolioService } from "./portfolio/index.js";
import { RecommendationService } from "./recommendations/index.js";

/** Read-only compatibility routes backed by the current Portal data. */
export async function bemaxApi(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/bemax")) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return Response.json({ error: "Staff sign-in required" }, { status: 401 });
  if (request.method !== "GET") return null;
  try {
    if (path === "/api/bemax/summary") {
      const [portfolio, risks, opportunities, recommendations, providers, approvals] = await Promise.all([
        new PortfolioService(env).getSnapshot(), new RiskService(env).getRisks(), new OpportunityService(env).getOpportunities(),
        new RecommendationService(env).getRecommendations(), listProviders(env),
        env.DB.prepare("SELECT id,product_id AS productId,action,status FROM approvals WHERE status='pending' ORDER BY created_at DESC LIMIT 100").all(),
      ]);
      return Response.json({ schemaVersion: 1, actorId: identity.id, role: identity.role, generatedAt: new Date().toISOString(),
        status: "available", portfolio, openRisks: risks, openOpportunities: opportunities, recommendedActions: recommendations,
        risks, opportunities, approvals: approvals.results, providerHealth: providers.map(({ id, status, healthStatus }) => ({ id, status, healthStatus })), simulationActivity: null });
    }
    if (path === "/api/bemax/daily-brief") return Response.json({ schemaVersion: 1, brief: await new BriefService(env).getDailyBrief() });
    if (path === "/api/bemax/risk") { const risks = await new RiskService(env).getRisks(); return Response.json({ schemaVersion: 1, risks, count: risks.length, sampledAt: new Date().toISOString() }); }
    if (path === "/api/bemax/opportunities") { const opportunities = await new OpportunityService(env).getOpportunities(); return Response.json({ schemaVersion: 1, opportunities, count: opportunities.length, sampledAt: new Date().toISOString() }); }
    if (path === "/api/bemax/portfolio") return Response.json({ schemaVersion: 1, portfolio: await new PortfolioService(env).getSnapshot(), sampledAt: new Date().toISOString() });
    if (path === "/api/bemax/recommendations") return Response.json({ schemaVersion: 1, recommendations: await new RecommendationService(env).getRecommendations(), sampledAt: new Date().toISOString() });
    return null;
  } catch { return Response.json({ error: "BEMAX data is unavailable" }, { status: 503 }); }
}
