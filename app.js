/* Mindclub web app: accounts, follows, challenges and results backed by Supabase. */
const sb = supabase.createClient(MINDCLUB_CONFIG.supabaseUrl, MINDCLUB_CONFIG.supabaseKey);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const PALETTE = ["#e2552d","#3e8fb0","#8a5cc2","#2f7d4f","#c2417a","#d98a3a"];
const colorFor = id => PALETTE[[...String(id)].reduce((a,c)=>a+c.charCodeAt(0),0) % PALETTE.length];
const dayKey = (d=new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
const mondayOf = d => addDays(d, -((d.getDay()+6)%7));
const daysAgo = key => Math.round((new Date(dayKey() + "T12:00") - new Date(key + "T12:00")) / 864e5);
const prettyDay = key => new Date(key + "T12:00").toLocaleDateString(undefined, { weekday:"short", day:"numeric", month:"short",
  ...(key.slice(0, 4) !== dayKey().slice(0, 4) ? { year:"numeric" } : {}) });
// Which day a result belongs to: from its puzzle number when we know the game's calendar, else today.
function resultDay(p){
  const d = puzzleDate(p);
  if(!d) return dayKey();
  const key = dayKey(d);
  return daysAgo(key) === -1 && !keepsOwnDay(p) ? dayKey() : key;   // a "tomorrow" number is a timezone edge: count it today
}
const MAX_BACKFILL = 7;
// Mindclub's own game: tap 1 to 16 in order, the same grid for everyone each day. It needs no other site and no
// pasting, so a new guest can have a first score in about 15 seconds. Kept out of parser.js: it has no share text.
const WARMUP = { id:"warmup", name:"Warm-up", sym:"Wu", color:"#0e7490", by:"Mindclub", url:"#", own:true };
GAMES.unshift(WARMUP);
// One sample result per game, used for the demo friend.
const DEMO = Object.fromEntries(Object.values(SAMPLES).map(parse).filter(Boolean).map(p => [p.game, p]));
DEMO.wordle = { ...DEMO.wordle, label: "4/6", score: 4 };
DEMO.warmup = { game: "warmup", label: "24.0s", score: 240 };   // tenths of a second
// Phones and tablets: no keyboard shortcuts, and auto-log (clipboard on focus) doesn't work there.
const TOUCH = matchMedia("(pointer: coarse)").matches;
const KEYV = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘V" : "Ctrl+V";
// The extension installs from the Chrome Web Store in Chrome and Chromium browsers (Brave, Edge, Arc) on desktop.
const EXT_URL = "https://chromewebstore.google.com/detail/mindclub/mbjkoedlkpmpnnkhfnbdiopgcekjojam";
const CAN_EXT = !TOUCH && /Chrome\//.test(navigator.userAgent);
const local = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch(e) { return null; } },
  set(k,v){ try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} },
};

/* ================= state ================= */
const S = {
  user: null, profile: null,
  people: [],      // my_people(): everyone I follow or who follows me
  mine: [],        // my results, last ~20 weeks
  board: [],       // following_board rows, Monday..today
  challenges: [],  // my_challenges(), last 2 weeks
  badges: null,    // my_badges(): { best_streak, badges: [{id, earned_on, progress, goal}] }
};
// Badges are worked out on the server from all your history; these are their names and icons.
const BADGES = {
  first:       ["🎯", "First puzzle", "Log your first result"],
  streak3:     ["🔥", "On a roll", "Play 3 days in a row"],
  streak7:     ["🔥", "Week streak", "Play 7 days in a row"],
  streak30:    ["🌋", "Month streak", "Play 30 days in a row"],
  streak100:   ["💯", "Centurion", "Play 100 days in a row"],
  games5:      ["🧭", "Explorer", "Play 5 different games"],
  games10:     ["🗺️", "Collector", "Play 10 different games"],
  results50:   ["📚", "Regular", "Log 50 results"],
  results250:  ["🏛️", "Devotee", "Log 250 results"],
  wordle2:     ["🍀", "Lucky guess", "Solve Wordle in 2"],
  perfectconn: ["💎", "Perfect Connections", "Solve Connections with no mistakes"],
  nohints:     ["🧵", "No hints", "Solve Strands without a hint"],
  squad:       ["👥", "Squad", "Follow 3 people"],
  challenger:  ["⚔️", "Challenger", "Send your first challenge"],
};
const openRows = new Set();   // Today rows the user expanded
const todays = id => S.mine.find(r => r.game === id && r.day === dayKey());
const loggedOn = (id, day) => S.mine.find(r => r.game === id && r.day === day);
const following = () => S.people.filter(p => p.i_follow);
const followers = () => S.people.filter(p => p.follows_me);
// Your starred games, kept in profiles.games: ids from GAMES (logged here) and LISTED (only linked to).
// Until you star or unstar something, that's the games you've logged, topped up with popular ones.
const FRESH_GAMES = 6, MAX_STARS = 50;   // the database takes up to 50
function starIds(){
  if(S.profile?.games) return S.profile.games;
  const ids = GAMES.map(g => g.id), logged = ids.filter(id => S.mine.some(r => r.game === id));
  return logged.concat(ids.filter(id => !logged.includes(id)).slice(0, Math.max(0, FRESH_GAMES - logged.length)));
}
const shownGames = () => { const ids = starIds(); return GAMES.filter(g => ids.includes(g.id)); };   // only ones Mindclub logs
const iconHtml = (g, cls = "") => `<div class="gicon ${cls}" style="background:${g.color}">${gameIcon(g)}</div>`;
const nameOf = uid => uid === S.user?.id ? "You"
  : (S.people.find(m => m.user_id === uid)?.display_name || S.challenges.find(c => c.other_id === uid)?.other_name || "Someone");
const cleanHandle = h => String(h || "").trim().toLowerCase().replace(/^@/, "");
const autoHandle = h => /^player\d{4}$/.test(h || "");   // what make_handle hands out
const profileUrl = () => `${location.origin}${location.pathname}?u=${S.profile?.handle || ""}`;

/* ================= auth ================= */
const isGuest = () => !!S.user?.is_anonymous;
const isUnnamed = () => S.profile.display_name === (S.user.email || "").split("@")[0] || S.profile.display_name === "Guest";

// Guests are real (anonymous) accounts, so follows and challenges work the same.
let justGuest = false;   // tapped "Try it now" on this page load: the warm-up opens as soon as they're in
async function signInGuest(){
  const btn = $("guestBtn");
  btn.disabled = true; btn.textContent = "Starting...";
  justGuest = true;
  const { error } = await sb.auth.signInAnonymously();
  btn.disabled = false; btn.textContent = "Try it now";
  if(error){
    justGuest = false;
    $("guestNotice").hidden = false;
    $("guestNotice").textContent = /disabled/i.test(error.message) ? "Guest sign-in is turned off right now. Use your email instead."
      : /rate|many/i.test(error.message) ? "Too many guest sign-ins from this network. Try again later, or use your email."
      : error.message;
  }
}
// Turning a guest into a normal account: Supabase emails a link; once it's clicked, the guest keeps everything.
$("keepForm").onsubmit = async e => {
  e.preventDefault();
  const email = $("keepEmail").value.trim(), btn = e.submitter || $("keepForm").querySelector("button");
  btn.disabled = true;
  const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: location.origin + location.pathname });
  btn.disabled = false;
  $("keepErr").hidden = !error;
  if(error){
    $("keepErr").textContent = /already|registered|exists/i.test(error.message)
      ? "That email already has a Mindclub account. Sign out and sign in with it instead." : error.message;
    return;
  }
  $("keepForm").hidden = true;
  $("guestHint").textContent = `We sent a link to ${email}. Click it in this browser and your guest account becomes a normal one, with everything kept.`;
};
// Google sign-in. A guest links Google to their account instead, so nothing they logged is lost
// (needs "Allow manual linking" on in Supabase Auth).
async function signInGoogle(keepGuest){
  const redirectTo = location.origin + location.pathname;
  const { error } = keepGuest
    ? await sb.auth.linkIdentity({ provider: "google", options: { redirectTo } })
    : await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  if(!error) return;   // the browser is on its way to Google
  const box = keepGuest ? $("keepErr") : $("authNotice");
  box.hidden = false;
  box.textContent = /already|exists|linked/i.test(error.message)
    ? "That Google account already has a Mindclub account. Sign out and sign in with Google instead."
    : /not enabled|unsupported|disabled/i.test(error.message) ? "Google sign-in isn't switched on yet. Use an email link for now."
    : error.message;
}
// A profile link (?u=handle) is remembered across the email sign-in round trip.
const urlFollow = new URLSearchParams(location.search).get("u");
if(urlFollow){
  const g = new URLSearchParams(location.search).get("g");
  local.set("mc-follow", cleanHandle(urlFollow));
  local.set("mc-follow-game", G(g) ? g : null);
  history.replaceState(null, "", location.pathname);
}
if(new URLSearchParams(location.search).get("connect") === "extension"){
  local.set("mc-connect-ext", true); history.replaceState(null, "", location.pathname);
}
// "Save to Mindclub" on a game's own site opens #log=<its share text>. It only fills in the log box: nothing is saved
// until they tap Save. Kept until signed in, like a result from the landing demo.
let linkedResult = "";
if(location.hash.startsWith("#log=")){
  try { linkedResult = decodeURIComponent(location.hash.slice(5)).slice(0, 1000); } catch(e) {}
  if(!parse(linkedResult)) linkedResult = "";
  if(linkedResult) local.set("mc-demo-paste", linkedResult);
  history.replaceState(null, "", location.pathname);
}
// The "Turn off challenge emails" link in a challenge email. Kept until signed in.
if(new URLSearchParams(location.search).get("emails") === "off"){
  local.set("mc-emails-off", true); history.replaceState(null, "", location.pathname);
}


$("authForm").onsubmit = async e => {
  e.preventDefault();
  const email = $("authEmail").value.trim();
  $("authBtn").disabled = true;
  const { error } = await sb.auth.signInWithOtp({ email, options:{ emailRedirectTo: location.origin + location.pathname } });
  $("authBtn").disabled = false;
  if(error){
    $("authNotice").hidden = false;
    $("authNotice").textContent = /rate|seconds/i.test(error.message)
      ? "Too many sign-in emails in a short time. Wait a few minutes and try again."
      : error.message;
    return;
  }
  $("authNotice").hidden = true;
  $("sentTo").textContent = email;
  $("openMail").hidden = !/@(gmail|googlemail)\.com$/i.test(email);
  $("authAsk").hidden = true; $("authSent").hidden = false;
};

// A link that failed (expired, already used) comes back with an error in the URL.
const hashErr = new URLSearchParams(location.hash.slice(1)).get("error_description")
             || new URLSearchParams(location.search).get("error_description");
// Signed out, it shows on the sign-in card; a guest who tried "Keep it with Google" gets it as a toast in the app.
let authMsg = null;
if(hashErr){
  $("authNotice").hidden = false;
  $("authNotice").textContent = authMsg = /expired|invalid/i.test(hashErr)
    ? "That sign-in link has expired or was already used. Enter your email to get a new one."
    : /already|exists/i.test(hashErr) ? "That Google account already has its own Mindclub account. To use it, sign out here and choose Continue with Google. This guest's results won't move over."
    : hashErr;
  history.replaceState(null, "", location.pathname);
}

sb.auth.onAuthStateChange((_event, session) => {
  const u = session?.user || null;
  if(u && u.id === S.user?.id){ S.user = u; if(S.profile) render(); return; }   // same person, e.g. a guest who just added their email
  S.user = u;
  // Defer: calling Supabase inside this callback can deadlock the auth client.
  setTimeout(() => u ? boot() : showAuth(), 0);
});

function showAuth(){
  $("appScreen").hidden = true; $("authScreen").hidden = false;
  document.documentElement.classList.remove("returning");   // set in index.html while a saved sign-in is checked
  const h = local.get("mc-follow"), g = G(local.get("mc-follow-game"));
  $("joinBadge").hidden = !h;
  $("heroInvite").hidden = !h;
  $("joinBadge").textContent = "Sign in to follow the person who sent you this link.";
  if(!h && local.get("mc-connect-ext")){
    $("joinBadge").hidden = false;
    $("joinBadge").textContent = "Last step for the extension: sign in, or tap Try it now, and it connects itself.";
  }
  if(!h && linkedResult){
    $("heroInvite").hidden = false;
    $("heroInvite").textContent = `Your ${G(parse(linkedResult).game).name} result is ready. Tap Try it now to save it, or sign in.`;
  }
  if(h) $("heroInvite").textContent = g ? `@${h} wants you to beat their ${g.name} today. Tap Try it now to take them on.`
                                        : `@${h} sent you their link. Tap Try it now, then follow them in one tap.`;
}

async function boot(){
  $("authScreen").hidden = true; $("appScreen").hidden = false;
  if(authMsg){ const m = authMsg; authMsg = null; setTimeout(() => toast(m, { label: "OK", run(){} }), 1200); }
  // Straight into the warm-up, before their (empty) data has loaded. Not when they came for something else: a
  // friend's link to another game, their own result from the demo, or connecting the extension.
  const to = local.get("mc-follow-game");
  if(justGuest && !local.get("mc-demo-paste") && !local.get("mc-connect-ext") && (!local.get("mc-follow") || to === "warmup")) openWarm();
  justGuest = false;
  await loadAll();
  const h = local.get("mc-follow"), hg = local.get("mc-follow-game");
  if(h && S.profile){ local.set("mc-follow", null); local.set("mc-follow-game", null); if(h !== S.profile.handle) showInvited(h, hg); }
  if(local.get("mc-emails-off") && S.profile){ local.set("mc-emails-off", null); setChallengeEmails(false); }
  // Came from the landing demo with their own result: open the log box with it, instead of the tour.
  const demoPaste = local.get("mc-demo-paste");
  if(demoPaste && S.profile){ local.set("mc-demo-paste", null); setTimeout(() => openModal(demoPaste), 300); }
  else if(local.get("mc-connect-ext")){ local.set("mc-connect-ext", null); setTimeout(connectExtension, 300); }
}

/* ================= data ================= */
let loadSeq = 0;
async function loadAll(){
  const since = dayKey(addDays(new Date(), -140));
  const [p, r, pe] = await Promise.all([
    sb.from("profiles").select("id, display_name, handle, games, on_global, on_best, email_challenges").eq("id", S.user.id).single(),
    sb.from("results").select("game, day, label, score, puzzle, stars, created_at").eq("user_id", S.user.id).gte("day", since),
    sb.rpc("my_people"),
  ]);
  if(p.error || r.error || pe.error){
    $("loadErr").hidden = false;
    return;
  }
  $("loadErr").hidden = true;
  S.profile = p.data; S.mine = r.data; S.people = pe.data || [];
  await loadSocial();
}

async function loadPeople(){
  const { data, error } = await sb.rpc("my_people");
  if(!error){ S.people = data || []; render(); }
}

// Friends' results and challenges. Called after anything that can reveal a score.
async function loadSocial(){
  if(!S.user) return;
  const seq = ++loadSeq;
  const [b, ch, bd] = await Promise.all([
    sb.rpc("following_board", { p_from: dayKey(mondayOf(new Date())), p_to: dayKey() }),
    sb.rpc("my_challenges"),
    sb.rpc("my_badges"),
  ]);
  if(seq !== loadSeq) return;   // a newer request has started
  if(!b.error) S.board = b.data || [];
  if(!ch.error) S.challenges = ch.data || [];
  if(!bd.error && bd.data) setBadges(bd.data);
  render();
}

// Remembers which badges this browser has already shown, so a new one gets a toast once.
function setBadges(data){
  const key = "mc-badges-" + S.user.id;
  const earned = (data.badges || []).filter(b => b.earned_on && BADGES[b.id]).map(b => b.id);
  const seen = local.get(key);
  if(Array.isArray(seen)){
    const fresh = earned.filter(id => !seen.includes(id));
    if(fresh.length){
      const [icon, name] = BADGES[fresh[0]];
      setTimeout(() => toast(`New badge: ${icon} ${name}${fresh.length > 1 ? ` and ${fresh.length - 1} more` : ""}`,
        { label: "See badges", run: () => showView("history") }), 2800);
    }
  }
  local.set(key, earned);
  S.badges = data;
}


