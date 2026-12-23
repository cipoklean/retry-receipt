#!/usr/bin/env python3
"""Summarise capture.py output. Prints counts of everything excluded, so nothing is dropped silently."""
import json
import statistics
import sys
from collections import defaultdict

rows = [json.loads(line) for line in open(sys.argv[1])]
LABEL = {
    "A": "naive, model reply",
    "B": "request key, model reply",
    "C": "intent key, model reply",
    "D": "intent key, receipt reply",
}


def spread(values, scale=1.0, digits=1):
    values = sorted(v / scale for v in values if v is not None)
    if not values:
        return "n/a"
    return f"{statistics.median(values):.{digits}f} [{values[0]:.{digits}f}-{values[-1]:.{digits}f}] n={len(values)}"


print(f"{len(rows)} requests, first {rows[0]['at']}, last {rows[-1]['at']}")
for name in sorted({r["variant"] for r in rows}):
    group = [r for r in rows if r["variant"] == name]
    booked = [r for r in group if r["httpStatus"] == 200 and r["response"].get("outcome") == "booked"]
    other = [r for r in group if r not in booked]
    pairs = defaultdict(dict)
    for r in group:
        pairs[r["conversationId"]][r["ask"]] = r
    complete = {c: p for c, p in pairs.items() if all(p.get(a) in booked for a in (1, 2))}
    final_rows = [p[2]["response"]["rowsForIntent"] for p in complete.values()]
    after_first = [p[1]["response"]["rowsForIntent"] for p in complete.values()]
    get = lambda key: [r["response"].get(key) for r in booked]
    print(f"\n{name}: {LABEL[name]}")
    print(f"  requests {len(group)}, booked {len(booked)}, other {[(r['httpStatus'], r['response'].get('outcome'), r['response'].get('error')) for r in other]}")
    print(f"  complete conversations {len(complete)}/{len(pairs)}; rows after ask 1 {sorted(after_first)}; rows after ask 2 {sorted(final_rows)}")
    print(f"  latency s      {spread(get('latencyMs'), 1000)}")
    print(f"  commit->reply s {spread(get('commitToReplyMs'), 1000, 2)}")
    print(f"  tokens in      {spread(get('inputTokens'), 1, 0)}")
    print(f"  tokens out     {spread(get('outputTokens'), 1, 0)}")
    print(f"  tokens total   {spread(get('totalTokens'), 1, 0)}")
    print(f"  model calls    {sorted(set(get('modelCalls')), key=str)}; answer source {sorted(set(get('answerSource')), key=str)}")
    print(f"  receipt verified {sum(1 for v in get('answerReceiptVerified') if v)}/{len(booked)}")

ids = [r["response"].get("traceId") for r in rows if r["response"].get("traceId")]
print(f"\ntrace IDs: {len(ids)} present, {len(set(ids))} distinct")
