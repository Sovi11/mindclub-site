// arithmetic.zetamac.com has no Share button. When a game ends the page shows ".end" with "Score: N";
// this reads it and hands "Zetamac N · 120s" to relay.js like a captured share. The game's settings live
// in the ?key= of the URL: the four default-range keys map to their length, anything else is "custom".
(() => {
  const KEYS = { a7220a92: "120s", "0172800b": "60s", "72740d67": "30s", "215bc31a": "300s" };
  let sent = false;
  const check = () => {
    const end = document.querySelector(".end"), score = end?.querySelector(".correct");
    if (!end || !score || end.offsetParent === null) { sent = false; return; }   // hidden until the game ends
    const m = /Score:\s*(\d+)/i.exec(score.textContent || "");
    if (!m || sent) return;
    sent = true;
    const key = new URLSearchParams(location.search).get("key");
    window.postMessage({ __mindclubCapture: true, text: `Zetamac ${m[1]} · ${KEYS[key] || "custom"}` }, location.origin);
  };
  new MutationObserver(check).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "class"] });
})();
