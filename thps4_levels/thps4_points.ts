// NOT ORIGINAL - THPS4's pro points (its goal points) in the ported career (round C4PROPTS).
//
// THPS4 pays one goal point per goal (CGoal::Win; the engine's ported_career_goal_won gives it), shows it on the HUD as
// PRO PTS beside the cash (goal_utilities.qb GoalManager_ShowGoalPoints / HideGoalPoints, called at the start and end of
// every goal: the cash_goal sprite with the cash_text and goal_points_text numbers) and spends it on levels: a level
// whose cost (gamemenu.qb level_select_menu_level_info points_to_unlock - 8 each for the six levels bought with goal
// points, -1 for the two bought with cash in the shop) is affordable and whose PreReq_flags are all set is bought in the
// level select (GoalManager_SpendGoalPoints, level_select_spend_points - the career's own menu does that:
// ported_careers.ts ported_career_unlock). And when a goal's win brings the unspent points to the sum of the costs of the
// levels still locked up to some level (goal_utilities.qb goal_give_rewards, after the reward point: `if
// GotParam awarded_goal_point`), the game says "You have enough goal points to go to a new level." (goal_new_level_unlocked:
// Change Level / Keep Playing).
//
// goal_give_rewards is THPS4's own, translated with the career. What the translation needs to give THPS4's answer there:
//   - the level table it reads: THUG2's own level_select_menu_level_info is the global of that name, with THUG2's costs and
//     flags; the career carries THPS4's as thps4_level_select_menu_level_info - its converted levels bought with goal
//     points, their flags the career's own (ported_career_open_<level>: PortedCareer_SetFlag when bought);
//   - THPS4's global flags (GetGlobalFlag / SetGlobalFlag - a level bought, GOT_ALL_GOALS) as the career's flags
//     (PortedCareer_GetFlag / SetFlag: named, saved with the career); THUG2's take numbers and ignore a name;
//   - `IsDemo` false (a command THUG2 hasn't: it left `if ! IsDemo` - the whole level check - as never true);
//   - GoalManager_ProSpecificChallengesUnlocked true (the pro challenges aren't ported: the dialog that sends the player to
//     a pro challenge never shows - what it checks is the pro challenges THUG2 has none of);
//   - (round PROGOALS) THPS4's own steps to its pro challenges and Master goals left to the career's goal tiers
//     (thps4_career.ts GOAL_TIERS, the engine's ported_career::open_goal_tiers - a level's pro goals once its main goals
//     are all won, its Master goals once its pro goals are): the 90-point step that turns the skater pro (GoalManager_TurnPro
//     0x004F0440 when the goal won with the 90 goal points behind it - points_to_pro_challenge - is the skater's pro
//     challenge: `if GotParam pro_specific_challenge { GoalManager_TurnPro ... just_turned_pro }`) never taken - that
//     guard NEVER (proGuardEdits; round GOALOUTRO had made it ALWAYS, turning the career pro at its 90th point, before
//     the pro challenges were ported) - and the one that unlocks the pro challenges never reached (ProSpecificChallengesUnlocked
//     ALWAYS, above);
//   - (round PROGOALS) the pro challenges playable by any skater: THPS4 showed a pro challenge's trigger only to the
//     skater whose pro it is (GoalManager_InitGoalTrigger / goal_deactivate: the pro's last name from
//     goal_pro_last_name_checksums against the skater profile's name - return, or kill the trigger, when they differ).
//     The statements that look that name up are left out (pairingEdits), so the test that follows never holds;
//   - the dialog's Change Level the career's own level list with its Back handing the goal flow back
//     (ported_career_new_level_accept) - THUG2's launch_level_select_menu there ends in the career's menu, which would
//     leave the goal waiting for the dialog to finish for ever;
//   - GoalManager_ShowGoalPoints / HideGoalPoints (THPS4's HUD elements THUG2 hasn't) showing and hiding the career's
//     HUD bar, with its PRO PTS and CASH (update_goal_points_display in the overlay's panelstuff).

import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import type { Thps4LevelInfo } from "./thps4_career.ts";

