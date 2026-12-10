/* =========================================================
   Sistema de Reclamações – AUER (Integração com Backend)
   ========================================================= */

const API_URL = 'https://sistema-auer-backend.onrender.com/api';

/* ---------- Utilidades ---------- */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

const fmtData = iso => {
    const d = new Date(iso);
    return d.toLocaleString('pt-PT', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
};

const esc = str => String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* ---------- Efeito Cubo Mágico ---------- */
const cubeTransition = document.getElementById('cube-transition');
const contentWrapper = document.getElementById('content-wrapper');
let animating = false;

async function irPara(page) {
    if (animating) return;

    const currentPage = $$('.page:not(.hide)')[0]?.id.replace('page-', '');
    if (currentPage === page) return;

    animating = true;

    // 1. O CUBO FECHA
    if (cubeTransition) {
        cubeTransition.classList.add('active');
        void cubeTransition.offsetWidth;
        cubeTransition.classList.add('cover');
    }
    if (contentWrapper) contentWrapper.classList.add('fade-out');

    // Espera a animação de cobertura
    await new Promise(r => setTimeout(r, 600));

    // 2. TROCA DE CONTEÚDO
    $$('.page').forEach(p => p.classList.add('hide'));
    const alvo = $('#page-' + page);
    if (alvo) {
        alvo.classList.remove('hide');
        alvo.style.animation = 'none';
        void alvo.offsetWidth;
        alvo.style.animation = '';
    }

    $$('nav a').forEach(a => {
        a.setAttribute('aria-current', a.dataset.page === page ? 'true' : 'false');
    });

    if (location.hash !== '#' + page) {
        history.replaceState(null, '', '#' + page);
    }

    window.scrollTo({ top: 0, behavior: 'instant' });

    // 3. O CUBO ABRE
    if (cubeTransition) {
        cubeTransition.classList.remove('cover');
        cubeTransition.classList.add('reveal');
    }
    if (contentWrapper) {
        contentWrapper.classList.remove('fade-out');
        contentWrapper.classList.add('fade-in');
    }

    await new Promise(r => setTimeout(r, 800));

    // 4. LIMPEZA
    if (cubeTransition) {
        cubeTransition.classList.remove('active', 'reveal');
    }
    if (contentWrapper) {
        contentWrapper.classList.remove('fade-in');
    }

    observarReveal();
    animating = false;
}

/* ---------- Navegação por clique ---------- */
document.addEventListener('click', e => {
    const alvo = e.target.closest('[data-go], nav a[data-page]');
    if (!alvo) return;
    e.preventDefault();
    const page = alvo.dataset.go || alvo.dataset.page;
    irPara(page);
});

function paginaInicial() {
    const h = (location.hash || '').replace('#', '');
    const validas = ['inicio', 'sobre', 'faq', 'formulario', 'painel-restrito-auer']; 
    return validas.includes(h) ? h : 'inicio';
}

/* ---------- Contador do textarea ---------- */
const textarea = $('#descricao');
const contador = $('#contador');
if (textarea && contador) {
    const atualizarContador = () => {
        contador.textContent = `${textarea.value.length} / 2000`;
    };
    textarea.addEventListener('input', atualizarContador);
    atualizarContador();
}

/* ---------- Submissão do formulário (API) ---------- */
const form = $('#form-reclamacao');
const erroForm = $('#erro-form');
const resultado = $('#resultado');
const codigoGerado = $('#codigo-gerado');
const btnSubmit = form?.querySelector('button[type="submit"]');

form?.addEventListener('submit', async e => {
    e.preventDefault();
    erroForm.textContent = '';
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'A enviar...';

    const dados = {
        categoria: $('#categoria').value.trim(),
        local: $('#local').value.trim(),
        assunto: $('#assunto').value.trim(),
        descricao: $('#descricao').value.trim()
    };

    if (!dados.categoria) return erroFinal('Escolhe uma categoria.');
    if (!dados.local) return erroFinal('Escolhe a tua faculdade/instituto.');
    if (!dados.assunto) return erroFinal('Indica o assunto da reclamação.');
    if (dados.descricao.length < 10) {
        return erroFinal('A descrição deve ter pelo menos 10 caracteres.');
    }

    try {
        const resposta = await fetch(`${API_URL}/reclamacoes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dados)
        });

        if (!resposta.ok) throw new Error('Falha ao registar a reclamação.');

        const result = await resposta.json();

        form.classList.add('hide');
        resultado.classList.remove('hide');
        codigoGerado.textContent = result.codigo;
        resultado.scrollIntoView({ behavior: 'smooth', block: 'center' });
        form.reset();
        if (contador) contador.textContent = '0 / 2000';

    } catch (err) {
        erroFinal('Erro de conexão com o servidor. Tenta novamente.');
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Submeter reclamação';
    }
});

function erroFinal(msg) {
    erroForm.textContent = msg;
    btnSubmit.disabled = false;
    btnSubmit.textContent = 'Submeter reclamação';
}

/* Botão "submeter outra" */
$('#btn-nova')?.addEventListener('click', () => {
    resultado.classList.add('hide');
    form.classList.remove('hide');
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

/* ---------- Consulta por código (API) ---------- */
$('#btn-consultar')?.addEventListener('click', async () => {
    const codigo = $('#consulta-codigo').value.trim();
    const alvo = $('#consulta-resultado');

    if (!codigo) {
        alvo.innerHTML = '<p class="err">Introduz um código de protocolo.</p>';
        return;
    }

    alvo.innerHTML = '<p style="color:var(--muted)">A procurar...</p>';

    try {
        const resposta = await fetch(`${API_URL}/reclamacoes/${codigo}`);
        if (resposta.status === 404) {
            alvo.innerHTML = '<p class="err">Não foi encontrada nenhuma reclamação com esse código.</p>';
            return;
        }
        if (!resposta.ok) throw new Error();

        const r = await resposta.json();
        alvo.innerHTML = renderConsulta(r);
    } catch {
        alvo.innerHTML = '<p class="err">Erro ao comunicar com o servidor.</p>';
    }
});

function renderConsulta(r) {
    return `
    <details class="item" open>
      <summary>
        <span class="sub">
          <b>${esc(r.assunto)}</b>
          <small>${esc(r.categoria)} · ${fmtData(r.data)}</small>
        </span>
        <span class="tag s-${r.estado.replace(/\s/g, '-')}">${esc(r.estado)}</span>
      </summary>
      <div class="body">
        <div class="meta">
          <div><span>Código:</span> <b>${esc(r.codigo)}</b></div>
          <div><span>Categoria:</span> <b>${esc(r.categoria)}</b></div>
          <div><span>Faculdade/Inst.:</span> <b>${esc(r.local || '—')}</b></div>
          <div><span>Estado:</span> <b>${esc(r.estado)}</b></div>
        </div>
        <p>${esc(r.descricao)}</p>
        ${r.resposta
            ? `<div class="note"><strong>Resposta da AUER:</strong><br>${esc(r.resposta)}</div>`
            : `<p style="color:var(--muted);font-size:14px"><em>Ainda sem resposta da AUER.</em></p>`}
      </div>
    </details>
  `;
}

/* ---------- Administração (API) ---------- */
const adminLogin = $('#admin-login');
const adminPainel = $('#admin-painel');
const erroLogin = $('#erro-login');

function sessaoAtiva() {
    return sessionStorage.getItem('auer_admin_sessao') === '1';
}

function entrarAdmin() {
    adminLogin.classList.add('hide');
    adminPainel.classList.remove('hide');
    renderAdmin();
}

function sairAdmin() {
    sessionStorage.removeItem('auer_admin_sessao');
    adminPainel.classList.add('hide');
    adminLogin.classList.remove('hide');
}

$('#btn-login')?.addEventListener('click', async () => {
    const user = 'admin';
    const pass = $('#admin-pass').value;

    erroLogin.textContent = 'A validar...';

    try {
        const res = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: user, password: pass })
        });

        if (res.ok) {
            sessionStorage.setItem('auer_admin_sessao', '1');
            erroLogin.textContent = '';
            entrarAdmin();
        } else {
            erroLogin.textContent = 'Palavra-passe incorreta.';
        }
    } catch (e) {
        erroLogin.textContent = 'Erro de conexão.';
    }
});

$('#btn-sair')?.addEventListener('click', sairAdmin);

/* Filtros */
['#filtro-texto', '#filtro-estado', '#filtro-categoria'].forEach(sel => {
    $(sel)?.addEventListener('input', renderAdmin);
    $(sel)?.addEventListener('change', renderAdmin);
});

async function renderAdmin() {
    if (!sessaoAtiva()) return;

    const alvo = $('#lista-reclamacoes');
    alvo.innerHTML = '<p class="empty">A carregar dados...</p>';

    try {
        const resposta = await fetch(`${API_URL}/admin/reclamacoes`);
        if (!resposta.ok) throw new Error();
        const lista = await resposta.json();

        const texto = ($('#filtro-texto')?.value || '').toLowerCase();
        const estado = $('#filtro-estado')?.value || '';
        const categoria = $('#filtro-categoria')?.value || '';

        $('#st-total').textContent = lista.length;
        $('#st-nova').textContent = lista.filter(r => r.estado === 'Nova').length;
        $('#st-analise').textContent = lista.filter(r => r.estado === 'Em análise').length;
        $('#st-resolvida').textContent = lista.filter(r => r.estado === 'Resolvida').length;

        const filtradas = lista.filter(r => {
            const okTexto = !texto ||
                r.assunto.toLowerCase().includes(texto) ||
                r.descricao.toLowerCase().includes(texto) ||
                r.codigo.toLowerCase().includes(texto);
            const okEstado = !estado || r.estado === estado;
            const okCat = !categoria || r.categoria === categoria;
            return okTexto && okEstado && okCat;
        });

        if (!filtradas.length) {
            alvo.innerHTML = '<p class="empty">Nenhuma reclamação encontrada.</p>';
            return;
        }

        alvo.innerHTML = filtradas.map(r => `
      <details class="item">
        <summary>
          <span class="sub">
            <b>${esc(r.assunto)}</b>
            <small>${esc(r.codigo)} · ${esc(r.categoria)} · ${esc(r.local)} · ${fmtData(r.data)}</small>
          </span>
          <span class="tag s-${r.estado.replace(/\s/g, '-')}">${esc(r.estado)}</span>
        </summary>
        <div class="body">
          <div class="meta">
            <div><span>Faculdade/Inst.:</span> <b>${esc(r.local || '—')}</b></div>
            <div><span>Estado:</span> <b>${esc(r.estado)}</b></div>
          </div>
          <p>${esc(r.descricao)}</p>

          <div class="ctl">
            <div>
              <label>Estado</label>
              <select class="sel-estado" data-id="${r.id}">
                ${['Nova', 'Em análise', 'Resolvida', 'Arquivada'].map(e =>
            `<option ${e === r.estado ? 'selected' : ''}>${e}</option>`).join('')}
              </select>
            </div>
            <div>
              <label>Resposta</label>
              <textarea class="txt-resposta" data-id="${r.id}">${esc(r.resposta)}</textarea>
            </div>
            
            <!-- BOTOES -->
            <div style="display: flex; gap: 8px;">
                <button class="btn sec btn-guardar" data-id="${r.id}">Guardar</button>
                
                <!-- NOVO: Botão de apagar com estilo vermelho -->
                <button class="btn sec btn-apagar" data-id="${r.id}" style="color: #a12525; border-color: #a12525;">
                    Apagar
                </button>
            </div>
          </div>
        </div>
      </details>
    `).join('');

        // Handler Guardar
        $$('.btn-guardar').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.id;
                const novoEstado = $(`.sel-estado[data-id="${id}"]`).value;
                const novaResposta = $(`.txt-resposta[data-id="${id}"]`).value.trim();

                btn.disabled = true;
                btn.textContent = 'A guardar...';

                try {
                    const req = await fetch(`${API_URL}/admin/reclamacoes/${id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ estado: novoEstado, resposta: novaResposta })
                    });
                    if (!req.ok) throw new Error();
                    btn.textContent = 'Guardado ✓';
                    setTimeout(() => renderAdmin(), 1000);
                } catch {
                    alert('Erro ao guardar. Tenta novamente.');
                    btn.disabled = false;
                    btn.textContent = 'Guardar';
                }
            });
        });

        // NOVO: Handler Apagar
        $$('.btn-apagar').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.id;
                
                const confirmar = confirm("Tens a certeza que queres apagar esta reclamação permanentemente?");
                if (!confirmar) return;

                btn.disabled = true;
                btn.textContent = 'A apagar...';

                try {
                    const req = await fetch(`${API_URL}/admin/reclamacoes/${id}`, {
                        method: 'DELETE'
                    });
                    
                    if (!req.ok) throw new Error('Falha ao apagar');
                    
                    // Remove o item do ecrã suavemente (ou recarrega)
                    renderAdmin(); 
                } catch (err) {
                    alert('Erro ao apagar a reclamação no servidor.');
                    btn.disabled = false;
                    btn.textContent = 'Apagar';
                }
            });
        });

    } catch {
        alvo.innerHTML = '<p class="err">Erro ao carregar as reclamações do servidor.</p>';
    }
}

