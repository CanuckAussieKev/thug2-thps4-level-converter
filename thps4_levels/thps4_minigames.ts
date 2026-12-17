// NOT ORIGINAL - THPS4's minigames in the ported career (round T4MINI).
//
// THPS4's minigames are goals of their own kind: a level's goals script registers them as it registers its goals
// (goal_utilities.qb AddMinigame_Timer / _Height / _TimedCombo / _Fountain / _Fountain2 / _trickspot / _Generic..4,
// each GoalManager_CreateGoalName goal_type="minigame_..." and GoalManager_AddGoal with its file's GenericParams -
// minigame_*.qb - which carry the bare flag `minigame`). THPS4's engine makes a goal with that flag its minigame class
// (Skate4.exe's AddGoal 0x004EA4E0: the `minigame` test before betting_guy / tetris / horse, the class's constructor
// 0x004F35D0, vtable 0x0058B2F0): no goal point and no win - nothing it does calls the goal's Win, and the cheats' "beat
// every goal" (0x004EDFC0) skips it -, cash paid by its scripts (GoalManager_AwardMinigameCash, up to the minigame's
// cash_limit, which runs out), its record (GoalManager_CheckMinigameRecord) and the cash left saved with the career.
// Its count is not in THPS4's TOTAL GOALS (n / 190): the goal points only the goals' wins give (0x004E9A10).
//
// The engine's side is THPS4's minigame class (src/game/goals/goal_minigame.h) and its commands, which the career's
// scripts call by the names below; the betting commands are THPS4's betting guy's (a goal with the flag
// `betting_guy`, AddBettingGuy) - no level of THPS4 registers one (no script calls AddBettingGuy: 0 calls in its data),
// so they find none and do what THPS4's do then: nothing, false.

import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// THPS4's commands -> the engine's (source edits before the translation, as thps4_cash.ts COMMAND_EDITS).
const COMMANDS: readonly (readonly [string, string])[] = [
    ["GoalManager_AwardMinigameCash", "PortedCareer_AwardMinigameCash"],
    ["GoalManager_AddMinigameTime", "PortedCareer_AddMinigameTime"],
    ["GoalManager_CheckMinigameRecord", "PortedCareer_CheckMinigameRecord"],
    ["GoalManager_InitializeAllMinigames", "PortedCareer_InitializeAllMinigames"],
    ["GoalManager_DeactivateAllMinigames", "PortedCareer_DeactivateAllMinigames"],
    ["GoalManager_BetIsActive", "PortedCareer_BetIsActive"],
    ["GoalManager_BetOffered", "PortedCareer_BetOffered"],
    ["GoalManager_BetAccepted", "PortedCareer_BetAccepted"],
    ["GoalManager_BetRefused", "PortedCareer_BetRefused"],
    ["GoalManager_MoveBettingGuyNow", "PortedCareer_MoveBettingGuyNow"],
    ["GoalManager_WinBet", "PortedCareer_WinBet"],
    ["GoalManager_StartBetAttempt", "PortedCareer_StartBetAttempt"],
    ["GoalManager_EndBetAttempt", "PortedCareer_EndBetAttempt"],
];
export const COMMAND_EDITS: ReadonlyMap<number, number> = new Map(
    COMMANDS.map(([from, to]) => [checksum(from), checksum(to)]),
);
// The engine's commands the career's scripts call (the translator takes them as the career's own).
export const PROVIDED: readonly number[] = COMMANDS.map(([, to]) => checksum(to));
export const COMMAND_NAMES: readonly string[] = COMMANDS.map(([, to]) => to);

// The scripts THPS4's engine starts by name, none of its scripts calling them, so the career brings them as roots (round
// GOALSWEEP: in every level - they were looked for only in a level with minigames, and by the name they have before the
// career's prefix: no career had them, and a minigame paid without a word). The engine runs the career's version
// (ported_career::hook_script, the script prefix):
// - GoalManager_AwardMinigameCash's (0x004F3830) panel messages - minigame_got_cash with the amount paid,
//   minigame_cash_depleted once its cash_limit is spent (minigame_utilities.qb);
// - goal_highcombo_check_score: a combo landed while a high combo goal runs (goal_highcombo.qb);
// - goal_no_valid_key_combos: a trick goal whose skater knows too few tricks (goal_utilities.qb);
// - goal_got_flag_sound: one of a goal's flags set (goal_utilities.qb).
// Not goal_play_stream: THUG2's plays the voice the engine has loaded ahead for the speaker's mouth; THPS4's starts it
// again by name.
const ENGINE_SCRIPTS: readonly string[] = [
    "minigame_got_cash",
    "minigame_cash_depleted",
    "goal_highcombo_check_score",
    "goal_no_valid_key_combos",
    "goal_got_flag_sound",
];

