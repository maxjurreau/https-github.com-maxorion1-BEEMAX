import { api, apiWithRetry } from "./client";

export interface BemaxConversation { id: string; title: string; createdAt: string; updatedAt: string; }
export interface BemaxConversationMessage { id: string; conversationId: string; role: "system" | "user" | "assistant"; content: string; createdAt: string; }
export interface WebSource { id: string; title: string; url: string; snippet: string; pageStatus?: "read" | "unavailable" | "not_attempted"; pageText?: string; truncated?: boolean; }
export interface BemaxChatResponse { response: string; memoriesUsed: string[]; confidence: number; memoriesCreated?: string[]; webSources?: WebSource[]; }
export interface BemaxMemory { id: string; label: string; content: string; confidence: number; type: string; }
export interface BemaxToolResult { success: boolean; output: unknown; }

export function createConversation(title = "BEEMAX HUD Session") {
  // Creation is not retried automatically: a timed-out POST may already have created a conversation.
  return api<BemaxConversation>("/api/bemax/conversations", { method: "POST", body: JSON.stringify({ title }) });
}
export function getConversationMessages(conversationId: string) {
  return apiWithRetry<BemaxConversationMessage[]>(`/api/bemax/conversations/${encodeURIComponent(conversationId)}/messages`);
}
export function chatBemax(conversationId: string, message: string, webSearch = false, readUrl = "") {
  // Chat POSTs are deliberately not retried until the server supports idempotency keys.
  return api<BemaxChatResponse>("/api/bemax/chat", { method: "POST", body: JSON.stringify({ conversationId, message, ...(webSearch ? { webSearch: true } : {}), ...(readUrl ? { readUrl } : {}) }) });
}
export function searchMemory(query: string) {
  return apiWithRetry<BemaxMemory[]>(`/api/bemax/memory?q=${encodeURIComponent(query)}`);
}
export function executeTool(toolId: "max-sim.latest", input: { gameId: string }) {
  return api<BemaxToolResult>("/api/bemax/tools/execute", { method: "POST", body: JSON.stringify({ toolId, input }) });
}
