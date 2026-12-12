// NOT ORIGINAL - tests of round C4PROPTS' pro points (no game data): the career's level table, the edits to THPS4's
// goal_utilities that make its own level check, global flags and HUD calls the career's.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, type Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { NEVER, nameTok, Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import type { Thps4LevelInfo } from "./thps4_career.ts";
import {
    editGoalUtilities,
    GET_FLAG,
    GET_GOAL_TOTAL,
    goalTotalEdits,
    HUD_SCRIPTS,
    levelTable,
    MENU_LOCK_ONLY,
    NEW_LEVEL_ACCEPT,
    OWN_TABLE,
    openFlag,
    pairingEdits,
    proGuardEdits,
    SET_FLAG,
} from "./thps4_points.ts";

const info = (text: string, load: string, points: number, after: string[] = []): Thps4LevelInfo => ({
    text,
    load,
    points,
    after,
    flag: `LEVEL_UNLOCKED_${load}`,
});
const INFO = [
    info("College", "load_sch", 0),
    info("San Francisco", "load_sf2", 8),
    info("Alcatraz", "load_alc", 8),
    info("Kona", "load_kon", 8, ["load_sch", "load_sf2", "load_alc"]),
    info("Carnival", "load_cnv", -1),
];
const CONVERTED = new Map([
    ["load_sch", "sch"],
    ["load_sf2", "sf2"],
    ["load_alc", "alc"],
    ["load_kon", "kon"],
    ["load_cnv", "cnv"],
]);

test("the level table: levels bought with goal points, THPS4's costs and order, flags the career's own", () => {
    const names = new Map<number, string>();
    const table = levelTable(INFO, CONVERTED, names);
    assert.equal(table.length, 3); // (College is open from the start, Carnival is bought with cash)
    const kona = table[2] as Struct;
    assert.equal(kona.get("points_to_unlock"), 8);
    assert.equal((kona.get("flag") as Name).value, checksum(openFlag("kon")));
    // (a level open from the start has no flag to wait for)
    const prereq = kona.get("PreReq_flags") as Name[];
    assert.deepEqual(
        prereq.map((n) => names.get(n.value)),
        ["ported_career_open_sf2", "ported_career_open_alc"],
    );
    assert.equal((table[0] as Struct).get("PreReq_flags"), undefined);
    // (a level the run doesn't convert is not in it)
    assert.equal(levelTable(INFO, new Map([["load_sf2", "sf2"]]), names).length, 1);
});

const nm = (s: string) => nameTok(checksum(s), 0);
const eol = () => new Tok(0x01, Buffer.alloc(0), 0);

test("goal_utilities' edits: the level table, global flags, IsDemo, the pro challenges, the dialog, the HUD scripts", () => {
    const source = new Source(Buffer.alloc(0), "goal_utilities.qb");
    source.scripts.set(checksum("thps4_goal_give_rewards"), [
        nm("GetGlobalFlag"),
        nm("flag"),
        new Tok(0x07, Buffer.alloc(0), 0),
        nm("GOT_ALL_GOALS"),
        eol(),
        nm("SetGlobalFlag"),
        nm("flag"),
        new Tok(0x07, Buffer.alloc(0), 0),
        nm("GOT_ALL_GOALS"),
        eol(),
        nm("IsDemo"),
        eol(),
        nm("level_select_menu_level_info"),
        nm("thps4_goal_new_level_accept"),
    ]);
    source.scripts.set(checksum("thps4_GoalManager_ShowGoalPoints"), [nm("DoScreenElementMorph"), eol()]);
    source.scripts.set(checksum("thps4_GoalManager_HideGoalPoints"), [nm("DoScreenElementMorph"), eol()]);
    const names = new Map<number, string>([
        [checksum("thps4_GoalManager_ShowGoalPoints"), "thps4_GoalManager_ShowGoalPoints"],
        [checksum("thps4_GoalManager_HideGoalPoints"), "thps4_GoalManager_HideGoalPoints"],
    ]);
    const table = [new Struct([])];
    assert.equal(editGoalUtilities(source, names, table), 7);
    const body = source.scripts.get(checksum("thps4_goal_give_rewards"))!;
    const named = body.map((t) => t.name());
    assert.equal(named[0], checksum(GET_FLAG));
    assert.equal(body[1]!.name(), checksum("flag")); // (a parameter's key stays)
    assert.equal(named[5], checksum(SET_FLAG));
    assert.equal(named[10], checksum(NEVER));
    assert.equal(named[12], checksum(OWN_TABLE));
    assert.equal(named[13], checksum(NEW_LEVEL_ACCEPT));
    assert.equal(source.globals.get(checksum(OWN_TABLE)), table);
    // (the HUD calls: the career's bar shown with its text / hidden)
    const show = source.scripts.get(checksum("thps4_GoalManager_ShowGoalPoints"))!;
    assert.deepEqual(
        show.filter((t) => t.t === 0x16).map((t) => names.get(t.name()!)),
        [...HUD_SCRIPTS.get("thps4_GoalManager_ShowGoalPoints")!],
    );
    // (the body starts with an empty defaults' line: else the statement's names are read as default parameters)
    assert.equal(show[0]!.t, 0x01);
    // (no table: the level table's name is left as it is)
    const again = new Source(Buffer.alloc(0), "goal_utilities.qb");
    again.scripts.set(1, [nm("level_select_menu_level_info")]);
    editGoalUtilities(again, names, null);
    assert.equal(again.scripts.get(1)![0]!.name(), checksum("level_select_menu_level_info"));
});