// Those of them `bodies` has, by the career's name (`prefix` + name).
export function engineScripts(prefix: string, bodies: { has(name: number): boolean }): number[] {
    return ENGINE_SCRIPTS.map((n) => checksum(prefix + n)).filter((n) => bodies.has(n));
}

const MINIGAME = checksum("minigame");

// Whether a goal wrapper registers a minigame: a global it names (its GenericParams) carries the bare flag `minigame`
// - the flag THPS4's engine tests.
export function isMinigameWrapper(body: readonly scriptPort.Tok[], globals: ReadonlyMap<number, qb.QbValue>): boolean {
    for (const t of body) {
        const name = t.t === 0x16 ? t.name() : null;
        if (name === null) continue;
        const value = globals.get(name);
        if (
            value instanceof Struct &&
            value.entries.some(([k, v]) => k === null && v instanceof Name && v.value === MINIGAME)
        )
            return true;
    }
    return false;
}

// --- RunObjectMemberFunction ---------------------------------------------------------------------------------------
//
// THPS4's `RunObjectMemberFunction id=<object> <function> [params={...}]` (Skate4.exe 0x00510240: the object of that id
// - a moving object or a ped -, its member function called with the params; false with a warning when there's none) is
// THUG2's `<object>:<function> {...}`: the same call on the same object (THUG2 has no RunObjectMemberFunction). THPS4's
// goals and minigames use it (goal_collect / goal_race / goal_skate_letters' Obj_ClearExceptions on the pick-ups,
// goal_horse's Obj_ClearException, minigame_height / minigame_fountain's on the trigger object, betting_guy's
// Obj_Visible / Obj_MoveToNode). A source edit before the translation (the statement as THUG2's object call).
const RUN_MEMBER = checksum("RunObjectMemberFunction");
const ID = checksum("id");
const PARAMS = checksum("params");

// The statement starting at `k` (the command's token) up to its line's end: [end index (exclusive, before the EOL)].
function lineEnd(body: readonly scriptPort.Tok[], k: number): number {
    let depth = 0;
    for (let j = k; j < body.length; j++) {
        const t = body[j]!.t;
        if (t === 0x03 || t === 0x05) depth += 1;
        else if (t === 0x04 || t === 0x06) depth -= 1;
        else if (depth <= 0 && scriptPort.EOL.includes(t)) return j;
    }
    return body.length;
}

// The value at `j` (a name, `<arg>`, or a structure): its tokens' end (exclusive).
function valueEnd(body: readonly scriptPort.Tok[], j: number): number {
    const t = body[j]?.t;
    if (t === 0x2d) return j + 2; // <arg>
    if (t === 0x03) {
        let depth = 0;
        for (let i = j; i < body.length; i++) {
            if (body[i]!.t === 0x03) depth += 1;
            else if (body[i]!.t === 0x04 && --depth === 0) return i + 1;
        }
        return body.length;
    }
    return j + 1;
}

// Every `RunObjectMemberFunction id=<x> <fn> [params={...}]` statement of `body` made `<x>:<fn> {...}`. The count.
export function memberCalls(body: scriptPort.Tok[]): number {
    let changed = 0;
    for (let k = 0; k < body.length; k++) {
        const tok = body[k]!;
        if (tok.t !== 0x16 || tok.name() !== RUN_MEMBER) continue;
        if (k > 0 && !scriptPort.EOL.includes(body[k - 1]!.t)) continue;
        const end = lineEnd(body, k);
        let object: scriptPort.Tok[] | null = null;
        let fn: scriptPort.Tok | null = null;
        let params: scriptPort.Tok[] = [];
        let ok = true;
        for (let j = k + 1; j < end; ) {
            const t = body[j]!;
            if (t.t === 0x16 && body[j + 1]?.t === 0x07) {
                const from = j + 2;
                const to = valueEnd(body, from);
                if (t.name() === ID) object = body.slice(from, to);
                else if (t.name() === PARAMS && body[from]?.t === 0x03) params = body.slice(from, to);
                else ok = false;
                j = to;
            } else if (t.t === 0x16 && fn === null) {
                fn = t;
                j += 1;
            } else {
                ok = false;
                j += 1;
            }
        }
        if (!ok || object === null || fn === null) continue;
        const i = tok.i;
        const colon = new scriptPort.Tok(0x42, Buffer.alloc(0), i);
        const call = [...object, colon, fn, ...params];
        body.splice(k, end - k, ...call);
        changed += 1;
    }
    return changed;
}
