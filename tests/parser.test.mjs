// node --test tests/*.test.mjs
// Share texts below are real ones people posted (Mastodon / Lemmy, 2025-2026), or built from the
// game's own share code where noted. They pin the parser and the puzzle-number calendars.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
vm.runInContext(readFileSync(new URL("../parser.js", import.meta.url), "utf8") + "; this.P = { GAMES, SAMPLES, FAIL, parse, puzzleDate, forDay };", ctx);
const { GAMES, SAMPLES, FAIL, parse, puzzleDate, forDay } = ctx.P;
const p = t => { const r = parse(t); return r && { game: r.game, label: r.label, score: r.score, puzzle: r.puzzle ?? null, date: r.date ?? null }; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dateOf = t => ymd(puzzleDate(parse(t)));

test("every game has a unique id, symbol and a parser-friendly id", () => {
  assert.equal(new Set(GAMES.map(g => g.id)).size, GAMES.length);
  assert.equal(new Set(GAMES.map(g => g.sym)).size, GAMES.length);
  for (const g of GAMES) assert.match(g.id, /^[a-z]{2,20}$/, "results.game check constraint");
});

test("existing samples still parse to their own game", () => {
  for (const [name, text] of Object.entries(SAMPLES)) assert.ok(parse(text), name);
});

test("Quordle", () => {
  assert.deepEqual(p("🙂 Daily Quordle 1758\n3️⃣6️⃣\n7️⃣5️⃣\nm-w.com/games/quordle/"),
    { game: "quordle", label: "3·6·7·5", score: 21, puzzle: "1758", date: null });
  assert.deepEqual(p("🙂 Daily Quordle 1394\n8️⃣6️⃣\n4️⃣🟥\nm-w.com/games/quordle/\n⬜⬜⬜"),
    { game: "quordle", label: "8·6·4·✗", score: FAIL, puzzle: "1394", date: null });
  assert.equal(parse("Daily Sequence Quordle 1758\n3️⃣6️⃣\n7️⃣🔟"), null);
  assert.equal(parse("🥵 Daily Extreme 300\n3️⃣6️⃣\n7️⃣5️⃣"), null);
  assert.equal(dateOf("🙂 Daily Quordle 1426\n4️⃣7️⃣\n3️⃣6️⃣\nm-w.com/games/quordle/"), "2025-12-20");
  assert.equal(dateOf("🙂 Daily Quordle 1758\n3️⃣6️⃣\n7️⃣5️⃣"), "2026-11-17");
});

test("Octordle", () => {
  assert.deepEqual(p("Daily Octordle #1426\n🔟3️⃣\n9️⃣6️⃣\n8️⃣2️⃣\n7️⃣4️⃣\nScore: 49"),
    { game: "octordle", label: "Score 49", score: 49, puzzle: "1426", date: null });
  assert.equal(p("Daily Octordle #1619\n7️⃣8️⃣\n6️⃣🟥\n9️⃣🕚\n5️⃣🔟\nScore: 68").score, FAIL);   // built from the game's code
  assert.equal(parse("Daily Sequence Octordle #1426\n🔟3️⃣\nScore: 70"), null);
  assert.equal(dateOf("Daily Octordle #1692\n…\nScore: 60"), "2026-09-12");
});

test("Waffle", () => {
  const ok = "#waffle1762 5/5\n\n🟩🟩🟩🟩🟩\n🟩⭐🟩⭐🟩\n🟩🟩⭐🟩🟩\n🟩⭐🟩⭐🟩\n🟩🟩🟩🟩🟩\n\n🔥 streak: 536\n👑 #waffleroyalty\nwafflegame.net";
  assert.deepEqual(p(ok), { game: "waffle", label: "5/5 ★", score: -5, puzzle: "1762", date: null });
  assert.equal(p("#waffle1761 0/5\n\n🟩\n\n🔥 streak: 1\nwafflegame.net").score, 0);
  assert.equal(p("#waffle1694 X/5\n\n🟩⬛🟩⬛🟩\n\n💔 streak: 0\nwafflegame.net").score, FAIL);
  assert.equal(parse("#deluxewaffle232 1/5\n\nwafflegame.net/deluxe"), null);
  assert.equal(dateOf(ok), "2026-11-18");
  assert.equal(dateOf("#waffle1692 3/5"), "2026-09-09");
});

test("Worldle", () => {
  const ok = "#Worldle #1762 (18.11.2026) 1/6 (100%)\n🔥 Current Win Streak: 3 days\n🟩🟩🟩🟩🟩🎉\nhttps://worldle.teuteuf.fr/share";
  assert.deepEqual(p(ok), { game: "worldle", label: "1/6", score: 1, puzzle: "1762", date: null });
  assert.equal(p("#Worldle #1761 (17.11.2026) X/6 (93%)\n🔥 Current Win Streak: 0 days").score, FAIL);
  assert.equal(p("#Worldle #1760 (16.11.2026) 4/6 (100%)\n🔥 Aktuelle Siegesserie: 2 Tage").score, 4);
  assert.equal(parse("Wordle 1,606 3/6").game, "wordle");   // not confused with Worldle
  assert.equal(dateOf(ok), "2026-11-18");
  assert.equal(dateOf("#Worldle #1706 (23.09.2026) 2/6 (100%)"), "2026-09-23");
});

test("Globle", () => {
  const ok = "🌎 Nov 18, 2026 🌍\n🔥 50 | Avg. Guesses: 5.82\n⬜🟧🟥🟥🟩 = 5\n\nhttps://globle-game.com\n#globle";
  assert.deepEqual(p(ok), { game: "globle", label: "5 guesses", score: 5, puzzle: null, date: "2026-11-18" });
  assert.equal(p("🌎 Nov 14, 2026 🌍\n🔥 1 | Avg. Guesses: 20\n🟨🟨🟧🟧🟨🟥🟧🟧\n🟧🟧🟧🟥🟧🟥🟥🟥\n🟥🟥🟥🟩 = 20\n\nhttps://globle-game.com/\n#globle").score, 20);
  assert.equal(p("🌎 Mar 3, 2026 🌍\n🔥 2 | Avg. Guesses: 3\n🟩 = 1\n#globle").label, "1 guess");
  assert.equal(parse("🌎 Nov 18, 2026 🌍\n🔥 0 | Avg. Guesses: 0\n-- = --\n#globle"), null);   // from the game's code
  assert.equal(dateOf(ok), "2026-11-18");
});

test("Framed", () => {
  assert.deepEqual(p("Framed #1713\n🎥 🟥 🟥 🟥 🟥 🟩 ⬛\n\nhttps://framed.wtf"),
    { game: "framed", label: "5/6", score: 5, puzzle: "1713", date: null });
  assert.equal(p("#Framed #1713\n🎥 🟥 🟥 🟥 🟥 🟩 ⬛\n\nhttps://framed.wtf").score, 5);
  assert.equal(p("Framed #1099\n🎥 🟥 🟥 🟥 🟥 🟥 🟥\n\nhttps://framed.wtf").score, FAIL);
  assert.equal(parse("Framed - One Frame Challenge #500\n🎥 🟩\n\nhttps://framed.wtf/one-frame"), null);
  assert.equal(parse("Framed - Poster Challenge #200\n🎥 🟥 🟩\n\nhttps://framed.wtf/poster"), null);
  assert.equal(dateOf("Framed #1713\n🎥 🟩"), "2026-11-18");
  assert.equal(dateOf("Framed #1099\n🎥 🟩"), "2025-03-14");
  assert.equal(dateOf("Framed #742\n🎥 🟩"), "2024-03-22");
});

test("Nerdle", () => {
  const ok = "nerdlegame 1764 4/6\n\n⬛⬛⬛⬛🟩🟩🟪🟪\n🟪🟪🟩🟩🟩🟩🟪⬛\n🟩🟪🟩🟩🟩🟩🟩⬛\n🟩🟩🟩🟩🟩🟩🟩🟩";
  assert.deepEqual(p(ok), { game: "nerdle", label: "4/6", score: 4, puzzle: "1764", date: null });
  assert.equal(p("nerdlegame 1762 X/6\n\n⬛").score, FAIL);   // assumed format, no real lost share found
  for (const v of ["mini nerdlegame 1764 3/6", "micro nerdlegame 1764 2/6", "speed nerdlegame 1764 solved in 1m 2s!", "binerdle 300 3&5/7"])
    assert.equal(parse(v), null, v);
  assert.equal(dateOf(ok), "2026-11-18");
  assert.equal(dateOf("nerdlegame 1425 3/6"), "2025-12-14");
  assert.equal(dateOf("nerdlegame 1627 3/6"), "2026-07-04");
});

test("Hollow Chess", () => {
  // Text built exactly as hollowchess.com's shareDaily() writes it.
  const clean = "Hollow Chess Daily #4: solved first try in 1:23. It is mate in 2, and the board itself can move. Beat my time:";
  assert.deepEqual(p(clean), { game: "hollowchess", label: "1:23 · first try", score: 83, puzzle: "4", date: null });
  const retry = p("Hollow Chess Daily #4: solved in 0:58. It is a king alone on an island, mate in 3. Beat my time:");
  assert.equal(retry.label, "0:58"); assert.equal(retry.score, 100058);
  assert.ok(p(clean).score < retry.score, "a first-try solve ranks above a faster solve with retries");
  assert.equal(p("Hollow Chess Daily #9: solved in 75:02. It is mate in 2. Beat my time:").score, 100000 + 75 * 60 + 2);
  assert.equal(parse("Hollow Chess Daily #4: mate in 2, and the board itself can move. Everyone gets the same puzzle today:"), null);
  assert.equal(dateOf("Hollow Chess Daily #1: solved in 1:00."), "2026-11-21");
  assert.equal(dateOf("Hollow Chess Daily #4: solved in 1:00."), "2026-11-24");
});

test("Fold Call or Jam", () => {
  // Text built exactly as foldcalljam.com's shareText() writes it.
  const hit = "♠ Fold Call Jam №182 ✅ matched the table (62% agreed with me)\nhttps://foldcalljam.com";
  const miss = "♠ Fold Call Jam №182 ❌ went my own way\nhttps://foldcalljam.com";
  assert.deepEqual(p(hit), { game: "foldcalljam", label: "Matched", score: 0, puzzle: "182", date: null });
  assert.deepEqual(p(miss), { game: "foldcalljam", label: "No match", score: FAIL, puzzle: "182", date: null });
  assert.equal(parse("Fold Call or Jam: play the hand of the day at https://foldcalljam.com"), null);
  assert.equal(dateOf(hit), "2026-12-29");
  assert.equal(dateOf("♠ Fold Call Jam №1 ✅ matched the table"), "2026-07-01");
});

test("the Mini keeps its printed date as the puzzle, and reads h:mm:ss", () => {
  assert.deepEqual(p("I solved the 1/3/2024 New York Times Mini Crossword in 0:49!"),
    { game: "mini", label: "0:49", score: 49, puzzle: "2024-01-03", date: "2024-01-03" });
  assert.equal(dateOf("I solved the 11/30/2026 New York Times Mini Crossword in 1:02!"), "2026-11-30");
  assert.deepEqual(p("I solved the 11/29/2026 New York Times Mini Crossword in 1:02:03!"),
    { game: "mini", label: "1:02:03", score: 3723, puzzle: "2026-11-29", date: "2026-11-29" });
});

test("Connections: Sports Edition isn't read as NYT Connections", () => {
  assert.equal(parse("Connections: Sports Edition\nPuzzle #317\n🟨🟨🟨🟨\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪"), null);
});

// Neither game shares text with a score (Chess.com shares a link and an image, Zetamac has no share),
// so these are typed by hand, or written by the extension from Zetamac's end screen.
test("Puzzle Rush: typed score, mode defaults to 5 minutes", () => {
  const m = t => { const r = parse(t); return r && [r.game, r.mode, r.label, r.score]; };
  assert.deepEqual(m("Puzzle Rush 36"), ["puzzlerush", "5min", "36 · 5 min", -36]);
  assert.deepEqual(m("Puzzle Rush 5 min 36"), ["puzzlerush", "5min", "36 · 5 min", -36]);
  assert.deepEqual(m("puzzle rush 3 min: 28"), ["puzzlerush", "3min", "28 · 3 min", -28]);
  assert.deepEqual(m("I got 41 on Puzzle Rush survival"), ["puzzlerush", "survival", "41 · Survival", -41]);
  assert.deepEqual(m("Puzzle Rush 3 strikes 22"), ["puzzlerush", "survival", "22 · Survival", -22]);
  assert.deepEqual(m("Puzzle Rush 5 minute: 30 https://www.chess.com/puzzles/rush/someone/7SPa7Q"), ["puzzlerush", "5min", "30 · 5 min", -30]);
  assert.deepEqual(m("Puzzle Rush 5 36"), ["puzzlerush", "5min", "36 · 5 min", -36], "the 5 is the length, not the score");
  assert.deepEqual(m("puzzle rush 3 28"), ["puzzlerush", "3min", "28 · 3 min", -28]);
  assert.deepEqual(m("Puzzle Rush 5"), ["puzzlerush", "5min", "5 · 5 min", -5]);
  assert.equal(parse("Puzzle Rush"), null);
  assert.ok(parse("Puzzle Rush 40").score < parse("Puzzle Rush 30").score, "more puzzles ranks first");
});

test("Zetamac: typed score or its end screen, length defaults to 120s", () => {
  const m = t => { const r = parse(t); return r && [r.game, r.mode, r.label, r.score]; };
  assert.deepEqual(m("Zetamac 62"), ["zetamac", "120s", "62 · 120s", -62]);
  assert.deepEqual(m("zetamac 45 60s"), ["zetamac", "60s", "45 · 60s", -45]);
  assert.deepEqual(m("Zetamac 2 min 50"), ["zetamac", "120s", "50 · 120s", -50]);
  assert.deepEqual(m("Zetamac 62 · custom"), ["zetamac", "custom", "62 · custom", -62]);
  assert.deepEqual(m("Zetamac 71 · 120s"), ["zetamac", "120s", "71 · 120s", -71]);   // as the extension writes it
  assert.deepEqual(m("Score: 58\nTry again\nchange settings"), ["zetamac", "120s", "58 · 120s", -58]);
  assert.equal(parse("Zetamac"), null);
});

test("score-attack games use the day and mode as the puzzle", () => {
  assert.equal(forDay(parse("Zetamac 62"), "2026-12-14").puzzle, "2026-12-14 120s");
  assert.equal(forDay(parse("Puzzle Rush 3 min 20"), "2026-12-14").puzzle, "2026-12-14 3min");
  assert.equal(forDay(parse("Wordle 1,606 3/6"), "2026-12-14").puzzle, "1606", "other games keep their number");
});

// The database refuses games and scores it doesn't know, so its newest rule has to keep up with parser.js.
test("the newest check_result accepts every game, and the poker hand's scores", () => {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const sql = readdirSync(dir).sort().map(f => readFileSync(new URL(f, dir), "utf8")).filter(s => /function private\.check_result\(\)/.test(s)).at(-1);
  const known = sql.match(/new\.game not in \(([\s\S]*?)\)/)[1];
  for (const g of GAMES) {
    assert.ok(known.includes(`'${g.id}'`), `check_result refuses ${g.id}: add a migration`);
    assert.match(sql, new RegExp(`\\('${g.id}', -?\\d+, -?\\d+\\)`), `check_result has no score range for ${g.id}`);
  }
  assert.match(sql, /\('foldcalljam', 0, 0\)/);
});
