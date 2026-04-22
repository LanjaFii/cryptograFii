import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import * as os from 'os';
import * as path from 'path';

const HEX_MESSAGE = "709F196AB4AE423BE715641C73AB90F28F8095880160407E7D714EBAC50C092C279B10B00C2F3E0644AC8D3BBF8AFDFDE548896B153213673E8172F7BD6D5B768E41D0D27FD8ABA882DBEE12471C81B4175D132BEB70324E811CF735AA760E1DD973D7FAED40EBC4E0C095E7811BBD124CEF19CE9E1CB2770FFA256ADA97E618814726D67039A25237E3235EE35B50915F0603E39B72A8C63D410683638E29962FE5AB976F73C5EA6C54A6C29798ACA6DED93013EAD781B39563C50F46DFBEB66F9869576037B0ABC06E94D46F9BEE844D42A80C27F70379E84B7B0F118939E3654905F7F9C863AD2DD7568A6B491FF4CDD2D59B3EE071B4533C014EBFDEFD9746760207E95E33CFAD2031DCA11765D8A05625A9F7DE9F0ED85213718215F8074FD571CCDCEDBA5033EF92BE1A64668747B724F7E7C1DC7E7C34C60C49117D4CBFC4081CFC990DE239645768083D1290C39D6EB7152551472391F56136C9EA5AE57FE3BD1D7C6323EB6B11083E8BC2A0995E9F40FD442C1D490FAB2F29E83F8ABE95E380642881461938D9491B962460EABF257E7768A2B21E6381D2677E88E246728597A2B8DFBC6B02CB95814F8FDDCEED202B1D68CB811F25E1D3713C4DCDFDD5F7B3D37A4E8A3602BB108A740D769DC7E532DE5A4499E4D3241BD704EBD0A34B178B5952F6EEF7B8ADB2CCFFD323839DFCD70109A88036BF7B1A2343211F5078ECEF95F58D50819492BE7569A02C3B83B425F3DEFCBB11886E678ACE897DADA12746BE2EE6C63F90C4A8437690960C412526A0795FD7A1DBBDEB25C804852D082DCEB610B374DAB0823D9D4BAED36F869A72A71D2F15DCD3F055505381623EB5CFEBAED0A7E27BC37E4E2239063F94C18DBAD45C85EA5C8C3FC5739F854F8123B28EA43DFDEFB3449F190F9CDC7167ADE983012F4C83B118943CE3AF45398E92B5D8E7CA24D18F850ADD44CA775415053B8BD4EA5CF63E826EF90AA892480BEE93292B302E10EB4263D05FD0A09FD852FA018E5434DD0A5436EF325DBA33BF062B171C59D8FDB546922CD4DE920FF069302DE369E42FB4C3FD68117626A0F8E1E28AB26B81E5E1069028300E397B"; // 👈 METS TON HEXA ICI
const PREFIX = "AW0T2";
const SUFFIX = "tVj9";

if (!isMainThread) {
    const cipherData = workerData.cipherData;
    const UPPERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const LOWERS = "abcdefghijklmnopqrstuvwxyz";
    const DIGITS = "0123456789";

    function rc4(key: string, data: Uint8Array): Uint8Array {
        let S = new Uint8Array(256);
        let K = Buffer.from(key, 'latin1');
        for (let i = 0; i < 256; i++) S[i] = i;
        let j = 0;
        for (let i = 0; i < 256; i++) {
            j = (j + S[i] + K[i % K.length]) % 256;
            let t = S[i]; S[i] = S[j]; S[j] = t;
        }
        let i = 0; j = 0;
        let out = new Uint8Array(data.length);
        for (let k = 0; k < data.length; k++) {
            i = (i + 1) % 256;
            j = (j + S[i]) % 256;
            let t = S[i]; S[i] = S[j]; S[j] = t;
            out[k] = data[k] ^ S[(S[i] + S[j]) % 256];
        }
        return out;
    }

    function checkFrench(text: string): boolean {
        const triggers = [" le ", " la ", " de ", " et ", " est ", " un ", " les ", " des "];
        const low = text.toLowerCase();
        let count = 0;
        for (const t of triggers) {
            if (low.includes(t)) count++;
        }
        return count >= 2;
    }

    // Boucle infinie
    while (true) {
        let layout = [
            ...Array(20).fill(0), // Majuscules
            ...Array(3).fill(1),  // Minuscules
            ...Array(2).fill(2)   // Chiffres
        ];
        
        // Shuffle layout
        for (let i = 24; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [layout[i], layout[j]] = [layout[j], layout[i]];
        }

        let middle = "";
        for (let type of layout) {
            if (type === 0) middle += UPPERS[Math.floor(Math.random() * 26)];
            else if (type === 1) middle += LOWERS[Math.floor(Math.random() * 26)];
            else middle += DIGITS[Math.floor(Math.random() * 10)];
        }

        const fullKey = PREFIX + middle + SUFFIX;

        // Vérification répétitions
        const counts: Record<string, number> = {};
        let valid = true;
        for (let m = 0; m < fullKey.length; m++) {
            const c = fullKey[m];
            counts[c] = (counts[c] || 0) + 1;
            if (counts[c] > 3) { valid = false; break; }
        }

        if (valid) {
            const dec = rc4(fullKey, cipherData);
            const plain = Buffer.from(dec).toString('latin1');
            if (checkFrench(plain)) {
                parentPort?.postMessage({ key: fullKey, text: plain });
            }
        }
    }
} else {
    const cipherData = Buffer.from(HEX_MESSAGE, 'hex');
    const cpuCount = os.cpus().length;

    console.log(`🔥 Brute-Force RC4 (Optimisé) - ${cpuCount} cœurs`);
    console.log(`--------------------------------------------------`);

    for (let i = 0; i < cpuCount; i++) {
        // L'astuce est ici : on passe explicitement par l'exécutable tsx
        const worker = new Worker(path.resolve(__filename), {
            workerData: { cipherData },
            execArgv: ['--loader', 'tsx'] 
        });

        worker.on('message', (msg) => {
            console.log(`\n✅ MATCH : ${msg.key}`);
            console.log(`Message : ${msg.text}`);
        });

        worker.on('error', err => console.error("Erreur Worker:", err));
    }
}