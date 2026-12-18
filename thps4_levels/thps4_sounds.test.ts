// NOT ORIGINAL (round T3GLASS) - thps4_sounds.ts: THPS4's LoadSound statements and their files as THUG2 .snd
// (the .snd and wav formats' tests: the converter core's level_port/snd.test.ts).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { type Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    loadableSounds,
    loadsNs,
    permSounds,
    SoundSet,
    soundRewrites,
    soundsNeeded,
    writeSounds,
} from "./thps4_sounds.ts";

const name = (n: string): Tok => new Tok(0x16, Buffer.from(new Uint32Array([checksum(n)]).buffer), 0);
const text = (s: string): Tok => new Tok(0x1b, Buffer.from(`${s}\0`, "latin1"), 0);

function wav(samples: number[], opts: { channels?: number; rate?: number; loop?: boolean } = {}): Buffer {
    const channels = opts.channels ?? 1;
    const data = Buffer.alloc(samples.length * 2);
    for (const [i, s] of samples.entries()) data.writeInt16LE(s, i * 2);
    const fmt = Buffer.alloc(16);
    fmt.writeUInt16LE(1, 0);
    fmt.writeUInt16LE(channels, 2);
    fmt.writeUInt32LE(opts.rate ?? 22050, 4);
    fmt.writeUInt32LE((opts.rate ?? 22050) * 2 * channels, 8);
    fmt.writeUInt16LE(2 * channels, 12);
    fmt.writeUInt16LE(16, 14);
    const chunk = (id: string, body: Buffer): Buffer => {
        const head = Buffer.alloc(8);
        head.write(id, 0, "latin1");
        head.writeUInt32LE(body.length, 4);
        return Buffer.concat([head, body]);
    };
    const parts = [chunk("fmt ", fmt), chunk("data", data)];
    if (opts.loop) {
        const smpl = Buffer.alloc(60);
        smpl.writeUInt32LE(1, 28);
        parts.push(chunk("smpl", smpl));
    }
    const body = Buffer.concat([Buffer.from("WAVE"), ...parts]);
    const head = Buffer.alloc(8);
    head.write("RIFF", 0, "latin1");
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body]);
}

test("LoadSound's file goes under THPS4's own sound folder and is recorded; the rest of the statement stays", () => {
    const found = new SoundSet();
    const rewrite = soundRewrites(found).get(checksum("LoadSound"))!;
    const rest = [name("Vol"), new Tok(0x07, Buffer.alloc(0), 0), new Tok(0x17, Buffer.from([100, 0, 0, 0]), 0)];
    const out = rewrite([name("LoadSound"), text("shared\\GlassPane2X"), ...rest])!;
    assert.equal(out[1]!.p.toString("latin1"), "thps4\\shared\\GlassPane2X\0");
    assert.equal(out.length, 5);
    assert.deepEqual([...found.paths.values()], ["shared\\GlassPane2X"]);
    // the same file in another case is one sound; a LoadSound without a string is left alone
    rewrite([name("LoadSound"), text("SHARED\\glasspane2x")]);
    assert.equal(found.size, 1);
    const unchanged = [name("LoadSound"), name("x")];
    assert.equal(rewrite(unchanged), unchanged); // (a translator's rewrite returning null would drop the statement)
});

