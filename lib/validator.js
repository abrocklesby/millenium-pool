const { sha256d } = require('bcrypto');

function validateShare(miner, job, submission) {
    const { extranonce2, ntime, nonce } = submission;

    // 1. Reconstruct the Coinbase Transaction
    // Format: [Coinb1] + [Extranonce1] + [Extranonce2] + [Coinb2]
    const coinbaseBuffer = Buffer.concat([
        Buffer.from(job.coinb1, 'hex'),
        Buffer.from(miner.extranonce1, 'hex'),
        Buffer.from(extranonce2, 'hex'),
        Buffer.from(job.coinb2, 'hex')
    ]);

    const coinbaseHash = sha256d(coinbaseBuffer);

    // 2. Reconstruct the Merkle Root
    // We hash the coinbaseHash with the merkleBranch provided in the job
    let merkleRoot = coinbaseHash;
    for (const step of job.merkleBranch) {
        const stepBuf = Buffer.from(step, 'hex');
        merkleRoot = sha256d(Buffer.concat([merkleRoot, stepBuf]));
    }

    // 3. Assemble the 80-byte Block Header
    // Order: Version(4), PrevHash(32), MerkleRoot(32), NTime(4), NBits(4), Nonce(4)
    const header = Buffer.concat([
        Buffer.from(job.version, 'hex').reverse(), // Little Endian
        Buffer.from(job.prevHash, 'hex').reverse(), 
        merkleRoot,                                 // Already reversed in Stratum logic
        Buffer.from(ntime, 'hex').reverse(),
        Buffer.from(job.nbits, 'hex').reverse(),
        Buffer.from(nonce, 'hex').reverse()
    ]);

    // 4. Perform the Double SHA-256
    const hash = sha256d(header).reverse(); // Reverse back to Big Endian for comparison
    const hashHex = hash.toString('hex');

    return {
        hash: hashHex,
        isValid: checkDifficulty(hashHex, job.target) 
    };
}

function checkDifficulty(hashHex, targetHex) {
    // For speed, compare the hex strings or convert to BigInt
    // Target is usually a 256-bit number.
    const hashBI = BigInt(`0x${hashHex}`);
    const targetBI = BigInt(`0x${targetHex}`);

    return hashBI <= targetBI;
}