// The daily games people can find on Mindclub, by category. Used by the app (Explore more games) and by
// scripts/build-pages.mjs (/games/). Loaded after parser.js, which holds the games Mindclub can log.
//
// LISTED games are only linked to: they open on their maker's own site and Mindclub can't log them.
//  - Descriptions are in our own words. No logos or art, no copies or "unlimited" versions, no LinkedIn games.
//  - Ids are 2 to 20 lowercase letters, like the logged games' ids. If Mindclub starts logging one, move it to
//    parser.js with the same id and people's stars carry over.
//  - Check the links now and then: node scripts/check-listed.mjs
const CATS = [
  ["words", "Words"],
  ["places", "Places"],
  ["logic", "Logic & puzzles"],
  ["chess", "Chess & cards"],
  ["screen", "Film, music & games"],
  ["trivia", "Trivia & sport"],
  ["new", "New games"],      // recently launched, from small makers. After a month or two, move each to its own category.
                             // Kept in a corner on purpose: last, folded to one line, and without its own filter.
];

// Category and one line about each game Mindclub logs.
const LOGGED_INFO = {
  warmup:      ["logic", "Tap 1 to 16 in order, as fast as you can."],
  wordle:      ["words", "Guess the hidden five-letter word in six tries."],
  connections: ["words", "Sort sixteen words into four groups of four."],
  strands:     ["words", "Find the theme words and the spangram hidden in a grid of letters."],
  mini:        ["words", "Solve the New York Times' small daily crossword."],
  queens:      ["logic", "Place one crown in every row, column and colour region, with no two crowns touching."],
  tango:       ["logic", "Fill the grid with suns and moons so every row and column is balanced."],
  zip:         ["logic", "Draw one path through every cell, passing the numbers in order."],
  pips:        ["logic", "Place dominoes so every coloured region meets its rule, at easy, medium or hard."],
  pinpoint:    ["words", "Guess the category that links five words, revealed one at a time."],
  crossclimb:  ["words", "Solve trivia clues to build a word ladder, one letter change at a time."],
  minisudoku:  ["logic", "Fill a six-by-six sudoku grid."],
  krillion:    ["logic", "Score as many points as you can in Krillion's daily puzzle."],
  quordle:     ["words", "Solve four Wordles at once in nine guesses."],
  octordle:    ["words", "Solve eight Wordles at once."],
  waffle:      ["words", "Swap letters to fix a waffle-shaped word grid in fifteen swaps or fewer."],
  worldle:     ["places", "Guess the country from its outline in six tries."],
  globle:      ["places", "Find the mystery country, guided by how close each guess is."],
  framed:      ["screen", "Name the movie from up to six frames."],
  nerdle:      ["logic", "Guess the hidden maths equation in six tries."],
  hollowchess: ["chess", "Solve the daily puzzle from Hollow Chess, the chess variant where you can move the board's squares."],
  foldcalljam: ["chess", "Fold, call or raise in one real poker hand, then see what the player at the table did."],
  puzzlerush:  ["chess", "Solve as many chess puzzles as you can against the clock on Chess.com, in 3 minutes, 5 minutes or Survival."],
  zetamac:     ["logic", "Answer as many quick arithmetic problems as you can in two minutes, the mental maths drill traders use."],
};