test("TemporarilyDisableInput keeps its menu lock and loses the skater's pad statements (round C4GOALUI)", () => {
    const source = new Source(Buffer.alloc(0), "goal_utilities.qb");
    const script = checksum(MENU_LOCK_ONLY);
    source.scripts.set(script, [
        nm("SetButtonEventMappings"),
        nm("block_menu_input"),
        eol(),
        nm("GetSkaterId"),
        eol(),
        nm("DisablePlayerInput"),
        eol(),
        nm("wait"),
        eol(),
        nm("SetButtonEventMappings"),
        nm("unblock_menu_input"),
        eol(),
        nm("EnablePlayerInput"),
        eol(),
    ]);
    editGoalUtilities(source, new Map([[script, MENU_LOCK_ONLY]]), null);
    const left = source.scripts
        .get(script)!
        .filter((t) => t.t === 0x16)
        .map((t) => t.name());
    assert.deepEqual(
        left,
        ["SetButtonEventMappings", "block_menu_input", "wait", "SetButtonEventMappings", "unblock_menu_input"].map(
            checksum,
        ),
    );
});

test("the pro challenge's guard of GoalManager_TurnPro is NEVER, other pro_specific_challenge tests stay (rounds GOALOUTRO, PROGOALS)", () => {
    const body = [
        nm("GotParam"),
        nm("pro_specific_challenge"),
        eol(),
        nm("PlayStream"),
        eol(),
        nm("GoalManager_IsPro"),
        eol(),
        nm("GotParam"),
        nm("pro_specific_challenge"),
        eol(),
        nm("GoalManager_TurnPro"),
        eol(),
    ];
    assert.equal(proGuardEdits(body), 1);
    const named = body.filter((t) => t.t === 0x16).map((t) => t.name());
    assert.deepEqual(named, [
        checksum("GotParam"),
        checksum("pro_specific_challenge"),
        checksum("PlayStream"),
        checksum("GoalManager_IsPro"),
        checksum(NEVER),
        checksum("GoalManager_TurnPro"),
    ]);
    // (no TurnPro: nothing changed)
    const other = [nm("GotParam"), nm("pro_specific_challenge"), eol()];
    assert.equal(proGuardEdits(other), 0);
    assert.equal(other.length, 3);
});

test("the pro pairing's lookups are left out, the rest of the script kept (round PROGOALS)", () => {
    // (THPS4 goal_utilities.qb GoalManager_InitGoalTrigger: `<last_name_test> = (goal_pro_last_name_checksums.<pro>)`,
    // then `if GotParam last_name_test` compares it with the skater profile's name)
    const body = [
        eol(),
        nm("FormatText"),
        nm("pro_name_checksum"),
        eol(),
        nm("last_name_test"),
        new Tok(0x07, Buffer.alloc(0), 0),
        nm("thps4_goal_pro_last_name_checksums"),
        eol(),
        nm("GotParam"),
        nm("last_name_test"),
        eol(),
    ];
    const kept = pairingEdits(body);
    assert.ok(kept !== null);
    const named = kept.filter((t) => t.t === 0x16).map((t) => t.name());
    assert.deepEqual(named, ["FormatText", "pro_name_checksum", "GotParam", "last_name_test"].map(checksum));
    assert.equal(pairingEdits([nm("GotParam"), eol()]), null);
});

test("got all goals: the count THPS4 compares and says is the career's total (round GOALFLOW)", () => {
    const source = new Source(Buffer.alloc(0), "goal_utilities.qb");
    const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
    const int = (v: number): Tok => {
        const b = Buffer.alloc(4);
        b.writeInt32LE(v, 0);
        return new Tok(0x17, b, 0);
    };
    const str = (text: string): Tok => new Tok(0x1b, Buffer.from(`${text}\0`, "latin1"), 0);
    // goal_give_rewards: `GoalManager_GetNumberOfGoalPoints total` / `if (<goal_points> = 190)` / `goal_got_all_goals`
    const rewards = [
        nm("GoalManager_GetNumberOfGoalPoints"),
        nm("total"),
        eol(),
        op(0x25),
        op(0x0e),
        op(0x2d),
        nm("goal_points"),
        op(0x07),
        int(190),
        op(0x0f),
        eol(),
        nm("thps4_goal_got_all_goals"),
        eol(),
        op(0x28),
        eol(),
    ];
    const text = "Incredible! You beat all 190 goals in the game!";
    const got = [op(0x2d), nm("text"), op(0x07), str(text), eol(), nm("create_dialog_box"), eol()];
    source.scripts.set(checksum("thps4_goal_got_all_goals"), got);
    const names = new Map<number, string>();
    assert.equal(goalTotalEdits(source, rewards, names), 2);
    // (the total fetched before the guard, compared in place of 190)
    const ifAt = rewards.findIndex((t) => t.t === 0x25);
    assert.equal(rewards[ifAt - 2]!.name(), checksum(GET_GOAL_TOTAL));
    const compared = rewards.slice(ifAt + 1, ifAt + 8);
    assert.deepEqual(
        compared.map((t) => t.t),
        [0x0e, 0x2d, 0x16, 0x07, 0x2d, 0x16, 0x0f],
    );
    assert.equal(compared[5]!.name(), checksum("goal_total"));
    // (the text: FormatText with the total)
    assert.equal(got[0]!.name(), checksum(GET_GOAL_TOTAL));
    assert.equal(got[2]!.name(), checksum("FormatText"));
    const formatted = got.find((t) => t.t === 0x1b)!.p.toString("latin1");
    assert.equal(formatted, "Incredible! You beat all %n goals in the game!\0");
    // (a script without the goal points command, and a number elsewhere, are left alone)
    const other = [op(0x2d), nm("goal_points"), op(0x07), int(190)];
    assert.equal(goalTotalEdits(source, other, names), 0);
    assert.equal(other.length, 4);
});
