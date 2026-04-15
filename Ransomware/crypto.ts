// ═══════════════════════════════════════════════════════════════════════════
// 🔐 MODULE CRYPTOGRAPHIE - 6 ALGORITHMES
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// 1️⃣ CESAR - Substitution simple
// ═══════════════════════════════════════════════════════════════════════════

function mod(n: number, m: number): number {
    return ((n % m) + m) % m;
}

export function cesarEncrypt(message: string, key: number): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let result = "";
    for (let char of message.toUpperCase()) {
        const idx = alphabet.indexOf(char);
        if (idx !== -1) {
            result += alphabet[(idx + key) % alphabet.length];
        } else {
            result += char;
        }
    }
    return result;
}

export function cesarDecrypt(message: string, key: number): string {
    return cesarEncrypt(message, -key);
}

// ═══════════════════════════════════════════════════════════════════════════
// 2️⃣ VIGENERE - Substitution avec clé
// ═══════════════════════════════════════════════════════════════════════════

export function vigenereEncrypt(message: string, key: string): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const n = alphabet.length;
    message = message.toUpperCase();
    key = key.toUpperCase();
    let result = "";
    let k = 0;

    for (let i = 0; i < message.length; i++) {
        const char = message[i];
        if (!/[A-Z]/.test(char)) {
            result += char;
            continue;
        }

        const currentK = key.charCodeAt(k % key.length) - 65;
        const idx = alphabet.indexOf(char);
        result += alphabet[(idx + currentK) % n];
        k++;
    }
    return result;
}

export function vigenereDecrypt(message: string, key: string): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const n = alphabet.length;
    message = message.toUpperCase();
    key = key.toUpperCase();
    let result = "";
    let k = 0;

    for (let i = 0; i < message.length; i++) {
        const char = message[i];
        if (!/[A-Z]/.test(char)) {
            result += char;
            continue;
        }

        const currentK = key.charCodeAt(k % key.length) - 65;
        const idx = alphabet.indexOf(char);
        result += alphabet[mod(idx - currentK, n)];
        k++;
    }
    return result;
}

// ═══════════════════════════════════════════════════════════════════════════
// 3️⃣ RAILFENCE - Transposition zigzag
// ═══════════════════════════════════════════════════════════════════════════

export function railFenceEncrypt(message: string, rails: number): string {
    if (rails < 2) rails = 2;
    const len = message.length;
    const fence: string[][] = Array(rails)
        .fill(null)
        .map(() => []);

    let rail = 0;
    let direction = 1;

    for (let i = 0; i < len; i++) {
        fence[rail].push(message[i]);

        if (rail === 0) direction = 1;
        else if (rail === rails - 1) direction = -1;

        rail += direction;
    }

    return fence.flat().join("");
}

export function railFenceDecrypt(message: string, rails: number): string {
    if (rails < 2) rails = 2;
    const len = message.length;

    // Calculer le zigzag pattern
    const lignes: number[] = [];
    let rail = 0;
    let direction = 1;

    for (let i = 0; i < len; i++) {
        lignes.push(rail);
        if (rail === 0) direction = 1;
        else if (rail === rails - 1) direction = -1;
        rail += direction;
    }

    // Compter les caractères par rail
    const counts = Array(rails).fill(0);
    for (let line of lignes) counts[line]++;

    // Reconstruire la grille
    const fence: string[][] = Array(rails)
        .fill(null)
        .map((_, i) => message.slice(counts.slice(0, i).reduce((a, b) => a + b, 0), counts.slice(0, i + 1).reduce((a, b) => a + b, 0)).split(""));

    // Lire en zigzag
    let result = "";
    rail = 0;
    direction = 1;

    for (let i = 0; i < len; i++) {
        result += fence[rail].shift() || "";
        if (rail === 0) direction = 1;
        else if (rail === rails - 1) direction = -1;
        rail += direction;
    }

    return result;
}

// ═══════════════════════════════════════════════════════════════════════════
// 4️⃣ PERMCOLONNES - Transposition par permutation colonnes
// ═══════════════════════════════════════════════════════════════════════════

function getKeyOrder(key: string): number[] {
    const arr = key.split("").map((char, i) => ({ char, i }));
    arr.sort((a, b) => {
        if (a.char === b.char) return a.i - b.i;
        return a.char.localeCompare(b.char);
    });

    const order: number[] = Array(key.length);
    arr.forEach((el, index) => {
        order[el.i] = index + 1;
    });

    return order;
}