const LISTED = [
  // new games
  ["thread", "Thread", "new", "https://liminawordgame.com/thread/", "Find the hidden six-letter word. Each guess shows the order of your letters, not their places."],
  ["alibi", "Alibi", "new", "https://alibidesk.com/?mode=daily", "Solve the day's case from witness statements on a floor plan."],
  ["tenpai", "Tenpai.gg", "new", "https://tenpai.gg/puzzles", "Pick the best tile to discard from a real riichi mahjong hand."],
  ["lasso", "Lasso", "new", "https://lasso.earth/", "Throw a loop on the map to catch as much of the day's subject as you can."],
  ["checkmatedetective", "Checkmate Detective", "new", "https://checkmatedetective.com/", "Investigate a murder on the chess board and find the checkmate in time."],
  ["inotherwords", "In Other Words", "new", "https://inotherwords.fun/", "Work out five familiar phrases said another way, then name the theme."],
  ["nodarkcorners", "No Dark Corners", "new", "https://nodarkcorners.app/", "Place lanterns so that every corner of the room is lit."],
  ["thestarter", "The Starter", "new", "https://thestartergame.com/", "Swap one letter at a time to make a word that fits each clue."],
  ["lavapuzzle", "Lava Puzzle", "new", "https://lavapuzzle.com/", "Pour lava and water into a map until every area turns to obsidian."],
  ["plazzle", "Plazzle", "new", "https://plazzle.netlify.app/", "Walk four friends across town so they all meet at the same spot."],
  ["whereisthis", "Where is this?", "new", "https://leafers.in/where/", "Tap the globe where the day's photo was taken, in three guesses."],
  ["orderofmagnitude", "Order of Magnitude", "new", "https://order.ofmagnitu.de/", "Estimate six numbers, tiny to enormous, with 30 seconds for each."],
  ["familyviewed", "Family Viewed", "new", "https://familyviewed.wiki/", "Name the most viewed Wikipedia pages on the day's list before three strikes."],
  ["chirle", "Chirle", "new", "https://chirle.signorovit.ch/", "Decide which turned shapes are the same, mirrored or unrelated."],
  // words
  ["spellingbee", "Spelling Bee", "words", "https://www.nytimes.com/puzzles/spelling-bee", "Make words from seven letters, always using the one in the middle."],
  ["squaredle", "Squaredle", "words", "https://squaredle.app/", "Swipe through a square of letters to find every hidden word."],
  ["raddle", "Raddle", "words", "https://raddle.quest/", "Climb from the first word to the last by solving a clue for each step."],
  ["letterboxed", "Letter Boxed", "words", "https://www.nytimes.com/puzzles/letter-boxed", "Link words around the sides of a box until every letter is used."],
  ["contexto", "Contexto", "words", "https://contexto.me/en/", "Find the secret word. Each guess is ranked by how close its meaning is."],
  ["semantle", "Semantle", "words", "https://semantle.com/", "Find the secret word from similarity scores. Spelling doesn't help, only meaning."],
  ["minutecryptic", "Minute Cryptic", "words", "https://www.minutecryptic.com/", "Solve one cryptic crossword clue, with hints when you're stuck."],
  ["weaver", "Weaver", "words", "https://wordwormdormdork.com/", "Turn one word into another by changing a letter at a time."],
  ["celltower", "Cell Tower", "words", "https://www.andrewt.net/puzzles/cell-tower/", "Divide a grid of letters into regions that each spell a word."],
  ["alphaguess", "alphaguess", "words", "https://alphaguess.com/", "Guess the word. Each try tells you if it comes earlier or later in the alphabet."],
  ["squareword", "Squareword", "words", "https://squareword.org/", "Uncover a five-by-five square where every row and column is a word."],
  ["crosshare", "Crosshare", "words", "https://crosshare.org/", "Solve a small daily crossword, made by the site's own members."],
  ["tiledwords", "Tiled Words", "words", "https://tiledwords.com/", "Fit tiles of letters together to rebuild the crossing words."],
  ["stepwords", "Stepwords", "words", "https://stepwords.xyz/", "Climb a ladder of anagrams, one longer word at a time."],
  ["stackdown", "Stackdown", "words", "https://puzzlist.com/stackdown/", "Clear a pile of letter tiles by spelling words from the top."],
  ["absurdle", "Absurdle", "words", "https://qntm.org/files/absurdle/absurdle.html", "An evil Wordle: it keeps changing the hidden word to dodge your guesses."],
  ["antiwordle", "Antiwordle", "words", "https://www.antiwordle.com/", "Wordle backwards: avoid the hidden word for as long as you can."],
  ["dontwordle", "Don't Wordle", "words", "https://dontwordle.com/", "Use up all six guesses without ever finding the hidden word."],
  ["fibble", "Fibble", "words", "https://fibble.xyz/", "An evil Wordle where one clue in every guess is a lie."],
  // places
  ["travle", "Travle", "places", "https://travle.earth/", "Get from one country to another by naming the countries in between."],
  ["tradle", "Tradle", "places", "https://games.oec.world/en/tradle/", "Guess the country from what it exports."],
  ["maptap", "MapTap", "places", "https://maptap.gg/", "Turn the globe and tap as close as you can to each place."],
  ["flagle", "Flagle", "places", "https://www.flagle.io/", "Name the country as its flag is uncovered piece by piece."],
  ["geogrid", "GeoGrid", "places", "https://www.geogridgame.com/", "Fill a three-by-three grid with countries that fit both clues."],
  ["wheretaken", "WhereTaken", "places", "https://wheretaken.teuteuf.fr/", "Guess which country a photo was taken in."],
  ["foodguessr", "FoodGuessr", "places", "https://www.foodguessr.com/", "Guess where in the world a dish comes from."],
  // logic
  ["cluesbysam", "Clues by Sam", "logic", "https://cluesbysam.com/", "Work out who is a criminal and who is innocent from what each person says."],
  ["murdle", "Murdle", "logic", "https://murdle.com/", "Solve a small murder: who did it, where, and with what."],
  ["enclosehorse", "enclose.horse", "logic", "https://enclose.horse/", "Fence in the horse with a few walls, and leave it as much room as you can."],
  ["dailyakari", "Daily Akari", "logic", "https://dailyakari.com/", "Place bulbs to light the whole grid without two shining on each other."],
  ["figure", "Figure", "logic", "https://figure.game/en", "Clear the board of tiles in as few taps as you can."],
  ["shikaku", "ShikakuOfThe.Day", "logic", "https://shikakuofthe.day/", "Split the grid into rectangles, each the size of the number inside it."],
  ["nonodaily", "NonoDaily", "logic", "https://www.nonodaily.com/", "Shade squares from the number clues to reveal a picture."],
  ["regexle", "Regexle", "logic", "https://regexle.com/", "Fill a hexagon crossword where every clue is a regular expression."],
  ["sumplete", "Sumplete", "logic", "https://sumplete.com/", "Cross out numbers until every row and column adds up."],
  ["summle", "Summle", "logic", "https://summle.net/", "Reach the target number using the tiles, in five sums or fewer."],
  ["angle", "Angle", "logic", "https://angle.wtf/", "Guess the size of an angle in four tries."],
  // chess and cards
  ["lichessdaily", "Lichess daily puzzle", "chess", "https://lichess.org/training/daily", "Find the best moves in a position from a real game."],
  ["chesscomdaily", "Chess.com daily puzzle", "chess", "https://www.chess.com/daily-chess-puzzle", "Solve the chess position Chess.com picks for the day."],
  ["echochess", "Echo Chess", "chess", "https://echochess.com/", "Clear the board: your piece becomes whatever it captures."],
  ["pileuppoker", "Pile-Up Poker", "chess", "https://www.puzzmo.com/play/pile-up-poker", "Place cards in a grid to make poker hands across and down."],
  // film, music and games
  ["bandle", "Bandle", "screen", "https://bandle.app/", "Name the song as its instruments join in one by one."],
  ["cinenerdle", "CineNerdle", "screen", "https://www.cinenerdle.app/", "Swap tiles of clues until each row points to a movie."],
  ["cinematrix", "Cinematrix", "screen", "https://www.vulture.com/article/daily-movie-grid-trivia-game-cinematrix.html", "Fill a three-by-three grid with movies that fit both clues."],
  ["actorle", "Actorle", "screen", "https://actorle.com/", "Name the actor from the movies they've been in."],
  ["gaps", "Gaps", "screen", "https://gaps.wtf/", "Name the movie from its missing letters and a few facts."],
  ["crosstune", "Crosstune", "screen", "https://crosstune.io/", "Solve a small crossword where the clues are music."],
  ["harmonies", "Harmonies", "screen", "https://harmonies.io/", "Sort sixteen music squares into four groups."],
  ["guessthegame", "GuessThe.Game", "screen", "https://guessthe.game/", "Name the video game from up to six screenshots."],
  ["pokedoku", "PokeDoku", "screen", "https://pokedoku.com/", "Fill a three-by-three grid with Pokémon that fit both clues."],
  ["loldle", "LoLdle", "screen", "https://loldle.net/", "Name the League of Legends champion from clues, quotes and pictures."],
  // trivia and sport
  ["timdle", "Timdle", "trivia", "https://www.timdle.com/", "Put nine events from history in the right order."],
  ["catfishing", "Catfishing", "trivia", "https://catfishing.net/", "Name ten Wikipedia articles from their categories alone."],
  ["chronophoto", "Chronophoto", "trivia", "https://www.chronophoto.app/daily.html", "Guess the year each of five photos was taken."],
  ["wikitrivia", "Wikitrivia", "trivia", "https://wikitrivia.tomjwatson.com/daily", "Place each card on a timeline, before or after the others."],
  ["anthropeum", "Anthropeum", "trivia", "https://anthropeum.com/", "Guess where and when ten objects were made."],
  ["redactle", "Redactle", "trivia", "https://redactle.net/", "Uncover a blacked-out Wikipedia article one word at a time."],
  ["thrice", "Thrice", "trivia", "https://thrice.geekswhodrink.com/", "Answer trivia with up to three clues. Fewer clues score more."],
  ["metazooa", "Metazooa", "trivia", "https://metazooa.com/", "Find the mystery animal by how closely related your guesses are."],
  ["hoopgrids", "HoopGrids", "trivia", "https://www.hoopgrids.com/", "Fill a three-by-three grid with NBA players who fit both clues."],
  ["missingeleven", "Missing 11", "trivia", "https://playfootball.games/missing-11/", "Name the starting eleven from a famous football match."],
  ["costcodle", "Costcodle", "trivia", "https://costcodle.com/", "Guess the price of a product from Costco."],
  // pictures and colour (in Logic & puzzles)
  ["hexcodle", "Hexcodle", "logic", "https://www.hexcodle.com/", "Guess the hex code of the colour on screen."],
  ["huedle", "Huedle", "logic", "https://www.huedle.uk/", "Move tiles into a smooth colour gradient."],
  ["rotaboxes", "Rotaboxes", "logic", "https://rotaboxes.com/", "Turn the tiles of a scrambled photo the right way up."],
].map(([id, name, cat, url, what]) => {
  const words = name.match(/[A-Za-z0-9]+/g), h = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return { id, name, cat, url, what, listed: true, by: new URL(url).hostname.replace(/^www\./, ""),
    sym: words[0][0].toUpperCase() + (words.length > 1 ? words[1][0] : words[0][1]).toLowerCase(),
    color: ["#3f7d58", "#7a5bb5", "#2f6db5", "#b0532f", "#8f3f71", "#1f7a72", "#4a6fd1", "#96701a", "#a8433f", "#56616f"][h % 10] };
});

