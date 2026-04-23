/*
 * ============================================================
 *  DES BRUTE FORCE - Version finale ultra-optimisee
 *
 *  Compile Windows (MSYS2) :
 *    gcc -O3 -march=native -fopenmp -lm -o des_bf des_bf.c
 *  Compile Linux :
 *    gcc -O3 -march=native -fopenmp -lm -o des_bf des_bf.c
 *  Usage :
 *    des_bf.exe mots_fr.txt
 *
 * ============================================================
 *  OPTIMISATIONS CRITIQUES vs versions precedentes :
 *
 *  1. IP / IP_INV / EXP : tables de lookup uint64_t[8][256]
 *     Les boucles bit-par-bit (64 iterations chacune) sont
 *     remplacees par 8 acces tableau + 7 OR => speedup ~3-4x
 *     sur le goulot d etranglement principal.
 *
 *  2. SP tables : S-boxes + permutation P fusionnees (inchange,
 *     deja optimal)
 *
 *  3. Sous-cles generees avec ROT28 sur uint32_t + PC1/PC2
 *     en table lookup (inchange, optimal)
 *
 *  4. Dictionnaire UTF-8 : decodeur correct codepoint par
 *     codepoint, zero double comptage des accents
 *
 *  5. Bloom filter 4 MB (32 Mbits, k=3) : faux positifs
 *     < 0.003% avec 340k mots
 *
 *  6. Zero caractere non-ASCII dans les printf (compatible
 *     terminal Windows CMD/PowerShell)
 *
 *  7. Parcours COMPLET garanti : aucun arret anticipe.
 *     Score francais = classement uniquement, jamais exclusion.
 * ============================================================
 */

#define _POSIX_C_SOURCE 199309L

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <math.h>
#include <omp.h>

#ifdef _WIN32
  #include <windows.h>
  #define SLEEP_MS(ms) Sleep(ms)
#else
  #include <unistd.h>
  #include <pthread.h>
  #define SLEEP_MS(ms) usleep((ms)*1000)
#endif

/* ============================================================
   AFFICHAGE LATIN-1 AVEC ACCENTS CORRECTS
   Le plaintext est en Latin-1 (bytes 0x80-0xFF = accents).
   Sur Windows, PowerShell/CMD ignorent souvent SetConsoleOutputCP.
   Solution fiable : convertir Latin-1 -> wchar_t et ecrire
   avec WriteConsoleW() qui contourne completement le codepage.
   Sur Linux : convertir Latin-1 -> UTF-8 et ecrire sur stdout.
   ============================================================ */
static void print_latin1_utf8(const uint8_t *buf, int len) {
#ifdef _WIN32
    /* Convertir Latin-1 -> wchar_t (1 byte = 1 wchar car Latin-1
       est un sous-ensemble direct de Unicode BMP)               */
    HANDLE hout = GetStdHandle(STD_OUTPUT_HANDLE);
    /* Tenter WriteConsoleW (fonctionne dans CMD et PowerShell)  */
    wchar_t wbuf[1024];
    int wi = 0;
    for (int i = 0; i < len && wi < 1023; i++) {
        wbuf[wi++] = (wchar_t)(buf[i]); /* Latin-1 == Unicode direct */
    }
    DWORD written;
    if (!WriteConsoleW(hout, wbuf, (DWORD)wi, &written, NULL)) {
        /* Fallback si redirection vers fichier : ecrire en UTF-8 */
        for (int i = 0; i < len; i++) {
            uint8_t b = buf[i];
            if (b < 0x80) {
                putchar(b);
            } else {
                putchar(0xC0 | (b >> 6));
                putchar(0x80 | (b & 0x3F));
            }
        }
        fflush(stdout);
    }
#else
    /* Linux/Mac : terminal attend de l UTF-8, convertir Latin-1  */
    for (int i = 0; i < len; i++) {
        uint8_t b = buf[i];
        if (b < 0x80) {
            putchar(b);
        } else {
            putchar(0xC0 | (b >> 6));
            putchar(0x80 | (b & 0x3F));
        }
    }
    fflush(stdout);
#endif
}

/* ============================================================
   CONFIGURATION
   ============================================================ */

#define MIN_WORD_LEN   3
#define BLOOM_BITS     (32*1024*1024)   /* 4 MB = 32 Mbits              */
#define BLOOM_BYTES    (BLOOM_BITS/8)
#define BLOOM_MASK     (BLOOM_BITS-1)
#define MAX_CANDIDATS  256

/* Ciphertext du prof (272 hex chars = 136 bytes = 17 blocs DES)
   Pour tester avec votre propre message chiffre, remplacer ce hex.  */