test("writeSounds: the files found under THPS4's data\\sounds\\Wav, case aside, become sounds\\thps4\\<path>.snd", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "t3sounds_"));
    try {
        const install = path.join(dir, "THPS4");
        fs.mkdirSync(path.join(install, "data", "sounds", "Wav", "Shared"), { recursive: true });
        fs.mkdirSync(path.join(install, "data", "levels"), { recursive: true });
        fs.mkdirSync(path.join(install, "data", "skeletons"), { recursive: true });
        fs.writeFileSync(
            path.join(install, "data", "sounds", "Wav", "Shared", "glasspane2X.wav"),
            wav([0, 500, 1000, 500]),
        );
        const found = new SoundSet();
        found.paths.set("shared\\glasspane2x", "shared\\GlassPane2X");
        found.paths.set("shared\\nothere", "shared\\NotHere");
        const out = path.join(dir, "out");
        const report: string[] = [];
        writeSounds(install, out, found, report);
        assert.ok(fs.existsSync(path.join(out, "sounds", "thps4", "shared", "GlassPane2X.snd")));
        assert.match(report[0]!, /1 of THPS4's.*no file for: shared\\NotHere/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

// --- round GLOBALSFX: THPS4's start-up sounds -------------------------------------------------------------------------

const EOL_TOK = new Tok(0x01, Buffer.alloc(0), 0);
const int = (n: number): Tok => new Tok(0x17, Buffer.from(new Int32Array([n]).buffer), 0);
const equals = new Tok(0x07, Buffer.alloc(0), 0);

function startup(): Source {
    const words = ["LoadPermSounds", "LoadPermSFX", "LoadSound", "FLAG_PERM", "vol", "dropoff"];
    const names = new Map(words.map((w) => [checksum(w), w]));
    const scripts = new Map<number, Tok[]>([
        [checksum("LoadPermSounds"), [name("LoadPermSFX"), EOL_TOK]],
        [
            checksum("LoadPermSFX"),
            [
                name("LoadSound"),
                text("Shared\\Goals\\GapSound"),
                name("FLAG_PERM"),
                name("vol"),
                equals,
                int(100),
                EOL_TOK,
                name("LoadSound"),
                text("Skater\\bail04"),
                name("FLAG_PERM"),
                EOL_TOK,
            ],
        ],
    ]);
    return { scripts, names } as unknown as Source;
}

test("permSounds: the LoadSounds of the start-up script and what it calls, by name, without FLAG_PERM", () => {
    const perm = permSounds(startup());
    assert.deepEqual(
        perm.map((s) => s.path),
        ["Shared\\Goals\\GapSound", "Skater\\bail04"],
    );
    assert.equal(perm[0]!.name, checksum("GapSound"));
    assert.equal(perm[0]!.params.length, 3); // vol = 100
    assert.equal(perm[1]!.params.length, 0);
});

test("soundsNeeded: a global sound a script names and doesn't load; one the scripts load themselves isn't", () => {
    const perm = permSounds(startup());
    const plays = [name("Playsound"), name("GapSound"), EOL_TOK, name("Obj_PlaySound"), name("bail04")];
    assert.deepEqual(
        soundsNeeded(perm, [plays]).map((s) => s.path),
        ["Shared\\Goals\\GapSound", "Skater\\bail04"],
    );
    const loads = [name("LoadSound"), text("thps4\\Shared\\Goals\\GapSound")];
    assert.deepEqual(
        soundsNeeded(perm, [plays, loads]).map((s) => s.path),
        ["Skater\\bail04"],
    );
    assert.equal(soundsNeeded(perm, [[name("Other")]]).length, 0);
});

test("loadsNs: THPS4's own file under thps4\\, its parameters kept, the file recorded", () => {
    const found = new SoundSet();
    const perm = permSounds(startup());
    const ns = loadsNs(perm, new Map([[checksum("vol"), "vol"]]), found);
    assert.equal(
        ns,
        '    LoadSound "thps4\\\\Shared\\\\Goals\\\\GapSound" vol = 100\n    LoadSound "thps4\\\\Skater\\\\bail04" \n',
    );
    assert.deepEqual([...found.paths.values()].sort(), ["Shared\\Goals\\GapSound", "Skater\\bail04"]);
});

test("a sound of a name THUG2 loads at start-up loads under a name of its own (round GLOBALSFX2)", () => {
    const found = new SoundSet();
    found.reset(new Set([checksum("bail04")]));
    // the path: only the last part is prefixed; a THPS4-only name keeps its own
    assert.equal(found.target("Skater\\bail04"), "Skater\\thps4_bail04");
    assert.equal(found.target("Shared\\Goals\\GapSound"), "Shared\\Goals\\GapSound");
    assert.deepEqual([...found.renamed], [[checksum("bail04"), "thps4_bail04"]]);
    // the loads the converter brings and the ones it adds
    const rewrite = soundRewrites(found).get(checksum("LoadSound"))!;
    const out = rewrite([name("LoadSound"), text("Skater\\bail04")])!;
    assert.equal(out[1]!.p.toString("latin1"), "thps4\\Skater\\thps4_bail04\0");
    assert.equal(
        loadsNs(permSounds(startup()), new Map([[checksum("vol"), "vol"]]), found).includes(
            '"thps4\\\\Skater\\\\thps4_bail04"',
        ),
        true,
    );
    // a level that loads (or names) the sound under its own name needs no second load
    const plays = [name("Obj_PlaySound"), name("thps4_bail04")];
    assert.deepEqual(
        soundsNeeded(permSounds(startup()), [plays]).map((s) => s.path),
        ["Skater\\bail04"],
    );
    const loads = [name("LoadSound"), text("thps4\\Skater\\thps4_bail04")];
    assert.equal(soundsNeeded(permSounds(startup()), [plays, loads]).length, 0);
});

test("loadableSounds: a name's LoadSound with a folder wins over a bare one (round GLOBALSFX3)", () => {
    const one = { scripts: new Map([[1, [name("LoadSound"), text("FallPungee")]]]) } as unknown as Source;
    const two = {
        scripts: new Map([[2, [name("LoadSound"), text("Shared\\FallPungee"), name("vol")]]]),
    } as unknown as Source;
    const got = loadableSounds([one, two]).get(checksum("fallpungee"));
    assert.equal(got?.path, "Shared\\FallPungee");
    assert.equal(got?.params.length, 1);
});