export function permColonnesEncrypt(message: string, key: string, fill: string = "X"): string {
    const n = key.length;
    const padding = (n - (message.length % n)) % n;
    message = message + fill.repeat(padding);

    const rows = message.length / n;
    let grid: string[][] = [];

    for (let i = 0; i < rows; i++) {
        grid.push(message.slice(i * n, (i + 1) * n).split(""));
    }

    const order = getKeyOrder(key);
    let result = "";

    for (let k = 1; k <= n; k++) {
        const colIndex = order.indexOf(k);
        for (let r = 0; r < rows; r++) {
            result += grid[r][colIndex];
        }
    }

    return result;
}

export function permColonnesDecrypt(cipher: string, key: string, fill: string = "X"): string {
    const n = key.length;
    const rows = cipher.length / n;
    const order = getKeyOrder(key);

    // Reconstruire la grille en colonnes
    const grid: string[][] = Array(rows)
        .fill(null)
        .map(() => Array(n));

    let pos = 0;
    for (let k = 1; k <= n; k++) {
        const colIndex = order.indexOf(k);
        for (let r = 0; r < rows; r++) {
            grid[r][colIndex] = cipher[pos++];
        }
    }

    let result = "";
    for (let r = 0; r < rows; r++) {
        result += grid[r].join("");
    }

    // Retirer le padding
    while (result.endsWith(fill)) {
        result = result.slice(0, -1);
    }

    return result;
}

// ═══════════════════════════════════════════════════════════════════════════
// 5️⃣ RC4 - Flux stream cipher
// ═══════════════════════════════════════════════════════════════════════════

