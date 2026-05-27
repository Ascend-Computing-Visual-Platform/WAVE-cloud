import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkgRoot = path.join(frontendRoot, "node_modules/@fortawesome/fontawesome-free");
const outRoot = path.join(frontendRoot, "public/fontawesome");
const webfontsOut = path.join(outRoot, "webfonts");

fs.mkdirSync(webfontsOut, { recursive: true });

for (const file of fs.readdirSync(path.join(pkgRoot, "webfonts"))) {
  fs.copyFileSync(
    path.join(pkgRoot, "webfonts", file),
    path.join(webfontsOut, file),
  );
}

let css = fs.readFileSync(path.join(pkgRoot, "css/all.min.css"), "utf8");
css = css.replaceAll("../webfonts/", "/fontawesome/webfonts/");
fs.writeFileSync(path.join(outRoot, "all.min.css"), css);

console.log("Copied Font Awesome webfonts to public/fontawesome/");