// Score-attack games keep your best run of the day in each mode: a worse run doesn't replace it.
const keepsBest = (r, day) => { const old = loggedOn(r.game, day);
  return !!(r.mode && old && old.score != null && r.score != null && old.puzzle === forDay(r, day).puzzle && r.score >= old.score) && old; };
async function saveResult(r, day = dayKey()){
  const best = keepsBest(r, day);
  if(best){ toast(`Kept your best ${G(r.game).name} today: ${best.label}`); return "kept"; }
  r = forDay(r, day);
  const row = { user_id: S.user.id, game: r.game, day, label: r.label, score: r.score ?? null,
                puzzle: r.puzzle || null, stars: r.stars || null, updated_at: new Date().toISOString() };
  const isNew = !loggedOn(r.game, day), first = !S.mine.length;
  const { error } = await sb.from("results").upsert(row, { onConflict: "user_id,game,day" });
  if(error){ toast("Couldn't save: " + error.message); return false; }
  if(isNew) window.mcCount?.("log");
  // A guest's first ever score, once per guest: compare with try_guest to see how many get this far.
  if(isNew && first && isGuest() && local.get("mc-first") !== S.user.id){ local.set("mc-first", S.user.id); window.mcCount?.("guest_first"); }
  S.mine = S.mine.filter(x => !(x.game === row.game && x.day === row.day)).concat({ ...row, created_at: new Date().toISOString() });
  if(local.get("mc-pending")?.game === r.game) local.set("mc-pending", null);
  await loadSocial();   // reveals friends' scores for this game
  return true;
}

function streak(){
  const days = new Set(S.mine.map(r => r.day));
  let d = new Date(); if(!days.has(dayKey(d))) d = addDays(d,-1);
  let n = 0; while(days.has(dayKey(d))){ n++; d = addDays(d,-1); }
  return n;
}

/* ================= render ================= */
function avatar(uid, label){
  const me = uid === S.user.id;
  return `<div class="av" style="background:${me ? "var(--ink)" : colorFor(uid)};${me ? "color:var(--bg)" : ""}">${esc(((me ? S.profile?.display_name : label) || "?")[0].toUpperCase())}</div>`;
}

function render(){
  if(!S.user || !S.profile) return;
  const now = new Date();
  const unnamed = isUnnamed();
  const pending = local.get("mc-pending");
  const p = pending && !todays(pending.game) && Date.now() - pending.at < 6*3600e3 && G(pending.game) ? pending : null;
  // A brand-new account sees a short list and one thing to do. The rest appears after the first result.
  const fresh = isFresh(), starred = starIds();
  // Your starred games, plus any you've logged today, just opened, or been invited or challenged to.
  const onToday = GAMES.filter(g => starred.includes(g.id) || todays(g.id) || g.id === inviteGame || g.id === p?.game
    || S.challenges.some(c => !c.outgoing && c.game === g.id && c.status === "open" && daysAgo(c.day) <= 1));
  const done = onToday.filter(g => todays(g.id)).length;
  $("todaySub").textContent = `${now.toLocaleDateString(undefined,{weekday:"short", day:"numeric", month:"short"})}${fresh || !onToday.length ? "" : ` · ${done} of ${onToday.length} played`}`;
  $("gridFoot").innerHTML = `<button class="btn ghost" data-view="games">Explore more games</button>`;

  const fing = following();
  $("lbPanel").hidden = fresh;
  renderProfile(unnamed, fresh);
  document.querySelectorAll(".profileLink").forEach(el => el.textContent = profileUrl());

  $("backBanner").classList.toggle("show", !!p);
  $("startBar").hidden = !fresh || !!p;
  $("dropzone").classList.toggle("quiet", !p);   // phones: "+ Log a result" does the same job the rest of the time
  if(p) $("backTitle").textContent = `Back from ${G(p.game).name}?`;
  const typed = p && G(p.game).typed;
  $("backType").hidden = !typed;
  if(typed) $("backType").dataset.typed = p.game;
  const bp = document.querySelector('[data-act="backplayed"]');
  bp.classList.toggle("primary", !typed); bp.classList.toggle("ghost", !!typed);
  $("backHint").textContent = typed
    ? (p.game === "zetamac" && extState() === "connected" ? "The extension logs your score when the game ends. Or type it:" : "Type your score to log it.")
    : p && G(p.game).save ? `Tap ${G(p.game).save} under your result. Or copy the result and paste it here.`
    : extState() === "connected"
    ? "Tap Share in the game. The extension logs it."
    : autoOn() ? "Tap Share in the game. It logs itself when you come back to this tab."
    : TOUCH ? "Tap Share in the game, then tap Paste here." : `Tap Share in the game, then press ${KEYV} here.`;
  renderAuto();

  const today = dayKey();
  // Demo friend: shown to people who follow nobody yet, on one game, so they can see the spoiler rule work.
  // It only exists in this page. Nothing is saved and nobody else sees it.
  const demo = !fing.length && !local.get("mc-demo-off")
    ? (onToday.find(g => g.own && (fresh || todays(g.id))) || onToday.find(g => g.id === "wordle") || onToday.find(g => DEMO[g.id]))?.id : null;
  // Search looks through every game, not just the starred ones.
  const q = ($("gameSearch").value || "").trim().toLowerCase();
  $("searchRow").hidden = !q && onToday.length + LISTED.filter(g => starred.includes(g.id)).length <= 8;
  const pool = q ? [...GAMES, ...LISTED].filter(g => gameMatches(g, q)) : [...onToday, ...LISTED.filter(g => starred.includes(g.id))];
  const place = g => g.listed ? 1 : todays(g.id) ? 2 : 0;   // still to play, then only linked to, then done
  const ordered = [...pool].sort((a,b) => place(a) - place(b));
  const chev = `<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
  $("games").innerHTML = ordered.length ? ordered.map(g => {
    if(g.listed) return `<article class="grow listed"><div class="ghd">${starBtn(g, starred)}${iconHtml(g)}
        <div class="gtxt"><div class="gname">${esc(g.name)}</div><div class="gsub">Not logged here · ${esc(g.by)}</div></div>
        <a class="btn play" href="${esc(g.url)}" target="_blank" rel="noopener" aria-label="Play ${esc(g.name)}">Play</a></div></article>`;
    const mine = todays(g.id);
    const rows = S.board.filter(r => r.day === today && r.game === g.id && r.user_id !== S.user.id)
      .map(r => ({ uid: r.user_id, name: nameOf(r.user_id), score: r.score,
        // Score-attack games only compare the same mode: a friend on another mode shows which one, not a score.
        label: r.revealed ? r.label : mine && g.typed && r.puzzle ? `${MODE_NAMES[r.puzzle.split(" ")[1]] || "other"} mode` : "hidden" }));
    if(g.id === demo) rows.push({ uid: "demo", name: "Demo friend", demo: true,
      label: mine ? DEMO[g.id].label : "hidden", score: mine ? DEMO[g.id].score : null });
    let people = rows;
    if(mine){
      people = rows.concat({ uid: S.user.id, name: "You", me: true, label: mine.label, score: mine.score });
      people.sort((a,b) => (a.score ?? Infinity) - (b.score ?? Infinity));
    }
    const scores = people.map(x => x.score).filter(s => s != null && s < FAIL);
    const best = scores.length ? Math.min(...scores) : null;
    const played = rows.filter(x => !x.demo).length;
    const friendsLine = fing.length ? (played ? `${played} of ${fing.length} you follow played` : "") : g.id === demo ? "Showing a demo friend" : "";
    const list = people.length
      ? people.map(x => `<div class="p ${x.me ? "me" : ""} ${mine && x.score === best && best != null ? "best" : ""}">
          ${mine ? `<span class="rank">${rankOf(x, people)}</span>` : ""}${avatar(x.uid, x.name)}${esc(x.name)}${x.demo ? `<span class="demotag">demo</span>` : ""}<span class="res">${esc(x.label)}</span></div>`).join("")
      : `<div class="nofriends">${fing.length ? "Nobody you follow has played yet." : "Your result shows here once you log it."}</div>`;
    const dared = S.challenges.filter(c => !c.outgoing && c.game === g.id && c.day === today && c.status === "open");
    const daredLine = dared.length && !mine
      ? `<div class="chbadge">${esc(dared.slice(0,2).map(c => c.other_name).join(" and "))}${dared.length > 2 ? ` and ${dared.length - 2} more` : ""} challenged you</div>` : "";
    // Collapsed row: your rank once you've played, otherwise who has played (scores stay hidden).
    const meRow = people.find(x => x.me);
    const rk = mine && people.length > 1 && meRow && meRow.score != null ? rankOf(meRow, people) : "";
    const meta = rk ? `<span class="rkc ${rk === 1 ? "first" : ""}">#${rk} of ${people.length}</span>`
      : !mine && rows.length ? `<span class="avs">${rows.slice(0,3).map(x => avatar(x.uid, x.name)).join("")}</span><span class="cnt">${rows.length} played</span>` : "";
    const open = openRows.has(g.id);
    return `<article class="grow ${mine ? "done" : ""} ${open ? "open" : ""}">
      <div class="ghd" data-toggle="${g.id}" role="button" tabindex="0" aria-expanded="${open}">
        ${starBtn(g, starred)}${iconHtml(g)}
        <div class="gtxt"><div class="gname">${g.name}</div><div class="gsub">${esc(g.by)}${friendsLine ? " · " + friendsLine : ""}</div></div>
        <div class="gmeta">${meta}</div>
        ${mine ? `<span class="mine">${esc(mine.label)}</span>`
          : `<a class="btn play" href="${g.url}" target="_blank" rel="noopener" data-play="${g.id}">Play</a>`}
        ${chev}
      </div>
      ${daredLine}
      <div class="gbody">
        <div class="people ${mine ? "" : "locked"}">
          ${list}
          ${!mine && rows.length ? `<div class="lock">${g.id === demo
            ? (g.own ? "Play the " : "Log your ") + esc(g.name) + " to see their score. Friends' scores stay hidden until you've played the same puzzle, so nobody spoils it for you."
            : "Log yours to see their scores."}</div>` : ""}
          ${mine && g.id === demo ? `<div class="demonote">That's how it works with real friends: their score shows once you've played too.
            <span><button class="linkbtn" data-view="people">Find friends</button> · <button class="linkbtn" data-act="copylink">Copy your link</button> · <button class="linkbtn" data-act="hidedemo">Hide demo</button></span></div>` : ""}
        </div>
        ${mine ? `<div class="cardfoot quiet"><button class="linkbtn strong" data-share="${g.id}">Share</button><button class="linkbtn" data-challenge="${g.id}">Challenge followers</button>${!NO_TREND.has(g.id) && S.mine.filter(r => r.game === g.id && r.score != null).length > 1 ? `<button class="linkbtn" data-prog="${g.id}">Your progress</button>` : ""}${g.own ? "" : `<button class="linkbtn" data-act="log"${g.typed ? ` data-typed="${g.id}"` : ""}>Change</button>`}<button class="linkbtn" data-remove="${g.id}|${today}">Remove</button></div>`
               : g.own ? "" : `<div class="cardfoot">${g.typed ? `<button class="btn ghost" data-act="log" data-typed="${g.id}">Type your score</button>` : `<button class="btn ghost" data-act="log">Paste result</button>`}<button class="btn ghost" data-played="${g.id}">I played, no score</button></div>`}
      </div>
    </article>`;
  }).join("") : !q ? `<div class="nomatch">No starred games yet. Star the ones you play and they'll show here.</div>` : `<div class="nomatch">No game called "${esc(q)}" yet.<button class="linkbtn" data-view="games">Suggest it</button></div>`;
  $("gridFoot").hidden = !!q;

  // streak + week
  const s = streak();
  $("streakN").textContent = s; $("streakLbl").textContent = s === 1 ? "day" : "days";
  const monday = mondayOf(now);
  $("week").innerHTML = [...Array(7)].map((_,i) => {
    const d = addDays(monday,i), k = dayKey(d), n = S.mine.filter(r => r.day === k).length;
    return `<div class="wd"><div class="dot ${n ? "full" : ""} ${k === today ? "today" : ""}">${n || ""}</div>${d.toLocaleDateString(undefined,{weekday:"narrow"})}</div>`;
  }).join("");

  // rail
  const lb = weekBoard();
  const max = Math.max(...lb.map(x => x.wins), 1);
  $("lb").innerHTML = lb.map(x => `<div class="row ${x.uid === S.user.id ? "me" : ""}" title="${x.wins} win${x.wins === 1 ? "" : "s"} from ${x.compared} puzzle${x.compared === 1 ? "" : "s"} compared · ${x.played} played this week">
    <span class="rk">${x.rank}</span>${avatar(x.uid, x.n)}
    <span class="nm">${esc(x.n)}</span><div class="bar"><i style="width:${x.wins/max*100}%"></i></div><span class="n">${x.wins}</span><span class="pl">${x.played}</span></div>`).join("")
    + (fing.length ? `<div class="lbnote">A win is the best score on a puzzle you also played. Ties share it.</div>`
                   : `<div class="nofriends" style="margin-top:4px">Follow friends to see who's winning this week.</div>`);


  renderInvite();
  renderWarm();
  renderStreak(s);
  renderNudge(s);
  renderChallenges();
  renderPeople();
  renderBoard();
  renderHistory();
  renderExplore();
}

/* ================= weekly leaderboard =================
   You and the people you follow, Monday to today. For every game and day where at least two of you
   have a comparable score, the best score wins (ties share the win). Friends' scores are only revealed
   on puzzles you played too, so the board only counts those: no spoilers. */
function weekBoard(rows = S.board){
  const ids = [S.user.id, ...following().map(p => p.user_id)];
  const st = new Map(ids.map(id => [id, { uid: id, n: nameOf(id), wins: 0, compared: 0, played: 0 }]));
  const groups = {}, seen = new Set();
  for(const r of rows){
    const s = st.get(r.user_id); if(!s) continue;
    const key = r.game + "|" + (r.puzzle ?? r.day);
    if(seen.has(r.user_id + "|" + key)) continue;   // the same puzzle logged on two days counts once
    seen.add(r.user_id + "|" + key);
    s.played++;
    if(r.revealed && r.score != null) (groups[key] ||= []).push(r);
  }
  for(const rows of Object.values(groups)){
    if(rows.length < 2) continue;
    const best = Math.min(...rows.map(r => r.score));
    for(const r of rows){
      const s = st.get(r.user_id); s.compared++;
      if(r.score === best && best < FAIL) s.wins++;
    }
  }
  const list = [...st.values()].sort((a,b) => b.wins - a.wins || b.played - a.played || (a.uid === S.user.id ? -1 : 1));
  list.forEach((x, i) => x.rank = i && x.wins === list[i-1].wins ? list[i-1].rank : i + 1);
  return list;
}

/* ================= leaderboard page =================
   Friends: weekBoard() over this week or the last 30 days. Everyone: global_board(), which ranks every
   email account by points (10 x the share of players beaten on each puzzle) and never returns a score. */
const isFresh = () => !S.mine.length && !following().length;
function showKeep(){ $("keepOpen").hidden = true; $("keepForm").hidden = false; }
let lbTab = "friends", lbPer = "week", lbSeq = 0;
const lbData = { friends: {}, global: {}, best: {} };
let bestGame = null;
const lbFrom = per => dayKey(per === "today" ? new Date() : per === "week" ? mondayOf(new Date()) : addDays(new Date(), -29));

async function loadBoard(){
  const seq = ++lbSeq, tab = lbTab, per = tab === "best" ? "all" : lbPer;
  renderBoard();
  if(tab === "friends" && per === "week") return;   // that's S.board, already loaded
  const args = { p_from: lbFrom(per), p_to: dayKey() };
  const { data, error } = tab === "best" ? await sb.rpc("best_of") : await sb.rpc(tab === "global" ? "global_board" : "following_board", args);
  lbData[tab][per] = error ? { error: error.message } : { rows: data || [] };
  if(seq === lbSeq) renderBoard();
}

