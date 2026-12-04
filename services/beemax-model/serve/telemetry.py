"""Local durable outbox for metadata-only MAX-CORE inference events."""
import sqlite3
import time
import uuid
from contextlib import closing

from beemax_schemas.max_core_envelope import EventEnvelope


class Outbox:
    def __init__(self, path):
        self.path = path
        with closing(sqlite3.connect(path)) as db, db:
            db.execute("CREATE TABLE IF NOT EXISTS inference_events (id TEXT PRIMARY KEY, event_json TEXT NOT NULL)")

    def record(self, *, operation, model, checkpoint, lineage, latency, prompt_tokens, completion_tokens):
        event = EventEnvelope(
            id=str(uuid.uuid4()), type="bemax.inference.completed", source="beemax-model",
            entityId=operation, timestamp=time.time_ns() // 1_000_000, version="1.0.0", dependencies=lineage,
            payload={"model_version": model, "checkpoint_sha256": checkpoint, "latency_ms": latency,
                     "prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens},
        )
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("INSERT INTO inference_events VALUES (?, ?)", (event.id, event.model_dump_json()))
        return event
