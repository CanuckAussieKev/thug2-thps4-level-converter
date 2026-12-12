// NOT ORIGINAL - tests of thps4_run_state.ts (no game data): RunStarted put before every statement that resets the
// skater in THPS4, on the same skater, once; the audit's timed goals followed to their start.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { type Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    isKillZoneScript,
    resetStatements,
    resettingScripts,
    startRunsWhereReset,
    statements,
    timedGoals,
} from "./thps4_run_state.ts";

const nm = (s: string): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
const local = (s: string): Tok[] => [op(0x2d), nm(s)];
const eq = (): Tok => op(0x07);
const eol = (): Tok => op(0x01);
const source = (scripts: [string, Tok[]][], globals: [string, unknown][] = []): Source =>
    ({
        scripts: new Map(scripts.map(([k, v]) => [checksum(k), v])),
        globals: new Map(globals.map(([k, v]) => [checksum(k), v])),
    }) as unknown as Source;
const known = new Map(
    [
        "RunStarted",
        "Skater",
        "ResetSkaters",
        "KillSkater",
        "node_name",
        "restart_node",
        "SK3_KillSkater",
        "SK3_Finish",
        "PlaySound",
        "goal_start",
        "Wait",
    ].map((s) => [checksum(s), s]),
);
const text = (toks: readonly Tok[]): string =>
    toks
        .map((t) =>
            t.t === 0x16
                ? (known.get(t.name()!) ?? "?")
                : t.t === 0x2d
                  ? "<"
                  : t.t === 0x42
                    ? ":"
                    : t.t === 0x07
                      ? "="
                      : t.t === 0x01
                        ? ";"
                        : `#${t.t}`,
        )
        .join(" ")
        .replace(/< (\w+)/g, "<$1>");

test("startRunsWhereReset: RunStarted before ResetSkaters (the skater's) and a member KillSkater (its object's), once", () => {
    const goalStart = [
        nm("PlaySound"),
        eol(),
        nm("ResetSkaters"),
        nm("node_name"),
        eq(),
        ...local("restart_node"),
        eol(),
        nm("Skater"),
        op(0x42),
        nm("KillSkater"),
        eol(),
    ];
    const s = source([["goal_start", goalStart]]);
    assert.deepEqual(startRunsWhereReset([s], new Set()), { added: 2, already: 0 });
    assert.equal(
        text(s.scripts.get(checksum("goal_start"))!),
        "PlaySound ; Skater : RunStarted ; ResetSkaters node_name = <restart_node> ; Skater : RunStarted ; Skater : KillSkater ;",
    );
    // a second run over the same sources adds nothing
    assert.deepEqual(startRunsWhereReset([s], new Set()), { added: 0, already: 2 });
    assert.deepEqual(resetStatements(s.scripts.values(), new Map([[checksum("ResetSkaters"), true]])), {
        total: 1,
        withRunStarted: 1,
    });
});

test("startRunsWhereReset: a resetting script the port runs as THUG2's gets RunStarted at its calls; a brought one inside", () => {
    // SK3_KillSkater -> SK3_Finish -> KillSkater; THUG2 has SK3_KillSkater (its own runs), not SK3_Finish
    const sources = [
        source([
            ["SK3_KillSkater", [nm("Wait"), eol(), nm("SK3_Finish"), eol()]],
            ["SK3_Finish", [nm("KillSkater"), eol()]],
            ["goal_start", [nm("SK3_KillSkater"), eol()]],
        ]),
    ];
    assert.deepEqual(
        [...resettingScripts(sources[0]!.scripts)].sort(),
        [checksum("SK3_KillSkater"), checksum("SK3_Finish"), checksum("goal_start")].sort(),
    );
    startRunsWhereReset(sources, new Set([checksum("SK3_KillSkater")]));
    assert.equal(text(sources[0]!.scripts.get(checksum("goal_start"))!), "RunStarted ; SK3_KillSkater ;");
    assert.equal(text(sources[0]!.scripts.get(checksum("SK3_Finish"))!), "RunStarted ; KillSkater ;");
    // (SK3_KillSkater itself calls SK3_Finish, which THUG2 hasn't: brought, it resets inside)
    assert.equal(text(sources[0]!.scripts.get(checksum("SK3_KillSkater"))!), "Wait ; SK3_Finish ;");
});

test("statements: a structure argument spanning lines is one statement", () => {
    const body = [nm("PlaySound"), op(0x03), eol(), nm("Wait"), eol(), op(0x04), eol(), nm("ResetSkaters"), eol()];
    assert.deepEqual(statements(body), [
        [0, 6],
        [7, 8],
    ]);
});

test("timedGoals: a wrapper call with show_goal_timer followed to its activate script's first reset", () => {
    const params = new Struct([[new Name(checksum("activate")), new Name(checksum("counter_activate"))]]);
    const scripts: [string, Tok[]][] = [
        ["lvl_career_goals", [nm("Lvl_AddGoal_Counter"), eol()]],
        ["Lvl_AddGoal_Counter", [nm("AddGoal_Counter"), nm("show_goal_timer"), eol()]],
        ["AddGoal_Counter", [nm("GoalManager_AddGoal"), nm("params"), eq(), nm("counter_params"), eol()]],
        ["counter_activate", [nm("goal_start"), eol()]],
        ["goal_start", [nm("ResetSkaters"), eol()]],
    ];
    const resets = new Map([[checksum("ResetSkaters"), true]]);
    const s = source(scripts, [["counter_params", params]]);
    const row = (): string => timedGoals("lvl", [s], checksum("lvl_career_goals"), new Map(), resets)[0]!.start;
    assert.equal(row(), "stale");
    startRunsWhereReset([s], new Set());
    assert.equal(row(), "reset");
});

test("isKillZoneScript: a kill command line (core's kill zones) - not a script that also does something else", () => {
    assert.equal(
        isKillZoneScript([eol(), nm("SK3_KillSkater"), nm("node_name"), eq(), nm("restart_node"), eol()]),
        true,
    );
    assert.equal(isKillZoneScript([eol(), nm("SK3_KillSkater"), eol(), nm("PlaySound"), eol()]), false);
    assert.equal(isKillZoneScript([eol(), nm("PlaySound"), eol()]), false);
});
