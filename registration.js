const testBanner = document.createElement('p');
testBanner.setAttribute('role', 'status');
testBanner.textContent = 'AMBIENTE DE TESTE — use apenas conta e cartão de teste do Mercado Pago.';
testBanner.style.cssText = 'margin:0;padding:12px 16px;background:#ffe291;color:#181818;text-align:center;font-weight:700';
document.body.prepend(testBanner);

const element = id => document.getElementById(id);
const form = element('form');
const submit = element('submit');
const status = element('status');
const timeZone = 'America/Sao_Paulo';

function showStatus(message, error = false) {
  status.textContent = message;
  status.className = 'status ' + (error ? 'err' : 'ok');
  status.style.display = 'block';
}

async function checkout(query = '', options) {
  const response = await fetch('/api/checkout' + query, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

async function loadEvent() {
  const event = await checkout();
  const formatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone, day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit'
  });
  const date = Object.fromEntries(formatter.formatToParts(new Date(event.startsAt)).map(p => [p.type, p.value]));
  document.querySelector('.datebig').textContent = date.day;
  document.querySelector('.datetxt').textContent = 'DE ' + date.month.toUpperCase();
  element('start').textContent = 'Primeira bateria às ' + date.hour + 'h' + date.minute;
  element('price').textContent = new Intl.NumberFormat('pt-BR', {
    style: 'currency', currency: 'BRL'
  }).format(event.priceCents / 100);
  element('count').textContent = event.confirmed;
  element('spots').textContent = event.available;
  element('bar').style.width = (event.confirmed / 60 * 100) + '%';
  if (!event.available || new Date(event.startsAt) <= new Date()) {
    submit.disabled = true;
    showStatus('Inscrições indisponíveis no momento.');
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true;
  const entry = {
    team: element('team').value,
    athlete1: element('a1').value,
    athlete2: element('a2').value,
    whatsapp1: element('w1').value,
    whatsapp2: element('w2').value,
    category: new FormData(form).get('level'),
  };
  try {
    const result = await checkout('', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    location.assign(result.url);
  } catch (error) {
    submit.disabled = false;
    showStatus(error.message, true);
  }
});

async function checkPayment(id, paymentId) {
  try {
    const query = new URLSearchParams({ id });
    if (paymentId) query.set('payment_id', paymentId);
    const entry = await checkout('?' + query);
    if (entry.status === 'Confirmada') {
      const start = new Date(entry.startsAt);
      const date = new Intl.DateTimeFormat('pt-BR', { timeZone, dateStyle: 'short' }).format(start);
      const time = new Intl.DateTimeFormat('pt-BR', { timeZone, timeStyle: 'short' }).format(start);
      showStatus('Pagamento aprovado! Inscrição confirmada.');
      const title = document.createElement('strong');
      title.textContent = status.textContent;

      const schedule = document.createElement('p');
      schedule.textContent = 'Bateria ' + entry.heat + ' • ' + date + ' às ' + time;

      const reminder = document.createElement('p');
      reminder.textContent = 'Importante: salve o número da bateria, a data e o horário da sua largada.';

      const contact = document.createElement('p');
      const whatsapp = document.createElement('a');
      whatsapp.href = 'https://wa.me/5564999042687';
      whatsapp.textContent = '(64) 99904-2687';
      whatsapp.style.color = 'inherit';
      whatsapp.style.textDecoration = 'underline';
      contact.append('Dúvidas? Fale pelo WhatsApp ', whatsapp, '.');

      status.replaceChildren(title, schedule, reminder, contact);
      status.scrollIntoView({ block: 'center' });
      return;
    }
    if (entry.status === 'Pendente') {
      showStatus('Aguardando a confirmação do Mercado Pago. Esta página atualiza automaticamente.');
      setTimeout(() => checkPayment(id, paymentId), 15000);
      return;
    }
    if (entry.status === 'Expirada') {
      form.hidden = false;
      showStatus('O prazo de pagamento terminou. Você pode iniciar outra inscrição.', true);
      return;
    }
    showStatus('Situação da inscrição: ' + entry.status + '. Entre em contato com a organização.');
  } catch (error) {
    showStatus(error.message + ' Consultaremos novamente em instantes.', true);
    setTimeout(() => checkPayment(id, paymentId), 15000);
  }
}

const returnParams = new URLSearchParams(location.search);
const legacyReturnParams = new URLSearchParams(location.hash.slice(1));
const entryId = returnParams.get('inscricao');
const paymentId = [returnParams, legacyReturnParams]
  .flatMap(params => [params.get('payment_id'), params.get('collection_id')])
  .find(value => value && /^\d{1,24}$/.test(value));
loadEvent().catch(error => showStatus(error.message, true)).then(() => {
  if (entryId && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(entryId)) {
    form.hidden = true;
    showStatus('Verificando o pagamento com o Mercado Pago…');
    status.scrollIntoView({ block: 'center' });
    checkPayment(entryId, paymentId);
  }
});
