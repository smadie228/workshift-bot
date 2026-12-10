/* Ритм · optional display-only motion. No data, network, storage or business actions. */
(() => {
  "use strict";
  const body = document.body;
  if (!body || body.dataset.rhythmMotionMounted === "true") return;
  body.dataset.rhythmMotionMounted = "true";

  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  const forcedColors = window.matchMedia("(forced-colors: active)");
  const telegram = window.Telegram?.WebApp;
  const shell = document.querySelector("main.shell");
  const nav = document.querySelector(".bottom-nav");
  const lock = document.getElementById("session-lock");
  const overlays = ["day-sheet", "workspace-sheet", "modal"]
    .map(id => document.getElementById(id)).filter(Boolean);
  const removers = [];
  const animations = new Set();
  const pressed = new Map();
  const pageAnimations = new Set();
  const opening = new Map();
  const ease = "cubic-bezier(.22, 1, .36, 1)";
  let telegramActive = telegram?.isActive !== false;
  let pageActive = true;
  let frame = 0;
  let destroyed = false;
  let previousPage = body.dataset.page;
  let previousPrivate = body.dataset.moneyPrivate;

  const listen = (target, type, callback, options) => {
    target?.addEventListener?.(type, callback, options);
    removers.push(() => target?.removeEventListener?.(type, callback, options));
  };
  const locked = () => body.dataset.sessionLocked === "true" || (lock && !lock.hidden) ||
    shell?.classList.contains("auth-blocked");
  const enabled = () => !destroyed && body.dataset.homeMotion === "on" &&
    !media.matches && !forcedColors.matches && !document.hidden && pageActive &&
    telegramActive && !locked();
  const visible = element => Boolean(element?.isConnected && !element.hidden &&
    !element.closest("[hidden], [inert]" ) && element.getClientRects().length &&
    getComputedStyle(element).visibility !== "hidden");

  function cancel(animation) {
    if (!animation) return;
    animations.delete(animation);
    pageAnimations.delete(animation);
    animation.cancel();
  }
  function cancelAll() {
    for (const animation of [...animations]) cancel(animation);
    pressed.clear();
    opening.clear();
  }
  function animate(element, keyframes, options = {}, group = null) {
    if (!enabled() || !visible(element) || typeof element.animate !== "function") return null;
    const animation = element.animate(keyframes, {duration: 240, easing: ease, ...options});
    animations.add(animation);
    group?.add(animation);
    // Only a held press retains a filled state, until its release/cancel event.
    animation.finished.then(() => {
      if (options.fill !== "forwards") {
        animations.delete(animation);
        group?.delete(animation);
      }
    }, () => {
      animations.delete(animation);
      group?.delete(animation);
    });
    return animation;
  }
  function revealPage() {
    for (const animation of [...pageAnimations]) cancel(animation);
    if (!enabled() || (shell && shell.inert)) return;
    const page = document.getElementById("page-" + body.dataset.page);
    if (!visible(page)) return;
    animate(page, [{opacity: .65}, {opacity: 1}], {duration: 150}, pageAnimations);
    const height = window.visualViewport?.height || window.innerHeight;
    const children = [...page.children].filter(element => {
      if (!visible(element)) return false;
      const rect = element.getBoundingClientRect();
      return rect.top < height && rect.bottom > 0;
    }).slice(0, 5);
    children.forEach((element, index) => {
      // Individual translate leaves every existing transform/privacy rule intact.
      animate(element, [{translate: "0 9px"}, {translate: "0 0"}],
        {duration: 250, delay: index * 22}, pageAnimations);
    });
  }
  function updateNav() {
    frame = 0;
    if (!nav || destroyed) return;
    const active = nav.querySelector(".nav-item.active");
    if (!visible(nav) || !active) return;
    // Offsets do not include the press animation, unlike getBoundingClientRect().
    const values = {x: active.offsetLeft, y: active.offsetTop,
      width: active.offsetWidth, height: active.offsetHeight};
    if (values.width <= 0 || values.height <= 0) return;
    for (const [name, value] of Object.entries(values)) {
      const property = "--rm-nav-" + name;
      const next = value + "px";
      if (nav.style.getPropertyValue(property) !== next) nav.style.setProperty(property, next);
    }
    nav.style.setProperty("--rm-nav-radius", getComputedStyle(active).borderRadius);
    nav.dataset.motionNav = "ready";
  }
  function scheduleNav() {
    if (!frame && !destroyed) frame = requestAnimationFrame(updateNav);
  }
  function sync() {
    const on = enabled();
    const state = on ? "active" : "quiet";
    if (body.dataset.rhythmMotion !== state) body.dataset.rhythmMotion = state;
    if (!on) cancelAll();
    else {
      for (const animation of [...animations]) {
        if (!visible(animation.effect?.target)) cancel(animation);
      }
    }
    scheduleNav();
  }
  function showOverlay(overlay) {
    const old = opening.get(overlay);
    cancel(old);
    opening.delete(overlay);
    if (overlay.hidden || !enabled()) return;
    // No outgoing animation: hiding, cancellation and privacy take effect immediately.
    for (const animation of [...pageAnimations]) cancel(animation);
    const panel = overlay.querySelector(".day-sheet, .modal-sheet");
    const animation = animate(panel, [{translate: "0 18px", opacity: .7},
      {translate: "0 0", opacity: 1}], {duration: 280});
    if (animation) {
      opening.set(overlay, animation);
      animation.finished.then(() => {
        if (opening.get(overlay) === animation) opening.delete(overlay);
      }, () => {
        if (opening.get(overlay) === animation) opening.delete(overlay);
      });
    }
  }
  function releasePress(id, feedback = true) {
    const entry = pressed.get(id);
    if (!entry) return;
    pressed.delete(id);
    const scale = visible(entry.button) ? getComputedStyle(entry.button).scale : "1";
    cancel(entry.animation);
    if (feedback && !entry.button.disabled) animate(entry.button,
      [{scale: scale === "none" ? "1" : scale}, {scale: "1"}], {duration: 150});
  }
  function startPress(id, target) {
    if (!enabled() || !(target instanceof Element)) return;
    const button = target.closest("button");
    if (!button || button.disabled || button.getAttribute("aria-disabled") === "true" ||
      button.matches("[data-money-toggle]") || !visible(button) ||
      !window.CSS?.supports?.("scale", "1")) return;
    // Do not take ownership of scale if the product already uses it.
    if (!["none", "1"].includes(getComputedStyle(button).scale)) return;
    for (const [pointer, entry] of pressed) if (entry.button === button) releasePress(pointer, false);
    releasePress(id, false);
    const animation = animate(button, [{scale: "1"}, {scale: ".975"}],
      {duration: 90, fill: "forwards"});
    if (!animation) return;
    pressed.set(id, {button, animation});
  }

  const observer = new MutationObserver(records => {
    const nextPrivate = body.dataset.moneyPrivate;
    if (nextPrivate !== previousPrivate) {
      previousPrivate = nextPrivate;
      cancelAll();
    }
    sync();
    if (body.dataset.page !== previousPage) {
      previousPage = body.dataset.page;
      revealPage();
    }
    for (const record of records) {
      if (record.attributeName === "hidden" && overlays.includes(record.target)) showOverlay(record.target);
    }
  });
  observer.observe(body, {attributes: true, attributeFilter:
    ["data-page", "data-home-motion", "data-session-locked", "data-money-private"]});
  if (shell) observer.observe(shell, {attributes: true, attributeFilter: ["class", "inert"]});
  if (lock) observer.observe(lock, {attributes: true, attributeFilter: ["hidden"]});
  for (const overlay of overlays) observer.observe(overlay,
    {attributes: true, attributeFilter: ["hidden", "inert"]});
  const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(scheduleNav) : null;
  if (nav) {
    resizeObserver?.observe(nav);
    nav.querySelectorAll(".nav-item").forEach(button => resizeObserver?.observe(button));
  }
  listen(media, "change", sync);
  listen(forcedColors, "change", sync);
  listen(document, "visibilitychange", sync);
  listen(window, "resize", scheduleNav, {passive: true});
  listen(window.visualViewport, "resize", scheduleNav, {passive: true});
  listen(document, "pointerdown", event => {
    if (event.isPrimary && event.button === 0) startPress(event.pointerId, event.target);
  }, {passive: true});
  listen(document, "pointerup", event => releasePress(event.pointerId), {passive: true});
  listen(document, "pointercancel", event => releasePress(event.pointerId, false), {passive: true});
  listen(window, "blur", () => { for (const id of [...pressed.keys()]) releasePress(id, false); });
  listen(document, "keydown", event => {
    if (!event.repeat && (event.key === " " || event.key === "Enter")) startPress("keyboard", event.target);
  });
  listen(document, "keyup", event => {
    if (event.key === " " || event.key === "Enter") releasePress("keyboard");
  });
  const activated = () => {telegramActive = true; sync();};
  const deactivated = () => {telegramActive = false; sync();};
  try {
    telegram?.onEvent?.("activated", activated);
    telegram?.onEvent?.("deactivated", deactivated);
    removers.push(() => {
      try {telegram?.offEvent?.("activated", activated); telegram?.offEvent?.("deactivated", deactivated);} catch (_) {}
    });
  } catch (_) { /* Older Telegram versions still use document visibility. */ }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAll();
    if (frame) cancelAnimationFrame(frame);
    observer.disconnect();
    resizeObserver?.disconnect();
    for (const remove of removers) remove();
    delete body.dataset.rhythmMotion;
    delete body.dataset.rhythmMotionMounted;
    if (nav) {
      delete nav.dataset.motionNav;
      ["x", "y", "width", "height", "radius"].forEach(name => nav.style.removeProperty("--rm-nav-" + name));
    }
  }
  listen(window, "pagehide", event => {
    pageActive = false;
    sync();
    if (!event.persisted) destroy();
  });
  listen(window, "pageshow", () => {pageActive = true; sync();});
  sync();
  revealPage();
})();
