// node --test tests/*.test.mjs
// The static SEO pages stay in step with the game list (rebuild with: node scripts/build-pages.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = p => readFileSync(new URL(p, root), "utf8");
const ctx = vm.createContext({});
vm.runInContext(read("parser.js") + "; this.GAMES = GAMES;", ctx);
const { GAMES } = ctx;

test("every game has a page, a homepage link and a sitemap entry", () => {
  const home = read("index.html"), sitemap = read("sitemap.xml");
  for (const g of GAMES) {
    assert.ok(existsSync(new URL(`${g.id}/index.html`, root)), `${g.id}/index.html missing: run node scripts/build-pages.mjs`);
    assert.ok(home.includes(`href="/${g.id}/"`), `index.html .seolinks lacks /${g.id}/`);
    assert.ok(sitemap.includes(`https://mindclub.in/${g.id}/`), `sitemap.xml lacks /${g.id}/`);
  }
});

test("game pages have a title, description, canonical and valid JSON-LD", () => {
  for (const g of GAMES) {
    const html = read(`${g.id}/index.html`);
    assert.match(html, /<title>[^<]{20,90}<\/title>/, g.id);
    assert.match(html, /<meta name="description" content="[^"]{80,200}">/, g.id);
    assert.ok(html.includes(`<link rel="canonical" href="https://mindclub.in/${g.id}/">`), g.id);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
  }
});

test("homepage JSON-LD parses", () => {
  const home = read("index.html");
  const blocks = [...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(blocks.length >= 1);
  for (const [, json] of blocks) JSON.parse(json);
});

test("every public page loads the visit counter", () => {
  for (const p of ["index.html", "privacy.html", "404.html", "games/index.html", "games-like-wordle/index.html", "compare-scores/index.html", ...GAMES.map(g => `${g.id}/index.html`)]) {
    assert.match(read(p), /<script src="\/?track\.js\?v=\d+" defer><\/script>/, p);
  }
});

// Crawlers that don't run scripts, most AI assistants' among them, only see what the HTML itself shows.
test("the front page can be read without running scripts", () => {
  const home = read("index.html");
  assert.match(home, /<div class="authwrap" id="authScreen">/);
  assert.match(home, /classList\.add\("returning"\)/);
  assert.match(read("app.js"), /classList\.remove\("returning"\)/);
  assert.ok(home.includes(`sb-${new URL(read("config.js").match(/supabaseUrl: "([^"]+)"/)[1]).hostname.split(".")[0]}-auth-token`));
});

test("every question in the structured data is on the page, word for word", () => {
  const plain = s => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  for (const p of ["index.html", "compare-scores/index.html", ...GAMES.map(g => `${g.id}/index.html`)]) {
    const html = read(p), body = plain(html.slice(html.indexOf("<body>")));
    let n = 0;
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))
      for (const node of JSON.parse(json)["@graph"] ?? [])
        for (const q of node["@type"] === "FAQPage" ? node.mainEntity : []) {
          n++;
          assert.ok(body.includes(`<h3>${q.name}</h3><p>${q.acceptedAnswer.text}</p>`), `${p}: ${q.name}`);
        }
    assert.ok(n >= 4, p);
  }
});

test("guides and llms.txt are built, linked and name every game", () => {
  const sitemap = read("sitemap.xml"), home = read("index.html"), llms = read("llms.txt");
  for (const p of ["games-like-wordle", "compare-scores"]) {
    const html = read(`${p}/index.html`), title = html.match(/<title>([^<]*)<\/title>/)[1], desc = html.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.ok(title.length >= 20 && title.length <= 90, title); assert.ok(desc.length >= 80 && desc.length <= 200, `${desc.length}`);
    assert.doesNotMatch(title + desc, /\bfree\b/i);
    assert.ok(sitemap.includes(`https://mindclub.in/${p}/`)); assert.ok(home.includes(`href="/${p}/"`)); assert.ok(llms.includes(`https://mindclub.in/${p}/`));
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
  }
  for (const g of GAMES) assert.ok(llms.includes(`https://mindclub.in/${g.id}/`), g.id);
  assert.doesNotMatch(home.match(/<title>([^<]*)/)[1] + home.match(/<meta name="description" content="([^"]*)"/)[1], /\bfree\b/i);
});
