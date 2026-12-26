/**
 * Formulário de contato: POST em luizcarvalho.com/api/contato
 *
 * Cada mensagem é gravada no D1 e enviada por e-mail. Basta um dos dois
 * funcionar para o visitante receber a confirmação. Se só o e-mail falhar, a
 * rotina agendada tenta de novo a cada hora.
 *
 * Com JavaScript, assets/js/contato.js manda JSON e recebe JSON. Sem
 * JavaScript, o navegador envia o formulário comum e recebe uma página.
 *
 * A política em /privacidade.html descreve o que este arquivo faz. Se mudar os
 * dados guardados ou o prazo, mude os dois.
 */

const SITE = 'https://luizcarvalho.com';
const ROTA = '/api/contato';
const DESTINO = 'contato@luizcarvalho.com';
const REMETENTE = { email: 'formulario@luizcarvalho.com', name: 'Formulário do site' };

const MESES_GUARDADOS = 12;
const DIAS_PARA_REENVIAR = 7;
const TAMANHO_MAXIMO = 32 * 1024; // bytes do corpo do pedido

const ASSUNTOS = {
  palestra: 'Palestra',
  treinamento: 'Treinamento ou curso',
  desenvolvimento: 'Software ou IA sob medida',
  outro: 'Outro assunto',
};

export default {
  async fetch(request, env) {
    const json = (request.headers.get('Accept') || '').includes('application/json');

    if (request.method === 'GET' || request.method === 'HEAD') return aoVisitar(request);
    if (request.method !== 'POST') {
      return new Response('Método não permitido', { status: 405, headers: { Allow: 'GET, POST' } });
    }
    if (!mesmaOrigem(request)) {
      return falha(json, 403, 'Este endereço só recebe mensagens enviadas pelo site.');
    }

    // O IP só serve para contar os envios do último minuto. Ele não é guardado.
    const ip = request.headers.get('CF-Connecting-IP') || 'sem-ip';
    if (env.LIMITE && !(await env.LIMITE.limit({ key: ip })).success) {
      return falha(json, 429, 'Foram muitos envios em pouco tempo. Espere um minuto e tente de novo.');
    }

    const campos = await lerCampos(request);
    if (campos.status) return falha(json, campos.status, campos.motivo);

    // Campo escondido: só robôs preenchem. Eles recebem a confirmação e nada é guardado.
    if (campos.empresa_site) return sucesso(json);

    const dados = limpar(campos, request);
    const erros = validar(dados);
    if (Object.keys(erros).length) {
      return json
        ? Response.json({ ok: false, erros }, { status: 422, headers: CABECALHOS })
        : pagina(422, 'Falta pouco', 'Confira estes pontos. Depois, volte à página anterior: o que você escreveu continua lá.', Object.values(erros));
    }

    return (await entregar(env, dados))
      ? sucesso(json)
      : falha(json, 502, 'A mensagem não foi enviada por uma falha no servidor.');
  },

  async scheduled(evento, env) {
    if (!env.DB) return;
    await reenviarAvisos(env);
    await apagarAntigas(env);
  },
};

/* ---------- Entrada ---------- */

function mesmaOrigem(request) {
  const site = request.headers.get('Sec-Fetch-Site');
  return site ? site === 'same-origin' : request.headers.get('Origin') === SITE;
}

async function lerCampos(request) {
  const tipo = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  const ehJson = tipo === 'application/json';
  if (!ehJson && tipo !== 'application/x-www-form-urlencoded') {
    return { status: 415, motivo: 'Formato de envio não aceito.' };
  }
  const texto = await lerTexto(request);
  if (texto === null) return { status: 413, motivo: 'A mensagem é grande demais. Resuma o texto e tente de novo.' };
  if (!ehJson) return Object.fromEntries(new URLSearchParams(texto));
  try {
    const corpo = JSON.parse(texto);
    if (corpo && typeof corpo === 'object' && !Array.isArray(corpo)) {
      const { status, motivo, ...campos } = corpo; // nomes reservados para os erros acima
      return campos;
    }
  } catch { /* cai no erro abaixo */ }
  return { status: 400, motivo: 'Não foi possível ler a mensagem.' };
}

