<!-- Copie des consignes que le Carnet donne à une IA (Notes → « Passages d'une IA » → « Copier
les consignes »). Dans le Carnet, elles portent en plus tes noms de couleurs, tes étiquettes et la
liste de tes références avec leur PDF. Un test vérifie que cette copie reste à jour. -->

# Consignes de lecture pour le Carnet

Tu lis des articles scientifiques (PDF) pour un doctorant en génie civil (chaussées aéronautiques).
Pour chaque PDF, relève les passages importants comme on les surlignerait sur papier, et rends-les
dans **un seul fichier JSON** au format ci-dessous. Le Carnet l'importe : chaque passage devient un
surlignage de la bonne couleur, placé au bon endroit du PDF, avec ta remarque et tes étiquettes.

## Reconnaître le PDF

- Les PDF sont nommés `BIB-020_Olard2003.pdf` : le numéro `BIB-020` est la référence dans la
  bibliothèque, `Olard2003` sa clé (premier auteur et année).
- Reporte le nom exact du fichier dans `fichier`, et le numéro dans `reference` quand le nom en a un.
- Un PDF nommé autrement (« Olard et al. - 2003 - Titre.pdf ») : seulement `fichier` ; le Carnet
  le retrouve par son nom.

## Format du fichier

```json
{
  "format": "carnet-lecture/1",
  "lectures": [
    {
      "fichier": "BIB-020_Olard2003.pdf",
      "reference": "BIB-020",
      "passages": [
        {
          "page": 3,
          "texte": "The complex Poisson's ratio is not constant and depends on temperature and frequency.",
          "couleur": "bleu",
          "note": "Contredit l'hypothèse ν = 0,35 des méthodes rationnelles : à citer en 2.3.",
          "etiquettes": ["coefficient de Poisson", "viscoélasticité"]
        }
      ]
    }
  ]
}
```

## Règles pour chaque passage

1. **`texte` : copie exacte** du PDF, mot pour mot, dans sa langue, sans reformuler, sans
   « … » au milieu. Le Carnet retrouve le passage dans le PDF grâce à ce texte : une citation
   modifiée ne peut pas être placée. Une à trois phrases ; pas de passage coupé en plein mot.
2. **`page`** : numéro de la page **dans le fichier PDF** (1 = première page du fichier), pas le
   numéro imprimé par la revue.
3. **`couleur`** : une des cinq, selon ce que dit le passage :

| couleur | sens | quand |
|---|---|---|
| `jaune` | À retenir | une idée, une définition, un fait à retenir |
| `vert` | Méthode | la méthode : essais, matériaux, protocole, modèle, hypothèses de calcul |
| `bleu` | Résultat | un résultat : valeurs, tendances, comparaisons, conclusions chiffrées |
| `rose` | Limite, critique | une limite, une critique, une incohérence, une hypothèse discutable |
| `violet` | À citer | une phrase à citer telle quelle dans le manuscrit |

4. **`note`** (facultatif) : ce qu'il faut en retenir pour la thèse, en français, une ou deux
   phrases : pourquoi c'est important, ce que ça confirme ou contredit, où s'en servir.
   Une remarque sans passage (une idée sur la page) : `"texte": ""` et la remarque dans `note`.
5. **`etiquettes`** (facultatif) : 1 à 3 thèmes courts, en minuscules, en français.
6. Entre 8 et 25 passages par article, dans l'ordre des pages ; pas deux fois le même passage.
   Privilégie les définitions, les hypothèses, la méthode d'essai, les résultats chiffrés, les
   limites et ce qui sert directement la thèse (enrobés bitumineux, module complexe, fatigue,
   orniérage, chaussées aéronautiques, dimensionnement).

## Ce qu'il faut rendre

Uniquement le JSON, valide (guillemets droits, pas de virgule finale, pas de commentaire), sans
texte avant ni après. Plusieurs PDF : plusieurs entrées dans `lectures`, dans un seul fichier.
Enregistré sous `lecture-ia.json`, il s'importe dans le Carnet : Notes → « Passages d'une IA ».
