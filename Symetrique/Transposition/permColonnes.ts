import * as readline from "readline";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(q: string): Promise<string> {
    return new Promise(res => rl.question(q, res));
}

// 🔥 ordre de tri
function getKeyOrder(key: string): number[] {
    const arr = key.split("").map((char, i) => ({ char, i }));

    arr.sort((a, b) => {
        if (a.char === b.char) return a.i - b.i;
        return a.char.localeCompare(b.char);
    });

    const order: number[] = Array(key.length);

    arr.forEach((el, index) => {
        order[el.i] = index + 1; // pour affichage 1..n
    });

    return order;
}

// 🔥 inverse
function invertPermutation(order: number[]): number[] {
    const inv = Array(order.length);
    for (let i = 0; i < order.length; i++) {
        inv[order[i] - 1] = i + 1;
    }
    return inv;
}

// 🔐 CHIFFREMENT
function encrypt(message: string, key: string, fill: string) {

    const n = key.length;

    if (fill.length !== 1) {
        throw new Error("Remplissage invalide");
    }

    if (message.includes(fill)) {
        throw new Error("Le message contient le caractère de remplissage !");
    }

    const padding = (n - (message.length % n)) % n;
    message += fill.repeat(padding);

    const rows = message.length / n;

    let grid: string[][] = [];

    for (let i = 0; i < rows; i++) {
        grid.push(message.slice(i * n, (i + 1) * n).split(""));
    }

    const order = getKeyOrder(key);

    console.log("\nClé :", key);
    console.log("Ordre :", order.join(" "));

    console.log("\nGrille initiale:");
    grid.forEach(r => console.log(r.join(" ")));

    let result = "";

    console.log("\nLecture colonnes (ordre trié):");

    for (let k = 1; k <= n; k++) {

        const colIndex = order.indexOf(k);

        console.log(`Colonne ${colIndex + 1} → ordre ${k}`);

        for (let r = 0; r < rows; r++) {
            result += grid[r][colIndex];
        }
    }

    return result;
}

// 🔓 DECHIFFREMENT
function decrypt(cipher: string, key: string, fill: string) {

    const n = key.length;

    if (cipher.length % n !== 0) {
        throw new Error("Message invalide");
    }

    const rows = cipher.length / n;

    const order = getKeyOrder(key);
    const inv = invertPermutation(order);

    console.log("\nClé :", key);
    console.log("Ordre :", order.join(" "));
    console.log("Inverse :", inv.join(" "));

    let grid: string[][] = Array.from({ length: rows }, () =>
        Array(n).fill("")
    );

    let index = 0;

    console.log("\nRemplissage colonnes:");

    for (let k = 1; k <= n; k++) {

        const col = order.indexOf(k);

        console.log(`Colonne ${col + 1} ← ordre ${k}`);

        for (let r = 0; r < rows; r++) {
            grid[r][col] = cipher[index++];
        }
    }

    console.log("\nGrille reconstruite:");
    grid.forEach(r => console.log(r.join(" ")));

    let result = "";

    for (let r = 0; r < rows; r++) {
        result += grid[r].join("");
    }

    // 🔥 SUPPRESSION DU PADDING
    while (result.endsWith(fill)) {
        result = result.slice(0, -1);
    }

    return result;
}

async function main() {

    const key = (await ask("Clé : ")).toUpperCase();
    const fill = (await ask("Caractère de remplissage : ")).toUpperCase();
    const mode = (await ask("Chiffrer (c) ou Déchiffrer (d) ? ")).toLowerCase();
    const message = (await ask("Message : ")).toUpperCase();

    try {

        if (mode === "c") {
            const res = encrypt(message, key, fill);
            console.log("\nMessage chiffré :", res);
        } else {
            const res = decrypt(message, key, fill);
            console.log("\nMessage déchiffré :", res);
        }

    } catch (e: any) {
        console.log("❌ Erreur :", e.message);
    }

    rl.close();
}

main();