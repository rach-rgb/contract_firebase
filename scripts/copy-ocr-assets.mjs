// Copies the OCR engine (worker, wasm core, English model) into public/ocr so
// the browser loads them from our own origin instead of a CDN.
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const out = join(process.cwd(), "public", "ocr");
mkdirSync(out, { recursive: true });

const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));

cpSync(join(pkgDir("tesseract.js"), "dist", "worker.min.js"), join(out, "worker.min.js"));

const coreDir = pkgDir("tesseract.js-core");
for (const f of readdirSync(coreDir)) {
  if (f.endsWith("-lstm.wasm.js")) cpSync(join(coreDir, f), join(out, f));
}

cpSync(
  join(pkgDir("@tesseract.js-data/eng"), "4.0.0_best_int", "eng.traineddata.gz"),
  join(out, "eng.traineddata.gz"),
);
console.log("OCR assets copied to public/ocr");
