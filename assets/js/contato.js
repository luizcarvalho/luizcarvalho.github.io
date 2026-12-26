/**
 * Formulário de contato (home e páginas de serviço).
 * Envia para o Cloudflare Worker em workers/contato, na rota /api/contato.
 *
 * Sem JavaScript o formulário funciona do mesmo jeito: o navegador faz o POST
 * e o Worker responde com uma página de confirmação.
 */
(() => {
  const form = document.getElementById('contato-form');
  if (!form) return;

  const WHATSAPP = 'https://wa.me/5563981329588';
  const TIMEOUT_MS = 15000;

  const done = document.getElementById('contato-ok');
  const alertBox = document.getElementById('contato-alerta');
  const button = form.querySelector('[type="submit"]');
  const buttonLabel = button.querySelector('[data-rotulo]');
  const idleLabel = buttonLabel.textContent;

  const FIELDS = ['nome', 'email', 'telefone', 'assunto', 'mensagem'];
  const errorOf = name => document.getElementById(`contato-${name}-erro`);
  const inputsOf = name => [...form.querySelectorAll(`[name="${name}"]`)];

  // As mensagens são nossas, não as do navegador
  form.noValidate = true;

  // O Safari encosta o elemento focado no topo, atrás do menu fixo. Por isso o foco
  // não rola a página: rola o bloco inteiro, com rótulo e erro, e só se ele não
  // estiver à vista.
  function focusOn(target, block) {
    target.focus({ preventScroll: true });
    const bars = [...document.querySelectorAll('.navbar, .page-nav')];
    const top = Math.max(0, ...bars.map(bar => bar.getBoundingClientRect().bottom));
    const box = block.getBoundingClientRect();
    if (box.top < top || box.bottom > window.innerHeight) block.scrollIntoView({ block: 'center' });
  }

  function focusField(name) {
    const [input] = inputsOf(name);
    focusOn(input, input.closest('.field'));
  }

  function messageFor(name) {
    const [input] = inputsOf(name);
    const value = name === 'assunto'
      ? form.querySelector('[name="assunto"]:checked')?.value || ''
      : input.value.trim();
    switch (name) {
      case 'nome':
        return value ? '' : 'Escreva o seu nome.';
      case 'email':
        if (!value) return 'Escreva o seu e-mail.';
        return input.validity.typeMismatch || !/^\S+@\S+\.\S{2,}$/.test(value)
          ? 'Confira o e-mail. Exemplo: nome@empresa.com' : '';
      case 'telefone':
        return value && value.replace(/\D/g, '').length < 10
          ? 'Inclua o DDD. Exemplo: (63) 99999-9999' : '';
      case 'assunto':
        return value ? '' : 'Escolha uma opção.';
      case 'mensagem':
        if (!value) return 'Conte o que você precisa.';
        return value.length < 10 ? 'Escreva um pouco mais, para a resposta já vir útil.' : '';
      default:
        return '';
    }
  }

  function showError(name, message) {
    const error = errorOf(name);
    if (!error) return;
    error.textContent = message;
    error.hidden = !message;
    inputsOf(name).forEach(input => {
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
  }

  function validate() {
    const invalid = FIELDS.filter(name => {
      const message = messageFor(name);
      showError(name, message);
      return message;
    });
    if (invalid.length) focusField(invalid[0]);
    return !invalid.length;
  }

  // Só corrige em tempo real o campo que já mostrou erro
  form.addEventListener('input', event => {
    const { name } = event.target;
    if (FIELDS.includes(name) && !errorOf(name).hidden) showError(name, messageFor(name));
  });

  function setBusy(busy) {
    if (busy) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
    button.setAttribute('aria-disabled', String(busy));
    buttonLabel.textContent = busy ? 'Enviando' : idleLabel;
  }

  function whatsappLink(data) {
    const subject = form.querySelector('[name="assunto"]:checked')?.nextElementSibling?.textContent || '';
    const text = `Olá Luiz, sou ${data.nome}.${subject ? ` Assunto: ${subject}.` : ''}\n\n${data.mensagem}`;
    return `${WHATSAPP}?text=${encodeURIComponent(text)}`;
  }

  function showAlert(message, data) {
    const text = document.createElement('p');
    text.textContent = message;
    alertBox.replaceChildren(text);
    if (data) {
      const link = document.createElement('a');
      link.className = 'btn btn-secondary';
      link.href = whatsappLink(data);
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Mandar esta mensagem pelo WhatsApp';
      alertBox.append(link);
    }
    alertBox.hidden = false;
  }

  function showDone(data) {
    done.querySelector('[data-nome]').textContent = data.nome.split(/\s+/)[0];
    done.querySelector('[data-email]').textContent = data.email;
    form.hidden = true;
    done.hidden = false;
    focusOn(done, done);
    // Conversão no Analytics, sem dados pessoais
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'generate_lead', { assunto: data.assunto });
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.getAttribute('aria-busy') === 'true') return;

    alertBox.hidden = true;
    if (!validate()) return;

    const data = Object.fromEntries(new FormData(form));
    FIELDS.forEach(name => { data[name] = (data[name] || '').trim(); });
    data.origem = window.location.pathname;

    setBusy(true);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok && result.ok) {
        showDone(data);
        return;
      }
      if (response.status === 422 && result.erros) {
        const names = FIELDS.filter(name => result.erros[name]);
        names.forEach(name => showError(name, result.erros[name]));
        if (names.length) {
          focusField(names[0]);
          return;
        }
      }
      showAlert(response.status === 429
        ? 'Foram muitos envios em pouco tempo. Espere um minuto ou use o WhatsApp.'
        : 'A mensagem não foi enviada por uma falha no servidor. O texto continua aqui, e você também pode mandar pelo WhatsApp.', data);
    } catch {
      showAlert('Não foi possível enviar. Confira a sua internet e tente de novo, ou mande pelo WhatsApp.', data);
    } finally {
      setBusy(false);
    }
  });
})();
