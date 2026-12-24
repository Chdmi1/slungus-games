FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates chromium xvfb fluxbox x11vnc novnc websockify \
    fonts-liberation fonts-noto-color-emoji dbus-x11 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY entrypoint.sh ./
COPY public ./public
RUN chmod +x /app/entrypoint.sh

ENV DISPLAY=:0
EXPOSE 10000
CMD ["/app/entrypoint.sh"]
