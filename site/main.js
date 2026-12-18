// Stackon site behavior.
// External links. Any link left as null stays "#".
const LINKS = {
  github: "https://github.com/hunterrholderfield/Stackon",
  contributing: "https://github.com/hunterrholderfield/Stackon/blob/main/CONTRIBUTING.md",
  community: "https://github.com/hunterrholderfield/Stackon/discussions",
  releases: "https://github.com/hunterrholderfield/Stackon/releases",
  readme: "https://github.com/hunterrholderfield/Stackon#readme",
};
// Cloudflare Web Analytics site token (Cloudflare dashboard → Web Analytics → Manage site). While it is empty, the
// beacon is never requested.
const CF_BEACON_TOKEN = "92ef90bbdd5b4766a1a70193da668a7d";

// Cookieless page-view counting. Local previews are not counted.
if (CF_BEACON_TOKEN && !["localhost", "127.0.0.1"].includes(location.hostname)) {
  const beacon = document.createElement("script");
  beacon.defer = true;
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.dataset.cfBeacon = JSON.stringify({ token: CF_BEACON_TOKEN });
  document.head.append(beacon);
}

document.querySelectorAll("[data-link]").forEach((a) => {
  const url = LINKS[a.dataset.link];
  if (url) { a.href = url; a.target = "_blank"; a.rel = "noopener"; }
});

// OS-aware download label
const ua = navigator.userAgent;
const os = /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : null;
if (os) document.querySelectorAll("[data-os-label]").forEach((b) => (b.textContent = `Download for ${os}`));

// Toast
const toast = document.querySelector(".toast");
let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

// Copy install command
document.querySelectorAll("[data-copy]").forEach((btn) =>
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy);
      showToast("Copied: " + btn.dataset.copy);
    } catch {
      showToast(btn.dataset.copy);
    }
  })
);
document.querySelectorAll('[data-menu="dl"]').forEach((b) =>
  b.addEventListener("click", () => (location.href = "/download"))
);

// Hover or focus to preview; click, tap or press Space to keep a scene open.
const previews = document.querySelectorAll(".card-art");
function resetPreview(button) {
  button.querySelector("video")?.pause();
  button.classList.remove("active");
  button.setAttribute("aria-pressed", "false");
}
previews.forEach((button) => {
  const close = () => resetPreview(button);
  const preview = () => {
    previews.forEach((other) => {
      if (other !== button) resetPreview(other);
    });
    button.classList.add("active");
    const clip = button.querySelector("video");
    if (!clip || button.closest(".remote") || !clip.paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (clip.currentTime > 0) clip.currentTime = 0;
    clip.play().catch(() => {
      if (clip.error) clip.style.display = "none";
    });
  };
  const leave = () => {
    if (button.getAttribute("aria-pressed") !== "true") close();
  };
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") preview();
  });
  button.addEventListener("pointerleave", leave);
  button.addEventListener("focus", () => {
    if (button.matches(":focus-visible")) preview();
  });
  button.addEventListener("blur", leave);
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") return close();
    preview();
    button.setAttribute("aria-pressed", "true");
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
});

const locations = document.querySelector(".location-switch");
if (locations) {
  const products = locations.closest(".products");
  locations.hidden = false;
  locations.querySelectorAll("button").forEach((choice) => {
    choice.addEventListener("click", () => {
      if (choice.getAttribute("aria-pressed") === "true") return;
      const remote = choice.dataset.location === "remote";
      products.classList.toggle("remote", remote);
      locations.querySelector('[aria-pressed="true"]').setAttribute("aria-pressed", "false");
      choice.setAttribute("aria-pressed", "true");
      previews.forEach((button) => {
        resetPreview(button);
        button.dataset.localLabel ??= button.getAttribute("aria-label");
        button.setAttribute("aria-label", remote ? button.dataset.remoteLabel : button.dataset.localLabel);
      });
    });
  });
  products.querySelectorAll("[aria-haspopup=dialog]").forEach((button) => {
    const dialog = document.getElementById(button.getAttribute("aria-controls"));
    button.addEventListener("click", () => dialog.showModal());
    dialog.querySelectorAll("pre").forEach((line) => {
      const copy = document.createElement("button");
      copy.textContent = "Copy";
      copy.setAttribute("aria-label", `Copy ${line.textContent}`);
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(line.textContent);
          copy.textContent = "Copied";
          setTimeout(() => (copy.textContent = "Copy"), 1800);
        } catch {
          window.getSelection().selectAllChildren(line);
          copy.textContent = "Selected";
        }
      });
      line.after(copy);
    });
  });
}

