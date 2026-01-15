const fs = require('fs');
const path = require('path');
const { pool } = require('../src/db');

const OUTPUT_FILE = path.join(__dirname, '../../outputs/decisions.csv');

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
        return fun(service, event_type, value, event.metaRaw, payments_15min_count);
    } catch (e) {
        console.error(`Error evaluating rule: ${condition}`, e);
        return false;
    }
}

const runRuleEngine = async () => {
    const client = await pool.connect();
    try {
        console.log('Fetching data...');
        const rulesRes = await client.query('SELECT * FROM risk_rules WHERE is_active = true ORDER BY priority ASC');
        const eventsRes = await client.query('SELECT * FROM events ORDER BY timestamp ASC');

        const rules = rulesRes.rows;
        const events = eventsRes.rows;

        const eventsByUser = events.reduce((acc, e) => {
            if (!acc[e.user_id]) acc[e.user_id] = [];
            acc[e.user_id].push({
                ...e,
                timestampDate: new Date(e.timestamp),
                metaObj: parseMeta(e.meta),
                metaRaw: e.meta || ''
            });
            return acc;
        }, {});

        const decisions = [];
        let decisionCounter = 2000;

        // DB Transaction for inserts
        await client.query('BEGIN');

        // Truncate tables to ensure clean slate matching the batch simulation nature
        await client.query('TRUNCATE TABLE decisions, risk_profiles, fraud_cases, case_actions, bip_notifications RESTART IDENTITY CASCADE');

        for (const userId in eventsByUser) {
            const userEvents = eventsByUser[userId];
            userEvents.sort((a, b) => a.timestampDate - b.timestampDate);

            for (let i = 0; i < userEvents.length; i++) {
                const currentEvent = userEvents[i];
                const fifteenMinAgo = new Date(currentEvent.timestampDate.getTime() - 15 * 60 * 1000);

                let paymentsCount = 0;
                for (let j = i; j >= 0; j--) {
                    const prev = userEvents[j];
                    if (prev.timestampDate < fifteenMinAgo) break;
                    if (prev.event_type === 'PAYMENT') {
                        paymentsCount++;
                    }
                }

                const context = {
                    payments_15min_count: paymentsCount
                };

                const triggeredRules = [];
                for (const rule of rules) {
                    if (evaluateCondition(rule.condition, currentEvent, context)) {
                        triggeredRules.push(rule);
                    }
                }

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

                    decisionCounter++;
                    const decision = {
                        decision_id: `D-${decisionCounter}`,
                        user_id: userId,
                        triggered_rules: triggeredRules.map(r => r.rule_id).join('|'),
                        selected_action: selectedAction,
                        suppressed_actions: Array.from(otherActions).join('|'),
                        timestamp: currentEvent.timestampDate.toISOString()
                    };
                    decisions.push(decision);
                }
            }
        }

        // Filter to keep only the latest decision per user
        const latestDecisionsMap = new Map();
        decisions.forEach(d => {
            const existing = latestDecisionsMap.get(d.user_id);
            if (!existing || new Date(d.timestamp) > new Date(existing.timestamp)) {
                latestDecisionsMap.set(d.user_id, d);
            }
        });

        const finalDecisions = Array.from(latestDecisionsMap.values());
        finalDecisions.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        console.log(`Generated ${finalDecisions.length} latest decisions (unique users).`);

        // Generate Fraud Cases and Actions from Decisions
        const cases = [];
        const actions = [];
        let caseCounter = 3000;
        let actionCounter = 4000;

        // Process final decisions to create higher level objects AND insert decisions into DB
        for (const d of finalDecisions) {

            // Insert Decision (Unique per user now)
            await client.query(
                'INSERT INTO decisions (decision_id, user_id, triggered_rules, selected_action, suppressed_actions, timestamp) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (decision_id) DO NOTHING',
                [d.decision_id, d.user_id, d.triggered_rules, d.selected_action, d.suppressed_actions, d.timestamp]
            );

            let caseType = null;
            let status = 'OPEN';
            let priority = 'MEDIUM';

            // Map Actions to Case Types
            switch (d.selected_action) {
                case 'OPEN_FRAUD_CASE':
                    caseType = 'PAYMENT_FRAUD';
                    priority = 'HIGH';
                    break;
                case 'FORCE_2FA':
                    caseType = 'ACCOUNT_TAKEOVER';
                    priority = 'CRITICAL';
                    break;
                case 'PAYMENT_REVIEW':
                    caseType = 'SUSPICIOUS_ACTIVITY';
                    priority = 'MEDIUM';
                    break;
                case 'ANOMALY_ALERT':
                    caseType = 'DATA_ANOMALY';
                    priority = 'LOW';
                    break;
                case 'TEMPORARY_BLOCK':
                    caseType = 'BLOCK_REVIEW';
                    priority = 'HIGH';
                    break;
                default:
                    break;
            }

            if (caseType) {
                caseCounter++;
                const caseId = `FC-${caseCounter}`;
                cases.push({
                    case_id: caseId,
                    user_id: d.user_id,
                    opened_by: 'RULE_ENGINE',
                    case_type: caseType,
                    status: status,
                    opened_at: d.timestamp,
                    priority: priority
                });

                // Insert Case
                await client.query(
                    'INSERT INTO fraud_cases (case_id, user_id, opened_by, case_type, status, opened_at, priority) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (case_id) DO NOTHING',
                    [caseId, d.user_id, 'RULE_ENGINE', caseType, status, d.timestamp, priority]
                );

                // Generate Primary Action
                actionCounter++;
                const action1 = {
                    action_id: `CA-${actionCounter}`,
                    case_id: caseId,
                    action_type: d.selected_action,
                    actor: 'SYSTEM',
                    note: `Automatically triggered by rules: ${d.triggered_rules}`,
                    timestamp: new Date(new Date(d.timestamp).getTime() + 60000).toISOString() // +1 min
                };
                actions.push(action1);

                await client.query(
                    'INSERT INTO case_actions (action_id, case_id, action_type, actor, note, timestamp) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (action_id) DO NOTHING',
                    [action1.action_id, action1.case_id, action1.action_type, action1.actor, action1.note, action1.timestamp]
                );

                // Special Rule: TEMPORARY_BLOCK or FORCE_2FA -> Extra BIP_NOTIFY action
                if (d.selected_action === 'TEMPORARY_BLOCK' || d.selected_action === 'FORCE_2FA') {
                    actionCounter++;
                    const action2 = {
                        action_id: `CA-${actionCounter}`,
                        case_id: caseId,
                        action_type: 'BIP_NOTIFY',
                        actor: 'SYSTEM',
                        note: 'User notified to verify activity',
                        timestamp: new Date(new Date(d.timestamp).getTime() + 120000).toISOString() // +2 mins
                    };
                    actions.push(action2);

                    await client.query(
                        'INSERT INTO case_actions (action_id, case_id, action_type, actor, note, timestamp) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (action_id) DO NOTHING',
                        [action2.action_id, action2.case_id, action2.action_type, action2.actor, action2.note, action2.timestamp]
                    );

                    // Also Insert Notification to bip_notifications
                    await client.query(
                        'INSERT INTO bip_notifications (notification_id, user_id, channel, message, sent_at) VALUES ($1, $2, $3, $4, $5)',
                        [`N-${actionCounter}`, d.user_id, 'BIP', action2.note, action2.timestamp]
                    );
                }
            }
        }

        console.log(`Generated and inserted ${cases.length} fraud cases and actions.`);

        // Generate Risk Profiles (Including ALL users)
        const eventsByUserKeys = Object.keys(eventsByUser);

        // Default everyone to NONE
        for (const uid of eventsByUserKeys) {
            await client.query(
                `INSERT INTO risk_profiles (user_id, risk_score, risk_level, signals) 
                 VALUES ($1, 0, 'NONE', 'NONE') 
                 ON CONFLICT (user_id) DO NOTHING`,
                [uid]
            );
        }

        // Update with actual risks from decisions
        for (const d of finalDecisions) {
            let score = 0;
            let level = 'LOW';
            let signals = [];

            const ruleslist = d.triggered_rules.split('|');

            ruleslist.forEach(rid => {
                switch (rid) {
                    case 'RR-01': signals.push('high_ip_risk_new_device'); break;
                    case 'RR-02': signals.push('high_amount_payment'); break;
                    case 'RR-03': signals.push('giftcard_burst'); break;
                    case 'RR-04': signals.push('chargeback'); break;
                    case 'RR-05': signals.push('night_high_usage'); break;
                    default: signals.push('unknown_risk');
                }
            });

            // Determine Score based on Action/Priority
            switch (d.selected_action) {
                case 'FORCE_2FA': // Prio 1
                    score = 90;
                    level = 'HIGH';
                    break;
                case 'TEMPORARY_BLOCK': // Prio 2
                case 'OPEN_FRAUD_CASE': // Prio 2
                    score = 80;
                    level = 'HIGH';
                    break;
                case 'PAYMENT_REVIEW': // Prio 3
                    score = 70;
                    level = 'MEDIUM';
                    break;
                case 'ANOMALY_ALERT': // Prio 4
                    score = 45;
                    level = 'LOW';
                    break;
                default:
                    score = 30; // Default low risk
                    level = 'LOW';
            }

            await client.query(
                `INSERT INTO risk_profiles (user_id, risk_score, risk_level, signals) 
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (user_id) DO UPDATE SET risk_score = EXCLUDED.risk_score, risk_level = EXCLUDED.risk_level, signals = EXCLUDED.signals`,
                [d.user_id, score, level, signals.join('|')]
            );
        }

        await client.query('COMMIT');
        console.log('Successfully populated database with calculated risks and decisions.');

        // RESTORE CSV OUTPUTS (User Request)
        console.log('Writing outputs to CSV files...');

        // 1. decisions.csv
        const decisionsHeader = 'decision_id,user_id,triggered_rules,selected_action,suppressed_actions,timestamp\n';
        const decisionsCsv = finalDecisions.map(d =>
            `${d.decision_id},${d.user_id},${d.triggered_rules},${d.selected_action},${d.suppressed_actions},${d.timestamp}`
        ).join('\n');
        fs.writeFileSync(path.join(__dirname, '../../outputs/decisions.csv'), decisionsHeader + decisionsCsv);

        // 2. fraud_cases.csv
        const casesHeader = 'case_id,user_id,opened_by,case_type,status,opened_at,priority\n';
        const casesCsv = cases.map(c =>
            `${c.case_id},${c.user_id},${c.opened_by},${c.case_type},${c.status},${c.opened_at},${c.priority}`
        ).join('\n');
        fs.writeFileSync(path.join(__dirname, '../../outputs/fraud_cases.csv'), casesHeader + casesCsv);

        // 3. case_actions.csv
        const actionsHeader = 'action_id,case_id,action_type,actor,note,timestamp\n';
        const actionsCsv = actions.map(a =>
            `${a.action_id},${a.case_id},${a.action_type},${a.actor},"${a.note}",${a.timestamp}`
        ).join('\n');
        fs.writeFileSync(path.join(__dirname, '../../outputs/case_actions.csv'), actionsHeader + actionsCsv);

        // 4. risk_profiles.csv (Wait, we need to fetch all profiles we just inserted/updated or assume from memory)
        // Since we did explicit inserts for "eventsByUser", let's reconstruct or just fetch from DB to be accurate.
        // For speed/simplicity here, let's just fetch everything from DB risk_profiles to write.
        const profilesRes = await client.query('SELECT * FROM risk_profiles');
        const profilesHeader = 'user_id,risk_score,risk_level,signals\n';
        const profilesCsv = profilesRes.rows.map(p =>
            `${p.user_id},${p.risk_score},${p.risk_level},${p.signals}`
        ).join('\n');
        fs.writeFileSync(path.join(__dirname, '../../outputs/risk_profiles.csv'), profilesHeader + profilesCsv);

        console.log('CSV outputs generated in /outputs folder.');

    } catch (e) {
        console.error('Error running rule engine:', e);
    } finally {
        client.release();
        if (require.main === module) {
            await pool.end();
        }
    }
}

if (require.main === module) {
    runRuleEngine();
}

module.exports = { runRuleEngine };
