#!/usr/bin/env python3
"""Mantém iguais as partes repetidas do site, que não tem etapa de build.

index.html é a fonte do topo e do rodapé. blog/index.html é a fonte da ordem dos
posts. A partir das duas, este script atualiza:

  - o topo e o rodapé de todas as páginas;
  - o código do Google Analytics das páginas indexáveis, inclusive as novas;
  - a versão (?v=AAAAMMDD) dos arquivos CSS e JS, lida do link de styles.css
    em index.html;
  - os três posts mais recentes na home;
  - o índice "Neste post" e os links de post anterior e próximo em cada post;
  - o feed RSS do blog (blog/feed.xml) e o link para ele nas páginas do blog;
  - o <lastmod> de cada página em sitemap.xml, lido da <meta name="last-modified">.

No HTML, só mexe entre os comentários <!-- topo -->, <!-- rodape -->, <!-- analytics -->,
<!-- indice -->, <!-- vizinhos --> e <!-- ultimos-posts -->. Páginas sem esses comentários (por
exemplo, a versão para impressão do portfólio) ficam como estão. A data
"Conteúdo revisado e atualizado em" do rodapé é de cada página e é preservada.

Uso:
  python3 scripts/sync_layout.py           # grava as mudanças
  python3 scripts/sync_layout.py --check   # só lista o que está diferente
"""

import re
import sys
import unicodedata
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from html import unescape
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://luizcarvalho.com"
BRASILIA = timezone(timedelta(hours=-3))
FEED_LINK = '<link rel="alternate" type="application/rss+xml" title="Blog de Luiz Carvalho" href="/blog/feed.xml">'
IGNORED = {".git", "_arts", "assets", "docs", "node_modules", "teladividida", "workers"}

ASSET = re.compile(
    r'((?:href|src)=")(/(?:styles\.css|script\.js|blog/blog\.css|assets/js/[\w-]+\.js'
    r'|(?:calculadora|mediakit)/[\w-]+\.(?:css|js)))(?:\?v=[^"]*)?"'
)
FOOTER_DATE = re.compile(r'(<p class="footer-updated">.*?)<time\b.*?</time>', re.S)
POST_CARD = re.compile(r'[ \t]*<article class="post-card.*?</article>', re.S)


def marked(name):
    """Bloco entre <!-- nome ... --> e <!-- /nome -->, incluindo os comentários."""
    return re.compile(rf"[ \t]*<!-- {name}\b[^>]*-->.*?<!-- /{name} -->", re.S)


def find(pattern, text, where):
    match = pattern.search(text)
    if not match:
        sys.exit(f"Bloco não encontrado em {where}: {pattern.pattern}")
    return match


def plain(markup):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", markup)).strip()


def slugify(text):
    ascii_text = unicodedata.normalize("NFKD", unescape(text)).encode("ascii", "ignore").decode().lower()
    words = re.findall(r"[a-z0-9]+", ascii_text)[:7]
    while len(words) > 1 and len(words[-1]) < 3 and not words[-1].isdigit():
        words.pop()  # não termina em "a", "de", "o"
    return "-".join(words) or "secao"


def url_of(path):
    rel = path.relative_to(ROOT).as_posix()
    return "/" + rel.removesuffix("index.html")


def header_for(header, url, text):
    exact = f'<a href="{url}" class="nav-link">'
    header = header.replace(exact, exact[:-1] + ' aria-current="page">')
    if url.startswith("/blog/") and url != "/blog/":
        header = header.replace('<a href="/blog/" class="nav-link">', '<a href="/blog/" class="nav-link" aria-current="true">')
    if 'id="contato-form"' not in text:
        header = header.replace('href="#contato"', 'href="/#contato"')
    return header


def footer_for(footer, text):
    date = FOOTER_DATE.search(text)
    if date:
        time = re.search(r"<time\b.*?</time>", date.group(0), re.S).group(0)
        footer = FOOTER_DATE.sub(lambda match: match.group(1) + time, footer)
    if 'id="contato-form"' in text:
        footer = footer.replace('href="/#contato"', 'href="#contato"')
    return footer


