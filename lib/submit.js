function handleSubmit(minerId, request) {
    const { id, params } = request;
    const [workerName, jobId, extranonce2, ntime, nonce] = params;
    
    const miner = miners.get(minerId);
    const job = activeJobs.get(jobId); // Retrieve the job you stored earlier

    if (!job) {
        return sendResponse(miner.socket, id, { code: 21, message: "Job not found" }, null);
    }

    const result = validateShare(miner, job, { extranonce2, ntime, nonce });

    if (result.isValid) {
        console.log(`[${workerName}] Valid Share found!`);
        
        // Check if it's not just a share, but a FULL BLOCK
        if (checkDifficulty(result.hash, job.networkTarget)) {
            console.log("!!! BLOCK FOUND !!!");
            submitToNode(result.header); // Send to your local node via RPC
        }

        // Log to Redis for accounting
        redis.hincrby(`stats:${workerName}`, 'shares', 1);
        
        sendResponse(miner.socket, id, null, true);
    } else {
        sendResponse(miner.socket, id, { code: 22, message: "Low difficulty share" }, null);
    }
}