static const char CIPHER_HEX[] =
    "6754D5A90E50F2D3982FAD461CD1969280BA29EFF98798027C2AFD67F40FC6C1"
    "3AEA2D7F18F0F1A74F19B2793D8353740CF6A3D17BA3208EABAC2EB98FE2B6CD"
    "32455C606F749403F44D915F742970329BB4969E1A30B1759AF69EFB7A97B955"
    "6A43D4DE4B17066C044A0ABEB0C60F1A757D2BFF0DB5427669FC16838932EC4"
    "9D90351750607B6BF";

/* ============================================================
   TABLES DES STANDARD
   ============================================================ */

static const uint8_t IP_TBL[64] = {
    58,50,42,34,26,18,10, 2, 60,52,44,36,28,20,12, 4,
    62,54,46,38,30,22,14, 6, 64,56,48,40,32,24,16, 8,
    57,49,41,33,25,17, 9, 1, 59,51,43,35,27,19,11, 3,
    61,53,45,37,29,21,13, 5, 63,55,47,39,31,23,15, 7
};
static const uint8_t IP_INV_TBL[64] = {
    40, 8,48,16,56,24,64,32, 39, 7,47,15,55,23,63,31,
    38, 6,46,14,54,22,62,30, 37, 5,45,13,53,21,61,29,
    36, 4,44,12,52,20,60,28, 35, 3,43,11,51,19,59,27,
    34, 2,42,10,50,18,58,26, 33, 1,41, 9,49,17,57,25
};
static const uint8_t PC1[56] = {
    57,49,41,33,25,17, 9,  1,58,50,42,34,26,18,
    10, 2,59,51,43,35,27, 19,11, 3,60,52,44,36,
    63,55,47,39,31,23,15,  7,62,54,46,38,30,22,
    14, 6,61,53,45,37,29, 21,13, 5,28,20,12, 4
};
static const uint8_t PC2[48] = {
    14,17,11,24, 1, 5, 3,28,15, 6,21,10,
    23,19,12, 4,26, 8,16, 7,27,20,13, 2,
    41,52,31,37,47,55,30,40,51,45,33,48,
    44,49,39,56,34,53,46,42,50,36,29,32
};
static const uint8_t EXP_TBL[48] = {
    32, 1, 2, 3, 4, 5,  4, 5, 6, 7, 8, 9,
     8, 9,10,11,12,13, 12,13,14,15,16,17,
    16,17,18,19,20,21, 20,21,22,23,24,25,
    24,25,26,27,28,29, 28,29,30,31,32, 1
};
static const uint8_t PERM[32] = {
    16, 7,20,21,29,12,28,17,  1,15,23,26, 5,18,31,10,
     2, 8,24,14,32,27, 3, 9, 19,13,30, 6,22,11, 4,25
};
static const uint8_t SHIFTS[16] = {1,1,2,2,2,2,2,2,1,2,2,2,2,2,2,1};
static const uint8_t SBOX[8][4][16] = {
    {{14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7},
     {0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8},
     {4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0},
     {15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13}},
    {{15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10},
     {3,13,4,7,15,2,8,14,12,0,1,10,6,9,11,5},
     {0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15},
     {13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9}},
    {{10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8},
     {13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1},
     {13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7},
     {1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12}},
    {{7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15},
     {13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9},
     {10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4},
     {3,15,0,6,10,1,13,8,9,4,5,11,12,7,2,14}},
    {{2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9},
     {14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6},
     {4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14},
     {11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3}},
    {{12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11},
     {10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8},
     {9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6},
     {4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13}},
    {{4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1},
     {13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6},
     {1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2},
     {6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12}},
    {{13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7},
     {1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2},
     {7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8},
     {2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11}}
};

/* ============================================================
   TABLES PRECALCULEES GLOBALES

   ip_lut[byte][val]    : contribution de l octet byte (0..7)
                          d une valeur val (0..255) apres IP
   ip_inv_lut[byte][val]: idem apres IP_INV
   exp_lut[byte][val]   : contribution de l octet byte (0..3)
                          de R (32 bits) apres expansion E
   sp[s][v6]            : S-box s + permutation P fusionnees

   Ces tables remplacent toutes les boucles bit-par-bit.
   Calcul une seule fois au demarrage, reutilisees par tous
   les threads (lecture seule => zero contention cache).
   ============================================================ */

static uint64_t ip_lut    [8][256];
static uint64_t ip_inv_lut[8][256];
static uint64_t exp_lut   [4][256];
static uint32_t sp        [8][64];

