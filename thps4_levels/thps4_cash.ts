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

import { checksum, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// The engine's commands the career's scripts call (the translator takes them as the career's own).
export const ADD_CASH = "PortedCareer_AddCash";
export const GET_CASH = "PortedCareer_GetCash";
export const PROVIDED: readonly number[] = [checksum(ADD_CASH), checksum(GET_CASH)];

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
