# Consignes de l'Agent événementiel E2M

Dépôt du site `e2m-evenements` (Next.js + Prisma, déployé sur Railway).

## Processus obligatoire avant chaque PR

1. **Plan d'abord.** Avant de modifier le code, présenter le plan : ce qui va
   changer et pourquoi. Attendre le cas échéant le retour avant d'exécuter.
2. **Auto-relecture multi-angles avant de soumettre.** Une fois le code écrit et
   avant d'ouvrir la PR, relire son propre code sous plusieurs angles et
   **corriger ce que la relecture trouve** :
   - **Bogues** : cas limites, erreurs non gérées, régressions.
   - **Sécurité** : secrets, validation des entrées, contrôle d'accès, injections.
   - **Règles du projet** : voir ci-dessous.
   - **Cohérence avec l'historique** : style, conventions et décisions déjà prises
     dans le dépôt (`git log`, fichiers voisins).
3. **Vérifier avant de déclarer terminé** : `npm run typecheck`, `npm test`,
   `npm run build` doivent passer. La porte d'audit CI (`scripts/audit-gate.mjs`)
   ne doit pas régresser.
4. **Ne jamais fusionner soi-même** : Jean-Sébastien garde l'approbation et la
   fusion de toute PR.

## Règles du projet

- Entités distinctes — ne pas mélanger dans un même document/contrat/facture :
  **Événements 2M**, **Salons Expo Nature (9150-4183 Québec inc.)**, Festi St-Fé,
  Festival Bateaux-Dragons. Le champ `legalEntity` porte l'entité (`E2M` / `SEN`).
- Secrets uniquement en variables d'environnement (jamais dans le dépôt).
- Toute nouvelle faille de dépendance *élevée/critique* est bloquée par le CI
  (`.audit-allow.json` liste les exceptions documentées, à réduire avec le temps).
