# Mettre la démo FOOD TRUCK (Le 100) en ligne — lien fixe, gratuit

Même principe que la démo Léon, mais **c'est un 2ᵉ service séparé** (nouveau repo + nouveau
service Render). Ton lien Léon n'est pas touché. ~15 min, tout au clic.

## Étape 1 — Le code sur GitHub
1. **github.com** → **＋ New repository** → nom : `foodtruck-le100` → **Public** → **Create**.
2. **Add file → Upload files**.
3. Ouvre le dossier **`foodtruck-cloud`** → **Ctrl+A** → glisse tout dans GitHub
   (le **contenu** du dossier, pas le dossier). → **Commit changes**.

## Étape 2 — Déployer sur Render
4. **render.com** → **＋ New → Web Service**.
5. **Build and deploy from a Git repository** → choisis **`foodtruck-le100`** → **Connect**.
6. Render détecte Node (`npm install` · `node server.js`). **Instance Type : Free**.
7. **Deploy Web Service** → 2-4 min → ton lien : `https://foodtruck-le100-xxxx.onrender.com`

## Les 3 interfaces (un lien chacune)
- 🗺️ **Carte des food trucks** : `https://ton-lien.onrender.com/`
- 🍔 **Menu Le 100 (comme un QR de camion)** : `https://ton-lien.onrender.com/le100`
- 🚚 **Écran camion** : `https://ton-lien.onrender.com/cuisine`
- 🔳 **Les 3 QR codes** : `https://ton-lien.onrender.com/qr.html`

## Bon à savoir
- Lien **permanent**, PC pas nécessaire.
- Offre gratuite : se met en veille après ~15 min sans visite (réveil ~50 s) → ouvre le
  lien 1 min avant de le montrer.
- Commandes en mémoire (repartent à zéro au redémarrage ; une commande d'exemple est
  toujours présente pour que l'écran camion ne soit jamais vide).

Bloqué ? Envoie une capture, je te débloque.
