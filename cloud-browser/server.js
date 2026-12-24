import express from "express";
import http from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createProxyServer } from "http-proxy";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const app = express();
const server = http.createServer(app);
const proxy = createProxyServer({ target: "http://127.0.0.1:6080", ws: true, changeOrigin: true });
const port = Number(process.env.PORT || 10000);
const password = process.env.BROWSER_PASSWORD;
const secret = process.env.SESSION_SECRET || password;
const root = dirname(fileURLToPath(import.meta.url));

if (!password) throw new Error("BROWSER_PASSWORD is required");

app.disable("x-powered-by");
app.use(express.json({ limit: "10kb" }));

function token() {
  return createHmac("sha256", secret).update("slungus-cloud-browser").digest("hex");
}
function authorized(req) {
  const supplied = req.headers.cookie?.match(/(?:^|; )slungus_session=([^;]+)/)?.[1];
  if (!supplied) return false;
  const expected = token();
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function requireAuth(req, res, next) {
  if (authorized(req)) return next();
  res.status(401).send("Please sign in to Slungus Cloud Browser.");
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "slungus-cloud-browser", version: "1.0.0" }));
app.get("/api/session", (req, res) => res.json({ authenticated: authorized(req) }));
app.post("/api/login", (req, res) => {
  if (typeof req.body?.password !== "string" || req.body.password !== password) {
    return res.status(401).json({ ok: false, error: "Incorrect password" });
  }
  res.setHeader("Set-Cookie", `slungus_session=${token()}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`);
  res.json({ ok: true });
});
app.post("/api/logout", (_req, res) => {
  res.setHeader("Set-Cookie", "slungus_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
  res.json({ ok: true });
});
app.get("/", async (req, res) => {
  if (!authorized(req)) return res.sendFile(join(root, "public", "login.html"));
  res.sendFile(join(root, "public", "index.html"));
});
app.get("/vnc.html", requireAuth, (_req, res) => res.redirect("/"));
app.use("/novnc", requireAuth, express.static("/usr/share/novnc"));
app.use("/websockify", requireAuth, (_req, res) => res.status(426).send("WebSocket required"));

server.on("upgrade", (req, socket, head) => {
  if (req.url?.startsWith("/websockify") && authorized(req)) {
    proxy.ws(req, socket, head);
  } else {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
  }
});
server.listen(port, "0.0.0.0", () => console.log(`Slungus Cloud Browser listening on ${port}`));