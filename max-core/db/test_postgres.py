"""Integration checks using a disposable local PostgreSQL cluster."""
import concurrent.futures
import subprocess
import tempfile
import unittest
from pathlib import Path


class PostgresFixture:
    @classmethod
    def setUpClass(cls):
        cls.bin = Path(subprocess.check_output(["pg_config", "--bindir"], text=True).strip())
        cls.temp = tempfile.TemporaryDirectory(prefix="max-core-pg-")
        cls.addClassCleanup(cls.temp.cleanup)
        cls.root = Path(cls.temp.name)
        cls.data = cls.root / "data"
        cls.sock = cls.root / "socket"
        cls.sock.mkdir()
        cls.port = "55432"  # Socket-only cluster, isolated by its directory.
        subprocess.run([str(cls.bin / "initdb"), "-D", str(cls.data), "--auth=trust", "--no-sync"],
                       check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(cls.bin / "pg_ctl"), "-D", str(cls.data), "-l", str(cls.root / "postgres.log"),
                        "-o", f"-F -k {cls.sock} -p {cls.port} -c listen_addresses=''", "-w", "start"],
                       check=True, stdout=subprocess.DEVNULL)
        cls.addClassCleanup(cls.stop_postgres)
        cls.psql = [str(cls.bin / "psql"), "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", str(cls.sock),
                    "-p", cls.port, "-d", "postgres"]
        root = Path(__file__).resolve().parent
        for _ in range(2):
            for file in (root / "schema.sql", root / "record_feedback.sql"):
                subprocess.run([*cls.psql, "-f", str(file)], check=True, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL)
        cls.query("""INSERT INTO simulation_runs(run_id,scenario_id,institute_record_id,domain,entity_type,entity_id,status)
            VALUES ('run1','scenario1','policy1','sports','athlete','athlete1','completed');
            INSERT INTO icv_attestations(attestation_id,run_id,institute_record_id,icv_id,domain,entity_id,verdict,score)
            VALUES ('att1','run1','policy1','icv1','sports','athlete1','passed',0.91);""")

    @classmethod
    def stop_postgres(cls):
        subprocess.run([str(cls.bin / "pg_ctl"), "-D", str(cls.data), "-m", "fast", "-w", "stop"],
                       check=True, stdout=subprocess.DEVNULL)

    @classmethod
    def query(cls, sql, *, ok=True):
        result = subprocess.run([*cls.psql, "-c", sql], text=True, capture_output=True)
        if ok and result.returncode:
            raise AssertionError(result.stderr)
        if not ok and result.returncode == 0:
            raise AssertionError("statement unexpectedly succeeded")
        return result.stdout.strip()

class PostgresFeedbackTest(PostgresFixture, unittest.TestCase):
    def test_feedback_idempotency_atomicity_and_immutable_lineage(self):
        call = "SELECT max_core_record_feedback('sports','athlete','athlete1','rolling','run1','att1',0.91,'{\"x\":1}', 'evt1','corr1','idem1');"
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(self.query, [call, call]))
        self.assertEqual(sorted(results), ["f", "t"])
        self.assertEqual(self.query("SELECT sample_count || ':' || avg_score || ':' || version FROM feedback_summaries"), "1:0.9100:1")
        self.assertEqual(self.query("SELECT count(*) FROM event_log"), "1")
        self.assertEqual(self.query("SELECT count(*) FROM outbox_events"), "1")
        self.query(call.replace('{\"x\":1}', '{\"x\":2}'), ok=False)
        self.query("UPDATE event_log SET payload = '{}'", ok=False)
        self.query("DELETE FROM event_log", ok=False)
        self.query("TRUNCATE event_log CASCADE", ok=False)
        self.query("UPDATE icv_attestations SET run_id = NULL WHERE attestation_id = 'att1'", ok=False)
        self.query("DELETE FROM simulation_runs WHERE run_id = 'run1'", ok=False)
        self.query("INSERT INTO real_outcomes(outcome_id,source_system,correlation_id,run_id,attestation_id,domain,entity_id,verification_status) VALUES ('out1','source','corr1','run1','att1','sports','athlete1','pending');")
        self.query("UPDATE real_outcomes SET verification_status='verified', verified_at=NOW() WHERE outcome_id='out1'")
        self.query("UPDATE real_outcomes SET attestation_id=NULL WHERE outcome_id='out1'", ok=False)
        self.query("INSERT INTO outbox_events(event_id,topic,partition_key,envelope) SELECT event_id,topic,partition_key,envelope FROM outbox_events", ok=False)
        self.query("CREATE FUNCTION fail_outbox() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic failure'; END $$; CREATE TRIGGER fail_outbox BEFORE INSERT ON outbox_events FOR EACH ROW EXECUTE FUNCTION fail_outbox();")
        self.query(call.replace("evt1", "evt2").replace("corr1", "corr2").replace("idem1", "idem2"), ok=False)
        self.assertEqual(self.query("SELECT count(*) FROM event_log WHERE event_id='evt2'"), "0")
        self.assertEqual(self.query("SELECT sample_count FROM feedback_summaries"), "1")
        self.query("DROP TRIGGER fail_outbox ON outbox_events")
        self.query("INSERT INTO simulation_runs(run_id,scenario_id,institute_record_id,domain,entity_type,entity_id,status) VALUES ('run2','scenario2','policy1','sports','athlete','athlete1','completed'); INSERT INTO icv_attestations(attestation_id,run_id,institute_record_id,icv_id,domain,entity_id,verdict,score) VALUES ('att2','run2','policy1','icv1','sports','athlete1','failed',0.50);")
        self.query("SELECT max_core_record_feedback('sports','athlete','athlete1','rolling','run2','att2',0.50,'{\"y\":2}', 'evt3','corr3','idem3')")
        self.assertEqual(self.query("SELECT sample_count || ':' || avg_score || ':' || version FROM feedback_summaries"), "2:0.7050:2")
        self.assertEqual(self.query("SELECT (summary_payload->>'x') || ':' || (summary_payload->>'y') FROM feedback_summaries"), "1:2")
        self.assertEqual(self.query("SELECT count(*) FROM outbox_events"), "2")
        self.query("INSERT INTO icv_attestations(attestation_id,run_id,institute_record_id,icv_id,domain,entity_id,verdict,score) VALUES ('att3','run2','policy1','icv1','sports','athlete1','passed',0.50); INSERT INTO event_log(event_id,event_type,producer,correlation_id,idempotency_key,subject_domain,subject_entity_type,subject_entity_id,lineage) VALUES ('evt4','audit','test','corr4','idem4','sports','athlete','athlete1','{\"attestation_id\":\"att3\"}');")
        self.query("DELETE FROM icv_attestations WHERE attestation_id='att3'", ok=False)


if __name__ == "__main__":
    unittest.main()
