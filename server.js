'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');

const {
    hashPassword,
    verifyPasswordHash,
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
    deleteAllSessionsExcept
} = require('./db');

const ROOT_DIR = __dirname;
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

function loadEnvFile() {
    const envPath = path.join(ROOT_DIR, '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
            process.env[key] = val;
        }
    }
}

loadEnvFile();
syncInitialAdminHashFromEnv();
seedInitialProjectsIfEmpty();

if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'portfolio_admin_session';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_SECONDS = 24 * 60 * 60;

// In-memory rate limiter for login attempts
const loginAttempts = new Map();
const MAX_LOGIN_ATTEMPTS = 8;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || 'unknown';
}

function checkLoginRateLimit(ip) {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) {
        return { allowed: true, remaining: MAX_LOGIN_ATTEMPTS };
    }
    if (record.count >= MAX_LOGIN_ATTEMPTS) {
        return { allowed: false, retryAfterSec: Math.ceil((record.resetAt - now) / 1000) };
    }
    return { allowed: true, remaining: MAX_LOGIN_ATTEMPTS - record.count };
}

function recordFailedLogin(ip) {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) {
        loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    } else {
        record.count += 1;
    }
}

function clearLoginAttempts(ip) {
    loginAttempts.delete(ip);
}

function signSessionId(sessionId) {
    const sig = crypto.createHmac('sha256', SESSION_SECRET).update(sessionId).digest('hex');
    return `${sessionId}.${sig}`;
}

function verifySignedSessionToken(token) {
    if (!token || typeof token !== 'string') return null;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) return null;
    const sessionId = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(sessionId).digest('hex');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return sessionId;
}

function parseCookies(req) {
    const header = req.headers.cookie;
    const cookies = {};
    if (!header) return cookies;
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const k = part.slice(0, idx).trim();
        const v = decodeURIComponent(part.slice(idx + 1).trim());
        cookies[k] = v;
    }
    return cookies;
}

function getAuthenticatedSession(req) {
    const cookies = parseCookies(req);
    const token = cookies[SESSION_COOKIE_NAME];
    const sessionId = verifySignedSessionToken(token);
    if (!sessionId) return null;
    return getValidSession(sessionId);
}

function buildCookieHeader(req, value, maxAgeSeconds) {
    const isHttps = req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);
    const parts = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
        'HttpOnly',
        'Path=/',
        'SameSite=Lax',
        `Max-Age=${maxAgeSeconds}`
    ];
    if (isHttps) {
        parts.push('Secure');
    }
    return parts.join('; ');
}

function applyCorsAndSecurityHeaders(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    if (origin) {
        const allowedList = (process.env.ALLOWED_ORIGINS || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        const hostOrigin = `http://${req.headers.host}`;
        const httpsHostOrigin = `https://${req.headers.host}`;
        if (origin === hostOrigin || origin === httpsHostOrigin || allowedList.includes(origin)) {
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Vary', 'Origin');
            res.setHeader('Access-Control-Allow-Credentials', 'true');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        }
    }
}

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(body);
}

function readJsonBody(req, maxBytes = 5 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
                reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            if (chunks.length === 0) return resolve({});
            try {
                const text = Buffer.concat(chunks).toString('utf8');
                resolve(text ? JSON.parse(text) : {});
            } catch {
                reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
            }
        });
        req.on('error', reject);
    });
}

