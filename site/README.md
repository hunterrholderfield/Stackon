# stackon.ai

A static landing page for Stackon: `index.html`, `styles.css`, `main.js`, `favicon.svg`, `favicon.ico` and `assets/`. There is no build step; the only external request is Google Fonts (Geist, Geist Mono and Hanken Grotesk, the Stackon brand fonts).

## Preview locally

    python -m http.server 8765 --bind 127.0.0.1    # then open http://127.0.0.1:8765

## Before launch

- Set the GitHub, contributing and community URLs in the `LINKS` block at the top of `main.js`.
- The site links to pages that don't exist yet: `/docs`, `/download`, `/pricing`, `/console`, `/desktop`, `/terminal`, `/mobile`, `/sdk`, `/changelog`, `/press`, `/brand`, `/legal`, `/enterprise` and `https://status.stackon.ai`.
- The Terminal "Install" button copies `curl -fsSL https://stackon.ai/install | bash`. Serve a real install script at that path, or change the command.
- The provider and service names (Anthropic, GitHub, …) are plain text. Check that each one is actually supported.

## Deploy

Upload the folder to any static host (Cloudflare Pages, Netlify, Vercel or S3+CloudFront) and point `stackon.ai` at it.
