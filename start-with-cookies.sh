#!/bin/sh
# Writes COOKIES_JSON (optional env var) to a file Cobalt can read,
# then starts Cobalt exactly like the official image does.
set -e

if [ -n "$COOKIES_JSON" ]; then
    printf '%s' "$COOKIES_JSON" > /tmp/cookies.json
    echo "[cookies] COOKIES_JSON written to /tmp/cookies.json"
else
    echo "[cookies] COOKIES_JSON not set, starting without cookies"
fi

exec node src/cobalt
