// NOT ORIGINAL - tests of THPS4's start-up particle textures for its levels (thps4_particle_textures.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Source } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    LOAD_SCRIPT,
    loadScript,
    nativePicture,
    ownTextureRenames,
    startupLoads,
    startupTextures,
} from "./thps4_particle_textures.ts";

const name = (s: string): Buffer => {
    const b = Buffer.alloc(5);
    b[0] = 0x16;
    b.writeUInt32LE(checksum(s), 1);
    return b;
};
const string = (s: string): Buffer => {
    const text = Buffer.from(`${s}\0`, "latin1");
    const b = Buffer.alloc(5);
    b[0] = 0x1b;
    b.writeUInt32LE(text.length, 1);
    return Buffer.concat([b, text]);
};
const eol = Buffer.from([0x01]);
const load = (file: string): Buffer => Buffer.concat([name("LoadParticleTexture"), string(file), eol]);

// startup.qb's load_permanent_assets as THPS4 has it: loads, an `if isXbox` / else, an unknown test.
function startup(): Source {
    const body = Buffer.concat([
        load("bits\\wheel_01"),
        Buffer.from([0x25]),
        name("isXbox"),
        eol,
        load("bits\\skidtrail"),
        Buffer.from([0x26]),
        eol,
        load("bits\\skidtrail_ps2"),
        Buffer.from([0x28]),
        eol,
        Buffer.from([0x25]),
        name("SomeOtherTest"),
        eol,
        load("bits\\never"),
        Buffer.from([0x28]),
        eol,
        load("bits\\water_spray"),
        load("bits\\wheel_01"),
    ]);
    const data = Buffer.concat([
        Buffer.from([0x23]),
        name("load_permanent_assets"),
        eol,
        body,
        Buffer.from([0x24, 0x00]),
    ]);
    return new Source(data, "startup.qb");
}

test("startupTextures: THPS4's PC branch of its platform tests, the names without their folder, once each", () => {
    const unknown: string[] = [];
    assert.deepEqual(startupTextures([startup()], unknown), ["wheel_01", "skidtrail", "water_spray"]);
    assert.equal(unknown.length, 1); // (SomeOtherTest: neither branch)
});

test("startupTextures: nothing without THPS4's startup.qb", () => {
    assert.deepEqual(startupTextures([]), []);
});

test("loadScript: the level's load_level_particle_textures loads each from the level's folder under THPS4's own name", () => {
    assert.equal(loadScript("lon", []), "");
    assert.equal(
        loadScript("lon", ["water_spray"]),
        `script ${LOAD_SCRIPT} {\n    LoadParticleTexture "../levels/lon/thps4_water_spray"\n}\n`,
    );
});

test("startupLoads: the paths under data\\images, as THPS4 gives them", () => {
    assert.deepEqual(startupLoads([startup()]), ["bits\\wheel_01", "bits\\skidtrail", "bits\\water_spray"]);
});

test("ownTextureRenames: every start-up texture referenced by THPS4's own name (D-151)", () => {
    assert.deepEqual(ownTextureRenames([startup()]), {
        wheel_01: "thps4_wheel_01",
        skidtrail: "thps4_skidtrail",
        water_spray: "thps4_water_spray",
    });
});

test("nativePicture: THPS4's power-of-two sizes as THUG2's sizes, version 8", () => {
    const dat = Buffer.alloc(32);
    dat.writeUInt32LE(6, 8);
    dat.writeUInt32LE(5, 12);
    dat.writeUInt32LE(7, 20);
    const out = nativePicture(dat);
    assert.equal(out.readUInt32LE(4), 8);
    assert.equal(out.readUInt32LE(8), 64);
    assert.equal(out.readUInt32LE(12), 32);
    assert.equal(out.readUInt32LE(20), 0);
});
