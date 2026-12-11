// NOT ORIGINAL - tests of vehicle_models.ts without game data (round C4SCHCRASH): peds_cars' cars wear THPS4's own
// model under its thps4_ name where THPS4 has it on the car skeleton; others keep peds_cars' choice.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { type Model, thug2ModelName, VehicleModels } from "./vehicle_models.ts";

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
