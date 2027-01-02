import express from "express";
import helmet from "helmet";
import http from "node:http";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const controllerPath = dirname(require.resolve("@mercuryworkshop/scramjet-controller"));
const libcurlPath = dirname(require.resolve("@mercuryworkshop/libcurl-transport"));
const epoxyPath = dirname(require.resolve("@mercuryworkshop/epoxy-transport"));
const utilsPath = dirname(require.resolve("@mercuryworkshop/scramjet-utils"));
const app = express();
const server = http.createServer(app);
const port = Number(process.env.PORT || 10000);

// Use direct DNS queries instead of the container's OS getaddrinfo resolver.
// This avoids intermittent ENOTFOUND failures for hosts such as googlevideo.com.
wisp.options.dns_method = "resolve";
wisp.options.dns_servers = ["1.1.1.1", "1.0.0.1"];
wisp.options.dns_result_order = "ipv4first";

app.disable("x-powered-by");
app.use((req,res,next)=>{
  res.setHeader("Cross-Origin-Opener-Policy","same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy","require-corp");
  res.setHeader("Cross-Origin-Resource-Policy","same-origin");
  // Permit the published Google Sites origin to frame the proxy.
  res.setHeader("Content-Security-Policy","frame-ancestors 'self' https://sites.google.com");
  if(req.path==="/sw.js" || req.path==="/app.js" || req.path==="/") res.setHeader("Cache-Control","no-cache");
  next();
});
app.use(helmet({
  contentSecurityPolicy:false,
  crossOriginEmbedderPolicy:false,
  crossOriginOpenerPolicy:false,
  xFrameOptions:false
}));
app.get("/health",(_req,res)=>res.json({ok:true,service:"slungus-proxy",version:"1.0.4"}));
app.use("/scramjet/",express.static(scramjetPath,{fallthrough:false}));
app.use("/controller/",express.static(controllerPath,{fallthrough:false}));
app.use("/utils/",express.static(utilsPath,{fallthrough:false}));
app.use("/libcurl/",express.static(libcurlPath,{fallthrough:false}));
app.use("/epoxy/",express.static(epoxyPath,{fallthrough:false}));
app.use(express.static(join(__dirname,"public"),{extensions:["html"],maxAge:"1h"}));
app.use((_req,res)=>res.status(404).type("text").send("Not found"));
server.on("upgrade",(req,socket,head)=>{
  const pathname=new URL(req.url||"/","http://localhost").pathname;
  if(pathname==="/wisp/") { req.url=pathname; wisp.routeRequest(req,socket,head); }
  else socket.end();
});
server.listen(port,"0.0.0.0",()=>console.log(`Slungus Proxy listening on ${port}`));
