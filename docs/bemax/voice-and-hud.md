<!-- coderabbit-ai-generated:v1 -->

# BEEMAX voice and runtime panels

The authenticated BEEMAX console and spatial HUD share one command input. Select **Speak** to start a single browser speech-recognition session. The browser may use its own remote recognition service. Microphone access, speech recognition availability and browser settings control whether it works; typed input remains available when it does not.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b6da827e6409f9ae132c27d239a78a9ef7455d341eb326032735b85fceb03914 -->

Interim speech is displayed without execution. After the session ends, four exact navigation commands can open existing workspaces: “open MAX-SPORTS”, “open MAX-GAMES”, “show runtime” and “show topology”. Other speech is added to the editable prompt and sent only when the user selects Send. Existing drafts are preserved. Permission, network, microphone and recognition errors are displayed. Speech is not treated as authorization for an operational action.

Governors can enter `Create a workflow: Research sportsbook regulations in New York` and confirm the proposed research workflow. This queues the request without assigning an ICV or starting execution. Mission Control displays the queued workflow and its history. If submission fails with an uncertain outcome, check Mission Control before trying again. The console also recognises explicit navigation commands for Mission Control, Security Center, Governor Dashboard and ecosystem topology.

<!-- /coderabbit-ai-generated:v1 -->

The console shows runtime health from `/api/runtime/health`, the ICV runtime from `/api/runtime/icvs`, and the existing ecosystem topology from `/api/architect/topology`. These requests use the staff API client and refresh every 15 seconds while the page is visible. The panels identify errors and stale results; status labels are the values returned by those endpoints. The topology is the existing ecosystem graph, not an invented ICV mesh.

The deployed Worker currently returns `503 UNCONFIGURED` for ICV lifecycle actions and ICV runtime listings. There are no voice-triggered start, stop, reset, delete or publish actions in this UI. Any future state-changing action must use the existing server authorization, audit and governance boundaries and request confirmation where applicable.
