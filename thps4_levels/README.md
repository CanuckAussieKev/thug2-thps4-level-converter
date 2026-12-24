# thps4_levels - Tony Hawk's Pro Skater 4 levels in THUG2

Converts the levels of your own THPS4 (PC) install to THUG2's formats and puts them in THUG2's level select
(its THPS4 section: Up / Down in the level select switches games; signs and globe stars from
thug2-content-pipeline/menu_level/level_select.ts). Nothing of either game is in the repo: the files are
made from your copies each time.

## Running it

Needs Node 24+ (`npm install` once), NeverScript's ns (`npx thug2-neverscript fetch`, or the decomp's `tools\build_neverscript.ps1`) and, to install the levels, thug2-content-pipeline/menu_level/make_menu_level.ts.

    node thps4_levels/thps4_levels.ts convert [--thps4 C:\Games\THPS4] [--thug2 C:\Games\THUG2]
    node tools/pipeline/menu_level/make_menu_level.ts

`convert` reads `<thps4>\Game\data\levels` and writes `<thug2>\thug2-decomp-thps4\` (not read by the game):
`levels\<lvl>\<lvl>.scn.xbx / .tex.xbx / .col.xbx / .qb`, the skies the same way (`alc_sky`), and `levels.json`.
Name levels to convert only some (`convert Alc Zoo`); the default is every THPS4 level with a scene: Alc, Cnv, Hof,
Jnk, Kon, Lon, SF2, Sch, Zoo, SkateShop, Motox (Foo has no scene; the park editor sets are left out).

Names (online play with THUGPRO: a level is known online only by its load script's checksum): each level is named as
THPS4 names it - `alc`, `cnv`, `hof`, `jnk`, `kon`, `lon`, `sf2`, `sch`, `zoo`, `motox` (Load_alc, Level_alc,
alc_NodeArray), as THUGPRO's THPS4 ports are; the skate shop stays `thps4_skateshop` on disk (THUG2's own skate shop
is `skateshop`) and its load script is `Load_practice` - THUGPRO's
name for it, from the compatibility profile (`thug2-thugpro-compat/thugpro/thps4_levels.json`, TP-20). The profile also
gives the skate shop THUGPRO's King of the Hill crown and 8 multiplayer spawns (TP-21: places only, extracted with
`thugpro_compare.ts --extract-thugpro`; the nodes are made in our form by `thps4_levels.addNetNodes`). `--compat none` leaves
the profile out (Load_thps4_skateshop); `--legacy-names` names every level `thps4_<lvl>` as before. Saved level editor
layouts of the old names: `node thps4_levels/migrate_layouts.ts --game <folder>`. Comparison with THUGPRO's
install (read only): `node thps4_levels/thugpro_compare.ts --thug2 <folder>`.

`make_menu_level.ts` (which makes the data overlay `<thug2>\thug2-decomp-data` from scratch on each run) then copies
the converted levels into the overlay and adds them to `Levels.qb` and the level select. Run it again after every
`convert`. Delete `thug2-decomp-thps4` and run it again to take the levels out.


    node thps4_levels/thps4_reach.ts --staging <thug2>\thug2-decomp-thps4 [--thug2 <THUG2>] [--source <THPS4>]
        [--engine <the decomp's tools\pipeline\menu_level\engine_started_scripts.json>] [--tsv <f>] [--leftovers <f>]
        [--gate] [--write-allow] [level ...]

is the reachability audit (core `level_port/reach.ts`): each converted level walked from THPS4's entry points (its
Levels.qb structure's scripts, THPS4's engine's own, the TriggerScripts list, nodes created at start, restarts and
rails, prefixes by THPS4's rule - a name's start) against the convert's output (free skate and career, THUG2's rule with
the level's string prefixes): what THPS4 reaches and the port doesn't, by mechanism, and the original's leftovers apart.
`--gate` holds the counts to `thps4_reach_allow.json` (each entry's reason "GAP: ..."; fewer than an entry's count is
stale - lower it); `thps4_reach.test.ts` runs the gate when THPS4_REACH_STAGING, _THUG2, _THPS4 (and _ENGINE, with
which the counts were taken) are set.

    node thps4_levels/thps4_levels.ts selfcheck

reads THUG2's LA and TestLevel scene / collision / textures (and any `--extra Data\pre` archives) and writes them
back - they must come out byte-identical - and parses every THPS4 level file.

## What's converted

- Scene: materials (up to 4 passes) and sectors; THPS4's per-sector vertex arrays become THUG2's per-mesh vertex
  buffers (position, normal if any, colour, a uv set per pass), strips kept. Vertex colours (levels and skies) have
  their rgb halved: THPS4's PC files light rgb at 255 = full (alpha at 128 = full, kept), THUG2 takes 128 = full -
  unhalved, every level drew exactly twice as bright, light colours clipped to white (washed out). THPS4's materials
  have no z bias: the layers lying on other surfaces get one from the geometry (thug2-level-converter-core/level_port/overlay_bias.ts), or
  they z-fight (shimmer) with the surface under them.
- Textures: the same format (DXT1/2/5); THPS4's few 8-bit paletted ones (skies, London) become 32-bit, unswizzled.
- Collision: version 8 -> 10, with THUG2's BSP trees, fixed-point vertices, small faces and the per-face "reach"
  bytes THUG2's ray test needs. Face flags: THPS4's camera flag inverted, flags THUG2 doesn't use dropped.
- Nodes: restarts (the Player1 restart first), rails, level geometry, KOTH crowns; kill zones (water, out of bounds)
  get THUG2's SK3_KillSkater(_Water) with THPS4's own restart (`nodename=`), `Bail`, death sound and messages - read
  through the level's wrapper scripts (`if (<SpotID = Park>)`, `if GotParam` followed with the caller's parameters);
  naming none, the restart the trigger links is KillSkater's own choice. A kill on one side of an unknown condition
  whose other side does something else (Zoo's Zoo_Tram_Script: a teleport outside network games) is no kill zone. The restarts keep THPS4's trigger scripts (MakeSkaterGoto DropIn: the skater
  drops in from the ramp's lip). The game modes' flags (TRG_CTF_Red / _Base..., TRG_Flag_Red...: capture the flag and
  the lobby's team flags - THUG2's own flag models and Team_Flag scripts) are kept for THUG2's net scripts.
- Scripts and moving objects (`thps4_scripts.ts`; `--no-scripts` leaves them out): LevelObjects, ghost game objects
  and waypoints kept, run by THPS4's own scripts translated to THUG2's (thug2-level-converter-core/level_port/script_port.ts: the
  sectors' / rails' trigger scripts - gaps -, the objects', the level's setup / startup scripts); the vehicles moved
  by scripts (trams, rides, trains, cranes, cars on their own paths...) stay THUG2 Vehicles of their THPS4 models
  (`vehicle_models.ts`: `<staging>\models\thps4\<THPS4's path>` - the model's scene with its bones and hierarchy,
  textures, collision and the rails / skitch hooks of its node array, as THUG2's own models of THPS4's vehicles are
  made; the car skeleton where THPS4's node names it), copied into the overlay by make_menu_level; every ped runs
  his own THPS4 trigger script with his Links (THPS4's own person; the skate shop's pros their Skateshop_PedProTest)
  except one THPS4 hands to its generic ped AI (CPF_PedGeneric / Ped_InitAI / SK4_PedScript), who is THUG2's ped AI -
  standing, or walking his path (below); goals, goal objects and particles left out. THPS4's animals (every ped
  on a THPS4 skeleton other than its people's - the zoo's, the farm's, the pigeons and seagulls, the seals and shark,
  Kona's BMX bike) are themselves in free skate and the career (`thps4_animals.ts`): THPS4's model, its skeleton
  (`<staging>\skeletons\THPS4_<name>.ske.xbx`, the rest pose its `default` animation's first frame) and its animation
  set (`animload_THPS4_<set>`, loaded by the level's load_level_anims), with THPS4's trigger script - its animation
  commands kept where the objects running it have the animations (the career's rule).
- Cars (every level: `PEDS_CARS` in thps4_levels.ts; `thug2-level-converter-core/level_port/peds_cars.ts`): made again
  as THUG2's own, run by THUG2's scripts, added after the converted nodes. The cars (Car_Generic01 in THPS4) keep
  their model when THUG2 has it (`Data\models\veh\...`, else a sedan) and drive the same waypoints with THUG2's
  Car_Generic01. `make_menu_level.ts` copies them into the front end too (seen after SKATE NOW).
- People: every THPS4 ped is THPS4's own person (`thps4_peds.ts`: its model, skeleton and animations) running its own
  trigger script with its Links, in every mode; one handed to THPS4's generic ped (CPF_PedGeneric / Ped_InitAI) runs
  THPS4's generic ped scripts - its sk4_Ped*.qb, Sk4_PedAnim.qb, ped.qb, brought under THPS4's names
  (`thps4_Ped_InitAI`...: `thps4_ped_scripts.ts`) -, standing, walking its path, jumping aside and waving as in THPS4. No
  THUG2 ped AI.
- The pause menu in free skate (`thps4_pause.ts`, round FSPAUSE): THPS4's own list - gamemenu.qb's create_pause_menu evaluated
  for free skate by thug2-level-converter-core's level_pause.ts (freeSkatePause) and written into the level's .qb as
  `ported_level_pause_list`, which the content pipeline's pause menu builds in the new front end: Continue, Change level, Options, View Gaps, YOUR OPTIONS, the tools, Quit; Save Game, Instant Replay, Goto Restart, Debug Menu and Set / Goto Cust Restart are not made
  (named in the convert report's `pause items not made`).
- Level structure: THPS4's name, sky and lighting (from its Levels.qb); no music, no goals.
- The career (`thps4_career.ts`, unless `--no-career`): each level's `<level>_career.qb`, loaded only in THUG2's ported
  career - THPS4's goals, the nodes they use, and THPS4's camera animations of the level (`thps4_cameras.ts`: the goals'
  start / success cameras and College's CAM_INTRO, their key counts widened for THUG2's loader, loaded by the career's
  LoadCameras); College's intro photographer (TRG_IntroPed) only there, as in THPS4 (free skate never creates him); the
  ped animation commands kept where every object running them is one of THPS4's own people, the level's THPS4
  animation sets loading every animation the career names; the goals' pros run THPS4's own pro scripts and animation
  lists (`pro_anims.qb`, under `thps4_` names; per goal `<level>_goal_<type>_<list type>` names THPS4's list, which
  THUG2's GoalManager_GetGoalAnimations finds first); each goal without `unlimited_time` called with
  `show_goal_timer` (THPS4's engine shows the clock of any goal with a time limit, THUG2's only of a goal given that
  flag); the streams the career plays on
  objects THUG2 hasn't in `<staging>\streams\thps4\pcm.wad` + `pcm.dat` (core `stream_pack.ts`).
- The skater's run state (`thps4_run_state.ts`, career and free skate): THPS4's engine cleared the skater's
  end-of-run flags in every reset of the skater (ResetSkaters, InitializeSkaters, ReloadCurrentSkater, KillSkater,
  SkipToCustomRestart, MoveToRandomRestart); THUG2's skater reset doesn't, its scripts call RunStarted. Every such
  statement gets RunStarted before it, so a timed goal's clock running out waits for the run to end (a combo lands or
  bails) as in THPS4. `node thps4_levels/thps4_run_state.ts --thug2 <game>` audits the converted levels.
- Sounds (`thps4_sounds.ts`, career and free skate): every sound a THPS4 script loads is THPS4's own file - the
  LoadSound path becomes `thps4\<path>` and the wav is written as a THUG2 .snd (4-bit IMA ADPCM) into
  `<staging>\sounds\thps4\`. Sounds THPS4's permanent set loads (GapSound) aren't brought.

The THUG2 writers, the geometry conversion, the node arrays and the installing are shared with `thug2-thug1-level-converter/thug1_levels`
(`thug2-level-converter-core/level_port`); this folder has THPS4's own reader (`thps4.ts`) and `thps4_levels.ts`. `levels.json` also
carries `game`, `location` and `icon` per level for the level select (`thug2-level-converter-core/level_port/ported_levels.ts`).

Format reference: the io_thps_scene Blender add-on (denetii) - read as documentation only (it has no licence); the
formats were checked against THUG2's loaders.

## The career's save import (round SAVEIMPORT)

`careers/thps4.json` carries `save_import` (thps4_save.ts): where THPS4's saves are (`Save\*.CAR` in the install
converted from - the newest is imported) and how they map onto the career - the goal manager's records by goal id (a
pro challenge or Master goal only when won: the career's tiers open them), its goal points and cash, and the global
flags the scripts and the level list use (a level's unlock flag as the level's open flag). The game's IMPORT THPS4 SAVE
item reads it. `node thps4_levels/thps4_save.ts <name.CAR | Save folder> <careers/thps4.json>` shows what a save would
import (read only). The format and the mapping: the decomp's docs/careers/save-import.md. The save's format and the
import mapping are the converter core's (level_port/save_buffer.ts, career_save.ts), shared with the THPS3 converter.
