// NOT ORIGINAL (round C4MUSIC) - thps4_music.ts: THPS4's playlist and its songs' THUG2 file names.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { musicFile, playlist, splitTitle } from "./thps4_music.ts";

function u32(value: number): Buffer {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(value >>> 0, 0);
    return b;
}

// A .qb with one script: its statements' tokens (0x01 ends a line).
function qbScript(name: string, lines: (string | number | [string])[][]): Buffer {
    const parts: Buffer[] = [Buffer.from([0x23, 0x16]), u32(qb.checksum(name)), Buffer.from([0x01])];
    for (const line of lines) {
        for (const token of line) {
            if (typeof token === "number") parts.push(Buffer.from([token]));
            else if (Array.isArray(token)) {
                const text = Buffer.from(`${token[0]}\0`, "latin1");
                parts.push(Buffer.from([0x1b]), u32(text.length), text);
            } else parts.push(Buffer.from([0x16]), u32(qb.checksum(token)));
        }
        parts.push(Buffer.from([0x01]));
    }
    parts.push(Buffer.from([0x24, 0x00]));
    return Buffer.concat(parts);
}

test("THPS4's playlist: LoadPermSongs' songs after LoadMusicHeader, each once", () => {
    const file = qbScript("LoadPermSongs", [
        ["LoadMusicHeader", ["music\\music"]],
        ["AddMusicTrack", ["music\\acdc"], "FLAG_PERM", "TrackTitle", 0x07, ["AC/DC: TNT"]],
        ["AddMusicTrack", ["music\\Aesop"], "FLAG_PERM", "TrackTitle", 0x07, ["Aesop Rock: Labor"]],
        ["AddMusicTrack", ["music\\acdc"], "FLAG_PERM", "TrackTitle", 0x07, ["AC/DC: TNT"]],
    ]);
    assert.deepEqual(playlist(new qb.QbFile(file, "skater_sfx.qb")), [
        { file: "acdc", text: "AC/DC: TNT" },
        { file: "Aesop", text: "Aesop Rock: Labor" },
    ]);
});

test("a title splits into the artist and the song at the first ': '", () => {
    assert.deepEqual(splitTitle("AC/DC: TNT"), { band: "AC/DC", title: "TNT" });
    assert.deepEqual(splitTitle("Untitled"), { band: "", title: "Untitled" });
});

test("a song's file: the checksum of its own name - not THUG2's song of the same file name", () => {
    assert.match(musicFile("thps4_aesop"), /^[0-9a-f]{8}\.bik$/);
    assert.notEqual(musicFile("thps4_aesop"), musicFile("aesop"));
});
