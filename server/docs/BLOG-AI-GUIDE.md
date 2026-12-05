# Maalbecho blog: instructions for AI writers

Give this whole file to the AI, then add your content (notes, draft, topic, links). The AI must follow every rule below so the post can be pasted into the blog panel without breaking the page layout.

## Prompt to paste (put your content after it)

> Follow the attached "Maalbecho blog: instructions for AI writers" exactly. Write a blog post from the content below for Indian manufacturers, distributors and wholesalers. Return the three parts in the order given in section 1. Do not add anything else.
>
> CONTENT:
> (paste your content here)

## 0. Choose how the post will be published

| | **Option A: HTML code mode** (recommended for AI output) | **Option B: visual editor + HTML blocks** |
|---|---|---|
| What the AI returns | Part A (details) + **one complete HTML article** with inline CSS | Part A + plain article + separate HTML blocks (sections 1 to 3) |
| Where it is pasted | Editor tab **HTML code**, one paste | Visual editor, then each block through the `</> HTML` button |
| Styled tables, boxes, columns | Anywhere in the article | Only inside blocks |
| Best for | Whole articles written or designed by AI | Mostly plain text with one or two special boxes |

If the person does not say which option, **use Option A**. For Option A follow section 0A; for Option B skip to section 1.

### 0A. Rules for HTML code mode (whole article as one HTML fragment)

Return Part A (details) and then the article as **one HTML fragment in a single code block**. The panel shows it next to a live preview and removes anything unsafe, but follow these rules so nothing is removed.

- Output only the article content: **no** `<html>`, `<head>`, `<body>`, `<title>`, `<meta>`, `<link>`, `<style>` or `<script>`. **Never write an `<h1>`** (the page title is added by the site; an `<h1>` is turned into an `<h2>`).
- **All CSS must be inline** (`style="..."` on the element). Class names, `id` attributes and `<style>` blocks do not work and are removed.
- Allowed tags: `h2 h3 h4 h5 h6 p br hr div span section article aside strong em b i u s small mark sub sup code kbd samp var pre blockquote q cite abbr time del ins ul ol li dl dt dd table caption colgroup col thead tbody tfoot tr th td a img figure figcaption details summary iframe`. An `iframe` is only allowed for YouTube and Vimeo (`https://www.youtube.com/embed/...`, `https://player.vimeo.com/video/...`). Any other tag is removed (its text is kept).
- **Never use** `header`, `footer`, `nav`, `main`, `form`, `input`, `button`, `svg`, `video`, `audio`, `script`, `style`, or event attributes such as `onclick`. For a button use a link styled as a button (see "Buttons" in section 3).
- Use `<h2>` for main sections and `<h3>` for sub-sections: they build the table of contents, even when they carry a `style`. Do not skip levels. No emoji in headings.
- Use the same style properties, brand colours and phone-safe layout rules as section 3. In short: no `position`, `float`, `z-index`, fixed `height`, `url(...)` or `transform`; widths in `%` or `max-width`; flex or grid with `flex-wrap:wrap` / `repeat(auto-fit,minmax(200px,1fr))`.
- Tables: put `style="width:100%;border-collapse:collapse"` on the `<table>`, and a `style` with `padding` and `border` on every `<th>` and `<td>`. Keep to 5 columns or fewer.
- Images: `https://...` or `/uploads/...` only, always with `alt`, and `style="max-width:100%;border-radius:10px"`.
- Links: full `https://` addresses with descriptive text.
- Limit: **100 KB** of HTML in total.
- Mark any figure or claim that needs checking with `[CHECK: ...]`.

Complete example of an article in this mode:

