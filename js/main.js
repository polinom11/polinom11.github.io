(function() {
    let lastFocusedElement = null;
    let searchIndex = null;

    document.addEventListener('DOMContentLoaded', () => {
        const yearEl = document.getElementById('year');
        if (yearEl) yearEl.textContent = new Date().getFullYear();

        syncThemeUI();
        checkWorkingHours();
        initBlogSearch();
        filterPostsByHash();
    });

    // Синхронизация и переключение темы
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

    // Расчет статуса работы
    function checkWorkingHours() {
        const now = new Date();
        const day = now.getDay(); 
        const currentMinutes = now.getHours() * 60 + now.getMinutes();
        
        const holidays = ["01-01","01-02","01-03","01-04","01-05","01-06","01-07","01-08","02-23","03-08","05-01","05-09","06-12","11-04"];
        const today = String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');

        const isOpen = !holidays.includes(today) && (
            (day >= 1 && day <= 5 && currentMinutes >= 600 && currentMinutes < 1080) ||
            (day === 6 && currentMinutes >= 600 && currentMinutes < 840)
        );

        const el = document.getElementById('statusIndicator');
        if (el) {
            const statusText = isOpen ? 'ONLINE' : 'OFFLINE';
            el.textContent = statusText;
            el.setAttribute('data-status', statusText);
        }
    }

    // Инициализация полнотекстового поиска по статьям и тегам
    function initBlogSearch() {
        const searchInput = document.getElementById('blogSearchInput');
        if (!searchInput) return;

        // Подгружаем индекс всех статей из search.json
        fetch('/search.json')
            .then(res => res.ok ? res.json() : [])
            .then(data => {
                searchIndex = data;
                if (searchInput.value.trim()) {
                    applyBlogFilters();
                }
            })
            .catch(() => {
                searchIndex = [];
            });

        searchInput.addEventListener('input', () => {
            // При вводе текста сбрасываем хэш тега, чтобы поиск шел по всем статьям
            if (window.location.hash) {
                history.replaceState("", document.title, window.location.pathname + window.location.search);
            }
            applyBlogFilters();
        });
    }

    window.clearBlogSearch = function() {
        const searchInput = document.getElementById('blogSearchInput');
        if (searchInput) {
            searchInput.value = '';
            searchInput.focus();
        }
        applyBlogFilters();
    };

    // Общая функция фильтрации (и по #тегу, и по текстовому поиску)
    window.applyBlogFilters = function() {
        const postsList = document.getElementById('postsList');
        if (!postsList) return;

        const searchInput = document.getElementById('blogSearchInput');
        const clearBtn = document.getElementById('clearSearchBtn');
        const rawQuery = searchInput ? searchInput.value.trim() : '';
        const query = rawQuery.toLowerCase();

        if (clearBtn) {
            clearBtn.style.display = rawQuery.length > 0 ? 'inline-block' : 'none';
        }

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

        // Управление верхней строкой статуса ($ ls vs $ grep --tag)
        if (activeTag) {
            if (defaultCmd) defaultCmd.style.display = 'none';
            if (filterBar && tagNameEl) {
                tagNameEl.textContent = decodedTag;
                filterBar.style.display = 'flex';
            }
        } else {
            if (defaultCmd) defaultCmd.style.display = 'block';
            if (filterBar) filterBar.style.display = 'none';
        }

        // Если нет ни поиска, ни тега — показываем все статьи
        if (!activeTag && !query) {
            if (noPostsEl) noPostsEl.style.display = 'none';
            rows.forEach(row => {
                row.style.display = '';
                row.style.borderBottom = '';
            });
            return;
        }

        // Готовим список подходящих URL из полного индекса search.json
        let matchedUrls = null;
        if (query && Array.isArray(searchIndex) && searchIndex.length > 0) {
            const cleanQuery = query.startsWith('#') ? query.slice(1) : query;
            matchedUrls = new Set();
            searchIndex.forEach(item => {
                const titleMatch = (item.title || '').toLowerCase().includes(cleanQuery);
                const contentMatch = (item.content || '').toLowerCase().includes(cleanQuery);
                const tagsMatch = Array.isArray(item.tags) && item.tags.some(t => t.toLowerCase().includes(cleanQuery));
                if (titleMatch || contentMatch || tagsMatch) {
                    matchedUrls.add(item.url);
                }
            });
        }

        let visibleCount = 0;
        let lastVisibleRow = null;

        rows.forEach(row => {
            row.style.borderBottom = '';
            const rowUrl = row.getAttribute('data-url') || '';
            const rowTags = row.getAttribute('data-tags') || '';
            const rowText = row.textContent.toLowerCase();

            let isMatch = true;

            if (activeTag) {
                isMatch = rowTags.includes('|' + activeTag + '|');
            } else if (query) {
                if (matchedUrls !== null) {
                    isMatch = matchedUrls.has(rowUrl);
                } else {
                    // Резервный поиск по видимой карточке, пока грузится JSON
                    const cleanQuery = query.startsWith('#') ? query.slice(1) : query;
                    isMatch = rowText.includes(cleanQuery) || rowTags.includes(cleanQuery);
                }
            }

            if (isMatch) {
                row.style.display = '';
                visibleCount++;
                lastVisibleRow = row;
            } else {
                row.style.display = 'none';
            }
        });

        if (lastVisibleRow) {
            lastVisibleRow.style.borderBottom = 'none';
        }

        if (noPostsEl) {
            noPostsEl.style.display = visibleCount === 0 ? 'block' : 'none';
        }
    };

    window.filterPostsByHash = function() {
        const searchInput = document.getElementById('blogSearchInput');
        if (window.location.hash && searchInput) {
            searchInput.value = '';
        }
        applyBlogFilters();
    };

    window.clearTagFilter = function(e) {
        if (e) e.preventDefault();
        history.pushState("", document.title, window.location.pathname + window.location.search);
        applyBlogFilters();
    };

    window.addEventListener('hashchange', filterPostsByHash);

    // Управление модальным окном просмотрщика фото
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

    // Закрытие по Escape
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });
})();
