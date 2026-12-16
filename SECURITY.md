# Privacy and security

Use the latest build on a trusted HTTPS origin. A host supplies the code that reads your documents. Self-hosting is an option if you want to control that code.

## Data handling

- The application does not require accounts or send file contents, filenames, analytics or crash reports to a server. Your host can still observe normal requests for the app and its static resources.
- Originals, previews and edit history are scoped to the open tab. Clear session releases FileKit’s references and temporary download URLs. This does not erase files saved via your browser, operating-system swap, clipboard contents or copies held by extensions.
- Favorites and theme are stored in local storage. Explicitly saved workflow settings are in IndexedDB. Workflow names and parameters are visible to anyone using that browser profile. Check names before sharing exported workflow JSON.
- The offline cache holds public application resources. Use the browser’s clear-site-data controls to remove saved preferences, workflows and cached assets.
- FileKit previews PDF pages without opening document links or running embedded application scripts. Treat inputs as untrusted. An exported document may retain links, scripts, hidden layers, attachments or identifying information. Never treat crop or metadata removal as secure redaction.

## Reporting a problem

Use private vulnerability reporting on the repository if enabled. Otherwise contact the maintainer privately before disclosing details. Include your browser version, operating system, build identifier, operation and a minimal synthetic example. Keep confidential documents, screenshots, paths and personal data out of issue reports.

Offline readiness checks the active worker's expected cache inventory; it is not a guarantee against later browser eviction. A waiting update does not force an open tab to reload. Save or finish your documents before closing tabs to activate an update. Workflow renames use a single local transaction; failed writes do not intentionally replace the old workflow. Storage-denied preferences may be temporary.
