// (round TWINTH18) THPS4's skater exception list (exceptionOrder) and the engine flag its exception step needs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { exceptionOrder, PHYSICS_ENGINE } from "./thps4_stats.ts";

const SCRIPTS = "C:/Games/THPS4/Game/Data/scripts";

test("PHYSICS_ENGINE: THPS4 runs the skater's exceptions at its exception step", () => {
    assert.ok(PHYSICS_ENGINE.includes("exceptions_at_object_step"));
});

test("exceptionOrder: none without a global Exceptions", () => {
    assert.deepEqual(exceptionOrder([]), []);
});

// THPS4's own tricks.qb (skipped without an install): the order its records are made in (0x004CCA45 -> 0x004AA080)
test("exceptionOrder: tricks.qb's Exceptions in its order", {
    skip: !fs.existsSync(path.join(SCRIPTS, "tricks.qb")),
}, () => {
    const file = path.join(SCRIPTS, "tricks.qb");
    const order = exceptionOrder([{ data: fs.readFileSync(file), label: "tricks.qb" }]);
    assert.ok(order.length > 10);
    assert.ok(order.includes("FlailLeft") && order.includes("FlailRight"));
    assert.ok(order.indexOf("FlailLeft") < order.indexOf("FlailRight"));
    assert.equal(new Set(order).size, order.length);
});
