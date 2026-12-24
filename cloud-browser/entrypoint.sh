#!/bin/sh
set -eu

: "${BROWSER_PASSWORD:?Set BROWSER_PASSWORD in Render environment variables}"

Xvfb :0 -screen 0 1280x800x24 -ac +extension GLX +render -noreset &
sleep 2
fluxbox >/tmp/fluxbox.log 2>&1 &
x11vnc -display :0 -forever -shared -rfbport 5900 -localhost -nopw >/tmp/x11vnc.log 2>&1 &
novnc_proxy --listen 6080 --vnc localhost:5900 --web /usr/share/novnc >/tmp/novnc.log 2>&1 &

sleep 2
chromium --no-sandbox --disable-dev-shm-usage --disable-gpu --disable-software-rasterizer \
  --no-first-run --no-default-browser-check --password-store=basic \
  --user-data-dir=/tmp/slungus-chromium --start-maximized \
  "https://www.google.com" >/tmp/chromium.log 2>&1 &

exec node /app/server.js