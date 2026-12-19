#!/usr/bin/env node
// Writes the site's hand-written pages (mobile "coming soon", download, pricing, changelog, brand, legal, terms,
// privacy) inside the home page's shell. /console is not here: vercel.json rewrites it to the Console app.
// Re-run after editing index.html's header, nav or footer:   node site/tools/make-pages.mjs
// Docs pages come from build-docs.mjs, and /models from make-models.mjs.
import { writePage, writeSitemap } from "./shell.mjs"

const repo = "https://github.com/hunterrholderfield/Stackon"
// Terms and Privacy Policy: operator, contact and effective dates. Change a page's date whenever its text changes.
const operator = "ANOMALIZING LLC, a Missouri limited liability company"
const contact = "privacy@stackon.ai"
const termsEffective = "December 18, 2026"
const privacyEffective = "December 18, 2026"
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
    description: "Stackon is free and open source. Bring your own model provider; you pay it directly.",
    bodyClass: "pricing",
    head: '<link rel="stylesheet" href="/pricing.css" />',
    // The page is laid out as an itemised bill whose total is $0: what Stackon charges for each part, and the one
    // line that is paid to someone else (the model provider).
    main: `    <header class="pr-hero">
      <p class="pr-eyebrow">Pricing / one plan</p>
      <h1><span class="pr-zero">$0</span><span class="pr-title">Stackon is free.</span></h1>
      <p class="pr-lede">Stackon is free and open source under the MIT license. You don't need an account, a subscription or a usage plan to use it.</p>
    </header>

    <section class="pr-bill" aria-labelledby="plan-h">
      <div class="pr-bill-head">
        <h2 id="plan-h">What you pay</h2>
        <p>Paid to Stackon</p>
      </div>
      <ol>
        <li>
          <span class="pr-n" aria-hidden="true">01</span>
          <div>
            <h3>Stackon</h3>
            <p>The desktop app, terminal app, web UI and HTTP API. Every feature, for individuals and teams, commercial use included.</p>
            <a href="/download">Download</a>
          </div>
          <p class="pr-amount">$0</p>
        </li>
        <li>
          <span class="pr-n" aria-hidden="true">02</span>
          <div>
            <h3>Your models</h3>
            <p>Connect Anthropic, OpenAI, Google, OpenRouter and many more with your own key or subscription. You pay the provider directly, at their prices.</p>
            <a href="/docs/providers">Providers</a> <a href="/models">Model prices</a>
          </div>
          <p class="pr-amount">$0 <small>The provider bills you</small></p>
        </li>
        <li>
          <span class="pr-n" aria-hidden="true">03</span>
          <div>
            <h3>Local models</h3>
            <p>Run models on your own hardware with Ollama, LM Studio or any OpenAI-compatible server. No per-token cost at all.</p>
            <a href="/docs/models">Models</a>
          </div>
          <p class="pr-amount">$0</p>
        </li>
        <li>
          <span class="pr-n" aria-hidden="true">04</span>
          <div>
            <h3>Stackon Console</h3>
            <p>Sign in, save your own provider keys once, and every Stackon you sign in to uses them.</p>
            <a href="/console">Console</a>
          </div>
          <p class="pr-amount">$0</p>
        </li>
      </ol>
      <p class="pr-total"><span>Total paid to Stackon</span><strong>$0</strong></p>
    </section>

    <section class="pr-faq" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
      <dl>
        <dt>Does Stackon see my prompts or code?</dt>
        <dd>No. The desktop, terminal and web apps run on your machine and send requests straight to the provider you choose,
        with no Stackon server in between. Stackon Console only stores your provider keys (encrypted) and the devices you
        sign in; see the <a href="/privacy">Privacy Policy</a>.</dd>
        <dt>Can I try Stackon without an API key?</dt>
        <dd>Yes. Start with a free model from OpenCode Zen without signing in, or run a model on your own computer.
        If you already have an OpenCode Go subscription, you can <a href="/docs/providers#go">connect it to Stackon</a>.
        Anomaly Innovations operates both hosted services and handles their pricing and billing.</dd>
        <dt>What about Stackon Console and Stackon Mobile?</dt>
        <dd><a href="/console">Console</a> is free: sign in with GitHub or Microsoft, save your own provider keys once, and
        every Stackon you sign in to uses them. You pay the providers directly. <a href="/mobile">Mobile</a>, a native iOS
        app, is in development. The open source Stackon app stays free.</dd>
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

      <h2 class="mono">Stackon Console and Stackon Mobile</h2>
      <p>Stackon Console, the hosted account at <a href="/console">stackon.ai/console</a>, and its use from the Stackon
      Mobile iPhone app are covered by the <a href="/terms">Terms of Service</a> and the
      <a href="/privacy">Privacy Policy</a>. Stackon Mobile itself is licensed under Apple's standard end user license
      agreement. Help: <a href="/support">Support</a>.</p>

      <h2 class="mono">Privacy</h2>
      <p>Stackon runs on your computer. It sends your prompts and the code context you share to the model provider you
      choose, under that provider's terms. If you sign in to Stackon Console, it also fetches your saved provider keys
      from the Console; prompts and code never go there. The update check asks stackon.ai for the latest version
      number, which is served from GitHub. The <a href="/privacy">Privacy Policy</a> has the details.</p>

      <h2 class="mono">Contact</h2>
      <p>Privacy requests and legal notices: <a href="mailto:${contact}">${contact}</a>. Bugs and questions: open an
      issue or discussion on <a data-link="github" href="#">GitHub</a>.</p>
    </section>`,
  },

  terms: {
    title: "Terms of Service",
    description: "The terms for using Stackon Console and Stackon Mobile.",
    main: `${hero("Terms of Service", `These terms cover Stackon Console and its use from the Stackon Mobile app. Effective
      ${termsEffective}.`)}

    <section class="block prose" aria-labelledby="terms-h">
      <h2 id="terms-h" class="mono">1. Who you're agreeing with</h2>
      <p>Stackon Console (the "Service"), at stackon.ai/console, is operated by ${operator} ("we", "us"). By creating an
      account or using the Service, you agree to these terms. If you don't agree, don't use the Service.</p>

      <h2 class="mono">2. The Service and the Stackon apps</h2>
      <p>The Service lets you sign in, store your own model provider API keys, and connect your Stackon installs so they
      can use those keys. The Stackon desktop, terminal and web apps are open source under the
      <a href="${repo}/blob/main/LICENSE">MIT License</a>; these terms don't limit your rights under that license.</p>
      <p>Stackon Mobile, the iPhone app, is free and is licensed to you under Apple's
      <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Standard Licensed Application End User
      License Agreement</a>. These terms apply when you use the Service through it, including its push notification
      relay and pairing through the Console.</p>
      <p>The Service is new. We may change, add or remove features, and we may stop offering the Service with reasonable
      notice where practical.</p>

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
      </ul>

      <h2 class="mono">5. Acceptable use</h2>
      <p>Don't use the Service to break the law or anyone's rights; to access accounts, keys or data that aren't yours;
      to probe, attack, overload or get around the security or rate limits of the Service; or to resell access to it.</p>

      <h2 class="mono">6. Price</h2>
      <p>Stackon Console accounts are free. If we ever offer paid features, we'll say so in advance, and you'll choose
      whether to use them. Nothing you use for free today will start charging you without your agreement.</p>

      <h2 class="mono">7. Ending your use</h2>
      <p>You can delete your account at any time from the Console account page or in Stackon Mobile. We may suspend or close accounts that
      break these terms or put the Service or other users at risk.</p>

      <h2 class="mono">8. Disclaimers</h2>
      <p>THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE", WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED,
      INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NON-INFRINGEMENT. We don't promise
      that the Service will be uninterrupted or error-free.</p>

      <h2 class="mono">9. Limitation of liability</h2>
      <p>TO THE EXTENT THE LAW ALLOWS, WE WON'T BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE
      DAMAGES, OR FOR LOST PROFITS, DATA OR PROVIDER CHARGES, ARISING FROM YOUR USE OF THE SERVICE. OUR TOTAL LIABILITY
      FOR ANY CLAIM ABOUT THE SERVICE IS LIMITED TO US $50. Some places don't allow these limits, so they may not all
      apply to you.</p>

      <h2 class="mono">10. Governing law</h2>
      <p>These terms are governed by the laws of the State of Missouri, USA, without regard to its conflict-of-law rules.
      Disputes will be heard in the state or federal courts located in Missouri, unless the law where you live requires
      otherwise.</p>

      <h2 class="mono">11. Changes</h2>
      <p>We may update these terms. We'll post the new version here with a new effective date, and for material changes
      we'll also tell you in the Console or by email before they apply. Continuing to use the Service after that means
      you accept the update.</p>

      <h2 class="mono">12. Contact</h2>
      <p><a href="mailto:${contact}">${contact}</a></p>
    </section>`,
  },

  privacy: {
    title: "Privacy Policy",
    description: "What Stackon Console and stackon.ai collect, why, and your choices.",
    main: `${hero("Privacy Policy", `How Stackon Console, the Stackon Mobile app and stackon.ai handle your information. Effective
      ${privacyEffective}.`)}

    <section class="block prose" aria-labelledby="privacy-h">
      <h2 id="privacy-h" class="mono">Who we are</h2>
      <p>Stackon Console, Stackon Mobile and stackon.ai are operated by ${operator}. Contact: <a href="mailto:${contact}">${contact}</a>.</p>

      <h2 class="mono">The short version</h2>
      <ul>
        <li>Your prompts, code and model responses never reach us. Stackon sends them from your computer straight to
        the model provider you choose.</li>
        <li>Stackon Mobile connects straight to Stackon on your own computers. Your sessions don't pass through us;
        notifications pass through our relay end-to-end encrypted, so we can't read them.</li>
        <li>If you use Stackon Console, we store your account, your devices, and your provider API keys, encrypted.</li>
        <li>We don't sell your information, show ads, track you, or use cookies for analytics or advertising.</li>
      </ul>

      <h2 class="mono">What Stackon Console stores</h2>
      <ul>
        <li><strong>Account:</strong> your email address, name and account identifiers from GitHub or Microsoft, or
        from Apple your email address and Apple's account identifier only, whichever you choose to sign in with, and
        when your account was created. With Sign in with Apple you can hide your email; we then get an address at
        Apple's private relay instead.</li>
        <li><strong>Provider API keys you save:</strong> encrypted with AES-256-GCM using a separate key for each secret;
        those keys are protected by a hardware security module in Google Cloud Key Management Service. We show only the
        last 4 characters back to you, and decrypt a key only to send it to a device you signed in.</li>
        <li><strong>Devices you sign in:</strong> the computer's name, operating system, Stackon version, and when it
        was connected, last used or revoked. Device sign-in codes and tokens are stored only as one-way hashes. While
        Stackon runs, the computer checks in about every 15 minutes; we keep when it last did and, only while you have
        remote access turned on, its remote (https) address, so your phone can find it. Home-network addresses are
        never sent to us.</li>
        <li><strong>Security data:</strong> hashed IP addresses used for rate limiting, kept for up to a day; and the
        request logs our hosting providers keep (such as IP address, browser and time).</li>
      </ul>

      <h2 class="mono">Stackon Mobile</h2>
      <ul>
        <li><strong>Your sessions:</strong> the app talks directly to Stackon on the computers you pair it with, over
        your home network or your computer's remote address. Prompts, code, files and replies go between your phone and
        your computer, and from your computer to your model provider. They never reach us.</li>
        <li><strong>On your phone only:</strong> the computers you paired (names and addresses), their access tokens
        (in the iOS Keychain), and your settings.</li>
        <li><strong>Notifications:</strong> if you allow them, the app gives your computer a callback address at our
        push relay. That address contains your phone's Apple push token, encrypted so only the relay can read it, and
        your computer never sees the token itself. Your computer encrypts each notification for your phone; the relay and
        Apple only pass the encrypted message along. The relay stores nothing.</li>
        <li><strong>Pairing through Console:</strong> when you pair from the app without a QR code, we pass your
        phone's name (as set in iOS) and a one-time public key to your computer so you can approve it there. The answer
        is encrypted for your phone. The request expires after 2 minutes and is deleted when your phone reads it, or
        within about an hour otherwise.</li>
        <li><strong>Signing in to Console from the app</strong> uses the same account described above; the app keeps
        the sign-in in the iOS Keychain.</li>
        <li>The app contains no analytics, advertising or tracking. If you choose to share crash data with developers
        in iOS settings, Apple may pass crash reports to us.</li>
      </ul>

      <h2 class="mono">How we use it</h2>
      <p>To provide the Service (sign-in, storing and syncing your keys, listing your devices and helping your phone
      reach and pair with them, delivering notifications), to keep it secure and
      prevent abuse, and to contact you about your account or changes to these policies. We don't send marketing.</p>

      <h2 class="mono">Cookies</h2>
      <p>Stackon Console uses only the cookies needed to keep you signed in and to finish signing in. The rest of
      stackon.ai sets no cookies.</p>
      <p>stackon.ai counts visits with Cloudflare Web Analytics, which doesn't use cookies or other storage in your
      browser. We use it only for overall numbers, such as page views, the sites visitors come from, and how fast
      pages load.</p>

      <h2 class="mono">Who processes it</h2>
      <p>We use these service providers, each under its own terms and only to run the Service:</p>
      <ul>
        <li>Supabase: database and sign-in (United States).</li>
        <li>Vercel: hosting for stackon.ai and the Console.</li>
        <li>Google Cloud: encryption keys for your provider API keys (United States).</li>
        <li>Apple, GitHub and Microsoft: when you choose them to sign in.</li>
        <li>Apple Push Notification service: delivers Stackon Mobile's encrypted notifications.</li>
        <li>Google Fonts: web fonts for stackon.ai.</li>
        <li>Cloudflare: visit counts for stackon.ai.</li>
      </ul>
      <p>We share information otherwise only if the law requires it, to protect the Service or its users, or as part of
      a transfer of the Service, in which case this policy continues to apply.</p>

      <h2 class="mono">How long we keep it</h2>
      <p>Until you delete it. Removing a key or revoking a device takes effect immediately. A computer's remote address
      is replaced when it changes and cleared when you turn remote access off. Deleting your account (from the Console
      account page or in Stackon Mobile) deletes your account, keys and devices right away, and if you used Sign in with
      Apple, we also ask Apple to end Stackon's access to your Apple ID. Copies in our providers' backups are
      overwritten on their normal schedule. Keys already synced to your devices stay on those devices until you
      remove them there.</p>

      <h2 class="mono">Your choices and rights</h2>
      <p>You can see and delete your keys, devices and account yourself in the Console, and delete your account in
      Stackon Mobile. You can turn notifications off in iOS settings, and remove a paired computer from the app at any
      time. You can also email
      <a href="mailto:${contact}">${contact}</a> to ask for a copy of your information, a correction, or deletion.
      Depending on where you live (for example the EU, the UK or California), you may have further rights, including to
      object or complain to a data protection authority. We'll answer within 30 days.</p>

      <h2 class="mono">Where it's processed</h2>
      <p>In the United States. If you use the Service from elsewhere, your information is transferred there.</p>

      <h2 class="mono">Children</h2>
      <p>The Service isn't for anyone under 16, and we don't knowingly collect their information.</p>

      <h2 class="mono">Security</h2>
      <p>Keys are encrypted at rest with hardware-protected keys, access to them is limited to the Console's server, and
      every decryption is logged. No system is perfectly secure, so if you suspect a problem, revoke the device and
      rotate the key with your provider, and tell us.</p>

      <h2 class="mono">Changes</h2>
      <p>We'll post updates here with a new effective date, and tell you in the Console or by email before material
      changes apply.</p>
    </section>`,
  },
}

for (const [route, page] of Object.entries(pages)) writePage({ route, ...page })
console.log(`wrote ${Object.keys(pages).length} pages and a sitemap of ${writeSitemap()} URLs`)
