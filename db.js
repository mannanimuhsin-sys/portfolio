'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'portfolio.db');

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    heading TEXT NOT NULL DEFAULT '',
    short_description TEXT NOT NULL DEFAULT '',
    full_description TEXT NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    cover_image TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Web Application',
    technologies TEXT NOT NULL DEFAULT '[]',
    live_url TEXT NOT NULL DEFAULT '',
    github_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
    is_featured INTEGER NOT NULL DEFAULT 0,
    display_order INTEGER NOT NULL DEFAULT 0,
    banner_theme TEXT NOT NULL DEFAULT 'emerald',
    banner_icon TEXT NOT NULL DEFAULT 'fa-solid fa-layer-group',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
    id TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
);
`);

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
}

function verifyPasswordHash(password, storedHash) {
    if (!storedHash || typeof storedHash !== 'string') return false;
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const [, salt, originalHex] = parts;
    const derivedBuf = crypto.scryptSync(String(password), salt, 64);
    const originalBuf = Buffer.from(originalHex, 'hex');
    if (derivedBuf.length !== originalBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

function getSetting(key) {
    const stmt = db.prepare('SELECT value FROM admin_settings WHERE key = ?');
    const row = stmt.get(key);
    return row ? row.value : null;
}

function setSetting(key, value) {
    const stmt = db.prepare(`
        INSERT INTO admin_settings (key, value, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    stmt.run(key, String(value));
}

function getAdminPasswordHash() {
    const dbHash = getSetting('admin_password_hash');
    if (dbHash) return dbHash;
    if (process.env.ADMIN_PASSWORD_HASH) {
        return process.env.ADMIN_PASSWORD_HASH;
    }
    return null;
}

function syncInitialAdminHashFromEnv() {
    const existing = getSetting('admin_password_hash');
    if (!existing && process.env.ADMIN_PASSWORD_HASH) {
        setSetting('admin_password_hash', process.env.ADMIN_PASSWORD_HASH);
    } else if (!existing && process.env.ADMIN_INITIAL_PASSWORD) {
        setSetting('admin_password_hash', hashPassword(process.env.ADMIN_INITIAL_PASSWORD));
    }
}

