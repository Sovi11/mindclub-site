// node --test tests/*.test.mjs
// Your games (stars), Explore more games and the public /games/ page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const app = read("app.js"), hub = read("games/index.html");
const ctx = vm.createContext({ URL });
vm.runInContext(`${read("parser.js")}\n${read("listed.js")}
${app.match(/const WARMUP = .*\n/)[0]}
this.P = { GAMES, LISTED, CATS, LOGGED_INFO, WARMUP, gamesByCat, gameMatches };`, ctx);
const { GAMES, LISTED, CATS, LOGGED_INFO, WARMUP, gamesByCat, gameMatches } = ctx.P;

function stars({ games = null, mine = [] }){
  const c = vm.createContext({ GAMES: [WARMUP, ...GAMES], S: { profile: { games }, mine: mine.map(game => ({ game })) } });
  vm.runInContext(app.match(/const FRESH_GAMES = [\s\S]*?const shownGames = .*\n/)[0] + "this.out = { ids: starIds(), shown: shownGames().map(g => g.id), max: MAX_STARS };", c);
  return { ids: [...c.out.ids], shown: [...c.out.shown], max: c.out.max };
}

test("listed games: whole, unique, https, in our rules", () => {
  const seen = new Set(GAMES.map(g => g.id).concat(WARMUP.id)), names = new Set(GAMES.map(g => g.name.toLowerCase())), cats = CATS.map(c => c[0]);
  for (const g of LISTED) {
    assert.match(g.id, /^[a-z]{2,20}$/, g.name);
    assert.ok(!seen.has(g.id), `${g.id} used twice`); seen.add(g.id);
    assert.ok(!names.has(g.name.toLowerCase()), `${g.name} listed twice`); names.add(g.name.toLowerCase());
    assert.ok(cats.includes(g.cat), `${g.id}: unknown category ${g.cat}`);
    assert.match(g.url, /^https:\/\//, g.id);
    assert.doesNotMatch(g.url, /linkedin|unlimited/i, g.id);
    assert.ok(g.what.length >= 20 && g.what.length <= 100, `${g.id}: description is ${g.what.length} characters`);
    assert.doesNotMatch(g.what, /\bfree\b/i, g.id);
    assert.equal(g.sym.length, 2, g.id);
  }
});

test("every logged game has a category and a description", () => {
  for (const g of [...GAMES, WARMUP]) {
    assert.ok(CATS.some(c => c[0] === LOGGED_INFO[g.id]?.[0]), `listed.js: add LOGGED_INFO.${g.id}`);
    assert.ok(LOGGED_INFO[g.id][1].length > 15, g.id);
  }
});

test("categories hold every game once and open with four, never logged games alone", () => {
  const cats = gamesByCat(GAMES), all = cats.flatMap(c => c.games.map(g => g.id));
  assert.equal(all.length, GAMES.length + LISTED.length); assert.equal(new Set(all).size, all.length);
  for (const c of cats) {
    assert.equal(c.first.size, 4, c.id);
    assert.ok(c.games.some(g => g.listed && c.first.has(g.id)), c.id);
  }
});

test("search ignores case and accents", () => {
  assert.ok(gameMatches(LISTED.find(g => g.id === "pokedoku"), "POKEMON"));
  assert.ok(gameMatches(GAMES.find(g => g.id === "wordle"), "nyt"));
  assert.ok(!gameMatches(GAMES.find(g => g.id === "wordle"), "chess"));
});

test("stars: new accounts get six games, others start with what they've logged", () => {
  assert.deepEqual(stars({}).ids, ["warmup", "wordle", "connections", "strands", "mini", "queens"]);
  const one = stars({ mine: ["zetamac", "zetamac"] }).ids;
  assert.equal(one[0], "zetamac"); assert.equal(one.length, 6);
  const many = ["wordle", "strands", "pips", "waffle", "worldle", "framed", "nerdle"];
  assert.deepEqual(stars({ mine: many }).ids, many);
});

test("stars: a saved choice wins, an empty one stays empty, and games we can't log never count as logged ones", () => {
  assert.deepEqual(stars({ games: ["framed", "travle"], mine: ["wordle"] }), { ids: ["framed", "travle"], shown: ["framed"], max: 50 });
  assert.deepEqual(stars({ games: [] }).ids, []);
  const limit = +read("supabase/migrations/20261112160956_game_picker_and_suggestions.sql").match(/cardinality\(games\) <= (\d+)/)[1];
  assert.ok(stars({}).max <= limit);
});

test("/games/: every game is in the HTML, listed ones open the maker's site, LinkedIn's are left out", () => {
  const cards = [...hub.matchAll(/<a class="xg[^>]*>/g)].map(m => m[0]);
  const logged = GAMES.filter(g => g.by !== "LinkedIn");
  assert.equal(cards.length, logged.length + LISTED.length, "run node scripts/build-pages.mjs");
  for (const g of LISTED) assert.ok(cards.some(c => c.includes(`href="${g.url}"`) && c.includes('target="_blank" rel="noopener"')), g.id);
  for (const g of logged) assert.ok(cards.some(c => c.includes(`href="/${g.id}/" data-log`)), g.id);
  assert.doesNotMatch(hub.split("<footer")[0], /linkedin/i);
});

test("/games/: title and description", () => {
  const title = hub.match(/<title>([^<]*)<\/title>/)[1], desc = hub.match(/<meta name="description" content="([^"]*)">/)[1];
  assert.ok(title.length >= 20 && title.length <= 90); assert.ok(desc.length >= 80 && desc.length <= 200, `${desc.length}`);
  assert.doesNotMatch(title + desc, /\bfree\b/i);
  for (const [, json] of hub.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
});
