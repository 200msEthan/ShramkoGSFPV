# Community Betaflight dumps (test vectors for `bfdiff.ts`)

CLI dumps that pilots published in public GitHub repositories, one per rates type plus refusal cases. `packages/sim-core/test/bfdiff.test.ts` ("community dumps", "free aux slots") checks what each one imports or why it is refused.

| File | Firmware | What it covers | Source |
| :--- | :------- | :------------- | :----- |
| `kiss-431-sbf405v3.txt` | 4.3.1 `diff all` | KISS rates | [jefftokplo/myrepo](https://github.com/jefftokplo/myrepo/blob/cc5ae03cc6476a015277787f793511e3663a0be9/BTFL_cli_SSH_DRONES%20FPV_20240926_235857_SPEEDYBEEF405V3.txt) |
| `raceflight-451-sbf405mini.txt` | 4.5.1 `diff all` | RACEFLIGHT rates in rateprofile 1, BETAFLIGHT in the others | [vanilla-wave/drone-configs](https://github.com/vanilla-wave/drone-configs/blob/8b145c04b86883c5bcbf1a2d013dfa80a67d00ec/apex/BTFL_cli_backup_20240916_010617_SPEEDYBEEF405MINI.txt) |
| `quick-430-pikof4.txt` | 4.3.0 `diff all`, custom defaults | QUICK rates | [Redalin/BetaflightConfigs](https://github.com/Redalin/BetaflightConfigs/blob/be04c4fd52914ecd1f796cf1f4a82994f9c1e879/MQX/BTFL_cli_Redalin_20220206_142859.txt) |
| `actual-2025125-g473.txt` | 2025.12.5 full `dump` | ACTUAL rates in the active rateprofile 1, KISS in rateprofile 0 | [KonradIT/dotfiles](https://github.com/KonradIT/dotfiles/blob/a0853b0ad331f5db34e6182cac0d630657a32e7e/drones/dumps/BTFL_cli_GEPRC_Tern_LR40_Analog_20261122.txt) |
| `quick-430-jhef411-aux255.txt` | 4.3.0 `diff all`, custom defaults | free aux slots printed as `aux N 0 255 900 900 0 0` (were refused before the `bfaux.ts` fix) | [Redalin/BetaflightConfigs](https://github.com/Redalin/BetaflightConfigs/blob/53866fafe14ac1faf0d93e98e0ba2ca0ca705d1a/Tiny%20Trainer/BTFL_cli_Redalin_TT_20211120_233745.txt) |
| `kiss-428-s7x2.txt` | 4.2.8 `diff` | refused: 4.2 is not supported | [dainiauskas/fpv](https://github.com/dainiauskas/fpv/blob/24b63396eaf697c3d0e19d9964afb4ee4fef7e3b/roma_f5/flexo_diff.txt) |

The cut-off paste and the doubled paste are made in the test from these files.

- **Retrieved:** 2026-12-23, through the GitHub contents API; each link above pins the commit.
- **Changed:** a two-line `# source:` header added; the `mcu_id` line and the craft / pilot name lines (`# name:`, `set name`, `set craft_name`, `set pilot_name`) removed; line endings made LF. Nothing else.
- **Licence:** the source repositories state none. The files are firmware-generated configuration output, kept here only as parser test vectors. If an author objects, remove the file or replace it with a trimmed vector (the version line and the profile sections).