function seedInitialProjectsIfEmpty() {
    const countRow = db.prepare('SELECT COUNT(*) AS count FROM projects').get();
    if (countRow.count > 0) return;

    const initialProjects = [
        {
            name: 'Madrasa Management System',
            heading: 'Digital Academic & Attendance Administration',
            short_description: 'A comprehensive digital system designed for managing madrasa student records, attendance tracking, academic results, and administrative workflows.',
            full_description: 'A tailored web application built specifically for Madrasa institutions to streamline day-to-day academic administration. Features structured student record management, daily attendance tracking, exam result publishing, class organization, and responsive mobile access for teachers and administrators.',
            logo_url: '',
            cover_image: '',
            category: 'Web Application',
            technologies: ['HTML5', 'CSS3', 'JavaScript', 'Web App'],
            live_url: 'https://mannanimuhsin-sys.github.io/madrasa/',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 1,
            banner_theme: 'emerald',
            banner_icon: 'fa-solid fa-school-flag'
        },
        {
            name: 'MILAD FEST Portal',
            heading: 'Cultural Event Scheduling & Live Scoring Platform',
            short_description: 'An interactive digital application for managing Milad Fest cultural competitions, live event scheduling, score calculation, and notifications.',
            full_description: 'An interactive web portal engineered for cultural festivals and Madrasa competitions. Supports multi-category event scheduling, automated point and grade tallying, participant tracking, real-time leaderboard updates, and instant public result announcements hosted on Vercel.',
            logo_url: '',
            cover_image: '',
            category: 'Event Management',
            technologies: ['Interactive App', 'Web Portal', 'Vercel'],
            live_url: 'https://milad-un-nabi.vercel.app/',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 2,
            banner_theme: 'blue',
            banner_icon: 'fa-solid fa-star-and-crescent'
        },
        {
            name: 'Digital Library Management System',
            heading: 'Full-Stack Inventory & Borrowing Automation',
            short_description: 'A full-featured digital library platform featuring automated book inventory control, borrowing approvals, member registration, and search filters.',
            full_description: 'An enterprise-grade Python and Django library administration platform designed for educational institutions. Includes ISBN/catalog indexing, automated circulation and due-date tracking, member approval workflows, role-based access, and relational SQLite/PostgreSQL persistence.',
            logo_url: '',
            cover_image: '',
            category: 'Python / Django',
            technologies: ['Python', 'Django', 'SQLite/PostgreSQL'],
            live_url: '',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 3,
            banner_theme: 'amber',
            banner_icon: 'fa-solid fa-book-bookmark'
        },
        {
            name: 'FESTIVA',
            heading: 'FESTIVA – Smart Fest Management Platform',
            short_description: 'A comprehensive web-based festival management platform to digitally organize educational festivals, programs, teams, live scoreboards, posters, and championship standings.',
            full_description: 'FESTIVA is a comprehensive, professional web-based festival management platform designed to digitally organize and manage educational festivals, competitions, and institutional events.\n\nIt provides a centralized platform for students, teachers, parents, and the public to access festival schedules and published results online.\n\nKey Features:\n• Program Management: Organize and categorize competition programs and track program-wise results.\n• Student Management: Manage participating students, individual achievements, and student-wise results.\n• Team Management: Create and manage teams, monitor performance, and display team-wise scores and rankings.\n• Live Results & Scoreboard: Publish real-time competition results with student-wise, team-wise, and program-wise scores.\n• Poster Management: Upload and publish official festival posters, announcements, and event updates.\n• Championship Section: Track overall championship points, leading teams, and live championship standings.',
            logo_url: '',
            cover_image: '',
            category: 'Fest Management',
            technologies: ['Live Scoreboard', 'Team Rankings', 'Program & Poster Mgmt', 'Vercel'],
            live_url: 'https://festiva-muhsin.vercel.app/',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 4,
            banner_theme: 'indigo',
            banner_icon: 'fa-solid fa-trophy'
        }
    ];

    const insert = db.prepare(`
        INSERT INTO projects (
            name, heading, short_description, full_description,
            logo_url, cover_image, category, technologies,
            live_url, github_url, status, is_featured, display_order,
            banner_theme, banner_icon
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of initialProjects) {
        insert.run(
            p.name,
            p.heading,
            p.short_description,
            p.full_description,
            p.logo_url,
            p.cover_image,
            p.category,
            JSON.stringify(p.technologies),
            p.live_url,
            p.github_url,
            p.status,
            p.is_featured,
            p.display_order,
            p.banner_theme,
            p.banner_icon
        );
    }
    exportPublicProjectsJson();
}

function exportPublicProjectsJson() {
    try {
        const projects = listProjects({ includeDrafts: false });
        const outPath = path.join(__dirname, 'projects.json');
        fs.writeFileSync(outPath, JSON.stringify({ projects }, null, 2) + '\n', 'utf8');
    } catch {
        // ignore export write failures in read-only environments
    }
}

function normalizeProjectRow(row) {
    if (!row) return null;
    let technologies = [];
    try {
        const parsed = JSON.parse(row.technologies || '[]');
        if (Array.isArray(parsed)) {
            technologies = parsed.map(t => String(t).trim()).filter(Boolean);
        }
    } catch {
        technologies = String(row.technologies || '')
            .split(',')
            .map(t => t.trim())
            .filter(Boolean);
    }
    return {
        id: row.id,
        name: row.name,
        heading: row.heading || '',
        short_description: row.short_description || '',
        full_description: row.full_description || '',
        logo_url: row.logo_url || '',
        cover_image: row.cover_image || '',
        category: row.category || 'Web Application',
        technologies,
        live_url: row.live_url || '',
        github_url: row.github_url || '',
        status: row.status === 'draft' ? 'draft' : 'published',
        is_featured: Boolean(row.is_featured),
        display_order: Number(row.display_order) || 0,
        banner_theme: row.banner_theme || 'emerald',
        banner_icon: row.banner_icon || 'fa-solid fa-layer-group',
        created_at: row.created_at,
        updated_at: row.updated_at
    };
}

function listProjects({ includeDrafts = false } = {}) {
    const sql = includeDrafts
        ? 'SELECT * FROM projects ORDER BY display_order ASC, id ASC'
        : "SELECT * FROM projects WHERE status = 'published' ORDER BY display_order ASC, id ASC";
    const rows = db.prepare(sql).all();
    return rows.map(normalizeProjectRow);
}

function getProjectById(id) {
    const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(Number(id));
    return normalizeProjectRow(row);
}

function parseTechnologies(value) {
    if (Array.isArray(value)) {
        return value.map(t => String(t).trim()).filter(Boolean);
    }
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.startsWith('[')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) {
                    return parsed.map(t => String(t).trim()).filter(Boolean);
                }
            } catch {
                // fall through
            }
        }
        return trimmed.split(',').map(t => t.trim()).filter(Boolean);
    }
    return [];
}

function createProject(data) {
    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(display_order), 0) AS max_order FROM projects').get();
    const nextOrder = data.display_order !== undefined && data.display_order !== '' && !Number.isNaN(Number(data.display_order))
        ? Number(data.display_order)
        : Number(maxOrderRow.max_order) + 1;

    const technologies = parseTechnologies(data.technologies);
    const status = data.status === 'draft' ? 'draft' : 'published';
    const isFeatured = data.is_featured ? 1 : 0;

    const stmt = db.prepare(`
        INSERT INTO projects (
            name, heading, short_description, full_description,
            logo_url, cover_image, category, technologies,
            live_url, github_url, status, is_featured, display_order,
            banner_theme, banner_icon, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `);

    const info = stmt.run(
        String(data.name || '').trim(),
        String(data.heading || '').trim(),
        String(data.short_description || '').trim(),
        String(data.full_description || '').trim(),
        String(data.logo_url || '').trim(),
        String(data.cover_image || '').trim(),
        String(data.category || 'Web Application').trim() || 'Web Application',
        JSON.stringify(technologies),
        String(data.live_url || '').trim(),
        String(data.github_url || '').trim(),
        status,
        isFeatured,
        nextOrder,
        String(data.banner_theme || 'emerald').trim() || 'emerald',
        String(data.banner_icon || 'fa-solid fa-layer-group').trim() || 'fa-solid fa-layer-group'
    );

    exportPublicProjectsJson();
    return getProjectById(info.lastInsertRowid);
}

function updateProject(id, data) {
    const existing = getProjectById(id);
    if (!existing) return null;

    const technologies = data.technologies !== undefined
        ? parseTechnologies(data.technologies)
        : existing.technologies;

    const status = data.status !== undefined
        ? (data.status === 'draft' ? 'draft' : 'published')
        : existing.status;

    const isFeatured = data.is_featured !== undefined
        ? (data.is_featured ? 1 : 0)
        : (existing.is_featured ? 1 : 0);

    const displayOrder = data.display_order !== undefined && data.display_order !== '' && !Number.isNaN(Number(data.display_order))
        ? Number(data.display_order)
        : existing.display_order;

    const stmt = db.prepare(`
        UPDATE projects SET
            name = ?,
            heading = ?,
            short_description = ?,
            full_description = ?,
            logo_url = ?,
            cover_image = ?,
            category = ?,
            technologies = ?,
            live_url = ?,
            github_url = ?,
            status = ?,
            is_featured = ?,
            display_order = ?,
            banner_theme = ?,
            banner_icon = ?,
            updated_at = datetime('now')
        WHERE id = ?
    `);

    stmt.run(
        data.name !== undefined ? String(data.name).trim() : existing.name,
        data.heading !== undefined ? String(data.heading).trim() : existing.heading,
        data.short_description !== undefined ? String(data.short_description).trim() : existing.short_description,
        data.full_description !== undefined ? String(data.full_description).trim() : existing.full_description,
        data.logo_url !== undefined ? String(data.logo_url).trim() : existing.logo_url,
        data.cover_image !== undefined ? String(data.cover_image).trim() : existing.cover_image,
        data.category !== undefined ? (String(data.category).trim() || 'Web Application') : existing.category,
        JSON.stringify(technologies),
        data.live_url !== undefined ? String(data.live_url).trim() : existing.live_url,
        data.github_url !== undefined ? String(data.github_url).trim() : existing.github_url,
        status,
        isFeatured,
        displayOrder,
        data.banner_theme !== undefined ? (String(data.banner_theme).trim() || 'emerald') : existing.banner_theme,
        data.banner_icon !== undefined ? (String(data.banner_icon).trim() || 'fa-solid fa-layer-group') : existing.banner_icon,
        Number(id)
    );

    exportPublicProjectsJson();
    return getProjectById(id);
}

function deleteProject(id) {
    const existing = getProjectById(id);
    if (!existing) return false;
    db.prepare('DELETE FROM projects WHERE id = ?').run(Number(id));
    exportPublicProjectsJson();
    return true;
}

function reorderProjects(orderedIds) {
    const updateStmt = db.prepare("UPDATE projects SET display_order = ?, updated_at = datetime('now') WHERE id = ?");
    db.exec('BEGIN');
    try {
        orderedIds.forEach((id, index) => {
            updateStmt.run(index + 1, Number(id));
        });
        db.exec('COMMIT');
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }
    exportPublicProjectsJson();
    return listProjects({ includeDrafts: true });
}

function createSession(ttlMs = 24 * 60 * 60 * 1000) {
    const now = Date.now();
    // Prune expired sessions
    db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(now);
    const id = crypto.randomBytes(32).toString('hex');
    const expiresAt = now + ttlMs;
    db.prepare('INSERT INTO admin_sessions (id, expires_at, created_at) VALUES (?, ?, ?)').run(id, expiresAt, now);
    return { id, expiresAt };
}

function getValidSession(id) {
    if (!id) return null;
    const now = Date.now();
    const row = db.prepare('SELECT id, expires_at, created_at FROM admin_sessions WHERE id = ?').get(id);
    if (!row) return null;
    if (row.expires_at <= now) {
        db.prepare('DELETE FROM admin_sessions WHERE id = ?').run(id);
        return null;
    }
    return row;
}

function deleteSession(id) {
    if (!id) return;
    db.prepare('DELETE FROM admin_sessions WHERE id = ?').run(id);
}

function deleteAllSessionsExcept(keepId) {
    if (keepId) {
        db.prepare('DELETE FROM admin_sessions WHERE id != ?').run(keepId);
    } else {
        db.prepare('DELETE FROM admin_sessions').run();
    }
}

module.exports = {
    db,
    hashPassword,
    verifyPasswordHash,
    getSetting,
    setSetting,
    getAdminPasswordHash,
    syncInitialAdminHashFromEnv,
    seedInitialProjectsIfEmpty,
    listProjects,
    getProjectById,
    createProject,
    updateProject,
    deleteProject,
    reorderProjects,
    createSession,
    getValidSession,
    deleteSession,
    deleteAllSessionsExcept,
    exportPublicProjectsJson
};
