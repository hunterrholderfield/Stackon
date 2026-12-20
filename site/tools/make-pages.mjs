#!/usr/bin/env node
// Writes the site's hand-written pages (mobile "coming soon", download, pricing, changelog, brand, legal, terms,
// privacy, refunds) inside the home page's shell. /console is not here: vercel.json rewrites it to the Console app.
// Re-run after editing index.html's header, nav or footer:   node site/tools/make-pages.mjs
// Docs pages come from build-docs.mjs, and /models from make-models.mjs.
import { writePage, writeSitemap } from "./shell.mjs"

const repo = "https://github.com/hunterrholderfield/Stackon"
// Legal policy publication authorized by the owner 2026-12-19. Paid-plan sections are conditional on availability.
// Existing users receive notice before material changes apply. Implementation gates remain in the private HQ notes.
const operator = "ANOMALIZING LLC, a Missouri limited liability company doing business as Stackon"
const contact = "privacy@stackon.ai"
// Billing and refund questions: billing@ (a Google group, created by the owner 2026-12-19).
const billingContact = "billing@stackon.ai"
const planEffective = "December 19, 2026"
const termsEffective = planEffective
const privacyEffective = planEffective
const refundsEffective = planEffective
const policyVersion = (route) => `<p>Policy version: December 19, 2026, revision 2.
      <a href="/legal/archive/2026-12-19-r2/${route}">Permanent copy of this version</a>.
      <a href="/legal/archive/2026-12-19-r1/${route}">Previous December 19 version</a>.</p>`
const plans = [
  ["Base", 20, "1,000"],
  ["Plus", 50, "2,750"],
  ["Pro", 100, "6,000"],
]
const topUp = [10, "700"]
const aup = "https://www.anthropic.com/legal/aup"
// Current service status, outside the versioned policy sections. Historical policy snapshots remain immutable.
const planAvailability = '<p aria-label="Current service availability"><strong>Stackon Plan is available as an optional subscription.</strong> The app, local models and bring-your-own-key connections remain free. <a href="/pricing#stackon-plan">Compare plans</a> and review the renewal terms in Console before checkout. Viewing these policies does not activate a subscription or authorize a charge.</p>'
const transition = (route) => `<p>Effective ${planEffective} for new users. For existing users, material changes apply only
      after we provide advance notice and obtain any consent required by law. Until then, the terms and privacy
      commitments previously applicable to you continue to apply. This publication does not retroactively change an earlier agreement.
      See the <a href="/legal/archive/2026-12-18/${route}">December 18, 2026 version</a>.</p>`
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

// Download page: one group of files per platform. Each row is a link showing what it is and the exact file name.
const dlGroups = (groups) =>
  groups
    .map(
      ([os, name, files, note]) =>
        `<div class="dl-group" data-os="${os}">
          <h3>${name}</h3>
          <ul>
${files.map(([label, file]) => `            <li><a href="${latest(file)}"><span class="dl-label">${label}</span><span class="dl-file">${file}</span><span class="dl-arrow" aria-hidden="true">↓</span></a></li>`).join("\n")}
          </ul>${note ? `\n          <p class="dl-note">${note}</p>` : ""}
        </div>`,
    )
    .join("\n        ")

