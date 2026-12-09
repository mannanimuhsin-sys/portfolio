'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { hashPassword, setSetting } = require('../db');

const envPath = path.join(__dirname, '..', '.env');

function promptHidden(question) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer.trim());
        });
    });
}

async function main() {
    let password = process.argv[2] ? String(process.argv[2]).trim() : '';
    if (!password) {
        password = await promptHidden('Enter admin password to configure: ');
    }
    if (!password || password.length < 4) {
        console.error('Password must be at least 4 characters.');
        process.exit(1);
    }

    const passwordHash = hashPassword(password);
    const sessionSecret = crypto.randomBytes(32).toString('hex');

    let envContent = '';
    if (fs.existsSync(envPath)) {
        envContent = fs.readFileSync(envPath, 'utf8');
    }

    const lines = envContent ? envContent.split(/\r?\n/) : [];
    const envMap = new Map();
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
            envMap.set(trimmed.slice(0, eqIdx).trim(), trimmed.slice(eqIdx + 1).trim());
        }
    }

    if (!envMap.has('PORT')) envMap.set('PORT', '3000');
    if (!envMap.has('SESSION_SECRET') || envMap.get('SESSION_SECRET') === 'replace-with-a-long-random-hex-secret') {
        envMap.set('SESSION_SECRET', sessionSecret);
    }
    envMap.set('ADMIN_PASSWORD_HASH', passwordHash);
    if (!envMap.has('ALLOWED_ORIGINS')) {
        envMap.set('ALLOWED_ORIGINS', 'http://localhost:3000,https://mannanimuhsin-sys.github.io');
    }

    const output = Array.from(envMap.entries()).map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
    fs.writeFileSync(envPath, output, 'utf8');

    setSetting('admin_password_hash', passwordHash);
    console.log('Admin credentials configured securely in .env and SQLite database.');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