// Try a single edit without touching a project.
const patch = document.querySelector(".patch-demo");
if (patch) {
  const toggle = patch.querySelector("button");
  const before = patch.querySelector("del");
  const removed = before.textContent;
  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    const reverted = patch.classList.toggle("reverted");
    before.textContent = reverted ? removed.replace("−", " ") : removed;
    patch.querySelector("[role=status]").textContent = reverted ? "Change undone" : "1 file changed";
    toggle.textContent = reverted ? "↷ Redo change" : "↶ Undo change";
  });
}

// Primary navigation
const menuBtn = document.querySelector(".menu-toggle");
const nav = document.getElementById("primary-nav");
const section = location.pathname.split("/")[1];
const currentLink = [...nav.querySelectorAll("a")].find((link) => link.pathname === `/${section}`);
currentLink?.setAttribute("aria-current", location.pathname.replace(/\/$/, "") === `/${section}` ? "page" : "location");
menuBtn.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", String(open));
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !nav.classList.contains("open")) return;
  menuBtn.click();
  menuBtn.focus();
});
document.addEventListener("click", (event) => {
  if (nav.classList.contains("open") && !menuBtn.contains(event.target)) menuBtn.click();
});

// Theme cycle: system → light → dark
const themes = ["dark", "light", "system"];
const themeBtn = document.querySelector(".theme-btn");
function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem("stackon-theme", t);
  const label = t[0].toUpperCase() + t.slice(1);
  themeBtn.querySelector("span").textContent = label;
  themeBtn.setAttribute("aria-label", `Theme: ${t}. Switch theme`);
}
applyTheme(document.documentElement.getAttribute("data-theme") || "dark");
themeBtn.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  applyTheme(themes[(themes.indexOf(cur) + 1) % themes.length]);
});

// Wordmark: letters stack up in sequence on click
const wordmark = document.querySelector(".wordmark");
if (wordmark && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  wordmark.setAttribute("role", "button");
  wordmark.setAttribute("aria-label", "Animate Stackon wordmark");
  wordmark.tabIndex = 0;
  wordmark.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    wordmark.click();
  });
}
wordmark?.addEventListener("click", (e) => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const letters = [...e.currentTarget.children];
  letters.forEach((s, i) =>
    setTimeout(() => {
      s.classList.add("lift");
      setTimeout(() => s.classList.remove("lift"), 380);
    }, i * 70)
  );
});

document.getElementById("year").textContent = new Date().getFullYear();

// Changelog page: the latest GitHub releases. Text only (textContent), so release notes can't inject markup.
const releaseList = document.querySelector("[data-releases]");
if (releaseList) {
  fetch("https://api.github.com/repos/hunterrholderfield/Stackon/releases?per_page=20")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((releases) =>
      releases
        .filter((r) => !r.draft)
        .forEach((r) => {
          const li = document.createElement("li");
          const head = document.createElement("a");
          head.href = r.html_url;
          head.className = "mono";
          head.textContent = r.name || r.tag_name;
          const date = document.createElement("time");
          date.dateTime = r.published_at;
          date.textContent = new Date(r.published_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
          const notes = document.createElement("pre");
          notes.textContent = (r.body || "").trim();
          li.append(head, date, notes);
          releaseList.append(li);
        })
    )
    .catch(() => {
      const li = document.createElement("li");
      li.textContent = "Couldn't load releases here. See them on GitHub.";
      releaseList.append(li);
    });
}

// Models page: the Models / Data / Subscriptions tabs (the URL hash picks one), and the model table's search, provider
// filter and "View all". Without JavaScript every section shows in order and every model is listed.
const tabNav = document.querySelector("[data-tabs]");
if (tabNav) {
  const tabLinks = [...tabNav.querySelectorAll("[data-tab]")];
  const panels = [...document.querySelectorAll("[data-panel]")];
  tabNav.setAttribute("role", "tablist");
  tabLinks.forEach((a) => {
    a.setAttribute("role", "tab");
    a.setAttribute("aria-controls", a.dataset.tab);
    a.id = `tab-${a.dataset.tab}`;
  });
  panels.forEach((p) => {
    p.setAttribute("role", "tabpanel");
    p.setAttribute("aria-labelledby", `tab-${p.dataset.panel}`);
  });
  const selectTab = (wanted) => {
    const id = panels.some((p) => p.dataset.panel === wanted) ? wanted : panels[0].dataset.panel;
    tabLinks.forEach((a) => {
      const on = a.dataset.tab === id;
      a.setAttribute("aria-selected", String(on));
      a.tabIndex = on ? 0 : -1;
    });
    panels.forEach((p) => (p.hidden = p.dataset.panel !== id));
  };
  const openTab = (id) => {
    history.replaceState(null, "", `#${id}`);
    selectTab(id);
  };
  document.body.classList.add("tabs-ready");
  selectTab(location.hash.slice(1));
  tabLinks.forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      openTab(a.dataset.tab);
    })
  );
  // Arrow keys, Home and End move between tabs, as in any tab list.
  tabNav.addEventListener("keydown", (e) => {
    const i = tabLinks.indexOf(document.activeElement);
    if (i < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const n = tabLinks.length;
    const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
    openTab(tabLinks[next].dataset.tab);
    tabLinks[next].focus();
  });
  document.querySelectorAll("[data-tab-link]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      openTab(a.dataset.tabLink);
      tabNav.scrollIntoView({ behavior: "smooth", block: "start" });
    })
  );
  window.addEventListener("hashchange", () => selectTab(location.hash.slice(1)));
}

