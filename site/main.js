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

// Carousel (home page only)
const track = document.querySelector(".carousel");
const [prev, next] = document.querySelectorAll(".cbtn");
if (track && prev && next) {
function syncNav() {
  prev.disabled = track.scrollLeft <= 4;
  next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
}
document.querySelectorAll(".cbtn").forEach((b) =>
  b.addEventListener("click", () => {
    const step = track.querySelector(".card").getBoundingClientRect().width + 16;
    track.scrollBy({ left: step * Number(b.dataset.dir), behavior: "smooth" });
  })
);
track.addEventListener("scroll", syncNav, { passive: true });
window.addEventListener("resize", syncNav);
syncNav();
}

// Mobile menu
const menuBtn = document.querySelector(".menu-toggle");
const nav = document.getElementById("primary-nav");
menuBtn.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", String(open));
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
document.querySelector(".wordmark")?.addEventListener("click", (e) => {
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
  const rows = [...catalog.querySelectorAll("tbody tr")];
  const search = catalog.querySelector("[data-search]");
  const provider = catalog.querySelector("[data-provider-filter]");
  const count = catalog.querySelector("[data-count]");
  let all = false;
  // Search and the provider filter apply to every model; with neither, only the featured rows show until "View all".
  const render = () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtering = words.length > 0 || provider.value !== "";
    const shown = new Set(
      rows.filter(
        (r) =>
          (!provider.value || r.dataset.provider === provider.value) &&
          words.every((w) => r.dataset.search.includes(w)) &&
          (filtering || all || r.hasAttribute("data-featured"))
      )
    );
    rows.forEach((r) => (r.hidden = !shown.has(r)));
    count.textContent = `Showing ${shown.size} of ${rows.length} models`;
    catalog.querySelector("[data-empty]").hidden = shown.size > 0;
    catalog.querySelector("[data-more-wrap]").hidden = filtering || all;
  };
  catalog.querySelector("[data-tools]").hidden = false;
  search.addEventListener("input", render);
  provider.addEventListener("change", render);
  catalog.querySelector("[data-more]").addEventListener("click", () => {
    all = true;
    render();
  });
  render();
}