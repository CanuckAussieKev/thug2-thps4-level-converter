// NOT ORIGINAL - the voice-overs of THPS4's career goals in the ported career (round C4GOALS): THPS4's own streams, put
// in the career's stream pack (thps4_levels.ts writeStreams) under the names THUG2's goal ped asks for.
//
// THPS4's engine (Skate4.exe) names a goal's lines by its pro (the goal's `pro`, or its `alternate_pro` when the
// player's skater is that pro):
//   - GoalManager_PlayGoalStartStream (0x004F0130): "<pro>_<goal id>" - Prof_sch_goal_gaps3;
//   - GoalManager_PlayGoalWinStream (0x004F02C0): "<pro>_<goal id>_endgoal" when THPS4 has one, else a random
//     "<pro>_SuccessNN" (0x004E8120, "Success", 10);
//   - GoalManager_PlayGoalStream (0x004E7C60): a random "<pro>_<type>NN" of the call's type (Midgoal, Success, wait -
//     "<pro>_FarNN"...).
// THUG2's goal ped (src/game/goals/goal_ped.cpp) asks for the same names - "<pro>_<goal_name>" first
// (get_voice_clip_key), "<pro>_<kind>NN" (play_pro_voice_line, 1..10) - except the win line, which it calls
// "<pro>_<goal_name>_success" and has no random fallback for. So: the start and typed lines go in the pack under their
// own names, an endgoal line under THUG2's _success name, and each goal without one plays THPS4's random Success line
// through the level's <level>_goal_play_win_stream (the career's GoalManager_PlayGoalWinStream calls rewritten to it).
// THUG2's own pros are named differently (Hawk, Burnquist...): no stream of THUG2's is replaced.

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1 } from "thug2-level-converter-core/lib/text.ts";
import { installPath } from "./install_path.ts";

// The kinds THUG2's goal ped plays by itself (play_objective_voice_line: Midgoal, the waiting pro's Far lines) and the
// win fallback's (Success).
export const VOICE_KINDS: readonly string[] = ["Midgoal", "Far", "Success"];
// The numbered lines of a kind (THPS4 0x004E8120 and THUG2's play_pro_voice_line both ask for 1..10).
export const VOICE_LINES = 10;

const PRO = checksum("pro");
const ALTERNATE_PRO = checksum("alternate_pro");
const TYPE = checksum("Type");
const PLAY_GOAL_WIN_STREAM = checksum("GoalManager_PlayGoalWinStream");

// The checksums of THPS4's streams (Data\streams\Snd<digit>\Snd<checksum>.dee), read once.
export function thps4StreamSet(thps4Dir: string): Set<number> {
    const out = new Set<number>();
    const folder = findCaseless(installPath(resolveInstall(thps4Dir, "thps4"), "data"), "streams");
    if (folder === null) return out;
    for (const sub of fs.readdirSync(folder)) {
        if (!/^snd[0-9a-f]$/i.test(sub)) continue;
        for (const f of fs.readdirSync(path.join(folder, sub))) {
            const m = /^snd([0-9a-f]{8})\.dee$/i.exec(f);
            if (m) out.add(Number.parseInt(m[1]!, 16));
        }
    }
    return out;
}

// The pros (`pro=` / `alternate_pro=` strings) and the stream types (`Type=` strings) the career's scripts name.
export function voiceNames(code: Iterable<Uint8Array>): { pros: Set<string>; kinds: Set<string> } {
    const pros = new Set<string>();
    const kinds = new Set<string>();
    for (const c of code) {
        const toks = [...scriptPort.plainTokens(c)];
        toks.forEach(([t, p], k) => {
            if (t !== 0x16) return;
            const key = scriptPort.u32(p);
            const eq = toks[k + 1];
            const value = toks[k + 2];
            if (eq === undefined || eq[0] !== 0x07 || value === undefined || (value[0] !== 0x1b && value[0] !== 0x1c))
                return;
            const text = decodeLatin1(qb.rstripNul(value[1]));
            if (!/^\w+$/.test(text)) return;
            if (key === PRO || key === ALTERNATE_PRO) pros.add(text);
            else if (key === TYPE) kinds.add(text);
        });
    }
    return { pros, kinds };
}

