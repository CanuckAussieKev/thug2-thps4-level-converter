// (round CAREERUI) What THPS4's menus showed of its career besides the goals, for the ported career's screens:
//   - its secrets shop (secrets_menu.qb: create_secrets_menu's BUY SECRETS - Levels, Skaters, Cheats, Clothes, Decks,
//     Movies -, each list's items with their prices and descriptions - secret_types / secret_levels ...; secret_bought,
//     turn_bought_cheat_on and play_bought_movie say what buying one does; round CAREERPLAY: the rows that open a screen
//     of the game's own instead of their list - Clothes and Decks: secretsMenuRows);
//   - its pro challenge's opening on the level select (gamemenu.qb level_select_pro_challenge_info - where each pro's
//     challenge is - and goal_utilities.qb points_to_pro_challenge, the goal points that open them);
//   - its level select's words for a level waiting for others (gamemenu.qb level_select_menu_level_info PreReq_message).
// Read from THPS4's own scripts; the career's json carries them (the pipeline's ported_careers.ts CareerShop / GoalTier /
// CareerLevel).

import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

interface FileSource {
    data: Buffer;
    label: string;
}

export interface ShopItem {
    name: string;
    price: number;
    description: string;
    kind: "level" | "skater" | "cheat" | "movie" | "none";
    level?: string;
    skater?: string;
    name2?: string;
    total_cash?: number;
    cheat?: string;
    cheat_off?: string;
    movie?: string;
}
export interface ShopList {
    title: string;
    items: ShopItem[];
    // (round CAREERPLAY) a row of create_secrets_menu that opens a screen of the game's own instead of its list
    // (secrets_menu_exit new_script=<script>: Clothes - launch_secret_gear, Decks - launch_secret_decks from_secrets): the
    // script and the bare names it is passed
    opens?: { script: string; flags: string[] };
}
export interface CareerShop {
    title: string;
    lists: ShopList[];
    source: string;
    // (round CAREERPLAY) the global the shop holds 1 while it is open (create_secrets_menu's `change in_secrets_menu=1`,
    // secrets_menu_exit's 0 when no screen is opened from it): the screens opened from it read it to come back to it
    menu_global?: string;
}

const SECRETS = "secrets_menu.qb";
const GAMEMENU = "gamemenu.qb";
const GOAL_UTILITIES = "goal_utilities.qb";
// (secret_can_buy_item: the final secret skater is for sale only once $100000 has been earned in all -
// GoalManager_GetCash total; its list line is name2 until then)
const FINAL_SECRET_SKATER = "jenna";
const FINAL_SECRET_TOTAL = 100000;

function sourceOf(files: readonly FileSource[], label: string): scriptPort.Source | null {
    const file = files.find((f) => f.label === label);
    return file ? new scriptPort.Source(file.data, file.label) : null;
}

const textOf = (source: scriptPort.Source, v: qb.QbValue | undefined): string =>
    v instanceof Name ? (source.names.get(v.value) ?? "") : typeof v === "string" ? v : "";
// A QB string's line breaks ("\n" in it) as the menus' text keeps them: a space (one line per item in the list, the
// description its own block).
const oneLine = (text: string): string =>
    text.replaceAll("\\n", " ").replaceAll("\n", " ").replace(/ {2,}/g, " ").trim();

// What a script's `case <flag>` branches do: for each flag (the names in `flags`) the global flags it sets / unsets
// (SetGlobalFlag / UnSetGlobalFlag flag=<x>) and the string it gives (play_bought_movie's movie_file).
interface CaseEffect {
    set: string[];
    unset: string[];
    text: string | null;
}
function caseEffects(source: scriptPort.Source, script: string, flags: ReadonlySet<number>): Map<number, CaseEffect> {
    const out = new Map<number, CaseEffect>();
    const toks = source.scripts.get(checksum(script)) ?? [];
    const setGlobal = checksum("SetGlobalFlag");
    const unsetGlobal = checksum("UnSetGlobalFlag");
    const flagKey = checksum("flag");
    let current: CaseEffect | null = null;
    let pending: "set" | "unset" | null = null;
    for (const tok of toks) {
        const name = tok.name();
        if (name !== null && flags.has(name)) {
            current = { set: [], unset: [], text: null };
            out.set(name, current);
            pending = null;
            continue;
        }
        if (current === null) continue;
        if (name === setGlobal) pending = "set";
        else if (name === unsetGlobal) pending = "unset";
        else if (name !== null && name !== flagKey && pending !== null) {
            current[pending].push(source.names.get(name) ?? "");
            pending = null;
        } else if (tok.t === 0x1b && current.text === null) {
            current.text = tok.p.toString("latin1").replace(/\0+$/, "");
        }
    }
    return out;
}

