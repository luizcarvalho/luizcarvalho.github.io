# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Personal landing page for Luiz Carvalho (AI speaker/trainer in Brazil), in Portuguese (pt-BR), hosted on GitHub Pages at `luizcarvalho.com`. It is a **static site with no build step**: plain HTML, CSS, and vanilla JavaScript. There is no package.json, bundler, or test suite.

## Running locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works — there's nothing to compile or install. Two stdlib-only Python scripts replace the build step:

```bash
python3 scripts/sync_layout.py   # copies the repeated parts to every page (see "Repeated parts")
python3 scripts/check_site.py    # read-only check: JSON-LD, FAQ parity, links, dates, text rules
```

Run both, in this order, after any content change.

## Architecture

### Repeated parts

There is no templating, so the repeated parts live in one place and `scripts/sync_layout.py` copies them:

- **Header and footer**: edit them in `index.html`, between `<!-- topo -->` and `<!-- rodape -->` comments, then run the script. It also sets `aria-current` and turns `#contato` into `/#contato` on pages without the form. Never edit the header or footer of another page by hand.
- **Google Analytics**: the GA4 tag (`<!-- analytics -->` in the `<head>` of `index.html`, `G-R1CR4R1F75`) is copied to every indexable page, new ones included. `noindex` pages and the Tela Dividida policy don't load it. `privacidade.html` describes this, so change both together.
- **CSS/JS version**: change `?v=YYYYMMDD` on the `styles.css` link of `index.html` and run the script. Do this on every CSS or JS change, or returning visitors keep the old file.
- **Blog lists**: `blog/index.html` is the source of the post order. From it, the script writes the three latest posts on the home (`<!-- ultimos-posts -->`), the previous/next links of each post (`<!-- vizinhos -->`) and `blog/feed.xml`.
- **Post index**: the "Neste post" list (`<!-- indice -->`) comes from the `<h2>`s of the post.
- **Sitemap dates**: `<lastmod>` is copied from each page's `<meta name="last-modified">`. New URLs still have to be added by hand; the script warns when one is missing.

The **contact form** (`<section id="contato">`) is *not* synced, because the title, the hint and the preselected subject change per page. It exists in `index.html`, the three service pages, `about.html` and `calculadora/index.html`. A change to a field must be repeated in all six, in `assets/js/contato.js` and in `workers/contato/worker.js`.

### Pages

The top nav has seven items (Palestras, Treinamentos, Desenvolvimento, Blog, Vídeos, Sobre mim, Contratar) and is at capacity: below 960px it becomes the hamburger menu. New pages go in the footer or in the "Leitura complementar" hubs.

- `index.html` — the home is a **summary** landing page. Sections, in order: `#confianca`, `#servicos`, `#videos`, `#sobre`, `#palestrante`, `#casos`, `#faq`, `#contato`. It keeps only summaries, key facts and the main cases; the detail lives in the three service pages below. Smaller supporting blocks belong *inside* the closest existing section.
- Service pages — `palestras/`, `treinamentos/`, `desenvolvimento/` — hold the detail:
  - `palestras/`: the talk portfolio, ordered for persuasion — flagship stages first (`#destaques`: TEDx Praia da Graciosa and Campus Party Brasil 14), then ranked talks (`#temas`), agenda by date (`#agenda`), formato/etapas (`#formato`), palcos (`#eventos`), **all** recorded talks (`#videos`), FAQ. The headline count is "mais de 100 palestras".
  - `palestras/portfolio/`: standalone A4 print version of the same portfolio (own inline CSS, `noindex`, canonical to `/palestras/`, not in the sitemap). Keep it in sync with `palestras/index.html`.
  - `treinamentos/`: formatos (`#formatos`), conteúdo programático (`#conteudo`), the course hour-by-hour (`#curso`), público (`#publico`), cases, FAQ. The `Course` JSON-LD node lives here (the home only `mentions` its `@id`).
  - `desenvolvimento/`: frentes (`#servicos`), cases (DefGPT, chatbot 2018, Indústria 4.0, Droido), app cost answer (`#custo`) linking to `calculadora/`, FAQ.
  - Each carries `WebPage` + `Service` + `BreadcrumbList` + `FAQPage` JSON-LD, with the same FAQ parity rule as the home.
  - FAQs are split, not duplicated: the home keeps the general ones (what a training is, formats, cities, how to hire, cost); topic-specific questions go on the matching service page. Move both the `<dt>/<dd>` and the JSON-LD entry together.
