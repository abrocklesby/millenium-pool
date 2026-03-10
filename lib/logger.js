const pino = require('pino');

/**
 * High-performance logger configuration.
 * Using "Extreme Mode" ensures the logger doesn't block the SHA256 validation.
 */

const isProduction = process.env.NODE_ENV === 'production';

const transport = !isProduction 
  ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    } 
  : undefined;

const logger = pino(
  {
    level: process.env.LOG_LEVEL || 'info',
    // Redact sensitive info like RPC passwords from logs automatically
    redact: ['err.config.url', 'req.headers.authorization', 'params.password'],
  },
  transport
);

// Final handler to flush logs before the process exits
// Essential when using high-performance buffering
const handler = pino.final(logger, (err, finalLogger, evt) => {
  finalLogger.info(`${evt} caught`);
  if (err) finalLogger.error(err, 'critical failure during exit');
  process.exit(err ? 1 : 0);
});

// Listen for system signals to ensure logs are flushed
process.on('beforeExit', () => handler(null, 'beforeExit'));
process.on('exit', () => handler(null, 'exit'));
process.on('uncaughtException', (err) => handler(err, 'uncaughtException'));
process.on('SIGINT', () => handler(null, 'SIGINT'));
process.on('SIGQUIT', () => handler(null, 'SIGQUIT'));
process.on('SIGTERM', () => handler(null, 'SIGTERM'));

module.exports = logger;

// // Example in lib/stratum.js
// const logger = require('./logger').child({ component: 'STRATUM' });

// logger.info({ minerIp: socket.remoteAddress }, 'New miner connected');