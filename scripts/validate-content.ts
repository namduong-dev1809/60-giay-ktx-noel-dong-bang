import { readFileSync } from "node:fs";
import { CONTENT_FILES, validateContent } from "../src/validate.ts";
import type { RawContent } from "../src/validate.ts";

const raw = {} as RawContent;
const broken: string[] = [];
for (const name of CONTENT_FILES) {
  try {
    raw[name] = JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url), "utf8"));
  } catch (e) {
    broken.push(`${name}.json: ${(e as Error).message}`);
  }
}
const { errors, warnings } = broken.length ? { errors: broken, warnings: [] } : validateContent(raw);
for (const w of warnings) console.warn(`CẢNH BÁO  ${w}`);
for (const e of errors) console.error(`LỖI       ${e}`);
console.log(errors.length ? `\nContent có ${errors.length} lỗi.` : `Content hợp lệ (${warnings.length} cảnh báo).`);
process.exitCode = errors.length ? 1 : 0;
