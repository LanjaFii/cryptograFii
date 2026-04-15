# 🔐 Ransomware Encrypter/Decrypter

Système de chiffrement symétrique pour fichiers `.txt` et `.docx` utilisant 6 algorithmes cryptographiques différents.

## 📋 Algorithmes disponibles

| # | Nom | Type | Clé | Description |
|---|-----|------|-----|-------------|
| 1 | **César** | Substitution | Nombre (1-25) | Décalage simple dans l'alphabet |
| 2 | **Vigenère** | Substitution | Texte | Substitution polyalphabétique |
| 3 | **Rail Fence** | Transposition | Nombre (≥2) | Pattern zigzag |
| 4 | **Permutation Colonnes** | Transposition | Texte | Réarrangement de colonnes |
| 5 | **RC4** | Flux | Texte | Stream cipher classique |
| 6 | **ChaCha20** | Flux | Hex (64 chars) | Stream cipher moderne sécurisé |

## 🚀 Utilisation

### 1️⃣ Préparer les fichiers

Créez des fichiers dans le dossier `./Folder/` :

```bash
cd Ransomware/Folder
echo "Mon secret" > data.txt
# Ou ajouter n'importe quel fichier (Word, PDF, images, etc.)
```

### 2️⃣ Chiffrer les fichiers

```bash
npx ts-node encrypt.ts
```

Le programme va :
- 📁 Lister les fichiers trouvés
- 🔓 Afficher les 6 algorithmes
- 📌 Demander votre clé cryptographique
- 🔐 Chiffrer les fichiers
- 🗑️ Supprimer les originaux
- 💾 Sauvegarder les métadonnées dans `.key`

**Résultat :**
```
Folder/
├── data.txt.encrypted       # Fichier chiffré

Keys/
└── data.txt.key             # Métadonnées (algorithme + clé)
```

### 3️⃣ Déchiffrer les fichiers

```bash
npx ts-node decrypt.ts
```

Le programme va :
- 📁 Lister les fichiers `.encrypted` dans Folder/
- 🔑 Lire automatiquement les métadonnées depuis Keys/
- 🔓 Déchiffrer avec l'algorithme et clé corrects
- 💾 Sauvegarder avec le nom d'origine (fichier.txt)

**Résultat :**
```
Folder/
├── data.txt.encrypted    → data.txt
                          (fichier restauré avec nom original)
```

## 📝 Exemple complet

### Chiffrement avec Vigenère

```bash
$ npx ts-node encrypt.ts

╔════════════════════════════════════╗
║  🔐 RANSOMWARE ENCRYPTER v1.0     ║
╚════════════════════════════════════╝

📁 Fichiers trouvés (2):
   1. secret.txt
   2. document.docx

🔓 Algorithmes disponibles:
   1. César (cesar) - Substitution simple (clé numérique)
   2. Vigenère (vigenere) - Substitution avec clé texte
   3. Rail Fence (railfence) - Transposition zigzag (clé numérique)
   4. Permutation Colonnes (permcolonnes) - Transposition par clé texte
   5. RC4 (rc4) - Flux stream cipher (clé texte)
   6. ChaCha20 (chacha20) - Flux stream cipher sécurisé (clé hex)

Choisir l'algorithme (1-6) : 2
✅ Algorithme sélectionné: Vigenère

📌 Clé (texte) : MYSTERE
🔐 Chiffrement en cours...

🔐 Chiffrement en cours...

✅ secret.txt
   → secret.txt.encrypted

✅ document.docx
   → document.docx.encrypted

Fichiers .key générés dans Ransomware/Keys/ ✅

╔════════════════════════════════════╗
║  🎯 CHIFFREMENT TERMINÉ !         ║
╚════════════════════════════════════╝
```

### Déchiffrement

```bash
$ npx ts-node decrypt.ts

╔════════════════════════════════════╗
║  🔓 RANSOMWARE DECRYPTER v1.0     ║
╚════════════════════════════════════╝

📁 Fichiers chiffrés trouvés (2):
   1. secret.txt (vigenere)
   2. document.docx (vigenere)

Déchiffrer tous les fichiers ? (o/n) : o
🔓 Déchiffrement en cours...

✅ secret.txt.encrypted
   → secret.txt
   🔑 Algorithme: vigenere
   📅 Chiffré le: 2026-04-15T14:30:00.000Z

✅ document.docx.encrypted
   → document.docx
   🔑 Algorithme: vigenere
   📅 Chiffré le: 2026-04-15T14:30:15.000Z

╔════════════════════════════════════╗
║  ✅ DÉCHIFFREMENT TERMINÉ !       ║
╚════════════════════════════════════╝
```

## 🔐 Sécurité

- **RC4** : Déprécié, ne pas utiliser pour production
- **ChaCha20** : ✅ Recommandé pour la sécurité réelle
- **Transposition/Substitution** : Éducatif uniquement

## 📂 Structure des fichiers

```
Ransomware/
├── crypto.ts              # Module 6 algorithmes
├── encrypt.ts             # Démarrage chiffrement
├── decrypt.ts             # Démarrage déchiffrement
├── README.md              # Ce fichier
├── Folder/
│   ├── data.txt.encrypted
│   ├── fichier2.pdf.encrypted
│   └── ...
└── Keys/
    ├── data.txt.key
    ├── fichier2.pdf.key
    └── ...
```

## 🔑 Fichier .key (métadonnées)

Stockés dans `Ransomware/Keys/`, exemple de contenu :
```json
{
  "algorithm": "vigenere",
  "key": "MYSTERE",
  "originalFile": "data.txt",
  "encryptedAt": "2026-04-15T14:30:00.000Z"
}
```

## ⚠️ Important

- Tous les types de fichiers sont supportés (.txt, .docx, .pdf, images, etc.) ✅
- Gardez vos clés secrètes et en sécurité !
- Les fichiers `.encrypted` ne peuvent pas être déchiffrés sans la bonne clé
- Les fichiers originaux sont supprimés après chiffrement
- Les fichiers `.key` sont stockés dans le dossier séparé `Keys/`
- Les fichiers déchiffrés sont restaurés avec leur nom d'origine
- Testez d'abord avec des fichiers non importants

## 🛠️ Pour compiler en TypeScript

```bash
npx tsc encrypt.ts
npx tsc decrypt.ts
node encrypt.js
node decrypt.js
```

---

**Auteur** : Système de cryptographie éducatif  
**Date** : Avril 2026
