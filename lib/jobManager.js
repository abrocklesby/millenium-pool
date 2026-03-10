const crypto = require('crypto');
const logger = require('./logger').child({ component: 'JOB_MANAGER' });

class JobManager {
    constructor() {
        this.currentTemplate = null;
        this.currentJob = null;
        // The "Pool Target" is derived from the difficulty in your .env
        this.poolTarget = this.diffToTarget(process.env.POOL_DIFFICULTY || 1024);
    }

    /**
     * Converts a Stratum difficulty to a 256-bit hex target.
     * Formula: Target = (0x00000000FFFF) / Difficulty
     */
    diffToTarget(diff) {
        const maxTarget = BigInt("0x00000000ffff0000000000000000000000000000000000000000000000000000");
        const target = maxTarget / BigInt(Math.floor(diff));
        return target.toString(16).padStart(64, '0');
    }

    reverseHex(hex) {
        return hex.match(/.{2}/g).reverse().join('');
    }

    updateTemplate(template) {
        this.currentTemplate = template;
        const jobId = crypto.randomBytes(4).toString('hex');
        const encodedHeight = encodeBlockHeight(template.height);

        // Stratum V1 expects the previous block hash to be reversed by 4-byte chunks
        // But most modern ASICs just want the 32-byte hash reversed entirely.
        const prevHash = this.reverseHex(template.previousblockhash);

        // Calculate the Merkle Branch (all tx hashes except coinbase)
        const branch = template.transactions.map(tx => this.reverseHex(tx.txid || tx.hash));

        const coinb1 = "01000000010000000000000000000000000000000000000000000000000000000000000000ffffffff" 
                   + (encodedHeight.length / 2).toString(16).padStart(2, '0') 
                   + encodedHeight;

        this.currentJob = {
            jobId,
            prevHash: this.reverseHex(template.previousblockhash),
            coinb1: coinb1,
            coinb2: "00000000",
            merkleBranch: branch,
            version: template.version.toString(16).padStart(8, '0'),
            nbits: template.bits,
            ntime: template.curtime.toString(16).padStart(8, '0'),
            target: this.poolTarget, // Used for share validation
            networkTarget: template.target, // Used for block discovery
            clean: true
        };

        logger.info({ jobId, height: template.height }, 'New job created from block template');
        return this.currentJob;
    }

    getJob() {
        return this.currentJob;
    }
}

module.exports = new JobManager();

/**
 * Encodes the block height for BIP34 compliance in the coinbase.
 * @param {number} height - The current block height from the template
 * @returns {string} - Hex string of the encoded height
 */
function encodeBlockHeight(height) {
    // 1. Convert height to a hex string in Little Endian
    let hex = height.toString(16);
    if (hex.length % 2 !== 0) hex = '0' + hex;
    
    let buffer = Buffer.from(hex, 'hex').reverse();
    
    // 2. BIP34 requires: [Length Byte] + [Little Endian Height Bytes]
    // Example: Block 500,000 is 0x07A120. 
    // In LE: 20 A1 07. Length is 3. Result: 0320a107
    const lengthByte = Buffer.from([buffer.length]);
    return Buffer.concat([lengthByte, buffer]).toString('hex');
}