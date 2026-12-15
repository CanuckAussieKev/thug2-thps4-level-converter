// NOT ORIGINAL - the object drop audit (round CAREERSHOP): what of THPS4's objects a conversion left out or left without
// its model, every level.
//
//   node thps4_levels/object_drops.ts [levels...] [--thps4 C:\Games\THPS4] --staging <folder> [--json <file>]
//
// For each THPS4 level (LEVELS, or those named) its node array is read from the THPS4 install and the converted one from
// the staging folder (<staging>\levels\<level>\<level>.qb and the career's <level>_career.qb: the career's own nodes,
// its goals' objects). Counted, by THPS4 class: the objects (GameObject, LevelObject, Pedestrian, Vehicle) of THPS4's
// array that neither converted array has; and the GameObjects that kept their node but lost their model (THPS4's a
// model's file, the port's "none" or no model). A port drops nothing (the user, 2026-12-14): every row is a drop to
// explain - the documented exceptions are the converter's report's ("not created (left out)" with its reasons).
// (round CAREERSHOP3) Each row left out is classed: "named" - THPS4 creates it at the start or names it somewhere
// (thps4_scripts.ts namedByThps4: any script of THPS4's or the level's, a global, another node; a create prefix=) -, which
// a port never leaves out (the class to keep at 0), or named nowhere in THPS4.

