const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { pool } = require('../src/db');

const DATA_DIR = path.join(__dirname, '../../data');
const OUTPUTS_DIR = path.join(__dirname, '../../outputs'); // Helper to locate generated outputs

async function createTables() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Clean up existing data to ensure fresh state
        // We truncate cascade to clear everything
        console.log('Cleaning up old data...');
        await client.query('TRUNCATE TABLE case_actions, fraud_cases, events, risk_rules, users RESTART IDENTITY CASCADE');

        // Users Table
        await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        user_id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100),
        city VARCHAR(100),
        segment VARCHAR(50)
      );
    `);

        // Risk Rules Table
        await client.query(`
      CREATE TABLE IF NOT EXISTS risk_rules (
        rule_id VARCHAR(50) PRIMARY KEY,
        condition TEXT,
        action VARCHAR(50),
        priority INT,
        is_active BOOLEAN
      );
    `);

        // Events Table
        await client.query(`
      CREATE TABLE IF NOT EXISTS events (
        event_id VARCHAR(50) PRIMARY KEY,
        user_id VARCHAR(50) REFERENCES users(user_id),
        service VARCHAR(50),
        event_type VARCHAR(50),
        value FLOAT,
        unit VARCHAR(20),
        meta TEXT,
        timestamp TIMESTAMP
      );
    `);

        // Fraud Cases Table
        await client.query(`
      CREATE TABLE IF NOT EXISTS fraud_cases (
        case_id VARCHAR(50) PRIMARY KEY,
        user_id VARCHAR(50) REFERENCES users(user_id),
        opened_by VARCHAR(50),
        case_type VARCHAR(50),
        status VARCHAR(20),
        opened_at TIMESTAMP,
        priority VARCHAR(20)
      );
    `);

        // Case Actions (Audit Trail) Table
        await client.query(`
      CREATE TABLE IF NOT EXISTS case_actions (
        action_id VARCHAR(50) PRIMARY KEY,
        case_id VARCHAR(50) REFERENCES fraud_cases(case_id),
        action_type VARCHAR(50),
        actor VARCHAR(50),
        note TEXT,
        timestamp TIMESTAMP
      );
    `);

        await client.query('COMMIT');
        console.log('Tables created (and cleaned) successfully.');
    } catch (e) {
        await client.query('ROLLBACK');
        console.error('Error creating tables:', e);
        // Ignore error if tables don't exist yet (for truncate) but usually create if not exists handles it. 
        // Actually Truncate will fail if tables don't exist. So we should create then truncate or drop then create.
        // Let's use DROP TABLE IF EXISTS for safety to effectively clean.
        throw e;
    } finally {
        client.release();
    }
}

// Redefining createTables to be safer: DROP and RE-CREATE
async function resetSchema() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        await client.query('DROP TABLE IF EXISTS case_actions');
        await client.query('DROP TABLE IF EXISTS fraud_cases');
        await client.query('DROP TABLE IF EXISTS events');
        await client.query('DROP TABLE IF EXISTS risk_rules');
        await client.query('DROP TABLE IF EXISTS risk_profiles');
        await client.query('DROP TABLE IF EXISTS decisions');
        await client.query('DROP TABLE IF EXISTS bip_notifications');
        await client.query('DROP TABLE IF EXISTS users');

        await client.query(`
            CREATE TABLE users(
            user_id VARCHAR(50) PRIMARY KEY,
            name VARCHAR(100),
            city VARCHAR(100),
            segment VARCHAR(50)
        );
        `);

        await client.query(`
            CREATE TABLE risk_rules(
            rule_id VARCHAR(50) PRIMARY KEY,
            condition TEXT,
            action VARCHAR(50),
            priority INT,
            is_active BOOLEAN
        );
        `);

        await client.query(`
            CREATE TABLE events(
            event_id VARCHAR(50) PRIMARY KEY,
            user_id VARCHAR(50) REFERENCES users(user_id),
            service VARCHAR(50),
            event_type VARCHAR(50),
            value FLOAT,
            unit VARCHAR(20),
            meta TEXT,
            timestamp TIMESTAMP
        );
        `);

        await client.query(`
            CREATE TABLE fraud_cases(
            case_id VARCHAR(50) PRIMARY KEY,
            user_id VARCHAR(50) REFERENCES users(user_id),
            opened_by VARCHAR(50),
            case_type VARCHAR(50),
            status VARCHAR(20),
            opened_at TIMESTAMP,
            priority VARCHAR(20)
        );
        `);

        await client.query(`
            CREATE TABLE case_actions(
            action_id VARCHAR(50) PRIMARY KEY,
            case_id VARCHAR(50) REFERENCES fraud_cases(case_id),
            action_type VARCHAR(50),
            actor VARCHAR(50),
            note TEXT,
            timestamp TIMESTAMP
        );
        `);

        await client.query(`
            CREATE TABLE risk_profiles(
            user_id VARCHAR(50) PRIMARY KEY REFERENCES users(user_id),
            risk_score INT,
            risk_level VARCHAR(20),
            signals TEXT
        );
        `);

        await client.query(`
            CREATE TABLE decisions(
            decision_id VARCHAR(50) PRIMARY KEY,
            user_id VARCHAR(50) REFERENCES users(user_id),
            triggered_rules TEXT,
            selected_action VARCHAR(50),
            suppressed_actions TEXT,
            timestamp TIMESTAMP
        );
        `);

        await client.query(`
            CREATE TABLE bip_notifications(
            notification_id VARCHAR(50) PRIMARY KEY,
            user_id VARCHAR(50) REFERENCES users(user_id),
            channel VARCHAR(20),
            message TEXT,
            sent_at TIMESTAMP
        );
        `);

        await client.query('COMMIT');
        console.log('Schema reset successfully.');
    } catch (e) {
        await client.query('ROLLBACK');
        console.error('Error resetting schema:', e);
        throw e;
    } finally {
        client.release();
    }
}


function parseBool(value) {
    if (typeof value === 'string') {
        return value.toLowerCase() === 'true';
    }
    return !!value;
}

async function importUsers() {
    return new Promise((resolve, reject) => {
        const rows = [];
        fs.createReadStream(path.join(DATA_DIR, 'users.csv'))
            .pipe(csv())
            .on('data', (row) => rows.push(row))
            .on('end', async () => {
                const client = await pool.connect();
                try {
                    await client.query('BEGIN');
                    for (const row of rows) {
                        await client.query(
                            'INSERT INTO users (user_id, name, city, segment) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO NOTHING',
                            [row.user_id, row.name, row.city, row.segment]
                        );
                    }
                    await client.query('COMMIT');
                    console.log(`Imported ${rows.length} users.`);
                    resolve();
                } catch (e) {
                    await client.query('ROLLBACK');
                    reject(e);
                } finally {
                    client.release();
                }
            })
            .on('error', reject);
    });
}

async function importRiskRules() {
    return new Promise((resolve, reject) => {
        const rows = [];
        fs.createReadStream(path.join(DATA_DIR, 'risk_rules.csv'))
            .pipe(csv())
            .on('data', (row) => rows.push(row))
            .on('end', async () => {
                const client = await pool.connect();
                try {
                    await client.query('BEGIN');
                    for (const row of rows) {
                        await client.query(
                            'INSERT INTO risk_rules (rule_id, condition, action, priority, is_active) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (rule_id) DO NOTHING',
                            [row.rule_id, row.condition, row.action, parseInt(row.priority), parseBool(row.is_active)]
                        );
                    }
                    await client.query('COMMIT');
                    console.log(`Imported ${rows.length} risk rules.`);
                    resolve();
                } catch (e) {
                    await client.query('ROLLBACK');
                    reject(e);
                } finally {
                    client.release();
                }
            })
            .on('error', reject);
    });
}

async function importEvents() {
    return new Promise((resolve, reject) => {
        const rows = [];
        fs.createReadStream(path.join(DATA_DIR, 'events.csv'))
            .pipe(csv())
            .on('data', (row) => rows.push(row))
            .on('end', async () => {
                const client = await pool.connect();
                try {
                    await client.query('BEGIN');
                    for (const row of rows) {
                        await client.query(
                            'INSERT INTO events (event_id, user_id, service, event_type, value, unit, meta, timestamp) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (event_id) DO NOTHING',
                            [row.event_id, row.user_id, row.service, row.event_type, parseFloat(row.value), row.unit, row.meta, row.timestamp]
                        );
                    }
                    await client.query('COMMIT');
                    console.log(`Imported ${rows.length} events.`);
                    resolve();
                } catch (e) {
                    await client.query('ROLLBACK');
                    reject(e);
                } finally {
                    client.release();
                }
            })
            .on('error', reject);
    });
}

async function importFraudCases() {
    return new Promise((resolve, reject) => {
        const rows = [];
        // Read from OUTPUTS_DIR for generated data
        if (!fs.existsSync(path.join(OUTPUTS_DIR, 'fraud_cases.csv'))) {
            console.log('fraud_cases.csv not found in outputs, skipping.');
            return resolve();
        }
        fs.createReadStream(path.join(OUTPUTS_DIR, 'fraud_cases.csv'))
            .pipe(csv())
            .on('data', (row) => rows.push(row))
            .on('end', async () => {
                const client = await pool.connect();
                try {
                    await client.query('BEGIN');
                    for (const row of rows) {
                        await client.query(
                            'INSERT INTO fraud_cases (case_id, user_id, opened_by, case_type, status, opened_at, priority) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (case_id) DO UPDATE SET status = EXCLUDED.status, priority = EXCLUDED.priority',
                            [row.case_id, row.user_id, row.opened_by, row.case_type, row.status, row.opened_at, row.priority]
                        );
                    }
                    await client.query('COMMIT');
                    console.log(`Imported ${rows.length} fraud cases.`);
                    resolve();
                } catch (e) {
                    await client.query('ROLLBACK');
                    reject(e);
                } finally {
                    client.release();
                }
            })
            .on('error', reject);
    });
}

async function importCaseActions() {
    return new Promise((resolve, reject) => {
        const rows = [];
        // Read from OUTPUTS_DIR for generated data
        if (!fs.existsSync(path.join(OUTPUTS_DIR, 'case_actions.csv'))) {
            console.log('case_actions.csv not found in outputs, skipping.');
            return resolve();
        }
        fs.createReadStream(path.join(OUTPUTS_DIR, 'case_actions.csv'))
            .pipe(csv())
            .on('data', (row) => rows.push(row))
            .on('end', async () => {
                const client = await pool.connect();
                try {
                    await client.query('BEGIN');
                    for (const row of rows) {
                        await client.query(
                            'INSERT INTO case_actions (action_id, case_id, action_type, actor, note, timestamp) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (action_id) DO NOTHING',
                            [row.action_id, row.case_id, row.action_type, row.actor, row.note, row.timestamp]
                        );
                    }
                    await client.query('COMMIT');
                    console.log(`Imported ${rows.length} case actions.`);
                    resolve();
                } catch (e) {
                    await client.query('ROLLBACK');
                    reject(e);
                } finally {
                    client.release();
                }
            })
            .on('error', reject);
    });
}

async function run() {
    try {
        await resetSchema(); // DROP and Re-Create tables
        await importUsers();
        await importRiskRules();
        await importEvents();
        await importFraudCases();
        await importCaseActions();
        console.log('All data imported successfully.');
    } catch (e) {
        console.error('Import failed:', e);
    } finally {
        await pool.end();
    }
}

run();
