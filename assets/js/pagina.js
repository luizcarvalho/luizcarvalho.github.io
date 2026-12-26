/**
 * Camada comum a todas as páginas: menu, vídeos, índices, botões de copiar,
 * filtro do blog, busca antecipada e ano do rodapé. Cada recurso só liga se a
 * página tiver a marcação dele, então o mesmo arquivo serve para o site inteiro.
 *
 * Animações de entrada e de rolagem ficam em styles.css (seção MOTION).
 */
(() => {
  // Quem pede "menos movimento" no sistema recebe as mesmas trocas, sem animação
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Menu ----------
  function initNavbar() {
    const navbar = document.getElementById('navbar');
    const toggle = document.getElementById('nav-toggle');
    const menu = document.getElementById('nav-menu');
    if (!navbar || !toggle || !menu) return;

    const onScroll = () => navbar.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const isOpen = () => navbar.classList.contains('menu-open');
    const setOpen = open => {
      navbar.classList.toggle('menu-open', open);
      // Trava a rolagem da página atrás do menu
      document.documentElement.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    };

    toggle.addEventListener('click', () => setOpen(!isOpen()));

    menu.addEventListener('click', event => {
      if (event.target.closest('a')) setOpen(false);
    });

    // Toque fora do menu fecha
    document.addEventListener('click', event => {
      if (isOpen() && !menu.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isOpen()) {
        setOpen(false);
        toggle.focus();
      }
    });

    // Tab para fora do menu também fecha
    navbar.addEventListener('focusout', event => {
      if (isOpen() && event.relatedTarget && !navbar.contains(event.relatedTarget)) setOpen(false);
    });

    // O menu some ao voltar para a largura de computador
    window.matchMedia('(min-width: 961px)').addEventListener('change', event => {
      if (event.matches) setOpen(false);
    });
  }

  // ---------- Vídeos ----------
  // O cartão é um link comum para o YouTube. Com JavaScript, o clique abre o
  // player na própria página. Ctrl/Cmd + clique continua abrindo em nova aba.
  function initVideos() {
    document.addEventListener('click', event => {
      const card = event.target.closest('a[data-video]');
      if (!card || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();

      const title = card.querySelector('.video-title')?.textContent.trim()
        || card.getAttribute('aria-label') || 'Vídeo do YouTube';
      const player = document.createElement('iframe');
      player.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(card.dataset.video)}?autoplay=1&rel=0`;
      player.title = title;
      player.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      player.allowFullscreen = true;

      // Troca o link por um <div>: um player dentro de um link não recebe foco
      const holder = document.createElement('div');
      holder.className = `${card.className} is-playing`;
      while (card.firstChild) holder.appendChild(card.firstChild);
      const frame = holder.querySelector('.video-thumbnail') || holder;
      frame.replaceChildren(player);
      card.replaceWith(holder);
      player.focus();
    });
  }

  // ---------- Índices: "Nesta página" (serviços) e "Neste post" (blog) ----------
  function initPageNav() {
    // No computador o índice do post fica aberto ao lado do texto
    const details = document.querySelector('.toc details');
    if (details) {
      const wide = window.matchMedia('(min-width: 861px)');
      const sync = () => { details.open = wide.matches; };
      wide.addEventListener('change', sync);
      sync();
      details.addEventListener('click', event => {
        if (!wide.matches && event.target.closest('a')) details.open = false;
      });
    }

    const nav = document.querySelector('.page-nav, .toc');
    if (!nav || !('IntersectionObserver' in window)) return;

    const links = [...nav.querySelectorAll('a[href^="#"]')]
      .map(link => ({ link, target: document.getElementById(link.getAttribute('href').slice(1)) }))
      .filter(entry => entry.target);
    if (!links.length) return;

    const strip = nav.querySelector('ul, ol');
    let current = null;
    // Posição da marca que desliza até a seção atual (styles.css, seção MOTION)
    const placeMark = () => {
      strip?.style.setProperty('--mark-x', `${current ? current.link.offsetLeft : 0}px`);
      strip?.style.setProperty('--mark-w', String(current ? current.link.offsetWidth : 0));
    };
    const update = () => {
      // Seção atual: a última cujo início já passou do terço superior da tela
      const line = window.innerHeight / 3;
      const passed = links.filter(entry => entry.target.getBoundingClientRect().top <= line);
      const next = passed[passed.length - 1] || null;
      if (next === current) return;
      current?.link.removeAttribute('aria-current');
      next?.link.setAttribute('aria-current', 'true');
      current = next;
      placeMark();
      // Mantém o item atual à vista na faixa rolável do celular
      if (next && strip && strip.scrollWidth > strip.clientWidth) {
        strip.scrollTo({ left: next.link.offsetLeft - strip.clientWidth / 2 + next.link.offsetWidth / 2 });
      }
    };

    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; update(); });
    }, { passive: true });
    window.addEventListener('resize', placeMark);
    document.fonts?.ready.then(placeMark);
    update();
  }

  // ---------- Botões de copiar (prompts dos posts, bio e cores do media kit) ----------
  function initCopyButtons() {
    document.querySelectorAll('.copy-btn[data-target]').forEach(button => {
      const code = document.getElementById(button.dataset.target);
      if (!code) return;
      if (!navigator.clipboard) { button.hidden = true; return; }
      const label = button.textContent.trim();
      const name = button.getAttribute('aria-label');
      let timer;
      button.setAttribute('aria-live', 'polite');
      button.addEventListener('click', async () => {
        // A largura fica: o texto novo é mais curto e o vizinho não pode pular
        button.style.minWidth = `${button.offsetWidth}px`;
        // Em texto corrido, as quebras de linha do HTML não fazem parte do conteúdo
        const text = code.closest('pre') ? code.textContent : code.textContent.replace(/\s+/g, ' ').trim();
        try {
          await navigator.clipboard.writeText(text);
          button.textContent = 'Copiado';
          button.dataset.copied = 'true';
        } catch {
          // Sem permissão para copiar: seleciona o texto para a pessoa usar Ctrl+C
          window.getSelection().selectAllChildren(code);
          button.textContent = 'Selecionado: use Ctrl+C';
        }
        // Sem o aria-label, o leitor de tela anuncia o novo texto do botão
        button.removeAttribute('aria-label');
        clearTimeout(timer);
        timer = setTimeout(() => {
          button.textContent = label;
          if (name) button.setAttribute('aria-label', name);
          button.dataset.copied = 'false';
          button.style.minWidth = '';
        }, 2200);
      });
    });
  }

  // ---------- Filtro por tema (blog/index.html) ----------
  function initPostFilter() {
    const filter = document.querySelector('.post-filter');
    if (!filter) return;
    const buttons = [...filter.querySelectorAll('button[data-grupo]')];
    const cards = [...document.querySelectorAll('.post-card[data-grupo]')];
    const status = filter.querySelector('[role="status"]');

    const apply = group => {
      let shown = 0;
      cards.forEach(card => {
        card.hidden = group !== 'todos' && card.dataset.grupo !== group;
        if (!card.hidden) shown += 1;
      });
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.grupo === group)));
      document.querySelector('.post-cards')?.toggleAttribute('data-filtrado', group !== 'todos');
      status.textContent = shown === 1 ? '1 post' : `${shown} posts`;
    };

    // Os cartões que continuam deslizam até o novo lugar, em vez de pular
    let running = null;
    const applySmoothly = group => {
      cards.forEach((card, i) => { card.style.viewTransitionName = `post-${i}`; });
      const transition = document.startViewTransition(() => apply(group));
      running = transition;
      transition.finished.finally(() => {
        if (running === transition) cards.forEach(card => { card.style.viewTransitionName = ''; });
      });
    };

    filter.addEventListener('click', event => {
      const button = event.target.closest('button[data-grupo]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      if (calm.matches || !document.startViewTransition) apply(button.dataset.grupo);
      else applySmoothly(button.dataset.grupo);
    });
    filter.hidden = false;
    apply('todos');
  }

  // ---------- Busca antecipada ----------
  // Pede a próxima página quando o ponteiro para sobre o link, então ela abre
  // quase na hora. Só Chrome e Edge entendem; em economia de dados, eles desistem.
  function initPrefetch() {
    if (!window.HTMLScriptElement?.supports?.('speculationrules')) return;
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({
      prefetch: [{
        where: {
          and: [
            { href_matches: '/*' },
            { not: { href_matches: '/api/*' } },
            { not: { href_matches: '/assets/*' } },
            { not: { selector_matches: '[download], [target="_blank"]' } }
          ]
        },
        eagerness: 'moderate'
      }]
    });
    document.head.append(rules);
  }

  // ---------- Rodapé ----------
  function initFooterYear() {
    const year = document.getElementById('footer-year');
    if (year) year.textContent = new Date().getFullYear();
  }

  function init() {
    initNavbar();
    initVideos();
    initPageNav();
    initCopyButtons();
    initPostFilter();
    initPrefetch();
    initFooterYear();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