const boardHead = (label, count = "Played") => `<div class="brow bhead"><span class="rk">#</span><span></span><span class="who">Player</span><span></span><span class="sc">${label}</span><span class="pl">${count}</span></div>`;
function boardRow(rank, uid, name, handle, score, played, act = ""){
  const me = uid === S.user.id;
  return `<div class="brow ${me ? "me" : ""} ${rank === 1 ? "first" : ""}"><span class="rk">${rank}</span>${avatar(uid, name)}
    <div class="who"><b>${esc(me ? S.profile.display_name : name)}</b>${me ? `<span>you</span>` : handle ? `<span>@${esc(handle)}</span>` : ""}</div>
    <span class="act">${act}</span><span class="sc">${score}</span><span class="pl">${played}</span></div>`;
}

function renderBoard(){
  if(!S.user || !S.profile) return;
  document.querySelectorAll("[data-lbtab]").forEach(b => b.classList.toggle("on", b.dataset.lbtab === lbTab));
  document.querySelectorAll("[data-lbper]").forEach(b => b.classList.toggle("on", b.dataset.lbper === lbPer));
  const best = lbTab === "best";
  $("lbPers").hidden = best;
  $("bestGames").hidden = true;
  $("board").classList.toggle("best", best);
  if(best) return renderBest();
  const per = lbPer === "today" ? "today" : lbPer === "week" ? "this week" : "over the last 30 days";
  $("lbSub").textContent = lbTab === "friends" ? `You and the people you follow, ${per}.` : `Everyone on Mindclub, ${per}.`;
  $("lbHow").textContent = lbTab === "friends"
    ? "A win is the best score on a puzzle at least two of you played. Ties share it. Friends' scores only count on puzzles you played too, so nothing gets spoiled."
    : "On every puzzle you get up to 10 points: the share of other players you beat, with a tie counting half. Only totals are shown, never scores. Guest accounts aren't listed.";
  const box = $("board");
  const d = lbTab === "friends" && lbPer === "week" ? { rows: S.board } : lbData[lbTab][lbPer];
  if(!d){ box.innerHTML = `<div class="nofriends">Loading…</div>`; return; }
  if(d.error){ box.innerHTML = `<div class="notice err">Couldn't load the leaderboard: ${esc(d.error)}</div>`; return; }

  if(lbTab === "friends"){
    box.innerHTML = boardHead("Wins") + weekBoard(d.rows).map(x => boardRow(x.rank, x.uid, x.n, null, x.wins, x.played)).join("")
      + (following().length ? "" : `<div class="nofriends bnote">Follow friends to compete with them. <button class="linkbtn" data-view="people">Find people</button></div>`);
    return;
  }
  const rows = d.rows;
  const mine = new Set(following().map(p => p.user_id));
  const html = rows.map((r, i) => {
    const gap = i && r.rank > rows[i-1].rank + 1 && r.user_id === S.user.id ? `<div class="bgap">…</div>` : "";
    const act = r.user_id === S.user.id || mine.has(r.user_id) ? "" : `<button class="btn ghost" data-follow="${r.user_id}">Follow</button>`;
    return gap + boardRow(r.rank, r.user_id, r.display_name, r.handle, +(+r.points).toFixed(1), r.played, act);
  }).join("");
  box.innerHTML = rows.length ? boardHead("Points") + html : `<div class="nofriends">Nobody has played ${per} yet.</div>`;
  if(isGuest()) box.innerHTML += `<div class="nofriends bnote">Guests aren't on this board. Add your email or Google to join it.</div>`;
  else box.innerHTML += `<label class="optout"><input type="checkbox" data-act="onglobal" ${S.profile.on_global === false ? "" : "checked"}> Show me here and in People to follow</label>`
    + (S.profile.on_global === false ? `<div class="nofriends bnote">You're hidden from everyone else. Only you see your row.</div>` : "");
}

async function setChallengeEmails(on){
  const { error } = await sb.from("profiles").update({ email_challenges: on }).eq("id", S.user.id);
  if(error) return toast("Couldn't save that: " + error.message);
  S.profile.email_challenges = on;
  toast(on ? "We'll email you when someone challenges you" : "Challenge emails are off");
  renderChallenges();
}

async function setOnGlobal(on){
  const { error } = await sb.from("profiles").update({ on_global: on }).eq("id", S.user.id);
  if(error) return toast("Couldn't save that: " + error.message);
  S.profile.on_global = on;
  lbData.global = {};
  toast(on ? "People can find you on the board again" : "You're hidden from the board and from People to follow");
  loadBoard();
}

// Best of Krillion, Best of Wordle...: everyone's best result ever in one game. Opt-in, because it shows real scores.
function bestList(rows){
  const n = {};
  rows.forEach(r => { if(G(r.game)) (n[r.game] ||= new Set()).add(r.user_id); });
  return Object.keys(n).sort((a,b) => n[b].size - n[a].size || GAMES.indexOf(G(a)) - GAMES.indexOf(G(b)));
}
function renderBest(){
  const box = $("board"), d = lbData.best.all, joined = S.profile.on_best;
  $("lbSub").textContent = "The best score each person has logged, in one game.";
  $("lbHow").textContent = "Only people who joined are listed. Times is how often they've hit that score. Today's scores are added once the day is over.";
  if(!d || d.error){ box.innerHTML = d ? `<div class="notice err">Couldn't load this: ${esc(d.error)}</div>` : `<div class="nofriends">Loading…</div>`; return; }
  const games = bestList(d.rows);
  if(!games.includes(bestGame)) bestGame = games[0] || null;
  $("bestGames").hidden = games.length < 2;
  $("bestGames").innerHTML = games.map(id => `<button class="chip ${id === bestGame ? "on" : ""}" data-best="${id}" aria-pressed="${id === bestGame}">${iconHtml(G(id))}${esc(G(id).name)}</button>`).join("");
  const rows = d.rows.filter(r => r.game === bestGame), modes = [...new Set(rows.map(r => r.mode))];
  box.innerHTML = bestGame ? `<h3>Best of ${esc(G(bestGame).name)}</h3>` + modes.map(m =>
      (m ? `<div class="bmode">${esc(MODE_NAMES[m] || m)}</div>` : "") + boardHead("Best", "Times")
      + rows.filter(r => r.mode === m).map(r => boardRow(r.rank, r.user_id, r.display_name, r.handle, esc(m ? r.label.replace(` · ${MODE_NAMES[m]}`, "").replace(`${m} `, "") : r.label), r.times)).join("")).join("")
    : `<div class="nofriends">Nobody has joined yet.</div>`;
  box.innerHTML += isGuest() ? `<div class="nofriends bnote">Guests aren't listed here. Add your email or Google to join.</div>`
    : joined ? `<label class="optout"><input type="checkbox" data-act="onbest" checked> Show my best scores to everyone</label>`
    : `<div class="nofriends bnote">Only you can see your row. Join to show your best score in each game to everyone on Mindclub. <button class="btn primary" data-act="joinbest">Join Best of</button></div>`;
}
async function setOnBest(on){
  const { error } = await sb.from("profiles").update({ on_best: on }).eq("id", S.user.id);
  if(error){ toast("Couldn't save that: " + error.message); return renderBoard(); }
  S.profile.on_best = on;
  toast(on ? "You're in. Everyone can see your best scores" : "Your best scores are hidden again");
  loadBoard();
}

/* ================= challenges ================= */
// open: still playable; won/lost/tied/noscore: both played; declined; missed: the day passed.
function chState(c){
  if(c.status === "declined") return "declined";
  const mine = c.my_label != null;
  if(mine && c.their_played){
    if(c.my_score == null || c.their_score == null) return "noscore";
    return c.my_score < c.their_score ? "won" : c.my_score > c.their_score ? "lost" : "tied";
  }
  return daysAgo(c.day) > 1 ? "missed" : "open";
}
const OUTCOME = { won:["win","You won"], lost:["loss","You lost"], tied:["","Tied"], noscore:["","No score to compare"],
                  declined:["","Declined"], missed:["","Not finished"] };

function chRow(c, compact){
  const g = G(c.game) || { name: c.game, url: "#", id: c.game };
  const st = chState(c), mine = c.my_label != null;
  const when = c.day === dayKey() ? "today" : daysAgo(c.day) === 1 ? "yesterday" : prettyDay(c.day);
  const who = c.outgoing ? `You challenged <b>${esc(c.other_name)}</b>` : `<b>${esc(c.other_name)}</b> challenged you`;
  const sub = `${esc(g.name)} · ${when}${c.note ? ` · <span class="note">"${esc(c.note)}"</span>` : ""}`;
  let right = "";
  if(st === "open" && !mine){
    right = `<a class="btn dark" href="${g.url}" target="_blank" rel="noopener" data-play="${g.id}">Play</a>`
      + (compact ? "" : c.outgoing ? `<button class="linkbtn" data-cancel="${c.id}">Cancel</button>` : `<button class="linkbtn" data-decline="${c.id}">Decline</button>`);
  } else if(st === "open"){
    right = `<span class="score">You: ${esc(c.my_label)}</span>`
      + (compact ? "" : `<span class="gsub">${c.their_played ? "" : `Waiting for ${esc(c.other_name)}`}</span>`)
      + (c.outgoing && !compact ? `<button class="linkbtn" data-cancel="${c.id}">Cancel</button>` : "");
  } else {
    const [cls, text] = OUTCOME[st];
    const vs = ["won","lost","tied","noscore"].includes(st) ? `<span class="score">${esc(c.my_label)} vs ${esc(c.their_label ?? "Played")}</span>` : "";
    right = `${vs}<span class="outcome ${cls}">${text}</span>`;
  }
  return `<div class="ch">${avatar(c.other_id, c.other_name)}<div class="what">${who}<span class="gsub">${sub}</span></div><div class="acts">${right}</div></div>`;
}

function renderChallenges(){
  const all = S.challenges;
  const waitingMe = all.filter(c => chState(c) === "open" && c.my_label == null);
  const waitingThem = all.filter(c => chState(c) === "open" && c.my_label != null);
  const finished = all.filter(c => chState(c) !== "open");
  $("chIn").innerHTML = waitingMe.map(c => chRow(c)).join("");
  $("chOut").innerHTML = waitingThem.map(c => chRow(c)).join("");
  $("chDone").innerHTML = finished.map(c => chRow(c)).join("");
  // Only the lists with something in them show; with none, one line says so.
  for(const [id, list] of [["chIn", waitingMe], ["chOut", waitingThem], ["chDone", finished]]) $(id).closest(".panel").hidden = !list.length;
  $("chNone").hidden = all.length > 0;
  $("chInCount").textContent = waitingMe.length || "";
  $("chOutCount").textContent = waitingThem.length || "";
  $("chBadge").hidden = !waitingMe.length; $("chBadge").textContent = waitingMe.length;
  // Rail: anything waiting on you, else the latest finished one.
  const rail = waitingMe.length ? waitingMe.slice(0,3) : finished.filter(c => daysAgo(c.day) <= 1).slice(0,2);
  $("chPanel").hidden = !rail.length;
  $("chPanelN").textContent = waitingMe.length ? `${waitingMe.length} to play` : "";
  $("chRail").innerHTML = rail.map(c => chRow(c, true)).join("");

  // Email accounts can turn off "X challenged you" emails; guests have no address to send to.
  $("chEmailOpt").hidden = isGuest();
  $("chEmailOpt").querySelector("input").checked = S.profile?.email_challenges !== false;

  // Waiting challenges show in the tab title, and today's newest one gets a banner on Today.
  document.title = waitingMe.length ? `(${waitingMe.length}) Mindclub` : "Mindclub";
  const hidden = local.get("mc-chbar-hidden") || [];
  const top = waitingMe.find(c => !hidden.includes(c.id));
  const bar = $("chBar");
  bar.hidden = !top;
  if(top){
    const g = G(top.game) || { name: top.game, url: "#", id: top.game };
    const when = top.day === dayKey() ? "today's" : "yesterday's";
    bar.innerHTML = `${avatar(top.other_id, top.other_name)}<div class="itext"><b>⚔️ ${esc(top.other_name)} challenged you to ${when} ${esc(g.name)}</b>
        <div>${top.note ? `"${esc(top.note)}" · ` : ""}${g.own ? "Play it to see who won." : "Play it, then paste your result to see who won."}${waitingMe.length > 1 ? ` <button class="linkbtn" data-view="challenges">${waitingMe.length - 1} more</button>` : ""}</div></div>
      <div class="iacts"><a class="btn dark" href="${g.url}" target="_blank" rel="noopener" data-play="${g.id}">Play ${esc(g.name)}</a>
        ${g.own ? "" : `<button class="btn ghost" data-act="log">Paste result</button>`}<button class="linkbtn" data-chbarx="${top.id}">Later</button></div>`;
  }
}

let chPre = null;   // someone to tick when the challenge box opens from their People row
function openChallenge(gameId, who = null){
  const fers = followers();
  chPre = who;
  if(!fers.length){
    toast("Nobody follows you yet. Send them your link first.", { label: "Copy link", run: copyLink });
    return;
  }
  const games = S.profile.games ? GAMES.filter(g => shownGames().includes(g) || g.id === gameId) : GAMES;
  $("chGame").innerHTML = games.map(g => `<option value="${g.id}" ${g.id === gameId ? "selected" : ""}>${esc(g.name)}${todays(g.id) ? ` (you: ${esc(todays(g.id).label)})` : ""}</option>`).join("");
  if(!gameId){ const played = games.find(g => todays(g.id)); if(played) $("chGame").value = played.id; }
  $("chWho").innerHTML = "";
  drawChWho();
  $("chNote").value = ""; $("chErr").hidden = true; $("chSend").disabled = false;
  $("chBg").classList.add("open");
}
function drawChWho(){
  const game = $("chGame").value, today = dayKey(), fers = followers();
  const already = new Set(S.challenges.filter(c => c.outgoing && c.game === game && c.day === today).map(c => c.other_id));
  const ticked = new Set([...$("chWho").querySelectorAll("input:checked")].map(b => b.value));   // keep picks when the game changes
  if(chPre) ticked.add(chPre);
  $("chWho").innerHTML = fers.map(p => `<label>
      <input type="checkbox" value="${p.user_id}" ${already.has(p.user_id) ? "disabled" : fers.length === 1 || ticked.has(p.user_id) ? "checked" : ""}>
      ${avatar(p.user_id, p.display_name)}${esc(p.display_name)}<span class="gsub">${already.has(p.user_id) ? "already challenged" : "@" + esc(p.handle)}</span></label>`).join("");
}
const closeCh = () => $("chBg").classList.remove("open");
$("chGame").onchange = drawChWho;
$("chAll").onclick = () => {
  const boxes = [...$("chWho").querySelectorAll("input:not(:disabled)")];
  const on = boxes.some(b => !b.checked);
  boxes.forEach(b => b.checked = on);
};
$("chBg").onclick = e => { if(e.target.id === "chBg") closeCh(); };
$("chForm").onsubmit = async e => {
  e.preventDefault();
  const ids = [...$("chWho").querySelectorAll("input:checked")].map(b => b.value);
  const err = m => { $("chErr").hidden = false; $("chErr").textContent = m; };
  if(!ids.length) return err("Pick at least one person.");
  $("chSend").disabled = true;
  const game = $("chGame").value;
  const { data, error } = await sb.rpc("send_challenge", { p_to: ids, p_game: game, p_day: dayKey(), p_note: $("chNote").value.trim() || null });
  $("chSend").disabled = false;
  if(error) return err(/follow you/.test(error.message) ? "You can only challenge people who follow you." : /too many/.test(error.message) ? "That's a lot of challenges for one day. Try again tomorrow." : error.message);
  closeCh();
  toast(data ? `${G(game).name} challenge sent to ${data === 1 ? nameOf(ids[0]) : data + " people"}` : "You'd already challenged them on this one");
  loadSocial();
};
async function chAction(rpc, id, msg){
  const { error } = await sb.rpc(rpc, { p_id: id });
  if(error) return toast("Couldn't do that: " + error.message);
  toast(msg); loadSocial();
}