// Games grouped by category, the ones Mindclub logs first. `first` holds the few shown before "Show all":
// two of each kind, so a category never opens on logged games alone. `two` is the pair shown on phones.
// New games shows none until it's opened.
const FIRST_IN_CAT = 4;
const FILTERS = [["all", "All"], ["logs", "Logs scores"], ...CATS.filter(c => c[0] !== "new")];
function gamesByCat(logged){
  const all = logged.map(g => ({ ...g, cat: LOGGED_INFO[g.id][0], what: LOGGED_INFO[g.id][1] })).concat(LISTED);
  return CATS.map(([id, name]) => {
    const games = all.filter(g => g.cat === id), listed = games.filter(g => g.listed);
    if(id === "new") return { id, name, games, first: new Set(), two: new Set() };
    const top = games.filter(g => !g.listed).slice(0, Math.max(2, FIRST_IN_CAT - listed.length));
    const first = new Set([...top, ...listed.slice(0, FIRST_IN_CAT - top.length)].map(g => g.id));
    const two = new Set([...new Set([top[0], listed[0], ...games])].filter(Boolean).slice(0, 2).map(g => g.id));
    return { id, name, games, first, two };
  });
}
// Search over a game's name, site and description, ignoring case and accents.
const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const gameMatches = (g, q) => plain(`${g.name} ${g.by} ${g.id} ${g.what || ""}`).includes(plain(q));
