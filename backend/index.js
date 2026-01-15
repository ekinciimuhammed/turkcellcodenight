require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { query } = require('./src/db');

const app = express();
const PORT = process.env.PORT || 3000;

const { runRuleEngine } = require('./scripts/runRuleEngine');

app.use(cors());
app.use(express.json());

// API Routes

// Ingest Event (Real-time or Manual)
app.post('/api/events', async (req, res) => {
    try {
        const event = req.body;
        // Basic validation
        if (!event.user_id || !event.event_type) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // 1. Save Event
        const eventId = event.event_id || `EV-${Math.floor(1000 + Math.random() * 9000)}`;
        // Use provided timestamp or default to now (Turkey time offset for demo consistency with runRuleEngine)
        const timestamp = event.timestamp || new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

        await query(
            'INSERT INTO events (event_id, user_id, service, event_type, value, unit, meta, timestamp) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
            [eventId, event.user_id, event.service, event.event_type, event.value, event.unit, event.meta, timestamp]
        );

        // 2. Trigger Full Rule Engine Recalculation
        console.log('Event added. Triggering rule engine...');
        await runRuleEngine();

        res.json({ success: true, event_id: eventId, message: 'Event added and rules re-evaluated.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update Existing Event
app.put('/api/events/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { value, meta, timestamp } = req.body;

        // Build dynamic update query
        const updates = [];
        const values = [];
        let idx = 1;

        if (value !== undefined) {
            updates.push(`value = $${idx++}`);
            values.push(value);
        }
        if (meta !== undefined) {
            updates.push(`meta = $${idx++}`);
            values.push(meta);
        }
        if (timestamp !== undefined) {
            updates.push(`timestamp = $${idx++}`);
            values.push(timestamp);
        }

        if (updates.length > 0) {
            values.push(id);
            await query(
                `UPDATE events SET ${updates.join(', ')} WHERE event_id = $${idx}`,
                values
            );

            // Trigger Full Rule Engine Recalculation
            console.log('Event updated. Triggering rule engine...');
            await runRuleEngine();
        }

        res.json({ success: true, message: 'Event updated and rules re-evaluated.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get all detailed decisions (audit log)
app.get('/api/decisions', async (req, res) => {
    try {
        const result = await query('SELECT * FROM decisions ORDER BY timestamp DESC LIMIT 50');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get all users with their risk profiles joined
app.get('/api/users', async (req, res) => {
    try {
        const result = await query(`
            SELECT u.*, rp.risk_score, rp.risk_level, rp.signals 
            FROM users u
            LEFT JOIN risk_profiles rp ON u.user_id = rp.user_id 
            ORDER BY rp.risk_score DESC NULLS LAST, u.user_id
        `);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get specific user risk profile
app.get('/api/users/:id/risk-profile', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await query('SELECT * FROM risk_profiles WHERE user_id = $1', [id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Profile not found' });
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get all risk rules
app.get('/api/risk-rules', async (req, res) => {
    try {
        const result = await query('SELECT * FROM risk_rules ORDER BY priority ASC');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Create new risk rule
app.post('/api/risk-rules', async (req, res) => {
    try {
        const { rule_id, condition, action, priority, is_active } = req.body;
        await query(
            'INSERT INTO risk_rules (rule_id, condition, action, priority, is_active) VALUES ($1, $2, $3, $4, $5)',
            [rule_id, condition, action, priority, is_active]
        );
        console.log('Rule added. Triggering rule engine...');
        await runRuleEngine();
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update risk rule
app.put('/api/risk-rules/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { condition, action, priority, is_active } = req.body;
        await query(
            'UPDATE risk_rules SET condition = $1, action = $2, priority = $3, is_active = $4 WHERE rule_id = $5',
            [condition, action, priority, is_active, id]
        );
        console.log('Rule updated. Triggering rule engine...');
        await runRuleEngine();
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Delete risk rule
app.delete('/api/risk-rules/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await query('DELETE FROM risk_rules WHERE rule_id = $1', [id]);
        console.log('Rule deleted. Triggering rule engine...');
        await runRuleEngine();
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get all events
app.get('/api/events', async (req, res) => {
    try {
        const result = await query('SELECT * FROM events ORDER BY timestamp DESC LIMIT 100');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get all fraud cases
app.get('/api/fraud-cases', async (req, res) => {
    try {
        const result = await query('SELECT * FROM fraud_cases ORDER BY opened_at DESC');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update fraud case status
app.put('/api/fraud-cases/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { status, priority } = req.body;

        const updates = [];
        const values = [];
        let idx = 1;

        if (status) {
            if (!['OPEN', 'IN-PROGRESS', 'CLOSED'].includes(status)) {
                return res.status(400).json({ error: 'Invalid status' });
            }
            updates.push(`status = $${idx++}`);
            values.push(status);
        }

        if (priority) {
            if (!['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(priority)) {
                return res.status(400).json({ error: 'Invalid priority' });
            }
            updates.push(`priority = $${idx++}`);
            values.push(priority);
        }

        if (updates.length > 0) {
            values.push(id);
            await query(
                `UPDATE fraud_cases SET ${updates.join(', ')} WHERE case_id = $${idx}`,
                values
            );
        }

        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get fraud case history (actions)
app.get('/api/fraud-cases/:id/history', async (req, res) => {
    const { id } = req.params;
    try {
        const result = await query('SELECT * FROM case_actions WHERE case_id = $1 ORDER BY timestamp DESC', [id]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Simple stats
app.get('/api/stats', async (req, res) => {
    try {
        const usersCount = await query('SELECT COUNT(*) FROM users');
        const eventsCount = await query('SELECT COUNT(*) FROM events');
        const rulesCount = await query('SELECT COUNT(*) FROM risk_rules');
        const fraudCasesCount = await query('SELECT COUNT(*) FROM fraud_cases');
        const decisionsCount = await query('SELECT COUNT(*) FROM decisions');

        res.json({
            users: parseInt(usersCount.rows[0].count),
            events: parseInt(eventsCount.rows[0].count),
            rules: parseInt(rulesCount.rows[0].count),
            fraudCases: parseInt(fraudCasesCount.rows[0].count),
            decisions: parseInt(decisionsCount.rows[0].count)
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/', (req, res) => {
    res.send('Turkcell Risk Dashboard API is running.');
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
