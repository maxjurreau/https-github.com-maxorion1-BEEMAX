<!-- coderabbit-ai-generated:v1 -->

# Incident Response Checklist

## Scope and severity

Use the organization's incident process and record the affected account, service, commit and Worker version. Suggested severity: SEV-1 for widespread unavailability or confirmed compromise; SEV-2 for a major feature outage; SEV-3 for partial degradation. The incident lead assesses actual impact.

## Initial response

1. Record the discovery time, symptoms and scope; assign an incident lead.
2. Check the last deployment, Worker health, D1 availability and available audit events.
3. Preserve relevant evidence and restrict access to incident records. Do not record credentials or unnecessary personal data.

## Investigation

- **Authentication:** verify the configured staff credential and server-side role, inspect recorded denials and check the deployed revision. Staff JWT and refresh sessions are not implemented.
- **Workflows:** inspect status and transition history, D1 availability and the actual responsible executor. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ed52799443af6b311dd7cecdcf278847dfa38a81db9983ed0e6a555146810f61 -->

A queued workflow does not execute automatically; supervised research requires a Governor to start it.

<!-- /coderabbit-ai-generated:v1 -->
- **Security:** review alerts, audit events, recent access changes and deployments. Refresh-token reuse monitoring and auth rate-limit monitoring are not implemented; automatic escalation needs configured policies.

## Containment and recovery

Choose actions appropriate to the incident, such as rotating or removing a compromised staff credential, restricting traffic, stopping affected writers or restoring a compatible application version. Follow the authorized operational process and the [deployment and rollback runbook](DEPLOYMENT.md). Database rollback requires a verified backup and the migration-specific safeguards in the [rollback guide](../../apps/worker/d1/rollbacks/README.md).

Verify recovery with real checks for staff sign-in, authorization, workflow creation and history, Mission Control, security alerts and audit logging as applicable. Record unavailable capabilities and failed checks. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d4bfadef1cd005864af4bcf301d1619cef778ad66a4e424d9626b641a56cc53d -->

Do not claim ICV execution or result recovery without verifying the deployed executor and saved evidence.

<!-- /coderabbit-ai-generated:v1 -->

## Closeout

- [ ] Impact, timeline, recovery and outstanding risks recorded.
- [ ] Evidence and audit records preserved according to the organization's retention process.
- [ ] Monitoring and relevant access checked.
- [ ] Follow-up owner assigned and a review scheduled.
- [ ] Runbooks updated with verified findings.
