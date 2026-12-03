"""Portable contracts for approved exports and candidate MAX-CORE events."""
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, JsonValue, StringConstraints, model_validator

Identifier = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_][A-Za-z0-9_.:@/-]{0,119}$")]
Digest = Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{64}$")]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=65536)]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class EventEnvelope(Contract):
    id: Identifier
    type: Identifier
    source: Identifier
    timestamp: int = Field(ge=0, le=9007199254740991)
    entityId: Identifier
    version: Literal["1.0.0"]
    dependencies: list[Identifier] = Field(max_length=100)
    payload: dict[str, JsonValue]

    @model_validator(mode="after")
    def unique_dependencies(self):
        if len(set(self.dependencies)) != len(self.dependencies):
            raise ValueError("duplicate dependencies")
        return self


class ApprovedEvent(Contract):
    id: Identifier
    sha256: Digest
    license: Identifier
    group: Identifier
    split: Literal["train", "eval"]
    uses: list[Literal["cpt", "sft", "grpo"]] = Field(min_length=1, max_length=3)


class Corpus(Contract):
    text: Text
    institute_record_id: Identifier


class Message(Contract):
    role: Literal["system", "user", "assistant"]
    content: Text


class LineageRef(Contract):
    institute_record_id: Identifier | None = None
    simulation_run_id: Identifier | None = None
    attestation_id: Identifier | None = None
    outcome_id: Identifier | None = None

    def ids(self) -> list[str]:
        return list(dict.fromkeys(self.model_dump(exclude_none=True).values()))


class SubjectRef(Contract):
    domain: Identifier
    entity_type: Identifier
    entity_id: Identifier


class MaxCoreEventEnvelope(Contract):
    event_id: Annotated[str, StringConstraints(pattern=r"^evt_[a-zA-Z0-9]{1,115}$")]
    event_type: Identifier
    schema_version: Literal["1.0.0"] = "1.0.0"
    occurred_at: AwareDatetime
    producer: Identifier = "bemax.model"
    correlation_id: Identifier
    causation_id: Identifier | None = None
    idempotency_key: Identifier
    subject: SubjectRef
    lineage: LineageRef
    payload: dict[str, JsonValue]


class BemaxActionOutput(Contract):
    """Candidate only. The rationale is a short evidence summary for reviewers."""
    reasoning_trace: Annotated[str, StringConstraints(min_length=1, max_length=2000)]
    cited_lineage: LineageRef
    confidence: float = Field(ge=0.0, le=1.0)
    emitted_event: MaxCoreEventEnvelope
    verdict: Literal["approve", "reject", "escalate_to_institute", "run_simulation"]

    @model_validator(mode="after")
    def check_proposal(self):
        event = self.emitted_event
        if (event.producer != "bemax.model"
                or event.event_type not in {"bemax.action.proposed", "bemax.outcome.estimated"}
                or self.cited_lineage != event.lineage or not event.lineage.ids()
                or event.causation_id and event.causation_id not in event.lineage.ids()):
            raise ValueError("invalid model proposal or cited lineage")
        return self


class SimulationResult(Contract):
    run_id: Identifier
    metrics_summary: dict[str, JsonValue]


class Attestation(Contract):
    attestation_id: Identifier
    score: float = Field(ge=0, le=1)
    verdict: Literal["passed", "failed"]


class OutcomeDelta(Contract):
    expected_value_delta_gap: float


class Outcome(Contract):
    verification_status: Literal["verified"]
    outcome_id: Identifier
    observed_metrics: dict[str, JsonValue]
    delta_from_sim: OutcomeDelta