def posts_in_order(hub):
    posts = []
    for card in POST_CARD.findall(hub):
        link = re.search(r'<h2><a href="(/blog/[^"]+/)">(.*?)</a></h2>', card, re.S)
        posts.append({"url": link.group(1), "title": plain(link.group(2)), "card": card})
    return posts


def latest_posts(posts):
    """Na home os três cartões são iguais. No blog, o primeiro é maior e a foto dele
    carrega com prioridade, o que aqui só atrasaria o topo da página."""
    cards = []
    for post in posts[:3]:
        image = (
            f'<img class="post-card-img" src="{post["url"]}img/mini.webp" alt="" width="640" height="360"\n'
            f'{" " * 28}loading="lazy" decoding="async">'
        )
        card = re.sub(r"<article\b[^>]*>", '<article class="post-card">', post["card"])
        card = re.sub(r"<img\b[^>]*>", image, card)
        card = card.replace("<h2>", "<h3>").replace("</h2>", "</h3>")
        cards.append(card)
    indent = " " * 20
    return f"{indent}<!-- ultimos-posts -->\n" + "\n".join(cards) + f"\n{indent}<!-- /ultimos-posts -->"


def neighbours(posts, index):
    links = []
    if index + 1 < len(posts):
        links.append(("prev", "Post anterior", posts[index + 1]))
    if index > 0:
        links.append(("next", "Próximo post", posts[index - 1]))
    pad = " " * 24
    items = "\n".join(
        f'{pad}    <a class="post-nav-{kind}" href="{post["url"]}"><span>{label}</span>{post["title"]}</a>'
        for kind, label, post in links
    )
    return (
        f"{pad}<!-- vizinhos -->\n"
        f'{pad}<nav class="post-nav" aria-label="Outros posts">\n{items}\n{pad}</nav>\n'
        f"{pad}<!-- /vizinhos -->"
    )


def add_toc(text):
    """Dá um id a cada <h2> do texto do post e monta o índice com eles."""
    start = text.index('<div class="article-body">')
    end_match = re.search(r'<nav class="further-reading"', text[start:])
    end = start + end_match.start() if end_match else len(text)
    body = text[start:end]

    used, entries = set(re.findall(r'\bid="([^"]+)"', text[:start] + text[end:])), []

    def with_id(match):
        attrs, inner = match.group(1), match.group(2)
        found = re.search(r'\bid="([^"]+)"', attrs)
        slug = found.group(1) if found else slugify(plain(inner))
        base, count = slug, 2
        while not found and slug in used:
            slug, count = f"{base}-{count}", count + 1
        used.add(slug)
        entries.append((slug, plain(inner)))
        return match.group(0) if found else f'<h2 id="{slug}"{attrs}>{inner}</h2>'

    body = re.sub(r"<h2\b([^>]*)>(.*?)</h2>", with_id, body, flags=re.S)
    pad = " " * 20
    items = "\n".join(f'{pad}            <li><a href="#{slug}">{title}</a></li>' for slug, title in entries)
    toc = (
        f"{pad}<!-- indice -->\n"
        f'{pad}<nav class="toc" aria-label="Neste post">\n'
        f"{pad}    <details>\n{pad}        <summary>Neste post</summary>\n"
        f"{pad}        <ol>\n{items}\n{pad}        </ol>\n{pad}    </details>\n{pad}</nav>\n"
        f"{pad}<!-- /indice -->"
    )
    text = text[:start] + body + text[end:]
    return marked("indice").sub(lambda _: toc, text)


def meta(text, name):
    found = re.search(rf'<meta\s+name="{name}"\s+content="([^"]*)"', text)
    return unescape(found.group(1)) if found else ""


