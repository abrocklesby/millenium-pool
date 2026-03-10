const Redis = require('ioredis');
const redis = new Redis(); // Defaults to 127.0.0.1:6379

async function recordShare(workerName, isValid) {
    const pipe = redis.pipeline();
    const now = Math.floor(Date.now() / 1000);

    if (isValid) {
        pipe.hincrby(`stats:${workerName}`, 'shares', 1);
    } else {
        pipe.hincrby(`stats:${workerName}`, 'invalid', 1);
    }

    pipe.hset(`stats:${workerName}`, 'last_seen', now);
    pipe.sadd('active_workers', workerName);
    
    // Set an expiry for the active list so stale workers drop off
    // Or handle 'srem' on socket disconnect
    await pipe.exec();
}