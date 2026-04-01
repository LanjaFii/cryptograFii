import * as readline from "readline";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(q: string): Promise<string> {
    return new Promise(res => rl.question(q, res));
}

// =========================
// 🔹 RC4 CORE
// =========================

function rc4(key: string, data: number[]): number[] {

    const keyBytes = key.split("").map(c => c.charCodeAt(0));

    const S: number[] = [];
    const K: number[] = [];

    // KSA
    for (let i = 0; i < 256; i++) {
        S[i] = i;
        K[i] = keyBytes[i % keyBytes.length];
    }

    let j = 0;
    for (let i = 0; i < 256; i++) {
        j = (j + S[i] + K[i]) % 256;
        [S[i], S[j]] = [S[j], S[i]];
    }

    // PRGA
    let i = 0;
    j = 0;

    const result: number[] = [];

    for (let k = 0; k < data.length; k++) {

        i = (i + 1) % 256;
        j = (j + S[i]) % 256;

        [S[i], S[j]] = [S[j], S[i]];

        const t = (S[i] + S[j]) % 256;
        const keyStream = S[t];

        result.push(data[k] ^ keyStream);
    }

    return result;
}

// =========================
// 🔹 CONVERSIONS
// =========================

function stringToBytes(str: string): number[] {
    return str.split("").map(c => c.charCodeAt(0));
}

function bytesToString(bytes: number[]): string {
    return bytes.map(b => String.fromCharCode(b)).join("");
}

function toHex(bytes: number[]): string {
    return bytes.map(b => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): number[] {
    const clean = hex.replace(/\s+/g, "");
    const bytes: number[] = [];

    for (let i = 0; i < clean.length; i += 2) {
        bytes.push(parseInt(clean.substr(i, 2), 16));
    }

    return bytes;
}

function toBase64(bytes: number[]): string {
    return Buffer.from(bytes).toString("base64");
}

function fromBase64(b64: string): number[] {
    return Array.from(Buffer.from(b64, "base64"));
}

// =========================
// 🚀 MAIN
// =========================

async function main() {

    const key = await ask("Clé : ");
    let mode = (await ask("Chiffrer (c) ou Déchiffrer (d) ? ")).toLowerCase();

    while (mode != "c" && mode != "d"){
        mode = (await ask("Invalide, Chiffrer (c) ou Déchiffrer (d) ? ")).toLowerCase();
    }
    // =====================
    // 🔐 CHIFFREMENT
    // =====================
    if (mode === "c") {

        const message = await ask("Message : ");
        const data = stringToBytes(message);

        const encrypted = rc4(key, data);

        const ascii = bytesToString(encrypted);
        const hex = toHex(encrypted);
        const b64 = toBase64(encrypted);

        console.log('\nASCII (brut) : "' + ascii + '"');
        console.log('HEX          : "' + hex + '"');
        console.log('Base64       : "' + b64 + '"');
    }

    // =====================
    // 🔓 DÉCHIFFREMENT
    // =====================
    else {

        let format = (await ask("Format (hex/base64) : ")).toLowerCase();
        while (format != "hex" && format != "base64"){
            format = (await ask("Format invalide, choisissez entre (hex/base64) : ")).toLowerCase();
        }
        const input = await ask("Message : ");

        let data: number[];

        if (format === "hex") {
            data = fromHex(input);
        } else if (format === "base64") {
            data = fromBase64(input);
        } else {
            console.log("Format invalide !");
            rl.close();
            return;
        }

        const decrypted = rc4(key, data);
        const text = bytesToString(decrypted);

        console.log('\nMessage déchiffré : "' + text + '"');
    }

    rl.close();
}

main();