# Production Rollout Checklist

## Hazard

A pattern change is a behavior change, and rolling one out like a comment
edit is how a working extraction pipeline breaks at scale: the new pattern
matches differently on real data, the migration job half-completes, and
nobody can reproduce what the old pattern would have done. Patterns in
production need the same release discipline as code — versioned, compared
against a corpus, monitored for match time and match rate, and reversible.

## Checklist

1. Version pattern sets like code: every deployed pattern carries an
   identifier and a version, logged with the output, so any produced record
   can name the exact pattern that made it. A match without provenance is
   unauditable.
2. Diff old vs new on a production-shaped corpus before rollout: run both
   patterns over a sampled, anonymized corpus and review the disagreement
   set — matches that flipped — before the new pattern is allowed near live
   traffic. The disagreement set, not the passing suite, is the review
   artifact.
3. Ship behind a flag or a staged percentage: canary the new pattern on a
   fraction of traffic with a fast rollback to the previous version, and
   define the rollback trigger in advance (match-rate delta, error-rate
   delta, latency delta).
4. Monitor four numbers per deployed pattern: match rate, no-match rate,
   average and p99 match time, and extraction-failure rate. A silent
   drop in match rate is a format change upstream; a latency spike is a
   pathological input class arriving.
5. Keep the corpus: store the adversarial fixtures and the disagreement set
   from every rollout as regression fixtures for the next one. The pattern
   library's test suite grows with each release, or the next change
   re-breaks what the last one learned.
6. Document intent where the pattern lives: one line per pattern naming the
   engine, the input shape it targets, and the link to its fixtures. The
   next maintainer — human or agent — reads that line before editing the
   pattern, or relearns all of this the hard way.

## Example

```text
# Bad: pattern edited in place, deployed with the next build.
-  /^ERROR \[([a-z-]+)\]/ 
+  /^ERROR[ :] \[([a-z-]+)\]/        # "small fix" — match rate +7% unexplained

# Good: versioned, diffed, canaried, monitored.
pattern v42 -> v43: disagree-set = 812 of 250k lines (reviewed, all quoted-level lines)
canary 5% for 2h: match-rate +3.1% (expected), p99 +0.02ms (within budget)
output rows carry: {pattern: "log-level", version: 43}
```

## References

- Feature-flag and canary release practice applied to parsing changes
- CWE-1333 operational guidance (monitor complexity regressions)
- Data pipeline change management (diffing outputs before cutover)
