# Consignes pour Claude

## Branches et pull requests

- Le travail se fait sur une branche à soi (par exemple `claude/…`),
  partie de `dev` et tenue à jour depuis `dev`.
- Les pull requests de travail visent **`dev`**, jamais `main`.
- Seule `dev` est fusionnée dans `main`, par une pull request
  `dev` → `main`, au moment de livrer.
- `main` est la branche publiée : GitHub Pages se déploie depuis
  `main`. L'étiquette de version `vX.Y.Z` se pose sur `main`, après
  la fusion `dev` → `main` ; elle lance la publication sur PyPI et doit
  correspondre au champ `version` de `package.json`.
