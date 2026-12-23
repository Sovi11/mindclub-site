// Checks that every link in listed.js still opens the game it should:  node scripts/check-listed.mjs
// Small game sites close, move, or get taken over (one well-known film game's address now shows gambling ads), so
// run this now and then and open anything it flags in a browser. "blocked" only means the site refuses scripts.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({ URL });
vm.runInContext(readFileSync(new URL("../listed.js", import.meta.url), "utf8") + "; this.LISTED = LISTED;", ctx);
const host = u => new URL(u).hostname.replace(/^www\./, "");
const SPAM = /\b(slot gacor|gacor|togel|judi|casino|sportsbook|betting|domain is for sale|buy this domain|parked free)\b/i;

async function check(g){
  try {
    const r = await fetch(g.url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0 (link check)", "Accept-Language": "en" } });
    const html = await r.text(), title = (html.match(/<title[^>]*>([^<]*)/i)?.[1] || "").trim().slice(0, 70);
    const spam = html.replace(/<script[\s\S]*?<\/script>/gi, "").match(SPAM)?.[0];
    if([401, 403, 429].includes(r.status)) return ["blocked", `HTTP ${r.status}`];
    if(!r.ok) return ["BROKEN", `HTTP ${r.status}`];
    if(host(r.url) !== host(g.url)) return ["MOVED", r.url];
    if(spam) return ["LOOK", `mentions "${spam}" | ${title}`];
    return ["ok", title];
  } catch(e) { return ["BROKEN", e.cause?.code || e.message]; }
}
const queue = [...ctx.LISTED], out = [];
await Promise.all(Array.from({ length: 10 }, async () => { while(queue.length){ const g = queue.shift(); out.push([g, ...await check(g)]); } }));
out.sort((a, b) => (a[1] === "ok") - (b[1] === "ok") || a[0].id.localeCompare(b[0].id));
for(const [g, state, info] of out) console.log(`${state.padEnd(8)}${g.name.padEnd(24)}${g.url}  ${info}`);
const bad = out.filter(x => /^[A-Z]/.test(x[1]));
console.log(`\n${out.length} games, ${bad.length} to look at, ${out.filter(x => x[1] === "blocked").length} blocked`);
process.exitCode = bad.length ? 1 : 0;