/* Exportar CSV */
$('#btn-exportar')?.addEventListener('click', async () => {
    try {
        const req = await fetch(`${API_URL}/admin/reclamacoes`);
        const lista = await req.json();

        if (!lista.length) { alert('Não existem reclamações para exportar.'); return; }

        const linhas = [
            ['Código', 'Data', 'Categoria', 'Local', 'Assunto', 'Descrição', 'Estado', 'Resposta'],
            ...lista.map(r => [
                r.codigo, fmtData(r.data), r.categoria, r.local,
                r.assunto, r.descricao, r.estado, r.resposta
            ])
        ];

        const csv = linhas.map(l =>
            l.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')
        ).join('\r\n');

        const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reclamacoes-auer-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    } catch {
        alert('Erro ao exportar os dados.');
    }
});

/* ---------- Reveal on scroll ---------- */
let observer;
function observarReveal() {
    if (!('IntersectionObserver' in window)) {
        $$('.rv').forEach(el => el.classList.add('in'));
        return;
    }
    if (!observer) {
        observer = new IntersectionObserver(entries => {
            entries.forEach(en => {
                if (en.isIntersecting) {
                    en.target.classList.add('in');
                    observer.unobserve(en.target);
                }
            });
        }, { threshold: 0.15 });
    }
    $$('.rv:not(.in)').forEach(el => observer.observe(el));
}

/* ---------- Init ---------- */
document.addEventListener('DOMContentLoaded', () => {
    $('#ano').textContent = new Date().getFullYear();

    // Carrega a página inicial SEM animação de cubo
    const inicial = paginaInicial();
    $$('.page').forEach(p => p.classList.add('hide'));
    const alvo = $('#page-' + inicial);
    if (alvo) alvo.classList.remove('hide');

    $$('nav a').forEach(a => {
        a.setAttribute('aria-current', a.dataset.page === inicial ? 'true' : 'false');
    });

    observarReveal();
    if (sessaoAtiva()) entrarAdmin();
});

window.addEventListener('hashchange', () => {
    // Se o utilizador alterar o URL, a função irPara trata da animação
    irPara(paginaInicial());
});
