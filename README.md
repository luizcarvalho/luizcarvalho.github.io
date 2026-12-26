# luizcarvalho.com

Site pessoal de **Luiz Carvalho**: palestras, treinamentos e desenvolvimento de software com Inteligência Artificial.

É um site estático (HTML, CSS e JavaScript puro, sem etapa de build), hospedado no GitHub Pages em [luizcarvalho.com](https://luizcarvalho.com). O formulário de contato e o feed do Medium usam Cloudflare Workers.

## Rodar no computador

```bash
python3 -m http.server 8000
# acesse http://localhost:8000
```

## Antes de publicar

```bash
python3 scripts/sync_layout.py   # copia topo, rodapé e listas do blog para todas as páginas
python3 scripts/check_site.py    # confere links, dados estruturados, FAQ, datas e textos
```

O topo e o rodapé são editados só em `index.html`. O primeiro script leva a mudança para as outras páginas.

## Estrutura

```
.
├── index.html            # Página inicial: resumo de tudo
├── palestras/            # Portfólio de palestras (portfolio/ é a versão para impressão)
├── treinamentos/         # Formatos, conteúdo e turmas
├── desenvolvimento/      # Projetos entregues e frentes de trabalho
├── blog/                 # Um post por pasta; feed.xml é gerado por script
├── calculadora/          # Quanto custa criar um aplicativo?
├── mediakit/             # Bio, fotos, logos e cores
├── about.html            # Biografia e credenciais
├── privacidade.html      # Política de privacidade (LGPD)
├── 404.html              # Página não encontrada
├── styles.css            # Estilos do site inteiro
├── script.js             # Página inicial: artigos do Medium
├── assets/               # Imagens, fontes e scripts comuns
├── scripts/              # Sincronização, conferência e geração de arquivos
├── workers/              # Cloudflare Workers: contato e feed do Medium
├── llms.txt              # Resumo do site para IAs
├── sitemap.xml           # Páginas para os buscadores
└── _arts/                # Arquivos-fonte de arte e logos
```

## Formulário de contato

O envio vai para o Worker em `workers/contato/`, que grava a mensagem em um banco D1 e avisa por e-mail. O passo a passo para publicar está em [`workers/contato/README.md`](workers/contato/README.md).

## Publicação

O GitHub Pages publica a partir da raiz do repositório. O arquivo `.nojekyll` desativa o Jekyll. Os Workers são publicados à parte, com `npx wrangler@4 deploy` dentro da pasta de cada um.

## Referências

- https://darryllstinson.com/
