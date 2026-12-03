export interface VerificationResult {
  status: "PASS" | "WARNING" | "FAIL";
  confidence: number;
  reason?: string;
  timestamp: number;
}
