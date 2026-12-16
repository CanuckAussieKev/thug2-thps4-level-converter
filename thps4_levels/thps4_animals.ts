// NOT ORIGINAL - THPS4's animals as themselves (round C4ANIMALS): every THPS4 ped node on one of THPS4's own skeletons
// other than its people's - Zoo's elephants, lions, monkeys, penguins..., Carnival's pigs and goats, the pigeons and
// seagulls, San Francisco's seals and shark, and the BMX bike Kona's rider pedals - made with THPS4's own model,
// skeleton and animation set, in free skate and the career alike. One rule, by the node's skeleton: no list of animals.
//
// - Skeleton: the node's SkeletonName is one THPS4's scripts\skeleton.qb skeletonload_all loads (LoadSkeleton
//   name="skeletons/anl_elephant.ske" elephant). THPS4's .ske is u32 (its own id), u32 bones, the bones' name
//   checksums, their parents', their mirror bones' - THUG2's .ske.xbx (thug2_skeleton.ts) without the rest pose. THUG2
//   ships four of THPS4's animal skeletons (anl_pigeon, anl_seagull, Anl_Dog, anl_shark .ske.xbx): THPS4's bones byte
//   for byte, their rest pose the first frame of THPS4's `default` animation of the animal's set (within the keys'
//   rounding: 0.00006 a quaternion component, 1/32 a unit). So THPS4's skeleton is written the same way, from its own
//   default animation, as skeletons\THPS4_<THPS4's skeleton name>.ske.xbx, loaded by the set's script under that name.
// - Model: the node's model ("animals\anl_elephant\anl_elephant.skin": THPS4's models\animals\anl_elephant\
//   anl_elephantskin.dat) converted as THPS4's people's skins are (thps4_peds.ts convertModel, on the skeleton's bones)
//   to models\THPS4_Peds\<THPS4's path>.skin.xbx.
// - Animations: the node's AnimName is THPS4's set (allanims.qb animload_anl_elephant: LoadAnim name="anims\
//   anl_elephant\Idle.ska" descChecksum=Idle ...); every animation of it is brought (anims\THPS4\<THPS4's path>) and
//   loaded by animload_THPS4_<set> under the skeleton's name, the reference THUG2 looks an object's animations up by
//   (pedRigs: ReferenceChecksum, else the skeleton's name). The level's load_level_anims runs the script
//   (pedRigs.otherAnims - the node's AnimName).
// - The node: as THUG2's own levels set their animals up (Boston's TRG_Pigeon: Class=Pedestrian Type=Anl_Pigeon
//   NoPedLogic dont_target SkeletonName=Anl_Pigeon AnimName=animload_anl_pigeon), with THPS4's Type, suspend and LOD
//   distances and its trigger script (thps4_scripts.ts, PED context: Obj_PlayAnim, Obj_CycleAnim, the paths).
// Pigeons and seagulls follow the same rule: THUG2 has their skeletons and sets, but its animations are other bytes
// than THPS4's (THUG2 re-encoded each of them), so THPS4's own are brought like every other animal's.

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as pedRigs from "thug2-level-converter-core/level_port/ped_rigs.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, type Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { untableAnim } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1, hex8 } from "thug2-level-converter-core/lib/text.ts";
import { installPath } from "./install_path.ts";
import {
    ANIMS,
    type AnimSet,
    animFileIn,
    animSets,
    type ConvertedModel,
    convertModel,
    keyTablesIn,
    MODELS,
    modelFilesIn,
    Thps4Peds,
    writeModel,
} from "./thps4_peds.ts";
import { BONES } from "./thps4_skin.ts";

// THPS4's people's skeleton: human (skeleton.qb's first LoadSkeleton, skeletons/human.ske - the skater's, and the one
// thps4_peds.ts brings THPS4's people on: ped_rigs.ts THPS4_MALE). Every skeleton whose file is that one byte for byte
// is a person's too (ped_f.ske is: THPS4's women); any other is a creature of its own.
export const PEOPLE_SKELETON = checksum("human");

