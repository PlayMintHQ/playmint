# Universal assets migration — current release baseline

Base commit: 7a181b9de3e9dc76e40af7f4f2497339a0843f4f (release/guarded-beta-candidate).
Do not merge the older experimental Survival Lab branch. This change imports only the
selector, offline atlas decoder and two qualified pickup PNGs. The shared loot
renderer checks the catalog only for non-generated static art, preserving the
existing collision size and loot rules. Generated packs, cache contracts, audio,
progression, boss behavior, enemy attacks, Creator and admission/quota code are
unchanged. All other assets are unqualified for runtime use; the inventory is not
a shipped game pack. Survival and RPG require integration against this baseline,
not the old Shooter subclass. No new mode is enabled by this change.

Run: node --test tests/universalCatalog.test.js tests/catalogPickups.test.js
