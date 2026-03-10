const { Pool } = require('pg');
const pgPool = new Pool({ database: 'mining_pool' });

async function flushToDb() {
    const workers = await redis.smembers('active_workers');
    
    for (const worker of workers) {
        const stats = await redis.hgetall(`stats:${worker}`);
        
        // Move the Redis data to Postgres
        await pgPool.query(
            'INSERT INTO miner_history (worker_name, shares_found) VALUES ($1, $2)',
            [worker, stats.shares]
        );

        // Reset Redis counter for the next interval
        await redis.hset(`stats:${worker}`, 'shares', 0);
    }
}

// Run every 5 minutes
setInterval(flushToDb, 5 * 60 * 1000);