// Para de ler assim que passa do limite, sem confiar no Content-Length
async function lerTexto(request) {
  if (!request.body) return '';
  const partes = [];
  let total = 0;
  for await (const parte of request.body) {
    total += parte.byteLength;
    if (total > TAMANHO_MAXIMO) return null;
    partes.push(parte);
  }
  return new Blob(partes).text();
}

function limpar(campos, request) {
  const texto = valor => (typeof valor === 'string' ? valor : '');
  // Uma linha só: impede que alguém injete cabeçalhos no e-mail
  const linha = valor => texto(valor).replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ').trim();
  return {
    nome: linha(campos.nome),
    email: linha(campos.email).toLowerCase(),
    telefone: linha(campos.telefone),
    assunto: linha(campos.assunto),
    mensagem: texto(campos.mensagem).replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '').trim(),
    origem: caminho(texto(campos.origem) || request.headers.get('Referer')),
  };
}

function caminho(valor) {
  try {
    return new URL(valor, SITE).pathname.slice(0, 120);
  } catch {
    return '/';
  }
}

// As mesmas regras e mensagens de assets/js/contato.js
function validar({ nome, email, telefone, assunto, mensagem }) {
  const erros = {};

  if (!nome) erros.nome = 'Escreva o seu nome.';
  else if (nome.length > 100) erros.nome = 'Use até 100 caracteres no nome.';

  if (!email) erros.email = 'Escreva o seu e-mail.';
  else if (email.length > 160 || !/^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@.]{2,}$/.test(email)) {
    erros.email = 'Confira o e-mail. Exemplo: nome@empresa.com';
  }

  if (telefone && (telefone.length > 30 || telefone.replace(/\D/g, '').length < 10)) {
    erros.telefone = 'Inclua o DDD. Exemplo: (63) 99999-9999';
  }

  if (!Object.hasOwn(ASSUNTOS, assunto)) erros.assunto = 'Escolha uma opção.';

  if (!mensagem) erros.mensagem = 'Conte o que você precisa.';
  else if (mensagem.length < 10) erros.mensagem = 'Escreva um pouco mais, para a resposta já vir útil.';
  else if (mensagem.length > 4000) erros.mensagem = 'Use até 4.000 caracteres na mensagem.';

  return erros;
}

/* ---------- Entrega: banco e e-mail ---------- */

async function entregar(env, dados) {
  const linha = { ...dados, criado_em: new Date().toISOString() };
  const [gravacao, aviso] = await Promise.allSettled([gravar(env, linha), avisar(env, linha)]);
  registrar('gravar', gravacao);
  registrar('avisar', aviso);

  const id = gravacao.value;
  const avisado = aviso.status === 'fulfilled';
  if (id && avisado) {
    await marcarAvisada(env, id).catch(erro => registrar('marcar', { reason: erro }));
  }
  return Boolean(id) || avisado;
}

