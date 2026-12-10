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
            name: 'FESTIVA',
            heading: 'Smart Fest Management Platform',
            short_description: 'വിദ്യാർത്ഥികളുടെ മത്സരങ്ങൾ, ടീമുകൾ, പ്രോഗ്രാമുകൾ, ലൈവ് റിസൾട്ടുകൾ, സ്കോർബോർഡ്, പോസ്റ്ററുകൾ, ചാമ്പ്യൻഷിപ്പ് എന്നിവ നിയന്ത്രിക്കാനും പ്രസിദ്ധീകരിക്കാനുമുള്ള സമ്പൂർണ ഫെസ്റ്റ് മാനേജ്മെന്റ് പ്ലാറ്റ്ഫോം.',
            full_description: [
                'പ്രോഗ്രാം മാനേജ്മെന്റ്',
                'വിദ്യാർത്ഥികളുടെ റിസൾട്ടുകൾ',
                'ടീം മാനേജ്മെന്റ്',
                'ലൈവ് സ്കോർബോർഡ്',
                'പോസ്റ്റർ പ്രസിദ്ധീകരണം',
                'ചാമ്പ്യൻഷിപ്പ് പോയിന്റുകളും റാങ്കിങ്ങും'
            ].join('\n'),
            logo_url: 'assets/festiva-icon.jpg',
            cover_image: '',
            category: 'Fest Management',
            technologies: ['Web App', 'Live Scoreboard', 'Team Rankings', 'Vercel'],
            live_url: 'https://festiva-muhsin.vercel.app/',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 1,
            banner_theme: 'indigo',
            banner_icon: 'fa-solid fa-trophy'
        },
        {
            name: 'Madrasa Management System',
            heading: 'Digital Madrasa Administration',
            short_description: 'മദ്രസാ വിദ്യാർത്ഥികളുടെ വിവരങ്ങൾ, ഹാജർ, പരീക്ഷാ ഫലങ്ങൾ, അഡ്മിനിസ്ട്രേഷൻ എന്നിവ ഡിജിറ്റലായി കൈകാര്യം ചെയ്യാനുള്ള സമ്പൂർണ വെബ് ആപ്ലിക്കേഷൻ.',
            full_description: [
                'വിദ്യാർത്ഥികളുടെ പ്രൊഫൈലും രജിസ്ട്രേഷനും',
                'ദൈനംദിന ഹാജർ (Attendance) ട്രാക്കിംഗ്',
                'പരീക്ഷാ ഫലങ്ങളും മാർക്ക് ലിസ്റ്റും',
                'ക്ലാസ്, ഡിവിഷൻ മാനേജ്മെന്റ്',
                'മൊബൈലിലും കമ്പ്യൂട്ടറിലും എളുപ്പത്തിൽ ഉപയോഗിക്കാം'
            ].join('\n'),
            logo_url: 'assets/madrasa-management-logo.jpg',
            cover_image: '',
            category: 'Web Application',
            technologies: ['HTML5', 'CSS3', 'JavaScript', 'Web App'],
            live_url: 'https://mannanimuhsin-sys.github.io/madrasa/',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 2,
            banner_theme: 'emerald',
            banner_icon: 'fa-solid fa-school-flag'
        },
        {
            name: 'Digital Library Management System',
            heading: 'Smart Book Inventory & Circulation',
            short_description: 'ലൈബ്രറിയിലെ പുസ്തകങ്ങളുടെ സ്റ്റോക്ക്, പുസ്തകം എടുക്കലും തിരികെ നൽകലും, അംഗങ്ങളുടെ രജിസ്ട്രേഷൻ എന്നിവ എളുപ്പത്തിൽ നിയന്ത്രിക്കാനുള്ള ഡിജിറ്റൽ പ്ലാറ്റ്ഫോം.',
            full_description: [
                'പുസ്തകങ്ങളുടെ കാറ്റലോഗും സ്റ്റോക്ക് നിയന്ത്രണവും',
                'പുസ്തകം ഇഷ്യൂ & റിട്ടേൺ അപ്രൂവലുകൾ',
                'അംഗങ്ങളുടെ രജിസ്ട്രേഷനും പ്രൊഫൈലും',
                'വേഗത്തിലുള്ള പുസ്തക തിരയൽ (Search & Filters)',
                'Python Django & Database സുരക്ഷിത ബാക്കെൻഡ്'
            ].join('\n'),
            logo_url: 'assets/digital-library-logo.jpg',
            cover_image: '',
            category: 'Library System',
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
            name: 'മുഹമ്മദ് സഅദി വളാഞ്ചേരി',
            heading: 'Official Website of Muhammad Sa’adi Valanchery',
            short_description: 'ശൈഖുനാ ഉസ്താദ് മുഹമ്മദ് സഅദി വളാഞ്ചേരിയുടെ വ്യക്തിവിവരങ്ങൾ, ജീവചരിത്രം, ഫോട്ടോ ഗാലറി, ദർസ് വിവരങ്ങൾ, ഹിഫ്ളുൽ ഖുർആൻ കോളേജ്, ഇസ്‌ലാമിക ക്ലാസുകൾ എന്നിവ ഒരൊറ്റ ഡിജിറ്റൽ പ്ലാറ്റ്‌ഫോമിൽ ലഭ്യമാക്കുന്നതിനായി രൂപകൽപ്പന ചെയ്ത് വികസിപ്പിച്ച വെബ്സൈറ്റ്. വിവരങ്ങൾ ക്രമീകരിക്കാനും പുതുക്കാനും സഹായിക്കുന്ന അഡ്മിൻ പാനലും ഇതിന്റെ പ്രത്യേകതയാണ്.',
            full_description: [
                'ജീവചരിത്രവും വ്യക്തിവിവരങ്ങളും',
                'ഫോട്ടോ ഗാലറി',
                'ദർസ് വിവരങ്ങൾ',
                'ഹിഫ്ളുൽ ഖുർആൻ കോളേജ് വിഭാഗം',
                'ഇസ്‌ലാമിക ക്ലാസുകളും വീഡിയോകളും',
                'അഡ്മിൻ പാനൽ വഴി ഉള്ളടക്കം നിയന്ത്രിക്കാനുള്ള സൗകര്യം',
                'മൊബൈൽ ഫോണുകൾക്ക് അനുയോജ്യമായ രൂപകൽപ്പന'
            ].join('\n'),
            logo_url: 'assets/saadi-valanchery-logo.jpg',
            cover_image: '',
            category: 'Official Website',
            technologies: ['Official Website', 'Admin Panel', 'Mobile Responsive', 'Vercel'],
            live_url: 'https://muhammed-sa-adi-lqpc.vercel.app',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 4,
            banner_theme: 'emerald',
            banner_icon: 'fa-solid fa-mosque'
        },
        {
            name: 'MASĪRA',
            heading: 'Organizational Coordination App – SKSSF Chapparappadavu Zone',
            short_description: 'SKSSF ചപ്പാരപ്പടവ് മേഖലാ കമ്മിറ്റിയുടെ സംഘടനാ പ്രവർത്തനങ്ങൾ ഡിജിറ്റലായി ഏകോപിപ്പിക്കുന്നതിനായി വികസിപ്പിച്ച ആപ്ലിക്കേഷനാണ് MASĪRA. മേഖലയിലെ ശാഖകൾ, ക്ലസ്റ്ററുകൾ, ഭാരവാഹികൾ എന്നിവരെ ഒരു ഏകീകൃത ഡിജിറ്റൽ സംവിധാനത്തിലൂടെ ബന്ധിപ്പിച്ച് ശാഖാ പര്യടന പ്രവർത്തനങ്ങൾ ക്രമബദ്ധമാക്കാനും വിലയിരുത്താനും ലക്ഷ്യമിടുന്നു.',
            full_description: [
                'SKSSF ചപ്പാരപ്പടവ് മേഖലാ കമ്മിറ്റിക്കായി പ്രത്യേകം വികസിപ്പിച്ചത്',
                'ശാഖാ പര്യടന പ്രവർത്തനങ്ങളുടെ ഡിജിറ്റൽ ഏകോപനം',
                'ശാഖകളുടെ പ്രവർത്തന വിലയിരുത്തലും റിപ്പോർട്ടിംഗും',
                'ശാഖകൾ, ക്ലസ്റ്ററുകൾ, ഭാരവാഹികൾ എന്നിവരുടെ ഏകീകൃത ശൃംഖല',
                'സംഘടനാ സംവിധാനം ശക്തിപ്പെടുത്തുന്ന മാനേജ്മെന്റ് പ്ലാറ്റ്ഫോം'
            ].join('\n'),
            logo_url: 'assets/masira-icon.jpg',
            cover_image: '',
            category: 'Organizational App',
            technologies: ['Organizational Management App', 'SKSSF Chapparappadavu Zone'],
            live_url: 'https://skssf-cpdv-zone.surge.sh/app',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 5,
            banner_theme: 'blue',
            banner_icon: 'fa-solid fa-landmark'
        },
        {
            name: 'MISBAHUL ULOOM MADRASA',
            heading: 'Misbahul Uloom Madrasa – Smart Management System (SKIMVB Reg. No. 4224)',
            short_description: 'മിസ്ബാഹുൽ ഉലൂം മദ്രസ പെരുവണയുടെ വിദ്യാഭ്യാസ, ഭരണനിർവഹണ, വിദ്യാർത്ഥി സേവന പ്രവർത്തനങ്ങൾ ഡിജിറ്റലായി ഏകോപിപ്പിക്കുന്നതിനായി രൂപകൽപ്പന ചെയ്ത് വികസിപ്പിച്ച സമഗ്ര ഡിജിറ്റൽ പ്ലാറ്റ്‌ഫോമാണ് ഇത്. വിദ്യാർത്ഥി ഐഡി രജിസ്ട്രേഷൻ, പരീക്ഷാ ഫലങ്ങൾ, ഹാജർ വിവരങ്ങൾ, അറിയിപ്പുകൾ, കമ്മിറ്റി വിവരങ്ങൾ, ഓൺലൈൻ ക്വിസ്, ഡിജിറ്റൽ സ്ലേറ്റ്, ബ്ലഡ് ബാങ്ക്, ഖിബ്‌ല ഫൈൻഡർ എന്നിവ ഒരൊറ്റ പ്ലാറ്റ്‌ഫോമിൽ ലഭ്യമാക്കുന്നു.',
            full_description: [
                'Student ID Registration Portal',
                'Student Dashboard & Statistics',
                'Annual Examination Results',
                'Online Special Day Quiz',
                'Digital Slate',
                'SKSBV Unit Committee',
                'Live Notice Board',
                'Student Attendance',
                'Blood Bank Registration',
                'Qibla Finder',
                'Contact Directory',
                'Admin Panel'
            ].join('\n'),
            logo_url: 'assets/misbahul-uloom-madrasa-logo.jpg',
            cover_image: '',
            category: 'Madrasa System',
            technologies: ['Smart Madrasa Management System', 'SKIMVB Reg. No. 4224', 'Admin Panel'],
            live_url: 'https://mannanimuhsin-sys.github.io/my-website-1/',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 6,
            banner_theme: 'indigo',
            banner_icon: 'fa-solid fa-school-flag'
        },
        {
            name: 'Pixora',
            heading: 'Campaign & Event Poster Maker',
            short_description: 'ഏതെങ്കിലും പരിപാടികളിലോ ക്യാമ്പയിനുകളിലോ "ഞാനും ഉണ്ടാകും" പോലുള്ള ഹെഡിങ്ങുകളോടുകൂടി സ്വന്തം ഫോട്ടോ ചേർത്ത് എളുപ്പത്തിൽ പോസ്റ്റർ നിർമ്മിക്കാൻ സഹായിക്കുന്ന വെബ് ആപ്ലിക്കേഷനാണ് Pixora. ഇതിൽ ഫോട്ടോ അപ്‌ലോഡ് ചെയ്ത് വേഗത്തിൽ പങ്കുവെക്കാവുന്ന പോസ്റ്ററുകൾ തയ്യാറാക്കാൻ സാധിക്കും. നിർമ്മിച്ചത്: മുഹ്സിൻ മന്നാനി.',
            full_description: [
                'സ്വന്തം ഫോട്ടോ അപ്‌ലോഡ് ചെയ്ത് പോസ്റ്റർ നിർമ്മാണം',
                '"ഞാനും ഉണ്ടാകും" പോലുള്ള ക്യാമ്പയിൻ ഫ്രെയിമുകൾ',
                'വേഗത്തിൽ ഡൗൺലോഡ് & ഷെയർ സൗകര്യം',
                'മൊബൈലിൽ എളുപ്പത്തിൽ ഉപയോഗിക്കാവുന്ന വെബ് ആപ്പ്',
                'നിർമ്മിച്ചത്: മുഹ്സിൻ മന്നാനി'
            ].join('\n'),
            logo_url: 'assets/pixora-icon.jpg',
            cover_image: '',
            category: 'Poster Maker',
            technologies: ['Poster Generator', 'Campaign Frames', 'Vercel'],
            live_url: 'https://pixora-three-orcin.vercel.app/p/crljZ0EH0',
            github_url: '',
            status: 'published',
            is_featured: 1,
            display_order: 7,
            banner_theme: 'indigo',
            banner_icon: 'fa-solid fa-image'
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