import * as fs from "node:fs";
import * as path from "node:path";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { exitWith, helpFromHeader, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { installPath } from "./install_path.ts";
import { findFolder, LEVELS, levelFiles } from "./thps4_levels.ts";
import { namedByThps4 } from "./thps4_scripts.ts";

// The classes of THPS4's objects (the nodes that make something in the world).
export const OBJECT_CLASSES: ReadonlySet<string> = new Set(["gameobject", "levelobject", "pedestrian", "vehicle"]);

export interface LevelDrops {
    level: string;
    objects: number; // THPS4's objects
    dropped: Record<string, string[]>; // by class: the names left out
    modelLost: string[]; // GameObjects kept without THPS4's model
    named: string[]; // of those left out, the ones THPS4 creates at the start or names (namedByThps4)
}

const nameOf = (n: Struct): number | null => {
    const v = n.get("Name");
    return v instanceof Name ? v.value : null;
};
const isModel = (v: qb.QbValue | undefined): boolean =>
    typeof v === "string" && v.replace(/\0+$/, "") !== "" && v.replace(/\0+$/, "").toLowerCase() !== "none";

// A converted .qb's node array (`<x>_NodeArray` or the career's nodes global), its shared fields put back.
export function convertedNodes(file: string): Map<number, Struct> {
    const out = new Map<number, Struct>();
    if (!fs.existsSync(file)) return out;
    const q = new qb.QbFile(fs.readFileSync(file), file, true); // (THUG2 tokens: the random weights)
    const globals = new Map<number, qb.QbValue>(q.globals.map(([k, v]) => [k.value, v]));
    for (const [, value] of q.globals) {
        if (!Array.isArray(value) || !value.some((n) => n instanceof Struct && nameOf(n) !== null)) continue;
        for (const n of nodes.expandIncludes(value, globals)) {
            if (n instanceof Struct && nameOf(n) !== null) out.set(nameOf(n)!, n);
        }
    }
    return out;
}

// One level's drops: `array` THPS4's node array (its names in `names`), `converted` the port's nodes by name.
export function levelDrops(
    level: string,
    array: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    converted: ReadonlyMap<number, Struct>,
    named: (node: Struct) => boolean = () => false,
): LevelDrops {
    const out: LevelDrops = { level, objects: 0, dropped: {}, modelLost: [], named: [] };
    for (const n of array) {
        if (!(n instanceof Struct)) continue;
        const cls = nodes.classOf(n, names);
        const name = nameOf(n);
        if (!OBJECT_CLASSES.has(cls) || name === null) continue;
        out.objects += 1;
        const text = qb.nameText(name, names);
        const made = converted.get(name);
        if (made === undefined) {
            const list = out.dropped[cls] ?? [];
            list.push(text);
            out.dropped[cls] = list;
            if (named(n)) out.named.push(text);
            continue;
        }
        if (cls === "gameobject" && isModel(n.get("model") ?? n.get("Model"))) {
            if (!isModel(made.get("model") ?? made.get("Model"))) out.modelLost.push(text);
        }
    }
    return out;
}

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    let thps4 = "C:\\Games\\THPS4";
    let staging: string | undefined;
    let json: string | undefined;
    const wanted: string[] = [];
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i]!;
        if (a === "--thps4") thps4 = argv[++i] ?? exitWith("--thps4 needs a folder");
        else if (a === "--staging") staging = argv[++i] ?? exitWith("--staging needs a folder");
        else if (a === "--json") json = argv[++i] ?? exitWith("--json needs a file");
        else wanted.push(a);
    }
    if (staging === undefined) exitWith("--staging <folder>: the converter's output");
    const levelsDir = installPath(resolveInstall(thps4, "thps4"), "data", "levels");
    const outLevels = path.join(staging, "levels");
    const folders = fs.existsSync(outLevels) ? fs.readdirSync(outLevels) : [];
    const rows: LevelDrops[] = [];
    // (THPS4's script files - every one, as thps4_scripts.ts Port reads them - for namedByThps4)
    const scriptsDir = installPath(resolveInstall(thps4, "thps4"), "data", "scripts");
    const sourceOf = (p: string, label: string): scriptPort.Source => new scriptPort.Source(fs.readFileSync(p), label);
    const gameSources = fs
        .readdirSync(scriptsDir)
        .filter((f) => f.toLowerCase().endsWith(".qb"))
        .map((f) => sourceOf(path.join(scriptsDir, f), f.toLowerCase()));
    for (const level of wanted.length ? wanted : LEVELS) {
        const folder = findFolder(levelsDir, level);
        if (folder === null) continue;
        const file = levelFiles(folder, level).qb;
        if (file === undefined) continue;
        const q = new qb.QbFile(fs.readFileSync(file), file);
        const array = q.get("NodeArray");
        if (!Array.isArray(array)) continue;
        // (the port's folder: thps4_<level> or <level>, lower case - thps4_levels.ts levelName)
        const low = level.toLowerCase();
        const out = folders.find((f) => f.toLowerCase() === `thps4_${low}`) ?? folders.find((f) => f === low);
        if (out === undefined) continue;
        const converted = new Map([
            ...convertedNodes(path.join(outLevels, out, `${out}.qb`)),
            ...convertedNodes(path.join(outLevels, out, `${out}_career.qb`)),
        ]);
        const levelSources = [
            file,
            ...fs
                .readdirSync(folder)
                .filter((f) => f.toLowerCase().endsWith("_scripts.qb"))
                .map((f) => path.join(folder, f)),
        ].map((p) => sourceOf(p, "level"));
        const named = namedByThps4([...gameSources, ...levelSources], array, q.names);
        rows.push(levelDrops(level, array, q.names, converted, named));
    }
    const total = { objects: 0, dropped: 0, modelLost: 0, named: 0 };
    for (const r of rows) {
        const dropped = Object.values(r.dropped).flat();
        total.objects += r.objects;
        total.dropped += dropped.length;
        total.modelLost += r.modelLost.length;
        total.named += r.named.length;
        const byClass = Object.entries(r.dropped)
            .map(([k, v]) => `${k} ${v.length}`)
            .join(", ");
        print(
            `${r.level}: ${r.objects} objects; left out ${dropped.length}${byClass ? ` (${byClass})` : ""}; model lost ${r.modelLost.length}`,
        );
        for (const [cls, list] of Object.entries(r.dropped)) print(`  left out ${cls}: ${list.join(" ")}`);
        if (r.named.length) print(`  left out though THPS4 creates or names them: ${r.named.join(" ")}`);
        if (r.modelLost.length) print(`  model lost: ${r.modelLost.join(" ")}`);
    }
    print(
        `all: ${total.objects} objects; left out ${total.dropped} (THPS4 creates or names ${total.named}, names nowhere ${total.dropped - total.named}); model lost ${total.modelLost}`,
    );
    if (json !== undefined) fs.writeFileSync(json, `${JSON.stringify(rows, null, 2)}\n`);
    return 0;
}

if (isMain(import.meta.url)) helpFromHeader(import.meta.url);
if (isMain(import.meta.url)) await runMain(() => main());