// The skeletons (names) of `files` (skeletonFiles) whose file is the people's skeleton's, read from THPS4's data.
export function peopleSkeletons(
    files: ReadonlyMap<number, string>,
    read: (file: string) => Buffer | null,
): Set<number> {
    const people = new Set([PEOPLE_SKELETON]);
    const humanFile = files.get(PEOPLE_SKELETON);
    const human = humanFile === undefined ? null : read(humanFile);
    if (human === null) return people;
    for (const [name, file] of files) {
        const bytes = read(file);
        if (bytes?.equals(human)) people.add(name);
    }
    return people;
}

// What a THPS4 animal node becomes: the names its THUG2 node carries.
export interface Animal {
    skeleton: string; // THPS4_<THPS4's skeleton name>: the skeleton and the animations' reference
    anims: string; // animload_THPS4_<THPS4's set>: the set's script
    model: string; // the node's model (THPS4_Peds\animals\...\x.skin)
    set: number; // THPS4's set (its animload_ script)
}

// The skeletons skeletonload_all loads: their name (checksum) -> file ("skeletons/anl_elephant.ske").
export function skeletonFiles(file: qb.QbFile): Map<number, string> {
    const out = new Map<number, string>();
    const load = checksum("LoadSkeleton");
    const nameKey = checksum("name");
    for (const lines of file.scripts.values()) {
        for (const line of lines) {
            const [t0, p0] = line[0] ?? [0, Buffer.alloc(0)];
            if (t0 !== 0x16 || p0.readUInt32LE(0) !== load) continue;
            let text = "";
            let skeleton = 0;
            for (let i = 1; i < line.length; i++) {
                const [t, p] = line[i]!;
                if (t === 0x16 && line[i + 1]?.[0] === 0x07 && p.readUInt32LE(0) === nameKey) {
                    const [vt, vp] = line[i + 2] ?? [0, Buffer.alloc(0)];
                    if (vt === 0x1b) text = decodeLatin1(qb.rstripNul(vp));
                    i += 2;
                } else if (t === 0x16) skeleton = p.readUInt32LE(0);
            }
            if (text && skeleton) out.set(skeleton, text);
        }
    }
    return out;
}

// --- the rest pose ---------------------------------------------------------------------------------------------------

export interface PoseKey {
    q: [number, number, number, number]; // THUG2's stored form (x, y, z, w)
    t: [number, number, number];
}

