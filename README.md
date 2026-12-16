# FileKit

Free PDF and image tools for a browser. Select files, paste a screenshot or drop documents into the page. Review the result, download a copy or keep editing in the same tab.

FileKit runs locally with no accounts, uploads, ads, analytics, server conversion or third-party runtime requests. It is a working project name. Brand and domain availability have not been verified.

A product by [Holf Services](https://holf.services/). See [SimpleUtility](https://holf.services/en/simpleutility/) for other tools, or [get in touch](https://holf.services/en/contact/) with questions and feedback. The app includes an FAQ covering local processing, supported formats, offline use, compression limits and saved preferences.

## Appearance

Use the Appearance menu to choose Slate & Blue (default) or Services Burgundy, separately from System, Light or Dark mode. Preferences are saved locally when browser storage is available. Existing valid light/dark preferences are retained.

## What you can do

- **Quick tools** — Search for a task, such as “combine photos” or “small enough to email”. Star frequently used tools.
- **Workspace** — Mix PDFs, JPEG, PNG and WebP images. Move, duplicate, rotate, trim, delete and insert pages. Fit pages to A4 or US Letter. Inspect properties and text presence. Undo or redo edits and compare the output with its source.
- **Export** — Merge, split or extract pages, remove supported metadata, create PDF or image copies, resize images and try a target size. Review multi-file results individually or download a ZIP.
- **Workflows** — Use one of five templates or build your own ordered steps. Importing JSON opens an editor. Review the settings before saving or running. The default output is a single PDF unless an image output step is present.

For example, open a CV and two phone photos. Select the page you want to move, then use the arrow buttons or drag it to its new position. Choose **Compress to a target**, enter the portal limit and select **Review export**. Check the text and photos side by side. If the best result exceeds the limit, try splitting the selected pages into separate PDFs or changing the quality setting. Splitting from the result keeps your selected page order, compression target and other export settings. The ZIP archive itself may exceed the per-file limit.

### Page ranges and keyboard shortcuts

Page numbers refer to the current order, starting at 1. Enter `1,3-5` to keep those four pages. Choose **Custom groups** and enter `1-3;4,6;5` to make three documents. The export summary shows the number of output pages and files before processing; invalid ranges are flagged next to the field. The comparison shows the original page (before FileKit edits) beside the exported page.

| Action | Shortcut |
| --- | --- |
| Focus tool search | / |
| Select all pages | Ctrl or Command + A |
| Rotate selection clockwise | R |
| Remove selected pages | Delete |
| Undo | Ctrl or Command + Z |
| Redo | Ctrl or Command + Shift + Z, or Ctrl + Y |

Use the checkboxes for multiple selections. Shift-click selects a range. The move buttons reposition the active page. Changes are kept in the tab until you reload or clear the session. Download anything you want to keep.

## Run locally

Use Node.js 24 and npm. The repository includes the pinned qpdf WebAssembly build.

```sh
npm ci
npm run dev
```

For a production build and offline testing, run the following commands.

```sh
npm run build
npm run preview
```

Open the printed localhost address. The development server supports hot reloading. The production build enforces the content security policy and installs the offline worker.

## Self-hosting

Serve the contents of `dist/` from a static HTTPS origin or localhost. A subdirectory such as `/filekit/` works with a trailing slash. Use an index document of `index.html` and serve `.mjs` and `.js` as JavaScript, `.wasm` as `application/wasm`, and `.webmanifest` as `application/manifest+json`. No API server, environment variables, rewrite rules or external CDN are required.

Publish the build as a unit. Revalidate the HTML, service worker and resources without content hashes. Long-lived immutable caching is appropriate for hashed assets. Keep the previous hashed assets available during deployment so existing tabs can finish their work. Close open tabs to activate a pending offline update.

On the first visit allow the app to finish downloading. Look for **Ready offline** in the footer before disconnecting; the active worker checks that its expected cache resources are present. If offline setup is unavailable, check storage settings and reload while connected after saving any open work. Browser storage may be cleared by the user or operating system. Installation is optional. Use the browser’s install command where available or Add to Home Screen in Safari. Opening the HTML directly from disk does not support module workers.

## Verification

```sh
npm test
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run e2e
```

Install the native qpdf and Poppler command-line tools (`qpdf` and `poppler-utils` on Debian/Ubuntu; `qpdf` and `poppler` with Homebrew) and make them available on PATH before running the browser tests. The suite checks PDF downloads using native qpdf, compares extracted text using pdftotext, and uses pdfsig, pdftoppm and pdfinfo for representative signature, rendering and link checks.

The automated suite uses synthetic documents, generated in memory except for a committed signed test fixture (a self-signed test certificate, with no private key or personal data). It exercises Chromium, Firefox and WebKit, including narrow/landscape layouts, emulated touch where supported (and narrow-screen pointer input otherwise), keyboard navigation and editing, focus, axe checks and offline processing. These automated checks do not certify accessibility or physical-device behavior. See [contributing](CONTRIBUTING.md) for manual release checks.

## Boundaries

- Use a current browser with JavaScript, WebAssembly, workers and canvas support. Available memory and browser image encoding support vary. The app stops oversized raster operations when their canvas would exceed 48 million pixels. Reduce DPI or the longest edge if needed.
- Compression measures actual bytes. One MB means 1,000,000 bytes. A limit applies to each exported file before ZIP packaging. A smaller result is not always achievable. PDF compression keeps text and vectors and may re-encode embedded images. PDF-to-image export explicitly rasterizes pages.
- Encrypted files require an unencrypted input copy. Recognized signature fields, interactive forms and scripted actions prevent export. Detection has limits. Reassembling pages can affect annotations, bookmarks, attachments, document structure and accessibility tags.
- PDF metadata removal clears standard information entries except the modification date and removes catalog XMP. It cannot remove all identifying information. Cropping can leave hidden content in the file. Neither operation provides permanent redaction.
- This release covers PDF and still images. OCR, Office conversion, editing existing PDF text, verified sanitization and a native companion remain future work.

Read the [privacy and security notes](SECURITY.md) and [public build notes](ARCHITECTURE.md).

## License and acknowledgments

FileKit is licensed under [Apache-2.0](LICENSE). Third-party libraries retain their licenses. The distribution includes `NOTICE.txt`, PDF.js resource licenses and local fonts. The qpdf build includes zlib and the Independent JPEG Group’s library. This software is based in part on the work of the Independent JPEG Group.
