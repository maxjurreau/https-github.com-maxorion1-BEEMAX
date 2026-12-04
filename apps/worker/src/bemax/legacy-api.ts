import { staffIdentity } from "../access.js";
import type { Env } from "../types.js";
import { OpportunityService } from "./opportunities/index.js";
import { PortfolioService } from "./portfolio/index.js";
import { RecommendationService } from "./recommendations/index.js";
import { RiskService } from "./risks/index.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Read-only compatibility routes for the existing BEEMAX dashboard. */
export async function bemaxApi(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const paths = ["/api/bemax/summary", "/api/bemax/risk", "/api/bemax/opportunities", "/api/bemax/portfolio", "/api/bemax/recommendations"];
  if (!paths.includes(path)) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
  try {
    const risk = new RiskService(env);
    const opportunity = new OpportunityService(env);
    const portfolio = new PortfolioService(env);
    const recommendation = new RecommendationService(env);
    const sampledAt = new Date().toISOString();
    if (path === "/api/bemax/summary") {
      const [snapshot, risks, opportunities, recommendations] = await Promise.all([
        portfolio.getSnapshot(), risk.getRisks(), opportunity.getOpportunities(), recommendation.getRecommendations(),
      ]);
      return json({ schemaVersion: 1, actorId: identity.id, role: identity.role, generatedAt: sampledAt,
        portfolio: snapshot, openRisks: risks, openOpportunities: opportunities, recommendedActions: recommendations });
    }
    if (path === "/api/bemax/risk") {
      const risks = await risk.getRisks();
      return json({ schemaVersion: 1, risks, count: risks.length, sampledAt });
    }
    if (path === "/api/bemax/opportunities") {
      const opportunities = await opportunity.getOpportunities();
      return json({ schemaVersion: 1, opportunities, count: opportunities.length, sampledAt });
    }
    if (path === "/api/bemax/portfolio") return json({ schemaVersion: 1, portfolio: await portfolio.getSnapshot(), sampledAt });
    return json({ schemaVersion: 1, recommendations: await recommendation.getRecommendations(), sampledAt });
  } catch { return json({ error: "BEMAX data is unavailable" }, 503); }
}
