(function () {
    'use strict';

    const { client, localFetch, escapeHtml, sanitizeUrl, showToast, reloadProjects } = window.PortfolioApp;

    const adminEntryBtn = document.getElementById('adminEntryBtn');
    const loginModal = document.getElementById('adminLoginModal');
    const closeLoginModalBtn = document.getElementById('closeLoginModal');
    const loginForm = document.getElementById('adminLoginForm');
    const passwordInput = document.getElementById('adminPasswordInput');
    const togglePasswordBtn = document.getElementById('togglePasswordBtn');
    const loginErrorMsg = document.getElementById('loginErrorMsg');
    const loginSubmitBtn = document.getElementById('loginSubmitBtn');

    const adminDashboard = document.getElementById('adminDashboard');
    const adminSidebar = document.getElementById('adminSidebar');
    const adminSidebarBackdrop = document.getElementById('adminSidebarBackdrop');
    const openAdminSidebarBtn = document.getElementById('openAdminSidebar');
    const closeAdminSidebarBtn = document.getElementById('closeAdminSidebar');
    const adminNavItems = Array.from(document.querySelectorAll('.admin-nav-item[data-admin-view]'));
    const adminViewTitle = document.getElementById('adminViewTitle');

    const statTotalApps = document.getElementById('statTotalApps');
    const statPublishedApps = document.getElementById('statPublishedApps');
    const statDraftApps = document.getElementById('statDraftApps');
    const statFeaturedApps = document.getElementById('statFeaturedApps');

    const adminAppsView = document.getElementById('adminAppsView');
    const adminEditorView = document.getElementById('adminEditorView');
    const adminSecurityView = document.getElementById('adminSecurityView');
    const adminStatsGrid = document.getElementById('adminStatsGrid');

    const adminSearchInput = document.getElementById('adminSearchInput');
    const adminStatusFilter = document.getElementById('adminStatusFilter');
    const adminCategoryFilter = document.getElementById('adminCategoryFilter');
    const adminAppsList = document.getElementById('adminAppsList');

    const topAddAppBtn = document.getElementById('topAddAppBtn');
    const topCloseAdminBtn = document.getElementById('topCloseAdminBtn');
    const returnToPortfolioBtn = document.getElementById('returnToPortfolioBtn');
    const adminLogoutBtn = document.getElementById('adminLogoutBtn');

    // Editor form controls
    const appEditorForm = document.getElementById('appEditorForm');
    const editorFormTitle = document.getElementById('editorFormTitle');
    const cancelEditorBtn = document.getElementById('cancelEditorBtn');
    const resetEditorBtn = document.getElementById('resetEditorBtn');
    const saveAndAddAnotherBtn = document.getElementById('saveAndAddAnotherBtn');
    const saveAppBtn = document.getElementById('saveAppBtn');

    const editAppId = document.getElementById('editAppId');
    const fieldName = document.getElementById('fieldName');
    const fieldHeading = document.getElementById('fieldHeading');
    const fieldCategory = document.getElementById('fieldCategory');
    const fieldTechnologies = document.getElementById('fieldTechnologies');
    const fieldShortDesc = document.getElementById('fieldShortDesc');
    const fieldFullDesc = document.getElementById('fieldFullDesc');
    const fieldLogoUrl = document.getElementById('fieldLogoUrl');
    const fieldCoverImage = document.getElementById('fieldCoverImage');
    const uploadLogoInput = document.getElementById('uploadLogoInput');
    const uploadCoverInput = document.getElementById('uploadCoverInput');
    const logoPreviewBox = document.getElementById('logoPreviewBox');
    const coverPreviewBox = document.getElementById('coverPreviewBox');
    const fieldLiveUrl = document.getElementById('fieldLiveUrl');
    const fieldGithubUrl = document.getElementById('fieldGithubUrl');
    const fieldStatus = document.getElementById('fieldStatus');
    const fieldDisplayOrder = document.getElementById('fieldDisplayOrder');
    const fieldBannerTheme = document.getElementById('fieldBannerTheme');
    const fieldBannerIcon = document.getElementById('fieldBannerIcon');
    const fieldIsFeatured = document.getElementById('fieldIsFeatured');

    // Security form
    const changePasswordForm = document.getElementById('changePasswordForm');
    const currentPassInput = document.getElementById('currentPassInput');
    const newPassInput = document.getElementById('newPassInput');
    const confirmPassInput = document.getElementById('confirmPassInput');

    // Delete modal
    const confirmDeleteModal = document.getElementById('confirmDeleteModal');
    const confirmDeleteText = document.getElementById('confirmDeleteText');
    const cancelDeleteBtn = document.getElementById('cancelDeleteBtn');
    const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');

    let adminProjects = [];
    let currentView = 'all';
    let pendingDeleteId = null;

    function openLoginModal() {
        if (!loginModal) return;
        loginErrorMsg.hidden = true;
        loginErrorMsg.textContent = '';
        passwordInput.value = '';
        loginModal.classList.add('open');
        loginModal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
        setTimeout(() => passwordInput.focus(), 100);
    }

    function closeLoginModal() {
        if (!loginModal) return;
        loginModal.classList.remove('open');
        loginModal.setAttribute('aria-hidden', 'true');
        if (!adminDashboard.classList.contains('open')) {
            document.body.classList.remove('modal-open');
        }
    }

    function openSidebarMobile() {
        adminSidebar?.classList.add('open');
        adminSidebarBackdrop?.classList.add('open');
    }

    function closeSidebarMobile() {
        adminSidebar?.classList.remove('open');
        adminSidebarBackdrop?.classList.remove('open');
    }

    async function openDashboard() {
        closeLoginModal();
        adminDashboard.classList.add('open');
        adminDashboard.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
        await fetchAdminProjects();
        switchAdminView('all');
    }

    function closeDashboard() {
        closeSidebarMobile();
        adminDashboard.classList.remove('open');
        adminDashboard.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('modal-open');
    }

    async function handleAdminEntryClick() {
        try {
            const session = await client.checkSession();
            if (session && session.authenticated) {
                await openDashboard();
            } else {
                openLoginModal();
            }
        } catch (err) {
            showToast(
                client.isSupabaseMode
                    ? 'Unable to reach Supabase authentication.'
                    : 'Configure Supabase in config.js or start the local server.',
                true
            );
        }
    }

    if (adminEntryBtn) {
        adminEntryBtn.addEventListener('click', handleAdminEntryClick);
    }
    if (closeLoginModalBtn) {
        closeLoginModalBtn.addEventListener('click', closeLoginModal);
    }
    if (loginModal) {
        loginModal.addEventListener('click', (e) => {
            if (e.target === loginModal) closeLoginModal();
        });
    }

    if (togglePasswordBtn && passwordInput) {
        togglePasswordBtn.addEventListener('click', () => {
            const isHidden = passwordInput.type === 'password';
            passwordInput.type = isHidden ? 'text' : 'password';
            togglePasswordBtn.innerHTML = isHidden
                ? '<i class="fa-regular fa-eye-slash"></i>'
                : '<i class="fa-regular fa-eye"></i>';
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const password = passwordInput.value;
            if (!password) return;

            loginErrorMsg.hidden = true;
            loginSubmitBtn.disabled = true;
            loginSubmitBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i><span>Verifying...</span>';

            try {
                await client.login(password);
                showToast('Welcome back! Admin session active.');
                await openDashboard();
            } catch (err) {
                loginErrorMsg.textContent = err.message || 'Authentication failed.';
                loginErrorMsg.hidden = false;
                passwordInput.focus();
            } finally {
                loginSubmitBtn.disabled = false;
                loginSubmitBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i><span>Unlock Admin Dashboard</span>';
            }
        });
    }

    // =========================================================================
    // Dashboard Data & Rendering
    // =========================================================================
    async function fetchAdminProjects() {
        try {
            const data = await client.listAdminProjects();
            adminProjects = Array.isArray(data.projects) ? data.projects : [];
            const stats = data.stats || {
                total: adminProjects.length,
                published: adminProjects.filter(p => p.status === 'published').length,
                draft: adminProjects.filter(p => p.status === 'draft').length,
                featured: adminProjects.filter(p => p.is_featured).length
            };
            statTotalApps.textContent = String(stats.total);
            statPublishedApps.textContent = String(stats.published);
            statDraftApps.textContent = String(stats.draft);
            statFeaturedApps.textContent = String(stats.featured);

            populateCategoryFilter();
            renderAdminAppsList();
        } catch (err) {
            if (err.status === 401) {
                closeDashboard();
                openLoginModal();
                return;
            }
            showToast(err.message || 'Failed to load applications.', true);
        }
    }

    function populateCategoryFilter() {
        if (!adminCategoryFilter) return;
        const previous = adminCategoryFilter.value;
        const categories = Array.from(new Set(adminProjects.map(p => p.category).filter(Boolean)));
        adminCategoryFilter.innerHTML = '<option value="all">All Categories</option>' +
            categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        if (categories.includes(previous)) {
            adminCategoryFilter.value = previous;
        }
    }

    function getFilteredAdminProjects() {
        const search = (adminSearchInput?.value || '').trim().toLowerCase();
        const statusFilter = adminStatusFilter?.value || 'all';
        const categoryFilter = adminCategoryFilter?.value || 'all';

        return adminProjects.filter(project => {
            if (currentView === 'published' && project.status !== 'published') return false;
            if (currentView === 'draft' && project.status !== 'draft') return false;
            if (currentView === 'featured' && !project.is_featured) return false;
            if (statusFilter !== 'all' && project.status !== statusFilter) return false;
            if (categoryFilter !== 'all' && project.category !== categoryFilter) return false;
            if (search) {
                const haystack = [
                    project.name,
                    project.heading,
                    project.category,
                    project.short_description,
                    project.full_description,
                    (project.technologies || []).join(' ')
                ].join(' ').toLowerCase();
                if (!haystack.includes(search)) return false;
            }
            return true;
        });
    }

    function renderAdminAppsList() {
        if (!adminAppsList) return;
        const list = getFilteredAdminProjects();

        if (list.length === 0) {
            adminAppsList.innerHTML = `
                <div class="projects-empty">
                    <i class="fa-solid fa-folder-open fa-lg"></i>
                    <span>No applications found. Click "Add New Application" to create one.</span>
                </div>
            `;
            return;
        }

        const isFullUnfilteredList =
            currentView === 'all' &&
            !(adminSearchInput?.value || '').trim() &&
            adminStatusFilter?.value === 'all' &&
            adminCategoryFilter?.value === 'all';

        adminAppsList.innerHTML = list.map((project, idx) => {
            const logoUrl = sanitizeUrl(project.logo_url);
            const liveUrl = sanitizeUrl(project.live_url);
            const techs = (project.technologies || []).slice(0, 4).join(', ');
            const canMoveUp = isFullUnfilteredList && idx > 0;
            const canMoveDown = isFullUnfilteredList && idx < list.length - 1;

            return `
                <div class="admin-app-row" data-id="${project.id}">
                    <div class="admin-app-main">
                        <div class="admin-app-thumb">
                            ${logoUrl
                                ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(project.name)}">`
                                : `<i class="${escapeHtml(project.banner_icon || 'fa-solid fa-layer-group')}"></i>`
                            }
                        </div>
                        <div class="admin-app-info">
                            <div class="admin-app-title-line">
                                <h4>${escapeHtml(project.name)}</h4>
                                <span class="status-pill ${project.status}">${project.status === 'published' ? 'Published' : 'Draft'}</span>
                                ${project.is_featured ? '<span class="status-pill featured">Featured</span>' : ''}
                            </div>
                            ${project.heading ? `<div class="admin-app-heading">${escapeHtml(project.heading)}</div>` : ''}
                            <div class="admin-app-meta">
                                <span><i class="fa-solid fa-tag"></i> ${escapeHtml(project.category || 'Uncategorized')}</span>
                                <span><i class="fa-solid fa-arrow-down-1-9"></i> Order #${project.display_order}</span>
                                ${techs ? `<span><i class="fa-solid fa-code"></i> ${escapeHtml(techs)}</span>` : ''}
                                ${liveUrl ? `<span><i class="fa-solid fa-link"></i> Live URL linked</span>` : ''}
                            </div>
                        </div>
                    </div>

                    <div class="admin-app-actions">
                        <button type="button" class="btn-icon-action" data-action="move-up" title="Move Up" ${canMoveUp ? '' : 'disabled'}>
                            <i class="fa-solid fa-arrow-up"></i>
                        </button>
                        <button type="button" class="btn-icon-action" data-action="move-down" title="Move Down" ${canMoveDown ? '' : 'disabled'}>
                            <i class="fa-solid fa-arrow-down"></i>
                        </button>
                        <button type="button" class="btn-icon-action${project.is_featured ? ' is-active-star' : ''}" data-action="toggle-featured" title="Toggle Featured">
                            <i class="fa-solid fa-star"></i>
                        </button>
                        <button type="button" class="btn-icon-action" data-action="toggle-status" title="${project.status === 'published' ? 'Set as Draft (Hide)' : 'Publish (Show on Portfolio)'}">
                            <i class="fa-solid ${project.status === 'published' ? 'fa-eye' : 'fa-eye-slash'}"></i>
                        </button>
                        <button type="button" class="btn-icon-action" data-action="edit" title="Edit Application">
                            <i class="fa-solid fa-pen-to-square"></i>
                        </button>
                        <button type="button" class="btn-icon-action is-danger" data-action="delete" title="Delete Application">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        adminAppsList.querySelectorAll('.admin-app-row').forEach(row => {
            const id = Number(row.dataset.id);
            row.querySelectorAll('[data-action]').forEach(btn => {
                btn.addEventListener('click', () => handleRowAction(id, btn.dataset.action));
            });
        });
    }

    async function handleRowAction(id, action) {
        const project = adminProjects.find(p => p.id === id);
        if (!project) return;

        if (action === 'edit') {
            openEditorForProject(project);
            return;
        }

        if (action === 'delete') {
            pendingDeleteId = id;
            confirmDeleteText.textContent = `Are you sure you want to permanently delete "${project.name}"? This cannot be undone.`;
            confirmDeleteModal.classList.add('open');
            confirmDeleteModal.setAttribute('aria-hidden', 'false');
            return;
        }

        if (action === 'toggle-featured') {
            try {
                await client.saveProject(id, { is_featured: !project.is_featured });
                showToast(project.is_featured ? 'Removed from Featured.' : 'Marked as Featured.');
                await Promise.all([fetchAdminProjects(), reloadProjects()]);
            } catch (err) {
                showToast(err.message, true);
            }
            return;
        }

        if (action === 'toggle-status') {
            const nextStatus = project.status === 'published' ? 'draft' : 'published';
            try {
                await client.saveProject(id, { status: nextStatus });
                showToast(nextStatus === 'published' ? 'Application published to portfolio.' : 'Application moved to drafts.');
                await Promise.all([fetchAdminProjects(), reloadProjects()]);
            } catch (err) {
                showToast(err.message, true);
            }
            return;
        }

        if (action === 'move-up' || action === 'move-down') {
            const index = adminProjects.findIndex(p => p.id === id);
            const swapIndex = action === 'move-up' ? index - 1 : index + 1;
            if (index < 0 || swapIndex < 0 || swapIndex >= adminProjects.length) return;

            const reordered = adminProjects.slice();
            const [moved] = reordered.splice(index, 1);
            reordered.splice(swapIndex, 0, moved);

            try {
                await client.reorderProjects(reordered.map(p => p.id));
                showToast('Application display order updated.');
                await Promise.all([fetchAdminProjects(), reloadProjects()]);
            } catch (err) {
                showToast(err.message, true);
            }
        }
    }

    // =========================================================================
    // View Switching & Editor Form
    // =========================================================================
    function switchAdminView(view) {
        currentView = view;
        closeSidebarMobile();

        adminNavItems.forEach(item => {
            item.classList.toggle('active', item.dataset.adminView === view);
        });

        adminAppsView.hidden = true;
        adminEditorView.hidden = true;
        adminSecurityView.hidden = true;
        adminStatsGrid.hidden = false;

        if (view === 'create') {
            openEditorForProject(null);
            return;
        }

        if (view === 'security') {
            adminViewTitle.textContent = 'Security & Admin Password';
            adminStatsGrid.hidden = true;
            adminSecurityView.hidden = false;
            return;
        }

        const titles = {
            all: 'Executive Applications Dashboard',
            published: 'Published Portfolio Applications',
            draft: 'Draft Applications',
            featured: 'Featured Applications'
        };
        adminViewTitle.textContent = titles[view] || 'Executive Applications Dashboard';
        adminAppsView.hidden = false;
        renderAdminAppsList();
    }

    function updateImagePreview(urlValue, containerEl) {
        if (!containerEl) return;
        const safe = sanitizeUrl(urlValue);
        containerEl.innerHTML = safe ? `<img src="${escapeHtml(safe)}" alt="Preview">` : '';
    }

    function openEditorForProject(project) {
        adminAppsView.hidden = true;
        adminSecurityView.hidden = true;
        adminStatsGrid.hidden = true;
        adminEditorView.hidden = false;

        if (project) {
            editorFormTitle.textContent = `Edit Application: ${project.name}`;
            adminViewTitle.textContent = `Editing "${project.name}"`;
            editAppId.value = String(project.id);
            fieldName.value = project.name || '';
            fieldHeading.value = project.heading || '';
            fieldCategory.value = project.category || 'Web Application';
            fieldTechnologies.value = (project.technologies || []).join(', ');
            fieldShortDesc.value = project.short_description || '';
            fieldFullDesc.value = project.full_description || '';
            fieldLogoUrl.value = project.logo_url || '';
            fieldCoverImage.value = project.cover_image || '';
            fieldLiveUrl.value = project.live_url || '';
            fieldGithubUrl.value = project.github_url || '';
            fieldStatus.value = project.status || 'published';
            fieldDisplayOrder.value = String(project.display_order || 1);
            fieldBannerTheme.value = project.banner_theme || 'emerald';
            fieldBannerIcon.value = project.banner_icon || 'fa-solid fa-layer-group';
            fieldIsFeatured.checked = Boolean(project.is_featured);
        } else {
            editorFormTitle.textContent = 'Add New Application';
            adminViewTitle.textContent = 'Create New Portfolio Application';
            editAppId.value = '';
            appEditorForm.reset();
            fieldCategory.value = 'Web Application';
            fieldStatus.value = 'published';
            fieldDisplayOrder.value = String(adminProjects.length + 1);
            fieldBannerTheme.value = 'emerald';
            fieldBannerIcon.value = 'fa-solid fa-layer-group';
            fieldIsFeatured.checked = false;
        }

        updateImagePreview(fieldLogoUrl.value, logoPreviewBox);
        updateImagePreview(fieldCoverImage.value, coverPreviewBox);
        fieldName.focus();
    }

    fieldLogoUrl?.addEventListener('input', () => updateImagePreview(fieldLogoUrl.value, logoPreviewBox));
    fieldCoverImage?.addEventListener('input', () => updateImagePreview(fieldCoverImage.value, coverPreviewBox));

    function compressImageDataUrl(rawDataUrl, maxWidth) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const scale = img.width > maxWidth ? maxWidth / img.width : 1;
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const out = canvas.toDataURL('image/webp', 0.86);
                resolve(out.startsWith('data:image/webp') ? out : canvas.toDataURL('image/jpeg', 0.85));
            };
            img.onerror = () => reject(new Error('Unsupported image format.'));
            img.src = rawDataUrl;
        });
    }

    async function handleImageFileUpload(file, targetInput, previewBox, maxWidth) {
        if (!file) return;
        if (file.size > 3 * 1024 * 1024) {
            showToast('Image must be 3 MB or smaller.', true);
            return;
        }
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                if (client.isSupabaseMode) {
                    const optimized = await compressImageDataUrl(reader.result, maxWidth);
                    targetInput.value = optimized;
                    updateImagePreview(optimized, previewBox);
                    showToast('Image prepared and attached.');
                } else {
                    const res = await localFetch('/api/admin/upload', {
                        method: 'POST',
                        body: JSON.stringify({
                            filename: file.name,
                            dataUrl: reader.result
                        })
                    });
                    targetInput.value = res.url;
                    updateImagePreview(res.url, previewBox);
                    showToast('Image uploaded successfully.');
                }
            } catch (err) {
                showToast(err.message || 'Image upload failed.', true);
            }
        };
        reader.readAsDataURL(file);
    }

    uploadLogoInput?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        handleImageFileUpload(file, fieldLogoUrl, logoPreviewBox, 256);
        e.target.value = '';
    });

    uploadCoverInput?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        handleImageFileUpload(file, fieldCoverImage, coverPreviewBox, 1200);
        e.target.value = '';
    });

    async function submitAppForm(addAnother = false) {
        if (appEditorForm && !appEditorForm.reportValidity()) return;
        const id = editAppId.value ? Number(editAppId.value) : null;
        const payload = {
            name: fieldName.value.trim(),
            heading: fieldHeading.value.trim(),
            category: fieldCategory.value.trim() || 'Web Application',
            technologies: fieldTechnologies.value,
            short_description: fieldShortDesc.value.trim(),
            full_description: fieldFullDesc.value.trim(),
            logo_url: fieldLogoUrl.value.trim(),
            cover_image: fieldCoverImage.value.trim(),
            live_url: fieldLiveUrl.value.trim(),
            github_url: fieldGithubUrl.value.trim(),
            status: fieldStatus.value,
            display_order: Number(fieldDisplayOrder.value) || 1,
            banner_theme: fieldBannerTheme.value,
            banner_icon: fieldBannerIcon.value.trim() || 'fa-solid fa-layer-group',
            is_featured: fieldIsFeatured.checked
        };

        saveAppBtn.disabled = true;
        if (saveAndAddAnotherBtn) saveAndAddAnotherBtn.disabled = true;
        saveAppBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i><span>Saving...</span>';

        try {
            await client.saveProject(id, payload);
            showToast(id ? 'Application updated permanently.' : 'New application added to portfolio.');
            await Promise.all([fetchAdminProjects(), reloadProjects()]);
            if (addAnother) {
                openEditorForProject(null);
            } else {
                switchAdminView('all');
            }
        } catch (err) {
            showToast(err.message || 'Failed to save application.', true);
        } finally {
            saveAppBtn.disabled = false;
            if (saveAndAddAnotherBtn) saveAndAddAnotherBtn.disabled = false;
            saveAppBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i><span>Save Application</span>';
        }
    }

    appEditorForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        await submitAppForm(false);
    });

    saveAndAddAnotherBtn?.addEventListener('click', async () => {
        await submitAppForm(true);
    });

    cancelEditorBtn?.addEventListener('click', () => switchAdminView('all'));
    resetEditorBtn?.addEventListener('click', () => switchAdminView('all'));
    topAddAppBtn?.addEventListener('click', () => openEditorForProject(null));

    // Delete modal handlers
    function closeDeleteModal() {
        pendingDeleteId = null;
        confirmDeleteModal.classList.remove('open');
        confirmDeleteModal.setAttribute('aria-hidden', 'true');
    }

    cancelDeleteBtn?.addEventListener('click', closeDeleteModal);
    confirmDeleteModal?.addEventListener('click', (e) => {
        if (e.target === confirmDeleteModal) closeDeleteModal();
    });
    confirmDeleteBtn?.addEventListener('click', async () => {
        if (!pendingDeleteId) return;
        const targetId = pendingDeleteId;
        try {
            await client.deleteProject(targetId);
            closeDeleteModal();
            showToast('Application deleted permanently.');
            await Promise.all([fetchAdminProjects(), reloadProjects()]);
        } catch (err) {
            showToast(err.message || 'Delete failed.', true);
        }
    });

    // Change password handler
    changePasswordForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (newPassInput.value !== confirmPassInput.value) {
            showToast('New passwords do not match.', true);
            return;
        }
        try {
            await client.changePassword(currentPassInput.value, newPassInput.value);
            changePasswordForm.reset();
            showToast('Admin password updated securely.');
        } catch (err) {
            showToast(err.message || 'Could not update password.', true);
        }
    });

    // Sidebar navigation & toolbar filters
    adminNavItems.forEach(item => {
        item.addEventListener('click', () => switchAdminView(item.dataset.adminView));
    });

    adminSearchInput?.addEventListener('input', renderAdminAppsList);
    adminStatusFilter?.addEventListener('change', renderAdminAppsList);
    adminCategoryFilter?.addEventListener('change', renderAdminAppsList);

    openAdminSidebarBtn?.addEventListener('click', openSidebarMobile);
    closeAdminSidebarBtn?.addEventListener('click', closeSidebarMobile);
    adminSidebarBackdrop?.addEventListener('click', closeSidebarMobile);

    topCloseAdminBtn?.addEventListener('click', closeDashboard);
    returnToPortfolioBtn?.addEventListener('click', closeDashboard);

    adminLogoutBtn?.addEventListener('click', async () => {
        await client.logout().catch(() => {});
        closeDashboard();
        showToast('Logged out of Admin Dashboard.');
    });

    // Keyboard Escape closes open modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (confirmDeleteModal?.classList.contains('open')) {
                closeDeleteModal();
            } else if (loginModal?.classList.contains('open')) {
                closeLoginModal();
            } else if (document.getElementById('projectDetailModal')?.classList.contains('open')) {
                document.getElementById('closeDetailModal')?.click();
            }
        }
    });
})();
