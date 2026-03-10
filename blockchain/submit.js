const { sha256d } = require('bcrypto');

async function submitBlockToNode(miner, job, submission, template) {
    // 1. Re-reconstruct the 80-byte header exactly as validated
    const coinbaseBuffer = Buffer.concat([
        Buffer.from(job.coinb1, 'hex'),
        Buffer.from(miner.extranonce1, 'hex'),
        Buffer.from(submission.extranonce2, 'hex'),
        Buffer.from(job.coinb2, 'hex')
    ]);

    const merkleRoot = calculateMerkleRoot(coinbaseBuffer, job.merkleBranch);

    const header = Buffer.concat([
        Buffer.from(job.version, 'hex').reverse(),
        Buffer.from(job.prevHash, 'hex').reverse(),
        merkleRoot,
        Buffer.from(submission.ntime, 'hex').reverse(),
        Buffer.from(job.nbits, 'hex').reverse(),
        Buffer.from(submission.nonce, 'hex').reverse()
    ]);

    // 2. Build the Full Block Hex
    // Format: [Header] [TxCount] [CoinbaseTx] [RemainingTxData]
    
    // Convert transaction count to VarInt (Simplified for small blocks)
    const txCount = template.transactions.length + 1; // +1 for Coinbase
    const txCountVarInt = encodeVarInt(txCount);

    // Concatenate everything
    const fullBlock = Buffer.concat([
        header,
        txCountVarInt,
        coinbaseBuffer,
        ...template.transactions.map(tx => Buffer.from(tx.data, 'hex'))
    ]);

    const blockHex = fullBlock.toString('hex');

    // 3. Submit to local node via RPC
    const result = await rpc.submitBlock(blockHex);

    if (result === null || result === undefined) {
        console.log("SUCCESS: Block accepted by node!");
        // Log to Postgres immediately
        await pgPool.query(
            'INSERT INTO blocks (height, block_hash, miner_name) VALUES ($1, $2, $3)',
            [template.height, sha256d(header).reverse().toString('hex'), miner.workerName]
        );
    } else {
        console.error("Block rejected by node:", result);
    }
}

// Helper for VarInt (handles up to 65535 transactions)
function encodeVarInt(n) {
    if (n < 0xfd) return Buffer.from([n]);
    if (n <= 0xffff) {
        const buf = Buffer.alloc(3);
        buf[0] = 0xfd;
        buf.writeUInt16LE(n, 1);
        return buf;
    }
    // Bitcoin blocks can have more, but for 2-5 miners, 
    // you likely won't exceed 16-bit counts often.
}