- `about.html` — author/bio page ("Sobre Luiz Carvalho"): the E-E-A-T verification target that `index.html` links to. Credentials link to public evidence when it exists. (`about.md` is a leftover one-line stub, not published.)
- `privacidade.html` — privacy policy (LGPD). It describes exactly what the contact Worker stores and for how long; change both together.
- `teladividida/privacidade/` — privacy policy (PT and EN) of the Android app Tela Dividida, whose Google Play listing links to this URL: never move or remove it. Standalone page in the app's own brand, so it follows neither the `subpage` convention nor the shared header and footer. The scripts skip it (`IGNORED`), and its `<lastmod>` is edited by hand.
- `calculadora/` — app cost estimator. `calculadora.js` holds the model (rates × hours). The first question, the two tables and the FAQ are static in `index.html` and repeat its numbers: change both. The result fills the message of the contact form, unless the visitor already typed something.
- `mediakit/` — bios to copy, photos, essential logos and colors are static in the HTML. The full archive (`#todos`) is built by `mediakit.js` from `images.json`, which `scripts/build_mediakit.py` generates.
- `404.html` — GitHub Pages serves it at any unknown URL, so every path in it must start with `/`.
- `blog/` — the blog area: besides the service pages, the place where *new pages* (rather than new `index.html` sections) are the right answer.
  - `blog/index.html` is the hub: intro, topic filter and a list of `<article class="post-card">`, newest first. It is hand-maintained.
  - Each post is its own folder with an `index.html`: `blog/<slug>/index.html`, so the URL is `/blog/<slug>/`. Slugs are keyword-shaped and hyphenated (`prompt-auditoria-seguranca-app-ia`).
  - `blog/blog.css` extends `styles.css` with the card list, long-form article, callout, numbered-step, prompt-block and author-box styles. It defines no new colors — everything comes from the `:root` tokens.
  - A post carries `BlogPosting` + `WebPage` (holding `breadcrumb` and `speakable`) + `BreadcrumbList` + `FAQPage` JSON-LD, and its `BlogPosting` must also be listed in `blogPost` on `blog/index.html`'s `Blog` node.
  - **Publishing a post**, after copying the structure of the newest one:
    1. Images in `blog/<slug>/img/`: the cover (1200px wide or more), `capa-900.webp` and `mini.webp` (640×360, used by every card).
    2. The card at the top of `blog/index.html`, with `data-grupo` (`palestras`, `prompts` or `midia`, used by the filter). Move the `post-card-lead` class and its larger `srcset` image from the previous first card to the new one.
    3. The `blogPost` entry in the JSON-LD of `blog/index.html`.
    4. The `<url>` block in `sitemap.xml` and the line in the `## Blog` section of `llms.txt`.
    5. `scripts/sync_layout.py`, then `scripts/check_site.py`.
  - **If the post reports a talk (palestra) Luiz gave, also update the talk portfolio** — both `palestras/index.html` and its print version `palestras/portfolio/index.html`:
    - add a row to the `#agenda` list and to the print agenda table (newest first, exact date, event, city, talk title);
    - add the event to the "Já apresentada em" line of the matching talk in `#temas` (or a new ranked `.talk` entry if it is a new theme), with a link to the post and to the recording if there is one;
    - if there is a YouTube recording, add it to the `#videos` cards and to the print "Palestras gravadas" list;
    - add the event to `#eventos` (and its city) when it is a new stage, then follow the freshness protocol for `palestras/` and update its line in `llms.txt`.
    - Only real talks count. TV/press interviews, round tables (rodas de conversa), judging/mentoring (banca, avaliador, jurado) and courses are **not** listed in the portfolio — they stay on the blog only.
    - The portfolio's ranking is by persuasion priority (TEDx and Campus Party first), not by date; don't reorder it just because a new talk arrived.
  - Long code/prompt blocks go in `.prompt-block` (dark stage surface). Escape `<`, `>` and `&` inside `<pre><code>`, give the `<code>` an id and point the button at it: `<button class="copy-btn" data-target="ID">`.

Every page except the home follows one convention: `<body class="subpage">`, a `.subpage-head` with a visible `.breadcrumb` + matching `BreadcrumbList` JSON-LD, and `<main id="principal" tabindex="-1">` (the target of the skip link). Long pages with a sticky section menu (`<nav class="page-nav">`) also need `service-page` on the body, which sets the scroll offset.

### Styles and scripts

