(function () {
    'use strict';

    const cfg = window.PORTFOLIO_CONFIG || {};
    const supabaseUrl = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
    const supabaseAnonKey = String(cfg.supabaseAnonKey || '').trim();
    const apiBase = String(cfg.apiBaseUrl || '').trim().replace(/\/+$/, '');
    const isSupabaseMode = Boolean(supabaseUrl && supabaseAnonKey);

    const SB_TOKEN_STORAGE_KEY = 'portfolio_admin_sb_session';

    function getStoredToken() {
        try {
            const raw = localStorage.getItem(SB_TOKEN_STORAGE_KEY);
            if (!raw) return '';
            const parsed = JSON.parse(raw);
            if (!parsed || !parsed.token) return '';
            if (parsed.expiresAt && Number(parsed.expiresAt) <= Date.now()) {
                localStorage.removeItem(SB_TOKEN_STORAGE_KEY);
                return '';
            }
            return String(parsed.token);
        } catch {
            return '';
        }
    }

    function setStoredToken(token, expiresAt) {
        try {
            if (!token) {
                localStorage.removeItem(SB_TOKEN_STORAGE_KEY);
                return;
            }
            localStorage.setItem(SB_TOKEN_STORAGE_KEY, JSON.stringify({ token, expiresAt }));
        } catch {
            // ignore storage errors
        }
    }

    function apiUrl(path) {
        return `${apiBase}${path}`;
    }

    async function supabaseRest(path, options = {}) {
        const res = await fetch(`${supabaseUrl}/rest/v1${path}`, {
            cache: 'no-store',
            ...options,
            headers: {
                apikey: supabaseAnonKey,
                Authorization: `Bearer ${supabaseAnonKey}`,
                'Content-Type': 'application/json',
                ...(options.headers || {})
            }
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
            const msg = (data && (data.message || data.error || data.hint)) || `Supabase error (${res.status})`;
            const err = new Error(msg);
            err.status = res.status === 401 || (data && data.code === '28000') ? 401 : res.status;
            throw err;
        }
        return data;
    }

    async function supabaseRpc(fnName, params = {}) {
        const data = await supabaseRest(`/rpc/${fnName}`, {
            method: 'POST',
            body: JSON.stringify(params)
        });
        return data;
    }

    async function localFetch(path, options = {}) {
        const res = await fetch(apiUrl(path), {
            credentials: 'include',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {})
            },
            ...options
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data.error || `Request failed (${res.status})`);
            err.status = res.status;
            throw err;
        }
        return data;
    }

    function normalizeProjectTechnologies(value) {
        if (Array.isArray(value)) {
            return value.map(t => String(t).trim()).filter(Boolean);
        }
        if (typeof value === 'string') {
            return value.split(',').map(t => t.trim()).filter(Boolean);
        }
        return [];
    }

    const client = {
        isSupabaseMode,

        async listPublicProjects() {
            if (isSupabaseMode) {
                const rows = await supabaseRest('/portfolio_projects?status=eq.published&order=display_order.asc,id.asc&select=*');
                return Array.isArray(rows) ? rows : [];
            }
            try {
                const data = await localFetch(`/api/projects?t=${Date.now()}`, { method: 'GET' });
                if (Array.isArray(data.projects)) {
                    return data.projects;
                }
            } catch {
                // Static host fallback (e.g., GitHub Pages before Supabase keys are configured)
            }
            const staticRes = await fetch(`projects.json?t=${Date.now()}`, { cache: 'no-store' });
            if (!staticRes.ok) {
                throw new Error('Unable to load applications.');
            }
            const staticData = await staticRes.json();
            return Array.isArray(staticData.projects) ? staticData.projects : [];
        },

        async checkSession() {
            if (isSupabaseMode) {
                const token = getStoredToken();
                if (!token) return { authenticated: false };
                const res = await supabaseRpc('admin_verify_session', { p_token: token });
                if (!res || !res.authenticated) {
                    setStoredToken('');
                    return { authenticated: false };
                }
                return res;
            }
            return localFetch('/api/auth/session', { method: 'GET' });
        },

        async login(password) {
            if (isSupabaseMode) {
                const res = await supabaseRpc('admin_login', { p_password: password });
                if (!res || !res.authenticated || !res.token) {
                    const err = new Error((res && res.error) || 'Invalid admin password.');
                    err.status = 401;
                    throw err;
                }
                setStoredToken(res.token, res.expiresAt || Date.now() + 24 * 60 * 60 * 1000);
                return res;
            }
            return localFetch('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ password })
            });
        },

        async logout() {
            if (isSupabaseMode) {
                const token = getStoredToken();
                setStoredToken('');
                if (token) {
                    await supabaseRpc('admin_logout', { p_token: token }).catch(() => {});
                }
                return { ok: true };
            }
            return localFetch('/api/auth/logout', { method: 'POST' });
        },

        async changePassword(currentPassword, newPassword) {
            if (isSupabaseMode) {
                const token = getStoredToken();
                const res = await supabaseRpc('admin_change_password', {
                    p_token: token,
                    p_current_password: currentPassword,
                    p_new_password: newPassword
                });
                if (!res || !res.ok) {
                    throw new Error((res && res.error) || 'Could not update password.');
                }
                return res;
            }
            return localFetch('/api/auth/change-password', {
                method: 'POST',
                body: JSON.stringify({ currentPassword, newPassword })
            });
        },

        async listAdminProjects() {
            if (isSupabaseMode) {
                const token = getStoredToken();
                return supabaseRpc('admin_list_projects', { p_token: token });
            }
            return localFetch('/api/admin/projects', { method: 'GET' });
        },

        async saveProject(id, payload) {
            if (isSupabaseMode) {
                const token = getStoredToken();
                const normalized = { ...payload };
                if (id) normalized.id = id;
                if (normalized.technologies !== undefined) {
                    normalized.technologies = normalizeProjectTechnologies(normalized.technologies);
                }
                return supabaseRpc('admin_save_project', {
                    p_token: token,
                    p_project: normalized
                });
            }
            if (id) {
                const method = Object.keys(payload).length <= 2 ? 'PATCH' : 'PUT';
                return localFetch(`/api/admin/projects/${id}`, {
                    method,
                    body: JSON.stringify(payload)
                });
            }
            return localFetch('/api/admin/projects', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
        },

        async deleteProject(id) {
            if (isSupabaseMode) {
                const token = getStoredToken();
                return supabaseRpc('admin_delete_project', {
                    p_token: token,
                    p_id: Number(id)
                });
            }
            return localFetch(`/api/admin/projects/${id}`, { method: 'DELETE' });
        },

        async reorderProjects(orderedIds) {
            if (isSupabaseMode) {
                const token = getStoredToken();
                return supabaseRpc('admin_reorder_projects', {
                    p_token: token,
                    p_ordered_ids: orderedIds.map(Number)
                });
            }
            return localFetch('/api/admin/projects/reorder', {
                method: 'POST',
                body: JSON.stringify({ orderedIds })
            });
        }
    };

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function sanitizeUrl(value) {
        if (!value) return '';
        const trimmed = String(value).trim();
        if (!trimmed) return '';
        if (trimmed.startsWith('/uploads/') || trimmed.startsWith('uploads/')) {
            return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
        }
        if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
            return trimmed;
        }
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                return parsed.href;
            }
        } catch {
            return '';
        }
        return '';
    }

    function sanitizeIconClass(value) {
        const cleaned = String(value || '').replace(/[^a-zA-Z0-9\s_-]/g, '').trim();
        return cleaned || 'fa-solid fa-layer-group';
    }

    function showToast(message, isError = false) {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast${isError ? ' toast-error' : ''}`;
        toast.innerHTML = `
            <i class="fa-solid ${isError ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i>
            <span>${escapeHtml(message)}</span>
        `;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(8px)';
            setTimeout(() => toast.remove(), 250);
        }, 3200);
    }

    // =========================================================================
    // Typing Effect (Updated SKSSF Role)
    // =========================================================================
    const roles = [
        'APPLICATION & WEB DEVELOPER',
        'CERTIFIED AI TEACHER TRAINER',
        'SADAR MUALLIM & QATHEEB',
        'CERTIFIED HYPNOTIST',
        'GENERAL SECRETARY – SKSSF CHAPPARAPPADAVU ZONE',
        'SKJM RANGE WELFARE CONVENER'
    ];
    let roleIndex = 0;
    let charIndex = 0;
    let isDeleting = false;
    const typedEl = document.getElementById('typed-text');

    function typeLoop() {
        if (!typedEl) return;
        const current = roles[roleIndex];
        if (isDeleting) {
            typedEl.textContent = current.substring(0, charIndex--);
        } else {
            typedEl.textContent = current.substring(0, charIndex++);
        }
        if (!isDeleting && charIndex === current.length + 1) {
            isDeleting = true;
            setTimeout(typeLoop, 1800);
            return;
        }
        if (isDeleting && charIndex === -1) {
            isDeleting = false;
            roleIndex = (roleIndex + 1) % roles.length;
            charIndex = 0;
            setTimeout(typeLoop, 400);
            return;
        }
        setTimeout(typeLoop, isDeleting ? 35 : 65);
    }
    typeLoop();

    // =========================================================================
    // 3-Tab App Navigation (Profile / Contact / Apps)
    // =========================================================================
    const topbarSubtitle = document.getElementById('topbarSubtitle');
    const navAppsBadge = document.getElementById('navAppsBadge');
    const appViews = Array.from(document.querySelectorAll('.app-view[data-view]'));
    const tabButtons = Array.from(document.querySelectorAll('[data-tab]'));
    const tabJumpButtons = Array.from(document.querySelectorAll('[data-tab-jump], [data-tab-link]'));

    const TAB_SUBTITLES = {
        profile: 'Executive Profile',
        contact: 'Direct Contact & Socials',
        apps: 'Applications & Works'
    };

    function switchAppTab(tabName, updateHash = true) {
        const targetTab = TAB_SUBTITLES[tabName] ? tabName : 'profile';

        appViews.forEach(view => {
            const isMatch = view.dataset.view === targetTab;
            view.hidden = !isMatch;
            view.classList.toggle('active', isMatch);
        });

        tabButtons.forEach(btn => {
            const isMatch = btn.dataset.tab === targetTab;
            btn.classList.toggle('active', isMatch);
            if (isMatch) {
                btn.setAttribute('aria-current', 'page');
            } else {
                btn.removeAttribute('aria-current');
            }
        });

        if (topbarSubtitle) {
            topbarSubtitle.textContent = TAB_SUBTITLES[targetTab];
        }

        if (updateHash && window.location.hash !== `#${targetTab}`) {
            history.replaceState(null, '', `#${targetTab}`);
        }

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => switchAppTab(btn.dataset.tab));
    });

    tabJumpButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = btn.dataset.tabJump || btn.dataset.tabLink;
            if (target) {
                e.preventDefault();
                switchAppTab(target);
            }
        });
    });

    window.addEventListener('hashchange', () => {
        const hashTab = window.location.hash.replace('#', '').trim();
        if (TAB_SUBTITLES[hashTab]) {
            switchAppTab(hashTab, false);
        }
    });

    const initialHashTab = window.location.hash.replace('#', '').trim();
    if (TAB_SUBTITLES[initialHashTab]) {
        switchAppTab(initialHashTab, false);
    }

    // =========================================================================
    // Dynamic Portfolio Projects & Details Modal
    // =========================================================================
    let publicProjects = [];
    let activeFilter = 'all';

    const projectsGrid = document.getElementById('projectsGrid');
    const projectFilters = document.getElementById('projectFilters');
    const statAppsCount = document.getElementById('statAppsCount');
    const appsTotalPill = document.getElementById('appsTotalPill');
    const detailModal = document.getElementById('projectDetailModal');
    const detailModalContent = document.getElementById('detailModalContent');
    const closeDetailModalBtn = document.getElementById('closeDetailModal');

    function getThemeClass(theme) {
        const valid = ['emerald', 'blue', 'amber', 'indigo', 'rose', 'slate'];
        return valid.includes(theme) ? `bg-grad-${theme}` : 'bg-grad-emerald';
    }

    function renderFilterPills() {
        if (!projectFilters) return;
        const categories = Array.from(new Set(publicProjects.map(p => p.category).filter(Boolean)));
        const hasFeatured = publicProjects.some(p => p.is_featured);

        const pills = [{ key: 'all', label: `All (${publicProjects.length})` }];
        if (hasFeatured) {
            pills.push({ key: '__featured__', label: 'Featured' });
        }
        categories.forEach(cat => {
            pills.push({ key: cat, label: cat });
        });

        projectFilters.innerHTML = pills.map(pill => `
            <button type="button" class="filter-pill${activeFilter === pill.key ? ' active' : ''}" data-filter="${escapeHtml(pill.key)}">
                ${escapeHtml(pill.label)}
            </button>
        `).join('');

        projectFilters.querySelectorAll('.filter-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                activeFilter = btn.dataset.filter || 'all';
                renderFilterPills();
                renderPublicProjects();
            });
        });
    }

    function renderPublicProjects() {
        if (!projectsGrid) return;

        let filtered = publicProjects;
        if (activeFilter === '__featured__') {
            filtered = publicProjects.filter(p => p.is_featured);
        } else if (activeFilter !== 'all') {
            filtered = publicProjects.filter(p => p.category === activeFilter);
        }

        if (filtered.length === 0) {
            projectsGrid.innerHTML = `
                <div class="projects-empty">
                    <i class="fa-solid fa-folder-open fa-lg"></i>
                    <span>No published applications match the selected filter.</span>
                </div>
            `;
            return;
        }

        projectsGrid.innerHTML = filtered.map(project => {
            const coverUrl = sanitizeUrl(project.cover_image);
            const logoUrl = sanitizeUrl(project.logo_url);
            const liveUrl = sanitizeUrl(project.live_url);
            const githubUrl = sanitizeUrl(project.github_url);
            const iconClass = sanitizeIconClass(project.banner_icon);
            const themeClass = getThemeClass(project.banner_theme);
            const techs = Array.isArray(project.technologies) ? project.technologies : [];

            return `
                <article class="project-card${project.is_featured ? ' is-featured' : ''}" data-project-id="${project.id}">
                    <div class="project-banner project-card-clickable ${coverUrl ? 'has-cover' : themeClass}" data-open-profile="${project.id}">
                        ${coverUrl ? `<img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(project.name)} cover" class="project-cover-img" loading="lazy">` : ''}
                        <div class="project-banner-scrim"></div>
                        <div class="project-banner-top">
                            ${project.is_featured ? `<span class="project-featured-badge"><i class="fa-solid fa-star"></i> Featured</span>` : ''}
                            <span class="project-type-badge">${escapeHtml(project.category || 'Application')}</span>
                        </div>
                        <div class="project-logo-wrap">
                            ${logoUrl
                                ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(project.name)} logo" loading="lazy">`
                                : `<i class="${escapeHtml(iconClass)}"></i>`
                            }
                        </div>
                    </div>
                    <div class="project-body">
                        <h3 class="project-card-clickable" data-open-profile="${project.id}">${escapeHtml(project.name)}</h3>
                        ${project.heading ? `<div class="project-heading-sub">${escapeHtml(project.heading)}</div>` : ''}
                        <p class="project-desc">${escapeHtml(project.short_description || project.full_description || '')}</p>
                        ${techs.length > 0 ? `
                            <div class="project-tech">
                                ${techs.map(t => `<span>${escapeHtml(t)}</span>`).join('')}
                            </div>
                        ` : ''}
                        <div class="project-footer">
                            ${liveUrl ? `
                                <a href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer" class="btn-project-link">
                                    <span>Live Demo</span>
                                    <i class="fa-solid fa-arrow-up-right-from-square"></i>
                                </a>
                            ` : ''}
                            ${githubUrl ? `
                                <a href="${escapeHtml(githubUrl)}" target="_blank" rel="noopener noreferrer" class="btn-project-secondary" title="View source on GitHub">
                                    <i class="fa-brands fa-github"></i>
                                    <span>GitHub</span>
                                </a>
                            ` : ''}
                            <button type="button" class="btn-project-secondary btn-view-details" data-project-id="${project.id}">
                                <i class="fa-solid fa-id-card"></i>
                                <span>View Project</span>
                            </button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        projectsGrid.querySelectorAll('.btn-view-details, [data-open-profile]').forEach(el => {
            el.addEventListener('click', () => {
                const id = Number(el.dataset.projectId || el.dataset.openProfile);
                const project = publicProjects.find(p => p.id === id);
                if (project) openProjectDetailModal(project);
            });
        });
    }

    function openProjectDetailModal(project) {
        if (!detailModal || !detailModalContent) return;
        const coverUrl = sanitizeUrl(project.cover_image);
        const logoUrl = sanitizeUrl(project.logo_url);
        const liveUrl = sanitizeUrl(project.live_url);
        const githubUrl = sanitizeUrl(project.github_url);
        const iconClass = sanitizeIconClass(project.banner_icon);
        const themeClass = getThemeClass(project.banner_theme);
        const techs = Array.isArray(project.technologies) ? project.technologies : [];

        detailModalContent.innerHTML = `
            <div class="detail-hero ${coverUrl ? 'has-cover' : themeClass}">
                ${coverUrl ? `<img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(project.name)} cover" class="project-cover-img">` : ''}
                <div class="project-banner-scrim"></div>
                <div class="detail-hero-content">
                    <div class="detail-logo">
                        ${logoUrl
                            ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(project.name)} logo">`
                            : `<i class="${escapeHtml(iconClass)}"></i>`
                        }
                    </div>
                    <div>
                        <div class="detail-meta-badges">
                            ${project.is_featured ? `<span class="project-featured-badge"><i class="fa-solid fa-star"></i> Featured</span>` : ''}
                            <span class="project-type-badge">${escapeHtml(project.category || 'Application')}</span>
                        </div>
                        <h3 id="detailModalTitle">${escapeHtml(project.name)}</h3>
                        ${project.heading ? `<p>${escapeHtml(project.heading)}</p>` : ''}
                    </div>
                </div>
            </div>
            <div class="detail-body">
                <div class="detail-section-label">Application Overview</div>
                <div class="detail-full-desc">${escapeHtml(project.full_description || project.short_description || 'No additional description provided.')}</div>
                ${techs.length > 0 ? `
                    <div class="detail-section-label">Technology Stack</div>
                    <div class="project-tech">
                        ${techs.map(t => `<span>${escapeHtml(t)}</span>`).join('')}
                    </div>
                ` : ''}
                <div class="detail-actions">
                    ${liveUrl ? `
                        <a href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer" class="btn-project-link">
                            <span>Live Demo</span>
                            <i class="fa-solid fa-arrow-up-right-from-square"></i>
                        </a>
                    ` : ''}
                    ${githubUrl ? `
                        <a href="${escapeHtml(githubUrl)}" target="_blank" rel="noopener noreferrer" class="btn-project-secondary">
                            <i class="fa-brands fa-github"></i>
                            <span>View GitHub Repository</span>
                        </a>
                    ` : ''}
                </div>
            </div>
        `;

        detailModal.classList.add('open');
        detailModal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
    }

    function closeProjectDetailModal() {
        if (!detailModal) return;
        detailModal.classList.remove('open');
        detailModal.setAttribute('aria-hidden', 'true');
        if (!document.getElementById('adminDashboard')?.classList.contains('open')) {
            document.body.classList.remove('modal-open');
        }
    }

    if (closeDetailModalBtn) {
        closeDetailModalBtn.addEventListener('click', closeProjectDetailModal);
    }
    if (detailModal) {
        detailModal.addEventListener('click', (e) => {
            if (e.target === detailModal) closeProjectDetailModal();
        });
    }

    async function loadPublicProjects() {
        if (!projectsGrid) return;
        try {
            publicProjects = await client.listPublicProjects();
            if (statAppsCount) {
                statAppsCount.textContent = String(publicProjects.length);
            }
            if (navAppsBadge) {
                navAppsBadge.textContent = String(publicProjects.length);
                navAppsBadge.hidden = publicProjects.length === 0;
            }
            if (appsTotalPill) {
                const count = publicProjects.length;
                appsTotalPill.innerHTML = `<i class="fa-solid fa-layer-group"></i><span>${count} Live App${count === 1 ? '' : 's'}</span>`;
            }
            if (activeFilter !== 'all' && activeFilter !== '__featured__' && !publicProjects.some(p => p.category === activeFilter)) {
                activeFilter = 'all';
            }
            renderFilterPills();
            renderPublicProjects();
        } catch (err) {
            const msg = isSupabaseMode
                ? 'Unable to load applications from Supabase. Verify supabaseUrl, supabaseAnonKey, and supabase/schema.sql.'
                : 'Database connection pending: configure Supabase keys in config.js (for GitHub Pages) or start the local server with npm start.';
            projectsGrid.innerHTML = `
                <div class="projects-empty">
                    <i class="fa-solid fa-database fa-lg"></i>
                    <span>${escapeHtml(msg)}</span>
                </div>
            `;
        }
    }

    window.PortfolioApp = {
        apiUrl,
        localFetch,
        client,
        escapeHtml,
        sanitizeUrl,
        showToast,
        reloadProjects: loadPublicProjects
    };

    loadPublicProjects();
})();
