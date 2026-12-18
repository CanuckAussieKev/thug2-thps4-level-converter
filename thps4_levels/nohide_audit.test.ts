// NOT ORIGINAL - tests of nohide_audit.ts (no game data): a converted level's .qb files made of THUG2 tokens by hand - a
// node array with a ProximNode, its TriggerScript, the script that calls (London's Lon_Proxim_SB shape: shows
// a set inside, hides it outside), and a career copy of that script.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { noHideFolder } from "thug2-level-converter-core/level_port/proxim_hide.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { encodeValue } from "thug2-level-converter-core/level_port/qb_write.ts";
import { pack } from "thug2-level-converter-core/lib/struct.ts";
import { auditLevel } from "./nohide_audit.ts";

const c = qb.checksum;
const n = (text: string): Name => new Name(c(text));
const EOL = [0x01];
const word = (text: string): number[] => [0x16, ...pack("<I", c(text) >>> 0)];
const float = (v: number): number[] => [0x1a, ...pack("<f", v)];
const on = (command: string, target: string): number[] => [
    ...word(command),
    ...word("name"),
    0x07,
    ...word(target),
    ...EOL,
];
// if Inside <a> else <b> endif (the jumps aren't read)
const ifInside = (a: number[][], b: number[][]): number[] => [
    0x47,
    0,
    0,
    ...word("Inside"),
    ...EOL,
    ...a.flat(),
    0x48,
    0,
    0,
    ...EOL,
    ...b.flat(),
    0x28,
    ...EOL,
];
const global = (name: string, value: QbValue): Buffer =>
    Buffer.concat([Buffer.from([0x01, 0x16]), pack("<I", c(name) >>> 0), Buffer.from([0x07]), encodeValue(value)]);
const script = (name: string, ...lines: number[][]): Buffer =>
    Buffer.from([0x01, 0x23, ...word(name), ...EOL, ...lines.flat(), 0x24]);
const names = (...texts: string[]): Buffer =>
    Buffer.concat(
        texts.map((t) => Buffer.concat([Buffer.from([0x2b]), pack("<I", c(t) >>> 0), Buffer.from(`${t}\0`, "latin1")])),
    );
const node = (name: string, ...entries: [string | null, QbValue][]): Struct =>
    new Struct([
        [n("Name"), n(name)],
        ...entries.map(([k, v]): [Name | null, QbValue] => [k === null ? null : n(k), v]),
    ]);
const geometry = (name: string): Struct => node(name, ["Class", n("LevelGeometry")], [null, n("CreatedAtStart")]);

const southBank = (): number[] =>
    ifInside(
        [on("Visible", "Lon_SB_Tree01"), on("Visible", "Lon_SB_Floor01")],
        [on("Invisible", "Lon_SB_Tree01"), on("Invisible", "Lon_SB_Floor01")],
    );

function writeLevel(dir: string): void {
    const level = Buffer.concat([
        global("lon_NodeArray", [
            geometry("Lon_SB_Tree01"),
            geometry("Lon_SB_Floor01"),
            node("TRG_Lon_Proxim01", ["Class", n("ProximNode")], ["TriggerScript", n("TRG_Lon_Proxim01Script")]),
        ]),
        script("TRG_Lon_Proxim01Script", [...word("Lon_Proxim_SB"), ...EOL]),
        script("Lon_Proxim_SB", southBank()),
        names("LevelGeometry", "ProximNode"),
        Buffer.from([0x00]),
    ]);
    // (the career's copy of the script - loaded after the level's)
    const career = Buffer.concat([script("Lon_Proxim_SB", southBank()), Buffer.from([0x00])]);
    fs.mkdirSync(path.join(dir, "lon"), { recursive: true });
    fs.writeFileSync(path.join(dir, "lon", "lon.qb"), level);
    fs.writeFileSync(path.join(dir, "lon", "lon_career.qb"), career);
}

test("auditLevel: what the final files hide, free skate and career; the rule on both leaves none", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lonsb-"));
    try {
        writeLevel(dir);
        const before = auditLevel(dir, "lon");
        assert.equal(before.free.hiding, 2);
        assert.equal(before.career?.hiding, 2);
        // the level's files only (round LONSB's bug: the career's copy keeps THPS4's hiding)
        noHideFolder(path.join(dir, "lon"), "lon");
        const levelOnly = auditLevel(dir, "lon");
        assert.equal(levelOnly.free.hiding, 0);
        assert.equal(levelOnly.career?.hiding, 2);
        // and the career's copies, read as the career loads them
        noHideFolder(path.join(dir, "lon"), "lon_career", { overrides: ["lon_career.qb"] });
        const after = auditLevel(dir, "lon");
        assert.equal(after.free.hiding, 0);
        assert.equal(after.career?.hiding, 0);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
