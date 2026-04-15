import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import {
    Algorithm,
    cesarDecrypt,
    vigenereDecrypt,
    railFenceDecrypt,
    permColonnesDecrypt,
    rc4Decrypt,
    chacha20Decrypt,
} from "./crypto";

// ═══════════════════════════════════════════════════════════════════════════
// 🔓 RANSOMWARE DECRYPTER
// ═══════════════════════════════════════════════════════════════════════════

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

function ask(question: string): Promise<string> {
    return new Promise((resolve) => rl.question(question, resolve));
}

const FOLDER_PATH = path.join(__dirname, "Folder");
const KEYS_PATH = path.join(__dirname, "Keys");

async function main() {
    console.log("╔════════════════════════════════════╗");
    console.log("║  🔓 RANSOMWARE DECRYPTER v1.0     ║");
    console.log("╚════════════════════════════════════╝\n");

    // 1️⃣ Vérifier que les dossiers existent
    if (!fs.existsSync(FOLDER_PATH)) {
        console.error("❌ Dossier './Folder/' non trouvé !");
        process.exit(1);
    }

    if (!fs.existsSync(KEYS_PATH)) {
        console.error("❌ Dossier './Keys/' non trouvé !");
        process.exit(1);
    }

    // 2️⃣ Lister les fichiers .encrypted dans Folder/
    const files = fs
        .readdirSync(FOLDER_PATH)
        .filter((file) => file.endsWith(".encrypted"));

    if (files.length === 0) {
        console.log("⚠️  Aucun fichier .encrypted trouvé dans ./Folder/");
        console.log("💡 Utilisez d'abord encrypt.ts pour chiffrer des fichiers.\n");
        process.exit(0);
    }

    console.log(`📁 Fichiers chiffrés trouvés (${files.length}):`);
    files.forEach((f, i) => {
        const keyFile = f.replace(".encrypted", ".key");
        const keyPath = path.join(KEYS_PATH, keyFile);
        if (fs.existsSync(keyPath)) {
            const metadata = JSON.parse(
                fs.readFileSync(keyPath, "utf8")
            );
            console.log(`   ${i + 1}. ${f.replace(".encrypted", "")} (${metadata.algorithm})`);
        } else {
            console.log(`   ${i + 1}. ${f} (⚠️  pas de .key dans Keys/)`);
        }
    });
    console.log();

    // 3️⃣ Choisir les fichiers à déchiffrer
    const choice = await ask("Déchiffrer tous les fichiers ? (o/n) : ");
    let filesToDecrypt = files;

    if (choice.toLowerCase() === "n") {
        const fileChoice = await ask("Numéro du fichier à déchiffrer (1-" + files.length + ") : ");
        const idx = parseInt(fileChoice) - 1;

        if (idx < 0 || idx >= files.length) {
            console.error("❌ Choix invalide !");
            process.exit(1);
        }

        filesToDecrypt = [files[idx]];
    }

    console.log();

    // 4️⃣ Déchiffrer les fichiers
    console.log("🔓 Déchiffrement en cours...\n");

    for (const file of filesToDecrypt) {
        const filePath = path.join(FOLDER_PATH, file);
        const keyFile = file.replace(".encrypted", ".key");
        const keyPath = path.join(KEYS_PATH, keyFile);

        try {
            // Vérifier que le fichier .key existe dans Keys/
            if (!fs.existsSync(keyPath)) {
                console.error(`❌ ${file} - Fichier .key manquant dans Keys/ (${keyFile})`);
                continue;
            }

            // Lire les métadonnées depuis Keys/
            const metadata = JSON.parse(fs.readFileSync(keyPath, "utf8"));
            const algorithm = metadata.algorithm as Algorithm;
            const key = metadata.key;

            // Lire le fichier chiffré
            const encrypted = fs.readFileSync(filePath, "utf8");

            // Déchiffrer selon l'algorithme
            let decrypted = "";

            switch (algorithm) {
                case "cesar":
                    decrypted = cesarDecrypt(encrypted, parseInt(key));
                    break;

                case "vigenere":
                    decrypted = vigenereDecrypt(encrypted, key);
                    break;

                case "railfence":
                    decrypted = railFenceDecrypt(encrypted, parseInt(key));
                    break;

                case "permcolonnes":
                    decrypted = permColonnesDecrypt(encrypted, key, "X");
                    break;

                case "rc4":
                    decrypted = rc4Decrypt(encrypted, key);
                    break;

                case "chacha20":
                    decrypted = chacha20Decrypt(encrypted, key);
                    break;

                default:
                    console.error(`❌ Algorithme inconnu: ${algorithm}`);
                    continue;
            }

            // Sauvegarder le fichier déchiffré avec son nom d'origine
            const originalName = metadata.originalFile;
            const decryptedPath = path.join(FOLDER_PATH, originalName);

            fs.writeFileSync(decryptedPath, decrypted, "binary");

            // Supprimer les fichiers .encrypted et .key
            fs.unlinkSync(filePath);  // Supprimer fichier.txt.encrypted
            fs.unlinkSync(keyPath);   // Supprimer fichier.txt.key

            console.log(`✅ ${file}`);
            console.log(`   → ${originalName}`);
            console.log(`   🔑 Algorithme: ${algorithm}`);
            console.log(`   📅 Chiffré le: ${metadata.encryptedAt}\n`);
        } catch (error) {
            console.error(`❌ Erreur lors du déchiffrement de ${file}:`, error);
        }
    }

    console.log("╔════════════════════════════════════╗");
    console.log("║  ✅ DÉCHIFFREMENT TERMINÉ !       ║");
    console.log("╚════════════════════════════════════╝\n");

    rl.close();
}

main().catch(console.error);
