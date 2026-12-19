// NOT ORIGINAL - tests of THPS4's cameras made THUG2's (thps4_cameras.ts): byte key counts as i16 pairs, so the keys
// start where THUG2's loader looks for them (aligned to 4 after the counts).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import {
    cameraFile,
    cameraScripts,
    FLOAT_KEYS,
    SCRIPT_KEY,
    scriptKeys,
    thug2Camera,
    WIDE_COUNTS,
} from "./thps4_cameras.ts";

// A float-key camera of `bones` bones with byte counts: one rotation key on bone 0, then a custom key.
function thps4Camera(bones: number): Buffer {
    const header = Buffer.alloc(28);
    header.writeUInt32LE(2, 0);
    header.writeUInt32LE(0x1e000000, 4);
    header.writeFloatLE(1, 8);
    header.writeUInt32LE(bones, 12);
    header.writeUInt32LE(1, 16);
    header.writeUInt32LE(0, 20);
    header.writeUInt32LE(1, 24);
    const counts = Buffer.alloc(bones * 2);
    counts[0] = 1;
    const key = Buffer.alloc(16);
    key.writeFloatLE(0.5, 4);
    const custom = Buffer.alloc(12);
    custom.writeUInt32LE(12, 8);
    return Buffer.concat([header, counts, key, custom]);
}

test("thug2Camera: byte counts as i16 pairs (0x400000), the keys after them unchanged and aligned", () => {
    const source = thps4Camera(3); // (6 count bytes: THUG2 would look for the keys 2 bytes late)
    const out = thug2Camera(source);
    assert.equal(out.readUInt32LE(4), (0x1e000000 | WIDE_COUNTS) >>> 0);
    assert.ok(out.readUInt32LE(4) & FLOAT_KEYS);
    assert.deepEqual(
        [0, 2, 4, 6, 8, 10].map((o) => out.readUInt16LE(28 + o)),
        [1, 0, 0, 0, 0, 0],
    );
    const keys = 28 + 3 * 4;
    assert.equal(keys % 4, 0);
    assert.equal(out.readFloatLE(keys + 4), 0.5);
    assert.equal(out.length, source.length + 6);
    assert.deepEqual(out.subarray(keys), source.subarray(28 + 6));
});

test("thug2Camera: i16 counts already, or not float keys: as it is", () => {
    const wide = thps4Camera(2);
    wide.writeUInt32LE(0x1e400000, 4);
    assert.equal(thug2Camera(wide), wide);
    const compressed = thps4Camera(2);
    compressed.writeUInt32LE(0x0e000000, 4);
    assert.equal(thug2Camera(compressed), compressed);
});

test("cameraFile: <name>ska.dat, or <name>.ska cut to 30 characters", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "thps4-cameras-"));
    try {
        for (const f of ["G_GAP_CameraStartska.dat", "G_COLLECT_CameraSuccessska.da", "G_COUNTERCOMBO_CameraSuccess.s"])
            fs.writeFileSync(path.join(dir, f), "");
        const name = (stem: string) => {
            const found = cameraFile(dir, stem);
            return found === null ? null : path.basename(found);
        };
        assert.equal(name("G_GAP_CameraStart"), "G_GAP_CameraStartska.dat");
        assert.equal(name("G_COLLECT_CameraSuccess"), "G_COLLECT_CameraSuccessska.da");
        assert.equal(name("G_COUNTERCOMBO_CameraSuccess"), "G_COUNTERCOMBO_CameraSuccess.s");
        assert.equal(name("G_COUNTERCOMBO_CameraStart"), null);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

// A float-key camera of one bone with one rotation and one translation key, then `custom`'s keys ([kind, value]).
function keyedCamera(custom: readonly [number, number][], wide = false): Buffer {
    const header = Buffer.alloc(28);
    header.writeUInt32LE(1, 0);
    header.writeUInt32LE(wide ? 0x1e400000 : 0x1e000000, 4);
    header.writeUInt32LE(1, 12);
    header.writeUInt32LE(1, 16);
    header.writeUInt32LE(1, 20);
    header.writeUInt32LE(custom.length, 24);
    const counts = wide ? Buffer.from([1, 0, 1, 0]) : Buffer.from([1, 1]);
    const keys = Buffer.alloc(32);
    const customs = custom.map(([kind, value]) => {
        const k = Buffer.alloc(16);
        k.writeUInt32LE(kind, 4);
        k.writeUInt32LE(16, 8);
        k.writeUInt32LE(value, 12);
        return k;
    });
    return Buffer.concat([header, counts, keys, ...customs]);
}

test("scriptKeys: the scripts of the kind-4 custom keys, after the keys (round WINCAM)", () => {
    // (London's G_COLLECT_CameraSuccess: a field of view key, then G_COLLECT_CameraSuccessFrame0's)
    const camera = keyedCamera([
        [1, 0x3fa0d97c],
        [SCRIPT_KEY, 0x2542ea95],
    ]);
    assert.deepEqual(scriptKeys(camera), [0x2542ea95]);
    assert.deepEqual(scriptKeys(thug2Camera(camera)), [0x2542ea95]); // (the counts widened: the same keys)
    assert.deepEqual(scriptKeys(keyedCamera([[1, 0]], true)), []);
    const compressed = keyedCamera([[SCRIPT_KEY, 1]]);
    compressed.writeUInt32LE(0x0e000000, 4);
    assert.deepEqual(scriptKeys(compressed), []);
    assert.throws(() => scriptKeys(camera.subarray(0, camera.length - 4)));
});

test("cameraScripts: every camera's script keys, each once", () => {
    const c = (scripts: number[]) => ({ asset: "", stem: "", file: "", data: Buffer.alloc(0), scripts });
    assert.deepEqual(cameraScripts([c([1, 2]), c([]), c([2, 3])]), [1, 2, 3]);
});