// The first key of each bone of an animation with no standard-table keys left (untableAnim's output) - its first frame
// as the game decodes it (0x00482C20 / 0x00482E70, src/engine/gfx/boned_anim_frame_data.cpp): a rotation key is
// u16 h (0x8000: w's sign), then with h & 0x4000 clear three i16, else for each of x / y / z (h bits 0x2000 / 0x1000 /
// 0x800) a byte (its value as it is) or an i16, over 16384; a translation key a byte b (b & 0x40: no u16 time
// follows) and three i16 over 32. A bone without rotation keys is at no rotation.
export function firstPose(data: Buffer, name: string): PoseKey[] {
    const flags = data.readUInt32LE(4);
    if (flags & 0x100 || flags & 0x8000 || flags & 0x10000 || flags & 0x2000)
        throw new FormatError(`${name}: an animation of flags ${hex8(flags)}`);
    const bones = data.readUInt32LE(0xc);
    const sizesAt = 0x24;
    let p = (sizesAt + 4 * bones + 3) & ~3;
    if (flags & 0x80000) {
        const count = data.readInt32LE(p);
        p = (p + 4 * (((count - 1) >> 5) + 2) + 3) & ~3;
    }
    const out: PoseKey[] = [];
    for (let b = 0; b < bones; b++) {
        const size = data.readUInt16LE(sizesAt + 2 * b);
        let q: [number, number, number, number] = [0, 0, 0, 1];
        if (size) {
            const h = data.readUInt16LE(p);
            let at = p + 2;
            const xyz: number[] = [];
            if (!(h & 0x4000)) {
                for (let i = 0; i < 3; i++) xyz.push(data.readInt16LE(at + 2 * i));
            } else {
                if (!(h & 0x3800)) throw new FormatError(`${name}: bone ${b}: a standard-table key`);
                for (const bit of [0x2000, 0x1000, 0x800]) {
                    if (h & bit) {
                        xyz.push(data[at]!);
                        at += 1;
                    } else {
                        xyz.push(data.readInt16LE(at));
                        at += 2;
                    }
                }
            }
            const [x, y, z] = xyz.map((v) => v / 16384) as [number, number, number];
            const w =
                x === 0 && y === 0 && z === 0
                    ? 1
                    : Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)) * (h & 0x8000 ? -1 : 1);
            q = [x, y, z, w];
        }
        out.push({ q, t: [0, 0, 0] });
        p += size;
    }
    for (let b = 0; b < bones; b++) {
        const size = data.readUInt16LE(sizesAt + 2 * bones + 2 * b);
        if (!size) throw new FormatError(`${name}: bone ${b} has no translation key`);
        const k = data[p]!;
        if (k & 0x80) throw new FormatError(`${name}: bone ${b}: a standard-table key`);
        const at = p + 1 + (k & 0x40 ? 0 : 2);
        out[b]!.t = [0, 1, 2].map((i) => data.readInt16LE(at + 2 * i) / 32) as [number, number, number];
        p += size;
    }
    return out;
}

// THUG2's skeleton (.ske.xbx: u32 2, u32 0, u32 bones, ids, parents, mirrors, per bone the stored quaternion and the
// translation with w 1) of THPS4's .ske and its rest pose.
export function toThug2Skeleton(thps4Ske: Buffer, rest: readonly PoseKey[], name: string): Buffer {
    const count = thps4Ske.readUInt32LE(4);
    if (thps4Ske.length !== 8 + 12 * count)
        throw new FormatError(`${name}: ${thps4Ske.length} bytes for ${count} bones`);
    if (rest.length !== count) throw new FormatError(`${name}: ${count} bones, its default animation ${rest.length}`);
    const out = Buffer.alloc(12 + 12 * count + 32 * count);
    out.writeUInt32LE(2, 0);
    out.writeUInt32LE(0, 4);
    thps4Ske.copy(out, 8, 4);
    let at = 12 + 12 * count;
    for (const { q, t } of rest) {
        for (const v of [...q, ...t, 1]) {
            out.writeFloatLE(v, at);
            at += 4;
        }
    }
    return out;
}

// --- the animals -----------------------------------------------------------------------------------------------------

export class Thps4Animals {
    readonly data: string; // THPS4's Game\data
    readonly names = new Map<number, string>();
    private readonly sets: Map<number, AnimSet>; // allanims.qb's
    private readonly skeletons: Map<number, string>; // THPS4's skeleton name -> its file
    private readonly people: ReadonlySet<number>; // the people's skeletons (peopleSkeletons)
    private readonly made = new Map<string, Animal | null>(); // (skeleton|set|model) -> the animal
    private readonly models = new Map<string, ConvertedModel>(); // our mesh -> its files
    private readonly skeletonData = new Map<string, Buffer>(); // our skeleton -> its .ske.xbx
    private readonly animFiles = new Map<string, string>(); // our file -> THPS4's
    readonly failures = new Map<string, string>(); // what isn't converted -> why
    private tables: { q: Buffer; t: Buffer } | null = null;

