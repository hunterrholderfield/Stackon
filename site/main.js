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
const CF_BEACON_TOKEN = "a83f2a0f95294bc3b42582e23f080790";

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
