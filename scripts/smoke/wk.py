#!/usr/bin/env python3
"""Evaluate JavaScript in the app's WKWebView on the iOS simulator (debug builds only), through
ios_webkit_debug_proxy (Safari's Web Inspector protocol). The iOS twin of cdp.py.
Usage: wk.py <js expression>   (prints the JSON result; promises are awaited)"""
import json
import sys
import time
import urllib.request

import websocket  # pip install websocket-client

PORT = 9222


def pages():
    try:
        return json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json", timeout=5))
    except Exception:
        return []


def pick():
    for _ in range(30):
        ps = [p for p in pages() if p.get("webSocketDebuggerUrl")]
        app = [p for p in ps if p.get("url", "").startswith(("tauri://", "http://tauri.localhost"))]
        if app or ps:
            return (app or ps)[0]
        time.sleep(1)
    print("EXCEPTION no inspectable page (is the app running a debug build?)")
    sys.exit(0)


page = pick()
ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=240, suppress_origin=True)

target = None
paused = False
ws.settimeout(2)
try:  # WebKit announces the page as a target first (iOS 13+); older versions take commands directly
    while True:
        m = json.loads(ws.recv())
        if m.get("method") == "Target.targetCreated":
            info = m["params"]["targetInfo"]
            if info.get("type") in ("page", "web-page", None) or target is None:
                target, paused = info["targetId"], info.get("isPaused", False)
except Exception:
    pass
ws.settimeout(240)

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
    want = inner["id"]
    while True:
        m = json.loads(ws.recv())
        if m.get("method") == "Target.dispatchMessageFromTarget":
            m = json.loads(m["params"]["message"])
        if m.get("id") == want:
            return m


if paused:
    call("Inspector.initialized")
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
