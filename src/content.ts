import balance from "../content/balance.json";
import endings from "../content/endings.json";
import events from "../content/events.json";
import items from "../content/items.json";
import room from "../content/room.json";
import opening from "../content/opening.json";
import quiet from "../content/quiet.json";
import type { Content } from "./types.ts";
import { validateContent } from "./validate.ts";

const raw = { items, events, endings, balance, room, quiet, opening };
export const contentErrors = validateContent(raw).errors;
export const content = raw as unknown as Content; // chỉ dùng khi contentErrors rỗng
