#!/usr/bin/env node
// Writes the site's hand-written pages (console and mobile "coming soon", download, pricing, changelog, brand, legal) inside the home page's shell.
// Re-run after editing index.html's header, nav or footer:   node site/tools/make-pages.mjs
// Docs pages come from build-docs.mjs.
import { writePage } from "./shell.mjs"

const repo = "https://github.com/hunterrholderfield/Stackon"
const latest = (file) => `${repo}/releases/latest/download/${file}`
const install = "curl -fsSL https://stackon.ai/install | bash"

const hero = (title, lede) => `    <section class="hero">
      <h1 class="mono">${title}<span class="caret" aria-hidden="true"></span></h1>
      <p class="lede">${lede}</p>
    </section>`

const downloads = (rows) =>
  `<table class="dl-table"><tbody>\n${rows
    .map(
      ([platform, links]) =>
        `          <tr><th scope="row">${platform}</th><td>${links.map(([label, file]) => `<a class="btn btn-ghost" href="${latest(file)}">${label}</a>`).join(" ")}</td></tr>`,
    )
    .join("\n")}\n        </tbody></table>`

const comingSoon = (name, lede, points) => `    <section class="hero">
      <span class="status-pill">Coming soon</span>
      <h1 class="mono">${name}<span class="caret" aria-hidden="true"></span></h1>
      <p class="lede">${lede}</p>
    </section>

    <section class="block" aria-labelledby="planned-h">
      <h2 id="planned-h" class="mono">Planned</h2>
      <ul class="faq-list">
${points.map((p) => `        <li>${p}</li>`).join("\n")}
      </ul>
      <p>It isn't available yet, and plans may change. Watch the <a data-link="github" href="#">GitHub repo</a> for
      releases, or follow progress in <a data-link="community" href="#">Discussions</a>. Until then, use the
      <a href="/download">desktop and terminal apps</a>.</p>
    </section>`

