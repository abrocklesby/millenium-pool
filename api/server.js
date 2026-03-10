const express = require('express');
const Redis = require('ioredis');
const { Pool } = require('pg');

const app = express();
const redis = new Redis();
const pgPool = new Pool({ database: 'mining_pool' });
const PORT = 4000;

// --- API Endpoints ---

// 1. Live Stats (From Redis)
app.get('/api/live', async (req, res) => {
    try {
        const workers = await redis.smembers('active_workers');
        const stats = {};

        for (const worker of workers) {
            const data = await redis.hgetall(`stats:${worker}`);
            stats[worker] = {
                shares: parseInt(data.shares || 0),
                invalid: parseInt(data.invalid || 0),
                last_seen: parseInt(data.last_seen || 0),
                // Simple health check: active if seen in last 30 seconds
                status: (Date.now() / 1000 - data.last_seen < 30) ? 'online' : 'offline'
            };
        }

        res.json({
            success: true,
            timestamp: Math.floor(Date.now() / 1000),
            workers: stats
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. Historical Data (From Postgres)
app.get('/api/history/:worker', async (req, res) => {
    try {
        const { worker } = req.params;
        const result = await pgPool.query(
            'SELECT * FROM miner_history WHERE worker_name = $1 ORDER BY recorded_at DESC LIMIT 24',
            [worker]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 3. Blocks Found
app.get('/api/blocks', async (req, res) => {
    try {
        const result = await pgPool.query('SELECT * FROM blocks ORDER BY found_at DESC LIMIT 10');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`Pool API running on http://localhost:${PORT}`);
});