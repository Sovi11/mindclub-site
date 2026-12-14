// Builds the static SEO pages: one page per game (/<id>/), /games/, sitemap.xml and robots.txt.
// Run after adding or renaming a game:  node scripts/build-pages.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const ctx = vm.createContext({});
vm.runInContext(readFileSync(new URL("parser.js", root), "utf8") + "; this.P = { GAMES, SAMPLES };", ctx);
const { GAMES, SAMPLES } = ctx.P;
const SITE = "https://mindclub.in";
const today = new Date().toISOString().slice(0, 10);

// What each game is, and how Mindclub ranks it (kept in line with parser.js scoring).
const ABOUT = {
  wordle:      ["Guess the hidden five-letter word in six tries.", "Fewer guesses rank higher. A miss (X/6) ranks below every solve.", "Wordle"],
  connections: ["Sort sixteen words into four groups of four.", "Fewer mistakes rank higher, so a perfect solve beats everyone. Four mistakes counts as a miss.", "Connections"],
  strands:     ["Find the theme words and the spangram hidden in a grid of letters.", "Fewer hints rank higher. A no-hint solve is the best result.", "Strands"],
  mini:        ["Solve the New York Times' small daily crossword.", "The fastest time ranks first.", "Mini Crossword"],
  queens:      ["Place one crown in every row, column and colour region, with no two crowns touching.", "The fastest time ranks first.", "Queens"],
  tango:       ["Fill the grid with suns and moons so every row and column is balanced.", "The fastest time ranks first.", "Tango"],
  zip:         ["Draw one path through every cell, passing the numbers in order.", "The fastest time ranks first.", "Zip"],
  pips:        ["Place dominoes so every coloured region meets its rule, at easy, medium or hard.", "A harder level ranks first, then the faster time.", "Pips"],
  pinpoint:    ["Guess the category that links five words, revealed one at a time.", "Fewer guesses rank higher.", "Pinpoint"],
  crossclimb:  ["Solve trivia clues to build a word ladder, one letter change at a time.", "The fastest time ranks first.", "Crossclimb"],
  minisudoku:  ["Fill a six-by-six sudoku grid.", "The fastest time ranks first.", "Mini Sudoku"],
  krillion:    ["Score as many points as you can in Krillion's daily puzzle.", "More points rank higher.", "Krillion"],
  quordle:     ["Solve four Wordles at once in nine guesses.", "A lower total number of guesses ranks higher. Missing a word counts as a miss.", "Quordle"],
  octordle:    ["Solve eight Wordles at once.", "A lower score ranks higher. Missing a word counts as a miss.", "Octordle"],
  waffle:      ["Swap letters to fix a waffle-shaped word grid in fifteen swaps or fewer.", "More stars (swaps to spare) rank higher.", "Waffle"],
  worldle:     ["Guess the country from its outline in six tries.", "Fewer guesses rank higher. A miss ranks below every solve.", "Worldle"],
  globle:      ["Find the mystery country, guided by how close each guess is.", "Fewer guesses rank higher.", "Globle"],
  framed:      ["Name the movie from up to six frames.", "Fewer frames rank higher. A miss ranks below every solve.", "Framed"],
  nerdle:      ["Guess the hidden maths equation in six tries.", "Fewer guesses rank higher. A miss ranks below every solve.", "Nerdle"],
  hollowchess: ["Solve the daily puzzle from Hollow Chess, the chess variant where you can move the board's squares.", "A first-try solve ranks first, then the faster time.", "Hollow Chess"],
  puzzlerush:  ["Solve as many chess puzzles as you can against the clock on Chess.com, in 3 minutes, 5 minutes or Survival.", "Your best run of the day counts, and more puzzles rank higher. You're only ranked against friends who played the same mode that day.", "Chess.com Puzzle Rush"],
  zetamac:     ["Answer as many quick arithmetic problems as you can in two minutes, the mental maths drill traders use.", "Your best run of the day counts, and more correct answers rank higher. You're only ranked against friends who played the same length that day (120 seconds by default).", "Zetamac"],
};
const sampleFor = g => SAMPLES[g.name] ?? SAMPLES[g.name.replace(/^The /, "")] ?? null;
for (const g of GAMES) if (!ABOUT[g.id]) throw new Error(`scripts/build-pages.mjs: add ABOUT.${g.id}`);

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
<link rel="stylesheet" href="/pages.css?v=1">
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
  const [what, rank, long] = ABOUT[g.id];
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

function gamesHub(){
  const title = "Daily puzzle games you can compare with friends | Mindclub";
  const desc = `Mindclub supports ${GAMES.length} daily games, from Wordle and Connections to LinkedIn's Queens and Zip. Log results, follow friends and see who won, without spoilers.`;
  return head({ title, desc, path: "/games/", extra: jsonld({ "@context": "https://schema.org", "@type": "ItemList",
    itemListElement: GAMES.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: `${SITE}/${g.id}/` })) }) }) + `
<section class="hero"><h1>Daily games on Mindclub</h1>
  <p class="lede">${GAMES.length} daily puzzles, one place to compare them with friends. Pick a game to see how Mindclub ranks it.</p>
  <div class="cta"><a class="btn primary" href="/">Open Mindclub</a></div></section>
<section><div class="games big">${GAMES.map(g => `<a href="/${g.id}/"><span class="gicon sm" style="background:${g.color}">${esc(g.sym)}</span><span><b>${esc(g.name)}</b><small>${esc(ABOUT[g.id][0])}</small></span></a>`).join("")}</div></section>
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
console.log(`Built ${GAMES.length} game pages, /games/, sitemap.xml (${urls.length} URLs), robots.txt`);
