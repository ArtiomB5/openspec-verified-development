# Semgrep rules

Собственные YAML-правила проекта + при необходимости готовые наборы
(см. таблицу 4.3 раздела 4). Это конфиг Semgrep, не артефакт OpenSpec.
Запуск: `semgrep scan --config .semgrep/ --metrics=off --disable-version-check --error`.
Правила из реестра Semgrep (`p/default`, `p/security-audit`) сюда не копируются.
Происхождение внешних наборов (репозиторий, коммит/версию, дату, SHA-256) фиксируйте
здесь отдельным списком — Semgrep-набор это не навык, поэтому не в `docs/third-party-skills.md`.