export const GOAL_UTILITIES = "goal_utilities.qb";
export const LEVEL_TABLE = "level_select_menu_level_info";
export const OWN_TABLE = "thps4_level_select_menu_level_info";
export const GET_FLAG = "PortedCareer_GetFlag";
export const SET_FLAG = "PortedCareer_SetFlag";
export const NEW_LEVEL_ACCEPT = "ported_career_new_level_accept";
export const GET_GOAL_TOTAL = "PortedCareer_GetGoalTotal";
// The engine's and the overlay's names the translated scripts now call (the translator takes them as provided).
export const PROVIDED: readonly number[] = [
    GET_FLAG,
    SET_FLAG,
    NEW_LEVEL_ACCEPT,
    GET_GOAL_TOTAL,
    "update_goal_points_display",
].map(checksum);

// A name token replaced (never a parameter's key: `name = ...`).
export const NAME_EDITS: ReadonlyMap<number, string> = new Map([
    [checksum(LEVEL_TABLE), OWN_TABLE],
    [checksum("GetGlobalFlag"), GET_FLAG],
    [checksum("SetGlobalFlag"), SET_FLAG],
    [checksum("IsDemo"), scriptPort.NEVER],
    [checksum("GoalManager_ProSpecificChallengesUnlocked"), scriptPort.ALWAYS],
    [checksum("thps4_goal_new_level_accept"), NEW_LEVEL_ACCEPT],
]);

// A script's body replaced by one statement: a command and its bare flags.
export const HUD_SCRIPTS: ReadonlyMap<string, readonly string[]> = new Map([
    // (round C4GOALUI: `goal` - the goal's own channel of the panel's visibility, which THUG2's HUD-wide GoalManager_ShowPoints
    // doesn't undo: the overlay's ported_career_goal_points_panel)
    ["thps4_GoalManager_ShowGoalPoints", ["update_goal_points_display", "show", "need_text", "goal"]],
    ["thps4_GoalManager_HideGoalPoints", ["update_goal_points_display", "hide", "goal"]],
]);

// THPS4's TemporarilyDisableInput (goal_utilities.qb) blocks the menus' input AND the skater's pad for `time`, then gives
// both back. THUG2's (the script a goal's intro spawns the same way) blocks the menus only: the skater's pad is held by the
// intro itself - Skater_GoalInit's DisablePlayerInput - until the intro's end gives it back. THPS4's gave it back 1.5 s
// into the intro, in the middle of the goal's dialog, and THUG2's on-foot skater then walked about (round C4GOALUI):
// the pad statements of THPS4's script are left out, the menu lock kept.
export const MENU_LOCK_ONLY = "thps4_TemporarilyDisableInput";
const PAD_COMMANDS: readonly number[] = ["DisablePlayerInput", "EnablePlayerInput", "GetSkaterId"].map(checksum);

export function openFlag(level: string): string {
    return `ported_career_open_${level.toLowerCase()}`;
}

// THPS4's level table as the career carries it: the levels bought with goal points (points_to_unlock above 0) that are
// converted (`converted`: THPS4's load script, lower case -> the converted level's name), each with its flag and the
// flags of the levels that must be open first (those bought with points too - a level open from the start has no flag
// to wait for). THPS4's own order: goal_give_rewards sums the costs in it.
export function levelTable(
    info: readonly Thps4LevelInfo[],
    converted: ReadonlyMap<string, string>,
    names: Map<number, string>,
): QbValue[] {
    const key = (text: string): Name => {
        names.set(checksum(text), text);
        return new Name(checksum(text));
    };
    const bought = new Map(info.filter((l) => l.points > 0 || l.points < 0).map((l) => [l.load, l]));
    const out: QbValue[] = [];
    for (const l of info) {
        const level = converted.get(l.load);
        if (level === undefined || l.points <= 0) continue;
        const prereq = l.after.flatMap((a) => {
            const other = converted.get(a);
            return other !== undefined && bought.has(a) ? [key(openFlag(other))] : [];
        });
        out.push(
            new Struct([
                [key("text"), l.text],
                [key("level"), key(l.load)],
                [key("flag"), key(openFlag(level))],
                [key("points_to_unlock"), l.points],
                ...(prereq.length ? ([[key("PreReq_flags"), prereq]] as [Name, QbValue][]) : []),
            ]),
        );
    }
    return out;
}