def feed(posts, hub):
    items = []
    for post in posts:
        page = (ROOT / post["url"].strip("/") / "index.html").read_text(encoding="utf-8")
        date = datetime.fromisoformat(re.search(r'<time\s+datetime="([\d-]+)"', post["card"]).group(1))
        tag = plain(re.search(r'<span class="tag">(.*?)</span>', post["card"], re.S).group(1))
        link = SITE + post["url"]
        items.append(
            "    <item>\n"
            f"      <title>{escape(unescape(post['title']))}</title>\n"
            f"      <link>{link}</link>\n"
            f'      <guid isPermaLink="true">{link}</guid>\n'
            f"      <pubDate>{format_datetime(date.replace(hour=12, tzinfo=BRASILIA))}</pubDate>\n"
            f"      <category>{escape(unescape(tag))}</category>\n"
            f"      <description>{escape(meta(page, 'description'))}</description>\n"
            "    </item>\n"
        )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        "<!-- Gerado por scripts/sync_layout.py a partir de blog/index.html -->\n"
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n'
        "    <title>Blog de Luiz Carvalho</title>\n"
        f"    <link>{SITE}/blog/</link>\n"
        f"    <description>{escape(meta(hub, 'description'))}</description>\n"
        "    <language>pt-BR</language>\n"
        f'    <atom:link href="{SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>\n'
        + "".join(items)
        + "  </channel>\n</rss>\n"
    )


def sitemap(text, pages):
    """Copia a data de revisão de cada página e avisa sobre endereços que faltam ou sobram."""
    listed = set()

    def with_date(match):
        url = match.group(2)
        listed.add(url)
        if url.split("/")[1] in IGNORED:
            return match.group(0)
        if url not in pages:
            print(f"Aviso: {url} está em sitemap.xml, mas a página não existe ou não é indexável")
            return match.group(0)
        return match.group(1) + pages[url] + match.group(4)

    text = re.sub(rf"(<loc>{SITE}(/[^<]*)</loc>\s*<lastmod>)([^<]*)(</lastmod>)", with_date, text)
    for url in sorted(set(pages) - listed):
        print(f"Aviso: {url} não está em sitemap.xml")
    return text


def main():
    check = "--check" in sys.argv[1:]
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    hub = (ROOT / "blog" / "index.html").read_text(encoding="utf-8")
    header = find(marked("topo"), home, "index.html").group(0)
    footer = find(marked("rodape"), home, "index.html").group(0)
    analytics = find(marked("analytics"), home, "index.html").group(0)
    version = find(re.compile(r"/styles\.css\?v=([\w.-]+)"), home, "index.html").group(1)
    posts = posts_in_order(hub)
    order = {post["url"]: index for index, post in enumerate(posts)}

    changed, indexable = [], {}

    def save(path, before, after):
        if after != before:
            changed.append(path.relative_to(ROOT).as_posix())
            if not check:
                path.write_text(after, encoding="utf-8")

    for path in sorted(ROOT.rglob("*.html")):
        if path.relative_to(ROOT).parts[0] in IGNORED:
            continue
        text = before = path.read_text(encoding="utf-8")
        if not marked("topo").search(text):
            continue
        url = url_of(path)

        if url != "/":
            text = marked("topo").sub(lambda _: header_for(header, url, text), text)
            text = marked("rodape").sub(lambda _: footer_for(footer, text), text)
        else:
            text = marked("ultimos-posts").sub(lambda _: latest_posts(posts), text)
        text = ASSET.sub(rf'\g<1>\g<2>?v={version}"', text)
        if url.startswith("/blog/") and FEED_LINK not in text:
            text = re.sub(r'([ \t]*)(<link rel="canonical"[^>]*>)', rf"\1\2\n\1{FEED_LINK}", text, count=1)
        if meta(text, "robots").startswith("index"):
            indexable[url] = meta(text, "last-modified")
            if marked("analytics").search(text):
                text = marked("analytics").sub(lambda _: analytics, text)
            else:
                text = text.replace("</head>", f"{analytics}\n</head>", 1)

        if url in order:
            text = add_toc(text)
            text = marked("vizinhos").sub(lambda _: neighbours(posts, order[url]), text)
        elif url.startswith("/blog/") and url != "/blog/":
            print(f"Aviso: {url} não está em blog/index.html")

        save(path, before, text)

    path = ROOT / "sitemap.xml"
    before = path.read_text(encoding="utf-8")
    save(path, before, sitemap(before, indexable))

    path = ROOT / "blog" / "feed.xml"
    save(path, path.read_text(encoding="utf-8") if path.exists() else "", feed(posts, hub))

    verb = "Diferente" if check else "Atualizado"
    print("\n".join(f"{verb}: {name}" for name in changed) or "Tudo em dia.")
    if check and changed:
        sys.exit(1)


if __name__ == "__main__":
    main()