static void build_tables(void) {

    /* --- IP lookup table --- */
    for (int byte_in = 0; byte_in < 8; byte_in++) {
        for (int v = 0; v < 256; v++) {
            uint64_t contrib = 0;
            for (int bit = 0; bit < 8; bit++) {
                if ((v >> (7-bit)) & 1) {
                    int src = byte_in*8 + bit;   /* position 0..63 MSB-first */
                    for (int i = 0; i < 64; i++) {
                        if (IP_TBL[i]-1 == src) {
                            contrib |= 1ULL << (63-i);
                            break;
                        }
                    }
                }
            }
            ip_lut[byte_in][v] = contrib;
        }
    }

    /* --- IP_INV lookup table --- */
    for (int byte_in = 0; byte_in < 8; byte_in++) {
        for (int v = 0; v < 256; v++) {
            uint64_t contrib = 0;
            for (int bit = 0; bit < 8; bit++) {
                if ((v >> (7-bit)) & 1) {
                    int src = byte_in*8 + bit;
                    for (int i = 0; i < 64; i++) {
                        if (IP_INV_TBL[i]-1 == src) {
                            contrib |= 1ULL << (63-i);
                            break;
                        }
                    }
                }
            }
            ip_inv_lut[byte_in][v] = contrib;
        }
    }

    /* --- EXP lookup table (R : 4 bytes -> 48 bits) ---
       Attention : EXP peut dupliquer des bits (bits 1,4 et 5,32
       apparaissent 2 fois). On accumule avec |= sans break.    */
    for (int byte_in = 0; byte_in < 4; byte_in++) {
        for (int v = 0; v < 256; v++) {
            uint64_t contrib = 0;
            for (int bit = 0; bit < 8; bit++) {
                if ((v >> (7-bit)) & 1) {
                    int src = byte_in*8 + bit;   /* position 0..31 MSB-first */
                    for (int i = 0; i < 48; i++) {
                        if (EXP_TBL[i]-1 == src)
                            contrib |= 1ULL << (47-i);
                            /* pas de break : un bit peut apparaitre 2 fois */
                    }
                }
            }
            exp_lut[byte_in][v] = contrib;
        }
    }

    /* --- SP tables : S-box + permutation P fusionnees --- */
    for (int s = 0; s < 8; s++) {
        for (int v = 0; v < 64; v++) {
            int row = ((v & 0x20) >> 4) | (v & 0x01);
            int col = (v >> 1) & 0x0F;
            uint8_t sv = SBOX[s][row][col];
            uint32_t contrib = 0;
            for (int b = 0; b < 4; b++) {
                if ((sv >> (3-b)) & 1) {
                    int src = s*4 + b;
                    for (int p = 0; p < 32; p++) {
                        if (PERM[p]-1 == src) {
                            contrib |= 1u << (31-p);
                            break;
                        }
                    }
                }
            }
            sp[s][v] = contrib;
        }
    }
}

/* ============================================================
   INLINE HELPERS pour appliquer les permutations via LUT
   ============================================================ */

/* Applique IP a un bloc 64 bits (charge depuis 8 bytes big-endian) */
static inline uint64_t apply_IP(uint64_t blk) {
    return ip_lut[0][(blk>>56)&0xFF] | ip_lut[1][(blk>>48)&0xFF]
         | ip_lut[2][(blk>>40)&0xFF] | ip_lut[3][(blk>>32)&0xFF]
         | ip_lut[4][(blk>>24)&0xFF] | ip_lut[5][(blk>>16)&0xFF]
         | ip_lut[6][(blk>> 8)&0xFF] | ip_lut[7][(blk    )&0xFF];
}

/* Applique IP_INV */
static inline uint64_t apply_IP_INV(uint64_t blk) {
    return ip_inv_lut[0][(blk>>56)&0xFF] | ip_inv_lut[1][(blk>>48)&0xFF]
         | ip_inv_lut[2][(blk>>40)&0xFF] | ip_inv_lut[3][(blk>>32)&0xFF]
         | ip_inv_lut[4][(blk>>24)&0xFF] | ip_inv_lut[5][(blk>>16)&0xFF]
         | ip_inv_lut[6][(blk>> 8)&0xFF] | ip_inv_lut[7][(blk    )&0xFF];
}

/* Expansion E de R (32 bits) -> 48 bits via LUT */
static inline uint64_t expand_R(uint32_t R) {
    return exp_lut[0][(R>>24)&0xFF] | exp_lut[1][(R>>16)&0xFF]
         | exp_lut[2][(R>> 8)&0xFF] | exp_lut[3][(R    )&0xFF];
}

/* ============================================================
   SOUS-CLES DES
   ============================================================ */
typedef struct { uint64_t k[16]; } SubKeys;

#define ROT28(x,n) ((((x)<<(n))|((x)>>(28-(n))))&0x0FFFFFFFu)