/* ================= profile ================= */
let profDirty = false;   // typed but not saved: a background refresh must not overwrite it
function renderProfile(unnamed, fresh){
  const p = S.profile, starter = autoHandle(p.handle);
  $("meName").textContent = $("pfName").textContent = p.display_name;
  $("meHandle").textContent = $("pfHandle").textContent = "@" + p.handle;
  $("pfEmail").textContent = S.user.email || "";
  $("meAv").textContent = $("pfAv").textContent = p.display_name[0].toUpperCase();
  if(!profDirty){
    $("nameInput").value = unnamed ? "" : p.display_name;
    $("handleInput").value = starter ? "" : p.handle;
  }
  $("pfHint").textContent = starter ? `@${p.handle} is a starter username. Pick your own so friends can find you.` : "Friends find you by your username.";
  $("guestBar").hidden = !isGuest();
  // A small nudge in the menu, once there's something worth keeping.
  $("profSt").hidden = fresh || !(starter || unnamed || isGuest());
  $("profSt").textContent = starter || unnamed ? "Set up" : "Guest";
}
$("nameForm").addEventListener("input", () => profDirty = true);

/* ================= people ================= */
// People to follow: followers you don't follow back, then people from the Everyone leaderboard this month
// (so nobody who hid themselves there shows up here).
let suggested = null;
async function loadSuggested(){
  const { data, error } = await sb.rpc("global_board", { p_from: lbFrom("month"), p_to: dayKey() });
  if(!error && S.user){ suggested = data || []; renderPeople(); }
}
function toFollow(){
  const back = S.people.filter(p => p.follows_me && !p.i_follow);
  const known = new Set([S.user.id, ...S.people.map(p => p.user_id)]);
  const others = (suggested || []).filter(p => !known.has(p.user_id)).sort((a, b) => b.played - a.played)
    .map(p => ({ user_id: p.user_id, display_name: p.display_name, handle: p.handle, i_follow: false, follows_me: false,
                 why: `${p.played} puzzle${p.played === 1 ? "" : "s"} this month` }));
  return back.concat(others).slice(0, 8);
}
let peopleTab = "following", found = [], invited = null;
function personRow(p, hl, inList, suggestion){
  const me = p.user_id === S.user.id;
  const tag = p.follows_me && !me ? `<span> · follows you</span>` : p.why ? `<span> · ${esc(p.why)}</span>` : "";
  let acts = "";
  if(me) acts = `<span class="gsub">That's you</span>`;
  else if(p.i_follow) acts = `<button class="btn ghost" data-unfollow="${p.user_id}">Following</button>`;
  else acts = `<button class="btn primary" data-follow="${p.user_id}">${p.follows_me ? "Follow back" : "Follow"}</button>`;
  // Challenges go to people who follow you (send_challenge enforces it).
  if(!me && p.follows_me && !suggestion) acts = `<button class="btn ghost" data-chwith="${p.user_id}">Challenge</button>` + acts;
  if(inList && peopleTab === "followers" && p.follows_me) acts += `<button class="linkbtn" data-rmfollower="${p.user_id}" title="Stop them following you">Remove</button>`;
  return `<div class="person ${hl ? "hl" : ""}">${avatar(p.user_id, p.display_name)}
    <div class="who"><b>${esc(p.display_name)}</b><span>@${esc(p.handle)}</span>${tag}</div><div class="acts">${acts}</div></div>`;
}
function renderPeople(){
  const fing = following(), fers = followers();
  $("followingN").textContent = fing.length; $("followersN").textContent = fers.length;
  document.querySelectorAll("[data-ptab]").forEach(b => b.classList.toggle("on", b.dataset.ptab === peopleTab));
  const list = peopleTab === "following" ? fing : fers;
  $("peopleList").innerHTML = list.length ? list.map(p => personRow(p, false, true)).join("")
    : `<div class="nofriends">${peopleTab === "following" ? "You don't follow anyone yet. Find friends by username above, or send them your link." : "Nobody follows you yet. Send friends your link."}</div>`;
  const sug = toFollow();
  $("sugPanel").hidden = !sug.length;
  $("sugList").innerHTML = sug.map(p => personRow(p, false, false, true)).join("");
  // Search results and an invite reflect the latest follow state.
  const fresh = p => ({ ...p, ...(S.people.find(x => x.user_id === p.user_id) || { i_follow: false, follows_me: p.follows_me }) });
  const rows = (invited ? [invited] : []).concat(found.filter(p => p.user_id !== invited?.user_id));
  $("findList").innerHTML = rows.map(p => personRow(fresh(p), p === invited)).join("")
    || ($("findInput").value.trim().length >= 2 ? `<div class="nofriends" style="margin-top:8px">Nobody with a username starting "${esc(cleanHandle($("findInput").value))}".</div>` : "");
}
let findT = null, findSeq = 0;
$("findInput").addEventListener("input", () => {
  clearTimeout(findT);
  findT = setTimeout(async () => {
    const q = cleanHandle($("findInput").value), seq = ++findSeq;
    if(q.length < 2){ found = []; return renderPeople(); }
    const { data } = await sb.rpc("find_people", { p_q: q });
    if(seq !== findSeq) return;
    found = data || []; renderPeople();
  }, 200);
});
$("findForm").onsubmit = e => e.preventDefault();

// Someone opened a friend's link (?u=handle, maybe &g=game): offer a one-tap follow on Today.
let inviteGame = null;
async function showInvited(handle, game){
  const { data } = await sb.rpc("find_people", { p_q: handle });
  const p = (data || []).find(x => x.handle === handle);
  if(!p) return toast(`Couldn't find @${handle}`);
  invited = p; inviteGame = game || null;
  showView("today"); render();
}
function renderInvite(){
  const bar = $("inviteBar");
  if(!invited){ bar.hidden = true; return; }
  const p = { ...invited, ...(S.people.find(x => x.user_id === invited.user_id) || {}) };
  const g = G(inviteGame), name = esc(p.display_name), mine = g && todays(g.id);
  bar.hidden = false;
  if(!p.i_follow){
    bar.innerHTML = `${avatar(p.user_id, p.display_name)}<div class="itext"><b>${name}</b> <span class="gsub">@${esc(p.handle)}</span>
        <div>${g ? `wants you to beat their ${esc(g.name)} today.` : "sent you their link."} Follow them to compare scores. You'll see theirs once you've played.</div></div>
      <div class="iacts"><button class="btn primary" data-follow="${p.user_id}">Follow ${name}</button><button class="linkbtn" data-act="dropinvite">Not now</button></div>`;
  } else if(g && !mine){
    bar.innerHTML = `${avatar(p.user_id, p.display_name)}<div class="itext">You follow <b>${name}</b>. Play today's ${esc(g.name)}${g.own ? "" : ", then log it"} to see who won.</div>
      <div class="iacts"><a class="btn dark" href="${g.url}" target="_blank" rel="noopener" data-play="${g.id}">Play ${esc(g.name)}</a><button class="linkbtn" data-act="dropinvite">Close</button></div>`;
  } else {
    bar.innerHTML = `${avatar(p.user_id, p.display_name)}<div class="itext">You follow <b>${name}</b>. ${g ? `Your ${esc(g.name)} is on the card below.` : "Their results show under Games."}</div>
      <div class="iacts"><button class="linkbtn" data-act="dropinvite">Close</button></div>`;
  }
}

/* ================= streak + daily reminder ================= */
function renderStreak(s){
  const playedToday = S.mine.some(r => r.day === dayKey());
  // One streak piece at a time: the bar until you've played today, then the week panel (the pill where there's no side column).
  const due = s > 0 && !playedToday;
  $("streakPanel").hidden = due || isFresh();
  $("streakPill").hidden = s < 2 || due;
  $("streakPill").textContent = `${s}-day streak`;
  const bar = $("streakBar");
  if(due){
    bar.hidden = false;
    bar.innerHTML = `<div class="sn serif">${s}</div><div class="itext"><b>${s === 1 ? "You played yesterday. Log a game today to start a 2-day streak" : `Keep your ${s}-day streak going`}</b>
      <div class="muted">Log any game today. ${new Date().getHours() >= 18 ? "It resets at midnight." : ""} <button class="linkbtn" data-act="remind">Remind me daily</button></div></div>`;
  } else bar.hidden = true;
}
function openRemind(){
  $("remTime").value = local.get("mc-rem-time") || "08:00";
  $("remBg").classList.add("open");
}
// A repeating calendar event (.ics) works on every phone and computer, with no notifications server.
function reminderIcs(time){
  const [hh, mm] = time.split(":"), t = new Date(); t.setDate(t.getDate() + 1);
  const ymd = `${t.getFullYear()}${String(t.getMonth()+1).padStart(2,"0")}${String(t.getDate()).padStart(2,"0")}`;
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const url = location.origin + location.pathname;
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mindclub//Daily reminder//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:mindclub-daily-${S.profile.handle}@mindclub`, `DTSTAMP:${now}`, `DTSTART:${ymd}T${hh}${mm}00`, "DURATION:PT10M",
    "RRULE:FREQ=DAILY", "SUMMARY:Daily puzzles", `DESCRIPTION:Play today's puzzles and log them: ${url}`, `URL:${url}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0M", "DESCRIPTION:Daily puzzles", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
}
$("remBg").onclick = e => { if(e.target.id === "remBg") $("remBg").classList.remove("open"); };
$("remForm").onsubmit = e => {
  e.preventDefault();
  const time = $("remTime").value || "08:00";
  local.set("mc-rem-time", time);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([reminderIcs(time)], { type: "text/calendar" }));
  a.download = "daily-puzzles-reminder.ics";
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $("remBg").classList.remove("open");
  toast("Open the downloaded file to add the reminder to your calendar");
  render();
};

/* ================= see you tomorrow =================
   Right after you log today, a card says what keeps the streak going and offers a reminder, home screen,
   saving a guest account, and the other games still open today. "Not now" hides it until tomorrow. */
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if(S.profile) render(); });
function renderNudge(s){
  const el = $("doneCard"), today = dayKey();
  const mine = S.mine.filter(r => r.day === today);
  if(!mine.length || local.get("mc-nudge-day") === today){ el.hidden = true; return; }
  const last = [...mine].sort((a,b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
  const g = G(last.game), others = shownGames().filter(x => !todays(x.id)).slice(0, 3);
  const remSet = local.get("mc-rem-time"), canHome = !standalone() && (installEvt || TOUCH);
  el.hidden = false;
  el.innerHTML = `<div class="sn serif">${s || 1}</div>
    <div class="itext"><b>${g ? esc(g.name) + " logged. " : ""}${s <= 1 ? "Your streak starts today." : `That's a ${s}-day streak.`}</b>
      <div class="muted">${s <= 1 ? "Log any game tomorrow to make it 2 days." : "Log any game tomorrow to keep it going."}${isGuest() ? " Guest accounts only live in this browser, so save yours to keep your streak." : ""}</div>
      <div class="nacts">
        ${remSet ? `<span class="gsub">Daily reminder set for ${esc(remSet)}</span>` : `<button class="btn dark" data-act="nudgeremind">Remind me tomorrow</button>`}
        ${isGuest() ? `<button class="btn ghost" data-act="nudgekeep">Save my account</button>` : ""}
        ${canHome ? `<button class="btn ghost" data-act="nudgehome">Add to home screen</button>` : ""}
      </div>
      ${others.length ? `<div class="nmore">Still to play today: ${others.map(o => `<a href="${o.url}" target="_blank" rel="noopener" data-play="${o.id}" data-nudgeplay="1">${esc(o.name)}</a>`).join(" · ")}</div>` : ""}
    </div>
    <button class="linkbtn nclose" data-act="nudgeclose">Not now</button>`;
}
async function nudgeHome(){
  window.mcCount?.("nudge_home");
  if(installEvt){ installEvt.prompt(); installEvt = null; return render(); }
  toast(IOS ? "Tap the Share button at the bottom of Safari, then Add to Home Screen."
            : "Open your browser's menu (the three dots), then Add to Home screen.");
}

/* ================= share a result ================= */
const shareUrl = game => `${location.origin}${location.pathname}?u=${S.profile.handle}${game ? "&g=" + game : ""}`;
// Worded so it never looks like a game's own share text (auto-log ignores it).
function shareText(gameId){
  const r = todays(gameId), g = G(gameId), s = streak();
  const fire = s >= 3 ? ` 🔥 ${s}-day streak.` : "";
  return r && r.score != null && r.score < FAIL ? `⚔️ I got ${r.label} on today's ${g.name}.${fire} Think you can beat me?`
       : `⚔️ I played today's ${g.name}.${fire} Think you can beat me?`;
}
async function shareResult(gameId){
  const text = shareText(gameId), url = shareUrl(gameId);
  if(navigator.share && TOUCH){
    try { await navigator.share({ text, url }); return; }
    catch(e){ if(e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast("Copied. Paste it to a friend or your group chat."); }
  catch(e){ toast("Couldn't copy. Your link is on your Profile."); }
}
function personById(uid){
  return S.people.find(p => p.user_id === uid) || found.find(p => p.user_id === uid) || (invited?.user_id === uid ? invited : null) || suggested?.find(p => p.user_id === uid)
    || Object.values(lbData.global).flatMap(d => d.rows || []).find(p => p.user_id === uid);
}
async function follow(uid){
  const p = personById(uid);
  const { error } = await sb.rpc("follow", { p_user: uid });
  if(error) return toast("Couldn't follow: " + error.message);
  toast(`You follow ${p?.display_name || "them"}`);
  await loadPeople(); loadSocial();
}
async function unfollow(uid){
  const p = personById(uid);
  if(!confirm(`Unfollow ${p?.display_name || "them"}? You'll stop seeing their results.`)) return;
  const { error } = await sb.rpc("unfollow", { p_user: uid });
  if(error) return toast("Couldn't unfollow: " + error.message);
  await loadPeople(); loadSocial();
}
async function removeFollower(uid){
  const p = personById(uid);
  if(!confirm(`Remove ${p?.display_name || "them"} as a follower? They'll stop seeing your results.`)) return;
  const { error } = await sb.rpc("remove_follower", { p_user: uid });
  if(error) return toast("Couldn't remove: " + error.message);
  await loadPeople();
}
async function copyLink(){
  try { await navigator.clipboard.writeText(profileUrl()); toast("Your link is copied. Send it to friends."); }
  catch(e) { toast("Couldn't copy. Your link is on your Profile."); }
}

/* ================= stars + Explore more games ================= */
const starBtn = (g, ids) => { const on = ids.includes(g.id);
  return `<button class="fav ${on ? "on" : ""}" type="button" data-fav="${g.id}" aria-pressed="${on}" aria-label="Star ${esc(g.name)}" title="${on ? "Remove from Your games" : "Add to Your games"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg></button>`; };
let favSaves = Promise.resolve();   // one save at a time, so quick taps land in order
function setStars(ids){
  const before = S.profile.games, uid = S.user.id;
  S.profile.games = ids; render();
  favSaves = favSaves.then(async () => {
    if(S.user?.id !== uid) return;
    const { error } = await sb.from("profiles").update({ games: ids }).eq("id", uid);
    if(!error || S.user?.id !== uid) return;
    if(S.profile.games === ids){ S.profile.games = before; render(); }
    toast("Couldn't save: " + error.message);
  });
}
function toggleStar(id){
  const g = G(id) || LISTED.find(x => x.id === id), ids = starIds(), on = !ids.includes(id); if(!g) return;
  if(on && ids.length >= MAX_STARS) return toast(`You can star up to ${MAX_STARS} games. Unstar one first.`);
  setStars(on ? [...ids, id] : ids.filter(x => x !== id));
  document.querySelector(`.view.on [data-fav="${id}"]`)?.focus({ preventScroll: true });   // the redraw replaced the button
  toast(on ? `${g.name} is in Your games` : `${g.name} removed from Your games`,
    on ? undefined : { label: "Undo", run: () => { if(!starIds().includes(id)) setStars([...starIds(), id]); } });
}
// Every game by category. Each opens with a few; "Show all", a category or a search shows the rest.
let xCat = "all";
const xOpen = new Set();
const NARROW = matchMedia("(max-width:760px)");
NARROW.addEventListener("change", () => S.profile && renderExplore());
function renderExplore(){
  const ids = starIds(), q = ($("pickSearch").value || "").trim(), cats = gamesByCat(GAMES);
  $("pickCount").textContent = `${ids.length} starred`;
  $("xCats").innerHTML = FILTERS.map(([id, name]) =>
    `<button class="tab ${id === xCat ? "on" : ""}" type="button" data-xcat="${id}" aria-pressed="${id === xCat}">${esc(name)}</button>`).join("");
  const card = g => `<div class="xg">${iconHtml(g)}
      <div class="xt"><a class="gname" href="${esc(g.url)}" target="_blank" rel="noopener" ${g.listed ? "" : `data-play="${g.id}"`}>${esc(g.name)}</a>
        <div class="xwhat">${esc(g.what)}</div>
        <div class="xby">${g.listed ? "" : `<span class="logs">Logs scores</span>`}${esc(g.by)}${g.own ? "" : " ↗"}</div></div>
      <div class="xacts">${starBtn(g, ids)}
        <a class="btn play" href="${esc(g.url)}" ${g.own ? "" : `target="_blank" rel="noopener"`} ${g.listed ? "" : `data-play="${g.id}"`} aria-label="Play ${esc(g.name)}">Play</a></div></div>`;
  $("picker").innerHTML = cats.map(c => {
    const found = c.games.filter(g => (xCat === "all" || xCat === c.id || (xCat === "logs" && !g.listed)) && (!q || gameMatches(g, q)));
    if(!found.length) return "";
    const few = found.filter(g => (NARROW.matches ? c.two : c.first).has(g.id));
    const brief = xCat === "all" && !q, open = !brief || xOpen.has(c.id), shown = open ? found : few;
    return `<section class="xsec"><div class="xhd"><h3>${esc(c.name)}</h3>${brief && found.length > few.length
      ? `<button class="linkbtn" type="button" data-xmore="${c.id}" aria-expanded="${open}">${open ? (few.length ? "Show fewer" : "Hide") : `Show ${few.length ? "all " : ""}${found.length}`}</button>` : ""}</div>
      <div class="xlist">${shown.map(card).join("")}</div></section>`;
  }).join("") || `<div class="nomatch">No game matches "${esc(q)}". You can suggest it below.</div>`;
}

let suggestions = null;
async function loadSuggestions(){
  const { data, error } = await sb.rpc("list_game_suggestions");
  if(error){ $("suggestions").innerHTML = `<div class="nofriends">Couldn't load suggestions.</div>`; return; }
  suggestions = data; renderSuggestions();
}
function renderSuggestions(){
  if(!suggestions) return;
  $("suggestions").innerHTML = suggestions.length ? suggestions.map(s => `<div class="sug">
      <button class="vote ${s.voted ? "on" : ""}" data-vote="${s.id}" aria-pressed="${s.voted}" title="${s.voted ? "Take back your vote" : "Vote for this"}">${s.votes} ${s.votes === 1 ? "vote" : "votes"}</button>
      <div class="sname">${esc(s.name)}${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : ""}</div>
      ${s.mine ? `<span class="gsub">your idea</span>` : ""}
    </div>`).join("")
    : `<div class="nofriends">No suggestions yet. Be the first.</div>`;
}
$("suggestForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("sugName").value.trim(), url = $("sugUrl").value.trim();
  const have = GAMES.find(g => g.name.toLowerCase().replace(/^the /, "") === name.toLowerCase().replace(/^the /, ""));
  const err = msg => { $("sugErr").hidden = false; $("sugErr").textContent = msg; };
  if(have) return err(`Mindclub already has ${have.name}. Star it above to keep it in Your games.`);
  if(name.length < 2) return err("Enter the game's name.");
  $("sugErr").hidden = true;
  const btn = e.submitter || $("suggestForm").querySelector("button"); btn.disabled = true;
  const { error } = await sb.rpc("suggest_game", { p_name: name, p_url: url || null });
  btn.disabled = false;
  if(error) return err(/too many/.test(error.message) ? "That's a lot of suggestions for one day. Try again tomorrow."
    : /add your email/.test(error.message) ? "Add your email or Google to your account to suggest games." : error.message);
  $("sugName").value = ""; $("sugUrl").value = "";
  await loadSuggestions();
  toast("Thanks. Your suggestion is in.");
};
async function vote(id){
  const s = suggestions?.find(x => x.id === id); if(!s) return;
  const on = !s.voted;
  s.voted = on; s.votes += on ? 1 : -1; renderSuggestions();
  const { error } = await sb.rpc("vote_game_suggestion", { p_id: id, p_on: on });
  if(error) toast("Couldn't save your vote: " + error.message);
  loadSuggestions();
}

// Equal scores share a rank (1, 1, 3). "Played" with no score goes last, unranked.
function rankOf(x, people){
  if(x.score == null) return "";
  return 1 + people.filter(o => o.score != null && o.score < x.score).length;
}

function ago(iso){
  const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000));
  return m < 60 ? `${m}m ago` : `${Math.floor(m/60)}h ago`;
}

