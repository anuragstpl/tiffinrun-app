#!/usr/bin/env python3
"""Evaluate JavaScript in the app's WKWebView on the iOS simulator (debug builds only), through
ios_webkit_debug_proxy (Safari's Web Inspector protocol). The iOS twin of cdp.py.
Usage: wk.py <js expression>   (prints the JSON result; promises are awaited)
WK_DEBUG=1 prints the protocol traffic to stderr."""
import json
import os
import signal
import sys
import time
import urllib.request

import websocket  # pip install websocket-client

PORT = 9222
DEBUG = os.environ.get("WK_DEBUG") == "1"
LIMIT = int(os.environ.get("WK_LIMIT", "200"))


def log(*a):
    if DEBUG:
        print("[wk]", *a, file=sys.stderr, flush=True)


def give_up(*_):
    print(f"EXCEPTION no answer within {LIMIT} s")
    sys.exit(0)


signal.signal(signal.SIGALRM, give_up)
signal.alarm(LIMIT)


def pages():
    try:
        return json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json", timeout=5))
    except Exception as e:
        log("json:", e)
        return []


page = None
for _ in range(20):
    ps = [p for p in pages() if p.get("webSocketDebuggerUrl")]
    log("pages:", [(p.get("url"), p.get("title")) for p in ps])
    app = [p for p in ps if p.get("url", "").startswith(("tauri://", "http://tauri.localhost"))]
    if app or ps:
        page = (app or ps)[0]
        break
    time.sleep(1)
if not page:
    print("EXCEPTION no inspectable page (is the app running a debug build?)")
    sys.exit(0)

ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=10, suppress_origin=True)
log("connected", page["webSocketDebuggerUrl"])

# WebKit announces the page as a target (iOS 13+); wait for it, then talk through it.
target, paused = None, False
end = time.time() + 8
while time.time() < end and not target:
    try:
        m = json.loads(ws.recv())
    except websocket.WebSocketTimeoutException:
        break
    except Exception as e:
        log("recv:", e)
        break
    log("<-", str(m)[:300])
    if m.get("method") == "Target.targetCreated":
        info = m["params"]["targetInfo"]
        if info.get("type", "page") in ("page", "web-page"):
            target, paused = info["targetId"], info.get("isPaused", False)
log("target:", target, "paused:", paused)
ws.settimeout(LIMIT)

seq = [0]


def call(method, params=None):
    seq[0] += 1
    inner = {"id": seq[0], "method": method, "params": params or {}}
    if target:
        seq[0] += 1
        ws.send(json.dumps({"id": seq[0], "method": "Target.sendMessageToTarget",
                            "params": {"targetId": target, "message": json.dumps(inner)}}))
    else:
        ws.send(json.dumps(inner))
    log("->", method)
    while True:
        m = json.loads(ws.recv())
        if m.get("method") == "Target.dispatchMessageFromTarget":
            m = json.loads(m["params"]["message"])
        if m.get("id") == inner["id"]:
            return m
        if m.get("error"):
            log("<- error", str(m)[:300])
            return m


if paused:
    seq[0] += 1
    ws.send(json.dumps({"id": seq[0], "method": "Target.resume", "params": {"targetId": target}}))

expr = sys.argv[1]
r = call("Runtime.evaluate", {"expression": f"Promise.resolve(({expr}))", "objectGroup": "wk"})
res = r.get("result", {})
if r.get("error") or res.get("wasThrown"):
    print("EXCEPTION", json.dumps(r.get("error") or res.get("result"))[:800])
    sys.exit(0)
oid = res.get("result", {}).get("objectId")
if not oid:
    print(json.dumps(res.get("result", {}).get("value")))
    sys.exit(0)
r = call("Runtime.awaitPromise", {"promiseObjectId": oid, "returnByValue": True})
res = r.get("result", {})
if r.get("error") or res.get("wasThrown"):
    print("EXCEPTION", json.dumps(r.get("error") or res.get("result"))[:800])
else:
    print(json.dumps(res.get("result", {}).get("value")))
