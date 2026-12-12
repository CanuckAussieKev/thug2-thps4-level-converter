// NOT ORIGINAL - THPS4's walking peds: the people its generic ped AI walks along their paths (round C4PEDS).
//
// THPS4's generic ped is a script (scripts\sk4_PedScripts.qb): a ped's trigger script calls CPF_PedGeneric, sk3_pedscript
// or Ped_InitAI (the first two print "rename to Ped_InitAI" and pass their parameters on), which runs SK4_PedScript:
// its flags (friendly, avoid, Chick...) set the ped's tags, then ped_initialize_movement walks it along its node's
// Links (Obj_FollowPathLinked at 5 feet a second, its walk animation cycling) unless the call passes NoMove
// (is_moving_ped 0: it stands idling), and Ped_IdleState / Ped_ReactionState wave at a skater who comes close. College's
// TRG_Ped_Gen_01..07, Hoffman's TRG_Ped01..06, Zoo's, San Francisco's TRG_SF2_Ped_Random* are such peds. peds_cars.ts
// (thug2-level-converter-core) only knew the walkers whose own script follows the path (the skate shop's
// Skateshop_Pedestrian), so these stood still in every mode.
//
// They become THUG2's ped AI walking their THPS4 path (Ped_InitAI; PedAI waypoints, PedType=Walk) - the same nodes
// peds_cars.ts makes for its walkers, added to its list (the waypoints it already made shared, not made twice) - and
// thps4_peds.ts makes them THPS4's own people (its models, skeleton and walk / idle / wave animations by role). THPS4's
// ped scripts themselves aren't run: THUG2's ped AI is the walking, reacting ped of the engine the port runs on (as
// for peds_cars' walkers), THPS4's people and paths are what it walks.

import * as pedsCars from "thug2-level-converter-core/level_port/peds_cars.ts";
import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, type Entry, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";

// THPS4's generic ped AI's entry scripts (sk4_PedScripts.qb), lower case.
export const GENERIC_AI: ReadonlySet<string> = new Set([
    "cpf_pedgeneric",
    "ped_initai",
    "sk3_pedscript",
    "sk4_pedscript",
]);
// The flag that keeps a generic ped standing (SetTags is_moving_ped=0).
export const NO_MOVE = "nomove";

// (round C4RULES2) The scripts of `sources` that hand their object to THPS4's generic ped AI: a statement of theirs
// calls GENERIC_AI. A ped whose trigger script is one is THUG2's ped AI (Ped_InitAI - the engine's generic ped, standing
// or, with a path, walking: addGenericWalkers); every other ped runs its own THPS4 trigger script (thps4_scripts.ts
// Nodes, scriptedPed) in every mode.
export function genericAiScripts(sources: readonly scriptPort.Source[]): Set<number> {
    const generic = new Set([...GENERIC_AI].map(checksum));
    const out = new Set<number>();
    for (const s of sources)
        for (const [name, body] of s.scripts)
            if (
                body.some(
                    (t, k) =>
                        t.t === 0x16 && generic.has(t.name()!) && (k === 0 || scriptPort.EOL.includes(body[k - 1]!.t)),
                )
            )
                out.add(name);
    return out;
}

// Whether THPS4's ped node walks by its generic ped AI: created at the start, a trigger script (in `scriptQbs`) one of
// whose statements calls GENERIC_AI without NoMove, and Links.
export function walksByGenericAi(
    node: Struct,
    names: ReadonlyMap<number, string>,
    scriptQbs: readonly qb.QbFile[],
): boolean {
    const cls = node.get("Class");
    if (!(cls instanceof Name) || cls.value !== checksum("Pedestrian") || !node.hasFlag("CreatedAtStart")) return false;
    const trigger = node.get("TriggerScript");
    const links = node.get("Links");
    if (!(trigger instanceof Name) || !Array.isArray(links) || !links.length) return false;
    for (const q of scriptQbs) {
        if (!q.scripts.has(trigger.value)) continue;
        for (const [called, line] of q.calls(trigger.value)) {
            if (!GENERIC_AI.has((names.get(called) ?? "").toLowerCase())) continue;
            const [flags] = pedsCars.callArgs(line, names);
            return !flags.some((f) => f.toLowerCase() === NO_MOVE);
        }
        return false;
    }
    return false;
}

// `moving` (peds_cars.convert's nodes, Links local) with THPS4's generic walkers of `array` added after them, as
// peds_cars makes its walkers; their trigger scripts added to `scripts`. Returns the new list and how many were added.
// `profileExists`: whether THUG2 has the profile (else random_male_profile, as peds_cars - thps4_peds.ts gives THPS4's).
export function addGenericWalkers(
    moving: readonly Struct[],
    scripts: Map<string, string>,
    array: readonly qb.QbValue[],
    names: Map<number, string>,
    scriptQbs: readonly qb.QbFile[],
    profileExists: (name: string) => boolean,
): [Struct[], number] {
    const b = new pedsCars.Builder(names);
    const key = (text: string): Name => {
        const value = checksum(text);
        if (!names.has(value)) names.set(value, text);
        return new Name(value);
    };
    b.nodes.push(...moving);
    const made = new Map<number, number>(); // name -> index in `moving`
    moving.forEach((n, i) => {
        const v = n.get("Name");
        if (v instanceof Name) made.set(v.value, i);
    });
    // (the THPS4 waypoints peds_cars made already: shared)
    array.forEach((n, i) => {
        if (!(n instanceof Struct)) return;
        const v = n.get("Name");
        const cls = n.get("Class");
        if (v instanceof Name && cls instanceof Name && cls.value === checksum("Waypoint") && made.has(v.value))
            b.bySource.set(i, made.get(v.value)!);
    });
    let added = 0;
    for (const node of array) {
        if (!(node instanceof Struct) || !walksByGenericAi(node, names, scriptQbs)) continue;
        const name = node.get("Name");
        if (!(name instanceof Name) || made.has(name.value)) continue;
        let profile = node.get("profile");
        if (!(profile instanceof Name && profileExists(names.get(profile.value) ?? ""))) {
            profile = key("random_male_profile");
        }
        const links = pedsCars.addPath(
            b,
            array,
            (node.get("Links") as qb.QbValue[]).filter((v): v is number => typeof v === "number"),
            names,
            [
                b.kv("Type", "PedAI"),
                b.flag("CreatedAtStart"),
                b.flag("Continue"),
                b.kv("PedType", "Walk"),
                b.kv("Priority", "Normal"),
                [key("ContinueWeight"), new Float(1.0)],
            ],
        );
        if (!links.length) continue;
        const text = names.get(name.value) ?? "";
        const entries: Entry[] = [
            b.kv("Class", "Pedestrian"),
            b.kv("Type", "Ped_From_Profile"),
            b.flag("CreatedAtStart"),
            b.flag("AbsentInNetGames"),
            b.kv("PedAI_Type", "Stand"),
            b.kv("skeletonName", "THPS6_human"),
            b.kv("AnimName", "animload_THPS6_human"),
            [key("profile"), profile],
            [key("SuspendDistance"), 10000],
            [key("lod_dist1"), 200],
            [key("lod_dist2"), 201],
            b.script(`${text}Script`, "Ped_InitAI"),
        ];
        const index = b.add(pedsCars.thug2Pos(node), node.get("Angles"), name, entries);
        b.setLinks(index, links);
        scripts.set(`${text}Script`, b.scripts.get(`${text}Script`)!);
        added += 1;
    }
    return [b.nodes, added];
}
