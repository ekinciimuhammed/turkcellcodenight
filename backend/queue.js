const { Queue } = require('bullmq');
const IORedis = require('ioredis');

const connection = new IORedis({
    maxRetriesPerRequest: null
});

const riskQueue = new Queue('risk-engine', { connection });

module.exports = { riskQueue, connection };
