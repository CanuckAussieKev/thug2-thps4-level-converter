// NOT ORIGINAL (round SAVEIMPORT) - THPS4's save imported into the ported career: the container (its checksums and
// version), the goal manager's records, its parameters (synthetic saves - no user data in the repo). With
// THPS4_SAVE_TEST=<name.CAR>;<THPS4 install> set, the player's own save is read too (skipped otherwise).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import {
    crc,
    importSave,
    readSave,
    SaveConstants,
    type SaveImport,
} from "thug2-level-converter-core/level_port/career_save.ts";
import { checksum, QbFile } from "thug2-level-converter-core/level_port/qb.ts";
import {
    SaveFormatError,
    type SaveStruct,
    type SaveValue,
    writeStruct,
} from "thug2-level-converter-core/level_port/save_buffer.ts";
import { goalScriptFiles, levelInfo } from "./thps4_career.ts";
import { saveImport } from "./thps4_save.ts";

const C = checksum;
const int = (v: number): SaveValue => ({ t: "int", v });
const name = (v: string | number): SaveValue => ({ t: "name", v: typeof v === "number" ? v : C(v) });
const struct = (s: SaveStruct): SaveValue => ({ t: "struct", v: s });
const record = (fields: Record<string, number>): SaveValue =>
    struct(Object.entries(fields).map(([k, v]) => [C(k), int(v)]));

const SPEC: SaveImport = {
    game: "THPS4",
    path: "Save",
    pattern: "*.CAR",
    container: "crc_header",
    version: 24,
    names: ["cash"],
    career: "top",
    level_words: 8,
    global_flags: [
        { bit: 101, flag: "ported_career_open_sch" },
        { bit: 102, flag: "ported_career_open_sf2" },
    ],
    goal_records: true,
    tier_goals: ["sch_goal_horse"],
    params: { goal_points: "goalPoints", total_goal_points: "totalGoalPointsEarned", cash: "cash" },
    source: "test",
};

function container(summary: Uint8Array, contents: Uint8Array, version = 24): Uint8Array {
    const used = 20 + summary.length + contents.length;
    const file = Buffer.alloc(used + 32, 0x69);
    Buffer.from(summary).copy(file, 20);
    Buffer.from(contents).copy(file, 20 + summary.length);
    file.writeUInt32LE(summary.length, 8);
    file.writeUInt32LE(used, 12);
    file.writeUInt32LE(version, 16);
    file.writeUInt32LE(crc(summary), 4);
    file.writeUInt32LE(0, 0);
    file.writeUInt32LE(crc(file.subarray(0, used)), 0);
    return file;
}
function thps4Save(version = 24): Uint8Array {
    const global = new Array<number>(16).fill(0);
    global[3] = 1 << (101 - 96);
    const top: SaveStruct = [
        [C("Hawk"), struct([[C("info"), record({ Air: 7, Ollie: 3, points_available: 2 })]])],
        [C("CurrentSkater"), name("Hawk")],
        [C("career"), struct([[C("GlobalFlags"), { t: "array", kind: 1, v: global.map(int) }]])],
        [
            C("GoalManagerParams"),
            struct([
                [C("GoalManager_Params"), record({ goalPoints: 1, totalGoalPointsEarned: 3, cash: 250 })],
                [C("sch_goal_gaps2"), record({ hasBeaten: 1, isLocked: 0 })],
                [C("sch_goal_race"), record({ hasBeaten: 0, isLocked: 0 })],
                [C("sch_goal_kill"), record({ hasBeaten: 0, isLocked: 1 })],
                [C("sch_goal_horse"), record({ hasBeaten: 0, isLocked: 0 })],
                [
                    C("sch_goal_comp"),
                    struct([
                        [C("hasBeaten"), int(1)],
                        [C("gotBronze"), int(1)],
                        [C("gotSilver"), name(1)],
                        [C("gotGold"), name(0)],
                    ]),
                ],
            ]),
        ],
    ];
    return container(writeStruct([[C("cash"), int(250)]], [C("cash")]), writeStruct(top, [C("cash")]), version);
}
const CAREER = {
    goals: ["sch_goal_gaps2", "sch_goal_race", "sch_goal_kill", "sch_goal_horse", "sch_goal_comp"],
    stat_names: ["air", "ollie"],
    stat_floor: 5,
};

test("THPS4: the goal manager's records - won, a medal, open main goals; tier goals only won", () => {
    const i = importSave(SPEC, thps4Save(), CAREER);
    assert.deepEqual(
        [...i.won],
        [
            ["sch_goal_gaps2", 0],
            ["sch_goal_comp", 2],
        ],
    );
    assert.deepEqual(i.open, ["sch_goal_race"]);
    assert.deepEqual(i.flags, ["ported_career_open_sch"]);
    assert.deepEqual(i.params, { goal_points: 1, total_goal_points: 3, cash: 250 });
    assert.deepEqual(i.stats, { air: 7, ollie: 5, points_available: 2 });
});

test("THPS4: a damaged save, another version, a short file are refused", () => {
    const save = Buffer.from(thps4Save());
    save[60] = save[60]! ^ 1;
    assert.throws(() => readSave(SPEC, save), SaveFormatError);
    assert.throws(() => readSave(SPEC, thps4Save(23)), /version 23/);
    assert.throws(() => readSave(SPEC, Uint8Array.from([1, 2])), SaveFormatError);
});

const own = process.env.THPS4_SAVE_TEST?.split(";");
test("THPS4: the player's own save", { skip: own === undefined ? "THPS4_SAVE_TEST not set" : false }, () => {
    const [save, install] = own as [string, string];
    const files = goalScriptFiles(install);
    const qbs: QbFile[] = [];
    for (const f of files)
        try {
            qbs.push(new QbFile(f.data, f.label));
        } catch {}
    const info = levelInfo(files);
    const converted = new Map(info.map((l) => [l.load, l.load.replace(/^load_/, "")]));
    const spec = saveImport(new SaveConstants(qbs), info, converted, [], "Save");
    assert.equal(spec.version, 24);
    assert.equal(spec.names.length, 166);
    const records = (readSave(spec, fs.readFileSync(save)).find(([n]) => n === C("GoalManagerParams"))?.[1] ?? {
        t: "struct",
        v: [],
    }) as { t: "struct"; v: SaveStruct };
    const goals = records.v.map(([n]) => n).filter((n) => n !== C("GoalManager_Params"));
    assert.ok(goals.length > 0, "the goal manager's records (the levels played)");
    const i = importSave(spec, fs.readFileSync(save), { goals: [], stat_names: ["air"], stat_floor: 5 });
    assert.ok(i.params.cash !== undefined);
    console.log(`own save: ${goals.length} goal records, flags ${i.flags.length}, params ${JSON.stringify(i.params)}`);
});