function renderHistory(){
  const now = new Date(), end = addDays(mondayOf(now), 6), start = addDays(end, -20*7 + 1);
  const counts = {}; S.mine.forEach(r => counts[r.day] = (counts[r.day]||0) + 1);
  let cells = "", total = 0;
  for(let d = new Date(start); d <= end; d = addDays(d,1)){
    const n = counts[dayKey(d)] || 0; total += n;
    const lvl = n === 0 ? "" : n < 2 ? "l1" : n < 4 ? "l2" : "l3";
    cells += `<i class="${lvl}" title="${dayKey(d)}: ${n} games" style="${d > now ? "opacity:.35" : ""}"></i>`;
  }
  $("heat").innerHTML = cells; $("heatTotal").textContent = `${total} results`;

  const w = S.mine.filter(r => r.game === "wordle" && r.score != null && r.score < FAIL);
  const fav = Object.entries(S.mine.reduce((a,r) => (a[r.game] = (a[r.game]||0) + 1, a), {})).sort((a,b) => b[1]-a[1])[0];
  $("stats").innerHTML = [
    [S.mine.length, "results logged"], [new Set(S.mine.map(r => r.day)).size, "days played"],
    [w.length ? (w.reduce((a,r) => a + r.score, 0) / w.length).toFixed(1) : "None", "average on solved Wordles"],
    [fav ? (G(fav[0])?.name || fav[0]) : "None", "most played"],
  ].map(([v,k]) => `<div class="panel stat"><div class="v">${esc(v)}</div><div class="k">${k}</div></div>`).join("");

  const rows = [...S.mine].sort((a,b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at));
  $("histRows").innerHTML = rows.length ? rows.map(r => `<tr><td>${new Date(r.day + "T12:00").toLocaleDateString(undefined,{day:"numeric",month:"short"})}</td>
    <td>${G(r.game)?.name || esc(r.game)}${r.puzzle && !G(r.game)?.typed ? ` <span class="gsub">#${esc(r.puzzle)}</span>` : ""}</td><td class="mono">${esc(r.label)}</td>
    <td>${r.stars ? r.stars + "/5" : ""}</td><td class="right"><button class="linkbtn" data-remove="${esc(r.game)}|${r.day}">Remove</button></td></tr>`).join("")
    : `<tr><td colspan="5" class="empty">Nothing logged yet.</td></tr>`;
  renderProgress();
  renderBadges();
}

/* ================= progress in one game =================
   Every scored play of one game as a dot, with a running 5-play average, so you can see if you're improving.
   Up is always better, so games where a low number wins (guesses, times) are drawn upside down. */
const HIGH_WINS = new Set(["krillion","waffle","puzzlerush","zetamac"]);   // stored negative
const TIMED = new Set(["mini","queens","tango","zip","crossclimb","minisudoku","pips","hollowchess"]);
const UNITS = { krillion:"pts", waffle:"stars", connections:"mistakes", strands:"hints", framed:"frames", puzzlerush:"", zetamac:"",
  warmup:"seconds", wordle:"guesses", worldle:"guesses", nerdle:"guesses", pinpoint:"guesses", globle:"guesses", quordle:"guesses", octordle:"guesses" };
// What a failed puzzle counts as, so failing more never looks like improving. Quordle and Octordle have no fair number: left out.
const FAIL_AS = { wordle:7, worldle:7, nerdle:7, framed:7, connections:4, waffle:0 };
// One yes or no a day: nothing to draw as a trend.
const NO_TREND = new Set(["foldcalljam"]);
let progGame = null, progMode = null;

// Runs of different lengths or levels aren't comparable, so each gets its own chart.
function playMode(r){
  if(r.game === "pips") return r.label.split(" ")[0];
  if(r.game !== "puzzlerush" && r.game !== "zetamac") return "";
  const m = String(r.puzzle || "").split(" ")[1];
  return MODE_NAMES[m] || "other";
}

// rows: one game (and mode).
function progressOf(rows, game){
  const plays = rows.filter(r => r.score != null).sort((a,b) => a.day.localeCompare(b.day)).map(r => {
    const failed = r.score >= FAIL;
    return { day: r.day, label: r.label, failed, v: failed ? FAIL_AS[game] ?? null : HIGH_WINS.has(game) ? 0 - r.score : game === "warmup" ? r.score / 10
      : game === "pips" || game === "hollowchess" ? r.score % 100000 : r.score };   // those two add 100000 per level or retry
  });
  const mean = a => a.reduce((s,p) => s + p.v, 0) / a.length;
  const ok = plays.filter(p => p.v != null), solved = ok.filter(p => !p.failed);
  ok.forEach((p,i) => { if(i >= 4) p.avg = mean(ok.slice(i - 4, i + 1)); });
  const high = HIGH_WINS.has(game), out = { plays, ok, high, failed: plays.filter(p => p.failed).length };
  if(!solved.length) return out;
  out.average = mean(ok);
  out.best = solved.reduce((b,p) => (high ? p.v >= b.v : p.v <= b.v) ? p : b);
  if(ok.length >= 6){
    const k = Math.min(5, Math.floor(ok.length / 2));
    out.k = k; out.first = mean(ok.slice(0, k)); out.last = mean(ok.slice(-k));
    out.gain = (out.last - out.first) * (high ? 1 : -1);   // above 0 means better
  }
  return out;
}

function progNum(v, game, unit = true){
  if(TIMED.has(game)){ const s = Math.round(v); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2,"0")}`; }
  const n = Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10, u = UNITS[game];
  return unit && u ? `${n} ${n !== 1 ? u : u === "guesses" ? "guess" : u.slice(0, -1)}` : String(n);
}

function progTicks(lo, hi, timed){
  const steps = timed ? [5,10,15,30,60,120,300,600,1200,1800,3600,7200] : [1,2,5,10,20,50,100,200,500,1000];
  const step = steps.find(s => (hi - lo) / s <= 4) || steps[steps.length - 1];
  const out = []; let t = Math.max(0, Math.floor(lo / step) * step);
  for(; t < hi; t += step) out.push(t);
  out.push(t); if(out.length === 1) out.push(t + step);
  return out;
}

function renderProgress(){
  const scored = S.mine.filter(r => r.score != null && G(r.game) && !NO_TREND.has(r.game)), count = {};
  scored.forEach(r => count[r.game] = (count[r.game] || 0) + 1);
  const games = Object.keys(count).sort((a,b) => count[b] - count[a]);
  $("progPanel").hidden = !games.length;
  if(!games.length) return;
  if(!count[progGame]){ progGame = games[0]; progMode = null; }
  const g = G(progGame), rows = scored.filter(r => r.game === g.id), modes = {};
  rows.forEach(r => modes[playMode(r)] = (modes[playMode(r)] || 0) + 1);
  const modeIds = Object.keys(modes).sort((a,b) => modes[b] - modes[a]);
  if(!modeIds.includes(progMode)) progMode = modeIds[0];

  $("progGames").innerHTML = games.map(id => `<button class="chip ${id === g.id ? "on" : ""}" data-prog="${id}" aria-pressed="${id === g.id}">${iconHtml(G(id))}${esc(G(id).name)} <span class="cn">${count[id]}</span></button>`).join("");
  $("progModes").hidden = modeIds.length < 2;
  $("progModes").innerHTML = modeIds.map(m => `<button class="${m === progMode ? "on" : ""}" data-pgmode="${esc(m)}" aria-pressed="${m === progMode}">${esc(m)}</button>`).join("");

  const p = progressOf(rows.filter(r => playMode(r) === progMode), g.id), n = p.ok.length;
  const num = v => progNum(v, g.id);
  let head;
  if(!p.best) head = "No solved puzzles yet.";
  else if(p.k == null) head = `${esc(p.ok[n-1].label)} last time. Log ${6 - n} more to see if you're improving.`;
  else {
    const flat = num(Math.abs(p.gain)) === num(0), word = TIMED.has(g.id) ? ["faster", "slower"] : ["better", "worse"];
    head = flat ? `Your last ${p.k} average <b>${num(p.last)}</b>, about the same as your first ${p.k}.`
      : `Your last ${p.k} average <b>${num(p.last)}</b>. That's <b class="${p.gain > 0 ? "up" : ""}">${num(Math.abs(p.gain))} ${word[p.gain > 0 ? 0 : 1]}</b> than your first ${p.k} (${progNum(p.first, g.id, false)}).`;
  }
  $("progHead").innerHTML = head;
  $("progSub").textContent = p.best ? [`Best ${num(p.best.v)}`, `average ${num(p.average)}`, `${p.plays.length} play${p.plays.length === 1 ? "" : "s"}`,
    ...(p.failed ? [`${p.failed} failed, ${FAIL_AS[g.id] != null ? `counted as ${FAIL_AS[g.id]}` : "not in the average"}`] : [])].join(" · ") : "";
  $("progKey").innerHTML = `<span><i class="kd"></i>Each play</span>${n >= 6 ? `<span><i class="kl"></i>5-play average</span>` : ""}${p.failed ? `<span><i class="kf"></i>Failed</span>` : ""}`
    + (p.high ? "" : `<span>Higher on the chart is ${TIMED.has(g.id) ? "faster" : `fewer ${UNITS[g.id]}`}</span>`);
  $("progChart").hidden = $("progKey").hidden = !p.best;
  drawProgress(p, g);
}

