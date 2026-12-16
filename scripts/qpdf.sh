#!/usr/bin/env bash
# Requires Emscripten 4.0.20, CMake 3.31 and Ninja.
set -euo pipefail
src="$(realpath "${1:?Pass the path to an upstream qpdf checkout}")"
test "$(git -C "$src" rev-parse HEAD)" = 004d625cca66c7686d732b153e8f116c84753b02
emcc --version | head -1 | grep -F '4.0.20'
embuilder build zlib libjpeg
# Normalize __FILE__ in diagnostic strings to the original build's source root.
export CXXFLAGS="-fexceptions -Oz -ffile-prefix-map=$src=/workspace/scratch/qpdf"
emcmake cmake -G Ninja -S "$src" -B "$src/build" -DBUILD_SHARED_LIBS=OFF -DUSE_IMPLICIT_CRYPTO=OFF -DREQUIRE_CRYPTO_NATIVE=ON
cmake --build "$src/build" --target libqpdf --parallel 2
em++ -fexceptions -Oz -std=c++20 -I"$src/include" "$src/qpdf/qpdf.cc" "$src/build/libqpdf/libqpdf.a" \
 -sUSE_LIBJPEG -sUSE_ZLIB -sMODULARIZE -sENVIRONMENT=worker -sALLOW_MEMORY_GROWTH -sDYNAMIC_EXECUTION=0 \
 -sSTACK_SIZE=4194304 -sEXPORTED_RUNTIME_METHODS=callMain,FS -o vendor/qpdf.mjs
