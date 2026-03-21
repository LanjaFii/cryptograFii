import * as readline from "readline";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(q: string): Promise<string> {
    return new Promise(res => rl.question(q, res));
}

function mod(n: number, m: number): number {
    return ((n % m) + m) % m;
}

function pad(text: string, width: number): string {
    return text + " ".repeat(width - text.length);
}

async function main() {

    let k = parseInt(await ask("Entrer k initial : "));
    const key = (await ask("Entrer la clé : ")).toUpperCase();
    const mode = (await ask("Chiffrer (c) ou Déchiffrer (d) ? ")).toLowerCase();
    const message = (await ask("Entrer le message : ")).toUpperCase();

    let rows: string[][] = [];
    let result = "";

    for (let i = 0; i < message.length; i++) {

        const char = message[i];

        // ❌ PAS UNE LETTRE → on copie, PAS de k++
        if (!/[A-Z]/.test(char)) {
            rows.push([
                (i+1)+"",
                char,
                "-", "-", "-", "-", "-", "-",
                k+"",
                char
            ]);
            result += char;
            continue; // 🔥 IMPORTANT : on skip sans toucher k
        }

        const currentK = k; // valeur affichée

        if (mode === "c") {

            const v1 = char.charCodeAt(0);
            const v2 = v1 - 65;
            const v3 = mod(currentK - 1, key.length);
            const keyChar = key[v3];
            const v4 = keyChar.charCodeAt(0);
            const v5 = v4 - 65;
            const v6 = mod(v2 + v5, 26);

            const resChar = String.fromCharCode(v6 + 65);

            rows.push([
                (i+1)+"",
                char,
                v1+"",
                v2+"",
                v3+"",
                v4+"",
                v5+"",
                v6+"",
                currentK+"",
                resChar
            ]);

            result += resChar;

        } else {

            const v1 = char.charCodeAt(0) - 65;
            const v2 = mod(currentK - 1, key.length);
            const keyChar = key[v2];
            const v3 = keyChar.charCodeAt(0) - 65;
            const v4 = mod(v1 - v3 + 26, 26);

            const resChar = String.fromCharCode(v4 + 65);

            rows.push([
                (i+1)+"",
                char,
                v1+"",
                v2+"",
                v3+"",
                v4+"",
                "-",
                "-",
                currentK+"",
                resChar
            ]);

            result += resChar;
        }

        k++; // ✅ uniquement ici (lettres seulement)
    }

    let headers;

    if (mode === "c") {
        headers = ["i", "msg", "v1", "v2", "v3", "v4", "v5", "v6", "k", "msg_chiffré"];
    } else {
        headers = ["i", "msg", "v1", "v2", "v3", "v4", "-", "-", "k", "msg_déchiffré"];
    }

    const colWidths = headers.map((h, i) =>
        Math.max(h.length, ...rows.map(r => r[i]?.length || 1))
    );

    function printRow(row: string[]) {
        const line = row
            .map((cell, i) => pad(cell || "-", colWidths[i]))
            .join(" | ");
        console.log("| " + line + " |");
    }

    console.log("\nTableau:\n");

    printRow(headers);

    const separator = colWidths.map(w => "-".repeat(w)).join("-|-");
    console.log("|-" + separator + "-|");

    rows.forEach(printRow);

    console.log("\nRésultat :", result);

    rl.close();
}

main();