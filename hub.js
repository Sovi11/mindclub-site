/* /games/: search, category filters and the "List your game" form. The games themselves are plain HTML in the page
   (built by scripts/build-pages.mjs), so the list still works without this script. */
(() => {
  const $ = id => document.getElementById(id);
  const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const secs = [...document.querySelectorAll(".xsec")], chips = [...document.querySelectorAll("[data-xcat]")];
  const text = new Map([...document.querySelectorAll(".xg")].map(g => [g, plain(g.querySelector(".xt").textContent)]));
  let cat = "all";

  function draw(){
    const q = plain($("hubSearch").value.trim()), brief = cat === "all" && !q;
    let any = false;
    for(const s of secs){
      let n = 0;
      for(const g of s.querySelectorAll(".xg")){
        const on = (cat === "all" || cat === s.dataset.cat || (cat === "logs" && "log" in g.dataset)) && text.get(g).includes(q);
        g.hidden = !on; n += on;
      }
      s.hidden = !n; any ||= n > 0;
      s.classList.toggle("brief", brief);
    }
    chips.forEach(c => { const on = c.dataset.xcat === cat; c.classList.toggle("on", on); c.setAttribute("aria-pressed", on); });
    $("hubNone").hidden = any;
  }
  $("hubSearch").addEventListener("input", draw);
  document.addEventListener("click", e => {
    const c = e.target.closest("[data-xcat]"), more = e.target.closest("[data-xmore]");
    if(c){ cat = c.dataset.xcat; draw(); }
    if(more){
      const open = more.closest(".xsec").classList.toggle("open");
      more.setAttribute("aria-expanded", open);
      more.textContent = open ? "Show fewer" : `Show all ${more.dataset.xmore}`;
    }
  });
  draw();   // the browser may have kept a search from before a reload

  // Goes to the owner through the same private message box as the contact form. Nothing is listed automatically.
  $("makerForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, v = n => f.elements[n].value.trim(), note = $("makerNote"), btn = f.querySelector("button");
    const say = (cls, msg) => { note.className = "note " + cls; note.textContent = msg; };
    let link = v("link");
    if(link && !/^https?:\/\//i.test(link)) link = "https://" + link;
    let ok = false; try { ok = new URL(link).hostname.includes("."); } catch(err) {}
    if(v("name").length < 2) return say("err", "Enter the game's name.");
    if(!ok) return say("err", "Enter a link to the game, like https://example.com.");
    btn.disabled = true;
    try {
      const r = await fetch(MINDCLUB_CONFIG.supabaseUrl + "/rest/v1/rpc/send_feedback", {
        method: "POST", headers: { apikey: MINDCLUB_CONFIG.supabaseKey, "Content-Type": "application/json" },
        body: JSON.stringify({ p_reply_to: v("email") || null,
          p_message: `[List a game] ${v("name")}\n${link}\n${v("line") || "(no description)"}\n${v("who") === "make" ? "I make it" : "I play it"}` }) });
      if(!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "failed");
      f.reset();
      say("ok", "Thanks, your request was sent. If the game is a fit, it will appear here.");
      window.mcCount?.("feedback");
    } catch(err) {
      say("err", /too many/.test(err.message) ? "Lots of messages right now. Try again in a little while." : "Couldn't send. Check your connection and try again.");
    }
    btn.disabled = false;
  });
})();