static inline void gen_subkeys(const uint8_t key[8], SubKeys *sk) {
    uint64_t raw = 0;
    for (int i = 0; i < 8; i++) raw = (raw<<8) | key[i];

    uint32_t C = 0, D = 0;
    for (int i = 0; i < 28; i++) C = (C<<1) | ((raw>>(63-(PC1[i]-1)))&1);
    for (int i = 0; i < 28; i++) D = (D<<1) | ((raw>>(63-(PC1[28+i]-1)))&1);

    for (int t = 0; t < 16; t++) {
        C = ROT28(C, SHIFTS[t]);
        D = ROT28(D, SHIFTS[t]);
        uint64_t cd = ((uint64_t)C<<28) | D;
        uint64_t sub = 0;
        for (int i = 0; i < 48; i++)
            sub = (sub<<1) | ((cd>>(55-(PC2[i]-1)))&1);
        sk->k[t] = sub;
    }
}

/* ============================================================
   DECHIFFREMENT BLOC 8 BYTES
   Toutes les permutations utilisent les LUT => pas de boucle
   bit-par-bit dans le chemin critique.
   ============================================================ */
static inline void des_dec_block(const uint8_t in[8],
                                  const SubKeys *sk,
                                  uint8_t out[8]) {
    /* Charger le bloc en uint64_t big-endian */
    uint64_t blk = 0;
    for (int i = 0; i < 8; i++) blk = (blk<<8) | in[i];

    /* Permutation initiale IP via LUT */
    uint64_t perm = apply_IP(blk);

    uint32_t L = (uint32_t)(perm >> 32);
    uint32_t R = (uint32_t)(perm & 0xFFFFFFFFu);

    /* 16 tours Feistel en ordre inverse (dechiffrement) */
    for (int t = 0; t < 16; t++) {
        uint64_t sub  = sk->k[15-t];
        uint64_t Rexp = expand_R(R);      /* expansion E via LUT  */
        uint64_t xrd  = Rexp ^ sub;

        /* SP tables : 8 lookups + 7 XOR */
        uint32_t f = sp[0][(xrd>>42)&0x3F] ^ sp[1][(xrd>>36)&0x3F]
                   ^ sp[2][(xrd>>30)&0x3F] ^ sp[3][(xrd>>24)&0x3F]
                   ^ sp[4][(xrd>>18)&0x3F] ^ sp[5][(xrd>>12)&0x3F]
                   ^ sp[6][(xrd>> 6)&0x3F] ^ sp[7][(xrd    )&0x3F];

        uint32_t nR = L ^ f;
        L = R;
        R = nR;
    }

    /* Permutation finale IP_INV via LUT */
    uint64_t pre = ((uint64_t)R<<32) | L;
    uint64_t fin = apply_IP_INV(pre);

    for (int i = 0; i < 8; i++)
        out[i] = (uint8_t)(fin >> (56 - i*8));
}

/*
 * Dechiffre tous les blocs + valide padding PKCS#5/7 strict.
 * Retourne longueur plaintext ou -1 si padding invalide.
 * Padding strict = filtre fiable qui rejette ~255/256 des clefs
 * incorrectes sans jamais rejeter la bonne.
 */
static inline int des_decrypt(const uint8_t *cipher, int nb_blocs,
                               const SubKeys *sk, uint8_t *out) {
    for (int b = 0; b < nb_blocs; b++)
        des_dec_block(cipher + b*8, sk, out + b*8);

    int total = nb_blocs * 8;
    int pad   = out[total-1];
    if (pad < 1 || pad > 8) return -1;
    for (int i = total-pad; i < total; i++)
        if (out[i] != (uint8_t)pad) return -1;
    return total - pad;
}

/*
 * Valide que le plaintext est du texte imprimable.
 * Accepte : ASCII 0x20-0x7E + Latin-1 accents 0xA0-0xFF.
 * Rejette : 0x00-0x1F (sauf \t\n\r) et 0x7F-0x9F.
 */
static inline int valid_text(const uint8_t *buf, int len) {
    for (int i = 0; i < len; i++) {
        uint8_t c = buf[i];
        if (c == '\t' || c == '\n' || c == '\r') continue;
        if (c < 0x20)              return 0;
        if (c > 0x7E && c < 0xA0) return 0;
    }
    return 1;
}

/* ============================================================
   BLOOM FILTER  (3 hash FNV-1a independants)
   ============================================================ */
static uint8_t bloom[BLOOM_BYTES];

