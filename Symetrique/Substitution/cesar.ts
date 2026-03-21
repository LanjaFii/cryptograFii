import * as readline from "readline";

function mod(n: number, m: number): number {
    return ((n % m) + m) % m;
}

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question: string): Promise<string> {
    return new Promise(resolve => rl.question(question, resolve));
}

function pad(text: string, width: number): string {
    return text + " ".repeat(width - text.length);
}

async function main() {

    const key = parseInt(await ask("Entrer la clé : "));
    const alphabetInput = await ask("Entrer l'alphabet : ");
    const alphabet = alphabetInput.toUpperCase().split("");
    const n = alphabet.length;

    const mode = (await ask("Chiffrer (c) ou Déchiffrer (d) ? ")).toLowerCase();
    const message = (await ask("Entrer le message : ")).toUpperCase();

    let rows: string[][] = [];
    let result = "";

    for (let i = 0; i < message.length; i++) {

        const symbol = message[i];
        const ai = alphabet.indexOf(symbol) + 1;

        if (ai === 0) {
            rows.push([
                (i+1).toString(),
                symbol,
                "-",
                "-",
                symbol
            ]);
            result += symbol;
            continue;
        }

        let bi;

        if (mode === "c") {
            bi = mod(ai + key, n);
        } else {
            bi = mod(ai - key, n);
        }

        if (bi === 0) bi = n;

        const newSymbol = alphabet[bi - 1];

        rows.push([
            (i+1).toString(),
            symbol,
            ai.toString(),
            bi.toString(),
            newSymbol
        ]);

        result += newSymbol;
    }

    const headers = ["i", "msg", "ai", "bi", "msg_resultat"];

    const colWidths = headers.map((h, i) =>
        Math.max(
            h.length,
            ...rows.map(r => r[i].length)
        )
    );

    function printRow(row: string[]) {
        const line = row
            .map((cell, i) => pad(cell, colWidths[i]))
            .join(" | ");
        console.log("| " + line + " |");
    }

    console.log("\nTableau:\n");

    printRow(headers);

    const separator = colWidths
        .map(w => "-".repeat(w))
        .join("-|-");

    console.log("|-" + separator + "-|");

    rows.forEach(printRow);

    console.log("\nRésultat :", result);

    rl.close();
}

main();