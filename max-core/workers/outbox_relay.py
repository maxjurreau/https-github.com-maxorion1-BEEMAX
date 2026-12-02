"""Relay PostgreSQL outbox entries to a publisher that acknowledges delivery."""
import argparse
import asyncio
import json
import math
import os
import signal
from typing import Any, Protocol

import asyncpg


class EventPublisher(Protocol):
    async def publish(self, topic: str, partition_key: str, envelope: dict[str, Any]) -> None:
        """Return only after acknowledgement; deduplicate using the envelope's event ID."""
        ...


# next_attempt_at serves as a retry deadline or a live claim's lease deadline.
# attempts is the claim token: a stale worker cannot finish a newer claim.
_CLAIM = """
WITH candidate AS (
    SELECT outbox_id FROM outbox_events
    WHERE status IN ('pending', 'failed') AND next_attempt_at <= statement_timestamp()
    ORDER BY next_attempt_at, outbox_id
    LIMIT 1
    FOR UPDATE SKIP LOCKED
)
UPDATE outbox_events o
SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE o.status END,
    last_error = CASE WHEN attempts >= max_attempts
                      THEN 'final attempt expired without recorded acknowledgement' ELSE last_error END,
    attempts = CASE WHEN attempts < max_attempts THEN attempts + 1 ELSE attempts END,
    next_attempt_at = CASE WHEN attempts < max_attempts
                          THEN clock_timestamp() + $1::double precision * interval '1 second'
                          ELSE next_attempt_at END
FROM candidate
WHERE o.outbox_id = candidate.outbox_id
RETURNING o.outbox_id, o.topic, o.partition_key, o.envelope, o.attempts, o.max_attempts, o.status
"""

_FINISH = """
UPDATE outbox_events
SET status = $3, last_error = $4,
    published_at = CASE WHEN $3 = 'published' THEN clock_timestamp() ELSE NULL END,
    next_attempt_at = CASE WHEN $3 = 'failed'
                          THEN clock_timestamp() + $5::double precision * interval '1 second'
                          ELSE next_attempt_at END
WHERE outbox_id = $1 AND attempts = $2 AND status IN ('pending', 'failed')
  AND next_attempt_at > clock_timestamp()
"""


class OutboxRelayWorker:
    def __init__(
        self,
        dsn: str,
        publisher: EventPublisher,
        batch_size: int = 100,
        poll_interval_sec: float = 0.25,
        *,
        lease_sec: float = 60,
        publish_timeout_sec: float = 30,
    ) -> None:
        if batch_size < 1 or not all(
            math.isfinite(value) and value > 0 for value in
            (poll_interval_sec, lease_sec, publish_timeout_sec)
        ) or publish_timeout_sec >= lease_sec:
            raise ValueError("require a positive batch size and poll interval, and a timeout shorter than the lease")
        self.dsn = dsn
        self.publisher = publisher
        self.batch_size = batch_size
        self.poll_interval_sec = poll_interval_sec
        self.lease_sec = lease_sec
        self.publish_timeout_sec = publish_timeout_sec
        self._stop_event = asyncio.Event()

    def stop(self) -> None:
        self._stop_event.set()

    async def process_once(self, pool: asyncpg.Pool) -> int:
        processed = 0
        # Claim immediately before each send so queued events don't age under the lease.
        for _ in range(self.batch_size):
            if self._stop_event.is_set():
                break
            row = await pool.fetchrow(_CLAIM, self.lease_sec)
            if row is None:
                break
            processed += 1
            if row["status"] == "dead_letter":
                continue

            error = None
            try:
                envelope = json.loads(row["envelope"])
                if not isinstance(envelope, dict):
                    raise ValueError("expected a JSON object")
            except (TypeError, ValueError):
                error = "invalid outbox envelope"
            else:
                try:
                    await asyncio.wait_for(
                        self.publisher.publish(row["topic"], row["partition_key"], envelope),
                        timeout=self.publish_timeout_sec,
                    )
                except TimeoutError:
                    error = "publisher timed out"
                except Exception:
                    # Exception content can contain credentials or event data.
                    error = "publisher failed"

            status = "published" if error is None else (
                "dead_letter" if row["attempts"] >= row["max_attempts"] else "failed"
            )
            backoff = min(300, 2 ** min(row["attempts"], 8))
            # Leave database errors visible. A missing acknowledgement is recovered by lease expiry.
            await pool.execute(_FINISH, row["outbox_id"], row["attempts"], status, error, backoff)
        return processed

    async def run(self) -> None:
        async with asyncpg.create_pool(dsn=self.dsn, min_size=1, max_size=2) as pool:
            while not self._stop_event.is_set():
                if await self.process_once(pool) == 0:
                    try:
                        await asyncio.wait_for(self._stop_event.wait(), timeout=self.poll_interval_sec)
                    except TimeoutError:
                        pass


class StdoutPublisher:
    async def publish(self, topic: str, partition_key: str, envelope: dict[str, Any]) -> None:
        # One JSON line per delivery, so topic, key and payload remain parseable.
        line = json.dumps({"topic": topic, "partition_key": partition_key, "envelope": envelope})
        await asyncio.to_thread(print, line, flush=True)


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stdout", action="store_true", help="acknowledge events after writing to stdout (local testing)")
    if not parser.parse_args().stdout:
        parser.error("choose --stdout for local testing")
    dsn = os.environ.get("MAX_CORE_DATABASE_URL")
    if not dsn:
        parser.error("set MAX_CORE_DATABASE_URL")
    worker = OutboxRelayWorker(dsn, StdoutPublisher())
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(sig, worker.stop)
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
