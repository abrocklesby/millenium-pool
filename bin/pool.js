require('dotenv').config();
const StratumServer = require('../lib/stratum');
const rpc = require('../lib/rpc');
const jobManager = require('../lib/jobManager');
const storage = require('../lib/storage');
const logger = require('../lib/logger').child({ component: 'MAIN' });

// 1. Initialize the Stratum Server
const pool = new StratumServer(process.env.PORT || 3333);

/**
 * Main loop to fetch new work from the node.
 * We poll every 2 seconds to ensure miners always have the latest transactions.
 */
async function workPoller() {
    try {
        const template = await rpc.getBlockTemplate();

        if (template) {
            const currentJob = jobManager.getJob();

            // Only update and broadcast if it's a new block height or new transactions
            if (!currentJob || template.previousblockhash !== currentJob.prevHashReversed) {
                const newJob = jobManager.updateTemplate(template);
                pool.broadcastJob(newJob);
                logger.info({ height: template.height }, 'New work broadcasted to all miners');
            }
        }
    } catch (err) {
        logger.error({ err: err.message }, 'Error in work poller');
    }

    setTimeout(workPoller, 2000);
}

/**
 * Start everything up
 */
async function init() {
    logger.info('Starting Mining Pool...');

    try {
        // Test Database Connections
        await storage.redis.ping();
        logger.info('Redis connected');

        // Start the work poller
        await workPoller();

        // Start the Stratum TCP Server
        pool.start();

        // Start the Express API (Optional - imports the server we wrote earlier)
        require('../api/server');
        logger.info(`API Dashboard available on port ${process.env.API_PORT || 4000}`);

    } catch (err) {
        logger.error({ err: err.message }, 'Failed to initialize pool');
        process.exit(1);
    }
}

init();