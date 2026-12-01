import { useState } from "react";

interface Props { onSubmit(prompt: string): void; loading: boolean; }
export function BemaxPromptInput({ onSubmit, loading }: Props) {
  const [prompt, setPrompt] = useState("");
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const value = prompt.trim();
    if (!value || loading) return;
    onSubmit(value); setPrompt("");
  }
  return <form className="bemax-prompt" onSubmit={submit}>
    <label className="bemax-prompt__label" htmlFor="bemax-prompt-input">Prompt</label>
    <div className="bemax-prompt__row"><input id="bemax-prompt-input" value={prompt} maxLength={20000} onChange={(event) => setPrompt(event.target.value)} placeholder="Ask BEEMAX…" disabled={loading} />
      <button type="submit" disabled={loading || !prompt.trim()}>{loading ? "Processing…" : "Send"}</button></div>
  </form>;
}
