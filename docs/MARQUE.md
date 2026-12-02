# Marque Lodiba

## Le nom

**Lodiba** est le nom retenu pour la plateforme : du **LO**cataire au **BA**illeur, en **DI**rect.
Il remplace le nom de travail « Klé » dans le site, le back-office et les messages de l'API.

### Vérifications faites (recherches web, octobre à décembre 2026)

- **Lodiba** : quelques homonymes, tous hors du secteur et hors de la zone OAPI. Il y a une
  société en Afrique du Sud (Lodiba Investments), un compte Instagram `@lodiba`, une chanson et
  un nom de famille. Aucune entreprise d'immobilier ou de location n'a été trouvée sous ce nom.
- **Klé**, écarté : Klé Immobilier est une agence immobilière à Abidjan, dans la même zone OAPI
  que le Cameroun, et une application italienne s'appelle aussi Klé.
- **Kaze**, écarté : il existe déjà des agences immobilières francophones de ce nom
  (Kaze Réunion Immobilier à La Réunion, Kazeo en Martinique). Il y a aussi l'éditeur de mangas
  Kazé et une startup de logiciels, Kaze.
- **Dirkaz** : aucun homonyme trouvé. Il est gardé en réserve.

### Avant le lancement

1. Réserver les noms de domaine `lodiba.com` et `lodiba.cm`. Leur disponibilité n'a pas pu être
   vérifiée depuis l'environnement de développement.
2. Ouvrir les comptes réseaux sociaux. `@lodiba` est déjà pris sur Instagram : prévoir une
   variante commune à tous les réseaux, par exemple `@lodiba.cm` ou `@lodibacm`.
3. Faire une recherche d'antériorité à l'OAPI, puis déposer la marque (nom et logo). Les classes
   visées sont la 36 (affaires immobilières), la 35 (mise en relation, publicité) et la 42
   (logiciel en ligne).

## Le logo : la Maison-Bulle

Une maison qui parle, pour le contact direct avec le bailleur. Elle est percée d'une serrure,
pour la sécurité. Le point du « i » est un rond or.

Fichiers vectoriels dans [`marque/logo/`](marque/logo/). Le texte y est converti en tracés : aucune
police n'est à installer.

| Fichier | Usage |
| --- | --- |
| `lodiba-horizontal.svg` | Logo principal, sur fond clair |
| `lodiba-horizontal-fond-sombre.svg` | Sur fond foncé ou vert |
| `lodiba-vertical.svg` | Symbole au-dessus du nom |
| `lodiba-icone-appli.svg` | Icône de l'appli, favicon, photo de profil |
| `lodiba-symbole.svg` | Le symbole seul |
| `lodiba-mono-noir.svg`, `lodiba-mono-blanc.svg` | Une seule couleur : tampon, gravure, impression économique |

Pour les régénérer (par exemple après un changement de couleur) :

```sh
pip install fonttools uharfbuzz
python3 docs/marque/generer_logo.py docs/marque/logo /chemin/vers/les/polices/inter
```

Le composant `apps/web/components/logo.tsx`, les favicons et `apps/web/lib/brand.ts` (aperçus de
partage) reprennent ces tracés. Il faut les mettre à jour après une régénération.

## Couleurs et typographie

| Nom | Code | Rôle |
| --- | --- | --- |
| Vert Lodiba | `#0B6E4F` | Couleur principale : confiance |
| Vert profond | `#08513A` | Variante foncée : survols, contrastes |
| Menthe | `#E3F1EA` | Fonds doux |
| Or soleil | `#F2A007` | Accent : point du i, serrure, prix |
| Papier | `#F7F5F0` | Fond des pages |
| Encre | `#15201B` | Textes |

Typographie du logo : Inter Display ExtraBold (licence SIL Open Font License).

## Ce qui n'a pas changé dans le code

Les identifiants techniques invisibles pour les utilisateurs gardent le préfixe `kle` : paquets
`@kle/*`, cookies du back-office, nom de la base de données, valeur `kle_contact` de l'API, modèle
WhatsApp `kle_otp`. Les renommer n'apporte rien aux utilisateurs et casserait les sessions et les
bases existantes. Pour le modèle WhatsApp, on peut choisir directement un nom `lodiba_otp` au moment
de le faire approuver par Meta (variable `WHATSAPP_OTP_TEMPLATE`).
