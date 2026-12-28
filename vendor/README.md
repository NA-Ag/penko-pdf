# Local browser library
pdf-lib 1.17.1 · MIT · see LICENSE.md.
The unmodified dist/pdf-lib.min.js and licence were extracted from the npm package after checking its SHA-512 integrity against the npm registry. The build embeds the library and notice. No network connection is used at runtime.

## Offline OCR
The standalone build includes tesseract.js 6.0.1 and tesseract.js-core 6.0.0 (Apache-2.0) and the 4.0.0_best_int model files from @tesseract.js-data/eng and @tesseract.js-data/spa 1.0.0. Both data packages declare MIT. The underlying Tesseract language data is attributed under Apache-2.0. Archives were checked against their SHA-512 npm registry metadata. The worker initialization adapter in build.cjs uses each supplied object's language code for initialization and the compressed bytes for loading. No language download or persistent OCR cache is used.


## PDF.js and jsPDF
pdfjs/ holds PDF.js 4.0.379 (Apache-2.0) and jspdf/ holds jsPDF 4.2.1 (MIT), unmodified from their npm packages. The build removes the trailing module export from the PDF.js worker.
