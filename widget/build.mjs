import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const template = readFileSync(join(here, "template.html"), "utf8");
const logic = readFileSync(join(here, "logic.mjs"), "utf8").replace(/^export /gm, "");

const MARKER = "<!-- LOGIC -->";
if (!template.includes(MARKER)) throw new Error("template.html에 " + MARKER + " 자리가 없습니다");

mkdirSync(join(here, "dist"), { recursive: true });
writeFileSync(join(here, "dist", "index.html"), template.replace(MARKER, () => `<script>\n${logic}</script>`));
console.log("built widget/dist/index.html");