// The edits to goal_utilities.qb's source (after the career's renames - THPS4's own names then carry the career's
// prefix): the names above, the HUD scripts' bodies, and the level table global. Returns how many names were replaced.
// The guard of each GoalManager_TurnPro (the nearest `GotParam pro_specific_challenge` before it in its script) made
// NEVER - the career's goal tiers open the Master goals (above). Returns how many guards were changed.
const TURN_PRO = checksum("GoalManager_TurnPro");
const GOT_PARAM = checksum("GotParam");
const PRO_CHALLENGE = checksum("pro_specific_challenge");
export function proGuardEdits(body: scriptPort.Tok[]): number {
    let changed = 0;
    for (let k = 0; k < body.length; k++) {
        if (body[k]!.t !== 0x16 || body[k]!.name() !== TURN_PRO) continue;
        for (let j = k - 1; j > 0; j--) {
            const arg = body[j]!;
            const command = body[j - 1]!;
            if (arg.t !== 0x16 || arg.name() !== PRO_CHALLENGE) continue;
            if (command.t !== 0x16 || command.name() !== GOT_PARAM) continue;
            body.splice(j - 1, 2, scriptPort.nameTok(checksum(scriptPort.NEVER), command.i));
            k -= 1;
            changed += 1;
            break;
        }
    }
    return changed;
}

// The statements of a script that read THPS4's pro pairing table (goal_utilities.qb goal_pro_last_name_checksums: a pro's
// first name -> the skater name of that pro; under the career's prefix, as every goal_utilities global) left out (above).
const CAREER_PREFIX = "thps4_"; // (thps4_career.ts PREFIX - not imported: that module imports this one)
const PRO_PAIRING = checksum(`${CAREER_PREFIX}goal_pro_last_name_checksums`);
export function pairingEdits(body: scriptPort.Tok[]): scriptPort.Tok[] | null {
    const all = scriptPort.statements(body);
    const kept = all.filter((st) => !st.some((t) => t.t === 0x16 && t.name() === PRO_PAIRING));
    return kept.length === all.length ? null : kept.flat();
}

export function editGoalUtilities(
    source: scriptPort.Source,
    names: Map<number, string>,
    table: QbValue[] | null,
): number {
    let changed = 0;
    const text = (n: number): string => names.get(n) ?? source.names.get(n) ?? "";
    for (const [script, body] of source.scripts) {
        const guards = proGuardEdits(body);
        if (guards) names.set(checksum(scriptPort.NEVER), scriptPort.NEVER);
        changed += guards;
        changed += goalTotalEdits(source, body, names);
        const unpaired = pairingEdits(body);
        if (unpaired !== null) {
            body.length = 0;
            body.push(...unpaired);
            changed += 1;
        }
        for (let k = 0; k < body.length; k++) {
            const tok = body[k]!;
            const value = tok.name();
            if (value === null || body[k + 1]?.t === 0x07) continue;
            const to = NAME_EDITS.get(value);
            if (to === undefined) continue;
            if (to === OWN_TABLE && table === null) continue;
            names.set(checksum(to), to);
            body[k] = scriptPort.nameTok(checksum(to), tok.i);
            changed += 1;
        }
        if (text(script) === MENU_LOCK_ONLY) {
            const kept = scriptPort
                .statements(body)
                .filter((st) => !st.some((t) => PAD_COMMANDS.includes(t.name() ?? -1)));
            source.scripts.set(script, kept.flat());
            changed += 1;
            continue;
        }
        const hud = HUD_SCRIPTS.get(text(script));
        if (hud !== undefined) {
            // (a script's first line is its defaults' line: an empty one first, or the statement's names were read as
            // the script's default parameters and the call never ran - the career's HUD scripts did nothing, so the
            // panel was never hidden for a goal; round C4GOALUI)
            source.scripts.set(script, [
                new scriptPort.Tok(0x01, Buffer.alloc(0), 0),
                ...hud.map((n) => {
                    names.set(checksum(n), n);
                    return scriptPort.nameTok(checksum(n), 0);
                }),
                new scriptPort.Tok(0x01, Buffer.alloc(0), 0),
            ]);
            changed += 1;
        }
    }
    if (table !== null) source.globals.set(checksum(OWN_TABLE), table);
    return changed;
}

