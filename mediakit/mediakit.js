/**
 * MEDIA KIT — lista "Todos os arquivos"
 * Lê mediakit/images.json (gerado por scripts/build_mediakit.py) e monta um
 * <details> por categoria. As miniaturas de cada grupo só entram na página
 * quando a pessoa abre o grupo.
 */
(function () {
  'use strict';

  const root = document.getElementById('mk-arquivos');
  if (!root) return;

  const LABELS = {
    'animado': 'Animado (GIF)',
    'com-espacamento': 'Com espaçamento',
    'sem-fundo-com-espacamento': 'Sem fundo, com espaçamento',
    'sem-fundo-recorte-justo': 'Sem fundo, recorte justo',
    'circulo-recortado': 'Círculo recortado',
    'estudio-escuro': 'Estúdio escuro',
    'simbolo': 'Símbolo',
    'simbolo-preto': 'Símbolo preto',
    'simbolo-branco': 'Símbolo branco',
    'simbolo-vermelho': 'Símbolo vermelho',
    'x-twitter-1500x500': 'X (Twitter) 1500×500',
    'x-twitter': 'X (Twitter)',
    'tiktok-shorts-cortes': 'TikTok, Shorts e cortes',
    'whatsapp-telegram-discord': 'WhatsApp, Telegram e Discord',
    'header-navbar-site': 'Menu do site',
    'assinatura-email': 'Assinatura de e-mail',
    'favicons-e-apps': 'Favicons e apps',
    'opengraph-seo': 'Imagem de compartilhamento (Open Graph)',
    'icone-arredondado-vermelho': 'Ícone arredondado vermelho',
    'icone-arredondado-preto': 'Ícone arredondado preto',
    'icone-arredondado-branco': 'Ícone arredondado branco',
    'overlays-video': 'Sobreposição para vídeo',
    'vertical-cortes-1080x1920': 'Vertical 1080×1920',
    'horizontal-1920x1080': 'Horizontal 1920×1080',
    'site-email-eventos': 'Site, e-mail e eventos',
    'linkedin-empresa-1128x191': 'LinkedIn (empresa) 1128×191',
    'linkedin-pessoal-1584x396': 'LinkedIn (pessoal) 1584×396',
    'youtube-2560x1440': 'YouTube 2560×1440',
    'linkedin': 'LinkedIn',
    'youtube': 'YouTube',
    '4x5-retrato-feed': '4:5, retrato para o feed',
    '16x9-widescreen': '16:9, tela larga',
    '9x16-vertical-stories': '9:16, vertical para stories',
    '4x3-apresentacao': '4:3, apresentação',
    '3x1-faixa-horizontal': '3:1, faixa horizontal',
    '1x1-quadrado': '1:1, quadrado',
  };

  function label(segment) {
    if (LABELS[segment]) return LABELS[segment];
    const text = segment.replace(/-/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function card(file, group) {
    const figure = el('figure', 'mk-file');

    // Versões brancas precisam de um fundo escuro de apoio
    const isLight = /(?<!fundo-)branc[oa]|escuro/.test(file.path + file.name);
    const thumb = el('div', isLight ? 'mk-thumb on-dark' : 'mk-thumb');
    const img = new Image(file.w, file.h);
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = `${group.title}: ${file.name}`;
    img.src = file.src;
    thumb.append(img);

    const caption = el('figcaption');
    const name = el('span', 'mk-name', file.name);
    name.append(el('small', '', file.ext === 'svg' ? 'Vetor SVG' : `${file.ext.toUpperCase()}, ${file.w} × ${file.h} px`));

    const download = el('a', '', 'Baixar');
    download.href = file.src;
    download.download = `${file.name}.${file.ext}`;
    download.setAttribute('aria-label', `Baixar ${file.name}`);

    const copy = el('button', '', 'Copiar link');
    copy.type = 'button';
    copy.dataset.link = new URL(file.src, location.href).href;
    copy.setAttribute('aria-label', `Copiar link de ${file.name}`);
    copy.setAttribute('aria-live', 'polite');

    const actions = el('span', 'mk-actions');
    actions.append(download, copy);
    caption.append(name, actions);
    figure.append(thumb, caption);
    return figure;
  }

  function fill(details, group) {
    if (details.dataset.pronto) return;
    details.dataset.pronto = 'true';
    const byPath = new Map();
    group.images.forEach(file => {
      if (!byPath.has(file.path)) byPath.set(file.path, []);
      byPath.get(file.path).push(file);
    });
    byPath.forEach((files, path) => {
      if (path) details.append(el('h4', '', path.split('/').map(label).join(' / ')));
      const grid = el('div', 'mk-files');
      grid.append(...files.map(file => card(file, group)));
      details.append(grid);
    });
  }

  function openFromHash() {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target || !root.contains(target) || target.tagName !== 'DETAILS') return;
    target.open = true;
    target.scrollIntoView({ block: 'start' });
  }

  async function copyLink(button) {
    let copied = false;
    try {
      await navigator.clipboard.writeText(button.dataset.link);
      copied = true;
    } catch { /* sem permissão: o botão avisa abaixo */ }
    // Sem o aria-label, o leitor de tela anuncia o novo texto do botão
    const name = button.getAttribute('aria-label');
    button.removeAttribute('aria-label');
    button.textContent = copied ? 'Copiado' : 'Não copiou';
    setTimeout(() => {
      button.textContent = 'Copiar link';
      if (name) button.setAttribute('aria-label', name);
    }, 1800);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-link]');
    if (button) copyLink(button);
  });

  fetch('/mediakit/images.json')
    .then(response => {
      if (!response.ok) throw new Error(`images.json: ${response.status}`);
      return response.json();
    })
    .then(groups => {
      root.replaceChildren(...groups.map(group => {
        const details = el('details', 'mk-group');
        details.id = group.id;
        const summary = el('summary');
        summary.append(el('h3', '', group.title), el('span', '', `${group.images.length} arquivos`));
        details.append(summary);
        details.addEventListener('toggle', () => { if (details.open) fill(details, group); });
        return details;
      }));
      openFromHash();
      window.addEventListener('hashchange', openFromHash);
    })
    .catch(() => {
      root.replaceChildren(el('p', '', 'Não foi possível carregar a lista. Recarregue a página ou peça o arquivo por e-mail: contato@luizcarvalho.com.'));
    });
})();
