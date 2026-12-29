// Builds the static SEO pages: one page per game (/<id>/), /games/, two guides, llms.txt, sitemap.xml and robots.txt.
// Run after adding or renaming a game:  node scripts/build-pages.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const ctx = vm.createContext({ URL });
vm.runInContext(["parser.js", "listed.js", "icons.js"].map(f => readFileSync(new URL(f, root), "utf8")).join("\n") + "; this.P = { GAMES, SAMPLES, CATS, FILTERS, LOGGED_INFO, LISTED, gamesByCat, gameIcon };", ctx);
const { GAMES, SAMPLES, CATS, FILTERS, LOGGED_INFO, LISTED, gamesByCat, gameIcon } = ctx.P;
const SITE = "https://mindclub.in";
const today = new Date().toISOString().slice(0, 10);

// How Mindclub ranks each game (kept in line with parser.js scoring) and its full name. What each game is: listed.js.
const ABOUT = {
  wordle:      ["Fewer guesses rank higher. A miss (X/6) ranks below every solve.", "Wordle"],
  connections: ["Fewer mistakes rank higher, so a perfect solve beats everyone. Four mistakes counts as a miss.", "Connections"],
  strands:     ["Fewer hints rank higher. A no-hint solve is the best result.", "Strands"],
  mini:        ["The fastest time ranks first.", "Mini Crossword"],
  queens:      ["The fastest time ranks first.", "Queens"],
  tango:       ["The fastest time ranks first.", "Tango"],
  zip:         ["The fastest time ranks first.", "Zip"],
  pips:        ["A harder level ranks first, then the faster time.", "Pips"],
  pinpoint:    ["Fewer guesses rank higher.", "Pinpoint"],
  crossclimb:  ["The fastest time ranks first.", "Crossclimb"],
  minisudoku:  ["The fastest time ranks first.", "Mini Sudoku"],
  krillion:    ["More points rank higher.", "Krillion"],
  quordle:     ["A lower total number of guesses ranks higher. Missing a word counts as a miss.", "Quordle"],
  octordle:    ["A lower score ranks higher. Missing a word counts as a miss.", "Octordle"],
  waffle:      ["More stars (swaps to spare) rank higher.", "Waffle"],
  worldle:     ["Fewer guesses rank higher. A miss ranks below every solve.", "Worldle"],
  globle:      ["Fewer guesses rank higher.", "Globle"],
  framed:      ["Fewer frames rank higher. A miss ranks below every solve.", "Framed"],
  nerdle:      ["Fewer guesses rank higher. A miss ranks below every solve.", "Nerdle"],
  hollowchess: ["A first-try solve ranks first, then the faster time.", "Hollow Chess"],
  foldcalljam: ["Making the same move as the real player ranks first. Any other move counts as a miss.", "Fold Call or Jam"],
  puzzlerush:  ["Your best run of the day counts, and more puzzles rank higher. You're only ranked against friends who played the same mode that day.", "Chess.com Puzzle Rush"],
  zetamac:     ["Your best run of the day counts, and more correct answers rank higher. You're only ranked against friends who played the same length that day (120 seconds by default).", "Zetamac"],
};
const sampleFor = g => SAMPLES[g.name] ?? SAMPLES[g.name.replace(/^The /, "")] ?? null;
for (const g of GAMES) if (!ABOUT[g.id] || !LOGGED_INFO[g.id]) throw new Error(`Add ABOUT.${g.id} in scripts/build-pages.mjs and LOGGED_INFO.${g.id} in listed.js`);

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const jsonld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;

