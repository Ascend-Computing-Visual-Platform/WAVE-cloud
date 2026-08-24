import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkgRoot = path.join(frontendRoot, "node_modules/@fortawesome/fontawesome-free");
const outRoot = path.join(frontendRoot, "public/fontawesome");

/**
 * Font Awesome 已子集化：subset.css + 子集 woff2 由
 * scripts/generate-fa-subset.mjs + scripts/build-fa-subset.mjs 生成并提交。
 * 这里只做兜底：若子集不存在（如未生成时），回退拷贝全量字体。
 */
const subsetMarker = path.join(outRoot, "subset.css");
if (fs.existsSync(subsetMarker)) {
  console.log("Font Awesome 子集已就绪（subset.css），跳过全量拷贝");
  process.exit(0);
}

console.log("Font Awesome 子集不存在，回退为全量拷贝（开发期）");
fs.mkdirSync(path.join(outRoot, "webfonts"), { recursive: true });

let copied = 0;
for (const file of fs.readdirSync(path.join(pkgRoot, "webfonts"))) {
  const src = path.join(pkgRoot, "webfonts", file);
  const dest = path.join(outRoot, "webfonts", file);
  fs.copyFileSync(src, dest);
  copied += 1;
}

let css = fs.readFileSync(path.join(pkgRoot, "css/all.min.css"), "utf8");
css = css.replaceAll("../webfonts/", "/fontawesome/webfonts/");
fs.writeFileSync(path.join(outRoot, "all.min.css"), css);
copied += 1;

console.log(`Copied Font Awesome webfonts to public/fontawesome/ (${copied} updated)`);
