# openspec/proofs

Git-tracked слепки **долгоживущих** доказательств `x-formal: breeze|flight`.
Разрешены только лёгкие текстовые файлы. Обязательный состав слепка зависит от lane
(`lane` читается из директивы `<!-- ovd-proof: … -->` в `INPUT.md`): `INPUT.md` и `REPORT.md`
для обоих lane; для `breeze` ещё `Verify*.lean` и `LEDGER*.md`; для `flight` ещё `TRUST.md`.
Запрещено коммитить `.lake/`, `lake-packages/`, `replay*` (`replay.*`, `replay_wp.*`, `replay_sc.*`), `difftest/`, копии
исходников и секреты — они остаются в игнорируемом `.code-proof/` (Раздел 3.8).
Оверлей гайда `NOTES.md` — не часть слепка: он остаётся в `.code-proof/` и сюда не копируется.
Ограничение слепка: без `replay.*` (и без `.lake/`-сборок) он пригоден для freeze-аудита
и проверки свежести, но **не воспроизводит контрпример нативно** — для исходов
`bug confirmed` нативный свидетель живёт только в run-каталоге `.code-proof/`.

Каждый каталог `<module>/` содержит `INPUT.md` с машинной директивой (одна строка или перенос внутри HTML-комментария; разделитель между именем атрибута и значением — `=`, не `:`):

    <!-- ovd-proof: source=<путь-в-репозитории> sha256=<64-hex> lane=breeze|flight
                 semantics=wp|sc|wp,sc toolchain=<lean-toolchain> pins=<ревизия>
                 frozen=<hash>|pinned=<имя-theorem> -->

Обязательны `source`, `sha256`, `lane`, `toolchain`, `pins`; для `breeze` — ещё
`semantics` и `frozen` (хеш из `## Frozen` в `LEDGER*.md`), для `flight` — `pinned`
(имя утверждения из `pinned/Pinned/Challenge.lean`). `pins` — ревизия `semantics/`
для `flight` и вендорного снапшота `breeze/lean` для `breeze`. Их сверяют с реестром
`docs/third-party-skills.md`, где зафиксированы строки вида
`lean-toolchain = …`, `semantics = …`, `breeze-lean = …`. Свежесть проверяет
`scripts/ovd/hooks/ovd-check-proofs.mjs` в CI: смена `sha256` исходника, несовпадение
`toolchain` или `pins` с реестром означает, что слепок больше не описывает текущее
окружение доказательства (теорема `flight` действует только для закреплённой ревизии
семантики, `breeze` — только для своего снапшота). Для `breeze` тот же гейт сверяет
`frozen` с последним `frozen: <hash>` в `LEDGER*.md` слепка (расхождение или отсутствие
строки — `FAIL [proof-audit]`). Скрипт, как и остальные гейты, требует запуска из корня
репозитория: из подкаталога относительные пути не находятся, и проверка выродилась бы в
молчаливый `exit 0`.