static inline void bloom_add(const char *w) {
    uint32_t h1=2166136261u, h2=2166136261u, h3=2166136261u;
    for (const unsigned char *p=(const unsigned char*)w; *p; p++) {
        h1=(h1^*p)*16777619u; h2=(h2^*p)*2246822519u; h3=(h3^*p)*3266489917u;
    }
    bloom[(h1&BLOOM_MASK)>>3] |= (uint8_t)(1u<<((h1&BLOOM_MASK)&7));
    bloom[(h2&BLOOM_MASK)>>3] |= (uint8_t)(1u<<((h2&BLOOM_MASK)&7));
    bloom[(h3&BLOOM_MASK)>>3] |= (uint8_t)(1u<<((h3&BLOOM_MASK)&7));
}
static inline int bloom_has(const char *w) {
    uint32_t h1=2166136261u, h2=2166136261u, h3=2166136261u;
    for (const unsigned char *p=(const unsigned char*)w; *p; p++) {
        h1=(h1^*p)*16777619u; h2=(h2^*p)*2246822519u; h3=(h3^*p)*3266489917u;
    }
    if (!(bloom[(h1&BLOOM_MASK)>>3]&(1u<<((h1&BLOOM_MASK)&7)))) return 0;
    if (!(bloom[(h2&BLOOM_MASK)>>3]&(1u<<((h2&BLOOM_MASK)&7)))) return 0;
    if (!(bloom[(h3&BLOOM_MASK)>>3]&(1u<<((h3&BLOOM_MASK)&7)))) return 0;
    return 1;
}

/* ============================================================
   DECODEUR UTF-8
   Lit le prochain codepoint Unicode depuis **p, avance *p.
   Retourne 0 en fin de chaine, -1 si octet invalide.
   ============================================================ */
static inline int utf8_next(const unsigned char **p) {
    unsigned char c = **p;
    if (!c) return 0;
    (*p)++;
    if (c < 0x80) return (int)c;
    if (c < 0xC0) return -1;   /* continuation isole */
    if (c < 0xE0) {             /* 2 bytes */
        unsigned char c2 = **p;
        if ((c2&0xC0)!=0x80) return -1;
        (*p)++;
        return ((c&0x1F)<<6)|(c2&0x3F);
    }
    if (c < 0xF0) {             /* 3 bytes */
        unsigned char c2=**p; if ((c2&0xC0)!=0x80) return -1; (*p)++;
        unsigned char c3=**p; if ((c3&0xC0)!=0x80) return -1; (*p)++;
        return ((c&0x0F)<<12)|((c2&0x3F)<<6)|(c3&0x3F);
    }
    /* 4 bytes : emojis etc, on saute */
    if ((**p&0xC0)==0x80) (*p)++;
    if ((**p&0xC0)==0x80) (*p)++;
    if ((**p&0xC0)==0x80) (*p)++;
    return -1;
}

/*
 * Normalise un codepoint Unicode -> lettre ASCII minuscule.
 * Couvre les accents du francais (Latin-1 + Latin Extended-A).
 * Retourne 0 si non-lettre (separateur de mot).
 */
static inline char norm_cp(int cp) {
    if (cp>='a'&&cp<='z') return (char)cp;
    if (cp>='A'&&cp<='Z') return (char)(cp+32);
    switch(cp) {
        case 0xE9: case 0xE8: case 0xEA: case 0xEB:
        case 0xC9: case 0xC8: case 0xCA: case 0xCB: return 'e';
        case 0xE0: case 0xE2: case 0xE4:
        case 0xC0: case 0xC2: case 0xC4:             return 'a';
        case 0xEE: case 0xEF:
        case 0xCE: case 0xCF:                         return 'i';
        case 0xF4: case 0xF6:
        case 0xD4: case 0xD6:                         return 'o';
        case 0xF9: case 0xFB: case 0xFC:
        case 0xD9: case 0xDB: case 0xDC:             return 'u';
        case 0xE7: case 0xC7:                         return 'c';
        case 0x0153: case 0x0152:                     return 'o'; /* oe */
        default:                                      return 0;
    }
}

/* ============================================================
   CHARGEMENT DICTIONNAIRE UTF-8
   ============================================================ */
static int nb_mots_charges = 0;
static int nb_lignes_lues  = 0;
static int nb_trop_courts  = 0;

