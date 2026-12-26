# Worker do formulário de contato

Recebe o formulário do site em `luizcarvalho.com/api/contato`. Cada mensagem é gravada em um banco D1 e enviada para `contato@luizcarvalho.com`.

| Situação | O que acontece |
| --- | --- |
| Banco e e-mail funcionam | O visitante vê a confirmação |
| Só um dos dois funciona | O visitante vê a confirmação. O aviso por e-mail é tentado de novo a cada hora, por 7 dias |
| Os dois falham, ou o Worker não está no ar | O visitante vê um botão que leva a mesma mensagem ao WhatsApp |

Contra spam há quatro barreiras: só aceita envios feitos pelo próprio site, limita a 5 por minuto para cada IP, tem um campo escondido que só robôs preenchem e recusa textos grandes demais.

## Publicar uma mudança

O Worker está no ar desde 26/12/2026. Nesta pasta:

```bash
npx wrangler@4 login   # só se o acesso tiver expirado
npx wrangler@4 deploy
```

Depois, envie uma mensagem pelo site e confira o e-mail. Se não chegar, rode `npx wrangler@4 tail` e envie outra: o motivo aparece no terminal.

## Como a conta foi configurada

Estes passos já foram feitos. Servem para conferir ou para refazer em outra conta.

1. **DMARC, antes de tudo.** Em DNS > Records, um registro `TXT` com nome `_dmarc` e valor `v=DMARC1; p=none;`. Não o apague. Sem ele, a Cloudflare cria um com `p=reject` no passo 2, e isso pode bloquear e-mails legítimos enviados pelo Google ou pelo Mailgun.
2. **Domínio de envio.** `npx wrangler@4 email sending enable luizcarvalho.com`. No painel, fica em Compute > Email Service > Email Sending, e o campo *Subdomain* precisa ficar vazio. Ele define de onde os e-mails saem, e o formulário envia de `formulario@luizcarvalho.com`. Os registros novos ficam em `cf-bounce.luizcarvalho.com`. Portanto, o recebimento pelo Google não muda.
3. **Destino.** `npx wrangler@4 email routing addresses create contato@luizcarvalho.com`. Em seguida, alguém clica no link que chega por e-mail. O plano gratuito só envia para endereços verificados assim. Não ative o Email Routing no domínio: ele trocaria o servidor de recebimento.
4. **Banco.** O primeiro deploy criou o `contato-db`, e o id dele está no `wrangler.toml`.
5. **Rotina de hora em hora.** Tarefas agendadas exigem um subdomínio `workers.dev` na conta. O nosso é `luizcarvalho.workers.dev`, e o site não usa esse endereço.

## No dia a dia

```bash
# Ver as últimas mensagens (avisado = 0 quer dizer que o e-mail não saiu)
npx wrangler@4 d1 execute DB --remote --command "SELECT id, criado_em, nome, email, assunto, avisado FROM mensagens ORDER BY id DESC LIMIT 20"

# Apagar os dados de quem pedir (LGPD). Apague também a cópia no e-mail
npx wrangler@4 d1 execute DB --remote --command "DELETE FROM mensagens WHERE email = 'pessoa@exemplo.com'"
```

As mensagens com mais de 12 meses são apagadas do banco automaticamente. O prazo e a lista de dados estão descritos em `/privacidade.html`. Se um mudar, o outro precisa mudar junto.

## Testar sem publicar

`npx wrangler@4 dev` cria um banco local e só simula o e-mail. Para rodar a rotina de hora em hora: `curl http://localhost:8787/cdn-cgi/local/scheduled`.
