const fs = require('fs');
const path = require('path');
const { pool } = require('../src/db');

const OUTPUT_FILE = path.join(__dirname, '../../outputs/fraud_cases.csv');

async function exportCases() {
    const client = await pool.connect();
    try {
        const res = await client.query('SELECT * FROM fraud_cases ORDER BY opened_at DESC');
        const rows = res.rows;

        if (rows.length === 0) {
            console.log('No fraud cases to export.');
            return;
        }

        const headers = Object.keys(rows[0]).join(',');
        const csvContent = [headers];

        rows.forEach(row => {
            const values = Object.values(row).map(val => {
                if (val instanceof Date) return val.toISOString();
                if (val === null || val === undefined) return '';
                // Handle commas in content by quoting if necessary
                const str = String(val);
                return str.includes(',') ? `"${str}"` : str;
            });
            csvContent.push(values.join(','));
        });

        fs.writeFileSync(OUTPUT_FILE, csvContent.join('\n'));
        console.log(`Exported ${rows.length} fraud cases to ${OUTPUT_FILE}`);

    } catch (e) {
        console.error('Error exporting fraud cases:', e);
    } finally {
        client.release();
        await pool.end();
    }
}

exportCases();
