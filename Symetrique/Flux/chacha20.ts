import * as readline from "readline";

// ─── Utilitaires ──────────────────────────────────────────────────────────────

function strToBytes(s: string): Uint8Array {
  return Uint8Array.from(Buffer.from(s, "latin1"));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  hex = hex.replace(/\s+/g, "");
  if (hex.length % 2 !== 0) throw new Error("Hex invalide (longueur impaire)");
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes;
}

// Rotation circulaire gauche 32 bits
function rotl32(x: number, n: number): number {
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

// Lire 4 octets little-endian → uint32
function readUint32LE(buf: Uint8Array, offset: number): number {
  return (
    (buf[offset] |
      (buf[offset + 1] << 8) |
      (buf[offset + 2] << 16) |
      (buf[offset + 3] << 24)) >>> 0
  );
}

// Écrire uint32 little-endian dans un buffer
function writeUint32LE(buf: Uint8Array, offset: number, value: number): void {
  buf[offset]     =  value        & 0xff;
  buf[offset + 1] = (value >>> 8)  & 0xff;
  buf[offset + 2] = (value >>> 16) & 0xff;
  buf[offset + 3] = (value >>> 24) & 0xff;
}

// ─── ChaCha20 — fidèle à l'algo du PDF ───────────────────────────────────────
//
// État initial (16 mots uint32) :
//   [ constante(4), mots_cle(8), compteur(1), mots_nonce(3) ]
//
// 10 double-rounds :
//   - Column round  : indices PDF 1-based [1,5,9,13] [2,6,10,14] [3,7,11,15] [4,8,12,16]
//   - Diagonal round: indices PDF 1-based [1,6,11,16] [2,7,12,13] [3,8,9,14]  [4,5,10,15]
//
// Quarter-round(a,b,c,d) :
//   a += b; d ^= a; d = rotl(d,16)
//   c += d; b ^= c; b = rotl(b,12)
//   a += b; d ^= a; d = rotl(d,8)
//   c += d; b ^= c; b = rotl(b,7)

function chacha20Bloc(etat: Uint32Array): Uint8Array {
  // Copie de travail (etat_travail)
  const w = new Uint32Array(etat);

  function qr(a: number, b: number, c: number, d: number): void {
    w[a] = (w[a] + w[b]) >>> 0;  let x = w[d] ^ w[a]; w[d] = rotl32(x, 16);
    w[c] = (w[c] + w[d]) >>> 0;      x = w[b] ^ w[c]; w[b] = rotl32(x, 12);
    w[a] = (w[a] + w[b]) >>> 0;      x = w[d] ^ w[a]; w[d] = rotl32(x,  8);
    w[c] = (w[c] + w[d]) >>> 0;      x = w[b] ^ w[c]; w[b] = rotl32(x,  7);
  }

  // for i = 1:10 (PDF)
  for (let i = 0; i < 10; i++) {
    // Column round — PDF 1-based: [1,5,9,13][2,6,10,14][3,7,11,15][4,8,12,16]
    // → 0-based :                 [0,4,8,12][1,5, 9,13][2,6,10,14][3,7,11,15]
    qr(0, 4,  8, 12);
    qr(1, 5,  9, 13);
    qr(2, 6, 10, 14);
    qr(3, 7, 11, 15);

    // Diagonal round — PDF 1-based: [1,6,11,16][2,7,12,13][3,8,9,14][4,5,10,15]
    // → 0-based :                   [0,5,10,15][1,6,11,12][2,7,8,13][3,4, 9,14]
    qr(0, 5, 10, 15);
    qr(1, 6, 11, 12);
    qr(2, 7,  8, 13);
    qr(3, 4,  9, 14);
  }

  // somme = etat_travail + etat  (mod 2^32)  — PDF: somme = uint64(etat_travail) + uint64(etat)
  const resultat = new Uint32Array(16);
  for (let i = 0; i < 16; i++) {
    resultat[i] = (w[i] + etat[i]) >>> 0;
  }

  // flux = typecast(uint32(resultat), 'uint8')
  const flux = new Uint8Array(64);
  for (let i = 0; i < 16; i++) {
    writeUint32LE(flux, i * 4, resultat[i]);
  }
  return flux;
}

// Constantes "expand 32-byte k"
const CONSTANTE = new Uint32Array([0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]);

function chacha20Chiffrement(
  cle: Uint8Array,       // 32 octets
  nonce: Uint8Array,     // 12 octets
  msgClair: Uint8Array
): Uint8Array {
  // mots_cle = uint32(typecast(cle, 'uint32'))
  const motsCle = new Uint32Array(8);
  for (let i = 0; i < 8; i++) motsCle[i] = readUint32LE(cle, i * 4);

  // mots_nonce = uint32(typecast(nonce, 'uint32'))
  const motsNonce = new Uint32Array(3);
  for (let i = 0; i < 3; i++) motsNonce[i] = readUint32LE(nonce, i * 4);

  const longueurMsg = msgClair.length;
  const msgChiffre  = new Uint8Array(longueurMsg);

  // for compteur_bloc = 0 : floor((longueur_msg - 1) / 64)
  const nbBlocs = Math.floor((longueurMsg - 1) / 64) + 1;

  for (let compteurBloc = 0; compteurBloc < nbBlocs; compteurBloc++) {
    const compteur = compteurBloc >>> 0;

    // etat = [constante, mots_cle, compteur, mots_nonce]
    const etat = new Uint32Array([
      CONSTANTE[0], CONSTANTE[1], CONSTANTE[2], CONSTANTE[3],
      motsCle[0],   motsCle[1],   motsCle[2],   motsCle[3],
      motsCle[4],   motsCle[5],   motsCle[6],   motsCle[7],
      compteur,
      motsNonce[0], motsNonce[1], motsNonce[2],
    ]);

    const flux = chacha20Bloc(etat);

    // debut = compteur_bloc * 64 + 1 (1-based PDF) → 0-based
    const debut   = compteurBloc * 64;
    const finBloc = Math.min(debut + 64, longueurMsg);

    // msg_chiffre(debut:fin_bloc) = bitxor(bloc_message, bloc_flux)
    for (let j = debut; j < finBloc; j++) {
      msgChiffre[j] = msgClair[j] ^ flux[j - debut];
    }
  }

  return msgChiffre;
}

// Déchiffrement = même fonction (XOR symétrique)
function chacha20Dechiffrement(
  cle: Uint8Array,
  nonce: Uint8Array,
  msgChiffre: Uint8Array
): Uint8Array {
  return chacha20Chiffrement(cle, nonce, msgChiffre);
}

// ─── Préparation des entrées ──────────────────────────────────────────────────
// Tronque ou padde (avec 0x00) pour atteindre la taille exacte

function preparerCle(input: string): { bytes: Uint8Array; avertissement: string } {
  const raw = strToBytes(input);
  const out = new Uint8Array(32);
  out.set(raw.slice(0, 32));
  const avertissement =
    raw.length < 32 ? `⚠️  Clé trop courte (${raw.length}/32 octets) — complétée avec des zéros.`
    : raw.length > 32 ? `⚠️  Clé trop longue (${raw.length} octets) — tronquée à 32 octets.`
    : "";
  return { bytes: out, avertissement };
}

function preparerNonce(input: string): { bytes: Uint8Array; avertissement: string } {
  const raw = strToBytes(input);
  const out = new Uint8Array(12);
  out.set(raw.slice(0, 12));
  const avertissement =
    raw.length < 12 ? `⚠️  Nonce trop court (${raw.length}/12 octets) — complété avec des zéros.`
    : raw.length > 12 ? `⚠️  Nonce trop long (${raw.length} octets) — tronqué à 12 octets.`
    : "";
  return { bytes: out, avertissement };
}

// ─── Interface terminal ───────────────────────────────────────────────────────

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
function ask(q: string): Promise<string> {
  return new Promise(resolve => rl.question(q, a => resolve(a)));
}
function sep(c = "─", n = 62): string { return c.repeat(n); }

async function main() {
  console.log();
  console.log(sep("═"));
  console.log("  🔐  ChaCha20 — Chiffrement / Déchiffrement");
  console.log(sep("═"));
  console.log();
  console.log("  [1] Chiffrer   [2] Déchiffrer");
  console.log();
  const choix = (await ask("  Votre choix (1/2) : ")).trim();
  const modeChiffre = choix !== "2";
  console.log();

  // ── Clé ───────────────────────────────────────────────────────────────────
  console.log(sep());
  console.log("  CLÉ  (chaîne de caractères — 32 octets)");
  console.log("  Exemple : AZERTYUIOPQSDFGHJKLMWXCVBN123456");
  const cleStr = await ask("  Clé : ");
  const { bytes: cle, avertissement: avertCle } = preparerCle(cleStr);
  if (avertCle) console.log("  " + avertCle);

  // ── Nonce ─────────────────────────────────────────────────────────────────
  console.log();
  console.log(sep());
  console.log("  NONCE  (chaîne de caractères — 12 octets)");
  console.log("  Exemple : NbVcXwMlKjHg");
  const nonceStr = await ask("  Nonce : ");
  const { bytes: nonce, avertissement: avertNonce } = preparerNonce(nonceStr);
  if (avertNonce) console.log("  " + avertNonce);

  // ── Message ───────────────────────────────────────────────────────────────
  console.log();
  console.log(sep());
  let msgBytes: Uint8Array;

  if (modeChiffre) {
    console.log("  MESSAGE CLAIR (chaîne de caractères)");
    const msgStr = await ask("  Message clair : ");
    msgBytes = strToBytes(msgStr);
  } else {
    console.log("  MESSAGE CHIFFRÉ (hex)");
    const msgHex = (await ask("  Message chiffré (hex) : ")).trim();
    try {
      msgBytes = hexToBytes(msgHex);
    } catch (e: any) {
      console.error(`\n  ❌  Hex invalide — ${e.message}\n`);
      rl.close(); process.exit(1);
    }
  }

  // ── Résultat ──────────────────────────────────────────────────────────────
  console.log();
  console.log(sep("═"));

  if (modeChiffre) {
    const msgChiffre = chacha20Chiffrement(cle, nonce, msgBytes!);
    console.log("  ✅  MESSAGE CHIFFRÉ");
    console.log();
    console.log("  Texte : " + Buffer.from(msgChiffre).toString("latin1"));
    console.log("  Hex   : " + bytesToHex(msgChiffre));
    } else {
    const msgClair = chacha20Dechiffrement(cle, nonce, msgBytes!);
    const texte = Buffer.from(msgClair).toString("utf8");
    console.log("  ✅  MESSAGE DÉCHIFFRÉ");
    console.log();
    console.log("  Texte : " + texte);
    console.log("  Hex   : " + bytesToHex(msgClair));
  }

  console.log(sep("═"));
  console.log();
  rl.close();
}

main().catch(err => {
  console.error("Erreur fatale :", err);
  rl.close();
  process.exit(1);
});