// NOT ORIGINAL - THPS4's bouncy objects (its LevelObjects with the Bouncy flag) as themselves (round THPS4DRIFT): the
// node keeps THPS4's own parameters in `SourceBouncy`, and the decomp's engine makes THPS4's bouncy object of it
// (src/game/world/bouncy_object.h) in the place of THUG2's rigid body, as THPS3's since round TWINTH27.
//
// THPS4.exe's set-up (0x00496E90) reads the node's fields below - its integers only as integers, so each value keeps its
// own type - and measures its collision: with a CollisionMode, half the diagonal of its collision object's box (the .col
// file's) is both the radius its flight is tested with (+0x708) and the distance within which a skater knocks it
// (+0x70C, squared); a collision object that isn't there leaves both 0. Without a CollisionMode it has no flight radius,
// and the skater knocks it from CollisionRadius (50).

import { checksum, type Entry, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";

// A collision object's box (the .col file's: min x, y, z, 1, max x, y, z, 1) and whether it has faces.
export interface CollisionBox {
    bbox: readonly number[];
    faces: boolean;
}
export type CollisionBoxes = ReadonlyMap<number, CollisionBox>;

export const collisionBoxes = (
    objects: Iterable<{ checksum: number; bbox: readonly number[]; faces: readonly unknown[] }>,
): CollisionBoxes => new Map([...objects].map((o) => [o.checksum, { bbox: o.bbox, faces: o.faces.length > 0 }]));

const FIELDS: ReadonlySet<number> = new Set([
    ...[
        "BounceMult",
        "MinBounceVel",
        "ConstRot",
        "BounceRot",
        "RestOrientationType",
        "Gravity",
        "Bounciness",
        "BounceSound",
        "HitSound",
        "UpMagnitude",
        "MinInitialVel",
    ].map((f) => checksum(f)),
    // (two with no name in THPS4's scripts: the bounce's turn spread and the flag that lets it be knocked again)
    0x767f323f,
    0x65ba5a75,
]);

// (0x0041D990) the collision modes THPS4 knows; any other value is none
const COLLISION_MODES: ReadonlySet<number> = new Set([0x6aadf154, 0xe460abde, 0xdd42aa66, 0x2ba71070]);
const DEFAULT_COLLISION_RADIUS = 50; // (0x004972A0)

const f32 = Math.fround;

// (0x00497206-0x00497261) half the box's diagonal, in the engine's order at its 24 bits: (z z + x x) + y y
export function halfDiagonal(bbox: readonly number[]): number {
    const [dx, dy, dz] = [0, 1, 2].map((i) => f32(bbox[i + 4]! - bbox[i]!)) as [number, number, number];
    return f32(f32(Math.sqrt(f32(f32(f32(dz * dz) + f32(dx * dx)) + f32(dy * dy)))) * 0.5);
}

export function sourceBouncy(node: Struct, box: CollisionBox | undefined, key: (text: string) => Name): Struct {
    const entries: Entry[] = node.entries.filter(([k, v]) =>
        k === null ? v instanceof Name && FIELDS.has(v.value) : FIELDS.has(k.value),
    );
    const mode = node.get("CollisionMode");
    let contact = 0;
    let knock = 0;
    if (mode instanceof Name && COLLISION_MODES.has(mode.value)) {
        if (box !== undefined) contact = knock = halfDiagonal(box.bbox);
    } else {
        const own = node.get("CollisionRadius");
        knock = typeof own === "number" ? own : DEFAULT_COLLISION_RADIUS;
    }
    entries.push([key("ContactRadius"), new Float(contact)], [key("KnockRadius"), new Float(knock)]);
    return new Struct(entries);
}
