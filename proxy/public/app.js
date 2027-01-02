const input=document.getElementById("address");
const form=document.getElementById("searchForm");
const statusEl=document.getElementById("status");
const frameHost=document.getElementById("browserHost");
// Restore the previous Libcurl transport as the default. Epoxy remains available via ?transport=epoxy.
const transportMode=new URLSearchParams(location.search).get("transport")==="epoxy"?"epoxy":"libcurl";
let controller,frame;
function status(message,good=false){statusEl.textContent=message;statusEl.dataset.good=String(good);}
function normalize(value){
 value=value.trim(); if(!value)return "";
 if(/^[a-z][a-z0-9+.-]*:\/\//i.test(value))return value;
 if(value.includes(".")&&!/\s/.test(value))return "https://"+value;
 return "https://www.google.com/search?q="+encodeURIComponent(value);
}
async function waitForSW(registration){
 if(navigator.serviceWorker.controller)return navigator.serviceWorker.controller;
 return new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(controller)=>{
   if(settled||!controller)return;
   settled=true;
   clearTimeout(timer);
   navigator.serviceWorker.removeEventListener("controllerchange",onChange);
   resolve(controller);
  };
  const onChange=()=>finish(navigator.serviceWorker.controller);
  const timer=setTimeout(()=>{
   if(settled)return;
   settled=true;
   navigator.serviceWorker.removeEventListener("controllerchange",onChange);
   reject(new Error("Service worker did not take control. Try reloading the page."));
  },20000);
  // Listen before checking again to avoid missing a fast controllerchange event.
  navigator.serviceWorker.addEventListener("controllerchange",onChange);
  finish(navigator.serviceWorker.controller);
  if(registration.active && navigator.serviceWorker.controller) finish(navigator.serviceWorker.controller);
 });
}
async function init(){
 status("Starting secure browser engine ("+transportMode+")…");
 const registration=await navigator.serviceWorker.register("/sw.js",{scope:"/"});
 const sw=await waitForSW(registration);
 const wisp=(location.protocol==="https:"?"wss:":"ws:")+"//"+location.host+"/wisp/";
 let transport;
 if(transportMode==="epoxy"){
  const {default:EpoxyClient}=await import("/epoxy/index.mjs");
  transport=new EpoxyClient({wisp});
 }else{
  const {default:LibcurlClient}=await import("/libcurl/index.mjs");
  transport=new LibcurlClient({wisp});
 }
 if(typeof transport.init==="function") await transport.init();
 controller=new window.$scramjetController.Controller({serviceworker:sw,transport,config:{
  prefix:"/~/sj/",scramjetPath:"/scramjet/scramjet.js",
  injectPath:"/controller/controller.inject.js",wasmPath:"/scramjet/scramjet.wasm"
 }});
 await controller.wait();
 setInterval(()=>navigator.serviceWorker.controller?.postMessage("keepalive"),15000);
 frame=controller.createFrame();
 frame.element.id="proxyFrame";
 frame.element.allow="fullscreen; autoplay; encrypted-media; picture-in-picture";
 frame.element.referrerPolicy="no-referrer";
 frameHost.replaceChildren(frame.element);
 status("Proxy ready • "+transportMode.toUpperCase()+" transport",true);
}
async function navigate(value){
 const url=normalize(value);if(!url)return;input.value=url;
 try{if(!controller)await init();frame.go(url);status("Loading "+new URL(url).hostname,true);}
 catch(error){console.error(error);status(error.message||"Could not start proxy");}
}
form.addEventListener("submit",e=>{e.preventDefault();navigate(input.value);});
document.querySelectorAll("[data-url]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.url)));
document.getElementById("back").addEventListener("click",()=>frame?.back());
document.getElementById("forward").addEventListener("click",()=>frame?.forward());
document.getElementById("reload").addEventListener("click",()=>frame?.reload());
document.getElementById("home").addEventListener("click",()=>{frameHost.replaceChildren();frame=null;input.value="";status("Ready");});
init().catch(error=>{console.error(error);status("Engine startup failed: "+(error.message||"unknown error"));});
