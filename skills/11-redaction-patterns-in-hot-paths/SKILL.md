# Redaction Patterns in Hot Paths

## Hazard

Redaction regexes run against every line a system logs — the hottest path
there is — and they carry two specific dangers. First, performance: a
slightly pathological redaction pattern turns a log flood into a CPU
meltdown at exactly the moment (an incident) when logs matter most. Second,
correctness in the other direction: an under-matching redaction leaks the
secret it was written to hide (an unanchored bearer-token pattern that stops
at the first newline, a key=value pattern that misses quoted values), while
an over-matching one destroys the diagnostic value of the log. Both failures
are silent.

## Checklist

1. Test redaction patterns with the secrets that must disappear and the
   content that must survive, as two explicit fixture lists. "Everything
   matched" and "nothing matched" are both defects; the fixtures define the
   contract.
2. Anchor and bound the secret shapes: `Bearer\s+[A-Za-z0-9._-]{20,}`,
   token lengths with realistic minimums, named key patterns
   `(api[_-]?key|token|secret)["'=:\s]+` followed by a bounded value class —
   not a bare `.*` that eats the rest of the line.
3. Handle the surrounding syntaxes of the value: quoted
   (`"apiKey": "..."`), single-quoted, URL-encoded, base64 with `=` padding,
   and newline-terminated forms each need a case in the fixture list; a
   pattern that only handles one quoting style leaks the others.
4. Budget the hot path: redaction runs on every line, so measure it on a
   realistic log burst and cap line length before matching (the bounded
   input rule); a redaction pattern that cannot keep up with peak log rate
   is an outage scheduled for your worst day.
5. Put redaction before persistence and before transport, not after: if the
   redactor sits on the application's output path, the raw log never
   reaches disk. Test the pipeline end to end — log a synthetic secret and
   grep the sink for it.
6. Version the redaction set with its fixtures and review it when a new
   secret format is introduced (a new provider's token shape, a new header
   name). Redaction patterns rot exactly as fast as the set of secret
   formats they were written against.

## Example

```text
# Bad: eats diagnostics; misses quoted values; unbounded.
/token=.*/          ->  "token=abc; user=kim" becomes "user=kim" gone or leaked

# Good: named keys, bounded values, quoted and bare forms, tested both ways.
/(?i)(api[_-]?key|token|secret)["'=:\s]+("?)[A-Za-z0-9._~+\/-]{16,}\2?/g
fixtures.redact:  token=abc123...   "api-key":"xyz789..."   Authorization: Bearer ...
fixtures.keep:    tokenized=true    user=kim                retention=30d
```

## References

- CWE-532: insertion of sensitive information into log files
- OWASP, logging cheat sheet (data to exclude)
- Performance of log pipelines under load (bounded-line guidance)
