// node --test tests/*.test.mjs
// Pure functions from the site, pulled out of app.js and run with stand-in state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const fn = name => app.match(new RegExp(`function ${name}\\([^)]*\\)\\{[\\s\\S]*?\\n\\}\\n`))[0];

function board({ me = "me", follow = [], rows = [] }) {
  const ctx = vm.createContext({
    FAIL: 1000000000,
    S: { user: { id: me }, board: rows },
    following: () => follow.map(id => ({ user_id: id })),
    nameOf: id => id,
  });
  vm.runInContext(fn("weekBoard") + "; this.out = weekBoard();", ctx);
  return Object.fromEntries(ctx.out.map(x => [x.uid, { rank: x.rank, wins: x.wins, compared: x.compared, played: x.played }]));
}
const r = (user_id, game, day, score, revealed = true) => ({ user_id, game, day, score, revealed });

test("best score on a shared puzzle wins; ties share", () => {
  const b = board({ follow: ["a", "b"], rows: [
    r("me", "wordle", "2026-11-16", 3), r("a", "wordle", "2026-11-16", 4), r("b", "wordle", "2026-11-16", 3),
    r("me", "zip", "2026-11-16", 40), r("a", "zip", "2026-11-16", 18),
  ] });
  assert.equal(b.me.wins, 1); assert.equal(b.b.wins, 1); assert.equal(b.a.wins, 1);
  assert.equal(b.me.compared, 2); assert.equal(b.a.compared, 2);
  assert.equal(b.me.rank, 1); assert.equal(b.a.rank, 1);
});

test("hidden scores and solo puzzles don't count", () => {
  const b = board({ follow: ["a"], rows: [
    r("a", "queens", "2026-11-17", null, false),   // I didn't play it: hidden
    r("me", "tango", "2026-11-17", 90),             // nobody to compare with
  ] });
  assert.equal(b.a.wins, 0); assert.equal(b.a.played, 1);
  assert.equal(b.me.wins, 0); assert.equal(b.me.compared, 0); assert.equal(b.me.played, 1);
});

test("a failed puzzle never wins, even when everyone failed", () => {
  const b = board({ follow: ["a"], rows: [r("me", "wordle", "2026-11-17", 1e9), r("a", "wordle", "2026-11-17", 1e9)] });
  assert.equal(b.me.wins + b.a.wins, 0);
});

test("ranks: more wins first, equal wins share a rank", () => {
  const b = board({ follow: ["a", "b"], rows: [
    r("me", "wordle", "2026-11-16", 3), r("a", "wordle", "2026-11-16", 2),
    r("me", "wordle", "2026-11-17", 4), r("a", "wordle", "2026-11-17", 2),
    r("b", "mini", "2026-11-17", 50), r("me", "mini", "2026-11-17", 60),
  ] });
  assert.deepEqual([b.a.rank, b.b.rank, b.me.rank], [1, 2, 3]);
});

test("Challenge button only for people who follow you", () => {
  const src = app.match(/function personRow\([\s\S]*?\n\}\n/)[0];
  const ctx = vm.createContext({ S: { user: { id: "me" } }, peopleTab: "following", esc: s => s, avatar: () => "" });
  vm.runInContext(src, ctx);
  const row = p => vm.runInContext(`personRow(${JSON.stringify(p)})`, ctx);
  assert.match(row({ user_id: "a", display_name: "A", handle: "a", follows_me: true, i_follow: true }), /data-chwith="a"/);
  assert.doesNotMatch(row({ user_id: "b", display_name: "B", handle: "b", follows_me: false, i_follow: true }), /data-chwith/);
  assert.doesNotMatch(row({ user_id: "me", display_name: "Me", handle: "me", follows_me: true }), /data-chwith/);
});

function progress(game, rows) {
  const consts = ["HIGH_WINS", "TIMED", "UNITS", "FAIL_AS"].map(n => app.match(new RegExp(`const ${n} = [\\s\\S]*?;`))[0]).join("\n");
  const ctx = vm.createContext({ FAIL: 1000000000, rows, game });
  vm.runInContext(`${consts}\n${fn("progressOf")}\n${fn("progNum")}; this.out = progressOf(rows, game); this.num = (v, u) => progNum(v, game, u);`, ctx);
  return ctx;
}
const plays = (...scores) => scores.map((score, i) => ({ day: `2026-12-${String(i + 1).padStart(2, "0")}`, score, label: String(score) }));

test("progress: higher-is-better games improve as points rise", () => {
  const { out, num } = progress("krillion", plays(-200, -220, -240, -300, -320, -340));
  assert.equal(out.k, 3); assert.equal(out.first, 220); assert.equal(out.last, 320); assert.equal(out.gain, 100);
  assert.equal(out.best.v, 340); assert.equal(num(out.gain), "100 pts");
});

