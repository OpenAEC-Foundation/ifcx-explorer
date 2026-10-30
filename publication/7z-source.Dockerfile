# Build the browser ES-module pair from supplied sources; no dead upstream download.
FROM emscripten/emsdk:4.0.10
COPY sources/7zip/ /7z-src/
COPY sources/7z-wasm/ /app/
COPY reference/publication/build-7z.py /app/build-source.py
WORKDIR /app
RUN python3 build-source.py
