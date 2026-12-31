# THUG2 THPS4 Level Converter

> **Not affiliated with or endorsed by Activision, Neversoft or any other rights holder.** A non-commercial fan project
> for preservation, interoperability and education. No game files are included: the tools work only on copies of the
> games you own. Game names are trademarks of their owners. See LICENSE (MIT for the project's own work; no licence for material
> from the games); third-party parts (downloaded tools) are listed in THIRD_PARTY_NOTICES.md. Rights holders: open an
> issue and it will be dealt with promptly.

Converts every THPS4 level with a scene, with its scripts, people and cars from your own copy of Tony Hawk's Pro Skater 4 (PC) to the formats of Tony Hawk's Underground 2 (PC), for its level
select. Nothing of either game is in this repository: the files are made from your copies each time. How it works,
what is converted and what isn't: [thps4_levels/README.md](thps4_levels/README.md).

- `thps4_levels/` - the converter (`thps4_levels.ts`: `convert`, `selfcheck`, `list`), its readers of THPS4's files and scripts and the THUGPRO comparisons.

## Dependencies

Each pinned to a tagged commit in package.json (`git+https://git@github.com/...#<commit>`; one copy of each: every repository that uses one pins the same commit):

- [thug2-level-converter-core](https://github.com/CanuckAussieKev/thug2-level-converter-core): THUG2's formats (scenes, collision, textures, archives, scripts), the level port's common steps. THPS4's own formats are read here.
- [thug2-thugpro-compat](https://github.com/CanuckAussieKev/thug2-thugpro-compat): the THUGPRO compatibility profile (`--compat`): the register's THPS4 data - level names, network nodes, node edits, THUGPRO's own content by reference - and its port changes; `thps4_levels/thugpro_compare.ts --extract-thugpro` rewrites it (in a clone of that repository). It acts in network games only: a level's files that differ there are written beside its own as `<name>_network.<...>` (core `level_port/mode_layers.ts`); every other mode plays the source game's level, with the profile's restarts and kill zones. `--one-view`: one set of files, as network games have them.

## Public API

`thps4_levels/thps4_pause.ts` - `PAUSE_ITEMS_SCRIPT` / `PAUSE_SCRIPTS` / `pauseItemsScript`: THPS4's career items of the ported career's pause menu (round C4GOALS; round FSMENUS: no free-skate pause list any more - free skate has THUG2's pause menu). `thps4_levels/thps4_peds.ts` - THPS4's skinned models (a CAS part's or a ped's `<name>skin.dat` / `tex.dat` / `cas.dat`, found by its model path: `modelFilesIn`) made THUG2's on THPS4's own skeleton (`convertModel`). The content pipeline's career Create-a-Skater reads THPS4's skater parts with it and re-skins them onto THUG2's skater skeleton (round CAREERCAS). `thps4_levels/thps4_scripts.ts` - `KEPT_IN`: the THPS4 commands THUG2 has that the converted scripts keep although the core's script port leaves them out of level scripts (the skater's camera animations, its goto, the panels...); the content pipeline's career Create-a-Skater keeps them in the THPS4 screens it brings (round CAREERSHOP: the deck page's camera). `thps4_levels/thps4_animals.ts` - `Thps4Animals`: THPS4's objects on its own skeletons other than its people's (animals, skinned props) made THUG2's - the skeleton, the model, the animation set and its load script; the content pipeline converts a career's special items with it (`specialItem`, round T4SEL). `thps4_levels/thps4_particle_textures.ts` - `ownTextureRenames`: THPS4's own particle textures (its start-up's list) by their own names, `thps4_<name>` (core `level_port/particle_textures.ts`, round REACH-T4NODES2): the content pipeline's career skater layer renames its particle systems' `texture=` with it, as the converter's own translations do. `thps4_levels/thps4_platform.ts` - `THPS4_PLATFORM`: THPS4 PC's answers to its scripts' platform tests (IsXBOX, IsWIN32, IsPal..., with THPS4.exe's addresses - core `level_port/platform_tests.ts`, round PLATFORMTESTS): the converter's translations and the content pipeline's THPS4 career translations write a test THUG2 answers otherwise as THPS4's answer. Nothing else is exported; the converter is otherwise used through its commands.

Commands (package.json's `commands`: the tools with a command line - importing a module never runs one): `thps4_levels/goal_audit.ts` (the names THPS4's live goal scripts use that a finished conversion no longer does; `--expected thps4_levels/goal_expected.json` gives the known ones' reasons), `thps4_levels/sound_audit.ts` (the global sounds - THPS4's start-up LoadSounds - that a level's converted scripts name without loading: 0 expected; also reads THPS3's), `thps4_levels/clash_audit.ts` (the sounds of the port that have the name of one THUG2 loads at start-up - loaded or played under that name: 0 expected, `sound_clash.ts` is the rule), `thps4_levels/port_diff.ts` (every change the career made to THPS4's live goal scripts, statement by statement and grouped by kind; `thps4_levels/port_diff_expected.json` holds each reviewed kind with why it is THPS4's behaviour - or `NOT THE SAME` and what is lost -, `--report <file.md>` lists them with examples), `thps4_levels/migrate_layouts.ts`, `thps4_levels/model_triggers.ts` (the audit of THPS4's model TriggerScripts and what a conversion keeps of them), `thps4_levels/object_drops.ts` (the audit of the objects a conversion leaves out or draws without THPS4's model), `thps4_levels/nohide_audit.ts <levels folder>` (the proximity hiding a conversion's final .qb files still do, free skate and career, every level - THPS4's watchers and other games' ProximNodes: 0 expected), `thps4_levels/thps4_levels.ts`, `thps4_levels/thps4_save.ts` (what a THPS4 save would import into the career), `thps4_levels/thps4_run_state.ts` (the audit of the skater's run state at each timed goal's start), `thps4_levels/thugpro_compare.ts`, `thps4_levels/thugpro_inventory.ts`.

## Usage

Needs Node 24 and NeverScript's `ns` (the QB script compiler): `npx thug2-neverscript fetch` downloads it for your
system (Windows, Linux, macOS - from [our NeverScript fork](https://github.com/CanuckAussieKev/NeverScript)'s release,
SHA-256 checked) and the converter finds it there; or pass `--ns <ns>` / set `NEVERSCRIPT=<ns>`. Inside the
[THUG2 decompilation](https://github.com/CanuckAussieKev/thug2-decomp) its own build is used
(`tools\build_neverscript.ps1`). The converter needs only THUG2's data files, not its exe.

    git clone https://github.com/CanuckAussieKev/thug2-thps4-level-converter
    cd thug2-thps4-level-converter
    npm ci
    npx thug2-neverscript fetch
    node thps4_levels/thps4_levels.ts convert Alc --thps4 "C:\Games\THPS4" --thug2 C:\Games\THUG2
    node thps4_levels/thps4_levels.ts selfcheck --thug2 C:\Games\THUG2

`convert` writes `<thug2>\thug2-decomp-thps4\` (not read by the game) - or `--out <folder>`, which must be new, empty or an earlier output (any other folder is refused,
nothing in it touched); naming levels converts only those and keeps the others; without level names it converts the default
set (thps4_levels/README.md). The [THUG2 content pipeline](https://github.com/CanuckAussieKev/thug2-content-pipeline)'s
`menu_level/make_menu_level.ts` then installs every converted game's levels into the game's data overlay and level
select. In the decomp, where the pipeline installs this converter, the same commands are

    node tools/pipeline/run.ts thps4_levels/thps4_levels.ts convert --thug2 C:\Games\THUG2
    node tools/pipeline/menu_level/make_menu_level.ts --game C:\Games\THUG2

Checks: `npm run typecheck`, `npm run lint`, `npm test` (the tests that need a game install skip without it;
`package.test.ts` checks package.json's exports, commands and pins). GitHub Actions runs them on every push
(`.github/workflows/ci.yml`).

## Versions

Releases are tagged `v<major>.<minor>.<patch>`; this is `v1.3.3` (core v5.2.1 / compat v1.0.7 (a partial convert keeps the other levels' people in peds.json); behaviour unchanged); `v1.3.2` (core v5.2.0 (killScripts leaves goal-only kills out); output unchanged); `v1.3.1` (imports from core v5.0.0's numbers.ts / text.ts / json.ts / cli.ts (its py.ts split, names for what they do); behaviour unchanged); `v1.3.0` (paths written with / (path.join) instead of pyJoin and \-strings; core v4.0.0); `v1.2.1` (core v3.1.0: runs on Linux and macOS with the same output as on Windows; CI on all three); `v1.2.0` (ns found or fetched without the decomp, safe output folders, partial converts keep the other levels; core v3.0.0); `v1.1.0` (THUGPRO's profile from thug2-thugpro-compat; core v2.0.0). The repositories that use it pin the tagged commit.