export interface GoalVoices {
    // the pack's entries: the name THUG2 asks for -> THPS4's stream it is
    streams: Map<number, number>;
    // the goals whose pro has no endgoal line: THPS4 plays a random Success line for them
    randomWin: string[];
    report: string;
}

// The goals' voice lines THPS4 has, for the level's goals (their ids) and the career's pros and stream types.
export function goalVoices(
    goals: readonly string[],
    pros: Iterable<string>,
    kinds: Iterable<string>,
    have: ReadonlySet<number>,
): GoalVoices {
    const streams = new Map<number, number>();
    const randomWin: string[] = [];
    // (one each: a stream name's checksum ignores case - College names Tony "Tony" and "tony")
    const proList = [...new Map([...pros].map((p) => [p.toLowerCase(), p])).values()].sort();
    let starts = 0;
    let wins = 0;
    for (const goal of goals) {
        let won = false;
        for (const pro of proList) {
            const start = checksum(`${pro}_${goal}`);
            if (have.has(start)) {
                streams.set(start, start);
                starts++;
            }
            const end = checksum(`${pro}_${goal}_endgoal`);
            if (have.has(end)) {
                streams.set(checksum(`${pro}_${goal}_success`), end);
                won = true;
                wins++;
            }
        }
        if (!won) randomWin.push(goal);
    }
    let lines = 0;
    const kindList = [...new Set([...VOICE_KINDS, ...kinds])].sort();
    for (const pro of proList) {
        for (const kind of kindList) {
            for (let n = 1; n <= VOICE_LINES; n++) {
                const line = checksum(`${pro}_${kind}${String(n).padStart(2, "0")}`);
                if (have.has(line) && !streams.has(line)) {
                    streams.set(line, line);
                    lines++;
                }
            }
        }
    }
    return {
        streams,
        randomWin,
        report:
            `goal voice-overs: ${starts} start, ${wins} endgoal (as _success), ${lines} numbered lines of ` +
            `${proList.length} pros (${proList.join(" ")}); random Success win line: ${randomWin.length} goals`,
    };
}

// The level's win-line script the career's GoalManager_PlayGoalWinStream calls are rewritten to (winStreamRewrite).
export function winStreamScriptName(level: string): string {
    return `${level}_goal_play_win_stream`;
}

// NeverScript of it: the goals without an endgoal line play a random "<pro>_SuccessNN" (THPS4 0x004F02C0's fallback,
// THUG2's GoalManager_PlayGoalStream with play_random), the others THUG2's win line (their _success entry).
export function winStreamScript(level: string, randomWin: readonly string[]): string {
    const fallback = 'GoalManager_PlayGoalStream <...> Type="Success" play_random';
    const body = randomWin.length
        ? `    if (${randomWin.map((g) => `(<Name> = ${g})`).join(" or ")}) {\n        ${fallback} \n    } else {\n        GoalManager_PlayGoalWinStream <...> \n    } \n`
        : "    GoalManager_PlayGoalWinStream <...> \n";
    return `script ${winStreamScriptName(level)} {\n${body}}\n`;
}

// The career's statement rewrite: GoalManager_PlayGoalWinStream <args> -> <level>_goal_play_win_stream <args>.
export function winStreamRewrite(level: string): [number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null] {
    const to = checksum(winStreamScriptName(level));
    return [PLAY_GOAL_WIN_STREAM, (toks) => [scriptPort.nameTok(to, toks[0]!.i), ...toks.slice(1)]];
}