    constructor(thps4Dir: string) {
        this.data = installPath(resolveInstall(thps4Dir, "thps4"), "data");
        const read = (name: string): qb.QbFile => {
            const file = findCaseless(this.data, "scripts", name);
            if (file === null) throw new FormatError(`THPS4's scripts\\${name} not found`);
            const q = new qb.QbFile(fs.readFileSync(file), name);
            for (const [k, v] of q.names) if (!this.names.has(k)) this.names.set(k, v);
            return q;
        };
        this.skeletons = skeletonFiles(read("skeleton.qb"));
        this.people = peopleSkeletons(this.skeletons, (file) => {
            const found = findCaseless(this.data, ...file.split(/[\\/]/));
            return found === null ? null : fs.readFileSync(found);
        });
        this.sets = animSets(read("allanims.qb"));
    }

    private keyTables(): { q: Buffer; t: Buffer } {
        this.tables ??= keyTablesIn(this.data);
        return this.tables;
    }

    // Whether THPS4's node is an animal: a ped on a THPS4 skeleton other than its people's (converted or not).
    isAnimal(node: Struct): boolean {
        const cls = node.get("Class");
        if (!(cls instanceof Name && cls.value === checksum("Pedestrian"))) return false;
        const skeleton = node.get("SkeletonName") ?? node.get("skeletonName");
        return skeleton instanceof Name && this.skeletons.has(skeleton.value) && !this.people.has(skeleton.value);
    }

    // THPS4's node as its own animal (see the top), or null: not an animal, or its model / skeleton / set doesn't
    // convert (the reason in failures).
    animal(node: Struct): Animal | null {
        if (!this.isAnimal(node)) return null;
        const skeleton = (node.get("SkeletonName") ?? node.get("skeletonName")) as Name;
        const set = node.get("AnimName");
        const model = node.get("model") ?? node.get("Model");
        const key = `${skeleton.value}|${set instanceof Name ? set.value : 0}|${String(model).toLowerCase()}`;
        if (!this.made.has(key)) this.made.set(key, this.make(skeleton.value, set, model));
        return this.made.get(key)!;
    }

    private text(value: number): string {
        return this.names.get(value) ?? `#${hex8(value)}`;
    }

