// NOT ORIGINAL - (round PROVIDEO) a career call of a THUG2 script that runs Cleanup is run as a script of its own
// (thps4_handoff.ts): Cleanup unloads the career's level-specific file, which stopped the calling script half-way - the
// pro challenges' movie left a blank loading screen up for good.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { CLEANUP, handOff, handOffRewrites, levelUnloaders, statementCalls } from "./thps4_handoff.ts";

const u32 = (v: number): Buffer => Buffer.from(Uint32Array.of(v).buffer);
const nameBytes = (text: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(text))]);
const name = (text: string, i: number): Tok => new Tok(0x16, u32(checksum(text)), i);

// script <name> / statements (each a list of names, the first its command) / endscript, as QB bytes
function qbScript(script: string, statements: string[][]): Buffer {
    const parts: Buffer[] = [Buffer.from([0x23]), nameBytes(script), Buffer.from([0x01])];
    for (const line of statements) parts.push(...line.map(nameBytes), Buffer.from([0x01]));
    parts.push(Buffer.from([0x24, 0x01]));
    return Buffer.concat(parts);
}

test("levelUnloaders: the scripts whose statements reach Cleanup, not those that only name one as a value", () => {
    const file = Buffer.concat([
        qbScript("pre_cleanup", [["DisplayLoadingScreen"], ["Cleanup", "preserve_skaters"]]),
        qbScript("play_movie", [["pre_cleanup"], ["PlayMovie"]]),
        qbScript("menu", [
            ["SpawnScript", "play_movie"],
            ["SetTags", "pad_choose_script", "pre_cleanup"],
        ]),
        qbScript("other", [["Wait"]]),
    ]);
    const unloaders = levelUnloaders(statementCalls([file]));
    assert.deepEqual([...unloaders].sort(), [checksum("pre_cleanup"), checksum("play_movie")].sort());
    assert.ok(!unloaders.has(CLEANUP)); // (the command itself isn't a script)
});

test("handOff: the call as SpawnScript <it> params={<its arguments>}, the line end kept", () => {
    const eol = new Tok(0x01, Buffer.alloc(0), 3);
    const local = new Tok(0x2d, Buffer.alloc(0), 1);
    const out = handOff([name("ingame_play_movie", 0), local, name("movie_file", 2), eol]);
    assert.deepEqual(
        out.map((t) => (t.t === 0x16 ? t.name() : t.t)),
        [
            checksum("SpawnScript"),
            checksum("ingame_play_movie"),
            checksum("params"),
            0x07,
            0x03,
            0x2d,
            checksum("movie_file"),
            0x04,
            0x01,
        ],
    );
});

test("handOffRewrites: one rewrite per unloading script, each statement it hands off counted once", () => {
    const seen = new Set<string>();
    const rewrites = handOffRewrites(new Set([checksum("ingame_play_movie"), CLEANUP]), () => 7, seen);
    assert.deepEqual([...rewrites.keys()], [checksum("ingame_play_movie")]);
    const rewrite = rewrites.get(checksum("ingame_play_movie"))!;
    rewrite([name("ingame_play_movie", 4)]);
    rewrite([name("ingame_play_movie", 4)]);
    assert.deepEqual([...seen], ["7:4"]);
});
