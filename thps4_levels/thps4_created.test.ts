// (round CAREERSHOP2) thps4_scripts.ts createdByName: what THPS4's scripts create - by name, by prefix, by a parameter.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { createdByName, isGameCreated } from "./thps4_scripts.ts";

// A .qb of one script: names (0x16), `=` (0x07), strings ("'..."), locals ("<x>": 0x2D then the name), line ends.
function qbOf(parts: string[], script: string): Buffer {
    const out: Buffer[] = [];
    const names = new Set<string>([script]);
    const name = (n: string): Buffer => {
        names.add(n);
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(n), 1);
        return b;
    };
    out.push(Buffer.from([0x23]), name(script), Buffer.from([0x01]));
    for (const p of parts) {
        if (p === "=") out.push(Buffer.from([0x07]));
        else if (p === "\n") out.push(Buffer.from([0x01]));
        else if (p.startsWith("'")) {
            const text = Buffer.from(`${p.slice(1)}\0`, "latin1");
            const head = Buffer.alloc(5);
            head[0] = 0x1b;
            head.writeUInt32LE(text.length, 1);
            out.push(head, text);
        } else if (p.startsWith("<")) out.push(Buffer.from([0x2d]), name(p.slice(1, -1)));
        else out.push(name(p));
    }
    out.push(Buffer.from([0x01, 0x24, 0x01]));
    for (const n of names) {
        const b = Buffer.alloc(5);
        b[0] = 0x2b;
        b.writeUInt32LE(checksum(n), 1);
        out.push(b, Buffer.from(`${n}\0`, "latin1"));
    }
    out.push(Buffer.from([0x00]));
    return Buffer.concat(out);
}

test("createdByName: a create's name or prefix, literal or from the parameter's values, a FormatText prefix too", () => {
    const data = qbOf(
        [
            ...["create", "name", "=", "obj_literal", "\n"],
            ...["create", "prefix", "=", "'Lit_", "\n"],
            ...["create", "name", "=", "<trigger_obj_id>", "\n"],
            ...["create", "prefix", "=", "<geo_prefix>", "\n"],
            ...["FormatText", "TextName", "=", "geo_trigger_prefix", "'TRG_%p", "p", "=", "<geo_prefix>", "\n"],
            ...["create", "prefix", "=", "<geo_trigger_prefix>", "\n"],
            // a goal's parameters: what the creates above are given
            ...["add_goal", "trigger_obj_id", "=", "obj_from_param", "geo_prefix", "=", "'G_COMP_", "\n"],
        ],
        "goal_init",
    );
    const created = createdByName([new scriptPort.Source(data, "goal_utilities.qb")]);
    for (const [name, made] of [
        ["obj_literal", true],
        ["obj_from_param", true],
        ["Lit_Box01", true],
        ["G_COMP_Ramp", true],
        ["TRG_G_COMP_Barrier01", true],
        ["TRG_Other", false],
    ] as const)
        assert.equal(isGameCreated(created, checksum(name), name), made, name);
});
