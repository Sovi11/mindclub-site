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
  for (const p of ["index.html", "privacy.html", "404.html", "games/index.html", ...GAMES.map(g => `${g.id}/index.html`)]) {
    assert.match(read(p), /<script src="\/?track\.js\?v=\d+" defer><\/script>/, p);
  }
});