// (round GOALFLOW) THPS4's "got all goals" is a goal count written into goal_utilities.qb: goal_give_rewards'
// `if (<goal_points> = 190)` after GoalManager_GetNumberOfGoalPoints - every goal THPS4 had, its minigames' too - and
// the number again in the text of the script that guard runs (goal_got_all_goals: "You beat all 190 goals"). A ported
// career has the goals its levels register (the minigames aren't ported): the count compared is the career's
// (the engine's PortedCareer_GetGoalTotal, into <goal_total>), and the text says that number (FormatText). Each
// comparison of the points GoalManager_GetNumberOfGoalPoints returns with a whole number, and each string naming that
// number in a script its guarded block calls, edited. Returns how many were changed.
const GOAL_POINTS_COMMAND = checksum("GoalManager_GetNumberOfGoalPoints");
const GOAL_POINTS = checksum("goal_points");
const GOAL_TOTAL = checksum("goal_total");
const FORMAT_TEXT = checksum("FormatText");
const TEXT_NAME = checksum("TextName");
const COUNT_KEY = checksum("n");
const IFS: readonly number[] = [0x25, 0x47];
const ENDIF = 0x28;
const localTok = (i: number): scriptPort.Tok => new scriptPort.Tok(0x2d, Buffer.alloc(0), i);
const eolTok = (i: number): scriptPort.Tok => new scriptPort.Tok(0x01, Buffer.alloc(0), i);
const intOf = (t: scriptPort.Tok | undefined): number | null => (t?.t === 0x17 ? t.p.readInt32LE(0) : null);
export function goalTotalEdits(source: scriptPort.Source, body: scriptPort.Tok[], names: Map<number, string>): number {
    if (!body.some((t) => t.name() === GOAL_POINTS_COMMAND)) return 0;
    let changed = 0;
    let counted = false;
    for (let k = 0; k < body.length; k++) {
        const t = body[k]!;
        if (t.name() === GOAL_POINTS_COMMAND) counted = true;
        const count = intOf(body[k + 3]);
        if (
            !counted ||
            t.t !== 0x2d ||
            body[k + 1]?.name() !== GOAL_POINTS ||
            body[k + 2]?.t !== 0x07 ||
            count === null
        )
            continue;
        // the guarded block's script calls (to the guard's endif): the count named in their strings
        let depth = 1;
        for (let j = k; j < body.length; j++) {
            if (IFS.includes(body[j]!.t)) depth += 1;
            if (body[j]!.t === ENDIF && --depth <= 0) break;
            const called = body[j]!.name();
            const callee = called === null ? undefined : source.scripts.get(called);
            if (callee !== undefined && callee !== body) changed += countTextEdits(callee, count);
        }
        body.splice(k + 3, 1, localTok(t.i), scriptPort.nameTok(GOAL_TOTAL, t.i));
        // (the total fetched where the count is: at the start of the guard's statement)
        let start = k;
        while (start > 0 && !scriptPort.EOL.includes(body[start - 1]!.t)) start -= 1;
        body.splice(start, 0, scriptPort.nameTok(checksum(GET_GOAL_TOTAL), t.i), eolTok(t.i));
        k += 3;
        changed += 1;
    }
    if (changed)
        for (const n of [GET_GOAL_TOTAL, "goal_total", "FormatText", "TextName", "n"]) names.set(checksum(n), n);
    return changed;
}

// `<x> = "... N ..."` -> `PortedCareer_GetGoalTotal` / `FormatText TextName=x "... %n ..." n=<goal_total>`.
function countTextEdits(body: scriptPort.Tok[], count: number): number {
    const number = new RegExp(`(?<![0-9])${String(count)}(?![0-9])`, "g");
    const naming = new RegExp(number.source);
    let changed = 0;
    for (let k = 0; k + 3 < body.length; k++) {
        const [local, key, equals, text] = [body[k]!, body[k + 1]!, body[k + 2]!, body[k + 3]!];
        if (local.t !== 0x2d || key.t !== 0x16 || equals.t !== 0x07 || text.t !== 0x1b) continue;
        const old = text.p.toString("latin1");
        if (!naming.test(old)) continue;
        const formatted = Buffer.from(old.replace(number, "%n"), "latin1");
        body.splice(
            k,
            4,
            scriptPort.nameTok(checksum(GET_GOAL_TOTAL), key.i),
            eolTok(key.i),
            scriptPort.nameTok(FORMAT_TEXT, key.i),
            scriptPort.nameTok(TEXT_NAME, key.i),
            new scriptPort.Tok(0x07, Buffer.alloc(0), key.i),
            key,
            new scriptPort.Tok(0x1b, formatted, key.i),
            scriptPort.nameTok(COUNT_KEY, key.i),
            new scriptPort.Tok(0x07, Buffer.alloc(0), key.i),
            localTok(key.i),
            scriptPort.nameTok(GOAL_TOTAL, key.i),
        );
        changed += 1;
    }
    return changed;
}
