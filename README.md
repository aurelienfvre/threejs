# Le Moulin — diorama interactif

Un diorama low-poly réalisé avec Blender et Three.js pour l’ECV. Un moulin, un champ de blé et quelques arbres composent une petite scène qu’on peut explorer et faire réagir.

[Ouvrir la démo](https://moulin-3d.vercel.app)

## Choix du sujet et inspirations

Pour cet exercice de diorama low-poly, j’ai demandé à ChatGPT de me proposer des idées d’interactions. J’ai retenu le moulin parce que l’idée d’accélérer ses ailes et de voir le décor réagir me paraissait ni trop simple ni trop difficile à réaliser.

J’aime le rendu cartoon et le cel shading de jeux comme *Borderlands*, *Dragon Ball FighterZ* et *Dragon Ball Z: Kakarot*. J’avais envie de comprendre comment on obtient ce rendu et de l’essayer sur des modèles low-poly. J’ai découvert le dithering dans une vidéo YouTube. Le motif m’a plu et j’ai voulu voir ce que donnerait son mélange avec le cel shading.

## Modélisation et temps de travail

Dans Blender, j’ai commencé par les arbres, les rochers et les petits éléments du décor. J’ai ensuite modélisé séparément le toit, les fenêtres et les ailes du moulin avant de les assembler. Pour le sol, j’ai combiné des formes carrées et des cubes pour créer une bordure d’herbe en blocs, inspirée de *Minecraft*.

J’ai réalisé le projet pendant les heures de cours et j’y ai consacré environ une à deux heures supplémentaires sur mon temps personnel.

## Interactions

- Cliquer sur le moulin pour accélérer ses ailes. Le vent fait réagir les arbres et le champ de blé.
- Saisir une botte de foin, la déplacer puis la relâcher pour la poser ou la lancer. Rapier simule sa chute et ses collisions.
- Glisser avec le bouton gauche pour tourner autour du diorama, utiliser la molette pour zoomer et glisser avec le bouton droit pour déplacer la vue.
- Appuyer sur `M` pour couper ou réactiver le son. L’ambiance sonore démarre après la première interaction.

## Lancer le projet

Avec Node.js 22.12 ou plus récent :

```bash
npm ci
npm run dev
```

Ouvrir l’adresse affichée par Vite. `npm run build` génère la version de production dans `dist/`.

## De Blender au navigateur

1. La scène est organisée en collections, notamment pour le moulin, les arbres, le blé et les bottes de foin. Le fichier éditable a été vérifié avec Blender 5.2 et inclut les bibliothèques de nœuds utilisées. [Ouvrir le fichier Blender](resources/moulin.blend)
2. Le diorama est exporté en GLB. Three.js charge les maillages et les animations du fichier, puis reprend le cadrage orthographique et l’éclairage de Blender. [Voir le fichier exporté](public/windmill.glb)
3. Le code web anime les ailes, les réactions au vent et la physique des bottes. Les effets sonores suivent les interactions. [Voir le code de la scène](src/windmill.js) · [Voir les sons](public/sfx/)

## Rendu et difficultés techniques

Le style associe des aplats de couleur, des contours noirs et des ombres tramées qui rappellent l’image imprimée et les anciennes consoles. Le shader GLSL utilise une matrice de Bayer 4 × 4 pour augmenter la densité de la trame à mesure que la lumière diminue. [Voir le shader](src/windmill/dither.js)

Le réglage de la trame a demandé plusieurs essais pour que ses motifs restent lisibles sur les petites surfaces du diorama. Pour la boucle du blé, les pistes du clip sont recalées dans Three.js afin d’éviter le petit arrêt dû au décalage entre la première image de Blender et le début du clip exporté.

Le rendu basse résolution participe à l’esthétique rétro et réduit le nombre de pixels calculés par image. Les matériaux web sont réutilisés pour les maillages associés au même matériau Blender, et le pas de temps des animations est plafonné au retour d’un onglet en arrière-plan.
