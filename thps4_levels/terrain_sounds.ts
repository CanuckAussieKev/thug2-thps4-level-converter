// NOT ORIGINAL - THPS4's terrains against THUG2's, for the sounds a level plays rolling, landing and grinding: every
// terrain value THPS4's levels use, the THUG2 terrain it becomes (THPS4's terrain list - scripts\terrain.qb - runs 0..40
// in THUG2's Terrain_Types order, so a value is the same terrain in both), whether THUG2 has sound tables for it and
// whether they play the sound files THPS4's SetTerrain<name> script loads; and per level the faces whose terrain the
// converted level's LoadTerrain didn't load before the round TERRAINSOUND rule (nodes.loadTerrainNs's fixed list - the
// face's own terrain is loaded now: nodes.withLoadTerrain).
//
//   node thps4_levels/terrain_sounds.ts [--thps4 C:\Games\THPS4] (--thug2 <game folder> | --terrain-ns <terrain.ns>)
//        [--ns <ns>]
//
// THPS4's terrain list and sounds are read from its own scripts\terrain.qb (decompiled with NeverScript), THUG2's from
// scripts\game\terrain.ns (the unpacked game), the faces from every level's collision: no table of this tool's own.

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import { thug2Sounds } from "thug2-level-converter-core/level_port/terrain_audit.ts";
import { THUG2_TERRAIN_TABLE } from "thug2-level-converter-core/level_port/thug2_material.ts";
import { helpFromHeader, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { requireNs } from "thug2-level-converter-core/lib/neverscript.ts";
import { installPath } from "./install_path.ts";
import * as thps4 from "./thps4.ts";

export interface Thps4Terrain {
    values: Map<number, string>; // TERRAIN_<name> = <value>, by value (the first name of a value)
    // per terrain name: the sound file THPS4's SetTerrain<name> loads for each of its tables (SK3SFX_TABLE_<x>)
    sounds: Map<string, Map<string, string>>;
}

// THPS4's terrain list and its terrains' sounds from its decompiled scripts\terrain.qb.
export function readThps4Terrain(text: string): Thps4Terrain {
    const values = new Map<number, string>();
    for (const m of text.matchAll(/^TERRAIN_(\w+) = (\d+)\s*$/gm)) {
        const value = Number(m[2]);
        if (!values.has(value)) values.set(value, m[1]!);
    }
    const sounds = new Map<string, Map<string, string>>();
    for (const block of text.matchAll(/^script SetTerrain(\w+) \{\n([\s\S]*?)\n\}/gm)) {
        const tables = new Map<string, string>();
        for (const s of block[2]!.matchAll(
            /SetTerrainSfxProperties (\w+) \{\s*Terrain=TERRAIN_(\w+) Table=SK3SFX_TABLE_(\w+)/g,
        ))
            tables.set(s[3]!, s[1]!);
        sounds.set(block[1]!.toUpperCase(), tables);
    }
    return { values, sounds };
}

// THPS4's sound table names in THUG2's actions.
const ACTIONS: ReadonlyMap<string, string> = new Map([
    ["WHEELROLL", "ROLL"],
    ["LAND", "LAND"],
    ["GRIND", "GRIND"],
]);

export interface TerrainRow {
    value: number;
    name: string; // THPS4's
    thug2: string | null; // THUG2's terrain of the same value
    faces: number;
    loadedBefore: boolean; // in nodes.TERRAINS (what every converted level loaded)
    thug2HasSounds: boolean;
    soundDifferences: string[]; // actions THPS4 plays a sound file for that THUG2's table doesn't play (other file / none)
}

export function terrainRows(
    faces: ReadonlyMap<number, number>,
    source: Thps4Terrain,
    sounds: ReadonlyMap<string, ReadonlyMap<string, string>>,
): TerrainRow[] {
    const rows: TerrainRow[] = [];
    for (const [value, count] of [...faces].sort((a, b) => a[0] - b[0])) {
        const name = source.values.get(value) ?? `#${value}`;
        const thug2 = THUG2_TERRAIN_TABLE[value] ?? null;
        const table = thug2 === null ? undefined : sounds.get(thug2);
        const differences: string[] = [];
        for (const [from, file] of source.sounds.get(name) ?? []) {
            const action = ACTIONS.get(from);
            if (action === undefined) continue;
            const played = table?.get(action) ?? "";
            if (
                !played
                    .toLowerCase()
                    .replace(/[_]?\d+$/, "")
                    .endsWith(file.toLowerCase().replace(/[_]?\d+$/, ""))
            )
                differences.push(`${action}: THPS4 ${file}, THUG2 ${played || "none"}`);
        }
        rows.push({
            value,
            name,
            thug2,
            faces: count,
            loadedBefore: thug2 !== null && nodes.TERRAINS.includes(thug2),
            thug2HasSounds: table !== undefined,
            soundDifferences: differences,
        });
    }
    return rows;
}

function decompile(file: string, ns?: string): string {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "terrain_sounds-"));
    try {
        const out = path.join(tmp, "x.ns");
        const result = spawnSync(requireNs(ns), ["-d", file, "-o", out], { cwd: tmp });
        if (result.error) throw result.error;
        return fs.readFileSync(out, "utf8");
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}

function findFile(folder: string, lower: string): string | null {
    const found = fs.readdirSync(folder).find((f) => f.toLowerCase() === lower);
    return found === undefined ? null : path.join(folder, found);
}

async function main(): Promise<number> {
    const { values } = parseArgs({
        options: {
            thps4: { type: "string" },
            thug2: { type: "string" },
            "terrain-ns": { type: "string" },
            ns: { type: "string" },
        },
    });
    const dataDir = installPath(resolveInstall(values.thps4 ?? "C:\\Games\\THPS4", "thps4"), "data");
    const terrainQb = findFile(installPath(dataDir, "scripts"), "terrain.qb");
    if (terrainQb === null) throw new Error(`no scripts\\terrain.qb in ${dataDir}`);
    const terrainNs =
        values["terrain-ns"] ??
        (values.thug2 ? installPath(values.thug2, "Data", "scripts", "game", "terrain.ns") : null);
    if (terrainNs === null) throw new Error("give --thug2 <game folder> or --terrain-ns <terrain.ns>");
    const source = readThps4Terrain(decompile(terrainQb, values.ns));
    const sounds = thug2Sounds(fs.readFileSync(terrainNs, "utf8"));

    const total = new Map<number, number>();
    const before = new Map<string, number>();
    const levelsDir = installPath(dataDir, "levels");
    for (const dir of fs.readdirSync(levelsDir).sort()) {
        const folder = path.join(levelsDir, dir);
        if (!fs.statSync(folder).isDirectory()) continue;
        const colFile = fs.readdirSync(folder).find((f) => f.toLowerCase().endsWith("col.dat"));
        if (colFile === undefined) continue;
        const col = thps4.readCol(fs.readFileSync(path.join(folder, colFile)), colFile);
        const faces = new Map<number, number>();
        for (const o of col.objects) for (const f of o.faces) faces.set(f[1], (faces.get(f[1]) ?? 0) + 1);
        let silent = 0;
        for (const [value, n] of faces) {
            total.set(value, (total.get(value) ?? 0) + n);
            const name = THUG2_TERRAIN_TABLE[value];
            if (name !== undefined && sounds.has(name) && !nodes.TERRAINS.includes(name)) silent += n;
        }
        before.set(dir, silent);
        print(
            `${dir}: ${[...faces.values()].reduce((a, b) => a + b, 0)} faces, ${silent} on a terrain no converted level loaded (before)`,
        );
    }
    print("");
    print("value  THPS4 terrain -> THUG2 terrain: faces (loaded before | sound tables | differences)");
    for (const r of terrainRows(total, source, sounds)) {
        print(
            `${String(r.value).padStart(3)}  ${r.name} -> ${r.thug2 ?? "none"}: ${r.faces} (${r.loadedBefore ? "loaded" : "NOT loaded"} | ${r.thug2HasSounds ? "tables" : "NO tables"}${r.soundDifferences.length ? ` | ${r.soundDifferences.join("; ")}` : ""})`,
        );
    }
    return 0;
}

if (isMain(import.meta.url)) {
    helpFromHeader(import.meta.url);
    await runMain(() => main());
}
