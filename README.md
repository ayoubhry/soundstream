<div align="center">

<img src="assets/icon.png" width="110" alt="Logo Soundstream" />

# Soundstream

**Lecteur de musique de bureau pour Windows — sans publicités, avec paroles synchronisées, import Spotify et mini-lecteur flottant.**

[⬇ Télécharger](../../releases/latest) · [Site du projet](#site-du-projet) · [Compiler depuis les sources](#compiler-depuis-les-sources)

</div>

## Fonctionnalités

- 🚫 **Sans publicités** — bloqueur intégré
- 🎤 **Paroles synchronisées** — ligne par ligne ou mot par mot
- 🟢 **Import Spotify** — connexion OAuth (PKCE) pour importer vos playlists
- 🪟 **Mini-lecteur flottant** et contrôles dans la barre des tâches Windows
- 👥 **Profils d'écoute** isolés sur un même PC
- 🎚️ **Égaliseur, visualiseur**, lecteur plein écran
- 🔗 **Liens de partage** `soundstream://` pour titres et playlists
- 🧩 **Plugins** : Discord Rich Presence, Last.fm, téléchargement, raccourcis, SponsorBlock…

## Installation

1. Téléchargez `Soundstream.exe` depuis la [dernière release](../../releases/latest).
2. Lancez-le par un double-clic : c'est une **version portable**, aucune installation nécessaire.
3. Si Windows SmartScreen s'affiche : **Informations complémentaires → Exécuter quand même** (l'exécutable n'est pas signé).

Configuration requise : Windows 10 ou 11, 64 bits.

## Compiler depuis les sources

Prérequis : [Node.js](https://nodejs.org) ≥ 22 et [pnpm](https://pnpm.io) ≥ 12.

```bash
pnpm install          # installe les dépendances
pnpm dev              # lance l'app en mode développement
pnpm build            # compile le code
pnpm electron-builder --win portable:x64 -p never   # crée pack/Soundstream.exe
```

Vérifications : `pnpm typecheck` et `pnpm lint`.

### Publication automatique

Le workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) compile l'exécutable et crée une release GitHub dès qu'un tag de version est poussé :

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Site du projet

Le dossier [`docs/`](docs/) contient le site GitHub Pages du projet. Il sert aussi de page d'atterrissage pour les liens de partage générés par l'application (`?type=track&id=…`), qui ouvrent ensuite Soundstream via `soundstream://`.

## Structure

| Dossier | Contenu |
| --- | --- |
| `src/app` | Interface principale (SolidJS) |
| `src/mini-player` | Mini-lecteur flottant |
| `src/services` | Profils, catalogue, Spotify, pont avec le moteur audio |
| `src/plugins` | Plugins (paroles, Discord, égaliseur…) |
| `docs` | Site GitHub Pages |
| `assets` | Icônes et ressources |

## Crédits & licence

Soundstream est basé sur le projet open source [Pear Desktop](https://github.com/pear-devs/pear-desktop) et ses contributeurs.
Distribué sous licence [MIT](license).

> Projet indépendant et non officiel, non affilié à Google, YouTube ou Spotify. Les marques citées appartiennent à leurs propriétaires respectifs.