function head({ title, desc, path, extra = "" }){
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Mindclub">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f5f8fb">
<link rel="icon" type="image/png" href="/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/pages.css?v=6">
${extra}
</head>
<body>
<header class="top"><a class="brand" href="/">mind<span>club</span></a><a class="btn" href="/">Open Mindclub</a></header>
<main>`;
}
const foot = `</main>
<footer class="foot">
  <nav aria-label="Games">${GAMES.map(g => `<a href="/${g.id}/">${esc(g.name)}</a>`).join("")}</nav>
  <p><a href="/">Mindclub</a> · <a href="/games/">All games</a> · <a href="/games-like-wordle/">Games like Wordle</a> · <a href="/compare-scores/">Ways to compare scores</a> · <a href="/about.html">About</a> · <a href="/games/#list-your-game">List your game</a> · <a href="/privacy.html">Privacy</a> · Free, no ads. Not affiliated with the games' makers.</p>
</footer>
<script src="/track.js?v=2" defer></script>
</body>
</html>
`;

function gamePage(g){
  const [rank, long] = ABOUT[g.id], what = LOGGED_INFO[g.id][1];
  const sample = sampleFor(g);
  const others = GAMES.filter(o => o.id !== g.id);
  const title = `${long} with friends: compare scores, no spoilers | Mindclub`;
  const desc = `Compare your daily ${long} results with friends. See who won today, keep a streak, and challenge friends to beat your score, without spoilers.`;
  const faq = [
    [`What is ${long}?`, `${what} You play it at ${new URL(g.url).hostname.replace(/^www\./, "")}, and you can log your result in Mindclub to compare it with friends.`],
    [`How do I compare ${long} scores with friends?`, g.typed
      ? `Play ${long}, then type your score into Mindclub, like "${g.typed}".${g.id === "zetamac" ? " With the Mindclub Chrome extension, your Zetamac score logs itself when the game ends." : ""} Follow your friends by their @handle and you'll see who had the best run today.`
      : g.save ? `Play ${long}, then tap ${g.save} under your result. Mindclub opens with it filled in, and you tap Save. Follow your friends by their @handle and you'll see a ranked board for every puzzle you both played.`
      : `Play ${long}, tap its Share button, and paste the result into Mindclub, or install the Mindclub Chrome extension and it logs the result for you. Follow your friends by their @handle and you'll see a ranked board for every puzzle you both played.`],
    [`Will I see my friends' ${long} answers before I play?`, `No. A friend's score stays hidden until you've logged the same puzzle yourself, so nobody spoils it for you.`],
    [`How does Mindclub rank ${long}?`, rank],
    ["Is Mindclub free?", "Yes. It's free with no ads, and you can try it as a guest without signing up."],
  ];
  return head({ title, desc, path: `/${g.id}/`, extra:
    jsonld({ "@context": "https://schema.org", "@graph": [
      { "@type": "WebPage", name: title, url: `${SITE}/${g.id}/`, description: desc, isPartOf: { "@id": `${SITE}/#website` } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Mindclub", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Games", item: `${SITE}/games/` },
        { "@type": "ListItem", position: 3, name: g.name, item: `${SITE}/${g.id}/` } ] },
      { "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ] }) }) + `
<section class="hero">
  <div class="gicon" style="background:${g.color}">${gameIcon(g)}</div>
  <h1>${esc(long)} with friends</h1>
  <p class="lede">${esc(what)} Mindclub keeps your ${esc(long)} results next to your friends', shows who won today, and never spoils a puzzle you haven't played.</p>
  <div class="cta"><a class="btn primary" href="/">Compare ${esc(long)} scores</a><a class="btn ghost" href="${esc(g.url)}" rel="noopener" target="_blank">Play ${esc(g.name)}</a></div>
  <p class="note">No sign-up needed to try it. Works with ${GAMES.length} daily games.</p>
</section>
<section>
  <h2>How it works</h2>
  <ol class="steps">
    <li><b>Play ${esc(g.name)}</b> as usual${g.by ? ` on ${esc(g.by)}` : ""}.</li>
    <li><b>Log your result.</b> ${g.typed ? `Type your score into Mindclub, like <code>${esc(g.typed)}</code>.${g.id === "zetamac" ? " Or let the Chrome extension log it when the game ends." : ""}`
      : g.save ? `Tap ${g.save} under your result. Mindclub opens with it filled in.`
      : "Tap Share in the game and paste it into Mindclub, or let the Chrome extension log it when you tap Share."}</li>
    <li><b>See who won.</b> Follow friends by @handle. Each puzzle gets a ranked board, and there's a weekly leaderboard across every game.</li>
  </ol>
</section>
<section>
  <h2>How Mindclub ranks ${esc(long)}</h2>
  <p>${esc(rank)} Ties share the win. Your friends' results only count against yours on puzzles you both played.</p>
  ${sample && !g.typed ? `<p>A ${esc(long)} share looks like this, and Mindclub reads it straight from your clipboard:</p><pre class="share">${esc(sample)}</pre>` : ""}
</section>
<section>
  <h2>Questions</h2>
  ${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("\n  ")}
</section>
<section>
  <h2>More daily games on Mindclub</h2>
  <div class="games">${others.map(o => `<a href="/${o.id}/"><span class="gicon sm" style="background:${o.color}">${gameIcon(o)}</span>${esc(o.name)}</a>`).join("")}</div>
</section>
<section class="final"><a class="btn primary" href="/">Start comparing with friends</a></section>
` + foot;
}

// Every daily game people can find here: the ones Mindclub logs, then ones it only links to. LinkedIn's games
// keep their own pages and are left off this list.
function gamesHub(){
  const logged = GAMES.filter(g => g.by !== "LinkedIn"), cats = gamesByCat(logged), total = logged.length + LISTED.length;
  const title = "Daily games: find a new puzzle to play today | Mindclub";
  const desc = `Browse ${total} daily games from many makers: words, maps, logic, chess, music and trivia. Play on each maker's site, and see which scores you can compare with friends.`;
  // The name's link covers the card (.xname::after); Play always opens the game itself.
  const card = (g, c) => `<div class="xg${c.first.has(g.id) ? " first" : ""}${c.two.has(g.id) ? " two" : ""}"${g.listed ? "" : " data-log"}><span class="gicon sm" style="background:${g.color}" aria-hidden="true">${gameIcon(g)}</span><span class="xt"><a class="xname" href="${g.listed ? `${esc(g.url)}" target="_blank" rel="noopener"` : `/${g.id}/"`}>${esc(g.name)}</a><span class="xwhat">${esc(g.what)}</span><span class="xby">${g.listed ? `${esc(g.by)} ↗` : `<span class="logs">Logs scores</span>${esc(g.by)}`}</span></span><a class="btn xplay" href="${esc(g.url)}" target="_blank" rel="noopener" aria-label="Play ${esc(g.name)}">Play</a></div>`;
  return head({ title, desc, path: "/games/", extra: `<script>document.documentElement.className = "js"</script>\n` + jsonld({ "@context": "https://schema.org", "@type": "ItemList",
    itemListElement: logged.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: `${SITE}/${g.id}/` })) }) }) + `
<section class="hero"><h1>Find a daily game</h1>
  <p class="lede">Daily games from many makers. Play them on the maker's own site, and log the ones marked <span class="logs">Logs scores</span> to see which friend won.</p>
  <div class="cta"><a class="btn primary" href="/">Open Mindclub</a><a class="btn ghost" href="#list-your-game">List your game</a></div></section>
<section>
  <div class="needsjs">
    <input class="hubsearch" id="hubSearch" type="search" placeholder="Search daily games" aria-label="Search daily games" autocomplete="off" spellcheck="false">
    <div class="chips" role="group" aria-label="Category">${FILTERS.map(([id, name]) => `<button type="button" data-xcat="${id}" aria-pressed="${id === "all"}"${id === "all" ? ' class="on"' : ""}>${esc(name)}</button>`).join("")}</div>
  </div>
${cats.map(c => `  <div class="xsec brief" data-cat="${c.id}"><div class="xhd"><h2>${esc(c.name)}</h2>${c.games.length > c.first.size ? `<button type="button" class="more needsjs" data-xmore data-label="Show ${c.first.size ? "all " : ""}${c.games.length}" data-less="${c.first.size ? "Show fewer" : "Hide"}" aria-expanded="false">Show ${c.first.size ? "all " : ""}${c.games.length}</button>` : ""}</div>
    <div class="xlist">
${c.games.map(g => "      " + card(g, c)).join("\n")}
    </div></div>`).join("\n")}
  <p class="note" id="hubNone" hidden>No game matches that. If one is missing, tell us below.</p>
  <p class="note">Puzzle Rush, Zetamac and Absurdle can be played any time and don't have a daily puzzle. Mindclub links to these games and isn't affiliated with their makers.</p>
</section>
<section>
  <h2>Play, log, see who won</h2>
  <ol class="steps">
    <li><b>Play</b> a game marked Logs scores, on its own site.</li>
    <li><b>Log it.</b> Tap Share in the game and paste the result into Mindclub.</li>
    <li><b>See who won.</b> Your friends' scores stay hidden until you've played the same puzzle.</li>
  </ol>
  <div class="cta"><a class="btn primary" href="/">Compare scores with friends</a></div>
</section>
<section id="list-your-game">
  <h2>List your game</h2>
  <p>Do you make a daily game, or play one that's missing? Send it here. Every request is looked at by hand before anything is listed, and requests are never shown publicly.</p>
  <form class="maker needsjs" id="makerForm" novalidate>
    <label>Game name<input name="name" maxlength="60" required autocomplete="off"></label>
    <label>Link<input name="link" type="url" inputmode="url" maxlength="300" required placeholder="https://" autocomplete="off"></label>
    <label class="wide">What is it, in one line? (optional)<input name="line" maxlength="200" autocomplete="off"></label>
    <label class="wide">Email, if you'd like a reply (optional)<input name="email" type="email" maxlength="200" autocomplete="email"></label>
    <div class="who wide" role="radiogroup" aria-label="Your link to the game"><label><input type="radio" name="who" value="make" checked>I make it</label><label><input type="radio" name="who" value="play">I play it</label></div>
    <button class="btn primary" type="submit">Send request</button>
    <div class="note" id="makerNote" role="status"></div>
  </form>
  <noscript><p>The form needs JavaScript. You can also <a href="/about.html#contact">send a message</a>.</p></noscript>
</section>
<script src="/config.js?v=51" defer></script>
<script src="/hub.js?v=3" defer></script>
` + foot;
}