    private make(
        skeletonValue: number,
        setValue: qb.QbValue | undefined,
        model: qb.QbValue | undefined,
    ): Animal | null {
        const label = `${this.text(skeletonValue)} / ${setValue instanceof Name ? this.text(setValue.value) : "-"}`;
        const set = setValue instanceof Name ? this.sets.get(setValue.value) : undefined;
        if (set === undefined) {
            this.failures.set(label, "its AnimName isn't one of THPS4's animation sets");
            return null;
        }
        if (typeof model !== "string" || model === "") {
            this.failures.set(label, "no model");
            return null;
        }
        const anims = set.anims.filter(([, f]) => animFileIn(this.data, f) !== null);
        const defaults = anims.find(([d]) => d === checksum("default"));
        if (defaults === undefined) {
            this.failures.set(label, "its set has no default animation (the skeleton's rest pose)");
            return null;
        }
        const ours = Thps4Peds.ours(this.text(skeletonValue));
        try {
            // the skeleton
            if (!this.skeletonData.has(ours)) {
                const rel = this.skeletons.get(skeletonValue)!.split(/[\\/]/);
                const file = findCaseless(this.data, ...rel);
                if (file === null) throw new FormatError(`THPS4's ${rel.join("\\")} not found`);
                const tables = this.keyTables();
                const theirs = defaults[1];
                const anim = untableAnim(fs.readFileSync(animFileIn(this.data, theirs)!), tables.q, tables.t, theirs);
                this.skeletonData.set(ours, toThug2Skeleton(fs.readFileSync(file), firstPose(anim, theirs), file));
            }
            const bones = this.skeletonData.get(ours)!.readUInt32LE(8);
            // the model
            const rel = model
                .replaceAll("\\", "/")
                .replace(/^models\//i, "")
                .replace(/\.skin$/i, "")
                .toLowerCase();
            const mesh = `models/${MODELS}/${rel}.skin`;
            if (!this.models.has(mesh)) {
                const files = modelFilesIn(this.data, rel);
                if (files === null) throw new FormatError(`${model}: its files aren't in THPS4's models folder`);
                this.models.set(mesh, convertModel(files, model, bones));
            }
            // the animations
            for (const [, f] of anims) this.animFiles.set(ourAnimFile(f), f);
            return {
                skeleton: ours,
                anims: `animload_${Thps4Peds.ours(set.name.replace(/^animload_/i, ""))}`,
                model: `${MODELS}\\${rel.replaceAll("/", "\\")}.skin`,
                set: setValue instanceof Name ? setValue.value : 0,
            };
        } catch (e) {
            if (!(e instanceof FormatError)) throw e;
            this.failures.set(label, e.message);
            return null;
        }
    }

    // (round CAREERSHOP2) THPS4's node of another class (a GameObject: the skate shop's TRG_Deck_MainTrucks / MainJets,
    // the deck page's trucks - Type Ghost, model "levels\\skateshop\\mdl_trucks\\mdl_trucks.skin", SkeletonName=human,
    // AnimName=animload_human) whose model is a skin on one of THPS4's skeletons: THPS4 drew the skin on its skeleton
    // (the trucks' vertices on the human skeleton's board bones 47-49, in its rest pose). The skin converted on that
    // skeleton's bones as a person's or an animal's is (convertModel); the names its THUG2 node carries - THUG2's
    // gameobj_add_components gives a GameObject with a skeletonName an animblender and that skeleton, and its model
    // component reads the model as a skin (0x0041FE40, model_component_init.cpp). A people skeleton's is ours of THPS4's
    // human skeleton (pedRigs.THPS4_MALE / THPS4_FEMALE: THPS4_human, the set by the node's - THPS4's women's
    // animload_Ped_F, else its men's); an animal's as the animals' (make). Null: not one, or it doesn't convert (why in
    // failures).
    skinned(node: Struct): Omit<Animal, "set"> | null {
        const cls = node.get("Class");
        if (cls instanceof Name && cls.value === checksum("Pedestrian")) return null;
        const skeleton = node.get("SkeletonName") ?? node.get("skeletonName");
        const model = node.get("model") ?? node.get("Model");
        if (!(skeleton instanceof Name) || !this.skeletons.has(skeleton.value)) return null;
        if (typeof model !== "string" || !/\.skin\0*$/i.test(model)) return null;
        const set = node.get("AnimName");
        if (!this.people.has(skeleton.value)) return this.make(skeleton.value, set, model);
        const label = `${this.text(skeleton.value)} / ${String(model)}`;
        const rel = model
            .replace(/\0+$/, "")
            .replaceAll("\\", "/")
            .replace(/^models\//i, "")
            .replace(/\.skin$/i, "")
            .toLowerCase();
        const mesh = `models/${MODELS}/${rel}.skin`;
        try {
            if (!this.models.has(mesh)) {
                const files = modelFilesIn(this.data, rel);
                if (files === null) throw new FormatError(`${model}: its files aren't in THPS4's models folder`);
                this.models.set(mesh, convertModel(files, model, BONES));
            }
        } catch (e) {
            if (!(e instanceof FormatError)) throw e;
            this.failures.set(label, e.message);
            return null;
        }
        const female = set instanceof Name && set.value === checksum("animload_Ped_F");
        const rig = female ? pedRigs.THPS4_FEMALE : pedRigs.THPS4_MALE;
        return { skeleton: rig.skeleton, anims: rig.anims, model: `${MODELS}\\${rel.replaceAll("/", "\\")}.skin` };
    }

    // (round T4SEL) A special item's details structure (specialitems.qb guitar_details: Class=GameObject
    // Type=SpecialItem skeletonName=si_generic animName=animload_si_generic model="specialitems/guitar/guitar.skin" -
    // what CreateSpecialItem makes the object from) as THUG2's: THPS4 found an object's animations by its animName, the
    // set's reference (startup.qb load_special_items: `SetReferenceChecksum animload_SI_Generic` then the set), THUG2
    // by its ReferenceChecksum, else its skeleton's name (0x00480410). So its skeleton, model and set are made as an
    // animal's (make: the set loaded under our skeleton's name, which the structure then names), the structure's names
    // ours. Null: not a skin on one of THPS4's own skeletons other than its people's, or it doesn't convert (why in
    // failures).
    specialItem(details: Struct): Animal | null {
        const skeleton = details.get("SkeletonName");
        const model = details.get("model");
        if (!(skeleton instanceof Name) || !this.skeletons.has(skeleton.value) || this.people.has(skeleton.value))
            return null;
        if (typeof model !== "string" || !/\.skin\0*$/i.test(model)) return null;
        const set = details.get("AnimName");
        const text = model.replace(/\0+$/, "");
        const key = `${skeleton.value}|${set instanceof Name ? set.value : 0}|${text.toLowerCase()}`;
        if (!this.made.has(key)) this.made.set(key, this.make(skeleton.value, set, text));
        return this.made.get(key)!;
    }

    // The animations an animal can play (its set's names).
    anims(animal: Animal): Set<number> {
        const set = this.sets.get(animal.set);
        return new Set((set?.anims ?? []).filter(([, f]) => animFileIn(this.data, f) !== null).map(([d]) => d));
    }

    // The set's script (NeverScript): the skeleton, then the set's animations under the skeleton's name.
    script(animal: Animal): string {
        const set = this.sets.get(animal.set)!;
        const lines = [
            `    LoadSkeleton name="skeletons/${animal.skeleton}.ske" ${animal.skeleton}`,
            `    SetReferenceChecksum ${animal.skeleton}`,
        ];
        for (const [desc, f] of set.anims) {
            if (animFileIn(this.data, f) === null) continue;
            const file = ourAnimFile(f).replaceAll("\\", "\\\\");
            lines.push(`    LoadAnim name="${file}" descChecksum=${qb.nameText(desc, this.names)}`);
        }
        lines.push("    SetReferenceChecksum 0");
        return `script ${animal.anims} {\n${lines.join("\n")}\n}\n`;
    }

    // The skeletons, models and animations made so far into the staging folder. Returns a report line.
    write(staging: string): string {
        let bytes = 0;
        for (const [skeleton, data] of this.skeletonData) {
            const target = path.join(staging, "skeletons", `${skeleton}.ske.xbx`);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, data);
            bytes += data.length;
        }
        for (const [mesh, files] of this.models) bytes += writeModel(staging, mesh, files);
        const tables = this.animFiles.size ? this.keyTables() : null;
        for (const [ours, theirs] of [...this.animFiles].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
            const data = untableAnim(fs.readFileSync(animFileIn(this.data, theirs)!), tables!.q, tables!.t, theirs);
            const target = path.join(staging, ...`${ours}.xbx`.split(/[\\/]/));
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, data);
            bytes += data.length;
        }
        const failed = [...this.failures].map(([k, v]) => `${k}: ${v}`).join("; ");
        return (
            `THPS4's animals: ${this.skeletonData.size} skeletons, ${this.models.size} models, ${this.animFiles.size} ` +
            `animations (${(bytes / 1048576).toFixed(1)} MB); not converted: ${this.failures.size}${failed ? ` (${failed})` : ""}`
        );
    }
}

// "anims\\anl_elephant\\Idle.ska" -> "anims\\THPS4\\anl_elephant\\Idle.ska" (as thps4_peds.ts brings its people's).
function ourAnimFile(file: string): string {
    return `anims\\${ANIMS}\\${file.replaceAll("/", "\\").replace(/^anims\\/i, "")}`;
}
