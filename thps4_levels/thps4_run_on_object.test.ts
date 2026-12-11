// NOT ORIGINAL - tests of thps4_run_on_object.ts (no game data): THPS4's RunScriptOnObject spawned on the object,
// except where the script sets a handler.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { type Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { handlerScripts, spawnOnObjects } from "./thps4_run_on_object.ts";

const nm = (s: string): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
const local = (s: string): Tok[] => [op(0x2d), nm(s)];
const eq = (): Tok => op(0x07);
const eol = (): Tok => op(0x01);
const source = (scripts: [string, Tok[]][]): Source =>
    ({ scripts: new Map(scripts.map(([k, v]) => [checksum(k), v])) }) as unknown as Source;
// (a token list as text: names by their text where known, locals as <x>, ':' and '=')
const known = new Map(
    [
        "RunScriptOnObject",
        "Obj_SpawnScript",
        "id",
        "Buddy",
        "trigger_obj_id",
        "Waiting",
        "Exceptions",
        "trigger_wait_script",
        "params",
        "trigger_wait_params",
    ].map((s) => [checksum(s), s]),
);
const text = (toks: readonly Tok[]): string =>
    toks
        .map((t) =>
            t.t === 0x16
                ? (known.get(t.name()!) ?? "?")
                : t.t === 0x2d
                  ? "<"
                  : t.t === 0x42
                    ? ":"
                    : t.t === 0x07
                      ? "="
                      : t.t === 0x01
                        ? ";"
                        : `#${t.t}`,
        )
        .join(" ")
        .replace(/< (\w+)/g, "<$1>");

test("spawnOnObjects: a node's script spawned on it, an exception setter kept as THUG2's interrupt", () => {
    const s = source([
        ["Waiting", [nm("Obj_PlayAnim"), eol()]],
        ["Exceptions", [nm("Obj_SetException"), eol()]],
        [
            "Start",
            [
                nm("RunScriptOnObject"),
                nm("id"),
                eq(),
                nm("Buddy"),
                nm("Waiting"),
                eol(),
                nm("RunScriptOnObject"),
                nm("id"),
                eq(),
                nm("Buddy"),
                nm("Exceptions"),
                eol(),
            ],
        ],
    ]);
    assert.deepEqual(spawnOnObjects([s]), { spawned: 1, kept: 1 });
    assert.equal(
        text(s.scripts.get(checksum("Start"))!),
        "Buddy : Obj_SpawnScript Waiting ; RunScriptOnObject id = Buddy Exceptions ;",
    );
});

test("spawnOnObjects: <id> and a <script> parameter - spawned when every script passed under it is known and sets none", () => {
    const run = (): Tok[] => [
        nm("RunScriptOnObject"),
        nm("id"),
        eq(),
        ...local("trigger_obj_id"),
        ...local("trigger_wait_script"),
        nm("params"),
        eq(),
        ...local("trigger_wait_params"),
        eol(),
    ];
    const s = source([
        ["Waiting", [nm("Obj_PlayAnim"), eol()]],
        ["Init", run()],
        ["Goal", [nm("AddGoal"), nm("trigger_wait_script"), eq(), nm("Waiting"), eol()]],
    ]);
    assert.deepEqual(spawnOnObjects([s]), { spawned: 1, kept: 0 });
    assert.equal(
        text(s.scripts.get(checksum("Init"))!),
        "<trigger_obj_id> : Obj_SpawnScript <trigger_wait_script> params = <trigger_wait_params> ;",
    );
    // (one script passed under it sets an exception through what it calls: kept)
    const t = source([
        ["Waiting", [nm("Obj_PlayAnim"), eol()]],
        ["Setter", [nm("Helper"), eol()]],
        ["Helper", [nm("Obj_SetException"), eol()]],
        ["Init", run()],
        ["Goal", [nm("AddGoal"), nm("trigger_wait_script"), eq(), nm("Waiting"), eol()]],
        ["Goal2", [nm("AddGoal"), nm("trigger_wait_script"), eq(), nm("Setter"), eol()]],
    ]);
    assert.deepEqual(spawnOnObjects([t]), { spawned: 0, kept: 1 });
    // (a script not known: kept)
    const u = source([["Init", run()]]);
    assert.deepEqual(spawnOnObjects([u]), { spawned: 0, kept: 1 });
});

test("handlerScripts: setters through the scripts they call", () => {
    const bodies = new Map(
        [
            ["A", [nm("B"), eol()]],
            ["B", [nm("SetEventHandler"), eol()]],
            ["C", [nm("Obj_PlayAnim"), eol()]],
        ].map(([k, v]) => [checksum(k as string), v as Tok[]]),
    );
    assert.deepEqual([...handlerScripts(bodies)].sort(), ["A", "B"].map(checksum).sort());
});