async function gravar(env, d) {
  if (!env.DB) throw new Error('D1 não configurado');
  const inserir = () => env.DB
    .prepare('INSERT INTO mensagens (criado_em, nome, email, telefone, assunto, mensagem, origem) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(d.criado_em, d.nome, d.email, d.telefone || null, d.assunto, d.mensagem, d.origem)
    .run();
  try {
    return (await inserir()).meta.last_row_id;
  } catch (erro) {
    if (!semTabela(erro)) throw erro;
    // Primeira mensagem de um banco novo
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS mensagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      criado_em TEXT NOT NULL,
      nome TEXT NOT NULL,
      email TEXT NOT NULL,
      telefone TEXT,
      assunto TEXT NOT NULL,
      mensagem TEXT NOT NULL,
      origem TEXT NOT NULL,
      avisado INTEGER NOT NULL DEFAULT 0
    )`).run();
    return (await inserir()).meta.last_row_id;
  }
}

async function avisar(env, d) {
  if (!env.EMAIL) throw new Error('E-mail não configurado');
  await env.EMAIL.send({
    from: REMETENTE,
    to: DESTINO,
    replyTo: { email: d.email, name: d.nome },
    subject: `${ASSUNTOS[d.assunto]}: ${d.nome}`,
    text: [
      `Nome: ${d.nome}`,
      `E-mail: ${d.email}`,
      d.telefone ? `WhatsApp: ${d.telefone} (${linkWhatsapp(d.telefone)})` : null,
      `Assunto: ${ASSUNTOS[d.assunto]}`,
      `Página: ${SITE}${d.origem}`,
      `Enviado em: ${dataLocal(d.criado_em)}`,
      '',
      d.mensagem,
      '',
      '--',
      'Responda a este e-mail para falar direto com a pessoa.',
    ].filter(item => item !== null).join('\n'),
  });
}

function marcarAvisada(env, id) {
  return env.DB.prepare('UPDATE mensagens SET avisado = 1 WHERE id = ?').bind(id).run();
}

/* ---------- Rotina agendada ---------- */

async function reenviarAvisos(env) {
  const desde = new Date(Date.now() - DIAS_PARA_REENVIAR * 86400000).toISOString();
  try {
    const { results } = await env.DB
      .prepare('SELECT * FROM mensagens WHERE avisado = 0 AND criado_em > ? ORDER BY id LIMIT 20')
      .bind(desde).all();
    for (const linha of results) {
      await avisar(env, linha);
      await marcarAvisada(env, linha.id);
    }
  } catch (erro) {
    if (!semTabela(erro)) registrar('reenviar', { reason: erro });
  }
}

async function apagarAntigas(env) {
  const limite = new Date();
  limite.setUTCMonth(limite.getUTCMonth() - MESES_GUARDADOS);
  try {
    await env.DB.prepare('DELETE FROM mensagens WHERE criado_em < ?').bind(limite.toISOString()).run();
  } catch (erro) {
    if (!semTabela(erro)) registrar('apagar', { reason: erro });
  }
}

/* ---------- Respostas ---------- */

const CABECALHOS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};

// Sem JavaScript, o POST leva a este GET. Assim, atualizar a página não reenvia a mensagem.
function aoVisitar(request) {
  if (new URL(request.url).searchParams.has('enviado')) {
    return pagina(200, 'Mensagem enviada', 'Recebi a sua mensagem e respondo por e-mail.');
  }
  return new Response(null, { status: 302, headers: { ...CABECALHOS, Location: '/#contato' } });
}

function sucesso(json) {
  return json
    ? Response.json({ ok: true }, { headers: CABECALHOS })
    : new Response(null, { status: 303, headers: { ...CABECALHOS, Location: `${ROTA}?enviado=1` } });
}

function falha(json, status, motivo) {
  return json
    ? Response.json({ ok: false, motivo }, { status, headers: CABECALHOS })
    : pagina(status, 'A mensagem não foi enviada', motivo);
}

// Só recebe textos deste arquivo, nunca o que o visitante digitou
function pagina(status, titulo, texto, itens = []) {
  const lista = itens.length ? `<div class="prose"><ul>${itens.map(item => `<li>${item}</li>`).join('')}</ul></div>` : '';
  const whatsapp = status === 200 ? '' : '<a href="https://wa.me/5563981329588" class="btn btn-secondary">Falar pelo WhatsApp</a>';
  return new Response(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${titulo} | Luiz Carvalho</title>
<link rel="icon" type="image/png" href="/assets/images/favicon.png">
<link rel="stylesheet" href="/styles.css">
</head>
<body class="subpage">
<main>
<header class="subpage-head">
<div class="shell">
<p><a href="/"><img src="/assets/images/logo-navbar.png" srcset="/assets/images/logo-navbar@2x.png 2x" width="103" height="40" alt="Luiz Carvalho, página inicial"></a></p>
<h1 class="title">${titulo}</h1>
<p class="lead">${texto}</p>
${lista}
<div class="head-actions">
<a href="/" class="btn btn-primary">Voltar ao site</a>
${whatsapp}
</div>
</div>
</header>
</main>
</body>
</html>`, {
    status,
    headers: {
      ...CABECALHOS,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

/* ---------- Apoio ---------- */

const semTabela = erro => /no such table/i.test(String(erro?.message));

// Só o motivo técnico. Os dados do visitante nunca vão para os registros.
function registrar(etapa, { reason }) {
  if (reason) console.error(`contato: falha ao ${etapa}:`, reason.code || '', reason.message);
}

function linkWhatsapp(telefone) {
  const digitos = telefone.replace(/\D/g, '');
  return `https://wa.me/${digitos.length <= 11 ? '55' : ''}${digitos}`;
}

function dataLocal(iso) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Araguaina' })
    .format(new Date(iso));
}
