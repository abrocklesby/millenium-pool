const RpcClient = require('../lib/rpc');
const JobManager = require('../lib/jobManager');

const rpc = new RpcClient('rpcuser', 'rpcpass', '127.0.0.1', 8332);
const manager = new JobManager();

async function pollForWork() {
    const template = await rpc.getBlockTemplate();
    if (template) {
        const job = manager.createJob(template);
        broadcastJob(job);
    }
    // Poll every 2 seconds. In a local setup, this is plenty fast.
    setTimeout(pollForWork, 2000);
}

function broadcastJob(job) {
    const notifyMsg = JSON.stringify({
        id: null,
        method: "mining.notify",
        params: [
            job.jobId,
            job.prevHash,
            job.coinb1,
            job.coinb2,
            job.merkleBranch,
            job.version,
            job.nbits,
            job.ntime,
            job.clean
        ]
    }) + "\n";

    // Send to all authorized miners from your 'miners' Map in the previous step
    for (const [id, miner] of miners) {
        if (miner.authorized) {
            miner.socket.write(notifyMsg);
        }
    }
}

pollForWork();