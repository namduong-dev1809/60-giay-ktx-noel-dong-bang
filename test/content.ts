import { readFileSync } from "node:fs";
import type { Content } from "../src/types.ts";

const load = (name: string) => JSON.parse(readFileSync(new URL(`../content/${name}.json`, import.meta.url), "utf8"));
/** Bản mới mỗi lần gọi, test sửa thoải mái. */
export const realContent = (): Content => ({ items: load("items"), events: load("events"), endings: load("endings"), balance: load("balance"), room: load("room"), quiet: load("quiet"), opening: load("opening") });
