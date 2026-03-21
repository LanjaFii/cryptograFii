import * as readline from "readline";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(q: string): Promise<string> {
    return new Promise(res => rl.question(q, res));
}

function pad(text: string, width: number): string {
    return text + " ".repeat(width - text.length);
}

async function main() {

    const rails = parseInt(await ask("Nombre de rails : "));
    const mode = (await ask("Chiffrer (c) ou Déchiffrer (d) ? ")).toLowerCase();
    const message = (await ask("Message : ")).toUpperCase();

    const len = message.length;

    // 🔥 Calcul zigzag
    let lignes: number[] = [];
    let directions: number[] = [];

    let ligne = 0;
    let direction = 1;

    for (let i = 0; i < len; i++) {

        lignes.push(ligne);
        directions.push(direction);

        if (ligne === 0) direction = 1;
        else if (ligne === rails - 1) direction = -1;

        ligne += direction;
    }

    // 🔥 LARGEURS AUTOMATIQUES (alignement parfait)
    const headers = ["i", "direction", "ligne"];
    const rows = lignes.map((l, i) => [
        (i + 1).toString(),
        directions[i].toString(),
        (l + 1).toString()
    ]);

    const colWidths = headers.map((h, i) =>
        Math.max(h.length, ...rows.map(r => r[i].length))
    );

    function printRow(row: string[]) {
        const line = row
            .map((cell, i) => pad(cell, colWidths[i]))
            .join(" | ");
        console.log("| " + line + " |");
    }

    console.log("\nTableau:\n");

    printRow(headers);

    const separator = colWidths.map(w => "-".repeat(w)).join("-|-");
    console.log("|-" + separator + "-|");

    rows.forEach(printRow);

    // 🔥 GRILLE
    let grille: string[][] = Array.from({ length: rails }, () =>
        Array(len).fill("0")
    );

    if (mode === "c") {

        // marquer zigzag avec 1
        for (let i = 0; i < len; i++) {
            grille[lignes[i]][i] = "1";
        }

    } else {

        // marquer zigzag avec *
        for (let i = 0; i < len; i++) {
            grille[lignes[i]][i] = "*";
        }

        // remplir avec message
        let index = 0;
        for (let r = 0; r < rails; r++) {
            for (let c = 0; c < len; c++) {
                if (grille[r][c] === "*" && index < len) {
                    grille[r][c] = message[index++];
                }
            }
        }
    }

    // 🔥 AFFICHAGE GRILLE
    console.log("\nGrille:\n");

    for (let r = 0; r < rails; r++) {
        console.log(grille[r].join(" "));
    }

    let result = "";

    if (mode === "c") {

        // lire zigzag avec message réel
        let vraieGrille: string[][] = Array.from({ length: rails }, () =>
            Array(len).fill("")
        );

        for (let i = 0; i < len; i++) {
            vraieGrille[lignes[i]][i] = message[i];
        }

        for (let r = 0; r < rails; r++) {
            for (let c = 0; c < len; c++) {
                if (vraieGrille[r][c]) {
                    result += vraieGrille[r][c];
                }
            }
        }

    } else {

        // lire zigzag
        for (let i = 0; i < len; i++) {
            result += grille[lignes[i]][i];
        }
    }

    console.log("\nRésultat :", result);

    rl.close();
}

main();