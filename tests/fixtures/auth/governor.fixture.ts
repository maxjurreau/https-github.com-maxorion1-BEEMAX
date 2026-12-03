// Proposed JWT claims for negative tests; the Worker does not authenticate JWT sessions.
export const governorToken = { sub: "user-governor", role: "governor", permissions: ["*"] };