const pages = {
  mobile: {
    title: "Stackon Mobile",
    description: "Stackon Mobile, a native iOS app, is coming soon.",
    bodyClass: "mobile",
    head: '<link rel="stylesheet" href="/mobile.css" />',
    scripts: '<script src="/mobile.js" defer></script>',
    // The phone is a drawing made of HTML and CSS, labelled as an illustration: the app is not out, so the page shows
    // no screenshots. Its request is the fictional one from the home page's videos. mobile.js turns Deny and Approve
    // into buttons that play a short scripted demonstration; without it the phone is a still picture.
    main: `    <header class="mb-hero">
      <div class="mb-copy">
        <p class="mb-eyebrow"><span class="mb-dot" aria-hidden="true"></span>Coming soon / iPhone</p>
        <h1>Stackon Mobile</h1>
        <p class="mb-lede">A native iOS app for Stackon: follow and steer your coding sessions from your iPhone.</p>
        <p class="mb-status">It isn't available yet, and plans may change. Watch the <a data-link="github" href="#">GitHub repo</a> for
        releases, or follow progress in <a data-link="community" href="#">Discussions</a>. Until then, use the
        <a href="/download">desktop and terminal apps</a>.</p>
      </div>
      <figure class="mb-figure">
        <div class="mb-phone" role="group" aria-label="Demonstration of a permission request in Stackon Mobile">
          <div class="mb-island"></div>
          <div class="mb-screen">
            <p class="mb-bar"><span class="mb-app"><img src="/assets/mark.svg" alt="" width="18" height="18" />Stackon</span><span class="mb-running"><i></i>Live</span></p>
            <p class="mb-line mb-user">Fix the login issue reported for event #4821</p>
            <p class="mb-line">Found it: the session cookie is cleared before the redirect. Applying the fix.</p>
            <p class="mb-tool"><span>edit</span>src/auth/session.ts</p>
            <p class="mb-line">Building the project to check the change compiles.</p>
            <div class="mb-run" hidden><p class="mb-tool"><span>run</span>bun run build</p><p class="mb-out"></p></div>
            <p class="mb-line mb-result" hidden>The build passes. The login fix is ready to review.</p>
            <div class="mb-ask">
              <p class="mb-ask-title">Permission needed</p>
              <p class="mb-ask-cmd">bun run build</p>
              <p class="mb-ask-actions"><span data-act="deny">Deny</span><span data-act="approve" class="mb-approve">Approve</span></p>
            </div>
            <p class="mb-composer"><svg class="mb-attach" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" /><path d="M10 5.6v8.8M5.6 10h8.8" /></svg><span>Reply to the agent</span><svg class="mb-send" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" /><path d="M10 14.5v-9M6.2 9.2 10 5.4l3.8 3.8" /></svg></p>
            <p class="mb-pickers"><span>Build</span><span>Sonnet 5.5</span><span>Medium</span></p>
          </div>
        </div>
        <figcaption>Illustration of the planned app, not a screenshot.<span class="mb-hint" hidden> Try Deny or Approve.</span></figcaption>
        <p class="sr-only mb-announce" role="status"></p>
      </figure>
    </header>

    <section class="mb-planned" aria-labelledby="planned-h">
      <h2 id="planned-h">Planned</h2>
      <ol>
        <li><span class="mb-n" aria-hidden="true">01</span><strong>Native app for iPhone</strong></li>
        <li><span class="mb-n" aria-hidden="true">02</span><strong>Check on running sessions and read results</strong></li>
        <li><span class="mb-n" aria-hidden="true">03</span><strong>Approve permissions and reply to the agent</strong></li>
        <li><span class="mb-n" aria-hidden="true">04</span><strong>Connect to your own Stackon server, or sign in to Stackon Console</strong></li>
      </ol>
    </section>`,
  },

  download: {
    title: "Download",
    description: "Download the Stackon desktop app for macOS, Windows and Linux, or install the CLI with one command.",
    bodyClass: "download",
    head: '<link rel="stylesheet" href="/download.css" />',
    scripts: '<script src="/download.js" defer></script>',
    // The platform switch is four radio buttons and download.css filters on :has(:checked), so it works without
    // JavaScript; download.js only preselects the visitor's platform.
    main: `    <header class="dl-hero">
      <div>
        <p class="dl-eyebrow">Download / free and open source</p>
        <h1>Take the whole stack.</h1>
        <p class="dl-lede">Stackon is free under the MIT license. Get the desktop app, or install the terminal app with one command. Every release is on <a data-link="releases" href="#">GitHub</a>.</p>
      </div>
      <fieldset class="dl-os">
        <legend>Show downloads for</legend>
        <div class="dl-os-options">
          <label><input type="radio" name="dl-os" id="dl-os-all" value="all" checked /><span>All</span></label>
          <label><input type="radio" name="dl-os" id="dl-os-mac" value="mac" /><span>macOS</span></label>
          <label><input type="radio" name="dl-os" id="dl-os-win" value="win" /><span>Windows</span></label>
          <label><input type="radio" name="dl-os" id="dl-os-linux" value="linux" /><span>Linux</span></label>
        </div>
        <p class="dl-detected" role="status" hidden></p>
      </fieldset>
    </header>

    <div class="dl-slabs">
      <section class="dl-slab" aria-labelledby="desktop-h">
        <p class="dl-number" aria-hidden="true">01</p>
        <h2 id="desktop-h">Desktop app</h2>
        <p class="dl-about">The desktop app bundles the Stackon CLI and server, so there's nothing else to install.</p>
        ${dlGroups([
          ["mac", "macOS", [["Apple silicon", "stackon-desktop-mac-arm64.dmg"], ["Intel", "stackon-desktop-mac-x64.dmg"]],
            "<strong>Not code-signed yet.</strong> The first time you open Stackon, right-click the app in Applications and choose <em>Open</em> (or allow it in System Settings → Privacy &amp; Security). Download new versions from this page."],
          ["win", "Windows", [["x64 installer", "stackon-desktop-win-x64.exe"]],
            "<strong>Not code-signed yet.</strong> In the SmartScreen prompt, choose <em>More info → Run anyway</em>. The app updates itself."],
          ["linux", "Linux", [["AppImage", "stackon-desktop-linux-x86_64.AppImage"], ["Debian, Ubuntu", "stackon-desktop-linux-amd64.deb"], ["Fedora, RHEL", "stackon-desktop-linux-x86_64.rpm"]],
            "The app updates itself."],
        ])}
      </section>

      <section class="dl-slab dl-slab-dark" aria-labelledby="cli-h">
        <p class="dl-number" aria-hidden="true">02</p>
        <h2 id="cli-h">Terminal</h2>
        <p class="dl-about">Install the <code>stackon</code> CLI on macOS, Linux, or Windows (from Git Bash or WSL):</p>
        <button class="dl-cmd" type="button" data-copy="${install}" aria-label="Copy the install command: ${install}">
          <span class="dl-cmd-prompt" aria-hidden="true">$</span><code>${install}</code><span class="dl-cmd-copy" aria-hidden="true">Copy</span>
        </button>
        <p class="dl-about">It installs to <code>~/.stackon/bin</code>. Run <code>stackon</code> in a project to start, and <code>stackon upgrade</code> to update.</p>
        <h3 class="dl-manual">Or download an archive with the single <code>stackon</code> binary</h3>
        ${dlGroups([
          ["mac", "macOS", [["Apple silicon", "stackon-darwin-arm64.tar.gz"], ["Intel", "stackon-darwin-x64.tar.gz"]]],
          ["win", "Windows", [["x64", "stackon-windows-x64.tar.gz"], ["ARM64", "stackon-windows-arm64.tar.gz"]]],
          ["linux", "Linux", [["x64", "stackon-linux-x64.tar.gz"], ["ARM64", "stackon-linux-arm64.tar.gz"], ["x64, musl", "stackon-linux-x64-musl.tar.gz"], ["ARM64, musl", "stackon-linux-arm64-musl.tar.gz"]]],
        ])}
        <p class="dl-fine">Older CPUs without AVX2 can use the <code>-baseline</code> archives on the <a data-link="releases" href="#">releases page</a>. Check a download against <a href="${latest("SHA256SUMS")}"><code>SHA256SUMS</code></a>.</p>
      </section>
    </div>

    <section class="dl-next" aria-labelledby="next-h">
      <h2 id="next-h">Then</h2>
      <ol>
        <li><span class="dl-number" aria-hidden="true">01</span><strong>Start a session</strong><span>Open the desktop app, or run <code>stackon</code> in a project folder.</span></li>
        <li><span class="dl-number" aria-hidden="true">02</span><strong>Connect a model</strong><span>Run <code>/connect</code> to add a provider. See <a href="/docs/providers">Providers</a>.</span></li>
        <li><span class="dl-number" aria-hidden="true">03</span><strong>Read the manual</strong><span>Everything else is in the <a href="/docs">docs</a>.</span></li>
      </ol>
    </section>`,
  },

  pricing: {
    title: "Pricing",
    description: "Start free with Stackon and local models. Bring your own provider key, or add an optional Stackon Plan with Claude included from $20 USD a month.",
    bodyClass: "pricing",
    head: '<link rel="stylesheet" href="/pricing.css" />',
    // Keep the free/local path first. Paid links enter Console's authenticated plan selection and consent flow.
    main: `    <header class="pr-hero">
      <p class="pr-eyebrow">Pricing / start on your own terms</p>
      <h1><span class="pr-zero">$0</span><span class="pr-title">Start free.<br />Run local.</span></h1>
      <p class="pr-lede">The Stackon app is free and open source. Connect a model running on your computer and start building.
      No account, API key or Stackon subscription needed.</p>
      <div class="pr-actions">
        <a class="btn" href="/download">Download free <span aria-hidden="true">↓</span></a>
        <a class="btn btn-ghost" href="/docs/providers#ollama">Set up a local model <span aria-hidden="true">→</span></a>
      </div>
      <p class="pr-jump">Prefer Claude without setting up a key? <a href="#stackon-plan">Explore Stackon Plan <span aria-hidden="true">↓</span></a></p>
    </header>

    <section class="pr-bill" aria-labelledby="free-h">
      <div class="pr-bill-head">
        <h2 id="free-h">The free foundation</h2>
        <p>Paid to Stackon</p>
      </div>
      <ol>
        <li>
          <span class="pr-n" aria-hidden="true">01</span>
          <div>
            <h3>Your app. Your local models.</h3>
            <p>Desktop, terminal, web UI and HTTP API, free under the MIT license, including commercial use.
            Run models with Ollama, LM Studio or another OpenAI-compatible local server. No hosted per-token bill;
            your hardware and electricity are yours to cover.</p>
            <a href="/docs/providers#ollama">Local setup</a> <a href="/docs/models">Choosing a model</a>
          </div>
          <p class="pr-amount">$0 <small>No subscription</small></p>
        </li>
        <li>
          <span class="pr-n" aria-hidden="true">02</span>
          <div>
            <h3>Bring your own key</h3>
            <p>Already have a provider? Connect Anthropic, OpenAI, Google, OpenRouter and more.
            You pay the provider directly at its prices. A Stackon Plan is optional.</p>
            <a href="/docs/providers">Providers</a> <a href="/models">Model prices</a>
          </div>
          <p class="pr-amount">$0 <small>The provider bills you</small></p>
        </li>
        <li>
          <span class="pr-n" aria-hidden="true">03</span>
          <div>
            <h3>Free Console key sync</h3>
            <p>Optionally sign in to save your own provider keys once and use them across your signed-in computers.
            Your Console account stays free whether or not you add a paid plan.</p>
            <a href="/console">Open Console</a>
          </div>
          <p class="pr-amount">$0</p>
        </li>
      </ol>
    </section>

    <section class="pr-plan" id="stackon-plan" aria-labelledby="stackon-plan-h">
      <div class="pr-bill-head">
        <h2 id="stackon-plan-h">Stackon Plan</h2>
        <p>Optional / Claude included</p>
      </div>
      <div class="pr-plan-heading">
        <h3>Skip the API key.<br />Keep building.</h3>
        <p>Claude in Stackon, one monthly bill, and a shared credit balance across your signed-in computers.
        Every tier includes Thinking: Medium and High. Choose the amount of usage that fits you.</p>
      </div>
      <div class="pr-tiers">
${plans.map(([name, price, credits], i) => `        <article class="pr-tier" aria-labelledby="tier-${name.toLowerCase()}">
          <p class="pr-tier-label">Stackon Plan <span aria-hidden="true">0${i + 1}</span></p>
          <h4 id="tier-${name.toLowerCase()}">${name}</h4>
          <p class="pr-price">$${price}<span>USD / month</span></p>
          <p class="pr-tax">Plus applicable tax</p>
          <p class="pr-credits"><strong>${credits}</strong> credits each month</p>
          <a class="btn btn-ghost" href="/console/plan?plan=${name.toLowerCase()}">Choose ${name} <span aria-hidden="true">→</span></a>
        </article>`).join("\n")}
      </div>
      <p class="pr-purchase-note">Continue to Console to sign in and review your selected tier and renewal terms before checkout.
      Subscriptions renew automatically each month until cancelled. Available in the United States to people 18 and older.</p>
      <p class="pr-manage">Already subscribed? <a href="/console/plan">Manage your plan <span aria-hidden="true">→</span></a></p>

      <div class="pr-details">
        <h3>How usage works</h3>
        <dl class="pr-terms">
          <dt>Credits, not message limits</dt>
          <dd>One credit is $0.01 of Claude usage at Anthropic's list prices, calculated from the tokens a request uses.
          Medium uses Claude Sonnet; High uses Claude Opus and costs more per token. Background tasks such as session
          titles also use credits.</dd>
          <dt>Need more?</dt>
          <dd>Active subscribers can buy ${topUp[1]} credits for $${topUp[0]} USD plus applicable tax, or upgrade in Console.
          Top-ups are one-time purchases, never automatic recharges. When credits run out, new Plan requests stop until
          you top up, upgrade or renew.</dd>
          <dt>One period of rollover</dt>
          <dd>Unused monthly and top-up credits carry into one additional monthly billing period, then expire at its end.
          Credits expiring soonest are used first. All remaining credits expire when your subscription ends, subject to
          rights required by law.</dd>
          <dt>You control renewal</dt>
          <dd>Cancel future renewals in Console at any time. Paid access continues through the period you've paid for,
          subject to the <a href="/terms#plan">Plan terms</a>. Payments are generally nonrefundable, with the exceptions
          in our <a href="/refunds">Refunds and cancellation policy</a>.</dd>
        </dl>
      </div>
      <nav class="pr-plan-links" aria-label="Stackon Plan policies">
        <a href="/terms#plan">Plan terms</a>
        <a href="/refunds">Refunds and cancellation</a>
        <a href="/privacy">Privacy</a>
      </nav>
    </section>

    <section class="pr-faq" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
      <dl>
        <dt>Do I need a paid plan to use Stackon?</dt>
        <dd>No. The open source app, local models and bring-your-own-key connections work without a Stackon Plan.
        The optional subscription covers Claude usage through Stackon; it isn't a license fee for the app.
        Your own provider's charges are separate.</dd>
        <dt>Does Stackon see my prompts or code?</dt>
        <dd>With a local model or your own provider key, model requests go from your machine to the server you configure,
        without Stackon's gateway in between. Console handles account and key-sync information if you use it.
        Stackon Plan requests pass through Stackon's gateway to Anthropic. The gateway does not persist prompt or response
        content; it retains account-linked usage metadata. Information you send us separately for support is also processed
        by us. See the <a href="/privacy">Privacy Policy</a>.</dd>
        <dt>Can I try Stackon without an API key?</dt>
        <dd>Yes. <a href="/docs/providers#ollama">Run a local model</a> on your own computer without signing in.
        Free hosted models may also be available through OpenCode Zen.
        If you already have an OpenCode Go subscription, you can <a href="/docs/providers#go">connect it to Stackon</a>.
        Anomaly Innovations operates Zen and Go and sets their pricing and availability.</dd>
        <dt>What happens if a payment fails?</dt>
        <dd>Paid access is suspended immediately. Sign in to Console to resolve the unpaid invoice; changing a card alone
        does not restore access. Credits keep their existing expiry dates during suspension. Free Console management,
        your own provider keys and local models remain available.</dd>
        <dt>What about Stackon Console and Stackon Mobile?</dt>
        <dd><a href="/console">Console</a> is your free account for syncing provider keys and managing an optional Stackon Plan.
        <a href="/mobile">Stackon Mobile</a>, a native iOS app, is coming soon. For now, use the desktop and terminal apps.</dd>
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

  // Current availability is displayed separately from the policy sections and archived copies.
  legal: {
    title: "Legal",
    description: "Stackon's license, attribution and privacy.",
    main: `${hero("Legal", `Stackon's operator, open-source license and third-party attribution. Updated ${planEffective}.`)}
    ${planAvailability}

    <section class="block prose" aria-labelledby="license-h">
      <h2 id="license-h" class="mono">License</h2>
      <p>The Stackon desktop, terminal and web apps are released under the <a href="${repo}/blob/main/LICENSE">MIT License</a>. You can use, modify and
      redistribute it, including commercially, as long as the copyright and license notices are kept.</p>

      <h2 class="mono">Stackon's operator</h2>
      <p>Stackon Console, the Stackon Plan, Stackon Mobile and stackon.ai are operated by ${operator}.
      The OpenCode services described below are separate third-party services.</p>

      <h2 class="mono">Attribution</h2>
      <p>Stackon is a fork of <a href="https://github.com/anomalyco/opencode">OpenCode</a>, Copyright © 2025 opencode,
      used under the MIT License. OpenCode is a trademark of Anomaly Innovations, Inc. Stackon is not affiliated with or
      endorsed by Anomaly Innovations, Inc. See <a href="${repo}/blob/main/NOTICE">NOTICE</a>.</p>
      <p>The OpenCode Zen, OpenCode Go and OpenCode Console model services that Stackon can connect to are third-party
      services operated by Anomaly Innovations, Inc. under their own terms.</p>

      <h2 class="mono">Stackon Console, the Stackon Plan and Stackon Mobile</h2>
      <p>Stackon Console, the hosted account at <a href="/console">stackon.ai/console</a>, the optional Stackon Plan
      subscription, and their use from the Stackon Mobile iPhone app are covered by the <a href="/terms">Terms of
      Service</a> and the <a href="/privacy">Privacy Policy</a>. Cancelling the plan and refunds are explained in
      <a href="/refunds">Refunds and cancellation</a>. Stackon Mobile itself is licensed under Apple's standard end user
      license agreement. Help: <a href="/support">Support</a>.</p>

      <h2 class="mono">Privacy</h2>
      <p>Stackon runs on your computer. It sends your prompts and the code context you share to the model provider you
      choose, under that provider's terms. If you sign in to Stackon Console, it also fetches your saved provider keys
      from the Console; with your own keys, model requests do not pass through our gateway. If you use the Stackon
      Plan, your prompts and code pass through Stackon's server on their way to Anthropic; our gateway does not persist
      that content and keeps account-linked usage metadata instead. Information you send us separately for support
      is also processed by us. The update check asks stackon.ai for the latest version number, which is served from GitHub. The
      <a href="/privacy">Privacy Policy</a> has the details.</p>

      <h2 class="mono">Contact</h2>
      <p>Privacy requests and legal notices: <a href="mailto:${contact}">${contact}</a>. Bugs and questions: open an
      issue or discussion on <a data-link="github" href="#">GitHub</a>.</p>
    </section>`,
  },

  // Legal-only publication; existing-user notice timing is preserved.
  terms: {
    title: "Terms of Service",
    description: "The terms for using Stackon Console, the Stackon Plan and Stackon Mobile.",
    main: `${hero("Terms of Service", `These terms cover Stackon Console, the optional Stackon Plan subscription, and their use from
      the Stackon Mobile app. Updated ${termsEffective}.`)}
    ${transition("terms")}
    ${policyVersion("terms")}
    ${planAvailability}

    <section class="block prose" aria-labelledby="terms-h">
      <h2 id="terms-h" class="mono">1. Who you're agreeing with</h2>
      <p>Stackon Console and the Stackon Plan (together, the "Service"), at stackon.ai/console, are operated by
      ${operator} ("we", "us"). By creating an account or using the Service, you agree to these terms. If you don't
      agree, don't use the Service.</p>

      <h2 class="mono">2. The Service and the Stackon apps</h2>
      <p>The Service lets you sign in, store your own model provider API keys, and connect your Stackon installs so they
      can use those keys. The Stackon desktop, terminal and web apps are open source under the
      <a href="${repo}/blob/main/LICENSE">MIT License</a>; these terms don't limit your rights under that license.</p>
      <p>The Stackon Plan is an optional paid subscription that lets the Stackon apps you sign in use Anthropic's Claude
      models through the Service, without your own API key. Sections 6 to 10 cover it, and sections 11 and 12 have
      rules for it too; if you don't buy a plan, the plan rules don't apply to you. Plans are bought and managed on stackon.ai, not through Apple or the App Store.</p>
      <p>Stackon Mobile, the iPhone app, is free and is licensed to you under Apple's
      <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Standard Licensed Application End User
      License Agreement</a>. These terms apply when you use the Service through it, including its push notification
      relay and pairing through the Console.</p>
      <p>The Service is new and its features may change. If we discontinue the Stackon Plan, we will give paying
      subscribers at least 30 days' advance notice. From the notice date, we will stop automatic renewals and new
      top-up purchases for the discontinued plan. The notice will identify the service-end date. Access for an
      existing paid period continues through that period, subject to these terms; the notice does not create a new
      paid period or renew the plan. Our refund policy and any remedies required by law still apply.</p>
      <p>If we discontinue Stackon Console itself, all affected users, including free users, will receive at least
      30 days' advance notice and can remove their saved provider keys during that period. After the notice period,
      we will remove Console account data and saved keys from the active service, subject to the separately retained
      records described in the Privacy Policy. Ending the paid plan alone does not delete your free Console account
      or its saved keys. Removing a Console key does not revoke it with its provider or reliably erase device copies.</p>

      <h2 class="mono">3. Your account</h2>
      <ul>
        <li>You must be at least 16 years old and able to form a binding agreement.</li>
        <li>You sign in with Apple, GitHub or Microsoft. You're responsible for keeping those accounts secure and for
        activity under your Stackon Console account.</li>
        <li>Only approve device sign-in requests and phone pairing requests you started yourself. Revoke devices you no
        longer use.</li>
        <li>A phone paired with one of your computers can do there what Stackon can, including reading and changing
        files and running the commands you approve. Pair only phones you control, and remove a computer from the app,
        or stop its remote access, if a phone is lost.</li>
      </ul>

      <h2 class="mono">4. Your provider keys and provider charges</h2>
      <ul>
        <li>Only add API keys you're authorized to use.</li>
        <li>Model providers (such as Anthropic, OpenAI or Google) bill you directly under their own terms. You're
        responsible for all charges on your keys, including usage from devices you connected.</li>
        <li>We aren't responsible for providers' services, outages, pricing or decisions. If you think a key or device
        is compromised, revoke the device, remove the key, and rotate the key with the provider.</li>
        <li>This section is about your own keys. Usage on the Stackon Plan is paid for with plan credits as described
        below, not billed to you by Anthropic.</li>
      </ul>

      <h2 class="mono">5. Price</h2>
      <p>Stackon and Stackon Console accounts are free, and so is everything we offer for free today, including using
      your own provider keys and local models. The Stackon Plan is optional: you're only charged if you choose to buy
      it, and you can cancel at any time. If we add other paid features, we'll say so in advance, and you'll choose
      whether to use them. Nothing you use for free will start charging you without your agreement.</p>

      <h2 id="plan" class="mono">6. The Stackon Plan</h2>
      <ul>
        <li><strong>Who can buy it:</strong> you must be at least 18 years old and live in the United States, and use
        the plan from the United States. A United States billing address is required. If payment succeeds with a
        non-US billing address, we reject the purchase and arrange a full refund, including applicable tax.</li>
        <li><strong>What it is:</strong> a feature of Stackon that lets the Stackon apps signed in to your account use
        Claude through our server. It isn't access to Anthropic's API. Use it only through the Stackon apps, and don't
        share it, resell it, or let other software use your sign-in to reach it.</li>
        <li><strong>Plans and prices</strong> (in US dollars; each billing period is one month):
          <ul>
${plans.map(([name, price, credits]) => `            <li>${name}: $${price} a month, with ${credits} credits each billing period.</li>`).join("\n")}
            <li>Top-up (only with an active plan): $${topUp[0]} once, for ${topUp[1]} credits.</li>
          </ul>
        </li>
        <li><strong>Tax:</strong> prices don't include sales tax. Where tax applies, it's calculated and added at
        checkout and on each renewal.</li>
        <li><strong>Thinking: Medium or High.</strong> Medium (a Claude Sonnet model) is the default. High (a Claude Opus
        model) uses more credits for the same work. We choose the model and settings behind each level and may move
        them to newer Claude models; we'll say so on the <a href="/pricing">Pricing</a> page.</li>
      </ul>

      <h2 class="mono">7. Credits</h2>
      <ul>
        <li><strong>What a credit is:</strong> one credit equals $0.01 of model usage at Anthropic's published list
        prices for the model used, at the time of the request. Each request is priced from the token counts Anthropic
        reports for it (input, cache writes, cache reads and output, including thinking).</li>
        <li><strong>What uses credits:</strong> requests at Thinking Medium and High, and the small background requests
        the Stackon app makes for you, such as writing session titles and summaries. Background usage is shown as its own
        line in your usage.</li>
        <li><strong>Estimates:</strong> figures such as "about 280 more Medium steps" are estimates. The real cost of a
        request depends on how much context it sends and how much the model writes.</li>
        <li><strong>Billing period:</strong> a billing period runs from one renewal date to the next.</li>
        <li><strong>Expiry and rollover:</strong> credits granted during a billing period, whether your plan's credits
        at the start of the period, credits from an upgrade, or a top-up, expire at the end of the following billing
        period. So unused credits roll over into the next billing period once, and never twice. We always use the credits
        that expire soonest first. Ending your plan may cause credits to expire earlier, as explained in section 9.
        These rules are subject to any redemption, refund or other rights required by law.</li>
        <li><strong>When credits run out:</strong> plan usage stops until you buy a top-up, upgrade, or your plan renews.
        A request that's already running when your credits run out is allowed to finish. Any extra cost of that request
        is on us; it never reduces your later credits.</li>
        <li>Credits can be used only with the Stackon Plan and can't be transferred or sold. They aren't redeemable for
        cash except where required by law.</li>
      </ul>

      <h2 class="mono">8. Renewal and payment</h2>
      <ul>
        <li><strong>Automatic renewal:</strong> your plan renews automatically every month until you cancel. Your
        next renewal date is shown on the Plan page. Each renewal starts a new billing period and charges the plan's
        then-current monthly price plus any tax to the payment method on file. New credits are added after the renewal
        payment is confirmed; they may not be available at the exact renewal time. By subscribing, you authorize
        these recurring charges. We show the price, the renewal terms and how to cancel before you buy, and send a
        confirmation afterwards.</li>
        <li><strong>Payments:</strong> plan purchases are sold and processed by Stripe, through its Managed Payments
        service (shown as Link on your statement, for example "Sold through Link" or "LINK.COM*"), which acts as the
        merchant of record. Stripe collects the tax, and its own terms also apply to the payment.</li>
        <li><strong>Failed payments:</strong> if a renewal payment fails, paid-plan access pauses immediately until
        the outstanding renewal invoice is paid. When you sign in to Console, we will show a notice directing you to
        update your payment method and retry payment through Manage billing. Free Console access remains available
        so you can manage payment, cancel renewal or delete your account. Credits are kept while access is paused
        but still follow their normal expiry rules. Payment restores access if the subscription has not ended.
        If the subscription is cancelled after failed retries, section 9 applies; payment of an old invoice does not
        automatically create a new subscription.</li>
        <li><strong>Changing plans:</strong> upgrade or downgrade on the Plan page in <a href="/console/plan">Console</a>.</li>
        <li><strong>Upgrades</strong> take effect after payment is confirmed. You're charged the full difference between
        the two monthly prices, plus any applicable tax, with no proration, and you get the full difference in credits.
        For example, moving from
        Base to Pro partway through a billing period costs $80 and adds 5,000 credits. Your renewal date doesn't change:
        at your next renewal, on the same day as before, you pay the new plan's price and get its credits.</li>
        <li><strong>Downgrades</strong> take effect at your next renewal. Until then you keep your current plan and its
        credits. There's no refund or credit change for the rest of the current billing period.</li>
        <li><strong>Top-ups</strong> are one-time purchases, not subscriptions, and you can buy them only while you have
        an active plan. Top-up credits follow the same expiry rule as other credits.</li>
      </ul>

      <h2 class="mono">9. Cancelling and refunds</h2>
      <ul>
        <li><strong>Stopping renewal:</strong> you may cancel automatic renewal at any time. Open the Plan page in
        <a href="/console/plan">Console</a> and choose Manage billing for online cancellation. You do not need to delete
        your account. If you cannot cancel online, including while a payment is overdue, email
        <a href="mailto:${billingContact}">${billingContact}</a> for help. Cancelling stops future renewals; your plan
        keeps working until the end of the billing period you already paid for, subject to these terms.</li>
        <li>An unpaid invoice does not prevent you from cancelling future renewals. Cancelling renewal does not by
        itself settle or erase an already-issued invoice. If you dispute an invoice or believe it was issued in error,
        contact <a href="mailto:${billingContact}">${billingContact}</a>; your rights to dispute charges remain.</li>
        <li><strong>When the plan ends,</strong> every credit you have left is lost, including carried-over credits and
        top-ups, subject to any rights required by law. If your Console account has not been deleted or terminated,
        it remains a free account and its free features keep working.</li>
        <li><strong>Plan records:</strong> we retain Stackon Plan subscription, credit, usage and billing records,
        including separately retained consent and notice records, for one year after your subscription ends.
        They then become eligible for scheduled cleanup as described in the <a href="/privacy">Privacy Policy</a>.
        This retention period does not affect your free Console account, saved keys or devices. Lost credits do not
        come back when you resubscribe. Other records, including payment records held by Stripe, follow the retention
        rules described in the Privacy Policy.</li>
        <li><strong>Deleting your account:</strong> once account deletion succeeds, your Console account and its
        associated key, device and plan records, including remaining credits, are removed immediately from the active
        service. Any linked subscription is cancelled first; if cancellation fails, deletion does not complete and
        you can contact <a href="mailto:${contact}">${contact}</a> for help. We will handle a deletion request within
        applicable legal requirements if self-service deletion fails. Separately retained records are described in the Privacy Policy. Deletion does
        not automatically issue a refund or waive any refund, redemption or other right required by law.</li>
        <li><strong>Refunds:</strong> except where required by law, for billing errors, for purchases we reject, or
        under an express refund commitment we make, subscription payments (including renewals), upgrades and top-ups
        are generally nonrefundable. We do not offer discretionary refunds for unused or expired credits, partial
        billing periods, or cancelling or deleting an account. This policy does not limit rights concerning unauthorized
        charges, disputed payments, or services we fail to provide. The <a href="/refunds">Refunds and cancellation</a>
        page explains how to request a review.</li>
        <li>The <a href="/refunds">Refunds and cancellation</a> page summarizes these rules.</li>
      </ul>

      <h2 class="mono">10. Price changes</h2>
      <p>We may change plan prices, the credits a plan includes, or the top-up price. We'll tell you by email and in the
      Console at least 30 days before a change applies to you. A price change takes effect at your first renewal
      on or after the end of the applicable notice period, and you can cancel before then. We will also send any additional notices or obtain consent
      required by applicable law. Because a credit is tied to Anthropic's list prices, if
      Anthropic changes those prices, a credit buys more or less usage from then on; we'll post the change on the
      <a href="/pricing">Pricing</a> page.</p>

      <h2 class="mono">11. Acceptable use</h2>
      <p>Don't use the Service to break the law or anyone's rights; to access accounts, keys or data that aren't yours;
      to probe, attack, overload or get around the security or rate limits of the Service; or to resell access to it.</p>
      <p>If we offer the Stackon Plan, we will provide its Claude access under Anthropic's
      <a href="https://www.anthropic.com/legal/commercial-terms">Commercial Terms of Service</a>. On the Stackon Plan,
      you must also follow Anthropic's <a href="${aup}">Usage Policy</a>. Don't get around the
      plan's limits, let other people use your plan, or reach it from anything other than the Stackon apps. We may limit
      request sizes and how many requests run at once to keep the Service working for everyone.</p>
      <p>If we determine that you have misused the Service or violated these terms, including Anthropic's Usage
      Policy for Stackon Plan use, we may suspend access immediately and terminate your account and plan. On
      termination for misuse, remaining credits are forfeited and the current billing-period payment is
      nonrefundable, except where required by law and subject to the billing-error and refund protections in section 9.
      We will stop future renewals when we terminate the plan.</p>

      <h2 class="mono">12. Your content and AI output</h2>
      <p>You retain your rights in the prompts, code, files and other material you submit. You must have the rights
      and permissions needed to submit that material and allow us and our service providers to process it to provide
      the Service. You authorize that processing only for providing, maintaining and securing the Service and complying
      with law, as described in the Privacy Policy. This does not grant us permission to train models on your content.</p>
      <p>As between you and us, to the extent permitted by law, you own the output generated for you through the
      Stackon Plan. We assign to you any rights we may have in that output. This does not transfer third-party rights
      or guarantee that output is unique, copyrightable or free of others' rights. Other users may receive similar
      output. When you use a separate model provider with your own account, its terms govern that provider's output.</p>
      <!-- Required by Anthropic's Commercial Terms, section D.3. -->
      <p>Output from AI models, including Claude on the Stackon Plan, can be wrong, incomplete, insecure or misleading.
      Check it before you rely on it, and review and test code before you run, commit or ship it. You're responsible for
      how you use the output.</p>

      <h2 class="mono">13. Ending your use</h2>
      <p>You can delete your account at any time from the Console account page or in Stackon Mobile. We may suspend or
      close accounts that break these terms or put the Service or other users at risk. Sections 9 and 11 explain what
      happens to a plan in those cases.</p>

      <h2 class="mono">14. Disclaimers</h2>
      <p>THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE", WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED,
      INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT. We don't promise
      that the Service will be uninterrupted or error-free.</p>

      <h2 class="mono">15. Limitation of liability</h2>
      <p>TO THE EXTENT THE LAW ALLOWS, WE WON'T BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE
      DAMAGES, OR FOR LOST PROFITS, DATA OR PROVIDER CHARGES, ARISING FROM YOUR USE OF THE SERVICE. OUR TOTAL LIABILITY
      FOR ANY CLAIM ABOUT THE SERVICE IS LIMITED TO THE GREATER OF US $50 OR THE AMOUNT YOU PAID US FOR THE STACKON PLAN
      IN THE 12 MONTHS BEFORE THE CLAIM, INCLUDING AMOUNTS PAID THROUGH STRIPE OR LINK. These exclusions and limits do not
      apply to liability that cannot lawfully be excluded or limited. Some places don't allow these limits, so they may
      not all apply to you.</p>

      <h2 class="mono">16. Governing law</h2>
      <p>These terms are governed by the laws of the State of Missouri, USA, without regard to its conflict-of-law rules.
      Disputes will be heard in the state or federal courts located in Missouri, unless the law where you live requires
      otherwise.</p>

      <h2 class="mono">17. Changes</h2>
      <p>We may update these terms. We'll post the new version here with a new effective date, and for material changes
      we'll also tell you in the Console or by email before they apply and obtain any consent required by law.
      Where legally permitted, continuing to use the Service after an update takes effect means you accept it.
      Price changes follow section 10.</p>

      <h2 class="mono">18. Contact</h2>
      <p><a href="mailto:${contact}">${contact}</a></p>
    </section>`,
  },

  // Published policy with conditional paid-plan disclosures.
  privacy: {
    title: "Privacy Policy",
    description: "What Stackon Console, the Stackon Plan and stackon.ai collect, why, and your choices.",
    main: `${hero("Privacy Policy", `How Stackon Console, the Stackon Plan, the Stackon Mobile app and stackon.ai handle your
      information. Updated ${privacyEffective}.`)}
    ${transition("privacy")}
    ${policyVersion("privacy")}
    ${planAvailability}

    <section class="block prose" aria-labelledby="privacy-h">
      <h2 id="privacy-h" class="mono">Who we are</h2>
      <p>Stackon Console, the Stackon Plan, Stackon Mobile and stackon.ai are operated by ${operator}. Contact: <a href="mailto:${contact}">${contact}</a>.</p>

      <h2 class="mono">The short version</h2>
      <ul>
        <li>With your own provider keys or local models, model requests go from your computer to the provider or model
        you choose, without passing through Stackon's model gateway. Information you send us separately, such as a
        support email or bug report, is handled as described below.</li>
        <li>With the optional Stackon Plan, model requests and replies pass through our server to Anthropic and back.
        Our gateway does not persist their content; it keeps account-linked usage metadata. Anthropic's commercial
        terms prohibit training on this API content; its retention is explained below.</li>
        <li>If you buy a plan, Stripe takes your payment, through its Managed Payments service (shown as Link on your
        statement). We never see your full card number.</li>
        <li>Stackon Mobile connects to Stackon on your computers, using your local network or configured remote route.
        If a computer uses the Stackon Plan, its
        model requests pass through our server as described above. Notification content passes through our relay
        end-to-end encrypted, so we can't read that content.</li>
        <li>If you use Stackon Console, we store account and device information, plus encrypted provider API keys.</li>
        <li>We don't sell your personal information or use it for targeted advertising. We use cookieless website
        analytics and aggregate operational statistics, as explained below.</li>
      </ul>

      <h2 class="mono">What Stackon Console stores</h2>
      <ul>
        <li><strong>Account:</strong> your email address, name and account identifiers from GitHub or Microsoft, or
        from Apple your email address and Apple's account identifier only, whichever you choose to sign in with, and
        when your account was created. With Sign in with Apple you can hide your email; we then get an address at
        Apple's private relay instead.</li>
        <li><strong>Provider API keys you save:</strong> encrypted with AES-256-GCM using a separate key for each secret;
        those keys are protected using Google Cloud Key Management Service. We show only the
        last 4 characters back to you, and decrypt a key only to send it to a device you signed in.</li>
        <li><strong>Devices you sign in:</strong> the computer's name, operating system, Stackon version, and when it
        was connected, last used or revoked. Secret device codes and access tokens are stored as one-way hashes.
        The short approval code you enter is stored temporarily so we can match your sign-in request. While
        Stackon runs, the computer checks in about every 15 minutes; we keep when it last did and its last reported
        remote HTTPS address, so your phone can find it. We clear that address when the computer successfully reports
        that remote access is off. Home-network addresses are
        never sent to us.</li>
        <li><strong>Security data:</strong> rate-limit identifiers (including hashed IP addresses, account identifiers
        and hashed push-token identifiers) and counters, and operational
        logs kept by our hosting and infrastructure providers (such as IP address, browser, request path and time).
        Old rate-limit entries become eligible for cleanup after a day; cleanup is probabilistically triggered by
        later requests, so entries can remain longer, including when there is no traffic.</li>
        <li><strong>Correspondence:</strong> messages and attachments you send to our support, billing, privacy or other
        company email addresses, and our replies. Please avoid sending credentials or unnecessary sensitive content.</li>
      </ul>

      <h2 id="plan" class="mono">The Stackon Plan</h2>
      <p>This applies only if you buy the optional Stackon Plan.</p>
      <ul>
        <li><strong>Your prompts and code:</strong> when you use Thinking Medium or High, and for the small background
        requests the Stackon app makes (such as writing session titles), the app sends the request (your prompt, the code
        and files it includes, and tool results) to our server. The server passes it to Anthropic and streams the reply
        back to you. The gateway's application code does not write prompt or response content to its database or
        application logs.</li>
        <li><strong>Usage records:</strong> for requests with metered usage we keep your account and device, the thinking level, the
        model, token counts, cost in credits, which credits paid for it, Anthropic's message ID, request outcome,
        pricing version and time. These records do not contain the prompt or response text, but remain linked to
        your account.</li>
        <li><strong>Plan and billing records:</strong> your plan, its status and dates, your credits and when they
        expire, the customer and subscription IDs Stripe gives us, payment and event references and payment status,
        your confirmations of age and US eligibility, and the country and reason recorded when we reject a purchase.
        Stripe also processes billing information under its own policies.</li>
        <li><strong>Anthropic</strong> runs the Claude models for plan requests. It processes them for us as our service
        provider under its commercial terms, which prohibit training on API content. Its published standard API
        policy provides for deletion of inputs and outputs within 30 days, with exceptions for certain features,
        separate agreements, safety or Usage Policy enforcement, and legal requirements. Content flagged for Usage
        Policy violations may be kept for up to 2 years and associated safety classification scores for up to 7 years.
        Some models have additional retention requirements. See
        <a href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data">Anthropic's
        commercial data-retention policy</a>.
        As Anthropic's account-level metadata identifier, we send a one-way hash of your account ID rather than your
        name or email, to help detect abuse. Request content may contain personal information you include.</li>
        <li><strong>Payments:</strong> Stripe, through its Managed Payments service (shown as Link on your statement),
        is the merchant of record for plan purchases. Stripe collects your payment details, billing address, email and
        tax information under its own privacy policies (<a href="https://stripe.com/privacy">Stripe</a>,
        <a href="https://link.com/privacy">Link</a>). We don't receive your full card number.</li>
      </ul>

      <h2 class="mono">Stackon Mobile</h2>
      <ul>
        <li><strong>Your sessions:</strong> the app talks to Stackon on the computers you pair it with, over
        your home network or your computer's remote address. Prompts, code, files and replies go between your phone and
        your computer, and from your computer to your model provider. The phone never sends them to us; if your computer
        uses the Stackon Plan, its requests pass through our server as described above.</li>
        <li><strong>Stored on your phone:</strong> the computers you paired (names and addresses), their access tokens
        (in the iOS Keychain), and your settings. Device backups may also contain app data depending on your iOS
        settings.</li>
        <li><strong>Notifications:</strong> if you allow them, the app gives your computer a callback address at our
        push relay. That address contains your phone's Apple push token, encrypted so only the relay can read it, and
        your computer never sees the token itself. Your computer encrypts each notification for your phone; the relay and
        Apple pass the encrypted content along. The relay processes routing information, including the push token,
        and stores rate-limit identifiers and counters in our database; its application does not persist notification content.
        Hosting providers may retain operational logs.</li>
        <li><strong>Pairing through Console:</strong> when you pair from the app without a QR code, we pass your
        phone's name (as set in iOS) and a one-time public key to your computer so you can approve it there. The answer
        is encrypted for your phone. Approval requests expire after 2 minutes. A successfully collected answer is
        deleted when read. Other pairing records become eligible for cleanup one hour after expiry; cleanup runs when
        later pairing requests trigger it, so expired records can remain longer.</li>
        <li><strong>Remote connections:</strong> Stackon's built-in remote-access option uses OpenTunnel to carry
        connection traffic under that service's terms. Other remote connection methods use the services you configure.</li>
        <li><strong>Signing in to Console from the app</strong> uses the same account described above; the app keeps
        the sign-in in the iOS Keychain.</li>
        <li>The app contains no analytics, advertising or tracking. If you choose to share crash data with developers
        in iOS settings, Apple may pass crash reports to us.</li>
      </ul>

      <h2 class="mono">How we use it</h2>
      <p>To provide the Service (sign-in, storing and syncing your keys, listing your devices and helping your phone
      reach and pair with them, delivering notifications), to run the Stackon Plan (passing requests to Anthropic,
      counting usage, applying credits, billing and tax), to keep it secure and prevent abuse, and to contact you about
      your account, your plan or changes to these policies. We also compile aggregate account, device, key-provider
      and plan statistics to operate the business. We don't send marketing.</p>

      <h2 class="mono">Cookies, local storage and analytics</h2>
      <p>Stackon Console uses cookies needed to keep you signed in and to finish signing in. The website stores your
      light or dark theme preference in your browser's local storage. Stripe's checkout and billing pages, which open on Stripe's own site when you pay for
      a plan or update your payment details, use Stripe's cookies under Stripe's policy.</p>
      <p>stackon.ai counts visits with Cloudflare Web Analytics, which doesn't use cookies or other storage in your
      browser. We use it only for overall numbers, such as page views, the sites visitors come from, and how fast
      pages load.</p>

      <h2 class="mono">Who processes it</h2>
      <p>These organizations process information in connection with the Service. Some act on our behalf; others,
      including sign-in and payment providers, also process information for their own purposes under their policies:</p>
      <ul>
        <li>Supabase: database and sign-in (United States).</li>
        <li>Vercel: hosting for stackon.ai and the Console.</li>
        <li>Google Cloud: encryption keys for your provider API keys (United States).</li>
        <li>Apple, GitHub and Microsoft: sign-in providers. Loading the Apple sign-in component on our login page also
        sends a request to Apple before you choose a sign-in method.</li>
        <li>Apple Push Notification service: delivers Stackon Mobile's encrypted notifications.</li>
        <li>Google Fonts: web fonts for stackon.ai, which may be delivered through Cloudflare.</li>
        <li>Google Workspace: company email, including support, billing and privacy correspondence.</li>
        <li>Cloudflare: website delivery, related security and font delivery, and visit counts for stackon.ai.</li>
        <li>GitHub: source-code hosting, release downloads, update information and public issues or discussions. Avoid
        posting private information in public issues.</li>
        <li>Anthropic: runs the Claude models for Stackon Plan requests, as our service provider. It doesn't train on
        them.</li>
        <li>Stripe, through its Managed Payments service (shown as Link on your statement): payments, tax and merchant of
        record for Stackon Plan purchases. Stripe and Link also process information for their own payment, fraud,
        compliance and recordkeeping purposes under their privacy policies.</li>
      </ul>
      <p>We share information otherwise only if the law requires it, to protect the Service or its users, or as part of
      a transfer of the Service, in which case this policy continues to apply.</p>

      <h2 class="mono">How long we keep it</h2>
      <p>Your account and saved keys are kept until deleted. Removing a key deletes the Console's active copy.
      Revoking a device disables its Console access but keeps a record that it was revoked. A remote address is
      replaced when a new one is reported and cleared when the computer reports that remote access is off.</p>
      <p>Successful account deletion immediately removes your account and its associated key, device and plan
      records, including unused credits, from the active service.
      Separately retained Stackon Plan records follow the retention rules below; rate-limit records follow their
      cleanup rules. For Apple-linked accounts,
      we attempt to revoke Apple authorization as part of the deletion flow. Account deletion does not erase provider
      backups, operational logs, correspondence, or records held independently by Stripe or other providers.
      Copies in backups are removed according to the providers' retention schedules.</p>
      <p>Removing a saved key can remove the Console-synced copy from a connected computer on its next successful
      sync. Revoking a device or deleting your account does not reliably erase copies already on devices or revoke
      the key with its model provider. Remove local copies and rotate the key with that provider if needed.
      Existing phone-to-computer pairings must be removed separately.</p>
      <p>For the Stackon Plan, we retain subscription, credit, usage and billing records for one year after your
      subscription ends. Consent evidence and notice records are retained separately for the same one-year period.
      These records then become eligible for scheduled cleanup; cleanup depends on the scheduled job running.
      This retention period applies only to Stackon Plan records, not to your free Console account, saved keys or
      devices. Your free account remains unless you delete it or we terminate it. Successful account deletion
      removes its active-service records immediately as described above; separately retained Plan records, including
      consent and notice records, follow the one-year period after the subscription ends and do not keep a deleted
      Console account active. For abandoned Stripe Checkout attempts that do not result in a subscription, we
      do not automatically delete the associated purchase confirmations and Checkout records. We retain them
      as long as needed for purchase reconciliation, fraud prevention, billing support and applicable legal
      obligations; no fixed automatic deletion period applies. Stripe retains its own Checkout records under
      its policies.
      We also keep aggregate business totals and separately held billing or support correspondence. Stripe retains
      its own payment records under its policies.</p>
      <p>Records required for legal, tax or dispute obligations are retained separately for the periods required by
      applicable law. Separately held correspondence is kept as needed to handle your request and related obligations. Retention depends on the
      record's purpose, applicable requirements and any unresolved dispute; it is not a promise to retain your
      prompts, code or saved provider keys.</p>
      <p>If Console itself is discontinued, we will give all affected users at least 30 days' notice to remove their
      saved keys before we remove Console account data and keys from the active service. Separately retained records
      and provider backups follow the rules above. Ending the paid plan alone does not delete free Console accounts
      or saved keys.</p>

      <h2 class="mono">Your choices and rights</h2>
      <p>You can delete saved keys and your account, and revoke devices, in the Console. You can also delete your
      account in Stackon Mobile. To cancel your plan, use Manage billing; if online cancellation is unavailable,
      contact <a href="mailto:${billingContact}">${billingContact}</a>. You can turn notifications off in iOS
      settings, and remove a paired computer from the app at any time. You can also email
      <a href="mailto:${contact}">${contact}</a> to ask for a copy of your information, a correction, or deletion.
      Depending on where you live (for example the EU, the UK or California), you may have further rights, including to
      object or complain to a data protection authority. We may need to verify your identity before acting on a
      request. We will respond within the period required by applicable law and explain any permitted extension.</p>

      <h2 class="mono">Where it's processed</h2>
      <p>We operate from the United States and use infrastructure there. Our providers may also process information
      in other countries. Stackon Plan inference is not restricted to US-only processing. If you use the Service from
      elsewhere, your information may be transferred to the United States and other countries where our providers
      operate. Contact <a href="mailto:${contact}">${contact}</a> for questions about processing locations or
      safeguards applicable to your information.</p>

      <h2 class="mono">Children</h2>
      <p>The Service isn't for anyone under 16, and we don't knowingly collect their information. The Stackon Plan is
      only for people 18 and older.</p>

      <h2 class="mono">Security</h2>
      <p>Saved provider keys are encrypted at rest using Google Cloud Key Management Service, and the Console backend
      handles authorized retrieval. No system is perfectly secure, so if you suspect a problem, revoke the device,
      rotate the key with your provider, and tell us.</p>

      <h2 class="mono">Changes</h2>
      <p>We'll post updates here with a new effective date, and tell you in the Console or by email before material
      changes apply.</p>
    </section>`,
  },

  // Conditional paid-plan cancellation and refund policy.
  refunds: {
    title: "Refunds and cancellation",
    description: "How to cancel the Stackon Plan, what happens to your credits, and refunds.",
    main: `${hero("Refunds and cancellation", `How cancelling and refunds work for the optional Stackon Plan. The
      <a href="/terms#plan">Terms of Service</a> have the full rules. Effective ${refundsEffective}.`)}
    ${policyVersion("refunds")}
    ${planAvailability}

    <section class="block prose" aria-labelledby="cancel-h">
      <h2 id="cancel-h" class="mono">Cancelling</h2>
      <ul>
        <li>You may cancel automatic renewal at any time. Open the Plan page in <a href="/console/plan">Console</a>
        and choose Manage billing for online cancellation. You do not need to delete your account. If you cannot
        cancel online, including while a payment is overdue, email <a href="mailto:${billingContact}">${billingContact}</a>
        for help.</li>
        <li>An unpaid invoice does not prevent cancellation of future renewals. Cancelling renewal does not by itself
        settle or erase an already-issued invoice. Contact <a href="mailto:${billingContact}">${billingContact}</a> if
        you dispute a charge or believe an invoice was issued in error.</li>
        <li>Cancelling stops the next renewal. Your plan keeps working until the end of the billing period you already
        paid for.</li>
        <li>When the plan ends, every credit you have left is lost, including carried-over credits and top-ups,
        subject to any redemption, refund or other rights required by law. If your Console account has not been
        deleted or terminated, it remains a free account. Ending the plan alone does not stop your own provider keys,
        local models or other free features.</li>
        <li>We retain Stackon Plan subscription, credit, usage and billing records, including separately retained
        consent and notice records, for one year after your subscription ends. They then become eligible for
        scheduled cleanup. This retention period does not affect your free Console account, saved keys or devices.
        Lost credits do not come back. See the <a href="/privacy">Privacy Policy</a> for other records and retention rules.</li>
        <li>Successful account deletion immediately removes your Console account and its associated key, device and
        plan records, including remaining credits, from the active service. Any linked subscription is cancelled
        first; if cancellation fails, deletion does not complete and you can contact
        <a href="mailto:${contact}">${contact}</a> for help. We will handle a deletion request within applicable legal
        requirements if self-service deletion fails. Separately retained
        records are described in the Privacy Policy. Deletion does not automatically issue a refund or waive any
        refund, redemption or other right required by law.</li>
        <li>Upgrades and downgrades are made on the same <a href="/console/plan">Plan page</a>. Downgrades take effect at
        your next renewal, with no refund or credit change for the current billing period.</li>
      </ul>

      <h2 class="mono">Refunds</h2>
      <ul>
        <li>Except where required by law, for billing errors, for purchases we reject, or under an express refund
        commitment we make, subscription payments (including renewals), upgrades and top-ups are generally
        nonrefundable.</li>
        <li>We do not offer discretionary refunds for used, unused or expired credits, partial billing periods, or
        cancelling or deleting an account. This policy does not limit rights concerning unauthorized charges, disputed
        payments, or services we fail to provide.</li>
        <li>Plan payments are sold and processed by Stripe, through its Managed Payments service (shown as Link on
        your statement, for example "Sold through Link" or "LINK.COM*"), which is the merchant of record.</li>
        <li>To report a billing error or ask us to review a refund request, email
        <a href="mailto:${billingContact}">${billingContact}</a> with your account email, the purchase date, receipt or
        order reference, and the reason. Do not send your full card number or provider API keys. You may also use the
        support options provided on your Link receipt. We will coordinate with Stripe or Link where needed; you do not
        have to resolve which company handles the payment before contacting us.</li>
        <li>Nothing here limits rights you have under the law where you live.</li>
      </ul>

      <h2 class="mono">Purchases we cancel and refund</h2>
      <p>For the rejected purchases below, we cancel the purchase, submit a full refund including applicable tax
      without you having to ask, and add no credits to your account. The Plan page in
      <a href="/console/plan">Console</a> shows the reason. A submitted refund may still be pending with the payment
      provider or your financial institution. These rejection cases are:</p>
      <ul>
        <li>the billing address is outside the United States (the Stackon Plan is for people in the United
        States);</li>
        <li>a second subscription is paid for an account that already has a plan;</li>
        <li>an upgrade is paid after the plan it upgrades from has already changed or ended.</li>
      </ul>
      <p>Refund timing depends on the payment method and financial institution. Contact
      <a href="mailto:${billingContact}">${billingContact}</a> if a refund has not arrived.</p>

      <h2 class="mono">Contact</h2>
      <p>Billing and refund questions: <a href="mailto:${billingContact}">${billingContact}</a></p>
    </section>`,
  },
}

for (const [route, page] of Object.entries(pages)) writePage({ route, ...page })
console.log(`wrote ${Object.keys(pages).length} pages and a sitemap of ${writeSitemap()} URLs`)
