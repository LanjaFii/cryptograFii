import * as readline from "readline";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(q: string): Promise<string> {
    return new Promise(res => rl.question(q, res));
}

// Génère les positions zigzag
function getZigZag(rails: number, len: number): number[] {

    let lignes: number[] = [];

    let ligne = 0;
    let direction = 1;

    for (let i = 0; i < len; i++) {

        lignes.push(ligne);

        if (ligne === 0) direction = 1;
        else if (ligne === rails - 1) direction = -1;

        ligne += direction;
    }

    return lignes;
}

// Déchiffrement Rail Fence
function decryptRailFence(cipher: string, rails: number): string {

    const len = cipher.length;

    const lignes = getZigZag(rails, len);

    // grille avec *
    let grille: string[][] = Array.from({ length: rails }, () =>
        Array(len).fill("")
    );

    for (let i = 0; i < len; i++) {
        grille[lignes[i]][i] = "*";
    }

    // remplir ligne par ligne
    let index = 0;
    for (let r = 0; r < rails; r++) {
        for (let c = 0; c < len; c++) {
            if (grille[r][c] === "*" && index < len) {
                grille[r][c] = cipher[index++];
            }
        }
    }

    // lire zigzag
    let result = "";
    for (let i = 0; i < len; i++) {
        result += grille[lignes[i]][i];
    }

    return result;
}

async function main() {

    const cipher = (await ask("Message chiffré : ")).toUpperCase();
    const len = cipher.length;

    console.log("\n=== Tentatives de déchiffrement ===\n");

    for (let rails = 2; rails < len; rails++) {

        const decrypted = decryptRailFence(cipher, rails);

        console.log(`Rails = ${rails} → ${decrypted}`);
    }

    rl.close();
}

main();