function drawProgress(p, g){
  const box = $("progChart"), W = box.clientWidth, H = 210;
  if(!W || !p.best){ box.innerHTML = ""; return; }   // hidden view: the ResizeObserver draws it when it opens
  const vals = p.ok.map(x => x.v), ticks = progTicks(Math.min(...vals), Math.max(...vals), TIMED.has(g.id));
  const lo = ticks[0], hi = ticks[ticks.length - 1], L = 44, R = 14, T = 24, B = H - 28;
  const at = d => new Date(d + "T12:00").getTime(), t0 = at(p.plays[0].day), t1 = at(p.plays[p.plays.length - 1].day);
  const x = d => t1 === t0 ? (L + W - R) / 2 : L + 8 + (at(d) - t0) / (t1 - t0) * (W - R - L - 16);
  const y = v => { const f = (v - lo) / (hi - lo); return p.high ? B - f * (B - T) : T + f * (B - T); };
  const py = q => q.v == null ? B : y(q.v);
  const line = p.ok.filter(q => q.avg != null), bx = x(p.best.day), short = d => new Date(d + "T12:00").toLocaleDateString(undefined, { day:"numeric", month:"short" });
  const anchor = bx < L + 40 ? "start" : bx > W - R - 40 ? "end" : "middle";
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(g.name)} over time. ${esc($("progHead").textContent)} ${esc($("progSub").textContent)}. Use the arrow keys to read each play.">
    ${ticks.map(v => `<line class="pgrid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ptick" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${p.failed && v === FAIL_AS[g.id] && v > 0 ? "X" : progNum(v, g.id, false)}</text>`).join("")}
    <text class="ptick" x="${t1 === t0 ? (L + W - R) / 2 : L}" y="${H - 6}" text-anchor="${t1 === t0 ? "middle" : "start"}">${short(p.plays[0].day)}</text>
    ${t1 === t0 ? "" : `<text class="ptick" x="${W - R}" y="${H - 6}" text-anchor="end">${short(p.plays[p.plays.length - 1].day)}</text>`}
    <line class="pcross" y1="${T}" y2="${B}" visibility="hidden"/>
    ${p.plays.map(q => `<circle class="pdot ${q.failed ? "fail" : ""}" cx="${x(q.day)}" cy="${py(q)}" r="4.5"/>`).join("")}
    ${line.length > 1 ? `<polyline class="pavg" points="${line.map(q => `${x(q.day)},${y(q.avg)}`).join(" ")}"/>` : ""}
    <text class="pbest" x="${bx}" y="${y(p.best.v) - 10}" text-anchor="${anchor}">Best ${progNum(p.best.v, g.id, false)}</text>
  </svg><div class="ptip" hidden><b></b><span></span></div>`;

  const svg = box.querySelector("svg"), cross = svg.querySelector(".pcross"), tip = box.querySelector(".ptip"), dots = svg.querySelectorAll(".pdot");
  let cur = -1;
  const show = i => {
    cur = i; dots.forEach((d,j) => d.classList.toggle("hot", j === i));
    cross.setAttribute("visibility", i < 0 ? "hidden" : "visible"); tip.hidden = i < 0;
    if(i < 0) return;
    const q = p.plays[i], px = x(q.day);
    cross.setAttribute("x1", px); cross.setAttribute("x2", px);
    tip.firstChild.textContent = q.label;
    tip.lastChild.textContent = prettyDay(q.day) + (q.avg != null ? ` · 5-play average ${progNum(q.avg, g.id, false)}` : "");
    const half = tip.offsetWidth / 2, ty = py(q);
    tip.style.left = Math.min(W - half, Math.max(half, px)) + "px";
    tip.style.top = (ty - tip.offsetHeight - 12 < 0 ? ty + 12 : ty - tip.offsetHeight - 12) + "px";
  };
  const near = e => { const mx = e.clientX - svg.getBoundingClientRect().left;
    show(p.plays.reduce((b,q,i) => Math.abs(x(q.day) - mx) < Math.abs(x(p.plays[b].day) - mx) ? i : b, 0)); };
  svg.onpointermove = svg.onpointerdown = near;
  svg.onpointerleave = svg.onblur = () => show(-1);
  svg.onkeydown = e => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if(!d) return;
    e.preventDefault(); show(cur < 0 ? (d > 0 ? 0 : p.plays.length - 1) : Math.min(p.plays.length - 1, Math.max(0, cur + d)));
  };
}
let progW = 0;
new ResizeObserver(() => { const w = $("progChart").clientWidth; if(w !== progW){ progW = w; if(w && S.user) renderProgress(); } }).observe($("progChart"));

function renderBadges(){
  const all = (S.badges?.badges || []).filter(b => BADGES[b.id]);
  const done = all.filter(b => b.earned_on).sort((a,b) => b.earned_on.localeCompare(a.earned_on));
  const todo = all.filter(b => !b.earned_on).sort((a,b) => b.progress / b.goal - a.progress / a.goal);
  $("badgeN").textContent = all.length ? `${done.length} of ${all.length}` : "";
  $("badges").innerHTML = [...done, ...todo].map(b => {
    const [icon, name, how] = BADGES[b.id], on = !!b.earned_on;
    return `<div class="badge ${on ? "on" : ""}" title="${esc(how)}"><span class="bi" aria-hidden="true">${icon}</span>
      <div><b>${esc(name)}</b><small>${on ? "Earned " + prettyDay(b.earned_on) : b.goal > 1 ? `${b.progress} of ${b.goal} · ${esc(how)}` : esc(how)}</small>
      ${!on && b.goal > 1 ? `<i class="bprog"><i style="width:${Math.round(b.progress / b.goal * 100)}%"></i></i>` : ""}</div></div>`;
  }).join("") || `<div class="nofriends">Log a result to start earning badges.</div>`;
  const best = S.badges?.best_streak || 0;
  $("streakBest").innerHTML = best || done.length
    ? `${best > 1 ? `Best streak: ${best} days · ` : ""}<button class="linkbtn" data-view="history">${done.length} badge${done.length === 1 ? "" : "s"}</button>` : "";
}

/* ================= log modal ================= */
let detected = null, stars = 0;
// Puzzle Rush and Zetamac share no score, so they get a number box and mode buttons instead of the paste box.
// The form writes the same text you could have pasted, so both ways go through parse().
const TYPED_MODES = { puzzlerush:["3min","5min","survival"], zetamac:["30s","60s","120s","300s","custom"] };
const typedText = (id, n, mode) => `${G(id).name} ${n} · ${MODE_NAMES[mode]}`;
// Text that's about one of those games but has no score in it, like the link Chess.com's Share button copies.
const typedGameIn = t => /puzzle\s*rush|(^|[^a-z])chess\.com/i.test(t) ? "puzzlerush" : /zetamac/i.test(t) ? "zetamac" : null;
const typedBtn = (id, n = "") => `<button class="linkbtn" data-act="log" data-typed="${id}" data-n="${n}">${G(id).name}</button>`;
let typedGame = null, typedMode = null;
function setTyped(id, n = ""){
  typedGame = id;
  $("typedBox").hidden = !id; $("pasteBox").hidden = !!id;
  $("mTitle").textContent = id ? `Log ${G(id).name}` : "Log a result";
  if(!id) return;
  const last = S.mine.filter(r => r.game === id && r.puzzle).sort((a,b) => b.day.localeCompare(a.day))[0]?.puzzle.split(" ")[1];
  typedMode = TYPED_MODES[id].includes(last) ? last : parse(G(id).typed).mode;
  $("typedQ").textContent = id === "puzzlerush" ? "How many puzzles did you solve?" : "What was your score?";
  $("typedN").value = n; onTyped();
}
function onTyped(){
  const n = $("typedN").value = $("typedN").value.replace(/\D/g, "");
  $("typedModes").innerHTML = TYPED_MODES[typedGame].map(m => `<button type="button" class="${m === typedMode ? "on" : ""}" data-tmode="${m}" aria-pressed="${m === typedMode}">${MODE_NAMES[m]}</button>`).join("");
  $("paste").value = n ? typedText(typedGame, n, typedMode) : ""; onInput();
}
function openModal(text = "", typed = null, n = ""){
  $("modalBg").classList.add("open");
  stars = 0; drawStars();
  typed = typed || (parse(text) ? null : typedGameIn(text));
  setTyped(typed, n);
  if(!typed){ $("paste").value = text; onInput(); }
  setTimeout(() => (typed ? $("typedN") : detected ? $("save") : $("paste")).focus(), 30);
}
const closeModal = () => $("modalBg").classList.remove("open");
let detectedDay = null;
function onInput(){
  detected = parse($("paste").value);
  detectedDay = detected ? resultDay(detected) : null;
  const ago = detectedDay ? daysAgo(detectedDay) : 0;
  const tooNew = ago < -1;   // later than tomorrow: a typo in the puzzle number
  const tooOld = ago > MAX_BACKFILL || tooNew;
  const d = $("detect");
  d.classList.toggle("ok", !!detected && !tooOld);
  d.classList.toggle("warn", tooOld);
  if(!detected){
    const t = $("paste").value.trim(), about = typedGameIn(t);
    d.innerHTML = typedGame ? "Type your score above."
      : about ? `<span>There's no score in that text. ${typedBtn(about)}: type your score instead.</span>`
      : /^\d{1,3}$/.test(t) ? `<span>Which game is ${t} from? ${typedBtn("puzzlerush", t)} or ${typedBtn("zetamac", t)}</span>`
      : t ? `Couldn't recognise that text. If it's from a game Mindclub doesn't have yet, <button class="linkbtn" data-view="games">suggest it</button>.`
      : `<span>Paste a result above. Or type a score for ${typedBtn("puzzlerush")} or ${typedBtn("zetamac")}.</span>`;
  } else {
    const head = `<b>${G(detected.game).name}${detected.puzzle ? " #" + esc(detected.puzzle) : ""}</b><span class="lbl mono">${esc(detected.label)}</span>`;
    const existing = loggedOn(detected.game, detectedDay);
    const sub = tooNew ? `That puzzle doesn't come out until ${prettyDay(detectedDay)}. Check the number?`
      : tooOld ? `That puzzle is from ${prettyDay(detectedDay)}. You can log results from the last ${MAX_BACKFILL} days.`
      : ago > 0 ? `This is ${ago === 1 ? "yesterday's" : prettyDay(detectedDay) + "'s"} puzzle, so it'll be saved to that day.`
      : "";
    const best = !tooOld && keepsBest(detected, detectedDay);
    const repl = best ? `Your best today is ${esc(best.label)}, so that stays.`
      : existing && !tooOld ? `This replaces the ${esc(existing.label)} you logged${ago ? " for that day" : " today"}.` : "";
    d.innerHTML = `<div class="dhead">${head}</div>${sub || repl ? `<div class="dnote">${[sub, repl].filter(Boolean).join(" ")}</div>` : ""}`;
  }
  $("save").disabled = !detected || tooOld;
}
function drawStars(){ $("stars").innerHTML = [1,2,3,4,5].map(i => `<button data-star="${i}" class="${i <= stars ? "on" : ""}" aria-label="${i} stars">★</button>`).join(""); }
function toast(t, action){
  const el = $("toast");
  el.textContent = t;
  el.classList.toggle("actionable", !!action);
  if(action){
    const b = document.createElement("button");
    b.textContent = action.label;
    b.onclick = () => { el.classList.remove("show"); action.run(); };
    el.append(b);
  }
  el.classList.add("show"); clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), action ? 8000 : 2600);
}
async function saveDetected(){
  if(!detected || $("save").disabled) return;
  $("save").disabled = true;
  const d = detected, day = detectedDay || dayKey();
  const saved = await saveResult({ ...d, stars }, day);
  if(saved === "kept") closeModal();
  else if(saved){
    closeModal();
    toast(`${G(d.game).name} logged${day === dayKey() ? "" : " for " + prettyDay(day)}`,
          day === dayKey() ? { label: "Share", run: () => shareResult(d.game) } : null);
  }
  else $("save").disabled = false;
}

/* ================= warm-up =================
   Tap 1 to 16 in order. The clock starts on 1, so there's nothing to read against the clock. The grid is shuffled
   from the date, so everyone gets the same one, and your first finish of the day is the one that counts. */
const WARM_N = 16;
let warm = null;   // { day, grid, next, start, ms, state: "play" | "saving" | "failed" | "done", timer }
function warmGrid(day){
  let a = hashText("warmup " + day) >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = [...Array(WARM_N)].map((_, i) => i + 1);
  for(let i = g.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; }
  return g;
}
const warmResult = ms => { const t = Math.min(36000, Math.max(1, Math.round(ms / 100))); return { game: WARMUP.id, label: `${(t / 10).toFixed(1)}s`, score: t }; };
function openWarm(){
  const day = dayKey();
  if(loggedOn(WARMUP.id, day)) return;
  clearInterval(warm?.timer);
  warm = { day, grid: warmGrid(day), next: 1, state: "play" };
  $("warmPlay").hidden = false; $("warmDone").hidden = true;
  $("warmGrid").innerHTML = warm.grid.map(n => `<button type="button" data-n="${n}">${n}</button>`).join("");
  $("warmTime").textContent = "0.0s"; $("warmNext").textContent = "Tap 1 to start";
  $("warmBg").classList.add("open");
}
function closeWarm(){
  if(!$("warmBg").classList.contains("open")) return;
  clearInterval(warm.timer);
  if(warm.state === "play") window.mcCount?.("warm_skip");
  if(warm.state !== "saving") warm = null;
  $("warmBg").classList.remove("open");
  window.scrollTo(0, 0);
}
function tapWarm(btn){
  const w = warm;
  if(w?.state !== "play" || btn.classList.contains("hit")) return;
  if(+btn.dataset.n !== w.next){
    btn.classList.remove("miss"); void btn.offsetWidth; btn.classList.add("miss");
    return;
  }
  const now = performance.now();
  if(w.next === 1){
    w.start = now; window.mcCount?.("warm_start");
    w.timer = setInterval(() => $("warmTime").textContent = `${((performance.now() - w.start) / 1000).toFixed(1)}s`, 100);
  }
  btn.classList.add("hit");
  if(w.next++ < WARM_N){ $("warmNext").innerHTML = `Next: <b>${w.next}</b>`; return; }
  clearInterval(w.timer);
  w.ms = now - w.start;
  window.mcCount?.("warm_done");
  saveWarm();
}
async function saveWarm(){
  const w = warm; if(!w || w.state === "saving") return;
  w.state = "saving"; renderWarm();
  for(let i = 0; i < 50 && !S.profile; i++) await new Promise(ok => setTimeout(ok, 100));   // a slow connection may still be signing in
  const saved = S.profile ? await saveResult(warmResult(w.ms), w.day) : false;
  w.state = saved ? "done" : "failed";
  if(warm === w && !$("warmBg").classList.contains("open")) warm = null;   // closed while saving
  renderWarm();
}
// The result: you against friends who've played, or one demo friend until you have some.
function renderWarm(){
  const w = warm; if(!w || w.state === "play") return;
  const me = warmResult(w.ms);
  $("warmPlay").hidden = true; $("warmDone").hidden = false;
  const rows = S.board.filter(r => r.game === WARMUP.id && r.day === w.day && r.user_id !== S.user.id && r.revealed)
    .map(r => ({ uid: r.user_id, name: nameOf(r.user_id), label: r.label, score: r.score }));
  // Came from a friend's link: following them is what shows their time.
  const ask = invited && !S.people.some(p => p.user_id === invited.user_id && p.i_follow) ? invited : null;
  if(!rows.length && !ask) rows.push({ uid: "demo", name: "Demo friend", demo: true, label: DEMO.warmup.label, score: DEMO.warmup.score });
  const people = rows.concat({ uid: S.user.id, name: "You", me: true, label: me.label, score: me.score }).sort((a,b) => a.score - b.score || (a.me ? -1 : 1));
  const best = people[0].score;
  $("warmTitle").textContent = w.state === "failed" ? "That didn't save" : w.state === "saving" ? `${me.label}. Saving…` : `You did it in ${me.label}`;
  $("warmBoard").innerHTML = people.map(x => `<div class="p ${x.me ? "me" : ""} ${x.score === best ? "best" : ""}"><span class="rank">${rankOf(x, people)}</span>${avatar(x.uid, x.name)}${esc(x.name)}${x.demo ? `<span class="demotag">demo</span>` : ""}<span class="res">${esc(x.label)}</span></div>`).join("")
    + (ask ? `<div class="p">${avatar(ask.user_id, ask.display_name)}${esc(ask.display_name)}<button class="btn primary" data-follow="${ask.user_id}">Follow to see their time</button></div>` : "");
  $("warmNote").textContent = w.state === "failed" ? `You got ${me.label}. Check your connection and try again.`
    : rows.some(x => x.demo) ? "With real friends, their score stays hidden until you've played too. Same for Wordle, Connections and the rest."
    : "Same grid for everyone, with a new one tomorrow.";
  $("warmRetry").hidden = w.state !== "failed"; $("warmShare").hidden = w.state === "failed";
  $("warmShare").disabled = w.state === "saving";
}
// pointerdown, not click: quick taps that slide a little still count. Keyboards send a click with no pointer.
$("warmGrid").addEventListener("pointerdown", e => { const b = e.target.closest("[data-n]"); if(b && e.button === 0) tapWarm(b); });
$("warmGrid").addEventListener("click", e => { const b = e.target.closest("[data-n]"); if(b && e.detail === 0) tapWarm(b); });

