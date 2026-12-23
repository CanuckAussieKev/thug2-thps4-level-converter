// NOT ORIGINAL - (round PROVIDEO) a call that unloads the career's own file handed to a script of its own.
//
// THPS4 keeps its goal system in global script files (goal_utilities.qb...), loaded once and never unloaded; the career
// brings those scripts into each level's career .qb, which THUG2 loads level-specific (the pipeline's ported_careers.ts:
// `LoadQB ... LevelSpecific`). THUG2's Cleanup command unloads every level-specific file (game_flow_cfuncs.cpp
// cfunc_cleanup: the level QB files), and unloading a file stops every script still running code of it (load.cpp
// unload_qb, 0x0046EEC0: stop_scripts_left_without_code). So a career script that calls a THUG2 script which runs
// Cleanup is stopped in the middle of that call: THPS4's goal_play_cam_anim, after a pro challenge is won, calls
// `ingame_play_movie <movie_file>` (THUG2's, the same steps as THPS4's movies.qb one: a blank loading screen, the goals
// unloaded, Cleanup, PlayMovie, then change_level back into the level) - Cleanup stopped it with the blank loading screen
// up, the movie never played and the level never came back: a black screen with the skater still skating under it.
//
// The rule: a career statement whose command is a THUG2 script that runs Cleanup (directly or through the scripts it
// calls - read from THUG2's own scripts, levelUnloaders) is run as a script of its own - `SpawnScript <it>
// params={<its arguments>}` - whose code is THUG2's and outlives the career's file, as the source game's global script
// outlived the level. In THPS4 every such call is the last thing its script does (the level is changed after it), so
// nothing runs in a different order.

import { archiveExists } from "thug2-level-converter-core/level_port/archive_files.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import { checksum, tokens } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { installPath } from "./install_path.ts";

export const CLEANUP = checksum("Cleanup");
const SPAWN_SCRIPT = checksum("SpawnScript");
const PARAMS = checksum("params");

// The tokens that may come before a statement's command on its line (if / else / while / case...): the command is the
// first name after them.
const LINE_LEAD: ReadonlySet<number> = new Set([
    0x25, 0x26, 0x27, 0x28, 0x20, 0x21, 0x22, 0x39, 0x3c, 0x3d, 0x3e, 0x47, 0x48, 0x49,
]);

// Per script of the QB files' bytes, the commands its statements start with (a name passed as a value - a pad script,
// a SpawnScript's script - is not a call).
export function statementCalls(files: Iterable<Uint8Array>): Map<number, Set<number>> {
    const calls = new Map<number, Set<number>>();
    for (const data of files) {
        const toks = [...tokens(data, true)];
        let current: Set<number> | null = null;
        let lineStart = false;
        for (let i = 0; i < toks.length; i++) {
            const [, t, p] = toks[i]!;
            if (t === 0x23 && toks[i + 1]?.[1] === 0x16) {
                current = new Set();
                calls.set(toks[i + 1]![2].readUInt32LE(0), current);
                i++;
                lineStart = true;
            } else if (t === 0x24) {
                current = null;
            } else if (current !== null) {
                if (scriptPort.EOL.includes(t)) lineStart = true;
                else {
                    if (lineStart && t === 0x16) current.add(p.readUInt32LE(0));
                    if (!LINE_LEAD.has(t)) lineStart = false;
                }
            }
        }
    }
    return calls;
}

// The scripts that run Cleanup: those whose statements call it, or call one that does (to a fixed point).
export function levelUnloaders(calls: ReadonlyMap<number, ReadonlySet<number>>): Set<number> {
    const out = new Set<number>();
    const reaches = (body: ReadonlySet<number>): boolean => body.has(CLEANUP) || [...body].some((n) => out.has(n));
    for (let grew = true; grew; ) {
        grew = false;
        for (const [script, body] of calls) {
            if (!out.has(script) && reaches(body)) {
                out.add(script);
                grew = true;
            }
        }
    }
    return out;
}

const memo = new Map<string, Set<number>>();
// THUG2's own scripts that run Cleanup (its Data\pre\qb_scripts.prx, read once per game folder); none without it.
export function thug2LevelUnloaders(thug2Root: string): Set<number> {
    const known = memo.get(thug2Root);
    if (known !== undefined) return known;
    const archive = installPath(thug2Root, "Data", "pre", "qb_scripts.prx");
    const files = archiveExists(archive)
        ? [...prx.entries(archive, (n) => n.toLowerCase().endsWith(".qb"))].map(([, data]) => data)
        : [];
    const out = levelUnloaders(statementCalls(files));
    memo.set(thug2Root, out);
    return out;
}

// `<command> <args>` as `SpawnScript <command> params={<args>}` (the line end kept).
export function handOff(toks: scriptPort.Tok[]): scriptPort.Tok[] {
    let end = toks.length;
    while (end > 0 && scriptPort.EOL.includes(toks[end - 1]!.t)) end--;
    const at = toks[0]!.i;
    const bare = (t: number): scriptPort.Tok => new scriptPort.Tok(t, Buffer.alloc(0), at);
    return [
        scriptPort.nameTok(SPAWN_SCRIPT, at),
        toks[0]!,
        scriptPort.nameTok(PARAMS, at),
        bare(0x07),
        bare(0x03),
        ...toks.slice(1, end),
        bare(0x04),
        ...toks.slice(end),
    ];
}

// The rewrites handing each unloader's call off; `seen` collects the statements handed off (script name, statement).
export function handOffRewrites(
    unloaders: ReadonlySet<number>,
    current: () => number | null,
    seen: Set<string>,
): Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null> {
    const out = new Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null>();
    for (const script of unloaders) {
        if (script === CLEANUP) continue; // (a command, not a script: nothing to hand to - counted by the audit)
        out.set(script, (toks) => {
            seen.add(`${current() ?? 0}:${toks[0]!.i}`);
            return handOff(toks);
        });
    }
    return out;
}
