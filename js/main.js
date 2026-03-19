/**
 * Knowledge Base Template - Main JavaScript
 * Handles TOC generation, scrollspy, search shortcuts, and navigation
 */

(function() {
  'use strict';

  // ==========================================
  // CONFIGURATION
  // ==========================================

  const CONFIG = {
    toc: {
      container: '#toc-list',
      contentSelector: '.user-content',
      headingSelector: 'h2, h3, h4, h5, h6',
      activeClass: 'active',
      scrollOffset: 100
    },
    search: {
      shortcut: 'k',
      inputSelector: '.header-search input, .home-search input'
    },
    nav: {
      sidebarSelector: '.sidebar-nav',
      activeClass: 'active'
    }
  };

  // ==========================================
  // TABLE OF CONTENTS GENERATOR
  // ==========================================

  class TableOfContents {
    constructor(config) {
      this.config = config.toc;
      this.container = document.querySelector(this.config.container);
      this.content = document.querySelector(this.config.contentSelector);
      this.headings = [];
      this.tocItems = [];
      
      if (this.container && this.content) {
        this.init();
      }
    }

    init() {
      this.collectHeadings();
      this.generateTOC();
      this.setupScrollSpy();
      this.handleInitialHash();
    }

    collectHeadings() {
      const headingElements = this.content.querySelectorAll(this.config.headingSelector);
      this.headings = Array.from(headingElements).map((heading, index) => {
        // Generate ID if not present
        if (!heading.id) {
          heading.id = this.generateId(heading.textContent, index);
        }
        return {
          element: heading,
          id: heading.id,
          text: heading.textContent,
          level: parseInt(heading.tagName.charAt(1))
        };
      });
    }

    generateId(text, index) {
      const slug = text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
        .replace(/[^a-z0-9\s-]/g, '')    // Remove special chars
        .replace(/\s+/g, '-')            // Replace spaces with dashes
        .replace(/-+/g, '-')             // Replace multiple dashes
        .trim();
      return slug || `heading-${index}`;
    }

    generateTOC() {
      if (this.headings.length === 0) {
        this.container.parentElement.style.display = 'none';
        return;
      }

      const fragment = document.createDocumentFragment();
      
      this.headings.forEach(heading => {
        const li = document.createElement('li');
        li.setAttribute('data-level', `h${heading.level}`);
        
        const a = document.createElement('a');
        a.href = `#${heading.id}`;
        a.textContent = heading.text;
        a.addEventListener('click', this.handleTocClick.bind(this));
        
        li.appendChild(a);
        fragment.appendChild(li);
        this.tocItems.push({ element: li, link: a, heading: heading });
      });

      this.container.innerHTML = '';
      this.container.appendChild(fragment);
    }

    handleTocClick(e) {
      e.preventDefault();
      const targetId = e.currentTarget.getAttribute('href').slice(1);
      const targetElement = document.getElementById(targetId);
      
      if (targetElement) {
        const offsetTop = targetElement.offsetTop - this.config.scrollOffset + 10;
        window.scrollTo({
          top: offsetTop,
          behavior: 'smooth'
        });
        
        // Update URL hash without scrolling
        history.pushState(null, null, `#${targetId}`);
        
        // Update active state
        this.setActiveItem(targetId);
      }
    }

    setupScrollSpy() {
      let ticking = false;
      
      const updateActiveItem = () => {
        const scrollPosition = window.scrollY + this.config.scrollOffset + 50;
        
        // Find the heading that is currently in view
        let currentHeading = this.headings[0];
        
        for (const heading of this.headings) {
          if (heading.element.offsetTop <= scrollPosition) {
            currentHeading = heading;
          }
        }
        
        if (currentHeading) {
          this.setActiveItem(currentHeading.id);
        }
      };

      window.addEventListener('scroll', () => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            updateActiveItem();
            ticking = false;
          });
          ticking = true;
        }
      }, { passive: true });

      // Initial check
      updateActiveItem();
    }

    setActiveItem(id) {
      this.tocItems.forEach(item => {
        if (item.heading.id === id) {
          item.link.classList.add(this.config.activeClass);
          // Scroll TOC item into view if needed
          const container = this.container.parentElement;
          const itemRect = item.element.getBoundingClientRect();
          const containerRect = container.getBoundingClientRect();
          
          if (itemRect.top < containerRect.top || itemRect.bottom > containerRect.bottom) {
            item.element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        } else {
          item.link.classList.remove(this.config.activeClass);
        }
      });
    }

    handleInitialHash() {
      if (window.location.hash) {
        const targetId = window.location.hash.slice(1);
        const targetElement = document.getElementById(targetId);
        
        if (targetElement) {
          setTimeout(() => {
            const offsetTop = targetElement.offsetTop - this.config.scrollOffset;
            window.scrollTo({
              top: offsetTop,
              behavior: 'smooth'
            });
            this.setActiveItem(targetId);
          }, 100);
        }
      }
    }
  }

  // ==========================================
  // SEARCH FUNCTIONALITY
  // ==========================================

  class Search {
    constructor(config) {
      this.config = config.search;
      this.inputs = document.querySelectorAll(this.config.inputSelector);
      this.debounceTimer = null;
      this.debounceDelay = 300;
      this.minQueryLength = 2;
      this.currentController = null;
      this.init();
    }

    init() {
      this.setupKeyboardShortcut();
      this.setupInputFocus();
      this.setupAjaxSearch();
    }

    setupKeyboardShortcut() {
      document.addEventListener('keydown', (e) => {
        // Ctrl+K or Cmd+K
        if ((e.ctrlKey || e.metaKey) && e.key === this.config.shortcut) {
          e.preventDefault();
          this.focusFirstInput();
        }

        // Escape to close search results and blur
        if (e.key === 'Escape') {
          this.closeAllResults();
          document.activeElement.blur();
        }
      });
    }

    setupInputFocus() {
      this.inputs.forEach(input => {
        input.addEventListener('focus', () => {
          input.parentElement.classList.add('focused');
        });

        input.addEventListener('blur', () => {
          // Delay to allow click on results
          setTimeout(() => {
            input.parentElement.classList.remove('focused');
            this.closeResults(input);
          }, 200);
        });
      });
    }

    setupAjaxSearch() {
      this.inputs.forEach(input => {
        const resultsContainer = input.parentElement.querySelector('.search-results');
        if (!resultsContainer) return;

        input.addEventListener('input', () => {
          const query = input.value.trim();

          // Sync inputs: when one search input changes, update the others
          const value = input.value;
          this.inputs.forEach(other => {
            if (other !== input) {
              other.value = value;
            }
          });

          if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
          }

          if (query.length < this.minQueryLength) {
            this.closeResults(input);
            return;
          }

          this.debounceTimer = setTimeout(() => {
            this.performSearch(query, resultsContainer);
          }, this.debounceDelay);
        });
      });

      // Close results when clicking outside
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-wrapper')) {
          this.closeAllResults();
        }
      });
    }

    async performSearch(query, resultsContainer) {
      // Abort previous request if still pending
      if (this.currentController) {
        this.currentController.abort();
      }
      this.currentController = new AbortController();

      // Show loading state
      resultsContainer.innerHTML = '<div class="search-loading">Vyhledávání...</div>';
      resultsContainer.classList.add('active');

      try {
        const response = await fetch(
          '/__vexeworks__/search/?q=' + encodeURIComponent(query),
          { signal: this.currentController.signal }
        );

        if (!response.ok) {
          throw new Error('Chyba serveru');
        }

        const data = await response.json();
        this.renderResults(data, resultsContainer);
      } catch (err) {
        if (err.name === 'AbortError') return;
        resultsContainer.innerHTML = '<div class="search-empty">Nepodařilo se vyhledat. Zkuste to znovu.</div>';
      } finally {
        this.currentController = null;
      }
    }

    renderResults(data, container) {
      if (!data.results || data.results.length === 0) {
        container.innerHTML = '<div class="search-empty">Žádné výsledky pro „' + this.escapeHtml(data.query) + '"</div>';
        container.classList.add('active');
        return;
      }

      const items = data.results.map(result => {
        const typeLabel = result.type === 'page' ? 'Stránka' : 'Obsah';
        const typeClass = result.type === 'page' ? 'type-page' : 'type-block';
        return '<a href="' + this.escapeHtml(result.url) + '" class="search-result-item">' +
          '<span class="search-result-type ' + typeClass + '">' + typeLabel + '</span>' +
          '<span class="search-result-title">' + this.escapeHtml(result.title) + '</span>' +
          '<span class="search-result-snippet">' + this.escapeHtml(result.snippet) + '</span>' +
          '</a>';
      }).join('');

      container.innerHTML = items +
        '<div class="search-footer">' + data.count + ' ' + this.pluralize(data.count) + ' pro „' + this.escapeHtml(data.query) + '"</div>';
      container.classList.add('active');
    }

    pluralize(count) {
      if (count === 1) return 'výsledek';
      if (count >= 2 && count <= 4) return 'výsledky';
      return 'výsledků';
    }

    escapeHtml(text) {
      const div = document.createElement('div');
      div.appendChild(document.createTextNode(text));
      return div.innerHTML;
    }

    closeResults(input) {
      const resultsContainer = input.parentElement.querySelector('.search-results');
      if (resultsContainer) {
        resultsContainer.classList.remove('active');
      }
    }

    closeAllResults() {
      document.querySelectorAll('.search-results').forEach((el) => {
        el.classList.remove('active');
      });
    }

    focusFirstInput() {
      if (this.inputs.length > 0) {
        this.inputs[0].focus();
        this.inputs[0].select();
      }
    }
  }

  // ==========================================
  // SIDEBAR NAVIGATION
  // ==========================================

  class SidebarNavigation {
    constructor(config) {
      this.config = config.nav;
      this.sidebar = document.querySelector(this.config.sidebarSelector);
      
      if (this.sidebar) {
        this.init();
      }
    }

    init() {
      this.highlightCurrentPage();
      this.setupCollapsibleSections();
    }

    highlightCurrentPage() {
      const currentPath = window.location.pathname.split('/').pop() || 'index.html';
      const links = this.sidebar.querySelectorAll('a');
      
      links.forEach(link => {
        const href = link.getAttribute('href');
        if (href === currentPath || (currentPath === '' && href === 'index.html')) {
          link.classList.add(this.config.activeClass);
          
          // Expand parent sections
          const parentList = link.closest('ul');
          if (parentList) {
            const parentLi = parentList.parentElement;
            if (parentLi && parentLi.tagName === 'LI') {
              parentLi.classList.add('expanded');
            }
          }
        }
      });
    }

    setupCollapsibleSections() {
      // Future: Add collapsible behavior for long navigation trees
    }
  }

  // ==========================================
  // SMOOTH SCROLL FOR ANCHOR LINKS
  // ==========================================

  class SmoothScroll {
    constructor() {
      this.init();
    }

    init() {
      document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', (e) => {
          const targetId = anchor.getAttribute('href').slice(1);
          const targetElement = document.getElementById(targetId);
          
          if (targetElement && targetElement.closest('.user-content')) {
            e.preventDefault();
            
            const offsetTop = targetElement.offsetTop - 100;
            window.scrollTo({
              top: offsetTop,
              behavior: 'smooth'
            });
            
            // Update URL
            history.pushState(null, null, `#${targetId}`);
          }
        });
      });
    }
  }

  // ==========================================
  // COPY CODE BUTTON
  // ==========================================

  class CodeBlocks {
    constructor() {
      this.init();
    }

    init() {
      const codeBlocks = document.querySelectorAll('.user-content pre');
      
      codeBlocks.forEach(block => {
        this.addCopyButton(block);
      });
    }

    addCopyButton(pre) {
      const button = document.createElement('button');
      button.className = 'copy-code-btn';
      button.type = 'button';
      button.setAttribute('aria-label', 'Kopírovat kód');
      button.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
      `;
      
      // Style the button
      Object.assign(button.style, {
        position: 'absolute',
        top: '0.5rem',
        right: '0.5rem',
        padding: '0.375rem',
        background: 'rgba(255, 255, 255, 0.1)',
        border: 'none',
        borderRadius: '4px',
        color: '#94a3b8',
        cursor: 'pointer',
        transition: 'all 0.2s'
      });

      // Make pre relatively positioned
      pre.style.position = 'relative';
      pre.appendChild(button);

      button.addEventListener('click', async () => {
        const code = pre.querySelector('code');
        const text = code ? code.textContent : pre.textContent;
        
        try {
          await navigator.clipboard.writeText(text);
          button.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          `;
          button.style.color = '#22c55e';
          
          setTimeout(() => {
            button.innerHTML = `
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
            `;
            button.style.color = '#94a3b8';
          }, 2000);
        } catch (err) {
          console.error('Failed to copy:', err);
        }
      });
    }
  }

  // ==========================================
  // MOBILE NAVIGATION
  // ==========================================

  class MobileNavigation {
    constructor() {
      this.toggle = document.querySelector('.mobile-menu-toggle');
      this.nav = document.querySelector('.header-nav');
      this.overlay = null;
      
      if (this.toggle && this.nav) {
        this.init();
      }
    }

    init() {
      this.createOverlay();
      
      this.toggle.addEventListener('click', () => {
        this.toggleMenu();
      });

      this.overlay.addEventListener('click', () => {
        this.closeMenu();
      });

      // Close on Escape key
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          this.closeMenu();
        }
      });

      // Close menu when a nav link is clicked
      this.nav.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
          this.closeMenu();
        });
      });
    }

    createOverlay() {
      this.overlay = document.createElement('div');
      this.overlay.className = 'mobile-overlay';
      document.body.appendChild(this.overlay);
    }

    toggleMenu() {
      const isOpen = document.body.classList.toggle('mobile-menu-open');
      this.toggle.setAttribute('aria-expanded', isOpen);
    }

    closeMenu() {
      document.body.classList.remove('mobile-menu-open');
      this.toggle.setAttribute('aria-expanded', 'false');
    }
  }

  // ==========================================
  // BACK TO TOP BUTTON
  // ==========================================

  class BackToTop {
    constructor() {
      this.init();
    }

    init() {
      // Create button
      const button = document.createElement('button');
      button.className = 'back-to-top';
      button.setAttribute('aria-label', 'Nahoru');
      button.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="18 15 12 9 6 15"></polyline>
        </svg>
      `;

      Object.assign(button.style, {
        position: 'fixed',
        bottom: '2rem',
        right: '2rem',
        width: '44px',
        height: '44px',
        borderRadius: '50%',
        background: '#2563eb',
        color: 'white',
        border: 'none',
        cursor: 'pointer',
        display: 'none',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
        transition: 'all 0.3s',
        zIndex: '1000'
      });

      document.body.appendChild(button);

      // Show/hide based on scroll
      window.addEventListener('scroll', () => {
        if (window.scrollY > 400) {
          button.style.display = 'flex';
        } else {
          button.style.display = 'none';
        }
      }, { passive: true });

      // Scroll to top on click
      button.addEventListener('click', () => {
        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      });

      // Hover effect
      button.addEventListener('mouseenter', () => {
        button.style.transform = 'translateY(-2px)';
        button.style.boxShadow = '0 6px 16px rgba(0, 0, 0, 0.2)';
      });

      button.addEventListener('mouseleave', () => {
        button.style.transform = 'translateY(0)';
        button.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
      });
    }
  }

  // ==========================================
  // PROGRESS INDICATOR
  // ==========================================

  class ReadingProgress {
    constructor() {
      this.init();
    }

    init() {
      const content = document.querySelector('.user-content');
      if (!content) return;

      // Create progress bar
      const progressBar = document.createElement('div');
      progressBar.className = 'reading-progress';

      Object.assign(progressBar.style, {
        position: 'fixed',
        top: '0',
        left: '0',
        width: '0%',
        height: '3px',
        background: 'linear-gradient(90deg, #2563eb, #06b6d4)',
        zIndex: '9999',
        transition: 'width 0.1s linear'
      });

      document.body.appendChild(progressBar);

      // Update progress on scroll
      window.addEventListener('scroll', () => {
        const contentTop = content.offsetTop;
        const contentHeight = content.offsetHeight;
        const windowHeight = window.innerHeight;
        const scrolled = window.scrollY;
        
        const progress = Math.min(
          Math.max((scrolled - contentTop + windowHeight) / contentHeight, 0),
          1
        );
        
        progressBar.style.width = `${progress * 100}%`;
      }, { passive: true });
    }
  }

  // ==========================================
  // INITIALIZE
  // ==========================================

  function init() {
    new TableOfContents(CONFIG);
    new Search(CONFIG);
    new SidebarNavigation(CONFIG);
    new SmoothScroll();
    new CodeBlocks();
    new MobileNavigation();
    new BackToTop();
    new ReadingProgress();
  }

  // Run when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
