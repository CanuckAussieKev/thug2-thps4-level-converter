// NOT ORIGINAL - tests of THPS4's own people's pure parts (no game data): the skin conversion (thps4_skin.ts) and the
// skeleton check, names and animation roles (thps4_peds.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as pedRigs from "thug2-level-converter-core/level_port/ped_rigs.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import type * as thps4 from "./thps4.ts";
import { IDLE, ROLES, SKELETON, skeletonMismatch, Thps4Peds } from "./thps4_peds.ts";
import { BONES, colorChannel, skinMaterial, toThug2Skin } from "./thps4_skin.ts";

const pass = (): thps4.Pass => ({
    texture: 0x1234,
    flags: 0,
    hasColor: 0,
    color: [0.5, 0.5, 0.5],
    blendMode: 0,
    fixedAlpha: 0,
    uAddress: 0,
    vAddress: 0,
    filtering: 0,
    lighting: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    mip: [1, 4, 0, 0],
});

const material = (singleSided: number): thps4.Material => ({
    checksum: 0xabc,
    alphaCutoff: 1,
    sorted: 0,
    drawOrder: 0,
    singleSided,
    grassify: 0,
    passes: [pass()],
});

test("a THPS4 skin's colours: 255 -> 128 (THUG2's copy of THPS4's Ped_Photoguy), alpha kept", () => {
    assert.equal(colorChannel(255), 128);
    assert.equal(colorChannel(0), 0);
    assert.equal(colorChannel(128), 64);
});

test("a THPS4 skin material: THPS4's single-sided flag is THUG2's noBackfaceCulling on a skin", () => {
    const m = skinMaterial(material(1));
    assert.equal(m.singleSided, 0);
    assert.equal(m.noBackfaceCulling, 1);
    assert.equal(skinMaterial(material(0)).noBackfaceCulling, 0);
});

test("a THPS4 skin: each mesh its own vertices (bone numbers, weights kept), strips renumbered, readable back", () => {
    const scene: thps4.Scene = {
        versions: [1, 1, 1],
        materials: [material(0)],
        tail: Buffer.alloc(4),
        sectors: [
            {
                checksum: 0x40b1befa,
                bone: -1,
                flags: 0x80002097,
                bbox: [-1, 0, -1, 1, 2, 1],
                sphere: [0, 1, 0, 2],
                positions: [
                    [9, 9, 9],
                    [0, 0, 0],
                    [1, 0, 0],
                    [0, 1, 0],
                ],
                normals: [
                    [0, 1, 0],
                    [0, 0, 1],
                    [0, 0, 1],
                    [0, 0, 1],
                ],
                uvs: [
                    [0, 0],
                    [0, 0],
                    [1, 0],
                    [0, 1],
                ],
                uvSets: 1,
                colors: [
                    [255, 255, 255, 128],
                    [255, 255, 255, 128],
                    [255, 0, 255, 128],
                    [255, 255, 255, 128],
                ],
                weights: [
                    [1, 0, 0, 0],
                    [1, 0, 0, 0],
                    [0.5, 0.5, 0, 0],
                    [1 / 3, 1 / 3, 1 / 3, 0],
                ],
                bones: [
                    [0, 0, 0, 0],
                    [5, 0, 0, 0],
                    [17, 18, 0, 0],
                    [1, 34, 1, 0],
                ],
                meshes: [{ flags: 0, material: 0xabc, strip: [1, 2, 3] }],
            },
        ],
    };
    const out = toThug2Skin(scene, "test");
    const back = thug2Scene.readScene(thug2Scene.writeScene(out), "test");
    const mesh = back.sectors[0]!.meshes[0]!;
    const vertices = thug2Scene.readSkinVertices(mesh);
    assert.equal(vertices.length, 3); // (vertex 0 isn't in the strip)
    assert.deepEqual(
        vertices.map((v) => v.bones),
        [
            [5, 0, 0, 0],
            [17, 18, 0, 0],
            [1, 34, 1, 0],
        ],
    );
    assert.deepEqual(vertices[1]!.color, [128, 0, 128, 128]);
    assert.ok(Math.abs(vertices[2]!.weights[2]! - 1 / 3) < 0.002);
    assert.equal(back.sectors[0]!.flags, 0x80002097);
});

test("a THPS4 skin with a bone past the skeleton's 50 is refused", () => {
    const scene: thps4.Scene = {
        versions: [1, 1, 1],
        materials: [material(0)],
        tail: Buffer.alloc(4),
        sectors: [
            {
                checksum: 1,
                bone: -1,
                flags: 0x80002000 | 0x10,
                bbox: [0, 0, 0, 0, 0, 0],
                sphere: [0, 0, 0, 0],
                positions: [
                    [0, 0, 0],
                    [1, 0, 0],
                    [0, 1, 0],
                ],
                weights: [
                    [1, 0, 0, 0],
                    [1, 0, 0, 0],
                    [1, 0, 0, 0],
                ],
                bones: [[BONES, 0, 0, 0], [0], [0]],
                meshes: [{ flags: 0, material: 0xabc, strip: [0, 1, 2] }],
            },
        ],
    };
    assert.throws(() => toThug2Skin(scene, "test"), /bone 50/);
});

test("THUG2's Ped_F.ske is THPS4's human skeleton when the bone names, parents and mirrors match", () => {
    const bones = Buffer.alloc(12 * BONES, 7);
    const thps4Ske = Buffer.concat([Buffer.from([0xd8, 0xd6, 0x04, 0xb5, BONES, 0, 0, 0]), bones]);
    const thug2Ske = Buffer.concat([Buffer.from([2, 0, 0, 0, 0, 0, 0, 0, BONES, 0, 0, 0]), bones, Buffer.alloc(64)]);
    assert.equal(skeletonMismatch(thps4Ske, thug2Ske), null);
    const other = Buffer.from(thug2Ske);
    other[12] = 8;
    assert.match(skeletonMismatch(thps4Ske, other) ?? "", /other bones/);
    assert.equal(SKELETON, "Ped_F");
});

test("THPS4's people: our names, rigs, and every role's THPS4 animation named", () => {
    assert.equal(Thps4Peds.ours("ped photoguy"), "THPS4_ped_photoguy");
    assert.equal(pedRigs.THPS4_MALE.skeleton, pedRigs.THPS4_FEMALE.skeleton);
    assert.equal(pedRigs.THPS4_FEMALE.reference, "THPS4_Ped_F");
    for (const [, man, woman] of ROLES) {
        assert.match(man, /^Ped_M_/);
        assert.match(woman, /^Ped_F_/);
    }
    assert.deepEqual(IDLE, ["Ped_M_Idle1", "Ped_F_Idle1"]);
    assert.equal(ROLES.find(([re]) => re.test("Ped_M_Walk2"))?.[1], "Ped_M_Walk1");
});
