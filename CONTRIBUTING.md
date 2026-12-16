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
