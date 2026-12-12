// NOT ORIGINAL - a THPS4 skin (Game\data\models\...\<name>skin.dat: a ped model or one of its CAS parts) in THUG2's
// form (.skin.xbx), for THPS4's own people (thps4_peds.ts).
//
// THPS4's skins are its scene format (thps4.ts readScene) with weighted sectors: per vertex 4 float weights (never more
// than three used - all 420 of THPS4's skins) and 4 u16 bone numbers of THPS4's human skeleton (50 bones), the vertices
// in the skeleton's rest pose. THUG2 ships THPS4's Ped_Photoguy converted (Data\models\Peds\Ped_Photoguy\
// Ped_Photoguy.skin.xbx): the same sector (checksum, flags), materials and per-mesh vertices - positions and bone
// numbers as THPS4's, unchanged -, the vertex colours' 255 written as 128. So each THPS4 mesh's strip gets its own
// vertex buffer of the vertices it uses (thug2_scene.ts's skinned vertex, as THUG1's skins - thug1.toThug2Skin), the
// mesh's box and sphere from those vertices, the colours' rgb halved rounding up (THPS4 255 = full, THUG2 128).

import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as geometry from "thug2-level-converter-core/level_port/geometry.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";
import * as thps4 from "./thps4.ts";

export const BONES = 50; // THPS4's human skeleton (skeletons\human.ske, = Ped_F.ske)

// A THPS4 vertex colour channel in THUG2's range (255 -> 128, as THUG2's copy of Ped_Photoguy).
export const colorChannel = (c: number): number => (c + 1) >> 1;

// A skin's material: THPS4's flag read as single-sided (thps4.ts) is THUG2's noBackfaceCulling on a skin - THUG2's
// copies of THPS4's Ped_Photoguy, Ped_Ollie and Ped_Judge have each material THPS4 marks so (their first: faces,
// hair) with singleSided 0 and noBackfaceCulling 1, the others 0 / 0.
export function skinMaterial(m: thps4.Material): thug2Scene.Material {
    return { ...thps4.toThug2Material(m), singleSided: 0, noBackfaceCulling: m.singleSided ? 1 : 0 };
}

// `bones`: the skeleton's bone count (THPS4's human skeleton's; an animal's or the BMX bike's own - thps4_animals.ts).
export function toThug2Skin(scene: thps4.Scene, name: string, bones = BONES): thug2Scene.Scene {
    const materials = scene.materials.map(skinMaterial);
    const byChecksum = new Map(materials.map((m) => [m.checksum, m]));
    const sectors: thug2Scene.Sector[] = [];
    for (const s of scene.sectors) {
        if (!(s.flags & thps4.SEC_WEIGHTS) || s.weights === undefined || s.bones === undefined)
            throw new FormatError(`${name}: sector ${hex8(s.checksum)} isn't skinned`);
        const sets = s.flags & thps4.SEC_TEXCOORDS ? Math.max(1, s.uvSets ?? 1) : 1;
        const meshes: thug2Scene.Mesh[] = [];
        for (const mesh of s.meshes) {
            if (mesh.strip.length < 3) continue;
            const material = byChecksum.get(mesh.material);
            if (material === undefined) throw new FormatError(`${name}: material ${hex8(mesh.material)} missing`);
            const uvSets = Math.max(1, Math.min(material.passes.length, sets));
            const used = [...new Set(mesh.strip)].sort((a, b) => a - b);
            const local = new Map(used.map((v, i) => [v, i]));
            const vertices = used.map((v): thug2Scene.SkinVertex => {
                const boneIds = s.bones![v]!;
                for (const b of boneIds) if (b >= bones) throw new FormatError(`${name}: bone ${b} past ${bones}`);
                const w = s.weights![v]!;
                if (w[3]) throw new FormatError(`${name}: a vertex with four weights`);
                const uvs = s.uvs?.[v] ?? [];
                const out: number[] = [];
                for (let k = 0; k < uvSets; k++) {
                    const k2 = 2 * k + 1 < uvs.length ? k : 0;
                    out.push(uvs[2 * k2] ?? 0, uvs[2 * k2 + 1] ?? 0);
                }
                const c = s.colors?.[v];
                return {
                    position: s.positions[v]!,
                    weights: [w[0]!, w[1]!, w[2]!],
                    bones: boneIds,
                    normal: s.normals?.[v] ?? [0, 1, 0],
                    color: c
                        ? [colorChannel(c[0]!), colorChannel(c[1]!), colorChannel(c[2]!), c[3]!]
                        : [128, 128, 128, 128],
                    uvs: out,
                };
            });
            const [lo, hi, center, radius] = geometry.bounds(vertices.map((x) => x.position));
            meshes.push(
                thug2Scene.skinnedMesh({
                    sphere: [...center, radius],
                    bbox: [...lo, ...hi],
                    flags: 0,
                    material: mesh.material,
                    vertices,
                    uvSets,
                    strip: mesh.strip.map((v) => local.get(v)!),
                    pixelShader: geometry.pixelShader(material),
                }),
            );
        }
        sectors.push({
            checksum: s.checksum,
            bone: s.bone,
            flags: (s.flags & ~thps4.SEC_COLOR_WIBBLES) >>> 0,
            bbox: s.bbox,
            sphere: s.sphere,
            meshes,
        });
    }
    return { versions: [1, 1, 1], materials, sectors, hierarchyCount: 0, tail: Buffer.alloc(0) };
}
