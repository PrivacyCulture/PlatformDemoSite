# PCL Platform Video Journey

SvelteKit 5 + Tailwind CSS site with scroll-scrubbed journey video, plus the Replicate clip generation toolchain.

## Website

```bash
npm install
npm run dev
```

Open the local URL Vite prints.

### Copy and assets

Every piece of text on the site, and every image, video and brand asset URL, is served by the CMS at run time (see **Content (CMS)** below), with `data/database.json` as the fallback and the shape the types are derived from. Pages and components read it through `src/lib/content/index.ts` (which adds the TypeScript types) rather than carrying their own strings. To change wording, a screenshot, alt text or a link, edit it in the CMS (or the JSON when running without one); no component needs touching.

Content paths that start with `/src/lib/assets/` are bundled by Vite (fingerprinted, immutable cache) via `src/lib/content/assets.ts`. Every other path is served straight from `static/`.

Pictures from Sorted's media library are stored as WebP copies at several widths, and their address names the largest (`…--w1920.webp`). `src/lib/site/images.ts` turns such an address into a `srcset` with a `sizes` hint (`SIZES`), so each browser downloads only the copy it needs; any other address is drawn exactly as before. The naming rules are `src/lib/site/responsive-image.ts`, a **byte-identical copy** of Sorted's `src/lib/responsive-image.ts` (SHA-256 asserted in both repos), so copy it across, never edit one side. Sorted's **Optimise site images** (Platform → Media) moves the pictures in `static/` into the library and points the content at them as edits to approve. The files stay in `static/` for `data/database.json`, which still names them.

Every `<img>` takes its `width` and `height` through `imageSize` (`src/lib/site/images.ts`), which gives none unless both are above 0, so the browser holds each picture's shape before it loads. Content images carry the size beside `src` (Sorted fills it in when a picture is picked, trusted-by logos included); pictures inside an article body get theirs from the post's `imageSizes`, which Sorted adds from its media library when it serves the post.

```
npx tsx scripts/test-responsive-image.ts
```

### Content (CMS)

With `CONTENT_API_URL` and `CONTENT_API_TOKEN` set, the server fetches content from `GET {CONTENT_API_URL}/api/platform-content?channel=…` (Bearer token, ETag-revalidated) and caches it for `CONTENT_CACHE_SECONDS` (300 live, 5 draft by default). Unset, it runs from `data/database.json`. A response that fails validation never replaces the last good content. Pages render per request, so nothing is prerendered.

Deploy as two Railway services from the same repo:

- **live** — `CONTENT_CHANNEL=live`, the public site.
- **preview** — `CONTENT_CHANNEL=draft`, unpublished content, sent with `cache-control: no-store`.

Both need `CONTENT_API_URL`, `CONTENT_API_TOKEN` and `ORIGIN` (their own public URL).

Endpoints:

- `POST /api/content/refresh` — the CMS calls this with `Authorization: Bearer <CONTENT_API_TOKEN>` and `{ channel, reason, docKey? }` when content changes; returns `{ ok, channel, fetchedAt, source }`. 401 on a bad token, 409 when `channel` is not the one this service serves.
- `GET /api/content/source` — the CMS calls this with the same Bearer token to **sync** the content file this build was deployed with (`data/database.json`), so a change made in this repository reaches Sorted without anyone downloading and uploading a file. Returns the file as JSON with an `x-content-sha256` header.
- `GET /api/content/status` — unauthenticated health read: `{ channel, source, configured, fetchedAt, lastError, ttlSeconds, sourceSha256 }`. `sourceSha256` fingerprints the built-in content file (sha256 of `JSON.stringify` of it — the same rule Sorted uses), so Sorted can say when a deploy has brought a file it has not synced.

### Search engines and AI assistants

Every page emits one JSON-LD graph (organisation, website, software with its offers, the page,
its breadcrumb; the FAQ adds a FAQPage, pages showing the explainer a VideoObject), a canonical,
Open Graph and Twitter tags — see `src/lib/site/schema.ts` (pure) and `src/lib/site/aeo.ts`.
`/sitemap.xml` and `/robots.txt` are routes read from the content, so an archived page leaves
the sitemap. The **draft** site refuses crawlers (`Disallow: /`, `X-Robots-Tag: noindex`) because it
serves unapproved copy. The video's published date and length come from `site.video.uploadDate`
and `site.video.durationSeconds`, set in Sorted; blank publishes neither.

```
npx tsx scripts/test-schema.ts
npx tsx scripts/test-seo-head.ts
```

### Blog

