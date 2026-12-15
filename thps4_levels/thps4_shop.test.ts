// (round CAREERPLAY) thps4_shop.ts secretsMenuRows: the rows of create_secrets_menu that open a screen of the game's own.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { secretsMenuRows } from "./thps4_shop.ts";

// A .qb of tokens: names (0x16), `=` (0x07), integers (0x17), braces, line ends - and the names' table (0x2b).
function qbOf(parts: (string | number | "{" | "}" | "=" | "\n")[], script: string): Buffer {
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
        if (p === "{") out.push(Buffer.from([0x03]));
        else if (p === "}") out.push(Buffer.from([0x04]));
        else if (p === "=") out.push(Buffer.from([0x07]));
        else if (p === "\n") out.push(Buffer.from([0x01]));
        else if (typeof p === "number") {
            const b = Buffer.alloc(5);
            b[0] = 0x17;
            b.writeInt32LE(p, 1);
            out.push(b);
        } else out.push(name(p));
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

test("THPS4 secrets menu: the rows opening a screen, by their list index, and the menu's global", () => {
    const data = qbOf(
        [
            ...["change", "in_secrets_menu", "=", 1, "\n"],
            ...["edit_tricks_menu_add_item", "{", "pad_choose_script", "=", "create_secrets_sub_menu"],
            ...["pad_choose_params", "=", "{", "index", "=", 0, "}", "}", "\n"],
            ...["edit_tricks_menu_add_item", "{", "pad_choose_script", "=", "secrets_menu_exit"],
            ...[
                "pad_choose_params",
                "=",
                "{",
                "index",
                "=",
                3,
                "new_script",
                "=",
                "launch_secret_gear",
                "}",
                "}",
                "\n",
            ],
            ...["edit_tricks_menu_add_item", "{", "pad_choose_script", "=", "secrets_menu_exit", "pad_choose_params"],
            ...["=", "{", "index", "=", 4, "new_script", "=", "launch_secret_decks", "from_secrets", "}", "}", "\n"],
            // (the same row again, another branch of the menu: the first kept)
            ...["edit_tricks_menu_add_item", "{", "pad_choose_params", "=", "{", "index", "=", 3, "new_script", "="],
            ...["other_script", "}", "}", "\n"],
        ],
        "create_secrets_menu",
    );
    const rows = secretsMenuRows(new scriptPort.Source(data, "secrets_menu.qb"));
    assert.equal(rows.menuGlobal, "in_secrets_menu");
    assert.deepEqual(
        [...rows.opens].sort(([a], [b]) => a - b),
        [
            [3, { script: "launch_secret_gear", flags: [] }],
            [4, { script: "launch_secret_decks", flags: ["from_secrets"] }],
        ],
    );
});
