const { query, pool } = require('./db');

// Helper to parse meta string "key=val;key2=val2" into object
function parseMeta(metaStr) {
    if (!metaStr) return {};
    return metaStr.split(';').reduce((acc, part) => {
        const [k, v] = part.split('=');
        if (k && v) acc[k.trim()] = v.trim();
        return acc;
    }, {});
}

// Evaluate a single condition string against event data and context
function evaluateCondition(condition, event, context) {
    const { service, event_type, value, meta } = event;
    const { payments_15min_count } = context;

    // Use regex to replace "meta contains 'foo'" with "metaRaw.includes('foo')"
    let jsCondition = condition
        .replace(/meta contains '([^']+)'/g, "metaRaw.includes('$1')")
        .replace(/ and /g, ' && ') // pythonish to js
        .replace(/ or /g, ' || ');

    try {
        // Create a Function that returns evaluation
        const fun = new Function('service', 'event_type', 'value', 'metaRaw', 'payments_15min_count', `return ${jsCondition};`);
        return fun(service, event_type, value, event.meta || '', payments_15min_count);
    } catch (e) {
        console.error(`Error evaluating rule: ${condition}`, e);
        return false;
    }
}

async function processEvent(event) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Fetch Active Rules
        const rulesRes = await client.query('SELECT * FROM risk_rules WHERE is_active = true ORDER BY priority ASC');
        const rules = rulesRes.rows;

        // 2. Build Context (e.g. recent history)
        // Check last 15 mins payments for this user
        const fifteenMinAgo = new Date(new Date().getTime() - 15 * 60 * 1000);
        const historyRes = await client.query(
            "SELECT * FROM events WHERE user_id = $1 AND event_type = 'PAYMENT' AND timestamp > $2",
            [event.user_id, fifteenMinAgo]
        );
        const payments_15min_count = historyRes.rows.length;

        const context = {
            payments_15min_count
        };

        // 3. Evaluate Rules
        const triggeredRules = [];
        for (const rule of rules) {
            if (evaluateCondition(rule.condition, event, context)) {
                triggeredRules.push(rule);
            }
        }

        let decision = null;

        if (triggeredRules.length > 0) {
            triggeredRules.sort((a, b) => a.priority - b.priority);
            const selectedRule = triggeredRules[0];
            const selectedAction = selectedRule.action;

            const otherActions = new Set();
            for (let k = 1; k < triggeredRules.length; k++) {
                if (triggeredRules[k].action !== selectedAction) {
                    otherActions.add(triggeredRules[k].action);
                }
            }

            // 4. Create Decision Record
            const decisionId = `D-${Math.floor(100000 + Math.random() * 900000)}`;
            // Force Turkey Time (UTC+3) for demo purposes
            const timestamp = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

            await client.query(
                'INSERT INTO decisions (decision_id, user_id, triggered_rules, selected_action, suppressed_actions, timestamp) VALUES ($1, $2, $3, $4, $5, $6)',
                [
                    decisionId,
                    event.user_id,
                    triggeredRules.map(r => r.rule_id).join('|'),
                    selectedAction,
                    Array.from(otherActions).join('|'),
                    timestamp
                ]
            );

            decision = {
                decision_id: decisionId,
                selected_action: selectedAction,
                triggered_rules: triggeredRules.map(r => r.rule_id)
            };

            // 5. Execute Action (Generate Fraud Case / Notification)
            if (selectedAction === 'OPEN_FRAUD_CASE' || selectedAction === 'TEMPORARY_BLOCK' || selectedAction === 'FORCE_2FA' || selectedAction === 'PAYMENT_REVIEW') {
                // Check if open case exists? For simplicity, always open new if high priority
                const caseId = `FC-${Math.floor(1000 + Math.random() * 9000)}`;
                await client.query(
                    'INSERT INTO fraud_cases (case_id, user_id, opened_by, case_type, status, opened_at, priority) VALUES ($1, $2, $3, $4, $5, $6, $7)',
                    [caseId, event.user_id, 'RULE_ENGINE', 'SYSTEM_GENERATED', 'OPEN', timestamp, 'HIGH']
                );

                // Add Action Log
                await client.query(
                    'INSERT INTO case_actions (action_id, case_id, action_type, actor, note, timestamp) VALUES ($1, $2, $3, $4, $5, $6)',
                    [`CA-${Math.floor(10000 + Math.random() * 90000)}`, caseId, selectedAction, 'SYSTEM', `Triggered by ${selectedRule.rule_id}`, timestamp]
                );
            }

            if (selectedAction === 'FORCE_2FA' || selectedAction === 'TEMPORARY_BLOCK') {
                // Generate Notification using generated Action ID logic or just direct insert
                await client.query(
                    'INSERT INTO bip_notifications (notification_id, user_id, channel, message, sent_at) VALUES ($1, $2, $3, $4, $5)',
                    [`N-${Math.floor(1000 + Math.random() * 9000)}`, event.user_id, 'BIP', `Action taken: ${selectedAction}`, timestamp]
                );
            }

            // 6. Update User Risk Profile (Cumulative)
            let currentEventScore = 0;
            let signals = triggeredRules.map(r => r.rule_id);

            switch (selectedAction) {
                case 'FORCE_2FA': currentEventScore = 50; break;
                case 'TEMPORARY_BLOCK':
                case 'OPEN_FRAUD_CASE': currentEventScore = 40; break;
                case 'PAYMENT_REVIEW': currentEventScore = 20; break;
                case 'ANOMALY_ALERT': currentEventScore = 10; break;
                default: currentEventScore = 5;
            }

            // Fetch existing profile to accumulate
            const existingProfileRes = await client.query('SELECT * FROM risk_profiles WHERE user_id = $1', [event.user_id]);
            const existingProfile = existingProfileRes.rows[0] || { risk_score: 0, signals: '' };

            let newScore = Math.min((existingProfile.risk_score || 0) + currentEventScore, 100);

            // Determine level based on TOTAL score
            let newLevel = 'LOW';
            if (newScore >= 90) newLevel = 'CRITICAL';
            else if (newScore >= 70) newLevel = 'HIGH';
            else if (newScore >= 40) newLevel = 'MEDIUM';

            // Merge signals
            const existingSignals = existingProfile.signals ? existingProfile.signals.split('|') : [];
            const allSignals = Array.from(new Set([...existingSignals, ...signals])).join('|');

            await client.query(
                `INSERT INTO risk_profiles (user_id, risk_score, risk_level, signals) 
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (user_id) DO UPDATE SET risk_score = $2, risk_level = $3, signals = $4`,
                [event.user_id, newScore, newLevel, allSignals]
            );

        }

        await client.query('COMMIT');

        // CSV REGENERATION (Requested feature)
        try {
            const fs = require('fs');
            const path = require('path');
            const allDecisionsRes = await client.query('SELECT * FROM decisions ORDER BY timestamp ASC');
            const csvHeader = 'decision_id,user_id,triggered_rules,selected_action,suppressed_actions,timestamp\n';
            const csvRows = allDecisionsRes.rows.map(d =>
                `${d.decision_id},${d.user_id},${d.triggered_rules},${d.selected_action},${d.suppressed_actions || ''},${new Date(d.timestamp).toISOString()}`
            ).join('\n');

            const outputPath = path.join(__dirname, '../../outputs/decisions.csv');
            if (!fs.existsSync(path.dirname(outputPath))) {
                fs.mkdirSync(path.dirname(outputPath), { recursive: true });
            }
            fs.writeFileSync(outputPath, csvHeader + csvRows);
        } catch (csvErr) {
            console.error('Error generating CSV:', csvErr);
        }

        return decision;

    } catch (e) {
        await client.query('ROLLBACK');
        console.error('Error processing event:', e);
        throw e;
    } finally {
        client.release();
    }
}

module.exports = { processEvent };
