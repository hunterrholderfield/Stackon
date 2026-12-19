// stackon.ai/docs only: full-text search, Copy buttons, and the current section in "On this page".
// Every part is an enhancement. Without this file the pages are complete: the code is highlighted at build time,
// and the menu and contents list are plain <details>. Styles are in docs.css.
(() => {
  const menu = document.querySelector(".docs-menu");
  const toc = document.querySelector(".docs-toc");
  const article = document.querySelector(".docs-body");
  if (!menu || !article) return;

  // Announces copy results to screen readers. Search has a status inside its modal.
  const status = document.createElement("p");
  status.className = "sr-only";
  status.setAttribute("role", "status");
  document.body.append(status);

  // ---- Menu and contents list: open where they are columns, collapsed where they fold above the page.
  const menuColumn = matchMedia("(min-width: 901px)");
  const tocColumn = matchMedia("(min-width: 1200px)");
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

  // ---- Search index is built from every article, including code, and fetched only when search opens.
  const search = document.createElement("div");
  search.className = "docs-search";
  search.innerHTML = '<button type="button" class="docs-search-open" aria-haspopup="dialog" aria-keyshortcuts="Alt+/" title="Search Docs (Alt+/)"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg><span>Search</span><kbd aria-hidden="true">Alt /</kbd></button>';
  nav.prepend(search);
  const trigger = search.querySelector("button");
  const mobileSearch = search.cloneNode(true);
  mobileSearch.className = "docs-mobile-search";
  mobileSearch.querySelector("span").textContent = "Search all docs";
  menu.before(mobileSearch);
  const mobileTrigger = mobileSearch.querySelector("button");
  const dialog = document.createElement("dialog");
  dialog.className = "docs-search-dialog";
  dialog.setAttribute("aria-labelledby", "docs-search-title");
  dialog.innerHTML = `
    <div class="docs-search-heading"><h2 id="docs-search-title">Search Docs</h2><button type="button" class="docs-search-close" aria-label="Close search">Close <kbd>Esc</kbd></button></div>
    <div class="docs-search-query"><label class="sr-only" for="docs-search-input">Search all documentation</label><input id="docs-search-input" type="search" placeholder="Search all documentation…" autocomplete="off" spellcheck="false" autofocus aria-controls="docs-search-results" /></div>
    <div class="docs-search-toolbar"><p class="docs-search-status" role="status" aria-atomic="true"></p><label>Sort <select aria-label="Sort search results"><option value="relevance">Relevance</option><option value="title">Page title A–Z</option></select></label></div>
    <div class="docs-search-scroll"><p class="docs-search-message">Search page titles, sections, and code. Try “API key” or “permissions”.</p><button type="button" class="docs-search-retry" hidden>Retry search</button><ol id="docs-search-results"></ol></div>`;
  document.body.append(dialog);
  const input = dialog.querySelector("input");
  const sort = dialog.querySelector("select");
  const results = dialog.querySelector("ol");
  const message = dialog.querySelector(".docs-search-message");
  const searchStatus = dialog.querySelector(".docs-search-status");
  const retry = dialog.querySelector(".docs-search-retry");
  let index;
  let loading;
  let searchTimer;
  let searchOpener;

  // Only DOM text nodes are used for indexed content or queries, including match highlighting.
  const highlight = (element, text, words) => {
    const pattern = new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
    let end = 0;
    for (const match of text.matchAll(pattern)) {
      element.append(text.slice(end, match.index));
      const mark = document.createElement("mark");
      mark.textContent = match[0];
      element.append(mark);
      end = match.index + match[0].length;
    }
    element.append(text.slice(end));
  };
  const renderResults = () => {
    clearTimeout(searchTimer);
    const query = input.value.trim().toLowerCase();
    const words = [...new Set(query.split(/\s+/).filter(Boolean))];
    results.replaceChildren();
    dialog.querySelector(".docs-search-scroll").scrollTop = 0;
    if (!index) return;
    retry.hidden = true;
    message.hidden = false;
    if (!words.length) {
      searchStatus.textContent = `${new Set(index.map((entry) => entry.url.split("#")[0])).size} pages indexed`;
      message.textContent = "Search page titles, sections, and code. Try “API key” or “permissions”.";
      return;
    }
    // Whole words outrank fragments ("key" should not put "Portkey" first), and a page named like the query leads.
    const whole = (text) => new RegExp(`(?<![a-z0-9])${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`);
    const phrase = whole(words.join(" "));
    const wordTests = words.map(whole);
    const matches = index.flatMap((entry) => {
      if (!words.every((word) => entry.search.includes(word))) return [];
      const score = (entry.titleLower === query ? (entry.heading ? 120 : 300) : 0) + (entry.heading === query ? 100 : 0) +
        (phrase.test(entry.heading) ? 60 : 0) + (phrase.test(entry.titleLower) ? 40 : 0) + (phrase.test(entry.textLower) ? 40 : 0) +
        wordTests.reduce((sum, test, at) => sum +
          (test.test(entry.heading) ? 10 : 0) + (test.test(entry.titleLower) ? 5 : 0) +
          (test.test(entry.textLower) ? 3 : 0), 0) +
        // Sections that use the phrase repeatedly are more likely to be about it.
        Math.min(entry.textLower.split(words.join(" ")).length - 1, 5) * 4;
      return [{ entry, score }];
    }).sort((a, b) =>
      (sort.value === "relevance" ? b.score - a.score : 0) ||
      a.entry.title.localeCompare(b.entry.title) || a.entry.order - b.entry.order);
    const pages = new Set(matches.map(({ entry }) => entry.url.split("#")[0])).size;
    searchStatus.textContent = `${matches.length} ${matches.length === 1 ? "result" : "results"} across ${pages} ${pages === 1 ? "page" : "pages"}`;
    if (!matches.length) {
      message.textContent = `No results for “${input.value.trim()}”. Try fewer words or a different term.`;
      return;
    }
    message.hidden = true;
    const fragment = document.createDocumentFragment();
    for (const { entry } of matches) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = entry.url;
      const title = document.createElement("span");
      title.className = "docs-search-page";
      highlight(title, entry.title, words);
      const path = document.createElement("span");
      path.className = "docs-search-path";
      path.textContent = entry.url.split("#")[0].replace(/\/$/, "");
      const heading = document.createElement("strong");
      highlight(heading, entry.section || "Overview", words);
      const excerpt = document.createElement("p");
      const phrase = entry.textLower.indexOf(query);
      const first = phrase >= 0 ? phrase : Math.min(...words.map((word) => entry.textLower.indexOf(word)).filter((at) => at >= 0));
      const start = Number.isFinite(first) ? Math.max(0, entry.text.lastIndexOf(" ", Math.max(0, first - 70))) : 0;
      const text = `${start ? "…" : ""}${entry.text.slice(start, start + 220).trim()}${entry.text.length > start + 220 ? "…" : ""}`;
      highlight(excerpt, text, words);
      link.append(title, heading, path);
      if (entry.text) link.append(excerpt);
      item.append(link);
      fragment.append(item);
    }
    results.append(fragment);
  };
  const loadIndex = async () => {
    if (index || loading) return;
    retry.hidden = true;
    message.hidden = false;
    message.textContent = "Loading documentation index…";
    searchStatus.textContent = "Loading…";
    loading = true;
    try {
      const response = await fetch("/docs/search-index.json");
      if (!response.ok) throw new Error("Search index unavailable");
      const data = await response.json();
      if (!Array.isArray(data) || !data.every((entry) =>
        entry && ["title", "section", "url", "text"].every((key) => typeof entry[key] === "string") &&
        entry.url.startsWith("/docs/"))) throw new Error("Invalid search index");
      index = data.map((entry, order) => ({
        ...entry, order, titleLower: entry.title.toLowerCase(), heading: entry.section.toLowerCase(), textLower: entry.text.toLowerCase(),
        search: `${entry.title} ${entry.section} ${entry.text}`.toLowerCase(),
      }));
      renderResults();
    } catch {
      searchStatus.textContent = "Search unavailable";
      message.textContent = "The documentation index could not be loaded. Retry, or close search and browse the docs menu.";
      retry.hidden = false;
    } finally {
      loading = false;
    }
  };
  const openSearch = (opener = document.activeElement) => {
    if (!dialog.open) {
      searchOpener = opener;
      dialog.showModal();
    }
    input.focus();
    if (index) renderResults();
    else loadIndex();
  };
  trigger.addEventListener("click", (event) => openSearch(event.currentTarget));
  mobileTrigger.addEventListener("click", (event) => openSearch(event.currentTarget));
  retry.addEventListener("click", loadIndex);
  dialog.querySelector(".docs-search-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (event) => {
    // Search inputs can consume the first Escape to clear their value; our Close hint promises one keypress.
    if (event.key !== "Escape" || event.isComposing) return;
    event.preventDefault();
    dialog.close();
  });
  // A press outside the panel (on the backdrop) closes search, like Close and Esc. Checked on mousedown so a text
  // selection dragged out of the search box does not close it.
  dialog.addEventListener("mousedown", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.addEventListener("close", () => {
    // Keyboard search should return to the reader's place, not open the collapsed navigation.
    const opener = searchOpener?.getClientRects().length && searchOpener !== document.body
      ? searchOpener
      : article;
    opener.focus({ preventScroll: true });
  });
  input.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderResults, 100);
  });
  sort.addEventListener("change", renderResults);
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "Enter") {
      renderResults();
      const first = results.querySelector("a");
      if (!first) return;
      event.preventDefault();
      if (event.key === "Enter") first.click();
      else first.focus();
    }
  });
  results.addEventListener("keydown", (event) => {
    const links = [...results.querySelectorAll("a")];
    const at = links.indexOf(event.target.closest("a"));
    if (event.key === "ArrowDown") {
      event.preventDefault();
      links[Math.min(at + 1, links.length - 1)]?.focus();
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (at <= 0) input.focus();
      else links[at - 1].focus();
    }
  });
  results.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (link.pathname.replace(/\/$/, "") !== location.pathname.replace(/\/$/, "")) return;
    dialog.close();
    // Defer focus until the dialog's close event restores its opener. Native links retain fragment history.
    requestAnimationFrame(() => {
      const target = document.getElementById(decodeURIComponent(link.hash.slice(1))) || article;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    });
  });
  // Use a modifier so typing "/" does not interfere with screen-reader or speech commands.
  document.addEventListener("keydown", (event) => {
    if (event.code !== "Slash" || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    event.preventDefault();
    openSearch();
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
  const sectionHeadings = [...article.querySelectorAll("h1, h2, h3, h4, h5, h6")];
  article.querySelectorAll("figure.code").forEach((figure) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "code-copy";
    button.textContent = "Copy";
    const context = figure.querySelector(".code-title")?.textContent.trim() ||
      sectionHeadings.findLast((heading) => heading.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING)?.textContent.replace(/^#/, "").trim();
    button.setAttribute("aria-label", context ? `Copy code: ${context}` : "Copy code");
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
    const wrap = document.createElement("button");
    wrap.type = "button";
    wrap.className = "code-wrap";
    wrap.textContent = "Wrap";
    wrap.setAttribute("aria-label", context ? `Wrap code: ${context}` : "Wrap code");
    wrap.setAttribute("aria-pressed", "false");
    wrap.addEventListener("click", () => {
      const wrapped = figure.toggleAttribute("data-wrap");
      wrap.setAttribute("aria-pressed", String(wrapped));
      markScrollers();
    });
    const actions = document.createElement("div");
    actions.className = "code-actions";
    actions.append(wrap, button);
    figure.querySelector(".code-head").append(actions);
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
      if (tocColumn.matches || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const link = event.target.closest("a");
      const heading = headings[links.indexOf(link)];
      if (!heading) return;
      toc.open = false;
      if (!heading.hasAttribute("tabindex")) {
        heading.tabIndex = -1;
        heading.addEventListener("blur", () => heading.removeAttribute("tabindex"), { once: true });
      }
      // Move focus out of the collapsed list; the native link still scrolls and records fragment history.
      heading.focus({ preventScroll: true });
    });
  }
  addEventListener("resize", onFrame(() => {
    markScrollers();
    if (links.length) markSection();
  }));
})();