function rc4Core(key: string, data: number[]): number[] {
    const keyBytes = key.split("").map(c => c.charCodeAt(0));
    const S: number[] = [];
    const K: number[] = [];

    for (let i = 0; i < 256; i++) {
        S[i] = i;
        K[i] = keyBytes[i % keyBytes.length];
    }

    let j = 0;
    for (let i = 0; i < 256; i++) {
        j = (j + S[i] + K[i]) % 256;
        [S[i], S[j]] = [S[j], S[i]];
    }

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

export function rc4Encrypt(message: string, key: string): string {
    const bytes = Array.from(Buffer.from(message, "binary"));
    const encrypted = rc4Core(key, bytes);
    return Buffer.from(encrypted).toString("hex");
}

export function rc4Decrypt(hexMessage: string, key: string): string {
    const bytes = Array.from(Buffer.from(hexMessage, "hex"));
    const decrypted = rc4Core(key, bytes);
    return Buffer.from(decrypted).toString("binary");
}

// ═══════════════════════════════════════════════════════════════════════════
// 6️⃣ CHACHA20 - Flux stream cipher sécurisé
// ═══════════════════════════════════════════════════════════════════════════

function rotl32(x: number, n: number): number {
    return ((x << n) | (x >>> (32 - n))) >>> 0;
}

function readUint32LE(buf: Uint8Array, offset: number): number {
    return (
        (buf[offset] |
            (buf[offset + 1] << 8) |
            (buf[offset + 2] << 16) |
            (buf[offset + 3] << 24)) >>> 0
    );
}

function writeUint32LE(buf: Uint8Array, offset: number, value: number): void {
    buf[offset] = value & 0xff;
    buf[offset + 1] = (value >>> 8) & 0xff;
    buf[offset + 2] = (value >>> 16) & 0xff;
    buf[offset + 3] = (value >>> 24) & 0xff;
}

function chacha20Bloc(etat: Uint32Array): Uint8Array {
    const w = new Uint32Array(etat);

    function qr(a: number, b: number, c: number, d: number): void {
        w[a] = (w[a] + w[b]) >>> 0;
        let x = w[d] ^ w[a];
        w[d] = rotl32(x, 16);
        w[c] = (w[c] + w[d]) >>> 0;
        x = w[b] ^ w[c];
        w[b] = rotl32(x, 12);
        w[a] = (w[a] + w[b]) >>> 0;
        x = w[d] ^ w[a];
        w[d] = rotl32(x, 8);
        w[c] = (w[c] + w[d]) >>> 0;
        x = w[b] ^ w[c];
        w[b] = rotl32(x, 7);
    }

    for (let i = 0; i < 10; i++) {
        qr(0, 4, 8, 12);
        qr(1, 5, 9, 13);
        qr(2, 6, 10, 14);
        qr(3, 7, 11, 15);
        qr(0, 5, 10, 15);
        qr(1, 6, 11, 12);
        qr(2, 7, 8, 13);
        qr(3, 4, 9, 14);
    }

    const resultat = new Uint32Array(16);
    for (let i = 0; i < 16; i++) {
        resultat[i] = (w[i] + etat[i]) >>> 0;
    }

    const flux = new Uint8Array(64);
    for (let i = 0; i < 16; i++) {
        writeUint32LE(flux, i * 4, resultat[i]);
    }
    return flux;
}

const CONSTANTE = new Uint32Array([0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]);

export function chacha20Encrypt(message: string, key: string, nonce: string = "0000000000000000"): string {
    // Normaliser la clé et le nonce
    let keyHex = key.padEnd(64, "0").slice(0, 64);
    let nonceHex = nonce.padEnd(32, "0").slice(0, 32);

    const keyBytes = Buffer.from(keyHex, "hex");
    const nonceBytes = Buffer.from(nonceHex, "hex");
    const msgBytes = Buffer.from(message, "utf8");

    const motsCle = new Uint32Array(8);
    for (let i = 0; i < 8; i++) motsCle[i] = readUint32LE(keyBytes as any, i * 4);

    const motsNonce = new Uint32Array(3);
    for (let i = 0; i < 3; i++) motsNonce[i] = readUint32LE(nonceBytes as any, i * 4);

    const longueurMsg = msgBytes.length;
    const msgChiffre = new Uint8Array(longueurMsg);

    const nbBlocs = Math.floor((longueurMsg - 1) / 64) + 1;

    for (let compteurBloc = 0; compteurBloc < nbBlocs; compteurBloc++) {
        const etat = new Uint32Array([
            CONSTANTE[0], CONSTANTE[1], CONSTANTE[2], CONSTANTE[3],
            motsCle[0], motsCle[1], motsCle[2], motsCle[3],
            motsCle[4], motsCle[5], motsCle[6], motsCle[7],
            compteurBloc,
            motsNonce[0], motsNonce[1], motsNonce[2],
        ]);

        const flux = chacha20Bloc(etat);
        const debut = compteurBloc * 64;
        const finBloc = Math.min(debut + 64, longueurMsg);

        for (let j = debut; j < finBloc; j++) {
            msgChiffre[j] = msgBytes[j] ^ flux[j - debut];
        }
    }

    return Buffer.from(msgChiffre).toString("hex");
}

export function chacha20Decrypt(hexMessage: string, key: string, nonce: string = "0000000000000000"): string {
    // ChaCha20 est symétrique pour le déchiffrement
    const msgChiffre = Buffer.from(hexMessage, "hex");
    let keyHex = key.padEnd(64, "0").slice(0, 64);
    let nonceHex = nonce.padEnd(32, "0").slice(0, 32);

    const keyBytes = Buffer.from(keyHex, "hex");
    const nonceBytes = Buffer.from(nonceHex, "hex");

    const motsCle = new Uint32Array(8);
    for (let i = 0; i < 8; i++) motsCle[i] = readUint32LE(keyBytes as any, i * 4);

    const motsNonce = new Uint32Array(3);
    for (let i = 0; i < 3; i++) motsNonce[i] = readUint32LE(nonceBytes as any, i * 4);

    const longueurMsg = msgChiffre.length;
    const msgClair = new Uint8Array(longueurMsg);

    const nbBlocs = Math.floor((longueurMsg - 1) / 64) + 1;

    for (let compteurBloc = 0; compteurBloc < nbBlocs; compteurBloc++) {
        const etat = new Uint32Array([
            CONSTANTE[0], CONSTANTE[1], CONSTANTE[2], CONSTANTE[3],
            motsCle[0], motsCle[1], motsCle[2], motsCle[3],
            motsCle[4], motsCle[5], motsCle[6], motsCle[7],
            compteurBloc,
            motsNonce[0], motsNonce[1], motsNonce[2],
        ]);

        const flux = chacha20Bloc(etat);
        const debut = compteurBloc * 64;
        const finBloc = Math.min(debut + 64, longueurMsg);

        for (let j = debut; j < finBloc; j++) {
            msgClair[j] = msgChiffre[j] ^ flux[j - debut];
        }
    }

    return Buffer.from(msgClair).toString("utf8");
}

// ═══════════════════════════════════════════════════════════════════════════
// 🎯 EXPORT TYPE POUR LES ALGORITHMES
// ═══════════════════════════════════════════════════════════════════════════

export type Algorithm = "cesar" | "vigenere" | "railfence" | "permcolonnes" | "rc4" | "chacha20";

export const algorithms: Record<Algorithm, { name: string; description: string }> = {
    cesar: { name: "César", description: "Substitution simple (clé numérique)" },
    vigenere: { name: "Vigenère", description: "Substitution avec clé texte" },
    railfence: { name: "Rail Fence", description: "Transposition zigzag (clé numérique)" },
    permcolonnes: { name: "Permutation Colonnes", description: "Transposition par clé texte" },
    rc4: { name: "RC4", description: "Flux stream cipher (clé texte)" },
    chacha20: { name: "ChaCha20", description: "Flux stream cipher sécurisé (clé hex)" },
};
