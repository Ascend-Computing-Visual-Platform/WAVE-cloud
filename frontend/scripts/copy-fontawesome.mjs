import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkgRoot = path.join(frontendRoot, "node_modules/@fortawesome/fontawesome-free");
const outRoot = path.join(frontendRoot, "public/fontawesome");
const webfontsOut = path.join(outRoot, "webfonts");

function writeIfChanged(dest, content) {
  if (fs.existsSync(dest)) {
    const existing = fs.readFileSync(dest);
    const next = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    if (existing.equals(next)) {
      return false;
    }
  }
  fs.writeFileSync(dest, content);
  return true;
}

fs.mkdirSync(webfontsOut, { recursive: true });

let copied = 0;
for (const file of fs.readdirSync(path.join(pkgRoot, "webfonts"))) {
  const src = path.join(pkgRoot, "webfonts", file);
  const dest = path.join(webfontsOut, file);
  if (writeIfChanged(dest, fs.readFileSync(src))) {
    copied += 1;
  }
}

let css = fs.readFileSync(path.join(pkgRoot, "css/all.min.css"), "utf8");
css = css.replaceAll("../webfonts/", "/fontawesome/webfonts/");
if (writeIfChanged(path.join(outRoot, "all.min.css"), css)) {
  copied += 1;
}

if (copied > 0) {
  console.log(`Copied Font Awesome webfonts to public/fontawesome/ (${copied} updated)`);
}