Posts are written and approved in Sorted (Website → Platform → Blog) and arrive in the content as
`blogPosts` — every approved post on the live channel, every draft too on the preview channel. `/blog`
lays them out (newest as the hero, the next three, a pinned post as Featured, the rest with
Load more) and searches them on the server, body text included; `/blog/<slug>` is the article. The
`/platform` page draws the newest as a **Latest articles** block (`articles` in its layout).

- Bodies are article HTML in one grammar, `src/lib/site/article-html.ts` — a **byte-identical copy**
  of Sorted's `src/lib/article-html.ts`, SHA-256 asserted in both repos. Copy it across; never edit
  one side. It is cleaned again here before `{@html}`.
- The browser is handed summaries only (`blogSummaries` in the root layout); an article's body comes
  from its own page load. Read time travels with each summary so a card renders the same on both sides.
- The blog page's wording is `pages.blog` in `data/database.json`.
- Six article shapes beyond prose: an ordinary `<ol>` is drawn as **steps** (numbers in circles),
  `<ol class="panels">` as numbered **cards** (`decorateArticleHtml` marks each item's opening bold
  text as the card heading), `<aside class="report">` as a grey **report box**, and `<aside class="timeline">` as dated
  **steps** (each item `Date: **Title.** text`; a date starting "Still pending", "Expected" or
  "TBC" gets a dashed bar), and `<aside class="compare">` as a **comparison**: each `<h3>` in it opens
  a card beside the others, the first tinted green and the second red (`Company A: Heading` puts
  "Company A" above the heading as its label; each list item's opening bold text is its row's term),
  and `<aside class="cta">` as a dark **CTA banner**: lines typed as Normal become eyebrow, heading and
  text, and a line of nothing but `[Label]`s becomes a row of its buttons (one row in the right half,
  two or more stacked in the right third; a link on a label is the button's
  address; an unlinked one goes to `/demo`, which the click-time tagging marks with the post).
  The styles are in `src/lib/site/article-body.css`, a
  **byte-identical copy** of Sorted's `src/lib/article-body.css` (SHA-256 asserted in both repos).

```
npx tsx scripts/test-blog.ts
```

### Book a demo

The form at `/demo` books a HubSpot meeting (`HUBSPOT_MEETING_SLUG`, with a token borrowed from Sorted or set directly as `HUBSPOT_ACCESS_TOKEN`).

Every "Book a demo" button on the site is tagged with the page it was clicked on, from one hook in the root layout ([demo-link-utm.ts](src/lib/demo/demo-link-utm.ts)): the link becomes `/demo?from=<page>`, where `<page>` is `home`, `platform`, `pricing`, `dsar-overload` and so on. It is its own parameter, not a UTM, so it never reaches HubSpot's campaign fields, and a link that already has `from=` is left alone. First touch wins in HubSpot, so a visitor who arrived on a campaign keeps that campaign; the page reaches the team in the notification.

The same form can sit beside a hero's copy instead of the explainer, on /platform, the problem pages, Page not found and pages made in Sorted: the hero block's **Show the Book a demo form beside the copy** switch in Sorted's page builder writes the page's `sharedElement: 'demo-form'` ([block-pages.ts](src/lib/site/block-pages.ts)). [HeroDemoForm](src/lib/components/site/HeroDemoForm.svelte) asks exactly the /demo form's questions (it is the same `BookDemoForm`, split by [steps.ts](src/lib/demo/steps.ts)) over three views: about you, your organisation (everything else, Sorted's extra questions included), then a time. Its own wording is `demoForm.heroForm`, edited in Sorted's Demo form document.

**Any form built in Sorted** (Website → Tools → Forms) can take that space too: the hero block's *Or one of your own forms beside the copy* in the page builder. Sorted attaches the form to the hero as this channel serves it; [block-pages.ts](src/lib/site/block-pages.ts) writes it as `sideForm`, `heroSideForm` ([added-sections.ts](src/lib/site/added-sections.ts)) reads it, and [HeroSavedForm](src/lib/components/site/HeroSavedForm.svelte) draws it. The Book a demo form wins when both are set; a form not published draws nothing on live. On /demo it does not replace the booking form, which stays where the builder has it.

On **/demo** the same switch puts the same form beside the hero, and the page's own booking form is then not drawn. Under the hero the page draws the blocks of the page builder in their order (`demoRows` in [page-layout.ts](src/lib/site/page-layout.ts)): the **Booking form** and **Cards** blocks, side by side when they are next to each other, and any block added there. A hidden or removed block is not drawn.

```
npx tsx scripts/test-demo-steps.ts
```