- `styles.css` — single stylesheet driving the whole site. All design tokens (colors, spacing, radii, shadows, motion) are CSS custom properties in `:root` at the top — colors use OKLCH. Reuse these tokens instead of hardcoding new values. Design language is "Keynote": light, editorial, warm clay accent color, no glassmorphism/gradient text/card grids.
- **Grid**: one grid of four columns (`--cols`, `--gap`) that always ends at the right edge. Lists take the four columns. The hero, page heads, bio, FAQ, service rows and contact band use the two halves, so the middle line repeats down the page. Long text flows in two columns (`.answer-block p`). Don't cap a paragraph with `max-width` and leave a gap on its right: narrow the column or split the text. Aim for 80 characters per line at most.
- Fonts are self-hosted in `assets/fonts/` (variable `woff2`, Open Font License). Don't add Google Fonts links back.
- `assets/images/og/` holds the 1200×630 share images, one per main page. `assets/images/fotos/` holds the photos used in page headers. `assets/images/premios/` holds two award medals whose Cloudinary originals show the wrong year (the right ones are Condege 2022 and InovAtiva 2017).
- `assets/js/pagina.js` — loaded by **every** page. Each feature turns on only if its markup is present: navbar menu, click-to-play videos, section menu highlight, copy buttons, blog filter, link prefetch and footer year.
- `assets/js/contato.js` — contact form: validation, sending, and error/success states. Loaded only where the form exists. Without JavaScript, the form still posts to the Worker, which answers with a page.
- **Motion** lives in the `MOTION` section of `styles.css`, with short blocks at the end of `blog.css` and `calculadora.css`. The language is "o traço": the brand symbol is one continuous stroke, so strokes, rules and the quote draw themselves, and photos have parallax. The rules are:
  - Everything sits inside `@media screen and (prefers-reduced-motion: no-preference)`, and JavaScript animations check the same preference.
  - Without support (or without JavaScript) the page is the finished frame. Never hide text and wait for a script to show it.
  - Scroll effects are CSS scroll timelines (`view()`, `scroll(root)`), never a scroll listener. Inside a frame with `overflow: hidden`, name the timeline on the frame.
  - Animate `transform`, `translate`, `scale`, `opacity` or `clip-path`. Entrances and scroll use `translate`/`scale`; hover uses `transform`, so they add up.
  - Answer blocks, FAQ, tables and form fields stay still. Video thumbnails get no parallax, because the crop would cut their text.
- **Brand symbol** — the inline `<svg class="symbol">` in the home hero, in the contact band of the six pages and in `404.html`. The shape is the official one; the thicker strokes in its `<mask>` are what draws it. Each copy needs its own mask `id`.
- `script.js` — home only. Reads the Medium RSS feed (`medium.com/feed/luizcarvalho-com/tagged/Palestra`) live from `https://luizcarvalho.com/api/medium-feed` and renders it with pagination. If the Worker fails, it falls back to `assets/data/articles.json`, a cleaned copy produced by `scripts/update_articles.py` and refreshed daily by `.github/workflows/update-articles.yml`. The HTML also carries **static links** to the latest articles, for crawlers and visitors without JavaScript.
- **Videos** are static `<a class="video-card" data-video="ID">` links; clicking one swaps in the YouTube player. All of them are in `palestras/index.html`; the home repeats the first six in the same order (`check_site.py` compares them). To add or remove a video, edit both pages and the print portfolio.

### Cloudflare

Cloudflare replaces every e-mail address in the HTML with "[email protected]" for visitors without JavaScript, which includes most AI crawlers. Wrap each visible address in `<!--email_off-->…<!--/email_off-->`; `check_site.py` fails when one is missing. JSON-LD is not affected.


The domain's DNS is on Cloudflare, so the Workers run on same-origin routes. Deploy each with `npx wrangler@4 deploy` from its own folder.

- `workers/medium-feed/` → `/api/medium-feed`: proxies the Medium RSS with CORS headers and a 15-minute edge cache. Medium sends no CORS headers, and public proxies (rss2json, corsproxy.io, allorigins) are blocked or now require keys, so don't point the site at a third-party proxy.
- `workers/contato/` → `/api/contato`: contact form backend. Stores each message in D1 and e-mails it through Cloudflare Email Service; an hourly cron retries failed e-mails and deletes messages older than 12 months. Setup, daily commands and the DMARC warning are in `workers/contato/README.md`.

## SEO / GEO (AI search) setup

This site has been explicitly tuned for both traditional SEO and GEO (Generative Engine Optimization — visibility in AI Overviews, ChatGPT, Perplexity, Bing Copilot). When editing head/meta content, keep these in sync:

- `robots.txt` — explicitly allows major AI crawlers (GPTBot, ChatGPT-User, ClaudeBot, anthropic-ai, PerplexityBot, Google-Extended, OAI-SearchBot) and disallows only `CCBot` (Common Crawl training data). Don't casually add blanket `Disallow` rules.
- `llms.txt` — structured Markdown summary of the site's pages, credentials, and contact info for LLM consumption. Update it when sections/links in `index.html` change materially.
- `sitemap.xml` — keep URLs in sync with actual pages (dates are synced by script).
- `blog/feed.xml` — RSS feed, generated by `scripts/sync_layout.py`. Don't edit it by hand.
- JSON-LD in `index.html`'s `<head>` (`@graph` with `Person`, `ProfessionalService`, `WebSite`, `WebPage`, `BreadcrumbList`, `FAQPage`) — the `FAQPage` schema's questions **and answers** must match the visible FAQ section (`#faq`) word-for-word; if you edit one, edit the other. Same rule for the `FAQPage` in `calculadora/index.html`.
- The `#sobre` section contains self-contained "citability" answer blocks (`.answer-block`) written for LLM extraction — keep them factual and quotable (short sentences, concrete numbers/credentials) rather than marketing copy.

## GEO writing rules (apply to any new or edited copy)

These came out of the audit in `docs/seo-diagnostic.html` and are what AI-search scorers actually measure. Apply them to every prose paragraph you add — not just to new "SEO sections".

- **Sentence length**: no sentence over 25 words. Split long ones into two. This is a hard rule; long list-sentences get restructured ("Os temas são oito. Os quatro primeiros são: …").
- **Transition words**: at least half of the content paragraphs must open with, or contain early, a connective. Vary the type — addition (*além disso, também*), contrast (*no entanto, por outro lado*), cause (*portanto, por isso, como resultado*), sequence (*primeiro, em seguida, por fim*), example (*por exemplo, ou seja*). Don't repeat the same one.
- **Plain words**: prefer the simple alternative ("tecnologias de servidor" over "server-side", "experiência de uso" over "user experience").
- **Citable answer blocks**: a `.answer-block` paragraph should be **134–167 words** and open with a direct answer statement ("X é…", "O principal motivo é…"). Shorter than ~130 words and AI engines lack context to cite it whole.
- **Q&A format**: prefer question-shaped headings and FAQ entries. New questions should come from real "People Also Ask" intent (cost, location, how to hire, what is X), not invented ones.
- **Internal links**: use descriptive anchor text inside prose, never "clique aqui". Each long-form section should link to 1–2 related sections/pages. The "Leitura complementar" blocks in `#casos` and `about.html` are the cross-linking hubs — add there when a new page appears.
- **Don't invent facts to fill these quotas.** Credentials, prices, cities, and dates must be traceable to something already on the site or confirmed by Luiz. When a fact isn't available (e.g. exact pricing), answer structurally ("depende de quatro fatores: …") instead of guessing.

## Freshness protocol (do this on every content change)

Bump the date in **all** of these, or the freshness signals contradict each other:

1. `<meta name="date">`, `<meta name="last-modified">` and `article:modified_time` in the edited page's `<head>`.
2. `dateModified` on that page's `WebPage`/`ProfilePage` JSON-LD node (and on `FAQPage` and `BlogPosting`, where present).
3. The visible `<time datetime="…">` in the footer ("Conteúdo revisado e atualizado em …"). Each page keeps its own date; the sync script preserves it.
4. The `## Atualização` block in `llms.txt`.
5. Run `scripts/sync_layout.py`, which updates `<lastmod>` in `sitemap.xml`.

Bump the date only when text or metadata changed, not for a layout-only change.

`datePublished` reflects when the page first went live and should not be changed on edits.

## Verifying changes

There's no test suite. Run `python3 scripts/check_site.py` before considering the work done. It fails on invalid JSON-LD, FAQ answers that differ from the page, broken internal links or anchors, repeated ids, images without `alt`, and dates that contradict each other. It warns about sentences over 25 words, pages where fewer than half of the paragraphs have a connective, and titles or descriptions of the wrong length.

What the script can't see:

- **Rendering** — headless Chromium is available at `~/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome`, and WebKit (Safari's engine) at `~/.cache/ms-playwright/webkit-2388/pw_run.sh`; run `python3 -m http.server` and screenshot at 1280px and 390px. For full-page screenshots, emulate reduced motion: scroll effects depend on the viewport, so elements far below would appear mid-animation. New prose links need explicit link styling (`.prose a`, `.bio-text a`, `.service-body p a`) — the base stylesheet doesn't style anchors inside body copy by default.
- **Contact form** — run `npx wrangler@4 dev` in `workers/contato/` (local database, simulated e-mail).
- **Facts** — whether a new claim is traceable to something on the site or confirmed by Luiz.

## Notes
- `_arts/` holds source design assets (logos, fonts) that are not directly published/referenced by the site — don't assume files here are live.

