// NOT ORIGINAL - THPS4's cash in the ported career (round C4CASH).
//
// THPS4 pays cash for its goals: goal_rewards.qb lists each goal {reward_cash=250 | 500 | 1200} (with reward_stat /
// reward_trickslot for some); its engine's reward function (Skate4.exe 0x004E9A10, the one that gives the goal's stat
// point) copies a goal's reward_cash into the rewards' `cash`, which goal_utilities.qb goal_give_rewards reads:
// `GoalManager_AddCash <cash>`, then goal_got_cash ("You got $250!" - panel message, the cash sound) and the "Press X to
// continue" box. The goal points are separate (one per goal: CGoal::Win 0x004E6470, the engine's ported_career_goal_won
// here); THPS4 has no other "pro points" - its goal points (TOTAL GOALS: n / 190) are what its pro challenge and its
// levels' prices count. The cash is spent in the skate shop (decks, skaters, levels, cheats: secrets_menu.qb,
// boardshop.qb - GoalManager_SpendCash) and picked up as the levels' cash icons (cash_icons.qb: GoalManager_AddCash
// <amount>, once per icon, its flag kept per level).
//
// In the ported career:
//   - each goal THPS4 pays cash for is registered with its reward_cash (rewardCashRewrite: the engine's get_prize_struct
//     gives the rewards' `cash` from it, as THPS4's does - and only on the goal's first win in the career: the reward
//     record, career_rewards.h);
//   - THPS4's goal_give_rewards then runs as it does there, its `GoalManager_AddCash` the engine's PortedCareer_AddCash
//     (the career's money, saved with its progress; the HUD's goal points bar shows it);
//   - the careers' json lists what each goal pays (`cash.goals`): the engine pays a career file made before the cash
//     what its rewarded goals paid, and the progress screen shows the total.

import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// The engine's commands the career's scripts call (the translator takes them as the career's own).
export const ADD_CASH = "PortedCareer_AddCash";
export const GET_CASH = "PortedCareer_GetCash";
// (round CASHRIDE: and the icons' set-up script, which the icons' own trigger scripts call - iconInitCalls)
export const PROVIDED: readonly number[] = [
    checksum(ADD_CASH),
    checksum(GET_CASH),
    checksum("ported_career_cash_icon"),
];

const REWARD_CASH = checksum("reward_cash");

// The goals THPS4 pays cash for (goal_rewards.qb goal_rewards: <goal id> -> its reward_cash), by goal id's checksum.
export function cashRewards(goalRewards: QbValue | undefined): Map<number, number> {
    const out = new Map<number, number>();
    if (!(goalRewards instanceof Struct)) return out;
    for (const [goal, rewards] of goalRewards.entries) {
        if (goal === null || !(rewards instanceof Struct)) continue;
        const value = rewards.get("reward_cash");
        if (typeof value === "number" && Number.isInteger(value) && value > 0) out.set(goal.value, value);
    }
    return out;
}

