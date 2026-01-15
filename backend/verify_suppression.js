
const { processEvent } = require('./src/ruleEngine');
const { pool } = require('./src/db');

async function runTest() {
    try {
        console.log("--- Starting Suppression Test ---");

        // 0. Ensure U_TEST exists
        await pool.query("INSERT INTO users (user_id) VALUES ('U_TEST') ON CONFLICT DO NOTHING");

        async function triggerEvent(overrides) {
            const eventId = `EV-TEST-${Date.now()}-${Math.random()}`;
            const timestamp = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
            const event = {
                event_id: eventId,
                user_id: 'U_TEST',
                service: 'Paycell',
                event_type: 'PAYMENT',
                value: 2000,
                unit: 'TRY',
                meta: 'merchant=GiftCards',
                timestamp: timestamp,
                ...overrides
            };

            await pool.query(
                'INSERT INTO events (event_id, user_id, service, event_type, value, unit, meta, timestamp) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
                [event.event_id, event.user_id, event.service, event.event_type, event.value, event.unit, event.meta, event.timestamp]
            );

            return await processEvent(event);
        }

        // 1. Clear previous events for U_TEST to reset counters
        await pool.query("DELETE FROM events WHERE user_id = 'U_TEST'");
        await pool.query("DELETE FROM decisions WHERE user_id = 'U_TEST'");

        // 2. Trigger FIRST event (to increment count for RR-03)
        // RR-03 needs count >= 2.
        await triggerEvent({});
        console.log("Event 1 processed.");

        // 3. Trigger SECOND event (Now count >= 2)
        // Should trigger RR-02 (Pri 3) AND RR-03 (Pri 2)
        // Winner should be RR-03 (TEMPORARY_BLOCK)
        // Suppressed should be RR-02 (PAYMENT_REVIEW)
        const decision = await triggerEvent({});

        console.log("--- Decision Result ---");
        console.log("Decision ID:", decision.decision_id);
        console.log("Triggered:", decision.triggered_rules);
        console.log("Selected:", decision.selected_action);

        // Fetch from DB to see suppressed
        const dbRes = await pool.query("SELECT * FROM decisions WHERE decision_id = $1", [decision.decision_id]);
        console.log("DB Row Suppressed:", dbRes.rows[0].suppressed_actions);

    } catch (e) {
        console.error(e);
    } finally {
        pool.end();
    }
}

runTest();