```html-full
<p style="font-size:18px;line-height:1.7">Short introduction paragraph that tells the reader what they will learn.</p>
<div style="background-color:#faf7f2;border-left:4px solid #ed8136;padding:18px 22px;border-radius:8px">
  <h3 style="margin:0 0 8px 0;color:#12283d;font-size:20px">The short version</h3>
  <p style="margin:0;color:#12283d">One or two sentences that sum up the article.</p>
</div>
<h2 style="color:#12283d">First main section</h2>
<p>Normal paragraphs need no style. Use <strong>bold</strong> for key terms.</p>
<ul>
  <li>First point</li>
  <li>Second point</li>
</ul>
<h2 style="color:#12283d">Comparison</h2>
<table style="width:100%;border-collapse:collapse">
  <caption style="text-align:left;font-weight:700;padding:0 0 8px 0">Which option fits?</caption>
  <thead>
    <tr>
      <th style="background-color:#12283d;color:#ffffff;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Option</th>
      <th style="background-color:#12283d;color:#ffffff;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Best for</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Option one</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Small teams</td>
    </tr>
    <tr>
      <td style="padding:10px 12px;border:1px solid #dce3e8;background-color:#faf7f2">Option two</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8;background-color:#faf7f2">Large teams</td>
    </tr>
  </tbody>
</table>
<h2 style="color:#12283d">Next steps</h2>
<ol>
  <li>First step</li>
  <li>Second step</li>
</ol>
<div style="background-color:#12283d;padding:28px;border-radius:14px;text-align:center">
  <h3 style="margin:0 0 10px 0;color:#ffffff;font-size:24px">Want help with this?</h3>
  <a href="https://maalbecho.com/" style="display:inline-block;background-color:#ed8136;color:#12283d;padding:12px 24px;border-radius:7px;font-weight:700;text-decoration:none">Talk to us</a>
</div>
```

## 1. What to return for Option B (three parts, in this order)

**Part A: details**, as a short list:

| Field | Rule |
|---|---|
| Title | Under 70 characters. Plain words, no clickbait, no emoji. |
| URL ending | Lowercase letters, numbers and hyphens only, 3 to 6 words. Example: `how-to-find-new-distributors` |
| Short summary | One or two sentences, **at most 160 characters**. |
| Topics | 1 to 3 topics, separated by commas. |
| SEO title | Optional, **at most 60 characters**. |
| SEO description | Optional, **at most 160 characters**. |
| Cover image idea and its description (alt text) | One sentence each. |

**Part B: the article**, as one HTML fragment inside a single code block (rules in section 2). Where an HTML block should appear, write `[[HTML BLOCK 1]]`, `[[HTML BLOCK 2]]`, and so on, each on its own line.

**Part C: the HTML blocks**, one code block per placeholder, labelled `HTML BLOCK 1`, `HTML BLOCK 2`, and so on (rules in section 3). Skip this part if the article has no blocks.

## 2. Rules for the article (Part B)

- Start with a short introduction paragraph. **Never write an `<h1>`**: the page title is added by the site.
- Use only these tags: `<h2>`, `<h3>`, `<p>`, `<ul>`, `<ol>`, `<li>`, `<strong>`, `<em>`, `<a>`, `<blockquote>`, `<br>`, `<img>`, `<table>`, `<thead>`, `<tbody>`, `<tr>`, `<th>`, `<td>`.
- Use `<h2>` for main sections (they build the table of contents) and `<h3>` for sub-sections. Do not skip levels. No emoji in headings.
- Keep paragraphs to 2 to 4 sentences. Use lists for steps and checklists.
- **No `style`, `class` or `id` attributes in the article text.** Styling is only allowed inside HTML blocks.
- **Never use** `<script>`, `<style>`, `<iframe>`, `<form>`, `<button>`, `<svg>`, `<html>`, `<head>`, `<body>`, or event attributes such as `onclick`.
- Links: full addresses starting with `https://`. Link text must say where it goes ("our case studies", not "click here").
- Images: do not invent image addresses. Write `<img src="/uploads/REPLACE-ME.webp" alt="...">` only if the writer will upload the image; every image needs an `alt` that describes it.
- Tables: use a header row (`<th>`) and keep it to 5 columns or fewer so it fits on phones.
- Do not copy text from other websites. Do not make claims you cannot support; mark any figure that needs checking with `[CHECK: ...]` so the writer can verify it.

