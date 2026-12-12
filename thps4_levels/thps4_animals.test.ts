// NOT ORIGINAL - tests of THPS4's animals' pure parts (no game data): the skeleton list, the first frame of an
// animation and the THUG2 skeleton made from THPS4's (thps4_animals.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, QbFile } from "thug2-level-converter-core/level_port/qb.ts";
import { readSkeleton } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { firstPose, PEOPLE_SKELETON, peopleSkeletons, skeletonFiles, toThug2Skeleton } from "./thps4_animals.ts";

// A THPS4-format animation of `bones` bones: per bone its rotation keys' and translation keys' bytes.
function anim(rotations: Buffer[], translations: Buffer[], flags = 0x00800000): Buffer {
    const bones = rotations.length;
    const head = Buffer.alloc(0x24 + 4 * bones);
    head.writeUInt32LE(1, 0);
    head.writeUInt32LE(flags, 4);
    head.writeFloatLE(1, 8);
    head.writeUInt32LE(bones, 0xc);
    const q = Buffer.concat(rotations);
    const t = Buffer.concat(translations);
    head.writeUInt32LE(q.length, 0x1c);
    head.writeUInt32LE(t.length, 0x20);
    for (const [b, r] of rotations.entries()) head.writeUInt16LE(r.length, 0x24 + 2 * b);
    for (const [b, r] of translations.entries()) head.writeUInt16LE(r.length, 0x24 + 2 * bones + 2 * b);
    const aligned = Buffer.alloc((head.length + 3) & ~3);
    head.copy(aligned);
    return Buffer.concat([aligned, q, t]);
}

const i16 = (...v: number[]): Buffer => {
    const b = Buffer.alloc(2 * v.length);
    for (const [i, x] of v.entries()) b.writeInt16LE(x, 2 * i);
    return b;
};
const u16 = (v: number): Buffer => {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(v);
    return b;
};

test("firstPose: the plain and the byte key forms, w's sign, a bone without rotation keys", () => {
    const data = anim(
        [
            Buffer.concat([u16(0x0000), i16(8192, 0, 0)]), // plain: x 0.5
            Buffer.concat([u16(0x8000 | 0x4000 | 0x1000 | 0x800), i16(-8192), Buffer.from([16, 0])]), // x i16, y z bytes
            Buffer.alloc(0), // no rotation keys
        ],
        [
            Buffer.concat([Buffer.from([0]), u16(0), i16(32, 64, -96)]),
            Buffer.concat([Buffer.from([0x40]), i16(0, 0, 0)]), // the time in the head byte
            Buffer.concat([Buffer.from([0]), u16(0), i16(320, 0, 0)]),
        ],
    );
    const pose = firstPose(data, "test");
    assert.equal(pose.length, 3);
    assert.deepEqual(pose[0]!.t, [1, 2, -3]);
    assert.equal(pose[0]!.q[0], 0.5);
    assert.ok(Math.abs(pose[0]!.q[3] - Math.sqrt(0.75)) < 1e-9);
    assert.equal(pose[1]!.q[0], -0.5);
    assert.equal(pose[1]!.q[1], 16 / 16384);
    assert.ok(pose[1]!.q[3] < 0); // (0x8000: w negative)
    assert.deepEqual(pose[2]!.q, [0, 0, 0, 1]);
    assert.deepEqual(pose[2]!.t, [10, 0, 0]);
});

test("firstPose: a standard-table key left is refused", () => {
    const data = anim(
        [Buffer.concat([u16(0x4000), Buffer.from([3])])],
        [Buffer.concat([Buffer.from([0x40]), i16(0, 0, 0)])],
    );
    assert.throws(() => firstPose(data, "test"), /standard-table/);
});

test("toThug2Skeleton: THPS4's bones as they are, the rest pose after them, readable as THUG2's", () => {
    const ids = [checksum("root"), checksum("neck")];
    const ske = Buffer.alloc(8 + 12 * 2);
    ske.writeUInt32LE(0x12345678, 0);
    ske.writeUInt32LE(2, 4);
    ske.writeUInt32LE(ids[0]!, 8);
    ske.writeUInt32LE(ids[1]!, 12);
    ske.writeUInt32LE(0, 16);
    ske.writeUInt32LE(ids[0]!, 20);
    const out = toThug2Skeleton(
        ske,
        [
            { q: [0, 0, 0, 1], t: [0, 0, 0] },
            { q: [0, 0, 0.6, 0.8], t: [0, 5, 0] },
        ],
        "test",
    );
    assert.equal(out.readUInt32LE(0), 2);
    assert.equal(out.readUInt32LE(8), 2);
    assert.ok(out.subarray(12, 12 + 24).equals(ske.subarray(8)));
    const read = readSkeleton(out, "test");
    assert.deepEqual(read.parents, [-1, 0]);
    assert.ok(Math.abs(read.rest[1]!.t[1] - 5) < 1e-6);
    assert.throws(() => toThug2Skeleton(ske, [{ q: [0, 0, 0, 1], t: [0, 0, 0] }], "test"), /default animation/);
});

test("skeletonFiles: skeletonload_all's LoadSkeleton name=... <name>", () => {
    // script skeletonload_all { LoadSkeleton name="skeletons/anl_elephant.ske" elephant }
    const name = (v: number): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(v, 1);
        return b;
    };
    const text = "skeletons/anl_elephant.ske";
    const str = Buffer.alloc(5 + text.length + 1);
    str[0] = 0x1b;
    str.writeUInt32LE(text.length + 1, 1);
    str.write(text, 5, "latin1");
    const data = Buffer.concat([
        Buffer.from([0x23]),
        name(checksum("skeletonload_all")),
        Buffer.from([0x01]),
        name(checksum("LoadSkeleton")),
        name(checksum("name")),
        Buffer.from([0x07]),
        str,
        name(checksum("elephant")),
        Buffer.from([0x01, 0x24, 0x00]),
    ]);
    const files = skeletonFiles(new QbFile(data, "skeleton.qb"));
    assert.equal(files.get(checksum("elephant")), text);
    // the people's skeletons: human and every skeleton whose file is human's byte for byte
    const bytes = new Map([
        ["h.ske", Buffer.from([1, 2, 3])],
        ["f.ske", Buffer.from([1, 2, 3])],
        ["e.ske", Buffer.from([1, 2, 4])],
    ]);
    const people = peopleSkeletons(
        new Map([
            [PEOPLE_SKELETON, "h.ske"],
            [checksum("ped_f"), "f.ske"],
            [checksum("elephant"), "e.ske"],
        ]),
        (f) => bytes.get(f) ?? null,
    );
    assert.deepEqual([...people].sort(), [PEOPLE_SKELETON, checksum("ped_f")].sort());
});
