# Release preparation

FileKit is a working name and the repository is a development baseline. A passing build or local package is not authorization to publish, promote, enable search indexing or announce a beta.

## Prepare an identifiable candidate

Use an exact clean Git revision, Node 24 and npm. Run npm ci, npm audit --omit=dev --audit-level=high, npm test and npm run release:package. Run the browser suite against the production build as described in the README. The normal verification workflow checks publication paths, vendored checksums, dependencies, unit tests, the build, release packaging and browser behavior.

The packaging command builds afresh and produces a local ZIP plus JSON checksum manifest under the ignored release-output directory. The archive contains only the static distribution, including notices and the offline worker. The manifest identifies the Git revision, package version, worker revision, archive checksum and every file checksum. The script verifies that the worker matches the distribution and the ZIP round-trips byte-for-byte. It does not sign the archive or certify reproducible builds across machines. The packaging script requires npm invocation, a clean checkout before and after the build, and a matching source revision. It always rebuilds before packaging. Do not publish these files automatically. Move an existing candidate package to an approved location before rebuilding the same revision.

## Release gate

Use the existing contributing and security documentation. Before public beta, record approval and actual evidence for:

- Correctness: canonical revision, passing checks, heterogeneous non-sensitive PDF and image samples and independently inspected output.
- Local processing and resilience: network/storage boundaries, offline behavior, failure recovery and updates.
- Human qualification: physical Android and iPhone, desktop browsers, assistive technology, zoom/reflow and representative uncoached workflows.
- Publication: review source, generated resources and release contents; restricted research and evidence stay outside the public repository. Resolve any outstanding historical disclosure through the authorized procedure.
- Distribution: approved name, canonical HTTPS origin, deployment approval, rollback target, current version and private security-reporting route.
- Maintenance: verify current dependency and vendored engine advisories, maintain notices and record a responsible maintainer. Never send real documents or personal details to a public issue.

Unresolved items are recorded privately. A failed or unavailable CI gate is not a passing test. A production alias must not be moved merely to verify a routine code change.

## Search eligibility and hosting

The default build contains a static noindex directive. Keep preview and alternate hosts excluded. The current application uses a single shell with fragment navigation; do not publish a sitemap of fragment routes. There is no approved canonical domain yet. Do not invent one or remove noindex using client-side JavaScript. Noindex is not authentication or a confidentiality boundary.

At an authorized launch, revise the source/build policy together, publish only approved useful content and the real canonical URL, and keep noncanonical environments excluded using host-level controls. Verify HTTP status, final HTML, robots directives, canonical and redirects, mobile behavior and actual resource loading. Search submission and indexing are separate from release; no ranking or index coverage is guaranteed.

## Deliberate release and recovery

1. Qualify the exact candidate locally or on an explicitly approved secure review origin. Record the previous known deployment and source revision before changing aliases. Keep previous hashed assets available until open sessions finish.
2. Only after approval, create the intended version/tag and release notes for the validated source, publish its verified package if appropriate, and deploy the entire distribution as a unit. Automatic Git-triggered Vercel builds remain disabled. Never publish a private qualification report.
3. Read back the actual deployment revision and canonical alias. Exercise the live app with synthetic files: open, edit, export and inspect the result; verify browser console, network boundary, asset headers, offline setup and reload. Do not claim readiness from a hosting READY status alone.
4. If rollback is necessary, restore the previously qualified distribution/alias and verify it. Existing service-worker clients may retain a different revision until tabs close and the cache updates. Ask users to save open documents before closing/reopening or clearing site data. Never purge user workflows silently.
5. Record live smoke results, limitations, rollback disposition and a subsequent search/distribution review privately. No analytics, accounts or tracking are required for the baseline.

Repository administration: enforce pull requests and the existing Verify FileKit / check status on main after verifying the actual check context and availability. Protect against force pushes and deletion; keep review requirements proportionate to the maintainer model. Do not weaken a required check to work around an infrastructure failure.
