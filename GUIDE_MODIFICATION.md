# Guide de modification — AntiDepClic

Ce guide explique comment modifier le site **sans être développeur**.

## Structure du projet

- `src/data.js` → **TOUTES les données modifiables** (molécules, symptômes, contre-indications, sources…). C'est ici que tu modifies le contenu.
- `src/App.jsx` → la logique et l'affichage. **À ne pas toucher** sauf besoin avancé.
- `index.html` → les couleurs du thème (tout en haut, dans `:root`).

👉 **Pour 95 % des modifications, tu ne touches qu'à `src/data.js`.**

---

## Modifier une molécule

Dans `src/data.js`, cherche `export const molecules`. Chaque molécule est un bloc entre accolades `{ ... }`. Exemple :

```js
{
  id: "sertraline", name: "Sertraline", brand: "Zoloft®", class: "ISRS", line: 1,
  dose: "50–200 mg/j",
  ...
}
```

- **Changer une dose** → modifie le texte après `dose:`
- **Changer la note clinique** → modifie le texte après `notes:`
- **Changer un score** (sédation, tolérance…) → modifie le chiffre (de 1 à 3) après `sedation:`, `tolerance:`, etc.

⚠️ Règles importantes :
- Garde toujours les **guillemets** `"..."` autour du texte.
- Garde toujours la **virgule** à la fin de chaque ligne.
- Ne supprime pas les accolades `{ }`.

---

## Ajouter / modifier un effet secondaire

Dans une molécule, cherche `sideEffects: [`. Chaque effet est une ligne :

```js
{ label: "Nausées", freq: "frequent", icon: "ti-droplet", detail: "..." },
```

- `freq` peut être : `"frequent"`, `"moderee"` ou `"rare"`
- `detail` = le texte affiché quand on clique sur l'effet

---

## Ajouter une source

Dans `src/data.js`, cherche `export const sourcesData`. Ajoute une ligne dans la section voulue, sur le modèle des autres.

---

## Changer les couleurs

Dans `index.html`, tout en haut, dans le bloc `:root { ... }`. Modifie les codes couleur (ex. `#2B2A27`).

---

## Après une modification (une fois en ligne sur GitHub)

1. Modifie le fichier directement sur GitHub (bouton crayon ✏️)
2. Clique sur « Commit changes »
3. Vercel redéploie automatiquement en 1-2 minutes
4. Rafraîchis ton site : la modification est en ligne

---

## En cas d'erreur

Si le site ne s'affiche plus après une modification, c'est presque toujours :
- un guillemet `"` oublié
- une virgule `,` manquante ou en trop
- une accolade `{ }` supprimée par erreur

Sur GitHub, tu peux revenir à la version précédente (onglet « History » / « Commits »).
