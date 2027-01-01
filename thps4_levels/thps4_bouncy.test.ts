// (round THPS4DRIFT) THPS4's bouncy objects keep their own parameters and size - thps4_bouncy.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";
import { soundRefs, type Word } from "./sound_clash.ts";
import { collisionBoxes, halfDiagonal, sourceBouncy } from "./thps4_bouncy.ts";

const k = (n: string): qb.Name => new qb.Name(qb.checksum(n));
// School's trash can (dt_inAndout02)'s box as its .col file has it
const CAN = [
    -10.1868896484375, -37.814910888671875, -18.35845947265625, 1, 10.1868896484375, 37.814918518066406,
    18.3582763671875, 1,
];
const fields: qb.Entry[] = [
    [k("Name"), k("Can")],
    [null, k("Bouncy")],
    [k("UpMagnitude"), 32],
    [k("Bounciness"), new Float(1)],
    [k("ConstRot"), 180],
    [k("HitSound"), k("Hitmetalcan_11")],
    [null, new qb.Name(0x65ba5a75)],
];
const number = (v: qb.QbValue | undefined): number => (v instanceof Float ? v.value : Number.NaN);

test("a bouncy object's parameters keep their types; its radius is half its collision box's diagonal", () => {
    const boxes = collisionBoxes([{ checksum: 1, bbox: CAN, faces: [] }]);
    const out = sourceBouncy(new qb.Struct([...fields, [k("CollisionMode"), k("Geometry")]]), boxes.get(1), k);
    assert.equal(out.get("UpMagnitude"), 32);
    assert.ok(out.get("Bounciness") instanceof Float);
    assert.deepEqual(out.get("HitSound"), k("Hitmetalcan_11"));
    assert.ok(out.entries.some(([key, v]) => key === null && v instanceof qb.Name && v.value === 0x65ba5a75));
    assert.equal(out.get("Name"), undefined);
    assert.equal(number(out.get("KnockRadius")), halfDiagonal(CAN));
    assert.equal(number(out.get("ContactRadius")), halfDiagonal(CAN));
    assert.ok(Math.abs(halfDiagonal(CAN) - 43.2524) < 1e-4);
});

test("no collision object: nothing knocks it; no CollisionMode: CollisionRadius, 50 by default", () => {
    const geometry = new qb.Struct([...fields, [k("CollisionMode"), k("Geometry")]]);
    assert.equal(number(sourceBouncy(geometry, undefined, k).get("KnockRadius")), 0);
    const box = { bbox: CAN, faces: true };
    const plain = sourceBouncy(new qb.Struct(fields), box, k);
    assert.deepEqual([number(plain.get("KnockRadius")), number(plain.get("ContactRadius"))], [50, 0]);
    const wide = sourceBouncy(new qb.Struct([...fields, [k("CollisionRadius"), 80]]), box, k);
    assert.equal(number(wide.get("KnockRadius")), 80);
});

test("a bouncy object's HitSound / BounceSound names a sound: renamed with the clashing sounds", () => {
    const word = (t: number, name?: string): Word => {
        const p = Buffer.alloc(name === undefined ? 0 : 4);
        if (name !== undefined) p.writeUInt32LE(qb.checksum(name));
        return { t, p };
    };
    const words = [
        word(0x16, "HitSound"),
        word(0x07),
        word(0x16, "Can_Hit"),
        word(0x01),
        word(0x16, "Type"),
        word(0x07),
    ];
    assert.deepEqual(soundRefs([...words, word(0x16, "Can_Hit")], new Map(), new Set()), [2]);
});
