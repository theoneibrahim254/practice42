const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const output = path.join(root, "dist");
const publicFiles = [
  "snake.html",
  "dec.html",
  "electronics.html",
  "kitchen.html",
  "watches.html",
  "deals.html",
  "about.html",
  "contact.html",
  "search.html",
  "shop.css",
  "shop.js",
];

for (const file of publicFiles) {
  const source = path.join(root, file);
  if (!fs.existsSync(source)) {
    throw new Error(`Missing storefront file: ${file}`);
  }
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const file of publicFiles) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}
fs.copyFileSync(path.join(root, "dec.html"), path.join(output, "index.html"));

console.log(`Built the Everyday storefront into ${output}.`);
