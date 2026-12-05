// Visit counter. Adds 1 to a daily total for this page (and a few button clicks), with the site that linked here.
// No cookies, no IDs, nothing that identifies you. sessionStorage only stops a reload counting twice.
(() => {
  const URL_ = "https://kuiyymiwzsjiwgsgcxqk.supabase.co/rest/v1/rpc/count_visit";
  const KEY = "sb_publishable_0CJotFQiEuc-w1M7ibBj2Q_bDFdw8jj";
  const store = {
    get(k){ try { return sessionStorage.getItem(k); } catch(e){ return null; } },
    set(k, v){ try { sessionStorage.setItem(k, v); } catch(e){} },
  };
  const q = new URLSearchParams(location.search);
  let source = (q.get("utm_source") || q.get("ref") || "").toLowerCase();
  if(!source && document.referrer){
    try { const h = new URL(document.referrer).hostname.replace(/^www\./, ""); if(h && h !== location.hostname) source = h; } catch(e){}
  }
  if(source) store.set("mc-src", source); else source = store.get("mc-src") || "";

  const send = event => {
    try {
      fetch(URL_, { method: "POST", keepalive: true, headers: { apikey: KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ p_path: location.pathname, p_source: source, p_event: event }) }).catch(() => {});
    } catch(e){}
  };

  // The app reports a few things itself (a result logged, nudge buttons), tagged with this visit's source.
  window.mcCount = send;

  // Signed-in people opening the app count as "return", not as new visits.
  let signedIn = false;
  try { signedIn = Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch(e){}
  const key = "mc-v:" + location.pathname;
  if(!store.get(key)){ store.set(key, "1"); send(signedIn ? "return" : "view"); }

  document.addEventListener("click", e => {
    const el = e.target.closest && e.target.closest('[data-act="guest"],[data-act="google"],#authBtn,a[href*="chromewebstore.google.com"],a.btn.primary[href="/"]');
    if(!el) return;
    send(el.dataset.act === "guest" ? "try_guest" : el.dataset.act === "google" ? "google"
       : el.id === "authBtn" ? "email" : el.href && el.href.includes("chromewebstore") ? "extension" : "cta");
  }, true);
})();