## 3. Rules for HTML blocks (Part C)

An HTML block is a small, self-contained piece of HTML with **inline CSS** (`style="..."`), used for callouts, stat cards, comparison tables or call-to-action boxes. The panel shows the block next to its preview and removes anything unsafe, but follow these rules so nothing is removed.

**Structure**
- One outer `<div>` that holds the whole block. No `<html>`, `<head>`, `<body>`, `<style>` or `<script>`.
- Maximum **20 KB per block** and **8 blocks per article**. Use blocks sparingly: one every 400 to 600 words at most.
- Inside blocks use `<h3>` or `<h4>` only, never `<h1>` or `<h2>`.
- Allowed tags: `div span p br hr h3 h4 strong em b i u small mark ul ol li a img table thead tbody tr th td blockquote section figure figcaption`.

**Styling: only `style="..."` attributes. These properties work:**
`color`, `background-color`, `background` (a colour or `linear-gradient(...)` only), `font-size` (10px to 49px, or 0 to 3rem), `font-weight`, `font-style`, `line-height`, `letter-spacing`, `text-align`, `text-decoration`, `text-transform`, `vertical-align`, `padding` and `margin` (each side 0 to 99px, no negative values), `border` (`1px solid #dce3e8` style), `border-radius`, `box-shadow`, `display` (`block`, `inline`, `inline-block`, `flex`, `inline-flex`, `grid`), `flex`, `flex-wrap`, `flex-direction`, `flex-grow`, `flex-shrink`, `flex-basis`, `gap`, `align-items`, `align-self`, `justify-content`, `grid-template-columns`, `width`, `max-width`, `min-width`, `min-height`, `list-style`, `opacity`, `border-collapse`.

**These are removed, so never use them:** `position`, `z-index`, `top`, `left`, `right`, `bottom`, `float`, `transform`, `overflow`, a fixed `height`, `animation`, `transition`, `cursor`, `pointer-events`, `background-image`, any `url(...)`, `<style>` blocks, `class`, `id`, and any JavaScript.

**Layout that never breaks on phones**
- Side-by-side cards: `display:flex;flex-wrap:wrap;gap:16px` on the parent and `flex:1 1 180px` on each card. On small screens the cards stack by themselves.
- Or a grid: `display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))`.
- Use `%`, `max-width:100%` or `flex` for widths. Do not set widths in pixels wider than 600px.
- Keep text at 14px or larger in body text; headings inside a block 18px to 28px.
- Images in a block: `style="max-width:100%;border-radius:10px"`, always with `alt`, and the source must be `https://...` or `/uploads/...`.
- A table inside a block must have `width:100%` and `border-collapse:collapse`.

**Brand colours (use only these, plus white and black)**

| Use | Colour |
|---|---|
| Navy (text, dark boxes) | `#12283d` |
| Orange (accents, buttons) | `#ed8136` |
| Cream (light background) | `#faf7f2` |
| Muted grey (small text) | `#607080` |
| Line (borders) | `#dce3e8` |
| White | `#ffffff` |

Make sure text has strong contrast with its background (white or cream text on navy; navy text on white, cream or orange).

**Buttons** are links styled like buttons: `<a href="https://..." style="display:inline-block;background-color:#ed8136;color:#12283d;padding:12px 24px;border-radius:7px;font-weight:700;text-decoration:none">Label</a>`. Never use `<button>` or `<form>`.

### Ready-to-copy examples

Callout box:

```html
<div style="background-color:#faf7f2;border-left:4px solid #ed8136;padding:18px 22px;border-radius:8px">
  <h3 style="margin:0 0 8px 0;color:#12283d;font-size:20px">Key takeaway</h3>
  <p style="margin:0;color:#12283d">One or two sentences that sum up the main point of this section.</p>
</div>
```

Three stat cards:

```html
<div style="display:flex;flex-wrap:wrap;gap:16px">
  <div style="flex:1 1 180px;background-color:#12283d;color:#ffffff;padding:20px;border-radius:12px;text-align:center">
    <div style="font-size:36px;font-weight:700;color:#ed8136">3x</div>
    <div style="font-size:15px">more distributor enquiries</div>
  </div>
  <div style="flex:1 1 180px;background-color:#12283d;color:#ffffff;padding:20px;border-radius:12px;text-align:center">
    <div style="font-size:36px;font-weight:700;color:#ed8136">45 days</div>
    <div style="font-size:15px">to the first new dealer</div>
  </div>
  <div style="flex:1 1 180px;background-color:#12283d;color:#ffffff;padding:20px;border-radius:12px;text-align:center">
    <div style="font-size:36px;font-weight:700;color:#ed8136">28</div>
    <div style="font-size:15px">cities covered</div>
  </div>
</div>
```

Comparison table:

```html
<table style="width:100%;border-collapse:collapse">
  <thead>
    <tr>
      <th style="background-color:#faf7f2;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Option</th>
      <th style="background-color:#faf7f2;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Best for</th>
      <th style="background-color:#faf7f2;padding:10px 12px;text-align:left;border:1px solid #dce3e8">Cost</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Trade fairs</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Meeting many dealers at once</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">High</td>
    </tr>
    <tr>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Online listings</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Steady inbound enquiries</td>
      <td style="padding:10px 12px;border:1px solid #dce3e8">Low</td>
    </tr>
  </tbody>
</table>
```

Call-to-action box:

```html
<div style="background-color:#12283d;padding:28px;border-radius:14px;text-align:center">
  <h3 style="margin:0 0 10px 0;color:#ffffff;font-size:24px">Want more distributors?</h3>
  <p style="margin:0 0 18px 0;color:#dce3e8">Talk to our team about a plan for your business.</p>
  <a href="https://maalbecho.com/" style="display:inline-block;background-color:#ed8136;color:#12283d;padding:12px 24px;border-radius:7px;font-weight:700;text-decoration:none">Talk to us</a>
</div>
```

## 4. Self-check before answering

1. Three parts, in order: details, article, blocks.
2. No `<h1>`, and no `style`, `class` or `id` in the article text.
3. Every image has `alt`. Every link starts with `https://`.
4. Summary 160 characters or fewer; SEO title 60 or fewer; SEO description 160 or fewer.
5. Every block uses only the allowed tags and properties, only brand colours, no `position`, `float`, `height`, `url(...)`, `<style>` or scripts.
6. Every `[[HTML BLOCK n]]` placeholder has a matching block, and every block has a placeholder.
7. Figures or claims that need checking are marked `[CHECK: ...]`.

## 5. For the person publishing (not for the AI)

**Option A (HTML code mode):** choose **New post**, fill in the details from Part A, click the **HTML code** tab above the article, paste the whole article, click **Preview**, check Desktop and Mobile, fix anything the orange note lists, then **Publish**. You can switch back to the visual editor, but custom CSS is lost when you do.

**Option B (visual editor + blocks):**

1. In the panel choose **New post**, fill in the title, URL ending, summary and topics from Part A.
2. Copy Part B and paste it into the article editor. Headings, lists, links and tables keep their formatting.
3. At each `[[HTML BLOCK n]]` placeholder: delete the placeholder line, place the cursor there, click **`</> HTML`** in the toolbar, paste the block, click **Preview**, check Desktop and Mobile, then **Insert into post**.
4. If the preview shows an orange note, it lists what was removed. Fix the code (or ask the AI to follow section 3) and preview again.
5. Click **Preview** at the top of the page to see the whole post, then **Publish**.


---

## Note for people (not for the AI): the Page builder

Writers who do not code can build the same kind of page without any HTML: in the editor choose **Page builder**, then add sections (text, image, call-to-action banner, FAQ, callout, stat cards, steps, table, quote, button, video) by clicking or dragging them in, and fill in the forms. **Live preview** (top right) shows the unsaved article on the real blog page, on desktop and mobile. AI-written HTML still goes in **HTML code** mode, or in a **Custom HTML** section of the builder.