function isSafeUrlOrPath(value) {
    if (!value) return true;
    const v = String(value).trim();
    if (!v) return true;
    if (v.startsWith('/uploads/') || v.startsWith('uploads/') || v.startsWith('/assets/') || v.startsWith('assets/')) return true;
    try {
        const parsed = new URL(v);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

function validateProjectPayload(body, isUpdate = false) {
    const errors = [];
    if (!isUpdate || body.name !== undefined) {
        if (!body.name || !String(body.name).trim()) {
            errors.push('Application Name is required.');
        } else if (String(body.name).trim().length > 140) {
            errors.push('Application Name must be 140 characters or fewer.');
        }
    }
    if (body.live_url !== undefined && !isSafeUrlOrPath(body.live_url)) {
        errors.push('Live Website URL must start with http:// or https://.');
    }
    if (body.github_url !== undefined && !isSafeUrlOrPath(body.github_url)) {
        errors.push('GitHub URL must start with http:// or https://.');
    }
    if (body.logo_url !== undefined && !isSafeUrlOrPath(body.logo_url)) {
        errors.push('Application Logo URL must be a valid http(s) URL or uploaded image.');
    }
    if (body.cover_image !== undefined && !isSafeUrlOrPath(body.cover_image)) {
        errors.push('Application Cover Image URL must be a valid http(s) URL or uploaded image.');
    }
    if (body.status !== undefined && body.status !== 'published' && body.status !== 'draft') {
        errors.push('Project Status must be published or draft.');
    }
    return errors;
}

const PUBLIC_STATIC_FILES = new Map([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/style.css', 'style.css'],
    ['/app.js', 'app.js'],
    ['/admin.js', 'admin.js'],
    ['/config.js', 'config.js'],
    ['/projects.json', 'projects.json'],
    ['/manifest.json', 'manifest.json'],
    ['/sw.js', 'sw.js'],
    ['/profile.jpg', 'profile.jpg'],
    ['/robots.txt', 'robots.txt'],
    ['/sitemap.xml', 'sitemap.xml']
]);

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8'
};

function serveStaticFile(res, filePath, cacheControl = 'no-store, no-cache, must-revalidate') {
    fs.readFile(filePath, (err, content) => {
        if (err) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('Not Found');
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.statusCode = 200;
        res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
        res.setHeader('Cache-Control', cacheControl);
        if (cacheControl.includes('no-store')) {
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        }
        res.end(content);
    });
}

function requireAuth(req, res) {
    const session = getAuthenticatedSession(req);
    if (!session) {
        sendJson(res, 401, { error: 'Authentication required. Please log in.' });
        return null;
    }
    return session;
}

async function handleApi(req, res, pathname) {
    // Health check
    if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
    }

    // Public projects list
    if (req.method === 'GET' && pathname === '/api/projects') {
        const projects = listProjects({ includeDrafts: false });
        return sendJson(res, 200, { projects });
    }

    // Auth session status
    if (req.method === 'GET' && pathname === '/api/auth/session') {
        const session = getAuthenticatedSession(req);
        if (!session) {
            return sendJson(res, 200, { authenticated: false });
        }
        return sendJson(res, 200, { authenticated: true, expiresAt: session.expires_at });
    }

    // Login
    if (req.method === 'POST' && pathname === '/api/auth/login') {
        const ip = getClientIp(req);
        const rate = checkLoginRateLimit(ip);
        if (!rate.allowed) {
            return sendJson(res, 429, {
                error: `Too many failed attempts. Please wait ${rate.retryAfterSec} seconds before trying again.`
            });
        }

        const storedHash = getAdminPasswordHash();
        if (!storedHash) {
            return sendJson(res, 503, {
                error: 'Admin password is not configured on the server. Run "npm run init-admin".'
            });
        }

        const body = await readJsonBody(req, 16 * 1024);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!password) {
            return sendJson(res, 400, { error: 'Password is required.' });
        }

        if (!verifyPasswordHash(password, storedHash)) {
            recordFailedLogin(ip);
            return sendJson(res, 401, { error: 'Invalid admin password.' });
        }

        clearLoginAttempts(ip);
        const session = createSession(SESSION_TTL_SECONDS * 1000);
        const signed = signSessionId(session.id);
        res.setHeader('Set-Cookie', buildCookieHeader(req, signed, SESSION_TTL_SECONDS));
        return sendJson(res, 200, { authenticated: true, expiresAt: session.expiresAt });
    }

    // Logout
    if (req.method === 'POST' && pathname === '/api/auth/logout') {
        const session = getAuthenticatedSession(req);
        if (session) {
            deleteSession(session.id);
        }
        res.setHeader('Set-Cookie', buildCookieHeader(req, '', 0));
        return sendJson(res, 200, { ok: true });
    }

    // Change admin password
    if (req.method === 'POST' && pathname === '/api/auth/change-password') {
        const session = requireAuth(req, res);
        if (!session) return;

        const body = await readJsonBody(req, 16 * 1024);
        const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

        const storedHash = getAdminPasswordHash();
        if (!storedHash || !verifyPasswordHash(currentPassword, storedHash)) {
            return sendJson(res, 401, { error: 'Current password is incorrect.' });
        }
        if (newPassword.length < 4) {
            return sendJson(res, 400, { error: 'New password must be at least 4 characters.' });
        }

        const nextHash = hashPassword(newPassword);
        setSetting('admin_password_hash', nextHash);
        deleteAllSessionsExcept(session.id);
        return sendJson(res, 200, { ok: true, message: 'Admin password updated successfully.' });
    }

    // Admin: list all projects + stats
    if (req.method === 'GET' && pathname === '/api/admin/projects') {
        const session = requireAuth(req, res);
        if (!session) return;

        const projects = listProjects({ includeDrafts: true });
        const stats = {
            total: projects.length,
            published: projects.filter(p => p.status === 'published').length,
            draft: projects.filter(p => p.status === 'draft').length,
            featured: projects.filter(p => p.is_featured).length
        };
        return sendJson(res, 200, { projects, stats });
    }

    // Admin: create project
    if (req.method === 'POST' && pathname === '/api/admin/projects') {
        const session = requireAuth(req, res);
        if (!session) return;

        const body = await readJsonBody(req);
        const errors = validateProjectPayload(body, false);
        if (errors.length > 0) {
            return sendJson(res, 400, { error: errors[0], errors });
        }
        const project = createProject(body);
        return sendJson(res, 201, { project });
    }

    // Admin: reorder projects
    if (req.method === 'POST' && pathname === '/api/admin/projects/reorder') {
        const session = requireAuth(req, res);
        if (!session) return;

        const body = await readJsonBody(req);
        if (!Array.isArray(body.orderedIds) || body.orderedIds.length === 0) {
            return sendJson(res, 400, { error: 'orderedIds array is required.' });
        }
        const projects = reorderProjects(body.orderedIds);
        return sendJson(res, 200, { projects });
    }

    // Admin: update or delete specific project
    const projectMatch = pathname.match(/^\/api\/admin\/projects\/(\d+)$/);
    if (projectMatch) {
        const session = requireAuth(req, res);
        if (!session) return;

        const projectId = Number(projectMatch[1]);
        if (req.method === 'PUT' || req.method === 'PATCH') {
            const body = await readJsonBody(req);
            const errors = validateProjectPayload(body, true);
            if (errors.length > 0) {
                return sendJson(res, 400, { error: errors[0], errors });
            }
            const updated = updateProject(projectId, body);
            if (!updated) {
                return sendJson(res, 404, { error: 'Application not found.' });
            }
            return sendJson(res, 200, { project: updated });
        }

        if (req.method === 'DELETE') {
            const deleted = deleteProject(projectId);
            if (!deleted) {
                return sendJson(res, 404, { error: 'Application not found.' });
            }
            return sendJson(res, 200, { ok: true });
        }
    }

    // Admin: image upload (PNG, JPEG, WEBP, GIF, ICO up to 3 MB)
    if (req.method === 'POST' && pathname === '/api/admin/upload') {
        const session = requireAuth(req, res);
        if (!session) return;

        const body = await readJsonBody(req, 5 * 1024 * 1024);
        const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
        const match = dataUrl.match(/^data:(image\/(png|jpeg|jpg|webp|gif|x-icon|vnd\.microsoft\.icon));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
            return sendJson(res, 400, { error: 'Please upload a valid PNG, JPG, WEBP, GIF, or ICO image.' });
        }
        const rawSubtype = match[2];
        const extMap = {
            png: '.png',
            jpeg: '.jpg',
            jpg: '.jpg',
            webp: '.webp',
            gif: '.gif',
            'x-icon': '.ico',
            'vnd.microsoft.icon': '.ico'
        };
        const ext = extMap[rawSubtype] || '.png';
        const buffer = Buffer.from(match[3], 'base64');
        if (buffer.length > 3 * 1024 * 1024) {
            return sendJson(res, 413, { error: 'Image must be 3 MB or smaller.' });
        }

        const safeName = `app-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
        const destPath = path.join(UPLOADS_DIR, safeName);
        fs.writeFileSync(destPath, buffer);
        return sendJson(res, 201, { url: `/uploads/${safeName}` });
    }

    return sendJson(res, 404, { error: 'API endpoint not found.' });
}

const server = http.createServer(async (req, res) => {
    try {
        applyCorsAndSecurityHeaders(req, res);

        if (req.method === 'OPTIONS') {
            res.statusCode = 204;
            res.end();
            return;
        }

        const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const pathname = urlObj.pathname;

        if (pathname.startsWith('/api/')) {
            await handleApi(req, res, pathname);
            return;
        }

        // Serve uploaded images safely
        if (req.method === 'GET' && pathname.startsWith('/uploads/')) {
            const filename = pathname.slice('/uploads/'.length);
            if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
                res.statusCode = 400;
                res.end('Invalid filename');
                return;
            }
            const filePath = path.join(UPLOADS_DIR, filename);
            serveStaticFile(res, filePath, 'public, max-age=604800');
            return;
        }

        // Serve tracked portfolio assets safely
        if (req.method === 'GET' && pathname.startsWith('/assets/')) {
            const filename = pathname.slice('/assets/'.length);
            if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
                res.statusCode = 400;
                res.end('Invalid filename');
                return;
            }
            const filePath = path.join(ROOT_DIR, 'assets', filename);
            serveStaticFile(res, filePath, 'public, max-age=604800');
            return;
        }

        // Explicitly allow only public static portfolio assets
        if (req.method === 'GET' && PUBLIC_STATIC_FILES.has(pathname)) {
            const targetFile = path.join(ROOT_DIR, PUBLIC_STATIC_FILES.get(pathname));
            serveStaticFile(res, targetFile, 'no-store, no-cache, must-revalidate');
            return;
        }

        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Not Found');
    } catch (err) {
        const statusCode = err?.statusCode || 500;
        if (!res.headersSent) {
            sendJson(res, statusCode, { error: err?.message || 'Internal Server Error' });
        } else {
            res.end();
        }
    }
});

if (require.main === module) {
    server.listen(PORT, () => {
        console.log(`Muhsin Mannani Executive Portfolio running at http://localhost:${PORT}`);
    });
}

module.exports = { server };
