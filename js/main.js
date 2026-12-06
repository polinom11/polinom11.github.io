(function() {
    let lastFocusedElement = null;
    let searchIndex = null;
    let isSearchLoading = false;

    document.addEventListener('DOMContentLoaded', () => {
        const yearEl = document.getElementById('year');
        if (yearEl) yearEl.textContent = new Date().getFullYear();

        syncThemeUI();
        checkWorkingHours();
        initBlogSearch();
        filterPostsByHash();
    });

    // Тема оформления
    window.syncThemeUI = function() {
        const isLight = document.documentElement.getAttribute('data-theme') === 'light-red';
        const btn = document.getElementById('themeToggle');
        if (btn) {
            btn.textContent = isLight ? '☾' : '☀';
            btn.classList.toggle('sun-mode', !isLight);
        }
    };

    window.toggleTheme = function() {
        const isLight = document.documentElement.getAttribute('data-theme') === 'light-red';
        const newTheme = isLight ? 'dark' : 'light-red';
        if (newTheme === 'dark') {
            document.documentElement.removeAttribute('data-theme');
        } else {
            document.documentElement.setAttribute('data-theme', 'light-red');
        }
        localStorage.setItem('theme', newTheme);
        syncThemeUI();
    };

    // Телефон в шапке
    window.toggleHeaderPhone = function() {
        const link = document.getElementById('headerPhoneLink');
        const btn = document.getElementById('phoneToggleBtn');
        if (!link) return;
        const isVisible = link.classList.toggle('visible');
        if (btn) btn.classList.toggle('active', isVisible);
    };

    // Статус работы
    function checkWorkingHours() {
        const now = new Date();
        const day = now.getDay();
        const min = now.getHours() * 60 + now.getMinutes();
        const holidays = ["01-01","01-02","01-03","01-04","01-05","01-06","01-07","01-08","02-23","03-08","05-01","05-09","06-12","11-04"];
        const today = String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');

        const isOpen = !holidays.includes(today) && (
            (day >= 1 && day <= 5 && min >= 600 && min < 1080) ||
            (day === 6 && min >= 600 && min < 840)
        );

        const el = document.getElementById('statusIndicator');
        if (el) {
            const status = isOpen ? 'ONLINE' : 'OFFLINE';
            el.textContent = status;
            el.setAttribute('data-status', status);
        }
    }

    // Ленивая загрузка индекса search.json
    function loadSearchIndex() {
        if (searchIndex !== null || isSearchLoading) return;
        isSearchLoading = true;
        fetch('/search.json')
            .then(res => res.ok ? res.json() : [])
            .then(data => {
                searchIndex = data;
                isSearchLoading = false;
                const input = document.getElementById('blogSearchInput');
                if (input && input.value.trim()) applyBlogFilters();
            })
            .catch(() => {
                searchIndex = [];
                isSearchLoading = false;
            });
    }

    // Поиск по нажатию Enter
    function initBlogSearch() {
        const input = document.getElementById('blogSearchInput');
        if (!input) return;
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (window.location.hash) {
                    history.replaceState("", document.title, window.location.pathname + window.location.search);
                }
                applyBlogFilters();
            }
        });
    }

    window.toggleBlogSearch = function() {
        const box = document.getElementById('blogSearchBox');
        const input = document.getElementById('blogSearchInput');
        const btn = document.getElementById('searchToggleBtn');
        if (!box) return;

        if (box.style.display === 'none' || !box.style.display) {
            loadSearchIndex();
            box.style.display = 'flex';
            if (btn) btn.classList.add('active');
            if (input) input.focus();
        } else {
            closeBlogSearch();
        }
    };

    window.closeBlogSearch = function() {
        const box = document.getElementById('blogSearchBox');
        const input = document.getElementById('blogSearchInput');
        const btn = document.getElementById('searchToggleBtn');
        if (input) input.value = '';
        if (box) box.style.display = 'none';
        if (btn) btn.classList.remove('active');
        applyBlogFilters();
    };
    // Фильтрация по #тегу и текстовому поиску
    window.applyBlogFilters = function() {
        const postsList = document.getElementById('postsList');
        if (!postsList) return;

        const input = document.getElementById('blogSearchInput');
        const query = input ? input.value.trim().toLowerCase() : '';

        const rawHash = window.location.hash.slice(1);
        let decodedTag = '';
        try {
            decodedTag = decodeURIComponent(rawHash).trim();
        } catch (e) {
            decodedTag = rawHash.trim();
        }
        const activeTag = decodedTag.toLowerCase();

        const defaultCmd = document.getElementById('defaultLsCommand');
        const filterBar = document.getElementById('tagFilterBar');
        const tagNameEl = document.getElementById('activeTagName');
        const noPostsEl = document.getElementById('noTagPosts');
        const rows = postsList.querySelectorAll('.cli-clean-row');

        if (activeTag) {
            if (defaultCmd) defaultCmd.style.display = 'none';
            if (filterBar && tagNameEl) {
                tagNameEl.textContent = decodedTag;
                filterBar.style.display = 'flex';
            }
        } else {
            if (defaultCmd) defaultCmd.style.display = 'flex';
            if (filterBar) filterBar.style.display = 'none';
        }

        if (!activeTag && !query) {
            if (noPostsEl) noPostsEl.style.display = 'none';
            rows.forEach(row => {
                row.style.display = '';
                row.style.borderBottom = '';
            });
            return;
        }

        let matchedUrls = null;
        if (query && Array.isArray(searchIndex) && searchIndex.length > 0) {
            const cleanQuery = query.startsWith('#') ? query.slice(1) : query;
            matchedUrls = new Set();
            searchIndex.forEach(item => {
                const inTitle = (item.title || '').toLowerCase().includes(cleanQuery);
                const inContent = (item.content || '').toLowerCase().includes(cleanQuery);
                const inTags = Array.isArray(item.tags) && item.tags.some(t => t.toLowerCase().includes(cleanQuery));
                if (inTitle || inContent || inTags) matchedUrls.add(item.url);
            });
        }

        let visibleCount = 0;
        let lastVisibleRow = null;

        rows.forEach(row => {
            row.style.borderBottom = '';
            const rowUrl = row.getAttribute('data-url') || '';
            const rowTags = row.getAttribute('data-tags') || '';
            const cleanQuery = query.startsWith('#') ? query.slice(1) : query;

            let isMatch = true;
            if (activeTag) {
                isMatch = rowTags.includes('|' + activeTag + '|');
            } else if (query) {
                isMatch = matchedUrls !== null
                    ? matchedUrls.has(rowUrl)
                    : row.textContent.toLowerCase().includes(cleanQuery) || rowTags.includes(cleanQuery);
            }

            if (isMatch) {
                row.style.display = '';
                visibleCount++;
                lastVisibleRow = row;
            } else {
                row.style.display = 'none';
            }
        });

        if (lastVisibleRow) lastVisibleRow.style.borderBottom = 'none';
        if (noPostsEl) noPostsEl.style.display = visibleCount === 0 ? 'block' : 'none';
    };

    window.filterPostsByHash = function() {
        const box = document.getElementById('blogSearchBox');
        const input = document.getElementById('blogSearchInput');
        const btn = document.getElementById('searchToggleBtn');
        if (window.location.hash) {
            if (input) input.value = '';
            if (box) box.style.display = 'none';
            if (btn) btn.classList.remove('active');
        }
        applyBlogFilters();
    };

    window.clearTagFilter = function(e) {
        if (e) e.preventDefault();
        history.pushState("", document.title, window.location.pathname + window.location.search);
        applyBlogFilters();
    };

    window.addEventListener('hashchange', filterPostsByHash);

    // Модальное окно фото
    window.openModal = function(imgSrc) {
        lastFocusedElement = document.activeElement;
        const modal = document.getElementById('imageModal');
        const modalImg = document.getElementById('modalImage');
        if (modal && modalImg) {
            modalImg.src = imgSrc;
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            const closeBtn = modal.querySelector('.modal-close');
            if (closeBtn) closeBtn.focus();
        }
    };

    window.closeModal = function() {
        const modal = document.getElementById('imageModal');
        if (modal && modal.classList.contains('active')) {
            modal.classList.remove('active');
            document.body.style.overflow = '';
            if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
                lastFocusedElement.focus();
            }
        }
    };

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal();
            const box = document.getElementById('blogSearchBox');
            if (box && box.style.display !== 'none') closeBlogSearch();
        }
    });
})();
