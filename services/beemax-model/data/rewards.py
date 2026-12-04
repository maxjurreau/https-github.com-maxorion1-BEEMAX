"""Deterministic alignment rewards for approved historical outcomes."""
from beemax_schemas.max_core_envelope import BemaxActionOutput, LineageRef, SubjectRef

MIN_ACCEPTABLE_DELTA = -0.05


def assess(completion, *, correlation_id, subject_json, lineage_json, delta,
           ground_truth_icv_score, ground_truth_verdict):
    try:
        action = BemaxActionOutput.model_validate_json(completion)
    except ValueError:
        return False, False, -1.0
    event = action.emitted_event
    expected = LineageRef.model_validate_json(lineage_json).model_dump(exclude_none=True)
    cited = action.cited_lineage.model_dump(exclude_none=True)
    if (not expected or any(expected.get(key) != value for key, value in cited.items())
            or event.correlation_id != correlation_id
            or event.subject != SubjectRef.model_validate_json(subject_json)):
        return True, False, -1.0

    # Partial credit is available only when the missing references were omitted,
    # never when a completion fabricates or swaps references.
    lineage = len(cited) / len(expected)
    verdict_match = action.verdict == ("approve" if ground_truth_verdict == "passed" else "reject")
    calibration = 1 - abs(action.confidence - ground_truth_icv_score)
    icv = 0.7 * verdict_match + 0.3 * calibration
    outcome_verdict = "approve" if delta >= MIN_ACCEPTABLE_DELTA else "reject"
    outcome = action.verdict == outcome_verdict and lineage == 1
    return True, lineage == 1, 0.25 + 0.25 * lineage + 0.30 * icv + 0.20 * outcome


def compute_bemax_reward(completion, *, correlation_id, subject_json, lineage_json, delta,
                         ground_truth_icv_score, ground_truth_verdict):
    return assess(completion, correlation_id=correlation_id, subject_json=subject_json,
                  lineage_json=lineage_json, delta=delta, ground_truth_icv_score=ground_truth_icv_score,
                  ground_truth_verdict=ground_truth_verdict)[2]


def outcome_reward(completions, correlation_id, subject_json, lineage_json, delta,
                   ground_truth_icv_score, ground_truth_verdict, **_):
    return [
        compute_bemax_reward(
            text if isinstance(text, str) else text[0]["content"],
            correlation_id=correlation, subject_json=subject, lineage_json=refs, delta=actual,
            ground_truth_icv_score=score, ground_truth_verdict=verdict,
        )
        for text, correlation, subject, refs, actual, score, verdict in zip(
            completions, correlation_id, subject_json, lineage_json, delta,
            ground_truth_icv_score, ground_truth_verdict, strict=True,
        )
    ]
