import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { chatBemax, createConversation, getConversationMessages, searchMemory, type BemaxMemory, type WebSource } from "../../api/bemax";
import { parseIntent } from "../../bemax/routing/intent-parser";
import { routePortalIntent } from "../../bemax/routing/portal-router";
import { researchWorkflowCommand } from "../../bemax/routing/research-command";
import { createResearchWorkflow } from "../../api/workflows";
import type { ApiError } from "../../api/client";
import { SportsGameForm } from "./SportsGameForm";
import { useGovernor } from "../../layouts/GovernorLayout";
import { BemaxMemoryPanel } from "./BemaxMemoryPanel";
import { BemaxPromptInput } from "./BemaxPromptInput";
import { BemaxResponsePanel } from "./BemaxResponsePanel";
import { BemaxToolPanel, type BemaxToolStatus } from "./BemaxToolPanel";

interface ChatMessage { role: "user" | "assistant"; content: string; }

export function BemaxHud() {
  const navigate = useNavigate();
  const { role } = useGovernor();
  const [sportsForm, setSportsForm] = useState(false);
  const [conversationId, setConversationId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [response, setResponse] = useState("");
  const [confidence, setConfidence] = useState<number>();
  const [loading, setLoading] = useState(false);
  const [webSearch, setWebSearch] = useState(false);
  const [webSources, setWebSources] = useState<WebSource[]>();
  const [error, setError] = useState("");
  const [memories, setMemories] = useState<BemaxMemory[]>([]);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState("");
  const [activeTools, setActiveTools] = useState<BemaxToolStatus>("idle");
  const [lastPrompt, setLastPrompt] = useState("");
  const [pendingResearch, setPendingResearch] = useState<string | null>(null);
  const [createdWorkflowId, setCreatedWorkflowId] = useState("");
  const [actionError, setActionError] = useState(false);
  const creation = useRef<Promise<{ id: string }> | null>(null);
  const workflowInFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;
    creation.current ??= createConversation();
    creation.current.then(async ({ id }) => {
      if (cancelled) return;
      setConversationId(id);
      const history = await getConversationMessages(id);
      if (!cancelled) {
        setMessages(history.flatMap((message): ChatMessage[] =>
          message.role === "user" || message.role === "assistant"
            ? [{ role: message.role, content: message.content }]
            : []
        ));
      }
    }).catch((cause: unknown) => {
      if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to start a BEEMAX conversation.");
    });
    return () => { cancelled = true; };
  }, []);

  const handlePrompt = useCallback(async (prompt: string) => {
    setError(""); setResponse(""); setConfidence(undefined); setWebSources(undefined); setLastPrompt(prompt);
    setPendingResearch(null); setCreatedWorkflowId(""); setActionError(false);
    const research = researchWorkflowCommand(prompt);
    if (research !== null) {
      setMemories([]); setMemoryError("");
      if (role !== "Governor") { setError("Governor permission required to create a workflow."); setActionError(true); return; }
      if (research.length > 160) { setError("Workflow requests must be 160 characters or fewer."); setActionError(true); return; }
      setMessages((previous) => [...previous, { role: "user", content: prompt }]);
      setPendingResearch(research);
      setActiveTools("idle");
      return;
    }
    const intent = parseIntent(prompt);
    if (intent.type === "tool" && intent.target === "max-sports") {
      if (role === "Governor") setSportsForm(true);
      else setError("Governor permission required to create a sports game.");
      return;
    }
    if (intent.type === "navigate" || intent.type === "simulate") {
      const target = intent.type === "simulate" ? "max-sim" : intent.target;
      if (!target) {
        setError("BEEMAX could not determine a valid Portal destination.");
        return;
      }
      setMessages((previous) => [...previous, { role: "user", content: prompt }, { role: "assistant", content: `Opening ${target === "max-sim" ? "MAX-SIM scenarios" : target}.` }]);
      routePortalIntent(target, navigate);
      return;
    }
    if (!conversationId) { setError("BEEMAX is still creating your secure conversation. Please try again in a moment."); return; }

    setLoading(true); setMemoryLoading(true); setMemoryError(""); setActiveTools("running");
    setMessages((previous) => [...previous, { role: "user", content: prompt }]);
    const memoryRequest = searchMemory(prompt).then((items) => { setMemories(items); }).catch((cause: unknown) => {
      setMemoryError(cause instanceof Error ? cause.message : "Memory retrieval failed.");
    }).finally(() => setMemoryLoading(false));
    try {
      const result = await chatBemax(conversationId, prompt, webSearch);
      setResponse(result.response || "No response was returned.");
      setConfidence(result.confidence);
      setWebSources(result.webSources);
      setActiveTools("completed");
      setMessages((previous) => [...previous, { role: "assistant", content: result.response || "No response was returned." }]);
      await memoryRequest;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "BEEMAX could not complete the request.");
      setActiveTools("failed");
    } finally { setLoading(false); }
  }, [conversationId, navigate, role, webSearch]);

  const confirmResearch = useCallback(async () => {
    if (!pendingResearch || workflowInFlight.current || role !== "Governor") return;
    workflowInFlight.current = true;
    const name = pendingResearch;
    setPendingResearch(null); setLoading(true); setActiveTools("running"); setError("");
    try {
      const workflow = await createResearchWorkflow(name);
      const message = `Queued research workflow “${workflow.name}”. No ICV is assigned and execution has not started.`;
      setResponse(message); setCreatedWorkflowId(workflow.workflowId); setActiveTools("completed");
      setMessages((previous) => [...previous, { role: "assistant", content: message }]);
    } catch (cause) {
      const status = cause instanceof Error ? (cause as ApiError).status : undefined;
      const reason = cause instanceof Error ? cause.message : "Unable to create workflow.";
      setError(status === undefined || status >= 500 ? `${reason} Check Mission Control before trying again; the outcome may be unknown.` : reason);
      setActionError(true); setActiveTools("failed");
    } finally { workflowInFlight.current = false; setLoading(false); }
  }, [pendingResearch, role]);

  const retryLast = useCallback(() => { if (lastPrompt && !loading) void handlePrompt(lastPrompt); }, [handlePrompt, lastPrompt, loading]);

  return (
    <section className="bemax-hud" aria-label="BEEMAX command surface">
      <header className="bemax-hud__heading"><div><span className="bemax-hud__eyebrow">PORTAL COMMAND SURFACE</span><h2>BEEMAX</h2></div>
        <span className={`bemax-hud__connection ${conversationId ? "is-ready" : ""}`} aria-live="polite">{conversationId ? "SESSION READY" : "CONNECTING"}</span>
      </header>
      <BemaxPromptInput onSubmit={handlePrompt} loading={loading} />
      <label className="bemax-web-option"><input type="checkbox" checked={webSearch} disabled={loading} onChange={(event) => setWebSearch(event.target.checked)} /> Search the web for answers (sends your question to the search service)</label>
      {pendingResearch && <section className="panel" aria-label="Confirm research workflow"><h3>Confirm research workflow</h3>
        <p>{pendingResearch}</p><p>The workflow will be queued for supervision.</p>
        <button type="button" disabled={loading} onClick={() => void confirmResearch()}>Create workflow</button>{" "}
        <button type="button" disabled={loading} onClick={() => setPendingResearch(null)}>Cancel</button></section>}
      {createdWorkflowId && <p><Link to={`/mission-control/history/${encodeURIComponent(createdWorkflowId)}`}>View workflow in Mission Control</Link></p>}
      {sportsForm && role === "Governor" && <SportsGameForm onClose={() => setSportsForm(false)} />}
      <div className="bemax-hud__messages" role="log" aria-live="polite" aria-relevant="additions">
        {messages.length === 0 && <p className="bemax-hud__empty">Ask BEEMAX to open a Portal workspace or answer a question.</p>}
        {messages.map((message, index) => <article className={`bemax-hud__message is-${message.role}`} key={`${index}-${message.role}`}><span>{message.role === "user" ? "YOU" : "BEEMAX"}</span><p>{message.content}</p></article>)}
      </div>
      <BemaxResponsePanel response={response} confidence={confidence} evidence={memories} webSources={webSources} loading={loading} error={error} onRetry={actionError ? undefined : retryLast} />
      <div className="bemax-hud__support-panels"><BemaxMemoryPanel memories={memories} loading={memoryLoading} error={memoryError} /><BemaxToolPanel onStatus={setActiveTools} /></div>
      <p className="bemax-hud__tool-status" aria-live="polite">Tool activity: {activeTools}</p>
      <footer className="bemax-hud__footer">Navigation opens Portal pages. MAX-SIM loads a recorded scenario and does not start a new simulation.</footer>
    </section>
  );
}

