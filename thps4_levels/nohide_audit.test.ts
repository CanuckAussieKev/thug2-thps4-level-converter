// NOT ORIGINAL - tests of nohide_audit.ts (no game data): a converted level's .qb files made of THUG2 tokens by hand - a
// node array with a THPS4 watcher, the watcher's script, THPS4's script it watches (London's Lon_Proxim_SB shape: shows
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
import { auditLevel, watchedScript, watchersIn } from "./nohide_audit.ts";
import { PROXIM_OUTSIDE } from "./thps4_scripts.ts";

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
// if GotParam Inside <a> else <b> endif (the jumps aren't read)
const ifInside = (a: number[][], b: number[][]): number[] => [
    0x47,
    0,
    0,
    ...word("GotParam"),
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

// The watcher's script as thps4_scripts.ts writes it: thps4_proxim_outside radius=375 proxim_script=<script>
const watcher = (name: string, watched: string): Buffer =>
    script(
        name,
        [
            ...word(PROXIM_OUTSIDE),
            ...word("radius"),
            0x07,
            ...float(375),
            ...word("proxim_script"),
            0x07,
            ...word(watched),
        ],
        EOL,
    );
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
            node("TRG_Lon_Proxim01", ["Class", n("GameObject")], ["TriggerScript", n("thps4_proxim_TRG_Lon_Proxim01")]),
        ]),
        watcher("thps4_proxim_TRG_Lon_Proxim01", "TRG_Lon_Proxim01Script"),
        script("TRG_Lon_Proxim01Script", [...word("Lon_Proxim_SB"), ...EOL]),
        script("Lon_Proxim_SB", southBank()),
        names("LevelGeometry", "GameObject"),
        Buffer.from([0x00]),
    ]);
    // (the career's copy of the script - loaded after the level's)
    const career = Buffer.concat([script("Lon_Proxim_SB", southBank()), Buffer.from([0x00])]);
    fs.mkdirSync(path.join(dir, "lon"), { recursive: true });
    fs.writeFileSync(path.join(dir, "lon", "lon.qb"), level);
    fs.writeFileSync(path.join(dir, "lon", "lon_career.qb"), career);
}

test("watchedScript: the script a watcher hands thps4_proxim_outside", () => {
    const body = watcher("w", "TRG_Lon_Proxim01Script");
    assert.equal(watchedScript(body), c("TRG_Lon_Proxim01Script"));
    // (proxim_script= without the call: not a watcher)
    assert.equal(watchedScript(Buffer.from([...word("proxim_script"), 0x07, ...word("x")])), null);
});

test("watchersIn / auditLevel: what the final files hide, free skate and career; the rule on both leaves none", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lonsb-"));
    try {
        writeLevel(dir);
        const files = [{ name: "lon.qb", data: fs.readFileSync(path.join(dir, "lon", "lon.qb")) }];
        assert.deepEqual(watchersIn(files), [
            { node: c("TRG_Lon_Proxim01"), script: c("TRG_Lon_Proxim01Script"), links: [] },
        ]);
        const before = auditLevel(dir, "lon");
        assert.equal(before.free.hiding, 2);
        assert.equal(before.career?.hiding, 2);
        // the level's files only (round LONSB's bug: the career's copy keeps THPS4's hiding)
        const proxims = watchersIn(files);
        noHideFolder(path.join(dir, "lon"), "lon", { proxims });
        const levelOnly = auditLevel(dir, "lon");
        assert.equal(levelOnly.free.hiding, 0);
        assert.equal(levelOnly.career?.hiding, 2);
        // and the career's copies, read as the career loads them
        noHideFolder(path.join(dir, "lon"), "lon_career", { proxims, overrides: ["lon_career.qb"] });
        const after = auditLevel(dir, "lon");
        assert.equal(after.free.hiding, 0);
        assert.equal(after.career?.hiding, 0);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