const catalog = document.querySelector("[data-catalog]");
if (catalog) {
  const tbody = catalog.querySelector("tbody");
  const rows = [...tbody.rows];
  const search = catalog.querySelector("[data-search]");
  const chips = [...catalog.querySelectorAll(".chip")];
  const headers = [...catalog.querySelectorAll("thead th[aria-sort]")];
  const more = catalog.querySelector("[data-more]");
  const provider = new URLSearchParams(location.search).get("provider");
  const lab = chips.find((c) => c.dataset.lab === provider)?.dataset.lab || "";
  const state = { lab, all: false, sort: null, dir: 1 };
  const selectLab = (id) => {
    state.lab = id;
    const url = new URL(location.href);
    if (id) url.searchParams.set("provider", id);
    else url.searchParams.delete("provider");
    history.replaceState(null, "", url);
    render();
  };

  // Lab chips, search, sorting and "View all" together decide which rows show and in what order. With no lab and no
  // search, only the featured rows show until "View all".
  const render = () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtering = words.length > 0 || state.lab !== "";
    const shown = new Set(
      rows.filter(
        (r) =>
          (!state.lab || r.dataset.provider === state.lab) &&
          words.every((w) => r.dataset.search.includes(w)) &&
          (filtering || state.all || r.hasAttribute("data-featured"))
      )
    );
    const ordered = state.sort ? [...rows].sort(compare) : rows;
    ordered.forEach((r) => {
      r.hidden = !shown.has(r);
      tbody.append(r);
    });
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.lab === state.lab)));
    headers.forEach((h) => {
      const key = h.querySelector("[data-sort]").dataset.sort;
      h.setAttribute("aria-sort", key === state.sort ? (state.dir > 0 ? "ascending" : "descending") : "none");
    });
    catalog.querySelector("[data-count]").textContent = `Showing ${shown.size} of ${rows.length} models`;
    catalog.querySelector("[data-empty]").hidden = shown.size > 0;
    // The toggle expands to every model and collapses back to the featured ones; a lab or a search shows every match.
    catalog.querySelector("[data-more-wrap]").hidden = filtering;
    more.textContent = state.all ? "Show fewer models" : `View all ${rows.length} models`;
    more.setAttribute("aria-expanded", String(state.all));
  };
  // Names sort alphabetically, numbers numerically; prices a model doesn't list always go last.
  const compare = (a, b) => {
    const x = a.dataset[camel(state.sort)];
    const y = b.dataset[camel(state.sort)];
    if (x === "" || y === "") return x === y ? 0 : x === "" ? 1 : -1;
    if (state.sort === "name") return x.localeCompare(y) * state.dir;
    return (Number(x) - Number(y)) * state.dir;
  };
  const camel = (key) => key.replace(/-(\w)/g, (_, c) => c.toUpperCase());

  catalog.querySelector("[data-tools]").hidden = false;
  search.addEventListener("input", render);
  chips.forEach((c) =>
    c.addEventListener("click", () => selectLab(c.dataset.lab))
  );
  // A header sorts ascending, then descending (names A to Z first, numbers lowest first), then back to the default.
  headers.forEach((h) =>
    h.querySelector("[data-sort]").addEventListener("click", (e) => {
      const key = e.currentTarget.dataset.sort;
      if (state.sort !== key) Object.assign(state, { sort: key, dir: 1 });
      else if (state.dir > 0) state.dir = -1;
      else state.sort = null;
      render();
    })
  );
  more.addEventListener("click", () => {
    state.all = !state.all;
    render();
    // After collapsing, the button would be far below the shortened list; bring the table back into view.
    if (!state.all && catalog.getBoundingClientRect().top < 0) catalog.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  // A layer of the hero's lab stack opens the table filtered to that lab.
  document.querySelectorAll("[data-stack] [data-lab]").forEach((slab) =>
    slab.addEventListener("click", () => {
      document.querySelector('[data-tab="models"]')?.click();
      search.value = "";
      selectLab(slab.dataset.lab);
      catalog.scrollIntoView({ behavior: "smooth", block: "start" });
    })
  );
  render();
  if (lab && !catalog.closest("[hidden]") && !location.hash) catalog.scrollIntoView({ block: "start" });
}

// Times written in UTC by the generators (<time data-local-time>), shown in the visitor's own time zone. Next to the
// Models page's "Prices checked" time, how long ago that was, updated every minute.
document.querySelectorAll("time[data-local-time]").forEach((t) => {
  const when = new Date(t.dateTime);
  if (Number.isNaN(when.getTime())) return;
  t.textContent = when.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  t.title = when.toISOString();
  const ago = t.parentElement.querySelector("[data-ago]");
  if (!ago) return;
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const tick = () => {
    const minutes = Math.round((when.getTime() - Date.now()) / 60000);
    const [value, unit] =
      Math.abs(minutes) < 60 ? [minutes, "minute"] : Math.abs(minutes) < 1440 ? [Math.round(minutes / 60), "hour"] : [Math.round(minutes / 1440), "day"];
    ago.textContent = ` · ${relative.format(value, unit)}`;
  };
  tick();
  setInterval(tick, 60000);
});

// Keep the catalog off the homepage's initial request path. Share one lookup across previews.
let modelNames;
async function loadModelNames() {
  const response = await fetch("/models");
  if (!response.ok) throw new Error("Catalog unavailable");
  const page = new DOMParser().parseFromString(await response.text(), "text/html");
  const names = new Map();
  page.querySelectorAll("[data-catalog] tr[data-provider]").forEach((row) => {
    const name = row.querySelector(".model-name")?.textContent.trim();
    if (!name) return;
    const id = row.dataset.provider;
    if (!names.has(id)) names.set(id, []);
    names.get(id).push(name);
  });
  return names;
}

document.querySelectorAll("[data-examples]").forEach((list) => {
  const line = list.nextElementSibling;
  const status = line.querySelector("[role=status]");
  const link = line.querySelector("a");
  const copy = line.querySelector("button");
  const traces = list.closest(".connections").querySelectorAll(".routing svg")[copy ? 1 : 0];
  const columns = copy ? 2 : 3;
  let active;
  const show = async (button, item, index) => {
    if (button === active) return;
    active?.setAttribute("aria-pressed", "false");
    active = button;
    button.setAttribute("aria-pressed", "true");
    traces.querySelectorAll("path").forEach((path, row) => path.classList.toggle("wired", row === Math.floor(index / columns)));
    const { provider, guide, example } = item.dataset;
    const label = button.textContent;
    if (guide) {
      status.textContent = example;
      link.href = `/docs/providers#${guide}`;
      link.textContent = "Provider setup →";
      return;
    }
    if (!provider) {
      status.textContent = `“${example}”`;
      copy.hidden = false;
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(example);
          showToast("Prompt copied");
        } catch {
          window.getSelection().selectAllChildren(status);
        }
      };
      return;
    }
    link.href = `/models?provider=${provider}`;
    link.textContent = `View ${label} models →`;
    status.textContent = `Loading ${label} models…`;
    modelNames ??= loadModelNames().catch(() => {
      modelNames = null;
      return new Map();
    });
    const names = (await modelNames).get(provider);
    if (button !== active) return;
    status.textContent = names?.length ? names.slice(0, 3).map((name) => name.replaceAll(" ", "\u00a0")).join(" · ") : `Explore ${label} in the model catalog.`;
  };
  list.querySelectorAll("li").forEach((item, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.append(...item.childNodes);
    button.setAttribute("aria-pressed", "false");
    item.replaceChildren(button);
    const select = () => show(button, item, index);
    button.addEventListener("click", select);
    if (index !== 0) return;
    if (copy) return select();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (!active) select();
    }, { rootMargin: "350px" });
    observer.observe(list);
  });
});