// ---------- guides ----------
// Two questions people type into Google or ask an AI assistant, answered on one page each.
const CHECKED = "2026-12-27", CHECKED_TEXT = "27 December 2026";   // when the facts about other apps were last checked
const byId = Object.fromEntries([...gamesByCat(GAMES).flatMap(c => c.games), ...LISTED].map(g => [g.id, g]));
const need = id => { if (!byId[id]) throw new Error(`Guide names a game that isn't listed: ${id}`); return byId[id]; };
const gameLink = g => g.listed ? `<a href="${esc(g.url)}" rel="noopener" target="_blank">${esc(g.name)}</a>` : `<a href="/${g.id}/">${esc(g.name)}</a>`;

const LIKE_WORDLE = [
  ["More than one word at a time", ["quordle", "octordle", "squareword", "waffle"]],
  ["Meaning instead of spelling", ["contexto", "semantle", "connections", "strands"]],
  ["Wordle with a twist", ["absurdle", "antiwordle", "dontwordle", "fibble", "alphaguess", "weaver"]],
  ["Numbers and maths", ["nerdle", "summle", "sumplete", "zetamac"]],
  ["Maps and countries", ["worldle", "globle", "travle", "tradle", "flagle"]],
  ["Movies, music and video games", ["framed", "bandle", "cinenerdle", "guessthegame"]],
  ["Logic and deduction", ["cluesbysam", "murdle", "dailyakari", "nonodaily"]],
  ["Chess", ["chesscomdaily", "lichessdaily", "hollowchess", "echochess"]],
  ["History and trivia", ["timdle", "wikitrivia", "chronophoto", "catfishing"]],
];
function likeWordle(){
  const n = LIKE_WORDLE.reduce((k, [, ids]) => k + ids.length, 0);
  const title = `Games like Wordle: ${n} daily puzzles, sorted by what you like | Mindclub`;
  const desc = `${n} games like Wordle, grouped by what you enjoy: more words at once, meaning, maths, maps, movies, logic, chess and history, with one line on how each is played.`;
  const all = LIKE_WORDLE.flatMap(([, ids]) => ids.map(need));
  return head({ title, desc, path: "/games-like-wordle/", extra: jsonld({ "@context": "https://schema.org", "@graph": [
      { "@type": "Article", headline: "Games like Wordle, sorted by what you like", description: desc, url: `${SITE}/games-like-wordle/`, dateModified: CHECKED, image: `${SITE}/og.png`, author: { "@type": "Organization", name: "Mindclub", url: `${SITE}/` }, publisher: { "@id": `${SITE}/#org` } },
      { "@type": "ItemList", itemListElement: all.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: g.listed ? g.url : `${SITE}/${g.id}/` })) },
    ] }) }) + `
<section class="hero"><h1>Games like Wordle</h1>
  <p class="lede">If you like Wordle, try Quordle for four words at once, Connections for word groups, Contexto for meaning instead of spelling, Nerdle for maths, or Worldle for countries. Here are ${n}, sorted by what you like.</p>
</section>
${LIKE_WORDLE.map(([name, ids]) => `<section>
  <h2>${esc(name)}</h2>
  <ul class="picks">