/* ================= landing demo =================
   Paste a real result (or pick a sample) and see it ranked against two demo friends, whose scores stay
   hidden until you've "played". Nothing is saved; "Save it" starts a guest account and opens the log box
   with the pasted text, so the first result is one tap away. */
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const plural = (n, w, ws = w + "s") => `${n} ${n === 1 ? w : ws}`;
// A demo friend's result for the same puzzle, a bit better (dir -1) or a bit worse (dir 1), in that game's format.
function demoFriend(p, dir){
  const s = p.score, failed = s >= FAIL;
  const steps = (n, best, worst, label, failLabel) => {          // small whole-number scores, lower is better
    // Nobody beats a perfect result: then both friends do a bit worse, so you win.
    const v = failed ? (dir < 0 ? worst : worst + 1) : n <= best ? n + (dir < 0 ? 1 : 2) : dir < 0 ? n - 1 : n + 1;
    return v > worst ? { label: failLabel, score: FAIL } : { label: label(v), score: v };
  };
  const scale = t => Math.max(5, Math.round(dir < 0 ? t * 0.8 : t * 1.3 + 3));
  switch(p.game){
    case "wordle": case "worldle": case "nerdle": case "framed": return steps(s, 1, 6, v => `${v}/6`, "X/6");
    case "connections": return steps(s, 0, 3, v => v ? plural(v, "mistake") : "Perfect", "Failed");
    case "strands": return steps(s, 0, 9, v => v ? plural(v, "hint") : "No hints", "Failed");
    case "pinpoint": return steps(s, 1, 5, v => plural(v, "guess", "guesses"), "Failed");
    case "globle": { const v = Math.max(1, dir < 0 ? s - 2 : s + 3); return { label: plural(v, "guess", "guesses"), score: v }; }
    case "waffle": { const st = failed ? -1 : -s, v = dir < 0 ? Math.min(5, st + 1) : st - 1;
                     return v < 0 ? { label: "Failed", score: FAIL } : { label: `${v}/5 ★`, score: -v }; }
    case "krillion": { const v = Math.round(-s * (dir < 0 ? 1.15 : 0.85)); return { label: `${v} pts`, score: -v }; }
    case "puzzlerush": case "zetamac": { const v = Math.max(1, Math.round(-s * (dir < 0 ? 1.12 : 0.85)) + (dir < 0 ? 1 : -1));
                     return { label: `${v} · ${MODE_NAMES[p.mode]}`, score: -v }; }
    case "quordle": case "octordle": { const v = failed ? (dir < 0 ? 30 : FAIL) : Math.max(4, s + (dir < 0 ? -2 : 3));
                     return v >= FAIL ? { label: "Failed", score: FAIL } : { label: `Score ${v}`, score: v }; }
    case "pips": { const lvl = Math.floor(s / 100000), t = scale(s % 100000);
                   return { label: `${p.label.split(" ")[0]} ${mmss(t)}`, score: lvl * 100000 + t }; }
    case "foldcalljam": return dir < 0 ? { label: "Matched", score: 0 } : { label: "No match", score: FAIL };
    case "hollowchess": { const clean = s < 100000, t = scale(s % 100000);
                          return { label: mmss(t) + (clean ? " · first try" : ""), score: (clean ? 0 : 100000) + t }; }
    default: { const t = scale(s); return { label: mmss(t), score: t }; }   // the Mini, Queens, Tango, Zip, Crossclimb, Mini Sudoku
  }
}
let demoSample = false, demoCounted = false;
function renderDemo(){
  const raw = $("demoPaste").value.trim(), p = raw ? parse(raw) : null, g = p && G(p.game);
  const friend = ([name, color], extra = "") => `<div class="av" style="background:${color}">${name[0]}</div>${name}${extra}`;
  const head = (gm, sub, mine = "") => `<div class="dhead">${iconHtml(gm)}<div><div class="gname">${esc(gm.name)}</div><div class="gsub">${sub}</div></div>${mine}</div>`;
  const box = $("demoBoard");
  if(!raw){
    box.innerHTML = "";
    return;
  }
  if(!g){
    box.innerHTML = `<div class="dnote warn">Couldn't read that as a game result. Try a sample above, or paste the exact text your game's Share button copies.</div>`;
    return;
  }
  if(!demoCounted){ demoCounted = true; window.mcCount?.("demo_try"); }
  const people = [{ name: "You", me: true, label: p.label, score: p.score },
                  { name: "Maya", color: "#3e8fb0", ...demoFriend(p, -1) },
                  { name: "Sam", color: "#8a5cc2", ...demoFriend(p, 1) }]
    .sort((a, b) => a.score - b.score || (a.me ? -1 : b.me ? 1 : 0));
  people.forEach(x => x.rank = 1 + people.filter(o => o.score < x.score).length);
  const me = people.find(x => x.me), best = people[0], tied = people.filter(x => x.rank === 1).length > 1;
  const verdict = me.rank === 1 && !tied ? `You won today's ${g.name}. Now see if your real friends can beat it.`
    : me.rank === 1 ? `You tied for first. Your friends might break the tie.`
    : `${best.name} won (${best.label}). Think your friends can do better than you?`;
  box.innerHTML = head(g, `Your result vs 2 demo friends`, `<span class="mine">${esc(p.label)}</span>`)
    + people.map(x => `<div class="drow ${x.me ? "me" : ""} ${x.rank === 1 ? "best" : ""} reveal"><span class="rank">${x.rank}</span>`
      + (x.me ? `<div class="av" style="background:var(--ink);color:var(--bg)">Y</div>You` : friend([x.name, x.color]))
      + `<span class="res">${esc(x.label)}</span></div>`).join("")
    + `<div class="dch">${esc(verdict)}</div>`
    + `<div class="dacts"><button class="btn primary" type="button" data-demosave>${demoSample ? "Start with my own results" : "Save this and add my friends"}</button>
       <span class="muted">No sign-up needed.</span></div>`;
}
$("demoPaste").addEventListener("input", () => { demoSample = false; renderDemo(); });
$("demoCard").addEventListener("click", e => {
  const s = e.target.closest("[data-demo]");
  if(s){ $("demoPaste").value = SAMPLES[s.dataset.demo] || ""; demoSample = true; renderDemo(); return; }
  if(e.target.closest("[data-demosave]")){
    window.mcCount?.("demo_save");
    if(!demoSample) local.set("mc-demo-paste", $("demoPaste").value.trim());
    signInGuest();
  }
});
if(linkedResult) $("demoPaste").value = linkedResult;
renderDemo();
$("keyHint").textContent = KEYV;
if(TOUCH){
  document.querySelector("#dropzone b").textContent = "Copied a result? Tap Paste";
  $("paste").placeholder = "Tap here and paste the text the game's Share button copied";
}
$("dropGames").textContent = `Works with ${GAMES.slice(0,-1).filter(g => !g.own).map(g => g.name.replace(/^The /, "the ")).join(", ")} and ${GAMES.at(-1).name}.`;
$("samples").innerHTML = Object.keys(SAMPLES).map(k => `<button data-fill="${k}">${k}</button>`).join("");
$("paste").addEventListener("input", onInput);
$("typedN").addEventListener("input", onTyped);
$("typedN").addEventListener("keydown", e => { if(e.key === "Enter" && !e.ctrlKey && !e.metaKey){ e.preventDefault(); saveDetected(); } });
$("save").onclick = saveDetected;
$("modalBg").onclick = e => { if(e.target.id === "modalBg") closeModal(); };

/* ================= username and name ================= */
const handleError = m => /taken/.test(m) ? "That username is taken. Try another."
  : /handle must/.test(m) ? "Usernames are 3 to 20 letters, numbers or _." : m;
// Saves name and handle. Returns an error message, or null when saved.
async function saveProfile(name, handle){
  name = name.trim().slice(0,40); handle = cleanHandle(handle);
  if(!name) return "Enter your name.";
  if(!/^[a-z0-9_]{3,20}$/.test(handle)) return "Usernames are 3 to 20 letters, numbers or _.";
  if(handle !== S.profile.handle){
    const { error } = await sb.rpc("set_handle", { p_handle: handle });
    if(error) return handleError(error.message);
    S.profile.handle = handle;
  }
  if(name !== S.profile.display_name){
    const { error } = await sb.from("profiles").update({ display_name: name }).eq("id", S.user.id);
    if(error) return error.message;
    S.profile.display_name = name;
  }
  return null;
}
$("nameForm").onsubmit = async e => {
  e.preventDefault();
  const err = await saveProfile($("nameInput").value, $("handleInput").value);
  $("nameErr").hidden = !err; $("nameErr").textContent = err || "";
  if(err) return;
  profDirty = false;
  document.activeElement.blur(); render(); toast("Saved");
};

/* ================= events ================= */
function showView(v){
  closeModal(); if(warm?.state === "done") closeWarm();   // not mid-game: a friend's link calls this while you play
  document.querySelectorAll(".view").forEach(x => x.classList.toggle("on", x.id === "view-" + v));
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("on", b.dataset.view === (v === "games" ? "today" : v))); window.scrollTo(0,0);
  const tab = document.querySelector("#nav .on");   // the menu scrolls sideways on phones
  if(tab) $("nav").scrollLeft = tab.offsetLeft + tab.offsetWidth - $("nav").offsetLeft - $("nav").clientWidth + 50;
  if(v === "games") loadSuggestions();
  if(v === "people" || v === "challenges") { loadPeople(); loadSocial(); }
  if(v === "leaderboard") loadBoard();
  if(v === "people") loadSuggested();
  if(v === "people" && !invited && !TOUCH) setTimeout(() => $("findInput").focus(), 30);
}
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-share],[data-best],[data-fav],[data-xcat],[data-xmore],[data-view],[data-played],[data-play],[data-star],[data-fill],[data-remove],[data-vote],[data-follow],[data-unfollow],[data-rmfollower],[data-challenge],[data-chwith],[data-toggle],[data-decline],[data-cancel],[data-ptab],[data-lbtab],[data-lbper],[data-prog],[data-pgmode],[data-tmode],[data-act]"); if(!el) return;
  const d = el.dataset;
  if(d.share) shareResult(d.share);
  if(d.fav) toggleStar(d.fav);
  if(d.xcat){ xCat = d.xcat; renderExplore(); document.querySelector(`[data-xcat="${xCat}"]`)?.focus({ preventScroll: true }); }
  if(d.xmore){ xOpen.has(d.xmore) ? xOpen.delete(d.xmore) : xOpen.add(d.xmore); renderExplore(); document.querySelector(`[data-xmore="${d.xmore}"]`)?.focus({ preventScroll: true }); }
  if(d.view) showView(d.view);
  if(d.vote) vote(d.vote);
  if(d.follow) follow(d.follow);
  if(d.unfollow) unfollow(d.unfollow);
  if(d.rmfollower) removeFollower(d.rmfollower);
  if(d.challenge != null) openChallenge(d.challenge);
  if(d.chwith) openChallenge("", d.chwith);
  if(d.toggle) toggleRow(el);
  if(d.decline) chAction("decline_challenge", d.decline, "Challenge declined");
  if(d.cancel) chAction("cancel_challenge", d.cancel, "Challenge cancelled");
  if(d.ptab){ peopleTab = d.ptab; renderPeople(); }
  if(d.lbtab){ lbTab = d.lbtab; loadBoard(); }
  if(d.lbper){ lbPer = d.lbper; loadBoard(); }
  if(d.best){ bestGame = d.best; renderBoard(); }
  if(d.prog){ progGame = d.prog; progMode = null; if(!$("view-history").classList.contains("on")) showView("history"); renderProgress(); }
  if(d.tmode){ typedMode = d.tmode; onTyped(); $("typedN").focus(); }
  if(d.pgmode != null){ progMode = d.pgmode; renderProgress(); }
  if(d.chbarx){ local.set("mc-chbar-hidden", [...(local.get("mc-chbar-hidden") || []), d.chbarx].slice(-50)); renderChallenges(); }
  if(d.played){ if(await saveResult({ game:d.played, label:"Played", score:null })) toast(`${G(d.played).name} saved`); }
  if(d.play && d.nudgeplay) window.mcCount?.("nudge_play");
  if(d.play === WARMUP.id){ e.preventDefault(); openWarm(); }
  else if(d.play){
    if(isGuest() && !S.mine.length) window.mcCount?.("guest_play");   // left for a game before any score: compare with guest_first
    local.set("mc-pending", { game:d.play, at:Date.now() }); setTimeout(render, 300);
  }
  if(d.remove){ const [g, day] = d.remove.split("|"); removeResult(g, day); }
  if(d.star){ stars = stars === +d.star ? 0 : +d.star; drawStars(); }
  if(d.fill){ $("paste").value = SAMPLES[d.fill]; onInput(); }
  switch(d.act){
    case "log": openModal("", TYPED_MODES[d.typed] ? d.typed : null, d.n || ""); break;
    case "closemodal": closeModal(); break;
    case "closech": closeCh(); break;
    case "challenge": openChallenge(""); break;
    case "pasteclip": { let t = ""; try { t = await navigator.clipboard.readText(); } catch(err) {} openModal(t); break; }
    case "backskip": local.set("mc-pending", null); render(); window.mcCount?.("back_skip"); break;
    case "backplayed": { const g = local.get("mc-pending")?.game; if(g && await saveResult({ game:g, label:"Played", score:null })) toast(`${G(g).name} saved`); break; }
    case "copylink": copyLink(); break;
    case "onglobal": setOnGlobal(el.checked); break;
    case "onbest": setOnBest(el.checked); break;
    case "joinbest": setOnBest(true); break;
    case "chemails": setChallengeEmails(el.checked); break;
    case "autoon": enableAuto(); break;
    case "exton": connectExtension(); break;
    case "extoff": closeExt(); disconnectExtension(); break;
    case "autooff": local.set("mc-auto", false); render(); toast("Auto-log is off"); break;
    case "authback": $("authSent").hidden = true; $("authAsk").hidden = false; $("authEmail").focus(); break;
    case "guest": signInGuest(); break;
    case "google": signInGoogle(false); break;
    case "googlekeep": signInGoogle(true); break;
    case "dropinvite": invited = null; inviteGame = null; render(); break;
    case "remind": openRemind(); break;
    case "nudgeremind": window.mcCount?.("nudge_remind"); openRemind(); break;
    case "nudgekeep": window.mcCount?.("nudge_keep"); showView("history"); showKeep(); $("guestBar").scrollIntoView({ behavior: "smooth", block: "center" }); $("guestBar").classList.add("flash"); setTimeout(() => $("guestBar").classList.remove("flash"), 1600); break;
    case "nudgehome": nudgeHome(); break;
    case "nudgeclose": local.set("mc-nudge-day", dayKey()); render(); break;
    case "closerem": $("remBg").classList.remove("open"); break;
    case "tour": openTour(); break;
    case "tourclose": closeTour(); break;
    case "warmclose": closeWarm(); break;
    case "warmsave": saveWarm(); break;
    case "warmshare": window.mcCount?.("warm_share"); shareResult(WARMUP.id); break;
    case "keepopen": showKeep(); $("keepEmail").focus(); break;
    case "ext": closeTour(); openExt(); break;
    case "extclose": closeExt(); break;
    // A new extension doesn't run in tabs that were already open, so reload, then connect.
    case "extadded": local.set("mc-connect-ext", true); location.reload(); break;
    case "hidedemo": local.set("mc-demo-off", true); render(); break;
    case "toemail": e.preventDefault(); $("signin").scrollIntoView({ behavior: "smooth" }); setTimeout(() => $("authEmail").focus({ preventScroll: true }), 300); break;
    case "signout":
      if(isGuest() && !confirm("Sign out of this guest account? Guest accounts can't be signed back into, so your results and followers will be lost. To keep them, add your email first.")) break;
      // Otherwise the extension in this browser would keep logging into this account. Other computers stay connected.
      if(extState() === "connected") window.postMessage({ __mindclubSite: true, type: "disconnect" }, location.origin);
      await sb.auth.signOut();
      ["mc-pending","mc-clip-last","mc-follow"].forEach(k => local.set(k, null));
      invited = null; found = []; S.people = []; S.board = []; S.challenges = []; S.badges = null; S.profile = null; suggested = null; profDirty = false; xCat = "all"; xOpen.clear(); $("pickSearch").value = "";
      document.title = "Mindclub: compare Wordle, Connections & Queens scores with friends";
      showView("today");
      break;
    case "retry": loadAll(); break;
  }
});

