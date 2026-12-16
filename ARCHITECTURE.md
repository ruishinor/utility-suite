# Public implementation and build notes

FileKit is a static browser application. See the [README](README.md) for supported operations, deployment and limitations, and [security notes](SECURITY.md) for data handling. Build and deployment do not require a conversion server.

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

