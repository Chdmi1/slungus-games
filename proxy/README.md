# Slungus Proxy

Separate Render web service for `proxy.slungus.net`, powered by Scramjet and a self-hosted Wisp transport.

## Render settings

- Root Directory: `proxy`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`

A separate service entry has been added to the existing root `render.yaml`; the existing Slungus service configuration is preserved.

## Notes

- The service needs HTTPS and WebSocket upgrades.
- Many ordinary websites should work, but some sites block proxy traffic or require DRM that cannot be relayed.
- Render Free services sleep when idle and have resource/bandwidth limits; they are not suitable for guaranteed continuous video streaming.
- Do not add API keys, passwords, or other secrets to this repository.
