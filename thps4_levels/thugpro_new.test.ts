// NOT ORIGINAL - tests of THUGPRO's own content by reference (thugpro_new.ts) with made-up code (no game data).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { pack } from "thug2-level-converter-core/lib/struct.ts";
import {
    applyNetScripts,
    applyNew,
    HELPER_MAP,
    HELPER_SCRIPTS,
    hookStart,
    loadFiles,
    type NewEntry,
    namesIn,
    ourLevelName,
    rawScripts,
    renamed,
    sha256,
} from "./thugpro_new.ts";

const name = (t: string): Buffer => Buffer.concat([Buffer.from([0x16]), pack("<I", checksum(t))]);
// script <s> { THUGPRO_SafeKill name=X }, then a global value - as a compiled .qb
const code = Buffer.concat([
    Buffer.from([0x23]),
    name("TP_Test"),
    Buffer.from([0x01]),
    name("THUGPRO_SafeKill"),
    name("name"),
    Buffer.from([0x07]),
    name("Node_X"),
    Buffer.from([0x01, 0x24]),
    Buffer.from([0x01]),
    Buffer.from([0x00]),
]);

test("rawScripts: a script's whole code by its name; renamed: THUGPRO's helpers made ours, same size", () => {
    const scripts = rawScripts(code);
    const s = scripts.get(checksum("TP_Test"))!;
    assert.equal(s[0], 0x23);
    assert.equal(s[s.length - 1], 0x24);
    const ours = renamed(s, HELPER_MAP);
    assert.equal(ours.length, s.length);
    assert.ok(namesIn(ours).has(checksum("THUGPRO_SafeKill")));
    // (the helpers keep THUGPRO's names since round TPPASS2: our own scripts, the same names)
    assert.ok(namesIn(ours).has(checksum("Node_X")));
    // (every helper our renaming points at is one of ours)
    const helpers = new Set(Object.keys(HELPER_SCRIPTS).map(checksum));
    for (const to of HELPER_MAP.values()) assert.ok(helpers.has(to));
});

test("hookStart: the start script spawned from the setup script, or a setup script made for it", () => {
    const [a, hasA] = hookStart("script x_ported_setup {\n    SpawnScript A \n}\n", "x_ported_setup", "x_new", true);
    assert.equal(a, "script x_ported_setup {\n    SpawnScript x_new \n    SpawnScript A \n}\n");
    assert.ok(hasA);
    const [b, hasB] = hookStart("", "x_ported_setup", "x_new", false);
    assert.equal(b, "script x_ported_setup {\n    SpawnScript x_new \n}\n");
    assert.ok(hasB);
});

test("missing install or a different file: a reason, never a failure; applyNew then leaves the level as it is", () => {
    const files = {
        "x/x": { prx: "data\\pre\\X_scripts.prx", entry: "levels\\x\\x.qb", size: 1, sha256: sha256(code) },
    };
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), "tpnew-"));
    try {
        const r = loadFiles(empty, files, ["x/x"]);
        assert.equal(typeof r, "string");
        assert.match(String(loadFiles(path.join(empty, "nothing"), files, ["x/x"])), /no THUGPRO install/);
        const entry: NewEntry = {
            id: "TPN-THPS4-1",
            op: "add",
            rule: "script",
            target: { level: "X", script: "TP_Test" },
            why: "test",
            file: "x/x",
        };
        const converted = [new Struct([])];
        const brought = new Map<number, Buffer>();
        const report: string[] = [];
        const write = process.stderr.write;
        process.stderr.write = (() => true) as typeof process.stderr.write;
        let made: ReturnType<typeof applyNew>;
        try {
            made = applyNew([entry], files, {
                base: "X",
                level: "x",
                converted,
                names: new Map(),
                brought,
                text: "",
                report,
                thugpro: empty,
                banners: false,
                out: empty,
            });
        } finally {
            process.stderr.write = write;
        }
        assert.equal(made.text, "");
        assert.equal(made.start, null);
        assert.equal(brought.size, 0);
        assert.equal(converted.length, 1);
        assert.match(report.join("\n"), /left out/);
    } finally {
        fs.rmSync(empty, { recursive: true, force: true });
    }
});

test("ourLevelName: THUGPRO's level-keyed option names as our level's (the skate shop)", () => {
    assert.equal(
        ourLevelName("PRACTICE_LEVEL_CHANGE_01", "practice", "thps4_skateshop"),
        "thps4_skateshop_LEVEL_CHANGE_01",
    );
    assert.equal(ourLevelName("PRACTICE_option_items", "practice", "thps4_skateshop"), "thps4_skateshop_option_items");
    assert.equal(ourLevelName("alc_LEVEL_CHANGE_02", "alc", "alc"), "alc_LEVEL_CHANGE_02");
    assert.equal(ourLevelName("PRACTICE_Setup", "practice", "thps4_skateshop"), "PRACTICE_Setup");
    assert.equal(ourLevelName("other_LEVEL_CHANGE_01", "practice", "thps4_skateshop"), "other_LEVEL_CHANGE_01");
});

test("applyNetScripts (TP-75): THUGPRO's version in network games, ours elsewhere, under the dispatcher's names", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tpnet-"));
    try {
        const ours = Buffer.concat([Buffer.from([0x23]), name("TP_Test"), Buffer.from([0x01, 0x24])]);
        const files = {
            "x/x": {
                prx: "data\\pre\\X_scripts.prx",
                entry: "levels\\x\\x.qb",
                size: code.length,
                sha256: sha256(code),
            },
        };
        const cache = new Map<string, Buffer | string>([["data\\pre\\x_scripts.prx|levels\\x\\x.qb", code]]);
        const brought = new Map<number, Buffer>([[checksum("TP_Test"), ours]]);
        const report: string[] = [];
        const text = applyNetScripts(
            { files, levels: { X: { TP_Test: { file: "x/x", why: "test" }, TP_None: { file: "x/x", why: "test" } } } },
            { base: "x", names: new Map(), brought, report, thugpro: dir },
            cache,
        );
        assert.ok(
            text.startsWith(
                "script TP_Test {\n    if InNetGame {\n        thug2decomp_thugpro_TP_Test <...> \n" +
                    "    } else {\n        thug2decomp_vanilla_TP_Test <...> \n    }\n}\n",
            ),
        );
        assert.equal(brought.has(checksum("TP_Test")), false);
        const vanilla = brought.get(checksum("thug2decomp_vanilla_TP_Test"))!;
        assert.equal(vanilla.readUInt32LE(2), checksum("thug2decomp_vanilla_TP_Test") >>> 0);
        assert.equal(vanilla.length, ours.length);
        const made = brought.get(checksum("thug2decomp_thugpro_TP_Test"))!;
        assert.equal(made.readUInt32LE(2), checksum("thug2decomp_thugpro_TP_Test") >>> 0);
        assert.ok(namesIn(made).has(checksum("Node_X")));
        assert.ok(report.some((l) => /TP_None/.test(l)));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
