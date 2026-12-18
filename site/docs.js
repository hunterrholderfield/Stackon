// stackon.ai/docs only: Copy buttons, the sidebar filter, and the current section in "On this page".
// Every part is an enhancement. Without this file the pages are complete: the code is highlighted at build time,
// and the menu and contents list are plain <details>. Styles are in docs.css.
(() => {
  const menu = document.querySelector(".docs-menu");
  const toc = document.querySelector(".docs-toc");
  const article = document.querySelector(".docs-body");
  if (!menu || !article) return;

  // Announces results (copied, filter counts) to screen readers.
  const status = document.createElement("p");
  status.className = "sr-only";
  status.setAttribute("role", "status");
  document.body.append(status);

  // ---- Menu and contents list: open where they are columns, collapsed where they fold above the page.
  const menuColumn = matchMedia("(min-width: 1101px)");
  const tocColumn = matchMedia("(min-width: 1400px)");
  const syncMenu = () => (menu.open = menuColumn.matches);
  const syncToc = () => toc && (toc.open = tocColumn.matches);
  syncMenu();
  syncToc();
  menuColumn.addEventListener("change", syncMenu);
  tocColumn.addEventListener("change", syncToc);

  // Keep the current page in view inside the menu's own scroll area, without moving the page.
  const nav = menu.querySelector(".docs-nav");
  const current = nav.querySelector('[aria-current="page"]');
  const revealCurrent = () => {
    if (!current || !menu.open) return;
    const offset = current.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (offset < 60 || offset > nav.clientHeight - 60) nav.scrollTop += offset - nav.clientHeight / 2;
  };
  revealCurrent();
  menu.addEventListener("toggle", revealCurrent);

  // ---- Sidebar filter: narrows the page list by title (or by section and group name).
  const filter = document.createElement("div");
  filter.className = "docs-filter";
  filter.innerHTML =
    '<label class="sr-only" for="docs-filter">Filter docs</label>' +
    '<input id="docs-filter" type="search" placeholder="Filter docs…" autocomplete="off" spellcheck="false" />' +
    '<p class="docs-filter-status" hidden></p>';
  nav.prepend(filter);
  const input = filter.querySelector("input");
  const empty = filter.querySelector(".docs-filter-status");
  const entries = [...nav.querySelectorAll("li")].map((item) => {
    const group = item.closest(".docs-nav-group");
    const section = item.closest(".docs-nav-section");
    const label = (selector, scope) => scope.querySelector(selector)?.textContent ?? "";
    return {
      item,
      text: [label(".docs-nav-title", section), label(".docs-nav-subtitle", group), item.textContent].join(" ").toLowerCase(),
    };
  });
  const applyFilter = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    entries.forEach((entry) => (entry.item.hidden = !words.every((word) => entry.text.includes(word))));
    nav.querySelectorAll(".docs-nav-group, .docs-nav-section").forEach((box) => (box.hidden = !box.querySelector("li:not([hidden])")));
    const count = entries.filter((entry) => !entry.item.hidden).length;
    empty.hidden = count > 0;
    empty.textContent = count ? "" : `No pages match “${input.value.trim()}”.`;
    status.textContent = words.length ? (count === 1 ? "1 page" : `${count} pages`) : "";
  };
  input.addEventListener("input", applyFilter);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && input.value) {
      input.value = "";
      applyFilter();
    }
    if (event.key === "Enter") nav.querySelector("li:not([hidden]) a")?.click();
  });
  // "/" jumps to the filter, as it does on most docs sites.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    event.preventDefault();
    menu.open = true;
    input.focus();
  });

  // ---- Copy buttons. A terminal transcript copies its commands only: no "$ " prompts, no output.
  const copyText = (figure) => {
    const text = figure.querySelector("code").textContent.replace(/\n$/, "");
    if (!figure.hasAttribute("data-transcript")) return text;
    return text
      .split("\n")
      .filter((line) => line.startsWith("$ "))
      .map((line) => line.slice(2))
      .join("\n");
  };
  article.querySelectorAll("figure.code").forEach((figure) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "code-copy";
    button.textContent = "Copy";
    let timer;
    const flash = (label) => {
      button.textContent = label;
      button.dataset.state = "done";
      status.textContent = label;
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = "Copy";
        delete button.dataset.state;
        status.textContent = "";
      }, 1800);
    };
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(copyText(figure));
        flash("Copied");
      } catch {
        // No clipboard access (an insecure origin, or permission refused): select the code so Ctrl+C works.
        getSelection().selectAllChildren(figure.querySelector("code"));
        flash("Selected");
      }
    });
    figure.querySelector(".code-head").append(button);
  });

  // ---- Wide code and tables scroll sideways inside their own box; make those boxes reachable by keyboard.
  const scrollers = [...article.querySelectorAll("pre, .table-scroll")];
  const markScrollers = () =>
    scrollers.forEach((box) => {
      if (box.scrollWidth > box.clientWidth + 1) box.tabIndex = 0;
      else box.removeAttribute("tabindex");
    });
  markScrollers();
  document.fonts?.ready.then(markScrollers);

  // ---- "On this page": mark the section being read.
  const links = toc ? [...toc.querySelectorAll("a")] : [];
  const headings = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  let active = -1;
  const markSection = () => {
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    const index = atEnd ? headings.length - 1 : headings.findLastIndex((heading) => heading && heading.getBoundingClientRect().top <= 120);
    if (index === active) return;
    links[active]?.removeAttribute("aria-current");
    links[index]?.setAttribute("aria-current", "location");
    active = index;
    // Follow along inside the list's own scroll area on long pages.
    const box = toc.querySelector("nav");
    const link = links[index];
    if (!link || box.scrollHeight <= box.clientHeight) return;
    const offset = link.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (offset < 40 || offset > box.clientHeight - 40) box.scrollTop += offset - box.clientHeight / 2;
  };
  const onFrame = (work, queued = false) => () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      work();
    });
  };
  if (links.length) {
    markSection();
    addEventListener("scroll", onFrame(markSection), { passive: true });
    // Where the list folds above the page, choosing a section closes it again.
    toc.addEventListener("click", (event) => {
      if (event.target.closest("a") && !tocColumn.matches) toc.open = false;
    });
  }
  addEventListener("resize", onFrame(() => {
    markScrollers();
    if (links.length) markSection();
  }));
})();
