# Slungus Proxy

Separate Render service intended for `proxy.slungus.net`.

## Current status

This commit adds the isolated Node/Express service, health endpoint, and branded interface preview. **It is not yet a working browsing proxy**: the Scramjet controller, service-worker assets, and Wisp transport still need to be integrated and tested before enabling navigation.

## Render settings

- Root Directory: `proxy`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`

Do not add credentials or API keys to this repository.
