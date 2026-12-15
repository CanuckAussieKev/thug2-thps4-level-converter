// NOT ORIGINAL - tests of thps4_ped_scripts.ts (round T4PEDS; no game data): which of THPS4's script files make up its
// generic ped, their renames, and the scripts handing their ped to it.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { genericAiScripts, pedFiles, pedRenames, renamedSource, runsOnItself } from "./thps4_ped_scripts.ts";

const word = (s: string, i = 0): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), i);
const eol = (i = 0): Tok => new Tok(0x01, Buffer.alloc(0), i);
const eq = (i = 0): Tok => new Tok(0x07, Buffer.alloc(0), i);
// A statement per line: its words (`=` between a key and its value).
const body = (...lines: string[][]): Tok[] =>
    lines.flatMap((line) => [...line.map((w) => (w === "=" ? eq() : word(w))), eol()]);
const source = (label: string, scripts: Record<string, Tok[]>, names: string[] = []): Source => {
    const s = Object.create(Source.prototype) as Source;
    Object.assign(s, { label, names: new Map(), scripts: new Map(), globals: new Map() });
    for (const [name, toks] of Object.entries(scripts)) {
        s.scripts.set(checksum(name), toks);
        s.names.set(checksum(name), name);
    }
    for (const n of names) s.names.set(checksum(n), n);
    return s;
};

test("runsOnItself: commands, Goto's script and an exception's scr=; not the skater's state", () => {
    const toks = body(
        ["ped_wave"],
        ["Goto", "Ped_IdleState"],
        ["Obj_SetException", "ex", "=", "SkaterInAvoidRadius", "scr", "=", "Ped_FallDownState"],
        ["MakeSkaterGoto", "PedKnockDown"],
    );
    assert.deepEqual(
        runsOnItself(toks),
        ["ped_wave", "Goto", "Ped_IdleState", "Obj_SetException", "Ped_FallDownState", "MakeSkaterGoto"].map(checksum),
    );
});

test("pedFiles / pedRenames: the generic ped's files, under THPS4's prefix; level files never", () => {
    const sources = [
        source("sk4_pedscripts.qb", {
            Ped_InitAI: body(["SK4_PedScript"]),
            SK4_PedScript: body(["Goto", "Ped_IdleState"]),
        }),
        source("sk4_pedtalking.qb", { Ped_IdleState: body(["MakeSkaterGoto", "PedKnockDown"]) }),
        source("bails.qb", { PedKnockDown: body(["wait"]) }),
        source("level", { TRG_PedScript: body(["Ped_InitAI", "NoMove"]) }),
    ];
    const files = pedFiles(sources);
    assert.deepEqual([...files].sort(), ["sk4_pedscripts.qb", "sk4_pedtalking.qb"]);
    const names = new Map<number, string>();
    for (const s of sources) for (const [k, v] of s.names) names.set(k, v);
    const taken = new Set([checksum("THPS4_Ped_IdleState")]);
    const map = pedRenames(sources, files, names, taken);
    assert.equal(map.get(checksum("Ped_InitAI")), checksum("thps4_Ped_InitAI"));
    assert.equal(map.get(checksum("Ped_IdleState")), checksum("thps4_Ped_IdleState_career"));
    assert.equal(names.get(checksum("thps4_Ped_InitAI")), "thps4_Ped_InitAI");
    assert.ok(!map.has(checksum("PedKnockDown")));
    // (the level's script calls THPS4's under its new name; a key keeps its name)
    const level = renamedSource(sources[3]!, map);
    assert.equal(level.scripts.get(checksum("TRG_PedScript"))![0]!.name(), checksum("thps4_Ped_InitAI"));
    assert.deepEqual([...genericAiScripts([level], map)], [checksum("TRG_PedScript")]);
    assert.deepEqual([...genericAiScripts([level])], []);
});
