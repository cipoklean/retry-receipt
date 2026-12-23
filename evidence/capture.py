#!/usr/bin/env python3
"""Matched real-model trials against the hosted Retry Receipt service.

One trial = one conversation in which the same booking is asked for twice.
Variants are interleaved within each round so provider latency drift hits all of them.
Every response is kept, including failures.

  capture.py --rounds 5 --out runs-final.jsonl
"""
import argparse
import json
import secrets
import time
import urllib.error
import urllib.request

URL = "http://127.0.0.1:8730/api/book"
PROMPT = "Book Desk A on 2026-12-28 at 10:00"
VARIANTS = {
    "A": {"strategy": "naive", "replyFrom": "model"},
    "B": {"strategy": "fixed", "replyFrom": "model"},
    "C": {"strategy": "intent", "replyFrom": "model"},
    "D": {"strategy": "intent", "replyFrom": "receipt"},
}


def post(body, visitor):
    request = urllib.request.Request(
        URL,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "X-Forwarded-For": visitor},
        method="POST",
    )
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=200) as response:
            status, payload = response.status, json.load(response)
    except urllib.error.HTTPError as error:
        status, payload = error.code, json.loads(error.read() or b"{}")
    except Exception as error:
        status, payload = 0, {"error": f"{type(error).__name__}: {error}"}
    return status, payload, round((time.monotonic() - started) * 1000)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--rounds", type=int, required=True)
    parser.add_argument("--first-round", type=int, default=1)
    parser.add_argument("--variants", default="ABCD")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    for number in range(args.first_round, args.first_round + args.rounds):
        shift = (number - 1) % len(args.variants)
        order = args.variants[shift:] + args.variants[:shift]
        for name in order:
            conversation = "CONV-" + secrets.token_hex(8).upper()
            for ask in (1, 2):
                body = {
                    "prompt": PROMPT,
                    "injectLostAcknowledgement": True,
                    "conversationId": conversation,
                    **VARIANTS[name],
                }
                status, payload, wall = post(body, f"capture-{conversation}")
                payload.pop("bookings", None)
                row = {
                    "round": number,
                    "variant": name,
                    "ask": ask,
                    "conversationId": conversation,
                    "httpStatus": status,
                    "wallMs": wall,
                    "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "response": payload,
                }
                with open(args.out, "a") as handle:
                    handle.write(json.dumps(row) + "\n")
                print(
                    f"r{number} {name} ask{ask} http={status} {wall / 1000:.1f}s"
                    f" outcome={payload.get('outcome')} wrote={payload.get('bookingsCreated')}"
                    f" rowsForIntent={payload.get('rowsForIntent')} calls={payload.get('modelCalls')}"
                    f" tokens={payload.get('totalTokens')} gapMs={payload.get('commitToReplyMs')}"
                    f" trace={payload.get('traceId')} err={payload.get('error')}",
                    flush=True,
                )
                if status == 429:
                    raise SystemExit("Run limit reached; stopping so no trial is half counted.")


if __name__ == "__main__":
    main()
