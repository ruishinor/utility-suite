# Contributing to FileKit

Keep everyday tasks free, accessible and usable offline. Propose tools that help people prepare, inspect, convert or exchange files. Prefer plain-language explanations of output limitations.

## Development

Use Node.js 24 and `npm ci`. Run `npm run dev` for development. Before submitting a change run `npm run format`, `npm test`, `npm run build` and `npm run e2e`. See the README for browser and independent PDF checker installation.

Keep document handling behind shared engines. Use the same operation for quick tools, workspace actions and workflows. Keep original bytes immutable. Validate imported configuration, document new formats and omit document references from shared recipes. Add tests for malformed input and the fidelity of downloaded results.

## Release checks

1. Build from a clean checkout and review dependency licenses, npm advisories and upstream advisories for vendored engines. Verify the qpdf checksums. Refresh the binary and notices together when appropriate.
2. Serve the production build, wait for offline readiness, disconnect and repeat a multi-file operation after reloading. Check network traffic and persistent storage for document identifiers or content.
3. Test keyboard, touch, light and dark themes, zoom, focus order, error messages and screen reader announcements. Include real mobile devices where available.
4. Check exported samples with independent local tools such as `qpdf --check`, `pdfinfo`, `pdftotext` and `pdftoppm`. Compare page order, text presence, rotation, annotations, clipping and paper sizes with the source. Test both reachable and impossible size targets.
5. Exercise cancellation and storage failures. Test encrypted, signed and form-bearing documents without sharing private files. Confirm no unsupported operation reports success.

## Publication boundary

This is a public product repository. Keep restricted research, internal architecture decisions, incident evidence and private document samples in access-restricted storage outside this checkout. Only publish approved product documentation, implementation, synthetic fixtures and necessary attribution. Do not put restricted material in commits, PRs, issues, CI logs, artifacts, screenshots, releases or deployment inputs. Before committing or publishing, run `npm run check:publication` and review staged content and build inputs; the path check is an advisory defense, not an access control or content classifier. Keep private material out of the checkout even when ignored.

## Deployment control

Routine changes use GitHub Actions. `vercel.json` disables automatic Git-triggered deployments; request a deliberate deployment only for an approved release or when a deployed review is necessary. Keep the current production deployment available for rollback. Do not reconnect, promote, redeploy or change provider billing as part of routine qualification.

## Accessibility and device qualification

Automated browser tests are a baseline, not a certification. Before a broad release, use a locally served production build or an explicitly approved deployment of the same revision. Localhost works for desktop testing; use a trusted HTTPS origin for a physical phone, including offline/PWA testing. Record the revision, OS, browser, input modality, sample and outcome privately; use only synthetic or non-sensitive documents.

- On physical Android Chrome and iPhone Safari, repeat file selection from device storage, adding files, selecting and moving pages without drag, rotation, export/download/open in a PDF reader, offline reload, and installed home-screen operation. Repeat a failed input and a cancelled export. Verify clipboard intake where the OS/browser supports file paste.
- On desktop Chrome/Edge/Firefox and macOS Safari where available, repeat keyboard-only navigation, file selection, page edits, settings, export and error recovery. Verify visible focus, no keyboard trap and meaningful focus after closing dialogs or changing views.
- With VoiceOver on iOS/macOS and TalkBack on Android, and NVDA or another desktop screen reader where available, verify landmarks, control names, selected page counts, menu choices, progress, errors, result review and download. Canvas previews do not expose complete PDF content to assistive technology; inspect the source/output in an accessible PDF reader.
- Verify 200% browser zoom, reflow at 320 CSS pixels, portrait/landscape, light/dark and larger system text. Confirm controls remain reachable and touch targets do not overlap. Browser emulation is not evidence of native file picker, installed PWA, OS download or assistive-technology behavior.

## Workflow usability qualification

Use a production build of the candidate and representative non-sensitive documents. Ask participants unfamiliar with FileKit to complete these tasks without coaching: combine a CV and attachment in a chosen order; meet a stated per-file upload limit and recover from an impossible target; resize photos; extract specified pages; and inspect/remove supported metadata. Include a deliberately incorrect range and a multi-file download. Record completion, incorrect output, help needed, recovery, steps and elapsed time privately. Inspect the downloaded file, not just the interface. Do not collect document contents, names or participant identifiers in public issues, telemetry or CI. Automated scenario tests verify functional contracts, not human task-completion rates.

The browser suite also retrieves four small public upstream qpdf example files at a pinned Git commit and verifies their blob identities before use. This requires test-runner network access to raw.githubusercontent.com; FileKit itself does not fetch these documents. Independent Poppler raster/text checks cover selected output content. These examples supplement, but do not replace, heterogeneous everyday documents and physical-device/human qualification.
