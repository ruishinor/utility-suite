# Architecture

FileKit is a static React and TypeScript application. Hash routes keep navigation independent of the web server. All three modes share a Zustand session and the same export path.

## Why an independent interface

[PDF24’s application guide](https://help.pdf24.org/en/job-application-documents-as-one-pdf/) illustrates the value of ordering mixed documents and continuing into compression. [BentoPDF](https://github.com/alam00000/bentopdf) demonstrates in-browser processing, target-size compression and a visual workflow builder. Its application is AGPL-licensed and uses externally delivered components by default. [Stirling PDF](https://github.com/Stirling-Tools/Stirling-PDF) demonstrates progressive previews and workflow suggestions. Its license has exceptions for several engine and processing directories.

FileKit uses independent application code under Apache-2.0. It uses shared open-source document engines directly and serves its own assets. Linear recipes keep common operations accessible without a graph editor. No product code, product branding or hosted processing is required from the reference applications.

## Processing

1. Intake checks file signatures and attempts decoding. PDF.js inspects pages, text presence, basic properties and feature flags. The viewer renders to canvas. It does not embed PDFs or run document scripts.
2. SourceFile holds the original File. Each Page has a unique instance ID, a source reference and a one-based source index. Selection and reversible transforms are independent of source bytes. History retains up to 80 previous edit frames in memory.
3. Tool definitions provide catalog entries, search terms and accepted source categories. Presets configure shared settings. Version 1 recipes compile into page operations and export settings. Each recipe applies to the open pages or the incoming batch. IndexedDB holds only explicitly saved recipes.
4. The workspace renders the current page and near-visible thumbnails. Off-screen thumbnail canvases are released. PDF.js parses in its own worker. Local time-consuming PDF writes, PDF image assembly and ZIP packaging use dedicated workers. A cancelled worker is terminated and its virtual filesystem discarded.
5. qpdf combines page selections using internal numbered paths. pdf-lib builds image pages and applies rotations, clipping and paper geometry. qpdf removes supported properties and tests lossless optimization followed by decreasing JPEG quality settings. Every candidate starts from the same assembled document. The original remains a candidate, and the first successful quality level within the limit wins. Otherwise the smallest measured candidate is presented.
6. Export checks page count, geometry and retained text presence with PDF.js. Images are decoded again for dimension checks. The user reviews the result before downloading. These checks do not establish semantic equivalence or compliance.

## Rebuilding the PDF engine

The checked-in worker module and binary are built from [qpdf at revision 004d625](https://github.com/qpdf/qpdf/commit/004d625cca66c7686d732b153e8f116c84753b02), which contains upstream fixes after 12.4.3. The [qpdf-wasm project](https://github.com/neslinesli93/qpdf-wasm) informed the build approach. This project compiles upstream qpdf directly using Emscripten ports for zlib 1.3.1 and IJG JPEG 9f.

Use Linux, Emscripten 4.0.20, CMake 3.31.6, Ninja 1.11.1 and a clean source checkout. Activate the Emscripten environment, then run these commands from the FileKit root.

```sh
git clone https://github.com/qpdf/qpdf.git ../qpdf
git -C ../qpdf checkout --detach 004d625cca66c7686d732b153e8f116c84753b02
bash scripts/qpdf.sh ../qpdf
sha256sum -c vendor/SHA256SUMS
```

The build needs network access on first use for Emscripten’s checksum-pinned ports. The versioned script restricts the runtime to workers and disables dynamic code generation. Review any binary differences before updating checksums and notices. Ordinary builds use the bundled artifacts and require no C++ toolchain.

## Offline behavior

The build generates a service worker from the complete local asset inventory. Its cache name includes the registration scope and a content digest. Only the enumerated GET resources are served from that cache. App assets can be cached independently of an open file. Incoming documents and generated object URLs never enter the service worker cache.