const modalOpen = () => ["modalBg","chBg","remBg","tourBg","extBg","warmBg"].some(id => $(id).classList.contains("open"));
document.addEventListener("paste", e => {
  if(!S.user || modalOpen() || ["INPUT","TEXTAREA"].includes(document.activeElement.tagName)) return;
  e.preventDefault(); openModal(e.clipboardData.getData("text"));
});
const dz = $("dropzone");
document.addEventListener("dragover", e => { if(!S.user) return; e.preventDefault(); dz.classList.add("hot"); });
document.addEventListener("dragleave", e => { if(!e.relatedTarget) dz.classList.remove("hot"); });
document.addEventListener("drop", e => { if(!S.user) return; e.preventDefault(); dz.classList.remove("hot"); openModal(e.dataTransfer.getData("text")); });
document.addEventListener("keydown", e => {
  if(e.key === "Escape"){ closeModal(); closeCh(); $("remBg").classList.remove("open"); closeTour(); closeExt(); closeWarm(); }
  if(e.key === "/" && S.user && !modalOpen() && !["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName)){ e.preventDefault(); const own = !$("searchRow").hidden; showView(own ? "today" : "games"); $(own ? "gameSearch" : "pickSearch").focus(); }
  if((e.key === "Enter" || e.key === " ") && document.activeElement?.dataset?.toggle){ e.preventDefault(); toggleRow(document.activeElement); }
  if(e.key === "Enter" && (e.metaKey || e.ctrlKey) && $("modalBg").classList.contains("open")) saveDetected();
  if(S.user && !modalOpen() && e.key.toLowerCase() === "l" && !e.metaKey && !e.ctrlKey && !["INPUT","TEXTAREA"].includes(document.activeElement.tagName)){ e.preventDefault(); openModal(); }
});
// Coming back to this tab: reload, so results logged elsewhere (extension, phone) show up.
document.addEventListener("visibilitychange", () => { if(!document.hidden && S.user && S.profile) loadAll(); });

/* ================= auto-log from clipboard =================
   When you come back to this tab, read the clipboard once. If it holds a game
   result you haven't logged today, save it and offer Undo. Anything that isn't
   a game result is ignored and never leaves the browser. */
let clipPermission = "unknown";   // granted | prompt | denied | unsupported
const autoOn = () => clipPermission === "granted" && local.get("mc-auto") !== false
  && document.documentElement.dataset.mindclubExt !== "connected";   // the extension handles it

async function checkClipPermission(){
  if(!navigator.clipboard?.readText || !navigator.permissions?.query){ clipPermission = "unsupported"; return; }
  try {
    const p = await navigator.permissions.query({ name: "clipboard-read" });
    clipPermission = p.state;
    p.onchange = () => { clipPermission = p.state; renderAuto(); };
  } catch(e) { clipPermission = "unsupported"; }   // Safari and Firefox
}

async function enableAuto(){
  try { await navigator.clipboard.readText(); } catch(e) {}
  await checkClipPermission();
  if(clipPermission === "granted"){ local.set("mc-auto", true); toast("Auto-log is on"); }
  else toast("Your browser didn't allow clipboard access");
  render();
}

const hashText = t => [...t].reduce((h,c) => (h * 31 + c.codePointAt(0)) | 0, 7);

let autoBusy = false;
async function autoCheck(){
  if(!S.user || !S.profile || !autoOn() || autoBusy || modalOpen() || !document.hasFocus()) return;
  autoBusy = true;
  try {
    let text = "";
    try { text = await navigator.clipboard.readText(); } catch(e) { return; }
    const p = parse(text);
    if(!p) return;
    const key = hashText(text);
    if(local.get("mc-clip-last") === key) return;     // already handled this exact text
    local.set("mc-clip-last", key);
    if(resultDay(p) !== dayKey()){ openModal(text); return; }   // older puzzle: let the user confirm
    if(todays(p.game)) return;                         // never overwrite silently
    if(await saveResult(p)){
      toast(`${G(p.game).name} ${p.label} logged`, { label: "Undo", run: () => undoResult(p.game) });
    }
  } finally { autoBusy = false; }
}

async function removeResult(game, day){
  const prev = loggedOn(game, day);
  const { error } = await sb.from("results").delete().eq("user_id", S.user.id).eq("game", game).eq("day", day);
  if(error) return toast("Couldn't remove: " + error.message);
  S.mine = S.mine.filter(r => !(r.game === game && r.day === day));
  await loadSocial();
  toast(`${G(game)?.name || game} removed`, prev && { label: "Undo", run: () => saveResult(prev, day) });
}

async function undoResult(game){
  const { error } = await sb.from("results").delete().eq("user_id", S.user.id).eq("game", game).eq("day", dayKey());
  if(error) return toast("Couldn't undo: " + error.message);
  S.mine = S.mine.filter(r => !(r.game === game && r.day === dayKey()));
  await loadSocial(); toast(`${G(game).name} removed`);
}

/* ================= browser extension =================
   The extension's bridge script marks <html data-mindclub-ext="installed|connected">
   and talks to this page with window.postMessage. */
const extState = () => document.documentElement.dataset.mindclubExt || "";
window.addEventListener("message", e => {
  if(e.source !== window || e.origin !== location.origin || !e.data?.__mindclubExt) return;
  if(e.data.type === "connected"){
    if(e.data.ok) openExt(); else toast("Couldn't connect the extension");
  }
  render();
  if($("extBg").classList.contains("open")) paintExt();
});

async function connectExtension(){
  if(!extState()) return openExt("We can't see the extension in this browser yet. Add it first, then try again.");
  const { data: token, error } = await sb.rpc("create_device_token", { p_label: "Chrome extension" });
  if(error) return toast("Couldn't connect the extension: " + error.message);
  window.postMessage({ __mindclubSite: true, type: "connect", token }, location.origin);
}
async function disconnectExtension(quiet){
  await sb.rpc("revoke_device_tokens");
  window.postMessage({ __mindclubSite: true, type: "disconnect" }, location.origin);
  if(!quiet) toast("Extension disconnected");
}

const BROWSER = /Edg\//.test(navigator.userAgent) ? "Edge" : navigator.brave ? "Brave" : "Chrome";
function openExt(warn){ paintExt(warn); $("extBg").classList.add("open"); }
function closeExt(){ $("extBg").classList.remove("open"); }
$("extBg").onclick = e => { if(e.target.id === "extBg") closeExt(); };
// Where the icon hides: browsers put new extensions behind the puzzle-piece button.
const PUZZLE = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 8h4.5a2.5 2.5 0 1 1 5 0H18v4.5a2.5 2.5 0 1 1 0 5V21H4z"/></svg>`;
const PIN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/></svg>`;
const pinHelp = () => `<div class="pinhelp">
    <b>Where's its icon?</b>
    <div class="pinart" aria-hidden="true">
      <div class="pbar"><span class="purl">mindclub.in</span><span class="ppuz">${PUZZLE}</span></div>
      <div class="pmenu"><img src="icon-192.png" alt="" width="20" height="20">Mindclub<span class="ppin">${BROWSER === "Edge" ? "Show in toolbar" : PIN}</span></div>
    </div>
    <div class="muted">Click the puzzle piece at the top right of ${BROWSER}, then ${BROWSER === "Edge" ? "<b>Show in toolbar</b>" : "the pin"} next to Mindclub. After that the icon stays in view, and clicking it shows your latest results.</div>
  </div>`;
function paintExt(warn){
  const st = extState(), on = st === "connected";
  $("extTitle").textContent = on ? "The extension is on" : st ? "One step left" : "Log without pasting";
  $("extBody").innerHTML = on
    ? `<p class="extp">Play a game and tap its <b>Share</b> button. The result logs itself, and a note on the game page confirms it. There's nothing to open.</p>
       ${pinHelp()}
       <div class="mfoot"><button class="btn ghost" data-act="extoff">Disconnect</button><button class="btn primary" data-act="extclose">Done</button></div>`
    : st
    ? `<p class="extp">The extension is installed. Connect it, and your results log themselves when you tap Share in a game.</p>
       <div class="mfoot"><button class="btn ghost" data-act="extclose">Not now</button><button class="btn primary" data-act="exton">Connect</button></div>`
    : `<p class="extp">With the Mindclub extension, your result is logged the moment you tap Share in a game.</p>
       ${warn ? `<div class="notice err">${esc(warn)}</div>` : ""}
       <ol class="extsteps">
         <li><div><b>Add it to ${BROWSER}</b><span>${BROWSER === "Edge" ? "In the store, click Allow extensions from other stores at the top, then Add to Chrome. It works in Edge."
           : BROWSER === "Brave" ? "Opens the Chrome Web Store. Its button says Add to Chrome, and that works in Brave." : "Opens the Chrome Web Store in a new tab."}</span></div><a class="btn primary" href="${EXT_URL}" target="_blank" rel="noopener">Add to ${BROWSER}</a></li>
         <li><div><b>Come back here</b><span>We'll connect it for you.</span></div><button class="btn dark" data-act="extadded">I've added it</button></li>
       </ol>
       <div class="mfoot"><button class="btn ghost" data-act="extclose">Close</button></div>`;
}

function renderAuto(){
  const el = $("howPanel"); if(!el) return;
  $("navExt").hidden = !CAN_EXT;
  $("extSt").textContent = extState() === "connected" ? "On" : extState() ? "Connect" : "Add";
  $("extSt").classList.toggle("on", extState() === "connected");
  el.hidden = extState() === "connected";   // the sidebar says it's on
  if(el.hidden) return;
  if(extState() === "installed"){
    el.innerHTML = `<h3>Connect the extension</h3>
      <p class="note" style="margin-top:0">It's installed. Connect it and results log themselves when you tap Share in a game.</p>
      <button class="btn primary" data-act="exton" style="width:100%;justify-content:center">Connect extension</button>`;
    return;
  }
  const manual = `<ol>
      <li>${TOUCH ? "Tap" : "Click"} <b>Play</b> to open the game.</li>
      <li>Finish it and tap the game's <b>Share</b> button.</li>
      <li>Come back here and ${TOUCH ? "tap <b>Paste</b>" : `press <b>${KEYV}</b>`}.</li></ol>`;
  if(TOUCH){ el.hidden = S.mine.length > 2; el.innerHTML = `<h3>How logging works</h3>${manual}<p class="note">The extension is only for computers. On a phone, paste.</p>`; return; }
  // Desktop Chrome/Brave/Edge without the extension: it's the easiest way, so offer it first.
  if(CAN_EXT && !extState()){
    el.innerHTML = `<h3>Log without pasting</h3>
      <p class="note" style="margin-top:0">The extension logs your result when you tap <b>Share</b> in a game.</p>
      <button class="btn primary" data-act="ext" style="width:100%;justify-content:center">Set it up</button>
      <details><summary>Other ways to log</summary>${autoOn()
        ? `<p class="note">Auto-log is on: come back to this tab after tapping Share. <button class="linkbtn" data-act="autooff">Turn off</button></p>`
        : clipPermission === "prompt" || clipPermission === "granted"
          ? `<p class="note">Or turn on <button class="linkbtn" data-act="autoon">auto-log</button>: it reads your clipboard when you come back to this tab.</p>` : ""}${manual}</details>`;
    return;
  }
  if(autoOn()){
    el.innerHTML = `<h3>Auto-log is on</h3><ol>
      <li>Click <b>Play</b> to open the game in a new tab.</li>
      <li>Finish it and tap the game's <b>Share</b> button.</li>
      <li>Come back to this tab. It logs itself.</li></ol>
      <button class="linkbtn" data-act="autooff">Turn off</button>`;
  } else if(clipPermission === "denied"){
    el.innerHTML = `<h3>How logging works</h3>${manual}
      <p class="note">Auto-log is blocked because clipboard access is off for this site. You can allow it from the site settings next to the address bar.</p>`;
  } else if(clipPermission === "unsupported"){
    el.innerHTML = `<h3>How logging works</h3>${manual}
      <p class="note">Auto-log works in Chrome, Edge, Arc and Brave. This browser needs the ${KEYV} step.</p>`;
  } else {
    el.innerHTML = `<h3>Skip the paste step</h3>
      <p class="note" style="margin-top:0">Turn on auto-log and your result saves itself when you come back from a game. Mindclub only reads your clipboard at that moment, and only keeps it if it's a game result.</p>
      <button class="btn primary" data-act="autoon" style="width:100%;justify-content:center">Turn on auto-log</button>
      <details><summary>Or log by hand</summary>${manual}</details>`;
  }
}

window.addEventListener("focus", () => setTimeout(autoCheck, 150));
document.addEventListener("visibilitychange", () => { if(!document.hidden) setTimeout(autoCheck, 300); });
checkClipPermission().then(() => { renderAuto(); autoCheck(); });
setInterval(() => { if(!document.hidden && S.user) loadSocial(); }, 120000);

sb.auth.getSession().then(({ data }) => { if(!data.session) showAuth(); });

/* ================= search + rows ================= */
function toggleRow(head){
  const row = head.closest(".grow"), id = head.dataset.toggle;
  const open = !row.classList.contains("open");
  row.classList.toggle("open", open); head.setAttribute("aria-expanded", open);
  open ? openRows.add(id) : openRows.delete(id);
}
$("gameSearch").addEventListener("input", render);
$("gameSearch").addEventListener("keydown", e => { if(e.key === "Escape"){ e.target.value = ""; render(); e.target.blur(); } });
$("pickSearch").addEventListener("input", renderExplore);

/* ================= how it works =================
   A short looping animation in three steps (play, paste, compare), on the landing page and behind "How it works".
   Each step redraws the stage, which restarts its CSS animations. It only runs while it's on screen, can be
   paused, and stands still for people who ask their device for less motion. */
const HOW = [
  { ms: 4400, name: "Play", cap: () => "Play a puzzle, then tap its Share button.",
    art: () => `<div class="hgrid">${"nynnn nggny ggggg".replace(/ /g, "").split("").map((c, i) => `<i class="${c}" style="--i:${i}"></i>`).join("")}</div>
      <div class="hshare">Share<span class="htap"></span></div><div class="hcopied">Copied</div>` },
  { ms: 3900, name: "Log", cap: () => extState() === "connected" ? "The extension logs it for you." : TOUCH ? "Come back here and tap Paste." : `Come back here and press ${KEYV}.`,
    art: () => `<div class="hbox"><div class="hkey">${extState() === "connected" ? "Extension" : TOUCH ? "Paste" : KEYV}</div>
      <pre class="hpaste">Wordle 1,989 3/6\n⬛🟨⬛⬛⬛\n⬛🟩🟩⬛🟨\n🟩🟩🟩🟩🟩</pre></div><div class="hok">✓ Wordle saved</div>` },
  { ms: 5200, name: "Compare", cap: () => "Friends' scores unlock once you've played.",
    art: () => `<div class="hrows">${[["You", "3/6", "var(--ink)"], ["Maya", "4/6", "#3e8fb0"], ["Sam", "5/6", "#8a5cc2"]].map(([n, r, c], i) =>
      `<div class="hrow ${i ? "" : "me"}" style="--i:${i}"><span class="hrk">${i + 1}</span><span class="av" style="background:${c}${i ? "" : ";color:var(--bg)"}">${n[0]}</span>${n}<span class="hres">${r}</span></div>`).join("")}</div>
      <div class="hok">You won today</div>` },
];
const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;
function mountHow(el){
  let at = 0, timer = null, visible = false, paused = CALM;
  el.innerHTML = `<div class="hstage" aria-hidden="true"></div><p class="hcap"></p>
    <div class="hsteps">${HOW.map((s, i) => `<button type="button" data-how="${i}"><i></i><span>${i + 1}. ${s.name}</span></button>`).join("")}
    <button type="button" class="hpause" data-how="pause"></button></div>`;
  const stage = el.querySelector(".hstage"), pauseBtn = el.querySelector(".hpause");
  const show = i => {
    at = i; clearTimeout(timer);
    const running = visible && !paused;
    el.classList.toggle("still", paused);
    stage.innerHTML = `<div class="hs hs${i + 1}">${HOW[i].art()}</div>`;
    el.querySelector(".hcap").textContent = HOW[i].cap();
    el.style.setProperty("--ms", HOW[i].ms + "ms");
    el.querySelectorAll("[data-how]:not(.hpause)").forEach((b, n) => {
      b.classList.remove("on"); void b.offsetWidth;   // restart the progress bar
      b.classList.toggle("on", n === i); b.classList.toggle("past", n < i); b.setAttribute("aria-pressed", n === i);
    });
    pauseBtn.textContent = paused ? "▶" : "❚❚"; pauseBtn.setAttribute("aria-label", paused ? "Play animation" : "Pause animation");
    if(running) timer = setTimeout(() => show((at + 1) % HOW.length), HOW[i].ms);
  };
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-how]"); if(!b) return;
    if(b.dataset.how === "pause") paused = !paused;
    show(b.dataset.how === "pause" ? at : +b.dataset.how);
  });
  show(0);
  new IntersectionObserver(([x]) => { if(x.isIntersecting === visible) return; visible = x.isIntersecting; visible ? show(at) : clearTimeout(timer); }, { threshold: .3 }).observe(el);
  return show;
}
mountHow($("howLanding"));
const tourShow = mountHow($("howTour"));
function openTour(){ $("tourExt").hidden = !CAN_EXT || extState() === "connected"; $("tourBg").classList.add("open"); tourShow(0); }
function closeTour(){ $("tourBg").classList.remove("open"); }
$("tourBg").onclick = e => { if(e.target.id === "tourBg") closeTour(); };