// (round CAREERPLAY) What create_secrets_menu's rows do besides opening a list (create_secrets_sub_menu index=<n>): the
// rows whose choice passes new_script (secrets_menu_exit runs it - a screen of the game's own), by the list index they
// pass; and the global the menu sets to 1 as it opens (`change <global>=1`).
const SECRETS_MENU = "create_secrets_menu";
export function secretsMenuRows(source: scriptPort.Source): {
    opens: Map<number, { script: string; flags: string[] }>;
    menuGlobal: string | undefined;
} {
    const toks = source.scripts.get(checksum(SECRETS_MENU)) ?? [];
    const opens = new Map<number, { script: string; flags: string[] }>();
    const text = (n: number): string => source.names.get(n) ?? "";
    const [index, newScript, change] = ["index", "new_script", "change"].map(checksum) as [number, number, number];
    let menuGlobal: string | undefined;
    // (each structure's `key=value` names and numbers and its bare names, innermost first)
    const frames: { values: Map<number, number>; bare: number[] }[] = [];
    for (let i = 0; i < toks.length; i++) {
        const tok = toks[i]!;
        if (tok.t === 0x03) {
            frames.push({ values: new Map(), bare: [] });
            continue;
        }
        if (tok.t === 0x04) {
            const frame = frames.pop();
            const script = frame?.values.get(newScript);
            const at = frame?.values.get(index);
            if (frame !== undefined && script !== undefined && at !== undefined && !opens.has(at))
                opens.set(at, { script: text(script), flags: frame.bare.map(text) });
            continue;
        }
        const name = tok.name();
        if (name === null) continue;
        const next = toks[i + 1];
        const value = toks[i + 2];
        if (frames.length === 0) {
            // (`change <global>=1`, the first at the script's top level)
            if (name === change && menuGlobal === undefined && next?.name() !== null && toks[i + 2]?.t === 0x07) {
                const v = toks[i + 3];
                if (v?.t === 0x17 && v.p.readInt32LE(0) === 1) menuGlobal = text(next!.name()!);
            }
            continue;
        }
        const frame = frames.at(-1)!;
        if (next?.t === 0x07 && value !== undefined) {
            // (a name or number value read here; a structure's brace is the next token's turn)
            if (value.t === 0x16) frame.values.set(name, value.name()!);
            else if (value.t === 0x17) frame.values.set(name, value.p.readInt32LE(0));
            i += value.t === 0x16 || value.t === 0x17 ? 2 : 1;
        } else frame.bare.push(name);
    }
    return { opens, menuGlobal };
}

