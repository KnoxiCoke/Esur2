// Presentation-only definitions from UX_ABBREV_01. Do not change the Medical strings.
document.addEventListener("DOMContentLoaded", () => {
  const expansions = {
    en: {
      ESUR: "European Society of Urogenital Radiology",
      CMSC: "Contrast Media Safety Committee",
      IHR: "immediate hypersensitivity reaction",
      NIHR: "non-immediate hypersensitivity reaction",
      ICM: "iodine-based contrast medium",
      GBCA: "gadolinium-based contrast agent",
      eGFR: "estimated glomerular filtration rate",
      SCAR: "severe cutaneous adverse reaction",
      NSF: "nephrogenic systemic fibrosis",
      HSG: "hysterosalpingography",
      EAACI: "European Association of Allergy & Clinical Immunology",
      ACR: "American College of Radiology",
      "CA-AKI": "contrast-associated acute kidney injury",
      "PC-AKI": "post-contrast acute kidney injury",
      CPR: "cardiopulmonary resuscitation",
      PAD: "peripheral arterial disease",
      EVAR: "endovascular aneurysm repair"
    },
    de: {
      ESUR: "European Society of Urogenital Radiology",
      CMSC: "Contrast Media Safety Committee",
      IHR: "unmittelbare Hypersensitivitätsreaktion",
      NIHR: "nicht unmittelbare Hypersensitivitätsreaktion",
      ICM: "iodhaltiges Kontrastmittel",
      GBCA: "gadoliniumbasiertes Kontrastmittel",
      eGFR: "errechnete glomeruläre Filtrationsrate",
      SCAR: "schwere kutane unerwünschte Reaktion",
      NSF: "nephrogene systemische Fibrose",
      HSG: "Hysterosalpingographie",
      EAACI: "European Association of Allergy & Clinical Immunology",
      ACR: "American College of Radiology",
      "CA-AKI": "kontrastmittelassoziierte akute Nierenschädigung",
      "PC-AKI": "Kontrastmittel-assoziierte akute Nierenschädigung",
      CPR: "kardiopulmonale Reanimation",
      PAD: "peripheral arterial disease",
      EVAR: "endovascular aneurysm repair"
    }
  };

  const roots = [document.getElementById("view-hsr"), document.getElementById("view-changes")].filter(Boolean);
  const keys = Object.keys(expansions.en);
  const pattern = new RegExp(keys.join("|"), "g");
  const tooltip = document.createElement("div");
  tooltip.id = "abbr-tooltip";
  tooltip.className = "abbr-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.hidden = true;
  // WebKit can redirect a compatibility click near a bubble edge to a nearby button.
  tooltip.addEventListener("touchend", event => event.preventDefault(), { passive: false });
  document.body.appendChild(tooltip);

  let active = null;
  let activeKey = null;
  let activeLang = null;
  let pinned = false;
  let scheduled = false;

  function language() {
    return document.documentElement.lang === "de" ? "de" : "en";
  }

  function visible(element) {
    if (!element.isConnected || !element.getClientRects().length) return false;
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.hidden) return false;
      if (ancestor.tagName === "DETAILS" && !ancestor.open &&
          !ancestor.querySelector(":scope > summary")?.contains(element)) return false;
    }
    return true;
  }

  function eligible(node, key) {
    const parent = node.parentElement;
    if (!parent || parent.closest(".abbr-term, .abbr-help, .change-card__refs, script, style")) return false;
    if (!visible(parent)) return false;
    // The German Acute wording already explains resuscitation in context.
    if (key === "CPR" && language() === "de") return false;
    // The NIHR module title already expands its abbreviation for that module.
    if (key === "NIHR" && parent.closest("#hsr-tab-nihr")) return false;
    const local = parent.closest("li, p, h1, h2, h3, .card__title, .seg__btn") || parent;
    if (local.textContent.toLocaleLowerCase().includes(expansions[language()][key].toLocaleLowerCase())) return false;
    return true;
  }

  function annotate(node) {
    const value = node.nodeValue;
    pattern.lastIndex = 0;
    let match;
    let cursor = 0;
    const parts = [];
    while ((match = pattern.exec(value))) {
      const before = value[match.index - 1] || "";
      const after = value[pattern.lastIndex] || "";
      if ((before && /[\p{L}\p{N}]/u.test(before)) ||
          (after && /[\p{L}\p{N}]/u.test(after)) || !eligible(node, match[0])) continue;
      parts.push(document.createTextNode(value.slice(cursor, match.index)));
      const term = document.createElement("span");
      term.className = "abbr-term";
      term.dataset.abbr = match[0];
      // Existing controls retain their own click and keyboard behavior.
      if (!node.parentElement.closest("button")) {
        term.setAttribute("role", "button");
        term.tabIndex = 0;
        term.setAttribute("aria-label", `${match[0]}: ${expansions[language()][match[0]]}`);
        term.setAttribute("aria-expanded", "false");
      }
      term.textContent = match[0];
      parts.push(term);
      cursor = pattern.lastIndex;
    }
    if (!parts.length) return;
    parts.push(document.createTextNode(value.slice(cursor)));
    node.replaceWith(...parts);
  }

  // A selection and its explanation must have separate hit targets, also on touch.
  function pairControls(root) {
    for (const control of root.querySelectorAll("button:has(.abbr-term)")) {
      if (!visible(control)) continue;
      let pair = control.parentElement;
      if (!pair.classList.contains("abbr-pair")) {
        pair = document.createElement("span");
        pair.className = "abbr-pair";
        const help = document.createElement("button");
        help.type = "button";
        help.className = "abbr-help";
        help.setAttribute("aria-expanded", "false");
        control.before(pair);
        pair.append(control, help);
      }
      const help = pair.lastElementChild;
      const terms = [...new Set(Array.from(control.querySelectorAll(".abbr-term"), t => t.dataset.abbr))];
      help.dataset.abbr = terms.join(" ");
      help.setAttribute("aria-label", (language() === "de" ? "Erklärung für " : "Explain ") + terms.join(", "));
    }
  }

  function close() {
    if (active) {
      active.setAttribute("aria-expanded", "false");
      active.removeAttribute("aria-describedby");
    }
    active = null;
    activeKey = null;
    activeLang = null;
    pinned = false;
    tooltip.hidden = true;
  }

  function place() {
    if (!active || !visible(active)) return close();
    const box = active.getBoundingClientRect();
    const width = tooltip.offsetWidth;
    const height = tooltip.offsetHeight;
    const limit = window.innerWidth - width - 10;
    const x = Math.max(10, Math.min(limit, box.left + box.width / 2 - width / 2));
    const header = document.querySelector(".topbar");
    const note = document.getElementById("stickyDisclaimer");
    const top = (getComputedStyle(note).position === "sticky" ? note : header).getBoundingClientRect().bottom + 4;
    const nav = document.querySelector(".bottomnav").getBoundingClientRect();
    const bottom = (nav.top > top ? nav.top : window.innerHeight) - 5;
    if (box.bottom < top || box.top > bottom) return close();

    // Keep real pointer events on the bubble. Look for a free band near the
    // trigger instead of letting a click through to a control underneath it.
    const obstacles = [box, ...Array.from(document.querySelectorAll(
      "main button, main summary, main input, main label, .card__title, .change-detail__title"
    ), el => el.getBoundingClientRect()).filter(r => r.width && r.bottom > top && r.top < bottom)];
    let best = null;
    for (const left of [x, 10, limit]) {
      const blocks = obstacles.filter(r => r.right > left - 3 && r.left < left + width + 3);
      for (const edge of [box, ...blocks]) {
        for (const y of [edge.top - height - 6, edge.bottom + 6]) {
          if (y < top || y + height > bottom ||
              blocks.some(r => r.bottom > y - 2 && r.top < y + height + 2)) continue;
          const distance = Math.abs(left - x) + Math.abs(y + height / 2 - box.top - box.height / 2);
          if (!best || distance < best.distance) best = { left, y, distance };
        }
      }
    }
    tooltip.style.left = (best?.left ?? x) + "px";
    tooltip.style.top = (best?.y ?? Math.max(top, Math.min(bottom - height, box.top - height - 6))) + "px";
  }

  function open(anchor, key, lock = false) {
    if (active !== anchor || activeKey !== key) close();
    active = anchor;
    activeKey = key;
    activeLang = language();
    pinned = lock || pinned;
    tooltip.textContent = key.split(" ").map(k =>
      (key.includes(" ") ? k + " · " : "") + expansions[language()][k]).join("\n");
    tooltip.hidden = false;
    anchor.setAttribute("aria-expanded", "true");
    anchor.setAttribute("aria-describedby", tooltip.id);
    place();
  }

  function annotateVisible() {
    scheduled = false;
    if (active && (!visible(active) || activeLang !== language())) close();
    for (const root of roots) {
      if (!visible(root)) continue;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(annotate);
      pairControls(root);
    }
    if (active) place();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(annotateVisible);
  }

  for (const root of roots) {
    new MutationObserver(schedule).observe(root, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ["hidden", "open"]
    });
  }
  const topics = document.getElementById("topicToggle");
  if (topics) new MutationObserver(schedule).observe(topics, { attributes: true, attributeFilter: ["aria-expanded"] });
  const trigger = ".abbr-help, .abbr-term[role=button]";
  document.addEventListener("click", event => {
    const term = event.target.closest?.(trigger);
    if (term) {
      event.preventDefault();
      event.stopPropagation();
      if (active === term && pinned) close();
      else open(term, term.dataset.abbr, true);
    } else if (!tooltip.contains(event.target)) close();
  }, true);
  document.addEventListener("mouseover", event => {
    const term = event.target.closest?.(trigger);
    if (term && !pinned) open(term, term.dataset.abbr);
  });
  document.addEventListener("mouseout", event => {
    if (active && !pinned && event.target === active && !active.contains(event.relatedTarget)) close();
  });
  document.addEventListener("focusin", event => {
    const term = event.target;
    if (term.matches?.(trigger)) open(term, term.dataset.abbr);
    else if (active && !tooltip.contains(term)) close();
  });
  document.addEventListener("focusout", event => {
    if (event.target === active && !pinned) close();
  });
  document.addEventListener("keydown", event => {
    if (event.target.matches?.(".abbr-term[role=button]") && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      event.stopPropagation();
      if (active === event.target && pinned) close();
      else open(event.target, event.target.dataset.abbr, true);
    } else if (event.key === "Escape" && active) {
      event.preventDefault();
      const restore = active;
      const pinnedBeforeEscape = pinned;
      close();
      if (document.activeElement === document.body && pinnedBeforeEscape) {
        restore.focus({ preventScroll: true });
        close();
      }
    }
  }, true);
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, true);
  schedule();
});