static void charger_dict(const char *fichier) {
    memset(bloom, 0, BLOOM_BYTES);

    FILE *f = fopen(fichier, "r");
    if (!f) {
        printf("[dict] '%s' introuvable - fallback interne\n\n", fichier);
        const char *fb[]={
            "mais","donc","avec","pour","dans","cette","comme","plus","bien",
            "tout","aussi","encore","toujours","jamais","comment","pourquoi",
            "quand","alors","apres","avant","depuis","pendant","entre","vers",
            "sous","sans","etre","avoir","faire","aller","venir","voir",
            "savoir","pouvoir","vouloir","dire","prendre","mettre","homme",
            "femme","enfant","pere","mere","ville","maison","pays","monde",
            "temps","main","yeux","tete","jour","nuit","heure","annee",
            "france","paris","notre","votre","leurs","bonjour","merci",
            "bonsoir","monsieur","madame","voici","voila","puis","ensuite",
            NULL
        };
        for(int i=0;fb[i];i++){bloom_add(fb[i]);nb_mots_charges++;}
        printf("[dict] Mots charges : %d (secours)\n\n",nb_mots_charges);
        return;
    }

    char line[1024];
    while (fgets(line, sizeof(line), f)) {
        nb_lignes_lues++;
        const unsigned char *p = (const unsigned char *)line;
        char mot[128]; int mi = 0;

        while (*p) {
            int cp = utf8_next(&p);
            if (cp == '\n' || cp == '\r' || cp == '\0') {
                if (mi >= MIN_WORD_LEN) { mot[mi]='\0'; bloom_add(mot); nb_mots_charges++; }
                else if (mi > 0)         nb_trop_courts++;
                break;
            }
            if (cp < 0) {
                if (mi >= MIN_WORD_LEN) { mot[mi]='\0'; bloom_add(mot); nb_mots_charges++; }
                else if (mi > 0)         nb_trop_courts++;
                mi = 0;
                continue;
            }
            char lc = norm_cp(cp);
            if (lc) {
                if (mi < 127) mot[mi++] = lc;
            } else {
                if (mi >= MIN_WORD_LEN) { mot[mi]='\0'; bloom_add(mot); nb_mots_charges++; }
                else if (mi > 0)         nb_trop_courts++;
                mi = 0;
            }
        }
    }
    fclose(f);

    double n=(double)nb_mots_charges, m=(double)BLOOM_BITS, k=3.0;
    double fpp = pow(1.0-exp(-k*n/m),k)*100.0;

    printf("[dict] Fichier          : %s\n",  fichier);
    printf("[dict] Lignes lues      : %d\n",  nb_lignes_lues);
    printf("[dict] Mots charges     : %d  (>= %d lettres)\n",
           nb_mots_charges, MIN_WORD_LEN);
    printf("[dict] Mots trop courts : %d  (ignores)\n",  nb_trop_courts);
    printf("[dict] Bloom filter     : %.0f MB  (%d Mbits, k=3)\n",
           (double)BLOOM_BYTES/1024.0/1024.0, BLOOM_BITS/1024/1024);
    printf("[dict] Faux positifs    : %.5f%%\n\n", fpp);
}

/* ============================================================
   SCORE FRANCAIS
   Le plaintext peut etre Latin-1 (0xA0-0xFF) -> les codepoints
   Latin-1 == Unicode, donc norm_cp fonctionne directement.
   ============================================================ */
static inline int score_fr(const uint8_t *text, int len) {
    int score=0; char mot[128]; int mi=0;
    for (int i=0; i<=len; i++) {
        int cp = (i<len) ? (int)text[i] : 0;
        char lc = norm_cp(cp);
        if (lc&&mi<127) {
            mot[mi++]=lc;
        } else {
            if (mi>=MIN_WORD_LEN) { mot[mi]='\0'; if(bloom_has(mot)) score++; }
            mi=0;
        }
    }
    return score;
}

/* ============================================================
   STOCKAGE CANDIDATS
   ============================================================ */
typedef struct {
    char    key[16];
    uint8_t plain[512];
    int     plen, score;
    double  elapsed;
} Candidat;

static Candidat g_cands[MAX_CANDIDATS];
static int      g_nb_cands = 0;

/* ============================================================
   VARIABLES PARTAGEES
   ============================================================ */
static volatile long long g_tested = 0;
static double             g_tstart = 0.0;
static long long          TOTAL    = 0;

/* ============================================================
   THREAD D AFFICHAGE PROGRESSION (toutes les 500 ms)
   Utilise uniquement ASCII dans fprintf => compatible Windows
   ============================================================ */
