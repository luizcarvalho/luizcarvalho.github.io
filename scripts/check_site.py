#!/usr/bin/env python3
"""Confere o site antes de publicar. Não altera nenhum arquivo.

Erros (o script termina com código 1):
  - JSON-LD inválido ou FAQPage diferente do FAQ visível;
  - link, âncora ou imagem interna que não existe;
  - id repetido, página sem um único <h1> ou imagem sem alt;
  - datas de revisão ou de publicação que não batem entre si;
  - vídeos da home diferentes dos primeiros de /palestras/#videos.

Avisos (regras de texto e de SEO do CLAUDE.md):
  - frase com mais de 25 palavras, menos da metade dos parágrafos com conectivo;
  - título ou descrição fora do tamanho que cabe no Google.

Uso:
  python3 scripts/check_site.py
"""

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://luizcarvalho.com"
IGNORED = {".git", "_arts", "assets", "docs", "node_modules", "teladividida", "workers"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
MAX_WORDS = 25
CONNECTIVES = re.compile(
    r"\b(além disso|também|ainda|no entanto|por outro lado|porém|mas|contudo|entretanto|portanto|por isso"
    r"|como resultado|assim|afinal|primeiro|em seguida|depois|por fim|ao final|antes|por exemplo|ou seja"
    r"|na prática|da mesma forma|já|quando|enquanto|desde|hoje|agora|por sua vez|em resumo|nesse caso|então"
    r"|mesmo assim|porque|pois|aliás|inclusive|embora|apesar|ao contrário|em vez|para isso|com isso|logo)\b",
    re.I,
)


def squeeze(text):
    return re.sub(r"\s+", " ", text).strip()


class Page(HTMLParser):
    """Guarda só o que as conferências usam."""

    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.url = "/" + path.relative_to(ROOT).as_posix().removesuffix("index.html")
        self.stack, self.ids, self.meta = [], [], {}
        self.links, self.images, self.videos, self.json_ld = [], [], [], []
        self.headings, self.paragraphs, self.terms, self.answers = [], [], [], []
        self.title = self.footer_date = ""
        self.source = path.read_text(encoding="utf-8")
        self.feed(self.source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        if tag == "meta":
            self.meta[attrs.get("name") or attrs.get("property") or ""] = attrs.get("content", "")
        if tag == "img":
            self.images.append(attrs)
        if tag == "a":
            self.links.append(attrs.get("href") or "")
            if attrs.get("data-video") and "video-card" in attrs.get("class", ""):
                self.videos.append(attrs["data-video"])
        if tag == "time" and any(name == "footer" for name, *_ in self.stack):
            self.footer_date = attrs.get("datetime", "")
        if tag not in VOID:
            self.stack.append((tag, attrs, []))

    def handle_data(self, data):
        for _, _, parts in self.stack:
            parts.append(data)

    def handle_endtag(self, tag):
        while self.stack:
            name, attrs, parts = self.stack.pop()
            raw = "".join(parts)
            text = squeeze(raw)
            if name == "title":
                self.title = self.title or text
            elif name == "script" and attrs.get("type") == "application/ld+json":
                self.json_ld.append(raw)
            elif name == "h1" or name == "h2" or name == "h3":
                self.headings.append((name, text))
            elif name == "dt":
                self.terms.append(text)
            elif name in ("dd", "p"):
                if name == "dd":
                    self.answers.append(text)
                if not any(item[0] == "footer" for item in self.stack):
                    self.paragraphs.append(text)
            if name == tag:
                break


def nodes(value):
    if isinstance(value, dict):
        if "@type" in value:
            yield value
        for item in value.values():
            yield from nodes(item)
    elif isinstance(value, list):
        for item in value:
            yield from nodes(item)


def target_of(page, href):
    """Arquivo e âncora de um endereço interno, ou None se for externo."""
    url = urlparse(href.removeprefix(SITE) or "/")
    if url.scheme or url.netloc:
        return None
    base = ROOT if url.path.startswith("/") else page.path.parent
    path = (base / unquote(url.path).lstrip("/")).resolve() if url.path else page.path
    return (path / "index.html" if path.is_dir() else path), url.fragment


def check_structure(page, pages, error):
    for href in page.links + [image.get("src", "") for image in page.images]:
        target = target_of(page, href)
        if not target:
            continue
        path, fragment = target
        # A rota /api/ é atendida por um Cloudflare Worker, não por arquivo
        if not path.exists() and not href.startswith("/api/"):
            error(f"endereço não existe: {href}")
        elif fragment and path in pages and fragment not in pages[path].ids:
            # O media kit cria os grupos de arquivos com JavaScript
            if page.url != "/mediakit/":
                error(f"âncora não existe: {href}")
    for repeated in sorted({item for item in page.ids if page.ids.count(item) > 1}):
        error(f"id repetido: {repeated}")
    for image in page.images:
        if "alt" not in image:
            error(f"imagem sem alt: {image.get('src')}")
    if sum(name == "h1" for name, _ in page.headings) != 1 and "refresh" not in page.source[:2000]:
        error("a página precisa de exatamente um <h1>")
    # O Cloudflare troca e-mails por "[email protected]" para quem não executa JavaScript
    shown = re.sub(r"<!--email_off-->.*?<!--/email_off-->|<(script|style)\b.*?</\1>", "", page.source, flags=re.S)
    shown = re.sub(r"<(?!a\b)[^>]*>", " ", shown)
    for address in sorted(set(re.findall(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", shown))):
        error(f"e-mail fora de <!--email_off-->: {address}")


def check_json_ld(page, error):
    found = []
    for block in page.json_ld:
        try:
            found += nodes(json.loads(block))
        except ValueError as problem:
            error(f"JSON-LD inválido: {problem}")
    visible = dict(zip(page.terms, page.answers))
    for node in found:
        if node["@type"] != "FAQPage":
            continue
        for item in node["mainEntity"]:
            question, answer = item["name"], item["acceptedAnswer"]["text"]
            as_heading = any(text == question for _, text in page.headings) and answer in page.paragraphs
            if visible.get(question) != answer and not as_heading:
                error(f"FAQ visível diferente do JSON-LD: {question}")
        listed = {item["name"] for item in node["mainEntity"]}
        for question in page.terms:
            if question.endswith("?") and question not in listed:
                error(f"pergunta visível fora do FAQPage: {question}")
    return found


def check_dates(page, found, sitemap, error):
    revised = {
        "meta date": page.meta.get("date"),
        "meta last-modified": page.meta.get("last-modified"),
        "article:modified_time": page.meta.get("article:modified_time", "")[:10],
        "rodapé": page.footer_date,
        "sitemap.xml": sitemap.get(page.url),
    }
    for node in found:
        if node["@type"] in ("WebPage", "ProfilePage", "CollectionPage", "FAQPage", "BlogPosting") and node.get("dateModified"):
            # O índice do blog lista posts, cada um com a própria data
            if not (page.url == "/blog/" and node["@type"] == "BlogPosting"):
                revised[f"dateModified de {node['@type']}"] = node["dateModified"][:10]
    if len(set(revised.values())) > 1:
        error("datas de revisão diferentes: " + ", ".join(f"{key} = {value}" for key, value in revised.items()))


def check_posts(pages, error):
    hub = pages[ROOT / "blog" / "index.html"]
    cards = re.findall(r'<time\s+datetime="([\d-]+)".*?<h2><a href="(/blog/[^"]+/)"', hub.source, re.S)
    in_hub = {node["url"].removeprefix(SITE): node["datePublished"][:10]
              for block in hub.json_ld for node in nodes(json.loads(block)) if node["@type"] == "BlogPosting"}
    latest = pages[ROOT / "index.html"].source.partition("<!-- ultimos-posts -->")[2].partition("<!-- /ultimos-posts -->")[0]
    for name in ("post-card", "post-card-img", "post-card-meta", "post-card-desc"):
        if latest.count(f'class="{name}"') != 3:
            error("index.html", f"os três cartões do blog precisam da classe {name}")
    if [date for date, _ in cards] != sorted((date for date, _ in cards), reverse=True):
        error("blog/index.html", "os posts não estão do mais novo para o mais antigo")
    for date, url in cards:
        path = ROOT / url.strip("/") / "index.html"
        published = pages[path].meta.get("article:published_time", "")[:10]
        if not date == published == in_hub.get(url):
            error("blog/index.html", f"data de {url}: cartão {date}, post {published}, JSON-LD do índice {in_hub.get(url)}")


def check_text(page, warn):
    prose = [text for text in page.paragraphs if len(text) > 60]
    for text in prose:
        for sentence in re.split(r'(?<=[.!?])\s+(?=[A-ZÀ-Ý"“0-9])', text):
            if len(sentence.split()) > MAX_WORDS:
                warn(f"frase com {len(sentence.split())} palavras: {sentence[:90]}...")
    share = 100 * sum(bool(CONNECTIVES.search(text)) for text in prose) / len(prose) if prose else 100
    if share < 50:
        warn(f"só {share:.0f}% dos parágrafos têm conectivo")
    if not 30 <= len(page.title) <= 62:
        warn(f"título com {len(page.title)} caracteres (ideal: 30 a 62)")
    if not 110 <= len(page.meta.get("description", "")) <= 160:
        warn(f"descrição com {len(page.meta.get('description', ''))} caracteres (ideal: 110 a 160)")


def main():
    pages = {}
    for path in sorted(ROOT.rglob("*.html")):
        if path.relative_to(ROOT).parts[0] not in IGNORED:
            pages[path] = Page(path)

    sitemap = dict(re.findall(rf"<loc>{SITE}(/[^<]*)</loc>\s*<lastmod>([^<]*)<", (ROOT / "sitemap.xml").read_text(encoding="utf-8")))
    errors, warnings = [], []

    for page in pages.values():
        name = page.path.relative_to(ROOT).as_posix()
        error = lambda text, name=name: errors.append(f"{name}: {text}")
        check_structure(page, pages, error)
        found = check_json_ld(page, error)
        if page.meta.get("robots", "").startswith("index"):
            check_dates(page, found, sitemap, error)
            check_text(page, lambda text, name=name: warnings.append(f"{name}: {text}"))

    check_posts(pages, lambda name, text: errors.append(f"{name}: {text}"))

    home, talks = pages[ROOT / "index.html"].videos, pages[ROOT / "palestras" / "index.html"].videos
    if home != talks[: len(home)]:
        errors.append("index.html: os vídeos não são os primeiros de palestras/index.html, na mesma ordem")

    for title, items in (("ERROS", errors), ("AVISOS", warnings)):
        if items:
            print(f"{title} ({len(items)})\n  " + "\n  ".join(items))
    print(f"{len(pages)} páginas conferidas: {len(errors)} erros, {len(warnings)} avisos.")
    sys.exit(bool(errors))


if __name__ == "__main__":
    main()