${ids.map(need).map(g => `    <li><b>${gameLink(g)}</b>: ${esc(g.what)}</li>`).join("\n")}
  </ul>
</section>`).join("\n")}
<section>
  <h2>Play them with friends</h2>
  <p>Mindclub logs results from ${GAMES.length} daily games, shows which friend won each one, and hides their score until you've played. ${all.filter(g => !g.listed).map(g => gameLink(g)).join(", ")} from this page all work with it.</p>
  <div class="cta"><a class="btn primary" href="/">Compare scores with friends</a><a class="btn ghost" href="/games/">See every daily game</a></div>
  <p class="note">Zetamac and Absurdle can be played any time and don't have a daily puzzle. Mindclub isn't affiliated with these games' makers. Last updated ${CHECKED_TEXT}.</p>
</section>
` + foot;
}

const WAYS = [
  ["Group chat", "Any game with a Share button", "Paste your result into the chat", "Everyone sees a result as soon as it's posted, and nobody keeps the score"],
  ["NYT Games app leaderboard", "Wordle, Connections, Spelling Bee and the Mini", "Add friends in the NYT Games app", "New York Times games only"],
  ["LinkedIn connections leaderboard", "LinkedIn's own games, including Queens, Tango, Zip, Pinpoint, Crossclimb and Mini Sudoku", "Opt in. Only connections who also opted in can see you", "LinkedIn games only"],
  ["Mindclub", `${GAMES.length} games from different makers, including Wordle, Connections, Queens, Quordle, Worldle and Krillion`, "Paste your result, or let the Chrome extension log it. Follow friends by @handle", "A friend's score stays hidden until you've played the same puzzle"],
];
function compareScores(){
  const title = "How to compare Wordle, Connections and Queens scores with friends | Mindclub";
  const desc = "Four ways to compare daily puzzle scores with friends: a group chat, the NYT Games leaderboard, LinkedIn's leaderboard and Mindclub, and which games each one covers.";
  const faq = [
    ["Is there one leaderboard for Wordle, Connections and Queens?", `Yes. The New York Times app only covers New York Times games and LinkedIn only covers its own, so neither shows all three. Mindclub logs results from ${GAMES.length} games, including Wordle, Connections and Queens, and ranks you against friends in one place.`],
    ["How do I compare Wordle scores with friends without spoilers?", "Use something that hides results until you've played. In Mindclub, a friend's score stays hidden until you've logged the same puzzle yourself. In a group chat, everyone sees a result as soon as it's posted."],
    ["Can I see who won Wordle this week?", "Yes. Mindclub has a weekly leaderboard across every game you and your friends both played, as well as a ranked board for each day's puzzle."],
    ["Do my friends need to play the same games?", "No. Your results only count against each other on puzzles you both played."],
  ];
  return head({ title, desc, path: "/compare-scores/", extra: jsonld({ "@context": "https://schema.org", "@graph": [
      { "@type": "Article", headline: "How to compare Wordle, Connections and Queens scores with friends", description: desc, url: `${SITE}/compare-scores/`, dateModified: CHECKED, image: `${SITE}/og.png`, author: { "@type": "Organization", name: "Mindclub", url: `${SITE}/` }, publisher: { "@id": `${SITE}/#org` } },
      { "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ] }) }) + `
<section class="hero"><h1>How to compare daily puzzle scores with friends</h1>
  <p class="lede">If you all play only New York Times games, use the leaderboard in the NYT Games app. If you only play LinkedIn's games, use LinkedIn's. If your group plays a mix, like Wordle, Connections and Queens, Mindclub puts them on one board.</p>
</section>
<section>
  <h2>Four ways, side by side</h2>
  <div class="tablewrap"><table>
    <thead><tr><th>Where</th><th>Games</th><th>How it works</th><th>Good to know</th></tr></thead>
    <tbody>
${WAYS.map(([a, b, c, d]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td><td>${esc(c)}</td><td>${esc(d)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="note">Written by Mindclub, so we're not neutral. Facts about the other apps come from <a href="https://apps.apple.com/us/app/nyt-games-word-games-sudoku/id307569751" rel="noopener" target="_blank">the NYT Games listing</a> and <a href="https://www.linkedin.com/help/linkedin/answer/a6284860" rel="noopener" target="_blank">LinkedIn's help pages</a>, checked ${CHECKED_TEXT}.</p>
</section>
<section>
  <h2>Setting it up in Mindclub</h2>
  <ol class="steps">
    <li><b>Play</b> your puzzles where you always do.</li>
    <li><b>Log the result.</b> Tap Share in the game and paste it into Mindclub, or let the Chrome extension log it.</li>
    <li><b>Send friends your link.</b> Follow each other, and every puzzle you both played gets a ranked board.</li>
  </ol>
  <div class="cta"><a class="btn primary" href="/">Try it now</a><a class="btn ghost" href="/games/">See the games</a></div>
</section>
<section>
  <h2>Questions</h2>
  ${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("\n  ")}
</section>
` + foot;
}

// llms.txt (llmstxt.org): the site in plain text, for AI assistants that look for one.
const llms = () => `# Mindclub

> Mindclub (${SITE}/) is a website for people who play daily puzzles with friends. You log your results from ${GAMES.length} games, including Wordle, Connections and LinkedIn's Queens, and see which friend won each one. A friend's score stays hidden until you've played the same puzzle.

- Logging: paste the game's Share text, type the score (Puzzle Rush, Zetamac), or use the Chrome extension, which logs it when you tap Share.
- Friends: follow people by @handle. Each puzzle has a ranked board, and there is a weekly leaderboard across all games.
- Also: streaks, badges and challenges.
- Price: free, with no ads. You can try it as a guest without signing up.
- Works in any web browser, on phones and computers. The extension is for Chrome, Edge, Brave and other Chromium browsers on a computer.
- Mindclub doesn't host the other makers' puzzles and isn't affiliated with the New York Times, LinkedIn or any other game maker.

## Guides

- [How to compare Wordle, Connections and Queens scores with friends](${SITE}/compare-scores/): group chat, the NYT Games leaderboard, LinkedIn's leaderboard and Mindclub, side by side
- [Games like Wordle](${SITE}/games-like-wordle/): daily puzzles sorted by what you like
- [Daily games list](${SITE}/games/): ${GAMES.filter(g => g.by !== "LinkedIn").length + LISTED.length} daily games from many makers, by category

## Games Mindclub logs

${GAMES.map(g => `- [${ABOUT[g.id][1]}](${SITE}/${g.id}/): ${LOGGED_INFO[g.id][1]} Ranking: ${ABOUT[g.id][0]}`).join("\n")}

## About

- [About Mindclub](${SITE}/about.html): who makes it and how to get in touch
- [Privacy](${SITE}/privacy.html): what is stored and who can see it
- [Chrome extension](https://chromewebstore.google.com/detail/mindclub/mbjkoedlkpmpnnkhfnbdiopgcekjojam)
- [List a game](${SITE}/games/#list-your-game): for people who make a daily game
`;

for (const g of GAMES){
  mkdirSync(new URL(`${g.id}/`, root), { recursive: true });
  writeFileSync(new URL(`${g.id}/index.html`, root), gamePage(g));
}
mkdirSync(new URL("games/", root), { recursive: true });
writeFileSync(new URL("games/index.html", root), gamesHub());
for (const [dir, html] of [["games-like-wordle", likeWordle()], ["compare-scores", compareScores()]]){
  mkdirSync(new URL(`${dir}/`, root), { recursive: true });
  writeFileSync(new URL(`${dir}/index.html`, root), html);
}
writeFileSync(new URL("llms.txt", root), llms());

// A page's sitemap date is when it last changed: today if it has uncommitted changes, otherwise its last commit.
const git = (...args) => execFileSync("git", args, { cwd: fileURLToPath(root), encoding: "utf8" }).trim();
const lastmod = path => {
  const file = path.endsWith("/") ? `${path.slice(1)}index.html` : path.slice(1);
  return git("status", "--porcelain", "--", file) ? today : git("log", "-1", "--format=%cs", "--", file) || today;
};

const urls = [["/", "daily", "1.0"], ["/games/", "weekly", "0.8"], ["/compare-scores/", "monthly", "0.8"], ["/games-like-wordle/", "monthly", "0.8"], ...GAMES.map(g => [`/${g.id}/`, "monthly", "0.7"]), ["/about.html", "yearly", "0.3"], ["/privacy.html", "yearly", "0.2"]];
writeFileSync(new URL("sitemap.xml", root), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, f, pr]) => `  <url><loc>${SITE}${p}</loc><lastmod>${lastmod(p)}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join("\n")}
</urlset>
`);
writeFileSync(new URL("robots.txt", root), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Built ${GAMES.length} game pages, /games/ (${LISTED.length} more listed), 2 guides, llms.txt, sitemap.xml (${urls.length} URLs), robots.txt`);
