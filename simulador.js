import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const sb = createClient(
  'https://sxdcfljcvpfgfhlathpk.supabase.co',
  'sb_publishable_sYNXAHKFveqZ8oYbn4jRNw_edQpfpWU'
);

const $ = (s) => document.querySelector(s);
const AREAS = ['ac_linguagens', 'ac_humanas', 'ac_natureza', 'ac_matematica'];
let modo = 'aluno';
let linhas = [];
let ordem = { c: 'total', asc: false };

function mostrar(id) {
  ['tela-login', 'tela-aluno', 'tela-aprovado'].forEach((t) => $('#' + t).classList.toggle('oculto', t !== id));
}
function msg(el, texto, erro = false) {
  el.textContent = texto;
  el.className = 'msg ' + (erro ? 'erro' : 'ok');
}
const traduz = (e) => {
  const m = e?.message || String(e);
  if (/Invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Clique em "Entrar".';
  if (/at least 6/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  return m;
};

// ---------- troca aluno / aprovado ----------
document.querySelectorAll('.seg-b').forEach((b) =>
  b.addEventListener('click', () => {
    modo = b.dataset.modo;
    document.querySelectorAll('.seg-b').forEach((x) => x.classList.toggle('ativo', x === b));
    document.querySelectorAll('.so-aprovado').forEach((x) => x.classList.toggle('oculto', modo !== 'aprovado'));
    $('#login-titulo').textContent = modo === 'aluno' ? 'Entre para salvar seus acertos' : 'Acesso dos aprovados';
    $('#login-sub').textContent =
      modo === 'aluno'
        ? 'Crie uma conta com e-mail e senha. Seus dados ficam guardados e você pode voltar quando quiser.'
        : 'Na primeira vez, crie a conta com o código dos aprovados. Depois é só entrar com e-mail e senha.';
  })
);

// ---------- entrar / cadastrar ----------
let acao = 'entrar';
document.querySelectorAll('#form-login [data-acao]').forEach((b) => b.addEventListener('click', () => (acao = b.dataset.acao)));

$('#form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const email = f.get('email').trim(), senha = f.get('senha'), codigo = (f.get('codigo') || '').trim();
  const m = $('#msg-login');
  msg(m, 'Aguarde…');
  try {
    if (modo === 'aprovado' && acao === 'cadastrar' && !codigo) throw new Error('Digite o código dos aprovados.');
    const r = acao === 'cadastrar'
      ? await sb.auth.signUp({ email, password: senha })
      : await sb.auth.signInWithPassword({ email, password: senha });
    if (r.error) throw r.error;
    if (!r.data.session) throw new Error('Conta criada, mas não foi possível entrar. Tente "Entrar".');
    if (modo === 'aprovado' && codigo) {
      const { data: ok, error } = await sb.rpc('tornar_aprovado', { codigo });
      if (error) throw error;
      if (!ok) throw new Error('Código dos aprovados inválido.');
    }
    msg(m, '');
    await carregar();
  } catch (e) {
    msg(m, traduz(e), true);
  }
});

document.querySelectorAll('[data-sair]').forEach((b) =>
  b.addEventListener('click', async () => {
    await sb.auth.signOut();
    mostrar('tela-login');
  })
);

// ---------- decide a tela ----------
async function carregar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return mostrar('tela-login');
  const { data: perfil } = await sb.from('perfis').select('papel').eq('id', session.user.id).maybeSingle();
  if (perfil?.papel === 'aprovado') {
    mostrar('tela-aprovado');
    return carregarPainel();
  }
  mostrar('tela-aluno');
  const form = $('#form-aluno');
  form.email.value = session.user.email;
  const { data } = await sb.from('alunos').select('*').eq('id', session.user.id).maybeSingle();
  if (data) for (const [k, v] of Object.entries(data)) if (form[k] && v != null) form[k].value = v;
  somar();
}

// ---------- aluno ----------
function somar() {
  const f = $('#form-aluno');
  $('#total-ac').textContent = AREAS.reduce((s, a) => s + (parseInt(f[a].value) || 0), 0);
}
$('#form-aluno').addEventListener('input', somar);

$('#form-aluno').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const m = $('#msg-aluno');
  const f = Object.fromEntries(new FormData(ev.target));
  const { data: { user } } = await sb.auth.getUser();
  const reg = { id: user.id };
  for (const [k, v] of Object.entries(f)) {
    if (AREAS.includes(k)) {
      if (v === '') { reg[k] = null; continue; }
      const n = parseInt(v);
      if (isNaN(n) || n < 0 || n > 45) return msg(m, 'Os acertos de cada área vão de 0 a 45.', true);
      reg[k] = n;
    } else reg[k] = v.trim() || null;
  }
  msg(m, 'Salvando…');
  const { error } = await sb.from('alunos').upsert(reg);
  error ? msg(m, traduz(error), true) : msg(m, 'Pronto! Seus dados foram salvos ✅');
});

// ---------- aprovado ----------
const total = (r) => AREAS.reduce((s, a) => s + (r[a] || 0), 0);

async function carregarPainel() {
  const { data, error } = await sb.from('alunos').select('*');
  if (error) return alert(traduz(error));
  linhas = data.map((r) => ({ ...r, total: total(r) }));
  desenhar();
}

function filtradas() {
  const q = $('#busca').value.toLowerCase();
  const l = linhas.filter((r) => !q || [r.nome, r.opcao1, r.opcao2, r.modalidade, r.instagram].join(' ').toLowerCase().includes(q));
  const { c, asc } = ordem;
  l.sort((a, b) => {
    const x = a[c] ?? '', y = b[c] ?? '';
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt');
    return asc ? r : -r;
  });
  return l;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function desenhar() {
  const l = filtradas();
  $('#qtd').textContent = linhas.length;
  $('#tabela tbody').innerHTML = l
    .map((r, i) => `<tr><td>${i + 1}</td><td><strong>${esc(r.nome)}</strong><small>${esc(r.instagram)}</small></td>
      <td>${esc(r.modalidade)}</td><td>${esc(r.opcao1)}</td>
      ${AREAS.map((a) => `<td class="n">${r[a] ?? '–'}</td>`).join('')}<td class="n"><strong>${r.total}</strong></td></tr>`)
    .join('');
  document.querySelectorAll('#tabela th').forEach((th) =>
    th.classList.toggle('ord', th.dataset.c === ordem.c));
}

$('#busca').addEventListener('input', desenhar);
document.querySelectorAll('#tabela th').forEach((th) =>
  th.addEventListener('click', () => {
    const c = th.dataset.c === 'pos' ? 'total' : th.dataset.c;
    ordem = { c, asc: ordem.c === c ? !ordem.asc : false };
    desenhar();
  })
);

$('#exportar').addEventListener('click', () => {
  const cols = [
    ['nome', 'Nome completo'], ['instagram', 'Instagram'], ['email', 'E-mail'], ['telefone', 'Telefone'],
    ['modalidade', 'Modalidade'], ['opcao1', '1ª opção'], ['opcao2', '2ª opção'],
    ['ac_linguagens', 'Linguagens'], ['ac_humanas', 'Humanas'], ['ac_natureza', 'Natureza'],
    ['ac_matematica', 'Matemática'], ['total', 'Total'], ['atualizado_em', 'Atualizado em'],
  ];
  const cel = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.map((c) => cel(c[1])).join(';'), ...filtradas().map((r) => cols.map((c) => cel(r[c[0]])).join(';'))].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `simulado-medicina-ufrn-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
});

carregar();
