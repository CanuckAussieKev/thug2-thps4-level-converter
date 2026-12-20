// NOT ORIGINAL - tests of vehicle_models.ts without game data (round C4SCHCRASH): peds_cars' cars wear THPS4's own
// model under its thps4_ name where THPS4 has it on the car skeleton; others keep peds_cars' choice.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import {
    type Model,
    type ModelScripts,
    modelNodes,
    takeModelScripts,
    thug2ModelName,
    VehicleModels,
} from "./vehicle_models.ts";

const names = new Map<number, string>([[checksum("Vehicle"), "Vehicle"]]);
const node = (name: string, model: string): Struct =>
    new Struct([
        [new Name(checksum("Name")), new Name(checksum(name))],
        [new Name(checksum("Class")), new Name(checksum("Vehicle"))],
        [new Name(checksum("model")), model],
    ]);

// A VehicleModels whose THPS4 models are `boned` (path -> sectors on bones), no install read.
function fakeModels(boned: ReadonlyMap<string, boolean>): VehicleModels {
    const models = Object.create(VehicleModels.prototype) as VehicleModels;
    models.model = (file: string): Model | null => {
        const b = boned.get(file.toLowerCase());
        return b === undefined ? null : ({ boned: b } as Model);
    };
    return models;
}

test("useOwnModels: a car on THUG2's same-named model gets THPS4's, under its own name", () => {
    const suv = "Veh\\Veh_SUV\\Veh_SUV.mdl";
    const array = [node("Car_South", suv), node("Car_Cart", "Veh\\Veh_Cart\\Veh_Cart.mdl"), node("Car_None", "x.mdl")];
    // (peds_cars' nodes: THUG2's file of the same path, THUG2's sedan where THUG2 has none)
    const moving = [
        node("Car_South", "veh\\veh_suv\\veh_suv.mdl"),
        node("Car_Cart", "veh\\veh_sedan\\veh_sedan.mdl"),
        node("Car_None", "veh\\veh_sedan\\veh_sedan.mdl"),
    ];
    const models = fakeModels(
        new Map([
            [suv.toLowerCase(), true],
            ["veh\\veh_cart\\veh_cart.mdl", false], // (not on the car skeleton peds_cars' cars drive with)
        ]),
    );
    const out = models.useOwnModels(moving, array, names);
    assert.deepEqual([...out], [[checksum("Car_South"), suv]]);
    assert.equal(moving[0]!.get("model"), thug2ModelName(suv));
    assert.equal(thug2ModelName(suv), "thps4\\veh\\veh_suv\\thps4_veh_suv.mdl");
    assert.equal(moving[1]!.get("model"), "veh\\veh_sedan\\veh_sedan.mdl");
    assert.equal(moving[2]!.get("model"), "veh\\veh_sedan\\veh_sedan.mdl");
});

// (round FLOATGOAL) A model's node array as THPS4's Veh_Float_Sea.qb has it: a rail and a collision object's
// LevelGeometry entry, each with a TriggerScript, and a LevelGeometry entry of no collision object.
function triggerModel(): Model {
    const k = (n: string): Name => {
        floatNames.set(checksum(n), n);
        return new Name(checksum(n));
    };
    const floatNames = new Map<number, string>();
    const array = [
        new Struct([
            [k("Pos"), [0, 0, 0]],
            [k("Name"), k("TRG_Rail01")],
            [k("Class"), k("RailNode")],
            [k("Type"), k("Metal")],
            [k("TriggerScript"), k("TRG_Rail01Script")],
        ]),
        new Struct([
            [k("Pos"), [0, 0, 0]],
            [k("Name"), k("Veh_Float")],
            [k("Class"), k("LevelGeometry")],
            [k("TriggerScript"), k("Veh_FloatScript")],
        ]),
        new Struct([
            [k("Name"), k("Not_A_Collision_Object")],
            [k("Class"), k("LevelGeometry")],
            [k("TriggerScript"), k("OtherScript")],
        ]),
    ];
    const nodeArray = {
        get: (n: string) => (checksum(n) === checksum("Veh_Float_NodeArray") ? array : undefined),
        globals: [],
        names: floatNames,
    };
    return { nodeArray, col: { objects: [{ checksum: checksum("Veh_Float") }] } } as unknown as Model;
}

test("modelNodes: a rail's and a collision object's TriggerScript kept under the model's stem when brought", () => {
    const stem = "thps4_veh_float";
    const rail = checksum(`${stem}_TRG_Rail01Script`);
    const object = checksum(`${stem}_Veh_FloatScript`);
    const none = modelNodes(triggerModel(), stem);
    assert.equal(none.kept.length, 1); // (the rail only, without its script)
    assert.equal(none.scriptsKept, 0);
    assert.equal(none.scriptsLeftOut, 3);
    const both = modelNodes(triggerModel(), stem, new Set([rail, object]));
    assert.equal(both.kept.length, 2);
    assert.equal(both.scriptsKept, 2);
    assert.equal(both.scriptsLeftOut, 1); // (the LevelGeometry entry of no collision object: no trigger face runs it)
    const [railNode, objectNode] = both.kept;
    assert.equal((railNode!.get("Name") as Name).value, checksum(`${stem}_TRG_Rail01`));
    assert.equal((railNode!.get("TriggerScript") as Name).value, rail);
    // (the collision object's node keeps the collision object's name: the trigger component looks it up)
    assert.equal((objectNode!.get("Name") as Name).value, checksum("Veh_Float"));
    assert.equal((objectNode!.get("TriggerScript") as Name).value, object);
    // (round ROCKET900: and that collision object keeps its trigger faces - the only thing that runs the script)
    assert.deepEqual([...both.triggerObjects], [checksum("Veh_Float")]);
    assert.equal(none.triggerObjects.size, 0);
});

test("takeModelScripts: the models' scripts leave the level's and go to their model's file", () => {
    const script = checksum("thps4_veh_float_Veh_FloatScript");
    const level = checksum("Sch_Float_Even");
    const brought = new Map([
        [script, Buffer.from([1])],
        [level, Buffer.from([2])],
    ]);
    const out = takeModelScripts(brought, [
        { file: "levels\\sch\\veh_float\\veh_float.mdl", triggers: [script] } as ModelScripts,
    ]);
    assert.deepEqual([...brought.keys()], [level]);
    assert.deepEqual([...out.get("levels\\sch\\veh_float\\veh_float.mdl")!.keys()], [script]);
});