test("progress: failing more never looks like improving", () => {
  const { out } = progress("wordle", plays(6, 5, 4, 5, 4, 1000000000, 5, 4, 6, 1000000000, 4));
  assert.equal(out.k, 5); assert.ok(out.gain < 0); assert.equal(out.best.v, 4);
  assert.equal(progress("wordle", plays(1000000000)).out.best, undefined);
  const q = progress("quordle", plays(20, 1000000000, 22)).out;
  assert.equal(q.average, 21); assert.equal(q.failed, 1); assert.equal(q.plays.length, 3);
});

test("progress: fewer guesses is better", () => {
  const { out, num } = progress("wordle", plays(5, 5, 5, 4, 4, 3));
  assert.equal(out.k, 3);
  assert.ok(out.gain > 0); assert.equal(num(out.last), "3.7 guesses"); assert.equal(num(1), "1 guess"); assert.equal(out.best.v, 3);
});

test("progress: times read as minutes, retries in Hollow Chess don't swamp them, and few plays give no trend", () => {
  const { out, num } = progress("hollowchess", plays(95, 100080));
  assert.deepEqual([...out.ok.map(p => p.v)], [95, 80]); assert.equal(num(80), "1:20"); assert.equal(out.k, undefined);
});

test("the score form: every mode it offers reads back as the same game, mode and score", () => {
  const ctx = vm.createContext({});
  const line = n => app.match(new RegExp(`const ${n} = .*`))[0];
  vm.runInContext(`${readFileSync(new URL("../parser.js", import.meta.url), "utf8")}
${["TYPED_MODES", "typedText", "typedGameIn"].map(line).join("\n")}
this.out = Object.entries(TYPED_MODES).flatMap(([id, ms]) => ms.flatMap(m => ["0", "5", "36", "120"].map(n => { const p = parse(typedText(id, n, m)); return [id, m, +n, p?.game, p?.mode, -p?.score]; })));
this.about = typedGameIn;`, ctx);
  assert.equal(ctx.out.length, 32);
  for (const [id, m, n, game, mode, score] of ctx.out) assert.deepEqual([game, mode, score + 0], [id, m, n], `${id} ${m} ${n}`);
  assert.equal(ctx.about("https://www.chess.com/puzzles/rush/someone/7SPa7Q"), "puzzlerush");
  assert.equal(ctx.about("https://hollowchess.com/#daily"), null);
});

/* ---------- warm-up and the guest funnel ---------- */
function warmCtx(){
  const ctx = vm.createContext({ Math });
  const line = re => app.match(re)[0];
  vm.runInContext([line(/const hashText = .*\n/), line(/const WARMUP = .*\n/), line(/const WARM_N = .*\n/), fn("warmGrid"),
    line(/const warmResult = .*\n/), "this.W = { WARMUP, warmGrid, warmResult };"].join("\n"), ctx);
  return ctx.W;
}
const migration = readFileSync(new URL("../supabase/migrations/20261221123849_warmup_and_guest_first.sql", import.meta.url), "utf8");

test("warm-up: the grid is 1 to 16 once each, the same all day and different the next", () => {
  const { warmGrid } = warmCtx(), seen = new Set();
  for (let i = 1; i <= 28; i++) {
    const g = [...warmGrid(`2026-12-${String(i).padStart(2, "0")}`)];
    assert.deepEqual([...g].sort((a, b) => a - b), Array.from({ length: 16 }, (_, k) => k + 1));
    seen.add(g.join());
  }
  assert.equal(seen.size, 28);
  assert.equal(warmGrid("2026-12-21").join(), warmGrid("2026-12-21").join());
});

test("warm-up: scores are tenths of a second, inside what the database accepts", () => {
  const { WARMUP, warmResult } = warmCtx();
  assert.deepEqual({ ...warmResult(14234) }, { game: "warmup", label: "14.2s", score: 142 });
  const [, lo, hi] = migration.match(/\('warmup', (\d+), (\d+)\)/).map(Number);
  for (const ms of [0, 5, 14234, 9e9]) { const { score } = warmResult(ms); assert.ok(score >= lo && score <= hi, `${ms} -> ${score}`); }
  assert.match(WARMUP.id, /^[a-z]{2,20}$/);
});

test("every event the site counts is accepted by count_visit", () => {
  const track = readFileSync(new URL("../track.js", import.meta.url), "utf8");
  const sent = [...app.matchAll(/mcCount\?\.\("(\w+)"\)/g)].map(m => m[1]).concat(track.match(/"(try_guest|google|email|extension|cta)"/g).map(s => s.slice(1, -1)));
  assert.ok(sent.includes("guest_first") && sent.includes("warm_done"));
  const allowed = migration.match(/if ev not in \(([\s\S]*?)\)/)[1];
  for (const ev of sent) assert.ok(allowed.includes(`'${ev}'`), `count_visit drops ${ev}`);
});
