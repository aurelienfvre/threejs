# Le Moulin

**Diorama interactif low-poly · Blender et Three.js · ECV**

Fais tourner les ailes du moulin, observe le vent dans le blé et lance les bottes de foin.

[**Ouvrir la démo**](https://moulin-3d.vercel.app) · [Voir le fichier Blender](resources/moulin.blend)

![Vue en plongée du moulin, des arbres et du champ de blé dans la démo interactive](docs/moulin.webp)

## Explorer le diorama

| Action | Commande |
| --- | --- |
| Accélérer les ailes et faire réagir le blé et les arbres | Cliquer sur le moulin |
| Déplacer, poser ou lancer une botte de foin | Saisir la botte, la déplacer puis la relâcher |
| Tourner autour de la scène | Glisser avec le bouton gauche |
| Zoomer ou déplacer la vue | Molette ou glisser avec le bouton droit |
| Couper ou réactiver le son | Appuyer sur `M` |

Le son démarre après la première interaction. Rapier simule la chute et les collisions des bottes de foin.

## Choix du sujet et inspirations

Pour cet exercice de diorama low-poly, j’ai demandé à ChatGPT de me proposer des idées d’interactions. J’ai retenu le moulin parce que l’idée d’accélérer ses ailes et de voir le décor réagir me paraissait ni trop simple ni trop difficile à réaliser.

J’aime le rendu cartoon et le cel shading de jeux comme *Borderlands*, *Dragon Ball FighterZ* et *Dragon Ball Z: Kakarot*. J’avais envie de comprendre comment on obtient ce rendu et de l’essayer sur des modèles low-poly. J’ai découvert le dithering dans une vidéo YouTube. Le motif m’a plu et j’ai voulu voir ce que donnerait son mélange avec le cel shading.

## Modélisation et temps de travail

Dans Blender, j’ai commencé par les arbres, les rochers et les petits éléments du décor. J’ai ensuite modélisé séparément le toit, les fenêtres et les ailes du moulin avant de les assembler. Pour le sol, j’ai combiné des formes carrées et des cubes pour créer une bordure d’herbe en blocs, inspirée de *Minecraft*.

J’ai réalisé le projet pendant les heures de cours et j’y ai consacré environ une à deux heures supplémentaires sur mon temps personnel.

## De Blender au navigateur

1. **Modéliser.** La scène est organisée en collections, notamment pour le moulin, les arbres, le blé et les bottes de foin. Le fichier éditable a été vérifié avec Blender 5.2 et inclut les bibliothèques de nœuds utilisées.
2. **Exporter.** Three.js charge les maillages et les animations du GLB, puis reprend le cadrage orthographique et l’éclairage de Blender. [Voir le fichier exporté](public/windmill.glb)
3. **Animer.** Le code web anime les ailes, les réactions au vent et la physique des bottes. Les effets sonores suivent les interactions. [Voir le code de la scène](src/windmill.js) · [Voir les sons](public/sfx/)

## Rendu et difficultés techniques

Le style associe des aplats de couleur, des contours noirs et des ombres tramées qui rappellent l’image imprimée et les anciennes consoles. Le shader GLSL utilise une matrice de Bayer 4 × 4 pour augmenter la densité de la trame à mesure que la lumière diminue. [Voir le shader](src/windmill/dither.js)

Le réglage de la trame a demandé plusieurs essais pour que ses motifs restent lisibles sur les petites surfaces du diorama. Pour la boucle du blé, les pistes du clip sont recalées dans Three.js afin d’éviter le petit arrêt dû au décalage entre la première image de Blender et le début du clip exporté.

Le rendu basse résolution participe à l’esthétique rétro et réduit le nombre de pixels calculés par image. Les matériaux web sont réutilisés pour les maillages associés au même matériau Blender, et le pas de temps des animations est plafonné au retour d’un onglet en arrière-plan.

## Lancer le projet en local

Utiliser Node.js 22.12 ou plus récent.

```bash
npm ci
npm run dev
```

Ouvrir l’adresse affichée par Vite. `npm run build` génère la version de production dans `dist/`.
