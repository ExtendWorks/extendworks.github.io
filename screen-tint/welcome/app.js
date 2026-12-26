// Screen Tint welcome page.
// One page, two modes on <body data-mode>: "pin" (how to pin the icon) and
// "usage" (how to use the popup). Mode priority, strongest first:
//   1. The person's choice: a switch link or #pin / #usage. Sticky afterwards.
//   2. Live answer from the extension (getPinState), polled while the tab is visible.
//   3. Hint in the URL: ?pinned=1 / ?pinned=0.
//   4. Default: "pin".
(function () {
  "use strict";

  var STORE_EXTENSION_ID = "knjakciphfmekmchnmoejfiohdccpfpb"; // Chrome Web Store item ID (2026-12-27)
  var POLL_INTERVAL_MS = 1500;
  var ID_PATTERN = /^[a-p]{32}$/;
  var TITLES = {
    pin: "Screen Tint is installed",
    usage: "Screen Tint is ready"
  };

  var params = new URLSearchParams(location.search);
  var idParam = params.get("id");
  var extensionId = idParam && ID_PATTERN.test(idParam) ? idParam : STORE_EXTENSION_ID;

  var manual = false; // the person picked a mode; automation stops
  var reachable = Boolean(extensionId); // false once the extension does not answer
  var pollTimer = 0;

  function isMode(mode) {
    return mode === "pin" || mode === "usage";
  }

  // Scale the drawn screenshots to the width of their frame.
  function fit() {
    var frames = document.querySelectorAll(".shotw");
    for (var i = 0; i < frames.length; i++) {
      var frame = frames[i];
      var shot = frame.firstElementChild;
      var base = shot && Number(shot.dataset.w);
      if (!frame.clientWidth || !base) continue; // hidden mode or broken markup
      var k = frame.clientWidth / base;
      frame.style.setProperty("--k", k);
      shot.style.transform = "scale(" + k + ")";
    }
  }

  function setMode(mode) {
    if (!isMode(mode)) return;
    if (document.body.dataset.mode !== mode) document.body.dataset.mode = mode;
    if (document.title !== TITLES[mode]) document.title = TITLES[mode];
    fit();
  }

  function stopPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = 0;
  }

  function giveUp() {
    reachable = false;
    stopPolling();
  }

  // Ask the extension whether its icon is on the toolbar right now.
  function checkPinState() {
    if (manual || !reachable) return;
    var runtime = window.chrome && window.chrome.runtime;
    // chrome.runtime exists on this site only thanks to externally_connectable.
    if (!runtime || typeof runtime.sendMessage !== "function") {
      giveUp();
      return;
    }
    try {
      runtime.sendMessage(extensionId, { type: "getPinState" }, function (reply) {
        // Reading lastError also keeps Chrome from logging "Unchecked runtime.lastError".
        if (runtime.lastError) {
          giveUp();
          return;
        }
        if (manual || !reply || typeof reply.isOnToolbar !== "boolean") return; // null: keep mode
        setMode(reply.isOnToolbar ? "usage" : "pin");
      });
    } catch (err) {
      // Invalid ID or the extension was removed: stop quietly.
      giveUp();
    }
  }

  function chooseManually(mode) {
    if (!isMode(mode)) return;
    manual = true;
    stopPolling();
    setMode(mode);
  }

  // Start: hash > URL hint > default, then the live answer takes over.
  var hash = location.hash.slice(1);
  if (isMode(hash)) {
    chooseManually(hash);
  } else {
    setMode(params.get("pinned") === "1" ? "usage" : "pin");
    if (reachable) {
      checkPinState();
      if (reachable) {
        pollTimer = setInterval(function () {
          if (document.visibilityState === "visible") checkPinState();
        }, POLL_INTERVAL_MS);
      }
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") checkPinState();
  });

  // Switch links: a manual choice is final.
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("[data-switch]");
    if (!link) return;
    event.preventDefault();
    var mode = link.dataset.switch;
    chooseManually(mode);
    try {
      history.replaceState(null, "", "#" + mode);
    } catch (err) {
      // Some sandboxed contexts forbid history changes; the mode is set anyway.
    }
    window.scrollTo(0, 0);
  });

  // Typing #pin / #usage into the address bar counts as a choice too.
  window.addEventListener("hashchange", function () {
    chooseManually(location.hash.slice(1));
  });

  fit();
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(fit).observe(document.querySelector("main"));
  } else {
    window.addEventListener("resize", fit);
  }
})();
