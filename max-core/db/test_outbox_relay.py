"""Integration checks for relay claims, retries and crash recovery."""
import asyncio
import json
import os
import sys
import unittest
from pathlib import Path
from urllib.parse import urlencode

import asyncpg
from test_postgres import PostgresFixture
from workers.outbox_relay import OutboxRelayWorker, _CLAIM, _FINISH


class RecordingPublisher:
    def __init__(self):
        self.sent = []
        self.started = asyncio.Event()
        self.release = asyncio.Event()
        self.release.set()
        self.fail = False

    async def publish(self, topic, partition_key, envelope):
        self.sent.append((topic, partition_key, envelope))
        self.started.set()
        await self.release.wait()
        if self.fail:
            raise RuntimeError("detail that must not be stored")


class OutboxRelayTest(PostgresFixture, unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.pool = await asyncpg.create_pool(
            host=str(self.sock), port=int(self.port), database="postgres",
            min_size=1, max_size=2,
        )
        self.addAsyncCleanup(self.pool.close)
        await self.pool.execute("DELETE FROM outbox_events")
        self.publisher = RecordingPublisher()

    def worker(self, publisher=None, **kwargs):
        return OutboxRelayWorker("", publisher or self.publisher, batch_size=1, **kwargs)

    async def seed(self, max_attempts=2, *, envelope='{"event_id":"evtseed"}'):
        await self.pool.execute("""
            INSERT INTO event_log
                (event_id, event_type, producer, correlation_id, idempotency_key,
                 subject_domain, subject_entity_type, subject_entity_id)
            VALUES ('evtseed','test','test','test','idemseed','sports','athlete','athlete1')
            ON CONFLICT DO NOTHING
        """)
        await self.pool.execute("""
            INSERT INTO outbox_events (event_id, topic, partition_key, envelope, max_attempts)
            VALUES ('evtseed', 'test-topic', 'test-key', $1::jsonb, $2)
        """, envelope, max_attempts)

    async def expire_claim(self):
        await self.pool.execute("UPDATE outbox_events SET next_attempt_at = NOW() - interval '1 second'")

    async def test_simultaneous_worker_leaves_in_flight_feedback_alone(self):
        self.query("""SELECT max_core_record_feedback('sports','athlete','athlete1','rolling',
                   'run1','att1',0.91,'{}','evtrelay','corr1','idemrelay')""")
        self.publisher.release.clear()
        first = asyncio.create_task(self.worker().process_once(self.pool))
        try:
            await asyncio.wait_for(self.publisher.started.wait(), 5)
            other = RecordingPublisher()
            self.assertEqual(await self.worker(other).process_once(self.pool), 0)
            self.assertFalse(other.sent)
        finally:
            self.publisher.release.set()
            self.assertEqual(await first, 1)
        topic, key, envelope = self.publisher.sent[0]
        self.assertEqual((topic, key, envelope["event_id"]), ("max-core.feedback", "athlete1", "evtrelay"))
        row = await self.pool.fetchrow("SELECT status, attempts, published_at FROM outbox_events")
        self.assertEqual((row["status"], row["attempts"]), ("published", 1))
        self.assertIsNotNone(row["published_at"])

    async def test_failure_backs_off_and_final_failure_dead_letters(self):
        await self.seed()
        self.publisher.fail = True
        worker = self.worker()
        self.assertEqual(await worker.process_once(self.pool), 1)
        row = await self.pool.fetchrow("""
            SELECT status, last_error, attempts, next_attempt_at > now() AS delayed FROM outbox_events
        """)
        self.assertEqual(tuple(row), ("failed", "publisher failed", 1, True))
        self.assertEqual(await worker.process_once(self.pool), 0)
        await self.expire_claim()
        self.assertEqual(await worker.process_once(self.pool), 1)
        self.assertEqual(await self.pool.fetchval("SELECT status FROM outbox_events"), "dead_letter")
        self.assertEqual(await worker.process_once(self.pool), 0)

    async def test_expired_claim_recovery_fences_stale_write_and_exhausts_attempts(self):
        await self.seed()
        stale = await self.pool.fetchrow(_CLAIM, 60)
        await self.expire_claim()
        current = await self.pool.fetchrow(_CLAIM, 60)
        self.assertEqual((stale["attempts"], current["attempts"]), (1, 2))
        result = await self.pool.execute(_FINISH, stale["outbox_id"], stale["attempts"], "published", None, 0)
        self.assertEqual(result, "UPDATE 0")
        await self.expire_claim()
        self.assertEqual(await self.worker().process_once(self.pool), 1)
        self.assertEqual(await self.pool.fetchval("SELECT status FROM outbox_events"), "dead_letter")
        self.assertFalse(self.publisher.sent)

    async def test_timeout_retries_and_reclaim_can_publish(self):
        await self.seed()
        self.publisher.release.clear()
        worker = self.worker(lease_sec=5, publish_timeout_sec=0.03)
        self.assertEqual(await worker.process_once(self.pool), 1)
        self.assertEqual(await self.pool.fetchval("SELECT last_error FROM outbox_events"), "publisher timed out")
        await self.expire_claim()
        self.publisher.release.set()
        self.assertEqual(await worker.process_once(self.pool), 1)
        self.assertEqual(await self.pool.fetchval("SELECT status FROM outbox_events"), "published")

    async def test_stdout_cli_publishes_and_stops_on_sigterm(self):
        await self.seed()
        dsn = "postgresql:///postgres?" + urlencode({"host": self.sock, "port": self.port})
        script = Path(__file__).resolve().parents[1] / "workers" / "outbox_relay.py"
        process = await asyncio.create_subprocess_exec(
            sys.executable, str(script), "--stdout",
            env={**os.environ, "MAX_CORE_DATABASE_URL": dsn},
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
        try:
            line = await asyncio.wait_for(process.stdout.readline(), 5)
            self.assertEqual(json.loads(line), {
                "topic": "test-topic", "partition_key": "test-key",
                "envelope": {"event_id": "evtseed"},
            })
        finally:
            if process.returncode is None:
                process.terminate()
            try:
                _, stderr = await asyncio.wait_for(process.communicate(), 5)
            except TimeoutError:
                process.kill()
                await process.communicate()
                raise
        self.assertEqual(process.returncode, 0, stderr.decode())
        self.assertEqual(await self.pool.fetchval("SELECT status FROM outbox_events"), "published")

    async def test_invalid_envelope_is_never_sent(self):
        await self.seed(max_attempts=1, envelope='[]')
        self.assertEqual(await self.worker().process_once(self.pool), 1)
        row = await self.pool.fetchrow("SELECT status, last_error FROM outbox_events")
        self.assertEqual(tuple(row), ("dead_letter", "invalid outbox envelope"))
        self.assertFalse(self.publisher.sent)


if __name__ == "__main__":
    unittest.main()
