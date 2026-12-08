// Canjea el token de corta vida (META_ACCESS_TOKEN) por uno de ~60 días y lo guarda en .env. No imprime secretos.
import { readFileSync, writeFileSync } from "node:fs";
const env = Object.fromEntries(readFileSync(".env","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.slice(0,l.indexOf("=")),l.slice(l.indexOf("=")+1)]));
const u = new URL("https://graph.facebook.com/v21.0/oauth/access_token");
u.search = new URLSearchParams({grant_type:"fb_exchange_token",client_id:env.META_APP_ID,client_secret:env.META_APP_SECRET,fb_exchange_token:env.META_ACCESS_TOKEN});
const r = await fetch(u); const j = await r.json();
if (!j.access_token) { console.error("Error:", j.error?.message ?? r.status); process.exit(1); }
env.META_ACCESS_TOKEN = j.access_token;
writeFileSync(".env", Object.entries(env).map(([k,v])=>`${k}=${v}`).join("\n")+"\n", {mode:0o600});
console.log("Token extendido. Vence en ~", Math.round((j.expires_in??0)/86400), "días");
