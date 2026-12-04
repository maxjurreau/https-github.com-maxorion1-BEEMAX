export interface UserRequest {
  conversationId: string;
  message: string;
}

export interface BemaxResponse {
  response: string;
  memoriesUsed: string[];
  /** Mean confidence attached to cited evidence; zero when no evidence was retrieved. */
  confidence: number;
  /** Newly extracted candidate IDs. Candidates are not persisted by this runtime alone. */
  memoriesCreated?: string[];
  webSources?: import("../web/search.js").WebSource[];
}
