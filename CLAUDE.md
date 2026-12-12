# Consignes pour Claude

## Branches et pull requests

- Le travail se fait **directement sur `dev`** : on part de `dev` à
  jour (`origin/dev`), on commite sur `dev` et on pousse sur `dev`.
  Pas de branche de travail à soi (`claude/…` ou autre), donc pas de
  pull request de travail.
- On ne commite ni ne pousse jamais directement sur `main`.
- Seule `dev` est fusionnée dans `main`, par une pull request
  `dev` → `main`, au moment de livrer.
- `main` est la branche publiée : GitHub Pages se déploie depuis
  `main`. L'étiquette de version `vX.Y.Z` se pose sur `main`, après
  la fusion `dev` → `main` ; elle lance la publication sur PyPI et doit
  correspondre au champ `version` de `package.json`.
