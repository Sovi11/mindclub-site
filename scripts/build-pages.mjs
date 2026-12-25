// Builds the static SEO pages: one page per game (/<id>/), /games/, sitemap.xml and robots.txt.
// Run after adding or renaming a game:  node scripts/build-pages.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const ctx = vm.createContext({ URL });
vm.runInContext(["parser.js", "listed.js"].map(f => readFileSync(new URL(f, root), "utf8")).join("\n") + "; this.P = { GAMES, SAMPLES, CATS, LOGGED_INFO, LISTED, gamesByCat };", ctx);
const { GAMES, SAMPLES, CATS, LOGGED_INFO, LISTED, gamesByCat } = ctx.P;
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
<link rel="stylesheet" href="/pages.css?v=3">
${extra}
</head>
<body>
<header class="top"><a class="brand" href="/">mind<span>club</span></a><a class="btn" href="/">Open Mindclub</a></header>
<main>`;
}
const foot = `</main>
<footer class="foot">
  <nav aria-label="Games">${GAMES.map(g => `<a href="/${g.id}/">${esc(g.name)}</a>`).join("")}</nav>
  <p><a href="/">Mindclub</a> · <a href="/games/">All games</a> · <a href="/about.html">About</a> · <a href="/privacy.html">Privacy</a> · Free, no ads. Not affiliated with the games' makers.</p>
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
    [`How do I compare ${long} scores with friends?`, g.typed
      ? `Play ${long}, then type your score into Mindclub, like "${g.typed}".${g.id === "zetamac" ? " With the Mindclub Chrome extension, your Zetamac score logs itself when the game ends." : ""} Follow your friends by their @handle and you'll see who had the best run today.`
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
  <div class="gicon" style="background:${g.color}">${esc(g.sym)}</div>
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
  <div class="games">${others.map(o => `<a href="/${o.id}/"><span class="gicon sm" style="background:${o.color}">${esc(o.sym)}</span>${esc(o.name)}</a>`).join("")}</div>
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
  const card = (g, first) => `<div class="xg${first ? " first" : ""}"${g.listed ? "" : " data-log"}><span class="gicon sm" style="background:${g.color}" aria-hidden="true">${esc(g.sym)}</span><span class="xt"><a class="xname" href="${g.listed ? `${esc(g.url)}" target="_blank" rel="noopener"` : `/${g.id}/"`}>${esc(g.name)}</a><span class="xwhat">${esc(g.what)}</span><span class="xby">${g.listed ? `${esc(g.by)} ↗` : `<span class="logs">Logs scores</span>${esc(g.by)}`}</span></span><a class="btn xplay" href="${esc(g.url)}" target="_blank" rel="noopener" aria-label="Play ${esc(g.name)}">Play</a></div>`;
  return head({ title, desc, path: "/games/", extra: `<script>document.documentElement.className = "js"</script>\n` + jsonld({ "@context": "https://schema.org", "@type": "ItemList",
    itemListElement: logged.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: `${SITE}/${g.id}/` })) }) }) + `
<section class="hero"><h1>Find a daily game</h1>
  <p class="lede">Daily games from many makers. Play them on the maker's own site, and log the ones marked <span class="logs">Logs scores</span> to see which friend won.</p>
  <div class="cta"><a class="btn primary" href="/">Open Mindclub</a><a class="btn ghost" href="#list-your-game">List your game</a></div></section>
<section>
  <div class="needsjs">
    <input class="hubsearch" id="hubSearch" type="search" placeholder="Search daily games" aria-label="Search daily games" autocomplete="off" spellcheck="false">
    <div class="chips" role="group" aria-label="Category">${[["all", "All"], ["logs", "Logs scores"], ...CATS].map(([id, name]) => `<button type="button" data-xcat="${id}" aria-pressed="${id === "all"}"${id === "all" ? ' class="on"' : ""}>${esc(name)}</button>`).join("")}</div>
  </div>
${cats.map(c => `  <div class="xsec brief" data-cat="${c.id}"><div class="xhd"><h2>${esc(c.name)}</h2>${c.games.length > c.first.size ? `<button type="button" class="more needsjs" data-xmore="${c.games.length}" aria-expanded="false">Show all ${c.games.length}</button>` : ""}</div>
${c.id === "new" ? `    <p class="note xintro">Recent daily games from small makers. Made one? <a href="#list-your-game">List your game</a>.</p>\n` : ""}    <div class="xlist">
${c.games.map(g => "      " + card(g, c.first.has(g.id))).join("\n")}
    </div></div>`).join("\n")}
  <p class="note" id="hubNone" hidden>No game matches that. If one is missing, tell us below.</p>
  <p class="note">Puzzle Rush and Zetamac can be played any time and don't have a daily puzzle. Mindclub links to these games and isn't affiliated with their makers.</p>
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
<script src="/config.js?v=48" defer></script>
<script src="/hub.js?v=2" defer></script>
` + foot;
}

for (const g of GAMES){
  mkdirSync(new URL(`${g.id}/`, root), { recursive: true });
  writeFileSync(new URL(`${g.id}/index.html`, root), gamePage(g));
}
mkdirSync(new URL("games/", root), { recursive: true });
writeFileSync(new URL("games/index.html", root), gamesHub());

const urls = [["/", "daily", "1.0"], ["/games/", "weekly", "0.8"], ...GAMES.map(g => [`/${g.id}/`, "monthly", "0.7"]), ["/about.html", "yearly", "0.3"], ["/privacy.html", "yearly", "0.2"]];
writeFileSync(new URL("sitemap.xml", root), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, f, pr]) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join("\n")}
</urlset>
`);
writeFileSync(new URL("robots.txt", root), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Built ${GAMES.length} game pages, /games/ (${LISTED.length} more listed), sitemap.xml (${urls.length} URLs), robots.txt`);