#ifdef _WIN32
static DWORD WINAPI disp_thread(LPVOID a) {
#else
static void *disp_thread(void *a) {
#endif
    (void)a;
    SLEEP_MS(400);
    for (;;) {
        SLEEP_MS(500);
        long long t  = g_tested;
        double    el = omp_get_wtime() - g_tstart;
        double    pc = (TOTAL>0) ? (double)t/TOTAL*100.0 : 0.0;
        double    sp2= (el>0)    ? t/el/1e6 : 0.0;
        fprintf(stderr,
            "\r  [%6.2f%%]  %8.2f M cles  |  %6.2f M/s  |  %5.0f s  |  %d candidat(s)  ",
            pc, (double)t/1e6, sp2, el, g_nb_cands);
        fflush(stderr);
        if (t >= TOTAL) break;
    }
#ifdef _WIN32
    return 0;
#else
    return NULL;
#endif
}

/* ============================================================
   ALPHABET : A-Z a-z 0-9
   ============================================================ */
static uint8_t ALPHA[62];
#define ALEN 62

/* ============================================================
   MAIN
   ============================================================ */
int main(int argc, char *argv[]) {

    /* Sur Windows : configurer la console pour l affichage Unicode.
       WriteConsoleW() dans print_latin1_utf8() contourne le codepage
       et fonctionne dans CMD et PowerShell sans configuration.
       SetConsoleOutputCP est garde en complement pour les cas
       ou stdout est redirige vers un fichier.                    */
#ifdef _WIN32
    SetConsoleOutputCP(CP_UTF8);
    setvbuf(stdout, NULL, _IONBF, 0);
#endif

    /* Construction de toutes les tables */
    build_tables();

    printf("\n");
    printf("=======================================================\n");
    printf("  DES Brute Force - Version finale (LUT optimisee)\n");
    printf("=======================================================\n\n");

    /* Validation ciphertext */
    int hexlen   = (int)strlen(CIPHER_HEX);
    int nb_bytes = hexlen/2;
    int nb_blocs = nb_bytes/8;
    printf("Ciphertext : %d hex chars = %d bytes = %d blocs DES\n",
           hexlen, nb_bytes, nb_blocs);
    if (hexlen%2 || nb_bytes%8) {
        printf("[ERREUR] Longueur invalide ! (hexlen%%2=%d, bytes%%8=%d)\n",
               hexlen%2, nb_bytes%8);
        return 1;
    }
    printf("           -> OK\n\n");

    /* Decodage hex -> bytes */
    uint8_t *cipher = (uint8_t*)malloc(nb_bytes);
    if (!cipher) { printf("[ERREUR] malloc\n"); return 1; }
    for (int i=0; i<nb_bytes; i++) {
        char tmp[3]={CIPHER_HEX[i*2],CIPHER_HEX[i*2+1],'\0'};
        cipher[i]=(uint8_t)strtol(tmp,NULL,16);
    }

    /* Dictionnaire */
    const char *dict = (argc>1) ? argv[1] : "mots_fr.txt";
    printf("Chargement dictionnaire '%s'...\n", dict);
    charger_dict(dict);

    /* Alphabet */
    int ai=0;
    for(int c='A';c<='Z';c++) ALPHA[ai++]=(uint8_t)c;
    for(int c='a';c<='z';c++) ALPHA[ai++]=(uint8_t)c;
    for(int c='0';c<='9';c++) ALPHA[ai++]=(uint8_t)c;

    TOTAL=1; for(int i=0;i<5;i++) TOTAL*=ALEN;

    printf("=======================================================\n");
    printf("  Cle DES effective   : Xz3?????  (5 positions)\n");
    printf("  Espace de recherche : 62^5 = %lld combinaisons\n", TOTAL);
    printf("  Threads OpenMP      : %d\n", omp_get_max_threads());
    printf("  Blocs ciphertext    : %d x 8 = %d bytes\n", nb_blocs, nb_bytes);
    printf("\n  POLITIQUE : parcours COMPLET, zero arret anticipe\n");
    printf("  Tous candidats (padding + texte valides) affiches\n");
    printf("=======================================================\n\n");

    g_tstart = omp_get_wtime();

#ifdef _WIN32
    HANDLE ht = CreateThread(NULL,0,disp_thread,NULL,0,NULL);
#else
    pthread_t ht;
    pthread_create(&ht,NULL,disp_thread,NULL);
#endif

    /* ============================================================
       BOUCLE PRINCIPALE
       Parallelisee sur i0 (62 tranches independantes).
       plainbuf et sk sont sur la pile de chaque thread :
       zero malloc, zero faux partage de cache, zero contention.
       ============================================================ */

    #pragma omp parallel for schedule(dynamic, 1)
    for (int i0=0; i0<ALEN; i0++) {
        uint8_t plainbuf[512];
        SubKeys sk;
        uint8_t c0 = ALPHA[i0];

        for(int i1=0;i1<ALEN;i1++){ uint8_t c1=ALPHA[i1];
        for(int i2=0;i2<ALEN;i2++){ uint8_t c2=ALPHA[i2];
        for(int i3=0;i3<ALEN;i3++){ uint8_t c3=ALPHA[i3];

            #pragma omp atomic
            g_tested += ALEN;

        for(int i4=0;i4<ALEN;i4++){ uint8_t c4=ALPHA[i4];

            uint8_t key[8] = {'X','z','3', c0,c1,c2,c3,c4};
            gen_subkeys(key, &sk);

            /* 1. Padding PKCS strict */
            int plen = des_decrypt(cipher, nb_blocs, &sk, plainbuf);
            if (plen < 0) continue;

            /* 2. Texte imprimable */
            if (!valid_text(plainbuf, plen)) continue;

            /* 3. Score francais (jamais utilise pour exclure) */
            int score = score_fr(plainbuf, plen);

            /* ---- Candidat valide ----
               On N'ARRETE JAMAIS. Parcours jusqu au bout garanti.  */
            #pragma omp critical
            {
                double el = omp_get_wtime() - g_tstart;
                fprintf(stderr, "\n\n");

                printf("+--------------------------------------------------+\n");
                if      (score >= 5)
                    printf("|  [!!!] CANDIDAT TRES FORT   (score=%2d)          |\n",score);
                else if (score >= 2)
                    printf("|  [!! ] CANDIDAT FORT        (score=%2d)          |\n",score);
                else if (score >= 1)
                    printf("|  [!  ] CANDIDAT MOYEN       (score=%2d)          |\n",score);
                else
                    printf("|  [   ] CANDIDAT FAIBLE      (score= 0, pad ok)  |\n");
                printf("+--------------------------------------------------+\n");
                printf("  Cle     : Xz3%c%c%c%c%c\n", c0,c1,c2,c3,c4);
                printf("  Score   : %d mot(s) francais\n", score);
                printf("  Temps   : %.2f s\n", el);
                printf("  Message : [");
                print_latin1_utf8(plainbuf, plen);
                printf("]\n  -> recherche continue...\n\n");
                fflush(stdout);

                if (g_nb_cands < MAX_CANDIDATS) {
                    Candidat *cd = &g_cands[g_nb_cands++];
                    snprintf(cd->key,sizeof(cd->key),"Xz3%c%c%c%c%c",c0,c1,c2,c3,c4);
                    int cp=(plen<511)?plen:511;
                    memcpy(cd->plain,plainbuf,cp);
                    cd->plen=cp; cd->score=score; cd->elapsed=el;
                }
            }
        }}}}
    }

    g_tested = TOTAL;

#ifdef _WIN32
    WaitForSingleObject(ht,3000);
#else
    pthread_join(ht,NULL);
#endif

    double ttotal = omp_get_wtime() - g_tstart;

    /* ============================================================
       RAPPORT FINAL
       ============================================================ */
    fprintf(stderr,"\n\n");
    printf("+=====================================================+\n");
    printf("|                  RAPPORT FINAL                     |\n");
    printf("+=====================================================+\n");
    printf("  Cles testees : %lld / %lld (100%%)\n", g_tested, TOTAL);
    printf("  Temps total  : %.2f secondes\n", ttotal);
    if (ttotal>0)
        printf("  Vitesse moy. : %.2f M cles/sec\n",
               (double)g_tested/ttotal/1e6);
    printf("  Candidats    : %d trouve(s)\n\n", g_nb_cands);

    if (g_nb_cands == 0) {
        printf("  [!] Aucun candidat valide trouve.\n");
        printf("  Verifiez que la cle DES commence bien par 'Xz3'.\n");
    } else {
        /* Tri par score decroissant */
        for (int i=1;i<g_nb_cands;i++) {
            Candidat tmp=g_cands[i]; int j=i-1;
            while(j>=0&&g_cands[j].score<tmp.score){g_cands[j+1]=g_cands[j];j--;}
            g_cands[j+1]=tmp;
        }
        printf("  Classement (meilleur score en premier) :\n");
        printf("  -------------------------------------------------\n");
        for (int i=0;i<g_nb_cands;i++) {
            Candidat *cd=&g_cands[i];
            printf("  #%-3d cle=%-12s score=%-3d t=%5.0fs  msg=[",
                   i+1,cd->key,cd->score,cd->elapsed);
            print_latin1_utf8(cd->plain, cd->plen);
            printf("]\n");
        }
        printf("  -------------------------------------------------\n\n");
        printf("  MEILLEURE CLE : %s  (score=%d)\n",
               g_cands[0].key,g_cands[0].score);
        printf("  MESSAGE       : [");
        print_latin1_utf8(g_cands[0].plain, g_cands[0].plen);
        printf("]\n");
    }
    printf("+=====================================================+\n\n");

    free(cipher);
    return (g_nb_cands>0)?0:1;
}