// A goal wrapper's call given THPS4's reward_cash for its goal, composed after the career's own rewrite of it (`then`).
export function rewardCashRewrite(
    amount: number,
    then: ((toks: scriptPort.Tok[]) => scriptPort.Tok[] | null) | undefined,
): (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null {
    return (toks) => {
        const done = then === undefined ? toks : then(toks);
        if (done === null || done.some((t) => t.name() === REWARD_CASH)) return done;
        let end = done.length;
        while (end > 0 && scriptPort.EOL.includes(done[end - 1]!.t)) end--;
        const i = done[0]!.i;
        const added = [
            scriptPort.nameTok(REWARD_CASH, i),
            new scriptPort.Tok(0x07, Buffer.alloc(0), i),
            new scriptPort.Tok(0x17, Buffer.from(Int32Array.of(amount).buffer), i),
        ];
        return [...done.slice(0, end), ...added, ...done.slice(end)];
    };
}

// THPS4's cash commands as the engine's, as source edits before the translation (thps4_career.ts callLocalCommands: the
// translator checks the command it then finds - a rewrite's new name isn't checked): GoalManager_AddCash <amount> ->
// PortedCareer_AddCash <amount>, GoalManager_GetCash -> PortedCareer_GetCash (gives `cash`).
export const COMMAND_EDITS: ReadonlyMap<number, number> = new Map([
    [checksum("GoalManager_AddCash"), checksum(ADD_CASH)],
    [checksum("GoalManager_GetCash"), checksum(GET_CASH)],
]);

// What the goals of a level pay: goal id (as the career lists it) -> its cash.
export function goalCash(goals: readonly string[], rewards: ReadonlyMap<number, number>): Record<string, number> {
    const out: Record<string, number> = {};
    for (const goal of goals) {
        const amount = rewards.get(checksum(goal));
        if (amount !== undefined) out[goal] = amount;
    }
    return out;
}

// --- the levels' cash icons (round C4PROPTS) --------------------------------------------------------------------------
//
// THPS4's cash icons: TRG_CASH_ICON_01..25 in each level's node array (GameObject, Type Goal_Money, model
// gameobjects\goal_money\goal_money.mdl, CreatedAtStart, trigger script `Init_Cash_Icon Name=<icon>` in the level's .qb).
// cash_icons.qb: init_cash_icon spins and hovers the icon (Obj_RotY 250, Obj_Hover Amp 10) with an inner radius of 5
// and a SkaterInRadius exception; got_cash_icon sets the icon's flag (64..88, kept per level in the career's save),
// GoalManager_AddCash <amount> - the amount is init_cash_icon's own first line, `amount = 100` -, says "You got $%i" or,
// when the level's last icon is taken, "All cash cleared in this level!", and dies; initialize_cash_icons (the level
// load) kills the icons already taken in the career and every icon outside it.
// In the ported career the icons are career nodes (the framework's pick-up, as THPS3's stat points: ported_career_cash_icon,
// params flag / flags / amount): the engine's career flags keep which are taken (a flag per icon, <level>'s own:
// ported_cash_<level>_<n>), PortedCareer_AddCash pays.
// (round CASHRIDE) Each icon runs its own THPS4 trigger script, its `Init_Cash_Icon Name=<icon>` the framework's
// `ported_career_cash_icon <...>` (the node's params handed on - iconInitCalls, a source edit): what else THPS4's script
// does is kept. Carnival's TRG_CASH_ICON_02 / 05 / 09 / 20 / 21Script go on `Obj_LockToObject ObjectName=<ride> (offset)
// NoRotation` - two Ferris wheel cars, the rocket ride's car, the Gravitron -, and ride with it; given only the
// framework's script, they hung where their nodes are while the rides turned.
export const ICON_PREFIX = "trg_cash_icon_";
export const ICON_SCRIPT = "ported_career_cash_icon";
const INIT_ICON = checksum("Init_Cash_Icon");

// THPS4's icon set-up call as the framework's, in a script's body (each statement that starts with it): the whole
// statement `Init_Cash_Icon <its params>` -> `ported_career_cash_icon <its params> <...>` - the framework's script reads the icon's
// flag, flags and amount from the node's params, which the trigger script was given. The number of calls changed.
export function iconInitCalls(body: scriptPort.Tok[]): number {
    let changed = 0;
    for (let k = 0; k < body.length; k++) {
        const tok = body[k]!;
        if (tok.t !== 0x16 || tok.name() !== INIT_ICON || (k > 0 && !scriptPort.EOL.includes(body[k - 1]!.t))) continue;
        let end = k + 1;
        while (end < body.length && !scriptPort.EOL.includes(body[end]!.t)) end++;
        // (THPS4's own parameters kept - its Name= is the icon itself - and the node's handed on after them)
        body.splice(end, 0, new scriptPort.Tok(0x2c, Buffer.alloc(0), tok.i));
        body.splice(k, 1, scriptPort.nameTok(checksum(ICON_SCRIPT), tok.i));
        changed += 1;
    }
    return changed;
}
const ICON_NAME = /^trg_cash_icon_(\d\d)$/i;

// What an icon pays: init_cash_icon's `amount = <n>` (its first statement), null when THPS4's script says none.
export function iconAmount(body: readonly scriptPort.Tok[] | undefined): number | null {
    if (body === undefined) return null;
    const amount = checksum("amount");
    for (let k = 0; k + 2 < body.length; k++) {
        const value = body[k + 2]!;
        if (body[k]!.name() === amount && body[k + 1]!.t === 0x07 && value.t === 0x17) return value.p.readInt32LE(0);
    }
    return null;
}

// The icons' flags of a level: ported_cash_<level>_<nn> for each icon name, in icon order (null: not an icon's name).
export function iconFlag(level: string, icon: string): string | null {
    const m = ICON_NAME.exec(icon);
    return m === null ? null : `ported_cash_${level.toLowerCase()}_${m[1]}`;
}

// The entries a cash icon career node gets after the generic made ones: its THUG2 model path (THPS4's, written by the
// level's converter), created at the start, its params - its flag, the level's flags (the "all cash cleared" count)
// and the amount - and, only when it has no trigger script of its own (`ownScript` false: THPS4's isn't brought), the
// framework's pick-up script itself. Its own (THPS4's, calling the framework's - iconInitCalls) is kept.
export function iconEntries(
    flag: string,
    flags: readonly string[],
    amount: number,
    modelPath: string,
    names: Map<number, string>,
    ownScript: boolean,
): { drop: ReadonlySet<number>; add: [Name | null, QbValue][] } {
    const key = (text: string): Name => {
        names.set(checksum(text), text);
        return new Name(checksum(text));
    };
    return {
        drop: new Set([checksum("model"), checksum("params"), ...(ownScript ? [] : [checksum("TriggerScript")])]),
        add: [
            [key("model"), modelPath],
            [null, key("CreatedAtStart")],
            ...(ownScript ? [] : [[key("TriggerScript"), key(ICON_SCRIPT)] as [Name, QbValue]]),
            [
                key("params"),
                new Struct([
                    [key("flag"), key(flag)],
                    [key("flags"), flags.map(key)],
                    [key("amount"), amount],
                ]),
            ],
        ],
    };
}

// (round C4POLISH) THPS4's create_panel_message (panelmessage.qb) draws in its small font unless told another; THUG2's
// (engine\menu\panelmessage.qb) in testtitle: a call without a font_face given THPS4's, so the goals' "You got $250!" and
// the other panel messages come out as in THPS4. The statement `create_panel_message { ... }` or with its parameters inline.
export const PANEL_MESSAGE = "create_panel_message";
export function panelFontRewrite(
    then: ((toks: scriptPort.Tok[]) => scriptPort.Tok[] | null) | undefined,
): (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null {
    const fontFace = checksum("font_face");
    return (toks) => {
        const done = then === undefined ? toks : then(toks);
        if (done === null || done.some((t) => t.name() === fontFace)) return done;
        const i = done[0]!.i;
        const at = done[1]?.t === 0x03 ? 2 : 1;
        const added = [
            scriptPort.nameTok(fontFace, i),
            new scriptPort.Tok(0x07, Buffer.alloc(0), i),
            scriptPort.nameTok(checksum("small"), i),
        ];
        return [...done.slice(0, at), ...added, ...done.slice(at)];
    };
}
