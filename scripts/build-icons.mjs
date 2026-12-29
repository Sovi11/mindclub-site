// Writes icons.js: one drawn icon per game, from Lucide (ISC licence, https://lucide.dev). Never a maker's own logo.
// To add a game, put its id here with an icon name from lucide.dev/icons, then:
//   npm pack lucide-static && tar xzf lucide-static-*.tgz && node scripts/build-icons.mjs package/icons
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const ICON = {
  // logged
  warmup:"timer", wordle:"grid-3x3", connections:"layout-grid", strands:"waypoints", mini:"pencil-line", queens:"crown", tango:"sun-moon",
  zip:"route", pips:"dice-5", pinpoint:"crosshair", crossclimb:"mountain", minisudoku:"grid-2x2", krillion:"shrimp", quordle:"columns-2",
  octordle:"columns-4", waffle:"hash", worldle:"map", globle:"globe", framed:"clapperboard", nerdle:"calculator", hollowchess:"chess-pawn",
  puzzlerush:"zap", zetamac:"divide", foldcalljam:"club",
  // words
  spellingbee:"hexagon", squaredle:"square-dashed", raddle:"arrow-down-up", letterboxed:"box", contexto:"message-circle", semantle:"brain",
  minutecryptic:"clock", weaver:"shuffle", celltower:"building", alphaguess:"arrow-down-a-z", squareword:"square-pen", crosshare:"share-2",
  tiledwords:"blocks", stepwords:"footprints", stackdown:"layers", absurdle:"ghost", antiwordle:"shield-x", dontwordle:"ban", fibble:"drama",
  // places
  travle:"plane", tradle:"ship", maptap:"map-pin", flagle:"flag", geogrid:"earth", wheretaken:"camera", foodguessr:"utensils",
  // logic
  cluesbysam:"search", murdle:"skull", enclosehorse:"fence", dailyakari:"lightbulb", figure:"shapes", shikaku:"rectangle-horizontal",
  nonodaily:"paintbrush", regexle:"regex", sumplete:"sigma", summle:"plus", hexcodle:"palette", huedle:"blend", rotaboxes:"rotate-cw", angle:"triangle-right",
  // chess and cards
  lichessdaily:"chess-knight", chesscomdaily:"chess-queen", echochess:"chess-rook", pileuppoker:"spade",
  // film, music and games
  bandle:"guitar", cinenerdle:"popcorn", cinematrix:"film", actorle:"venetian-mask", gaps:"tv", crosstune:"music", harmonies:"audio-lines",
  guessthegame:"gamepad-2", pokedoku:"paw-print", loldle:"swords",
  // trivia and sport
  timdle:"hourglass", catfishing:"fish", chronophoto:"image", wikitrivia:"calendar-days", anthropeum:"landmark", redactle:"eye-off", thrice:"lamp",
  metazooa:"turtle", hoopgrids:"basketball", missingeleven:"trophy", costcodle:"shopping-cart",
  // new games
  thread:"spool", alibi:"fingerprint-pattern", tenpai:"dices", lasso:"lasso", checkmatedetective:"chess-king", inotherwords:"quote", nodarkcorners:"lamp-floor",
  thestarter:"case-sensitive", lavapuzzle:"flame", plazzle:"users", whereisthis:"map-pinned", orderofmagnitude:"ruler", familyviewed:"chart-column", chirle:"flip-horizontal-2",
};
const dir = process.argv[2];
if(!dir) throw new Error("Pass the lucide icons folder, see the top of this file");
const missing = Object.entries(ICON).filter(([, n]) => !existsSync(`${dir}/${n}.svg`));
if(missing.length) throw new Error("No such icon: " + missing.map(m => m.join("=")).join(", "));
const names = Object.values(ICON), twice = names.filter((n, i) => names.indexOf(n) !== i);
if(twice.length) throw new Error("Used twice: " + twice.join(", "));
const body = n => readFileSync(`${dir}/${n}.svg`, "utf8").replace(/<!--[\s\S]*?-->/g, "").match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1].replace(/\s*\n\s*/g, "").replace(/ \/>/g, "/>").trim();
writeFileSync(new URL("../icons.js", import.meta.url), `// Built by scripts/build-icons.mjs. Icons: Lucide, ISC License, Copyright (c) Lucide Icons and Contributors.
const ICONS = {
${Object.entries(ICON).map(([id, n]) => `  ${id}: '${body(n)}',`).join("\n")}
};
// A game's icon as SVG, or its letters if it has none yet.
const gameIcon = g => ICONS[g.id] ? \`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\${ICONS[g.id]}</svg>\` : g.sym;
`);
console.log(Object.keys(ICON).length + " icons");