// (round SKATERUI) THPS4's skater voices. PlaySkaterStream (THPS4.exe 0x004D5184, a case of the skater's member switch
// 0x004D08E0) plays a random "<voice>_<type>NN" of the call's type - NN 01..its count, 10 by default (0x004D51AC) - the
// first of a shuffled order that exists: <voice> is the skater's first name (its +0x6A0, the profile's first_name), with
// "m" / "f" (0x005A6DC0 / 0x005A6DBC) by its is_male (+0x69C) appended when it isn't a pro (+0x699) - Tony_bail01,
// Customm_bail01. THUG2's engine names the voice otherwise (a pro's last name, the profile's voice, else customM /
// customF): the career's entry carries THPS4's rule (SKATER_VOICE, skater_voice=first_name - the engine's
// cfunc_play_skater_stream follows it) and THPS4's streams of it go in the career's pack. THPS3.exe has no
// PlaySkaterStream: its skaters had no voice.
export const SKATER_VOICE = {
    rule: "first_name",
    source: "THPS4.exe 0x004D5184 (PlaySkaterStream: first_name, + m / f when not a pro)",
} as const;
const PLAY_SKATER_STREAM = checksum("PlaySkaterStream");
const STREAM_COUNT = 0x58492707; // (PlaySkaterStream's count parameter - THPS4.exe 0x004D51A5's name)
const DEFAULT_COUNT = 10;
const EOL_TOKENS = new Set([0x01, 0x02]);

// The voices of THPS4's skaters (skater_profile.qb master_skater_list: first_name, is_pro) and the types
// (with their counts) its scripts' PlaySkaterStream calls name; the streams of those THPS4 has.
export function skaterVoiceStreams(
    files: readonly { data: Uint8Array; label: string }[],
    have: ReadonlySet<number>,
): { streams: Set<number>; voices: string[]; types: Map<string, number>; report: string } {
    const voices = new Set<string>();
    const profile = files.find((f) => f.label === "skater_profile.qb");
    if (profile !== undefined) {
        const q = new qb.QbFile(profile.data, profile.label);
        const list = q.globals.find(([k]) => k.value === checksum("master_skater_list"))?.[1];
        for (const s of Array.isArray(list) ? list : []) {
            if (!(s instanceof qb.Struct)) continue;
            const first = s.get("first_name");
            if (typeof first !== "string") continue;
            // (a skater who isn't a pro - the custom skater - is male or female as its Create-a-Skater sets it: both)
            if (s.get("is_pro") === 1) voices.add(first);
            else for (const sex of ["m", "f"]) voices.add(`${first}${sex}`);
        }
    }
    const types = new Map<string, number>();
    for (const f of files) {
        const toks = [...qb.tokens(f.data)];
        toks.forEach(([, t, p], k) => {
            if (t !== 0x16 || scriptPort.u32(p) !== PLAY_SKATER_STREAM) return;
            let type: string | undefined;
            let count = DEFAULT_COUNT;
            for (let j = k + 1; j + 2 < toks.length && !EOL_TOKENS.has(toks[j]![1]); j++) {
                const [, kt, kp] = toks[j]!;
                const [, et] = toks[j + 1]!;
                const [, vt, vp] = toks[j + 2]!;
                if (kt !== 0x16 || et !== 0x07) continue;
                const key = scriptPort.u32(kp);
                if (key === TYPE && (vt === 0x1b || vt === 0x1c)) type = decodeLatin1(qb.rstripNul(vp));
                else if (key === STREAM_COUNT && vt === 0x17) count = vp.readInt32LE(0);
            }
            if (type !== undefined) types.set(type, Math.max(types.get(type) ?? 0, count));
        });
    }
    const streams = new Set<number>();
    for (const voice of voices)
        for (const [type, count] of types)
            for (let n = 1; n <= count; n++) {
                const c = checksum(`${voice}_${type}${String(n).padStart(2, "0")}`);
                if (have.has(c)) streams.add(c);
            }
    const typeList = [...types].map(([t, n]) => `${t} (${n})`).join(", ");
    return {
        streams,
        voices: [...voices],
        types,
        report: `skater voices: ${streams.size} streams of ${voices.size} skaters' voices, types ${typeList || "none"}`,
    };
}
