(function () {
    'use strict';

    const apiBase = (window.PORTFOLIO_CONFIG && window.PORTFOLIO_CONFIG.apiBaseUrl) || '';

    function apiUrl(path) {
        return `${apiBase}${path}`;
    }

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
    // Navigation, Scroll Spy & Reveal Animations
    // =========================================================================
    const navbar = document.getElementById('navbar');
    const scrollTopBtn = document.getElementById('scrollTop');
    const navToggle = document.getElementById('navToggle');
    const navMenu = document.getElementById('navMenu');
    const navLinks = Array.from(document.querySelectorAll('.nav-link[data-section]'));
    const sections = navLinks
        .map(link => document.getElementById(link.dataset.section))
        .filter(Boolean);

    function handleScroll() {
        if (navbar) {
            navbar.classList.toggle('scrolled', window.scrollY > 40);
        }
        if (scrollTopBtn) {
            scrollTopBtn.classList.toggle('visible', window.scrollY > 300);
        }

        const scrollPos = window.scrollY + 130;
        let currentSectionId = '';
        for (const sec of sections) {
            if (sec.offsetTop <= scrollPos) {
                currentSectionId = sec.id;
            }
        }
        navLinks.forEach(link => {
            link.classList.toggle('active', link.dataset.section === currentSectionId);
        });
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    if (navToggle && navMenu) {
        navToggle.addEventListener('click', () => {
            const isOpen = navMenu.classList.toggle('open');
            navToggle.setAttribute('aria-expanded', String(isOpen));
        });

        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', () => {
                navMenu.classList.remove('open');
                navToggle.setAttribute('aria-expanded', 'false');
            });
        });
    }

    if (scrollTopBtn) {
        scrollTopBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            }
        });
    }, { threshold: 0.08 });

    document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));

    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const targetId = this.getAttribute('href');
            if (targetId && targetId !== '#' && targetId.length > 1) {
                const target = document.querySelector(targetId);
                if (target) {
                    e.preventDefault();
                    target.scrollIntoView({ behavior: 'smooth' });
                }
            }
        });
    });

    // =========================================================================
    // Dynamic Portfolio Projects & Details Modal
    // =========================================================================
    let publicProjects = [];
    let activeFilter = 'all';

    const projectsGrid = document.getElementById('projectsGrid');
    const projectFilters = document.getElementById('projectFilters');
    const statAppsCount = document.getElementById('statAppsCount');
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
                    <div class="project-banner ${coverUrl ? 'has-cover' : themeClass}">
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
                        <h3>${escapeHtml(project.name)}</h3>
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
                                    <span>Live Website</span>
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
                                <i class="fa-solid fa-circle-info"></i>
                                <span>Details</span>
                            </button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        projectsGrid.querySelectorAll('.btn-view-details').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = Number(btn.dataset.projectId);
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
                            <span>Open Live Website</span>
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
            const res = await fetch(apiUrl('/api/projects'), { credentials: 'include' });
            if (!res.ok) throw new Error('Failed to load projects');
            const data = await res.json();
            publicProjects = Array.isArray(data.projects) ? data.projects : [];
            if (statAppsCount) {
                statAppsCount.textContent = String(publicProjects.length);
            }
            if (activeFilter !== 'all' && activeFilter !== '__featured__' && !publicProjects.some(p => p.category === activeFilter)) {
                activeFilter = 'all';
            }
            renderFilterPills();
            renderPublicProjects();
        } catch (err) {
            projectsGrid.innerHTML = `
                <div class="projects-empty">
                    <i class="fa-solid fa-server fa-lg"></i>
                    <span>Unable to connect to the portfolio database server. Start the backend server with <code>npm start</code> to load applications.</span>
                </div>
            `;
        }
    }

    window.PortfolioApp = {
        apiUrl,
        escapeHtml,
        sanitizeUrl,
        showToast,
        reloadProjects: loadPublicProjects
    };

    loadPublicProjects();
})();
