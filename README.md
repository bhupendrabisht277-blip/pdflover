# PDF Lover — GitHub Pages build

Free online PDF tools. **All 43 tools run entirely in the browser** — no file is
ever uploaded to a server, and there is no redirect to iLovePDF or any other site.

Live URL (after deploy): **https://\<username\>.github.io/pdflover/**
Replace `\<username\>` with your GitHub username everywhere it appears
(`index.html` canonical / Open Graph tags, `robots.txt`, `sitemap.xml`).

## What is in this folder

| File | Purpose |
|---|---|
| `index.html` | Single-page app: hero, 8 filter pills, 43 tool cards, tool panel, ad slots |
| `assets/css/style.css` | All styling (6-column desktop grid) |
| `assets/js/app.js` | Tool list, UI, upload / convert / download wiring |
| `assets/js/converters.js` | Conversion engines (pdf-lib, pdf.js, JSZip) |
| `assets/vendor/` | pdf-lib, pdf.js + worker, JSZip — vendored locally, **no CDN at runtime** |
| `about.html`, `privacy-policy.html`, `contact.html` | Real pages (no `#` placeholder links) |
| `robots.txt`, `sitemap.xml` | SEO: homepage + About/Privacy/Contact + one `#tool-<slug>` anchor per tool |
| `ads.txt` | Placeholder — add your own AdSense entry once approved |
| `.nojekyll` | Lets GitHub Pages serve the `assets/` folder as-is |

## Deploy to GitHub Pages (free)

1. On GitHub, create a **new public repository named exactly `pdflover`**
   (no hyphen, no extra word). If that name is taken, stop and pick a name with
   the owner — do not invent another one silently.
2. Upload everything in this folder to the repo, branch **`main`**, root of the repo.
3. Repo → **Settings → Pages** → Build and deployment → Source: **Deploy from a branch** → Branch: `main`, folder: `/ (root)` → Save.
4. Wait 1–2 minutes. The site is live at `https://bhupendrabisht277-blip.github.io/pdflover/`
5. In Google Search Console, add that URL as a property, verify ownership
   (HTML-tag method — paste the tag into `index.html` `<head>`), and submit
   `https://bhupendrabisht277-blip.github.io/pdflover/sitemap.xml`.

## Adding ads (AdSense / Adsterra)

**No ad code is embedded in these files.** That is deliberate — neither account
is approved for this site yet.

- **AdSense:** once your AdSense account is approved for this site, paste your
  AdSense unit code inside the marked `<div id="ad-top">` (728×90) and
  `<div id="ad-mid">` (300×250) slots in `index.html`, and add your publisher
  line to `ads.txt` (the format is commented there). On GitHub Pages, unlike
  WordPress.com Free, JavaScript ad code runs freely.
- **Adsterra:** the publisher account already has two Active banner units for
  the old WordPress site — 728×90 (ID 32685312) and 300×250 (ID 32685313).
  Create units for the new `github.io/pdflover` site in the Adsterra dashboard,
  then paste each unit's `<script>` code into the matching marked slot in
  `index.html`. **Do not paste the old units' keys anywhere else, and do not
  commit ad keys to a public repo you do not control.**

## What works, what is honestly limited

Works fully in-browser: Merge, Split, Remove/Extract Pages, Rotate, Compress
(re-save), Organize (reorder), Repair / PDF to PDF/A (re-save), PDF to JPG/PNG,
JPG/PNG/Image/Scan to PDF, PDF to Text / HTML / Markdown, Text / HTML to PDF,
PDF to Word / Excel / PowerPoint (text-based), Word / Excel / PowerPoint to PDF,
EPUB to PDF, PDF to EPUB, Watermark, Page Numbers, Crop, Redact, Sign (typed),
Edit (add text), PDF Forms (list + fill text fields), Compare (text), Create a
workflow (merge + re-save), Extract Images (page renders to PNG).

Honestly limited (labelled in the tool panel, never faked):
- **Protect PDF** — real password encryption is not possible in a web page.
  The tool only re-saves with metadata stripped and says so.
- **Unlock PDF** — a truly password-encrypted PDF cannot be unlocked here.
- **PDF to Word / Excel / PowerPoint** — text-based; layout and images are not preserved.
- **AI Summarizer** — extractive summary (first sentences), no AI model runs here.
- **Translate** — extracts text only; translation is not done in-browser.
- **OCR PDF** — the only tool that needs the internet: it lazy-loads
  Tesseract.js from a CDN on first use.
- **PDF to PDF/A** — re-save only, not a certified PDF/A conversion.
- **Extract Images** — renders each page to PNG; embedded originals are not extracted separately.

## Local test

```bash
cd pdf-lover-github
python3 -m http.server 8000
# open http://localhost:8000/ — check the console is clean, then test
# Merge (2 PDFs) and JPG to PDF with real files.
```

Total site size is about 2.1 MB (vendor libraries included).
