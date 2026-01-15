require('dotenv').config();
const { Worker } = require('bullmq');
const { connection } = require('./queue');
const { runRuleEngine } = require('./scripts/runRuleEngine');

console.log('Worker started, listening for jobs...');

const worker = new Worker('risk-engine', async (job) => {
    console.log(`Processing job ${job.id}:`, job.name);
    try {
        await runRuleEngine();
        console.log(`Job ${job.id} completed.`);
    } catch (err) {
        console.error(`Job ${job.id} failed:`, err);
        throw err;
    }
}, { connection });

worker.on('completed', job => {
    console.log(`${job.id} has completed!`);
});

worker.on('failed', (job, err) => {
    console.log(`${job.id} has failed with ${err.message}`);
});
