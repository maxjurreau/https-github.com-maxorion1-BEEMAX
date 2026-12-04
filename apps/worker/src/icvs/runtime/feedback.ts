import type { ICV, ICVFeedback } from "./types.js";
import type { ICVExecutionResult } from "./types.js";

function bounded(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${label} must be between 0 and 1`);
  return value;
}

export function applyICVFeedback(icv: ICV, feedback: ICVFeedback): ICV {
  if (feedback.icvId !== icv.id) throw new Error("Feedback ICV ID does not match the target ICV");
  const effectiveness = bounded(feedback.effectiveness, "Effectiveness");
  const confidence = bounded(feedback.confidence ?? effectiveness, "Confidence");
  const observedAt = feedback.observedAt ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(observedAt))) throw new Error("Feedback timestamp must be valid");
  return { ...icv,
    effectiveness: Number(((icv.effectiveness * 4 + effectiveness) / 5).toFixed(4)),
    confidence: Number(((icv.confidence * 4 + confidence) / 5).toFixed(4)),
    memoryIds: [...new Set([...icv.memoryIds, ...(feedback.memoryIds ?? [])])],
    updatedAt: observedAt };
}

export function executionFeedback(result: ICVExecutionResult): ICVFeedback {
  return { icvId: result.icvId, effectiveness: result.success ? 1 : 0, confidence: result.confidence, observedAt: new Date().toISOString() };
}

export function feedbackDeltas(icv: ICV, feedback: ICVFeedback): Pick<ICV, "confidence" | "effectiveness"> {
  const updated = applyICVFeedback(icv, feedback);
  return { confidence: Number((updated.confidence - icv.confidence).toFixed(4)), effectiveness: Number((updated.effectiveness - icv.effectiveness).toFixed(4)) };
}
