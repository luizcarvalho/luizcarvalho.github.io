/**
 * Home: lista "Artigos no Medium".
 * Menu, vídeos e rodapé ficam em assets/js/pagina.js; o formulário de contato,
 * em assets/js/contato.js.
 *
 * O HTML já traz os artigos mais recentes em links comuns, para buscadores e
 * para quem está sem JavaScript. Este arquivo troca a lista pelo feed ao vivo
 * e, se tudo falhar, deixa a lista do HTML como está.
 */

// RSS do Medium servido pelo Cloudflare Worker em workers/medium-feed (o Medium
// não envia cabeçalhos CORS). URL absoluta para funcionar no servidor local.
const MEDIUM_FEED_PROXY = 'https://luizcarvalho.com/api/medium-feed';
// Reserva caso o Worker falhe: cópia gerada por scripts/update_articles.py
const ARTICLES_JSON_URL = '/assets/data/articles.json';
const ARTICLES_PER_PAGE = 4;

async function fetchLiveArticles() {
  const response = await fetch(MEDIUM_FEED_PROXY);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('RSS inválido');

  return [...xml.querySelectorAll('item')].map(item => {
    const text = selector => item.querySelector(selector)?.textContent.trim() || '';
    return {
      title: text('title'),
      // Remove o parâmetro de rastreamento "?source=rss..."
      link: text('link').split('?source=')[0],
      pubDate: text('pubDate')
    };
  });
}

async function fetchCachedArticles() {
  const response = await fetch(ARTICLES_JSON_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()).items || [];
}

function createArticleItem({ title, link, pubDate }) {
  const item = document.createElement('li');

  const anchor = document.createElement('a');
  anchor.href = link;
  anchor.target = '_blank';
  anchor.rel = 'noopener';
  anchor.textContent = title;
  item.append(anchor);

  const date = new Date(pubDate);
  if (!Number.isNaN(date.getTime())) {
    const time = document.createElement('time');
    time.dateTime = date.toISOString().slice(0, 10);
    time.textContent = date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
    item.append(time);
  }
  return item;
}

async function loadMediumArticles(list, moreButton) {
  let articles;
  try {
    articles = await fetchLiveArticles();
  } catch (liveError) {
    console.warn('Feed ao vivo indisponível, usando cópia local:', liveError);
    try {
      articles = await fetchCachedArticles();
    } catch (cacheError) {
      console.warn('Cópia local indisponível, mantendo a lista do HTML:', cacheError);
      return;
    }
  }

  articles = articles.filter(article => article.title && article.link.startsWith('https://'));
  if (!articles.length) return;

  let shown = 0;
  const showNext = () => {
    const batch = articles.slice(shown, shown + ARTICLES_PER_PAGE).map(createArticleItem);
    if (shown === 0) list.replaceChildren(...batch);
    else list.append(...batch);
    shown += batch.length;
    moreButton.hidden = shown >= articles.length;
    return batch;
  };

  showNext();
  moreButton.addEventListener('click', () => {
    // O foco segue para o primeiro artigo novo
    showNext()[0]?.querySelector('a').focus();
  });
}

(() => {
  const list = document.getElementById('medium-lista');
  const moreButton = document.getElementById('medium-mais');
  if (!list || !moreButton) return;

  if (!('IntersectionObserver' in window)) {
    loadMediumArticles(list, moreButton);
    return;
  }
  // O feed traz o texto completo dos artigos: só baixa perto da seção
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    loadMediumArticles(list, moreButton);
  }, { rootMargin: '800px 0px' });
  observer.observe(list);
})();