When a booking succeeds the team is emailed. Who is set in Sorted, under Settings → Platform → *Book a demo — notification emails* (read through `/api/platform-demo-config`, so a change lands within five minutes). `DEMO_NOTIFY_EMAILS` (comma separated, any number) is only the fallback for when that list is empty or Sorted can't be reached. `SENDGRID_API_KEY` and `EMAIL_FROM` are the sender. With neither list set, nothing is sent.

### Search keyword content

A visitor who arrives from a Google ad sees hero words chosen for the keyword they searched: the headline, the line under it, the button and (on /platform and the problem pages) a picture. Everyone else — organic search, direct, other campaigns — sees the page exactly as it is. Organic Google traffic does not carry the search query, and nothing tries to read it from the referrer.

**Editing the variants (no developer needed):** Sorted → Website → Platform → Site settings → **Search keyword content**. Each variant has a name, its exact keywords and its "containing" phrases (one a line), the pages it shows on (tick any of Home page, /platform, Problem pages and /demo), the words, and optionally a picture or a video (a video plays silently on a loop) with its alt tag. A blank field keeps the page's own. `{keyword}` in a headline or line repeats the phrase that matched, as written in Sorted (never the visitor's own text). Save puts it on the dev site; submit, approve and publish put it live, like any Site settings section. The panel's **Try a keyword** box says which variant a keyword gets on each page, warns about a phrase listed under two variants, and has a dev and live link for each variant.

