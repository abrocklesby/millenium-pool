const net = require('net');
const logger = require('./logger').child({ component: 'STRATUM' });
const jobManager = require('./jobManager');
const validator = require('./validator');
const storage = require('./storage');

class StratumServer {
    constructor(port) {
        this.port = port;
        this.clients = new Map(); // Store miner sessions
    }

    start() {
        const server = net.createServer((socket) => {
            socket.setNoDelay(true); // Low latency for local network
            const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
            
            this.clients.set(clientId, {
                socket,
                authorized: false,
                extranonce1: Math.random().toString(16).substring(2, 10),
                workerName: null
            });

            logger.info({ clientId }, 'Miner connected');

            let buffer = '';
            socket.on('data', (data) => {
                buffer += data.toString();
                if (buffer.indexOf('\n') !== -1) {
                    const lines = buffer.split('\n');
                    buffer = lines.pop(); // Keep partial line for next 'data' event

                    for (const line of lines) {
                        if (line.trim()) this.handleRequest(clientId, line.trim());
                    }
                }
            });

            socket.on('error', (err) => logger.error({ clientId, err: err.message }, 'Socket error'));
            socket.on('close', () => {
                this.clients.delete(clientId);
                logger.info({ clientId }, 'Miner disconnected');
            });
        });

        server.listen(this.port, () => {
            logger.info({ port: this.port }, 'Stratum server listening');
        });
    }

    handleRequest(clientId, line) {
        let request;
        try { request = JSON.parse(line); } catch (e) { return; }

        const client = this.clients.get(clientId);
        const { id, method, params } = request;

        switch (method) {
            case 'mining.subscribe':
                // Result: [ [ ["mining.set_difficulty", "sub_id"], ["mining.notify", "sub_id"] ], extranonce1, extranonce2_size ]
                this.send(client, {
                    id,
                    result: [
                        [["mining.set_difficulty", "1"], ["mining.notify", "1"]],
                        client.extranonce1,
                        4 // extranonce2_size
                    ],
                    error: null
                });
                break;

            case 'mining.authorize':
                client.workerName = params[0];
                client.authorized = true;
                this.send(client, { id, result: true, error: null });
                
                // Immediately send current job and difficulty
                this.sendDifficulty(client, process.env.POOL_DIFFICULTY);
                this.sendJob(client, jobManager.getJob());
                break;

            case 'mining.submit':
                this.processSubmission(client, request);
                break;

            default:
                logger.warn({ method }, 'Unknown method ignored');
        }
    }

    processSubmission(client, request) {
        const [workerName, jobId, extranonce2, ntime, nonce] = request.params;
        const job = jobManager.getJob();

        if (!job || job.jobId !== jobId) {
            return this.send(client, { id: request.id, result: null, error: [21, "Job not found", null] });
        }

        const result = validator.validateShare(client, job, { extranonce2, ntime, nonce });

        if (result.isValid) {
            storage.recordShare(workerName, true);
            this.send(client, { id: request.id, result: true, error: null });
            logger.info({ workerName, hash: result.hash }, 'Valid share accepted');

            // Check if share is actually a FULL NETWORK BLOCK
            if (validator.checkNetworkDifficulty(result.hash, job.networkTarget)) {
                logger.info('!!! BLOCK FOUND !!!');
                // Trigger your submitBlockToNode logic here
            }
        } else {
            storage.recordShare(workerName, false);
            this.send(client, { id: request.id, result: null, error: [23, "Low difficulty", null] });
        }
    }

    sendJob(client, job) {
        if (!job || !client.authorized) return;
        this.send(client, {
            id: null,
            method: 'mining.notify',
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
        });
    }

    sendDifficulty(client, diff) {
        this.send(client, { id: null, method: 'mining.set_difficulty', params: [parseFloat(diff)] });
    }

    send(client, data) {
        client.socket.write(JSON.stringify(data) + '\n');
    }

    broadcastJob(job) {
        for (const client of this.clients.values()) {
            this.sendJob(client, job);
        }
    }
}

module.exports = StratumServer;