// THPS4's secrets shop. `levelOf`: THPS4's level flag (lower case, LEVEL_UNLOCKED_CNV) -> the career level's name; a
// level item whose level isn't in the career is left out (listed in `leftOut`).
export function secretsShop(
    files: readonly FileSource[],
    levelOf: ReadonlyMap<string, string>,
    leftOut: { what: string; reason: string; source: string }[] = [],
): CareerShop | null {
    const source = sourceOf(files, SECRETS);
    if (source === null) return null;
    const types = source.globals.get(checksum("secret_types"));
    if (!Array.isArray(types)) return null;
    // every list's flags first: the cheat and movie scripts are read by them
    const lists: { title: string; entries: Struct[] }[] = [];
    const flagNames = new Set<number>();
    for (const type of types) {
        if (!(type instanceof Struct)) continue;
        const array = type.get("array");
        const entries = array instanceof Name ? source.globals.get(array.value) : undefined;
        const items = Array.isArray(entries) ? entries.filter((e): e is Struct => e instanceof Struct) : [];
        for (const e of items) {
            const flag = e.get("flag");
            if (flag instanceof Name) flagNames.add(flag.value);
        }
        lists.push({ title: textOf(source, type.get("title")), entries: items });
    }
    const rows = secretsMenuRows(source);
    const cheats = caseEffects(source, "turn_bought_cheat_on", flagNames);
    const movies = caseEffects(source, "play_bought_movie", flagNames);
    const out: CareerShop = {
        title: "BUY SECRETS",
        lists: [],
        source: "THPS4 scripts/secrets_menu.qb create_secrets_menu, secret_types, secret_bought",
    };
    for (const list of lists) {
        const items: ShopItem[] = [];
        for (const e of list.entries) {
            const flag = e.get("flag");
            const flagText = textOf(source, flag).toLowerCase();
            const price = e.get("price");
            const base = {
                name: oneLine(textOf(source, e.get("name"))),
                price: typeof price === "number" ? price : 0,
                description: oneLine(textOf(source, e.get("description"))),
            };
            if (flagText === "" || flagText === "nothing" || base.price <= 0) {
                items.push({ ...base, kind: "none" });
            } else if (flagText === "skater") {
                const skater = textOf(source, e.get("skater_name")).toLowerCase();
                const name2 = e.get("name2");
                items.push({
                    ...base,
                    kind: "skater",
                    skater,
                    ...(skater === FINAL_SECRET_SKATER && typeof name2 === "string"
                        ? { name2: oneLine(name2), total_cash: FINAL_SECRET_TOTAL }
                        : {}),
                });
            } else if (levelOf.has(flagText)) {
                items.push({ ...base, kind: "level", level: levelOf.get(flagText)! });
            } else if (flag instanceof Name && cheats.get(flag.value)?.set.length) {
                const effect = cheats.get(flag.value)!;
                items.push({
                    ...base,
                    kind: "cheat",
                    cheat: effect.set[0]!,
                    ...(effect.unset.length ? { cheat_off: effect.unset[0]! } : {}),
                });
            } else if (flag instanceof Name && movies.get(flag.value)?.text) {
                items.push({ ...base, kind: "movie", movie: movies.get(flag.value)!.text! });
            } else {
                leftOut.push({
                    what: `secrets shop: ${list.title} - ${base.name}`,
                    reason: `buying it does nothing the career has (its flag ${textOf(source, flag)} opens no career level, cheat or movie)`,
                    source: "scripts/secrets_menu.qb",
                });
            }
        }
        const opens = rows.opens.get(out.lists.length);
        out.lists.push({ title: list.title, items, ...(opens === undefined ? {} : { opens }) });
    }
    if (rows.menuGlobal !== undefined) out.menu_global = rows.menuGlobal;
    return out;
}

// THPS4's pro challenge opening: points_to_pro_challenge and level_select_pro_challenge_info (pro last name -> "In the
// College"), keyed by the skater's name as the career's roster names it (the last name lower case, as
// goal_pro_last_name_checksums gives it - custom included).
export function proChallengeOpening(
    files: readonly FileSource[],
): { points_to_open: number; places: Record<string, string> } | null {
    const utilities = sourceOf(files, GOAL_UTILITIES);
    const menu = sourceOf(files, GAMEMENU);
    if (utilities === null || menu === null) return null;
    const points = utilities.globals.get(checksum("points_to_pro_challenge"));
    const info = menu.globals.get(checksum("level_select_pro_challenge_info"));
    if (typeof points !== "number" || !(info instanceof Struct)) return null;
    const places: Record<string, string> = {};
    for (const [key, value] of info.entries) {
        if (key === null || !(value instanceof Struct)) continue;
        const text = value.get("text");
        if (typeof text === "string") places[(menu.names.get(key.value) ?? "").toLowerCase()] = oneLine(text);
    }
    return { points_to_open: points, places };
}

// THPS4's level select's PreReq_message of each level (its load script, lower case -> the words), for a level waiting
// for others ("Visit Kona and the Shipyard first.").
export function prereqMessages(files: readonly FileSource[]): Map<string, string> {
    const out = new Map<string, string>();
    const menu = sourceOf(files, GAMEMENU);
    const list = menu?.globals.get(checksum("level_select_menu_level_info"));
    if (menu === null || menu === undefined || !Array.isArray(list)) return out;
    for (const entry of list) {
        if (!(entry instanceof Struct)) continue;
        const message = entry.get("PreReq_message");
        const level = textOf(menu, entry.get("level")).toLowerCase();
        if (typeof message === "string" && message && level) out.set(level, oneLine(message));
    }
    return out;
}