**How a keyword is matched** ([keyword-content.ts](src/lib/site/keyword-content.ts), shared byte for byte with Sorted's `src/lib/keyword-content.ts`):

1. `utm_term` is cleaned: decoded, lower case, letters, numbers, spaces and hyphens only, single spaces, at most 100 characters. Google's match-type marks (`"…"`, `[…]`, `+word`) fall away.
2. **Exact** keywords are tried across every variant first: the whole keyword must equal the phrase.
3. Then **containing** phrases, variant by variant in the list's order: the first variant with a phrase in the keyword as whole words wins ("app" does not match "apple"). Put the most specific variants at the top.
4. No match, or no keyword: the page's own words.

**Themes and the demo page.** A link can name a variant outright with `?theme=<variant id>` (or `utm_theme`) — for links with no search keyword: LinkedIn ads, emails, a Google ad whose final URL is /demo. A theme that names a variant wins over any keyword; on a page where that variant does not show, the page keeps its own words (it never falls back to a different variant); a theme no variant has is ignored and the keyword is matched as usual. On **/demo** (when ticked) a variant's headline, line and picture or video sit above the Book a demo form (its button is not used there — the form is the action). Each variant's id, and its `/demo?theme=…` link, is shown in Sorted under the variant and in the Try a keyword panel; renaming a variant keeps its id.

The starter set (used until the list is first saved in Sorted) is `KEYWORD_VARIANT_SEEDS` in the same file. A developer changing it copies the file to the other repo and updates both tests' `MODULE_SHA256`.

**How it is shown** ([keyword-session.svelte.ts](src/lib/site/keyword-session.svelte.ts)): the landing request is rendered with the variant on the server, so there is nothing to swap. The keyword (or theme) is kept for the visit in sessionStorage (`pc_kw`; a new `utm_term` or theme replaces it), so later pages show the same variant: a client-side navigation renders it at once, and on a full reload a few lines in `app.html` hide the heroes it changes until the page has put it in place (1.5s at most). The visitor's keyword is never written into the page; it is only matched, stored and reported. The Begin button on the home page always starts the journey; a variant's button replaces the Show me link there.

**Tracking:** [ga4.ts](src/lib/site/ga4.ts) sends GA4 events only after Statistics consent (an event raised before is held until the visitor accepts, and dropped if they decline):

| Event | Parameters |
|---|---|
| `keyword_content_served` | `variant_id`, `matched_pattern`, `match_type` (exact/contains/theme), `page_type` (home/platform/problem/demo), `utm_term`, `utm_campaign`, `theme` |
| `demo_qualified`, `demo_booked` | `utm_term`, `utm_campaign`, `variant_id`, `theme` |

Register those parameters as event-scoped custom dimensions in GA4 Admin, and mark `demo_booked` as a key event. A booking also sends the keyword to `/api/demo/book`: it is saved on the HubSpot contact as `pc_demo_search_keyword` and `pc_demo_keyword_variant` (create both as single-line text contact properties; until then they are skipped) and shown as *Search keyword* and *Keyword variant* in the team's email. A booking that came with a theme and no keyword sets `pc_demo_keyword_variant` only, and the email shows a *Theme* row.

**Google Ads tracking template** (account, campaign or ad group level):

```
{lpurl}?utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_term={keyword}&utm_content={creative}
```

If a final URL already has a query string, use `{lpurl}&utm_source=…` instead of `?`.

**Test addresses** (dev site, or swap in the live address; append `/platform` before the `?` for that hero):

| Keyword | Variant |
|---|---|
| `/?utm_source=google&utm_medium=cpc&utm_campaign=test&utm_term=data+privacy+platform` | Data privacy platform (exact) |
| `/?utm_source=google&utm_medium=cpc&utm_campaign=test&utm_term=data+privacy+management+software` | Data privacy management software (exact) |
| `/?utm_source=google&utm_medium=cpc&utm_campaign=test&utm_term=data+privacy+compliance+software` | Data privacy compliance software (exact) |
| `/?utm_source=google&utm_medium=cpc&utm_campaign=test&utm_term=privacy+compliance+software+for+video+with+PII` | Video with personal data (exact) |
| `/?utm_source=google&utm_medium=cpc&utm_campaign=test&utm_term=best+privacy+management+software+UK` | Best privacy management software UK (exact) |
| `/?utm_source=google&utm_medium=cpc&utm_campaign=test&utm_term=cheap+privacy+platform` | Data privacy platform (contains "privacy platform") |
| `/?utm_source=google&utm_medium=cpc&utm_campaign=test&utm_term=gdpr+training` | none — the page's own words |
| `/?utm_term=%3Cscript%3Ealert(1)%3C%2Fscript%3E` | none — cleaned to plain words, never drawn |
| `/demo?theme=best-uk` | Best privacy management software UK (theme), above the form |
| `/demo?theme=best-uk&utm_term=data+privacy+platform` | Best privacy management software UK — the theme wins |
| `/demo?theme=nope&utm_term=data+privacy+platform` | Data privacy platform — unknown theme, keyword matched |

A link opened this way counts as a keyword visit for the rest of that browser tab; open a new tab (or clear the site's session storage) to see the default again.

```
npx tsx scripts/test-keyword-content.ts
npx tsx scripts/test-ga4.ts
```

### Split hero

The hero block's second layout in Sorted's page builder, **Split: pitch and services**, draws [SplitHero](src/lib/components/site/SplitHero.svelte) in place of the usual hero on /platform, the problem pages, Trust, FAQ, Page not found and pages made in Sorted: the hero's own words with its first button as a gold card, beside a list of services (icon, label, link) and an outline button, the two sides on one full-width background (a picture or a looping video; none = the navy gradient). Each side lays its own colour over the background at its own opacity and sets light or dark text; **Swap the columns** puts the services on the left, and on a phone the left side comes first. [block-pages.ts](src/lib/site/block-pages.ts) writes it as `split` beside the hero's words (top level on the FAQ and on pages made in Sorted) and removes it when the layout goes back; [split-hero.ts](src/lib/site/split-hero.ts) coerces every field before it is drawn. The services icons are ids in [feature-icons.ts](src/lib/site/feature-icons.ts), which Sorted's `$lib/feature-icons` must list id for id.

### Journey clips

Scene clips live in `src/lib/assets/clips/Mountain/` (`start.mp4` = hero loop, `shot-2.mp4` … `shot-8.mp4` = scenes) and are listed in the content under `journey.clips`. Because clips are bundled at build time, the CMS cannot add new ones: if it names a clip this build does not have, the site keeps the build's own clip list. They are imported rather than served from `static/` so Vite fingerprints the URLs and they ship with a one-year immutable cache header. To replace a clip, overwrite the file with the same name.

Encode scene clips from the masters with a short GOP (cheap seeks for reverse scrub), no B-frames, no audio, and the `moov` atom up front:

```bash
ffmpeg -i master.mp4 -an -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p \
  -g 12 -keyint_min 12 -sc_threshold 0 -bf 0 -movflags +faststart shot-5.mp4
```

The hero loop (`start.mp4`) is never scrubbed, so a normal GOP is fine:

```bash
ffmpeg -i master.mp4 -an -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p \
  -g 48 -movflags +faststart start.mp4
```

Target roughly 3 Mbps at 1280×720 (about 2 MB per 5 s clip).

## Video tooling (Replicate)

Generate 5–10s AI video clips on Replicate from `videoai.shots.json`, stitch them, then re-encode an all-keyframe MP4.

### Prereqs

- Node.js 20+
- `ffmpeg` on PATH
- A Replicate API token and model version that returns an MP4

### Setup

```bash
cp .env.example .env
```

Set `REPLICATE_API_TOKEN` and `REPLICATE_MODEL` (`owner/name:version`).

### Commands

```bash
npm run generate      # output/clips/01-….mp4 …
npm run stitch        # output/master.mp4
npm run encode:scrub  # output/master.scrub.mp4
```