const pages = {
  console: {
    title: "Stackon Console",
    description: "Stackon Console, a hosted Stackon service with free accounts, is coming soon.",
    main: comingSoon("Stackon Console", "Stackon as a hosted service. Sign up for a free account and bring your own model provider keys.", [
      "Free accounts, with sign-in through GitHub or Microsoft 365",
      "Bring your own key: connect Anthropic, OpenAI, Google and other providers with your own API keys, and pay them directly",
      "Your keys available in every Stackon you sign in to, including Stackon Mobile",
    ]),
  },

  mobile: {
    title: "Stackon Mobile",
    description: "Stackon Mobile, a native iOS app, is coming soon.",
    main: comingSoon("Stackon Mobile", "A native iOS app for Stackon: follow and steer your coding sessions from your iPhone.", [
      "Native app for iPhone",
      "Check on running sessions and read results",
      "Approve permissions and reply to the agent",
      "Connect to your own Stackon server, or sign in to Stackon Console",
    ]),
  },

  download: {
    title: "Download",
    description: "Download the Stackon desktop app for macOS, Windows and Linux, or install the CLI with one command.",
    main: `${hero("Download", "Stackon is free and open source. Get the desktop app, or install the terminal app with one command. Every release is on <a data-link=\"releases\" href=\"#\">GitHub</a>.")}

    <section class="block" aria-labelledby="desktop-h">
      <h2 id="desktop-h" class="mono">Desktop</h2>
      <p>The desktop app bundles the Stackon CLI and server, so there's nothing else to install.</p>
      ${downloads([
        ["macOS", [["Apple silicon (.dmg)", "stackon-desktop-mac-arm64.dmg"], ["Intel (.dmg)", "stackon-desktop-mac-x64.dmg"]]],
        ["Windows", [["x64 installer (.exe)", "stackon-desktop-win-x64.exe"]]],
        [
          "Linux",
          [
            ["AppImage", "stackon-desktop-linux-x86_64.AppImage"],
            [".deb", "stackon-desktop-linux-amd64.deb"],
            [".rpm", "stackon-desktop-linux-x86_64.rpm"],
          ],
        ],
      ])}
      <div class="callout callout-note">
        <p><strong>The installers aren't code-signed yet.</strong> On macOS, the first time you open Stackon, right-click the
        app in Applications and choose <em>Open</em> (or allow it in System Settings → Privacy &amp; Security). On Windows,
        choose <em>More info → Run anyway</em> in the SmartScreen prompt. Windows and Linux builds update themselves; on
        macOS, download new versions from this page.</p>
      </div>
    </section>

    <section class="block" aria-labelledby="cli-h">
      <h2 id="cli-h" class="mono">Terminal</h2>
      <p>Install the <code>stackon</code> CLI on macOS, Linux, or Windows (from Git Bash or WSL):</p>
      <div class="actions">
        <button class="btn" data-copy="${install}"><code>${install}</code></button>
      </div>
      <p>It installs to <code>~/.stackon/bin</code>. Run <code>stackon</code> in a project to start, and <code>stackon upgrade</code> to update.
      Prefer a manual download? Each platform has an archive with the single <code>stackon</code> binary:</p>
      ${downloads([
        ["macOS", [["Apple silicon", "stackon-darwin-arm64.tar.gz"], ["Intel", "stackon-darwin-x64.tar.gz"]]],
        ["Windows", [["x64", "stackon-windows-x64.tar.gz"], ["ARM64", "stackon-windows-arm64.tar.gz"]]],
        ["Linux", [["x64", "stackon-linux-x64.tar.gz"], ["ARM64", "stackon-linux-arm64.tar.gz"], ["x64 (musl)", "stackon-linux-x64-musl.tar.gz"], ["ARM64 (musl)", "stackon-linux-arm64-musl.tar.gz"]]],
      ])}
      <p>Older CPUs without AVX2 can use the <code>-baseline</code> archives on the <a data-link="releases" href="#">releases page</a>, which also lists <code>SHA256SUMS</code>.</p>
    </section>

    <section class="block" aria-labelledby="next-h">
      <h2 id="next-h" class="mono">Next</h2>
      <p>Connect a model provider with <code>/connect</code>. See <a href="/docs/providers">Providers</a> and the <a href="/docs">docs</a>.</p>
    </section>`,
  },

  pricing: {
    title: "Pricing",
    description: "Stackon is free and open source. Bring your own model provider; you pay it directly.",
    main: `${hero("Pricing", "Stackon is free and open source under the MIT license. You don't need an account, a subscription or a usage plan to use it.")}

    <section class="block" aria-labelledby="plan-h">
      <h2 id="plan-h" class="mono">One plan: free</h2>
      <ol class="steps">
        <li>
          <span class="step-n mono">$0</span>
          <h3 class="mono">Stackon</h3>
          <p>The desktop app, terminal app, web UI and HTTP API. Every feature, for individuals and teams, commercial use included.</p>
          <a class="btn" href="/download">Download</a>
        </li>
        <li>
          <span class="step-n mono">BYO</span>
          <h3 class="mono">Your models</h3>
          <p>Connect Anthropic, OpenAI, Google, OpenRouter and many more with your own key or subscription. You pay the provider directly, at their prices.</p>
          <a class="btn btn-ghost" href="/docs/providers">Providers</a>
        </li>
        <li>
          <span class="step-n mono">$0</span>
          <h3 class="mono">Local models</h3>
          <p>Run models on your own hardware with Ollama, LM Studio or any OpenAI-compatible server. No per-token cost at all.</p>
          <a class="btn btn-ghost" href="/docs/models">Models</a>
        </li>
      </ol>
    </section>

    <section class="block" aria-labelledby="faq-h">
      <h2 id="faq-h" class="mono">Questions</h2>
      <dl class="faq">
        <dt>Does Stackon see my prompts or code?</dt>
        <dd>Not in the desktop, terminal or web apps. They run on your machine and send requests straight to the provider you
        choose, with no Stackon server in between. Stackon Console will be hosted by Stackon, and its privacy terms will be
        published before it launches.</dd>
        <dt>What are OpenCode Zen and OpenCode Go?</dt>
        <dd>Stackon is a fork of OpenCode, and it can use OpenCode's hosted model services as providers, including Zen's free
        models, which work without an account. Those services are run, priced and billed by the OpenCode team (Anomaly
        Innovations), not by Stackon. Using them is optional.</dd>
        <dt>What about Stackon Console and Stackon Mobile?</dt>
        <dd>Both are in development. <a href="/console">Console</a> will be a hosted service with free accounts: you bring
        your own provider keys and pay the provider directly. <a href="/mobile">Mobile</a> will be a native iOS app. The
        open source Stackon app stays free.</dd>
      </dl>
    </section>`,
  },

  changelog: {
    title: "Changelog",
    description: "Release notes for every Stackon version.",
    main: `${hero("Changelog", "Release notes for every Stackon version are published with its GitHub release.")}

    <section class="block">
      <div class="actions">
        <a class="btn" data-link="releases" href="#">All releases</a>
        <a class="btn btn-ghost" href="${repo}/releases/latest">Latest release</a>
      </div>
      <ol class="changelog" data-releases aria-live="polite"></ol>
    </section>`,
  },

  brand: {
    title: "Brand",
    description: "The Stackon logo, wordmark and colors.",
    main: `${hero("Brand", "The Stackon mark is a stack of layers with your code on top. Use these files when you write about Stackon.")}

    <section class="block" aria-labelledby="assets-h">
      <h2 id="assets-h" class="mono">Logo files</h2>
      <div class="brand-grid">
        <figure><img src="/assets/mark.svg" alt="Stackon mark" width="96" height="96" /><figcaption><a href="/assets/mark.svg" download>mark.svg</a></figcaption></figure>
        <figure class="wide"><img src="/assets/stackon-wordmark-dark.svg" alt="Stackon wordmark" /><figcaption><a href="/assets/stackon-wordmark-dark.svg" download>stackon-wordmark-dark.svg</a></figcaption></figure>
      </div>
    </section>

    <section class="block" aria-labelledby="color-h">
      <h2 id="color-h" class="mono">Colors and type</h2>
      <ul class="chips">
        <li><span class="swatch" style="background:#0A0A0A"></span>#0A0A0A</li>
        <li><span class="swatch" style="background:#FAFAFA"></span>#FAFAFA</li>
        <li><span class="swatch" style="background:#E07A4F"></span>#E07A4F</li>
      </ul>
      <p>Headings use Hanken Grotesk, body text Geist, and code Geist Mono. Write the name as <strong>Stackon</strong>: one word, capital S.</p>
    </section>`,
  },

  legal: {
    title: "Legal",
    description: "Stackon's license, attribution and privacy.",
    main: `${hero("Legal", "Stackon is open source software under the MIT license.")}

    <section class="block prose" aria-labelledby="license-h">
      <h2 id="license-h" class="mono">License</h2>
      <p>Stackon is released under the <a href="${repo}/blob/main/LICENSE">MIT License</a>. You can use, modify and
      redistribute it, including commercially, as long as the copyright and license notices are kept.</p>

      <h2 class="mono">Attribution</h2>
      <p>Stackon is a fork of <a href="https://github.com/anomalyco/opencode">OpenCode</a>, Copyright © 2025 opencode,
      used under the MIT License. OpenCode is a trademark of Anomaly Innovations, Inc. Stackon is not affiliated with or
      endorsed by Anomaly Innovations, Inc. See <a href="${repo}/blob/main/NOTICE">NOTICE</a>.</p>
      <p>The OpenCode Zen, OpenCode Go and OpenCode Console model services that Stackon can connect to are third-party
      services operated by Anomaly Innovations, Inc. under their own terms.</p>

      <h2 class="mono">Privacy</h2>
      <p>Stackon runs on your computer. It sends your prompts and the code context you share to the model provider you
      choose, under that provider's terms, and to no Stackon-operated service. The update check asks stackon.ai for the
      latest version number, which is served from GitHub.</p>
      <p>Stackon Console, a hosted service, isn't live yet. Its terms and a privacy policy covering the account data it
      stores will be published here before it launches.</p>
      <p>This website sets no cookies and uses no analytics. It loads fonts from Google Fonts, and it's hosted on Vercel,
      which keeps standard request logs.</p>

      <h2 class="mono">Contact</h2>
      <p>Questions or reports: open an issue or discussion on <a data-link="github" href="#">GitHub</a>.</p>
    </section>`,
  },
}

for (const [route, page] of Object.entries(pages)) writePage({ route, ...page })
console.log(`wrote ${Object.keys(pages).length} pages`)
