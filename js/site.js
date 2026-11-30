/* ======================================================================
   Código de apresentação — normalmente não precisas de editar este
   ficheiro. Para atualizar conteúdo, edita js/dados.js.
   ====================================================================== */

const $ = (id) => document.getElementById(id);
const fmtData = (iso) => new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' }).replace('.', '');
const fmtDataLonga = (iso) => new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' });
const fmtHora = (iso) => new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
const iniciais = (nome) => nome.split(' ').map(p => p[0]).slice(0, 2).join('');

// ---- Cabeçalho / rodapé ----
$('rodape-nome').textContent = DADOS.clube.nome + ' · ' + DADOS.clube.localidade;
$('rodape-ano').textContent = '© ' + new Date().getFullYear();
$('contacto-morada').textContent = DADOS.clube.morada;
if (DADOS.clube.telefone) {
  $('contacto-telefone').textContent = DADOS.clube.telefone;
  $('contacto-telefone').href = 'tel:' + DADOS.clube.telefone.replace(/\s/g, '');
  $('linha-telefone').style.display = 'flex';
}
if (DADOS.clube.email) {
  $('contacto-email').textContent = DADOS.clube.email;
  $('contacto-email').href = 'mailto:' + DADOS.clube.email;
  $('linha-email').style.display = 'flex';
}
let redesHtml = '';
if (DADOS.clube.instagram) {
  redesHtml += `<a href="${DADOS.clube.instagram}" target="_blank" rel="noopener" aria-label="Instagram">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/></svg></a>`;
}
if (DADOS.clube.facebook) {
  redesHtml += `<a href="${DADOS.clube.facebook}" target="_blank" rel="noopener" aria-label="Facebook">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3Z"/></svg></a>`;
}
$('redes-sociais').innerHTML = redesHtml;

// ---- Jogos (agora com dados combinados: dados.js + FPB) ----

let jogosAtuais = Array.isArray(DADOS.jogos) ? [...DADOS.jogos] : [];
let abaJogosAtiva = 'proximos';
const LIMITE_JOGOS_VISIVEIS = 4;
let intervaloContagem;

// Um jogo conta como "acabado" 3h depois da hora de início
const DURACAO_JOGO_MS = 3 * 3600000;
const jogoJaPassou = (j) => !!j.data && new Date(j.data).getTime() + DURACAO_JOGO_MS < Date.now();

// Já existe um jogo terminado "gémeo" deste (mesma condição casa/fora, no mesmo fim de semana)?
// Acontece quando o nome do adversário vem escrito de forma diferente no dados.js e na FPB.
const temResultadoGemeo = (j) => jogosAtuais.some(t =>
  t !== j && t.status === 'terminado' && Boolean(t.casa) === Boolean(j.casa) &&
  Math.abs(new Date(t.data) - new Date(j.data)) < 36 * 3600000);

function jogosOrdenados() {
  return {
    // só jogos agendados que ainda não aconteceram
    proximos: jogosAtuais
      .filter(j => j.status === 'agendado' && !jogoJaPassou(j))
      .sort((a, b) => new Date(a.data) - new Date(b.data)),
    // jogos com resultado final
    terminados: jogosAtuais
      .filter(j => j.status === 'terminado')
      .sort((a, b) => new Date(b.data) - new Date(a.data)),
    // já se jogaram mas o resultado ainda não chegou (FPB / dados.js)
    porConfirmar: jogosAtuais
      .filter(j => j.status === 'agendado' && jogoJaPassou(j) && !temResultadoGemeo(j))
      .sort((a, b) => new Date(b.data) - new Date(a.data))
  };
}

function renderizarProximoJogo() {
  const { proximos } = jogosOrdenados();
  const proximoJogo = proximos[0];

  if (intervaloContagem) clearInterval(intervaloContagem);

  if (!proximoJogo) {
    const placar = $('placar');
    if (placar) placar.style.display = 'none';
    return;
  }

  const placar = $('placar');
  if (placar) placar.style.display = '';

  $('escudo-sampaense').innerHTML = `<img src="assets/logo.png" alt="">`;
  $('placar-competicao').textContent = '';
  $('nome-adversario').textContent = proximoJogo.adversario;
  const escudoAdv = $('escudo-adversario');
  escudoAdv.textContent = iniciais(proximoJogo.adversario);
  if (proximoJogo.logo) {
    const img = new Image();
    img.alt = '';
    img.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#fff;padding:4px;box-sizing:border-box;';
    img.onload = () => { escudoAdv.textContent = ''; escudoAdv.appendChild(img); };
    img.src = proximoJogo.logo;
  }
  $('info-data').textContent = fmtDataLonga(proximoJogo.data);
  $('info-hora').textContent = fmtHora(proximoJogo.data) + 'h';
  $('info-local').textContent = proximoJogo.casa ? 'Casa' : 'Fora';
  $('info-pavilhao').textContent = proximoJogo.casa ? 'Serafim Marques' : (proximoJogo.local || 'Por confirmar');

  const alvo = new Date(proximoJogo.data).getTime();
  const atualizarContagem = () => {
    const diff = Math.max(0, alvo - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor(diff / 3600000) % 24;
    const m = Math.floor(diff / 60000) % 60;
    const s = Math.floor(diff / 1000) % 60;
    $('contagem').innerHTML = [[d, 'DIAS'], [h, 'HORAS'], [m, 'MIN'], [s, 'SEG']]
      .map(([v, l]) => `<div class="bloco"><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`).join('');
    if (diff <= 0) clearInterval(intervaloContagem);
  };
  atualizarContagem();
  intervaloContagem = setInterval(atualizarContagem, 1000);
}

function renderizarForma() {
  const blocoForma = document.querySelector('.forma');
  if (blocoForma) blocoForma.style.display = 'none';
  return;
  const { terminados } = jogosOrdenados();
  const ultimos = terminados.slice(0, 5);

  $('forma-pilulas').innerHTML = ultimos.reverse().map(j => {
    const pontosSamp = j.casa ? j.pontosCasa : j.pontosFora;
    const pontosAdv = j.casa ? j.pontosFora : j.pontosCasa;
    const venceu = pontosSamp > pontosAdv;
    return `<div class="pilula ${venceu ? 'V' : 'D'}" title="${j.adversario}: ${j.pontosCasa}-${j.pontosFora}">${venceu ? 'V' : 'D'}</div>`;
  }).join('');
}

const logoAdv = (j) => j.logo
  ? `<img src="${j.logo}" alt="" width="22" height="22" loading="lazy" onerror="this.remove()" style="display:inline-block;width:22px;height:22px;object-fit:contain;background:#fff;border-radius:50%;vertical-align:middle;margin-right:6px;">`
  : '';

function criarLinhaJogo(j) {
  const pontosSamp = j.status === 'terminado' ? (j.casa ? j.pontosCasa : j.pontosFora) : null;
  const pontosAdv = j.status === 'terminado' ? (j.casa ? j.pontosFora : j.pontosCasa) : null;
  const venceu = pontosSamp !== null && pontosSamp > pontosAdv;
  const resultadoHtml = j.status === 'terminado'
    ? `<span class="jogo-resultado ${venceu ? 'vitoria' : ''}">${j.pontosCasa} – ${j.pontosFora}</span>`
    : (jogoJaPassou(j)
      ? `<span class="jogo-resultado" style="color:var(--texto-suave); font-size:15px;">Por confirmar</span>`
      : `<span class="jogo-resultado" style="color:var(--texto-suave); font-size:15px;">${fmtHora(j.data)}h</span>`);
  return `
    <div class="jogo-linha">
      <div class="jogo-data"><b>${fmtData(j.data)}</b><span>${new Date(j.data).getFullYear()}</span></div>
      <div>
        <div class="jogo-equipas">
          <span>${j.casa ? 'Sampaense Basket' : logoAdv(j) + j.adversario}</span>
          <span style="color:var(--texto-suave); font-weight:500;">vs</span>
          <span>${j.casa ? logoAdv(j) + j.adversario : 'Sampaense Basket'}</span>
        </div>
      </div>
      <div style="text-align:right;">
        ${resultadoHtml}
        <div class="jogo-local">${j.casa ? 'Em casa' : 'Fora'}</div>
      </div>
    </div>`;
}

function renderizarListaJogos() {
  const { proximos, terminados, porConfirmar } = jogosOrdenados();
  const jogosFiltrados = abaJogosAtiva === 'proximos' ? proximos : [...porConfirmar, ...terminados];
  const pista = $('lista-jogos');

  // Prepara o carrossel (só uma vez): pista + controlos por baixo
  if (!pista.parentElement.classList.contains('carrossel-jogos-caixa')) montarCarrosselJogos(pista);
  pista.className = 'carrossel-pista carrossel-jogos';

  if (!jogosFiltrados.length) {
    pista.innerHTML = '<p style="color:var(--texto-suave);">Sem jogos para mostrar.</p>';
  } else {
    // Cada "página" tem 4 jogos; arrasta para o lado para ver as seguintes
    let html = '';
    for (let i = 0; i < jogosFiltrados.length; i += LIMITE_JOGOS_VISIVEIS) {
      html += `<div class="jogos-pagina">${jogosFiltrados.slice(i, i + LIMITE_JOGOS_VISIVEIS).map(criarLinhaJogo).join('')}</div>`;
    }
    pista.innerHTML = html;
  }
  pista.scrollLeft = 0;
  if (pista._atualizarControlos) pista._atualizarControlos();
}

function montarCarrosselJogos(pista) {
  const caixa = document.createElement('div');
  caixa.className = 'carrossel-jogos-caixa';
  pista.parentElement.insertBefore(caixa, pista);

  const controlos = document.createElement('div');
  controlos.className = 'jogos-nav';
  const anterior = document.createElement('button');
  anterior.type = 'button';
  anterior.className = 'jogos-seta';
  anterior.setAttribute('aria-label', 'Jogos anteriores');
  anterior.innerHTML = '&#10094;';
  const contador = document.createElement('span');
  contador.className = 'jogos-contador';
  const seguinte = document.createElement('button');
  seguinte.type = 'button';
  seguinte.className = 'jogos-seta';
  seguinte.setAttribute('aria-label', 'Jogos seguintes');
  seguinte.innerHTML = '&#10095;';
  controlos.append(anterior, contador, seguinte);
  caixa.append(pista, controlos);

  const passo = () => pista.clientWidth;
  anterior.addEventListener('click', () => pista.scrollBy({ left: -passo(), behavior: 'smooth' }));
  seguinte.addEventListener('click', () => pista.scrollBy({ left: passo(), behavior: 'smooth' }));

  const atualizar = () => {
    const paginas = pista.querySelectorAll('.jogos-pagina').length;
    const max = pista.scrollWidth - pista.clientWidth - 2;
    const noInicio = pista.scrollLeft <= 2;
    const noFim = pista.scrollLeft >= max;

    controlos.style.display = paginas > 1 ? '' : 'none';

    // sem números: o espaço do meio fica vazio para as setas não encostarem
    contador.textContent = '';
    contador.style.cssText = 'display:inline-block; min-width:48px;';

    // na 1.ª página some a seta de trás; na última some a da frente
    anterior.style.visibility = noInicio ? 'hidden' : 'visible';
    seguinte.style.visibility = noFim ? 'hidden' : 'visible';
  };
  pista._atualizarControlos = atualizar;
  pista.addEventListener('scroll', atualizar, { passive: true });
  window.addEventListener('resize', atualizar);

  // Arrastar com o rato (no telemóvel o arrastar já funciona sozinho)
  let aArrastar = false, inicioX = 0, inicioScroll = 0;
  pista.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    aArrastar = true;
    inicioX = e.clientX; inicioScroll = pista.scrollLeft;
  });
  window.addEventListener('pointermove', (e) => {
    if (!aArrastar) return;
    const dx = e.clientX - inicioX;
    if (Math.abs(dx) > 5) pista.classList.add('a-arrastar');
    pista.scrollLeft = inicioScroll - dx;
  });
  window.addEventListener('pointerup', () => {
    if (!aArrastar) return;
    aArrastar = false;
    pista.classList.remove('a-arrastar');
  });
  pista.addEventListener('dragstart', (e) => e.preventDefault());
}

function renderizarJogos() {
  renderizarProximoJogo();
  renderizarForma();
  renderizarListaJogos();
}

function mudarAba(qual, botao) {
  document.querySelectorAll('.abas button').forEach(b => b.classList.remove('ativa'));
  botao.classList.add('ativa');
  abaJogosAtiva = qual;
  renderizarListaJogos();
}

// Primeira apresentação, já com o que está no dados.js
renderizarJogos();

// ------------------------------------------------------------
// Buscar jogos/resultados à FPB e juntar aos do dados.js
// ------------------------------------------------------------

async function atualizarJogosFPB() {
  try {
    const resposta = await fetch('/api/jogos', {
      cache: 'no-store'
    });

    if (!resposta.ok) {
      throw new Error('Erro HTTP ' + resposta.status);
    }

    const dados = await resposta.json();

    if (!dados.sucesso || !Array.isArray(dados.jogos)) {
      throw new Error(dados.erro || 'Sem jogos da FPB');
    }

    // Identifica cada jogo pela data, adversário e condição
    // de jogar em casa ou fora, em vez de usar apenas a data.
    function chaveJogo(j) {
      const dia = (j.data || '').slice(0, 10);
      const adversario = (j.adversario || '')
        .trim()
        .toLowerCase();

      return `${dia}|${adversario}|${Boolean(j.casa)}`;
    }

    const porJogo = new Map();

    // Começa com os jogos existentes no site.
    jogosAtuais.forEach(j => {
      porJogo.set(chaveJogo(j), j);
    });

    // Atualiza com os dados da FPB.
    dados.jogos.forEach(j => {
      if (!j.data || !j.adversario) return;

      let chave = chaveJogo(j);
      let existente = porJogo.get(chave);

      // Nome do adversário escrito de forma diferente (dados.js vs FPB)?
      // Procura o mesmo dia e a mesma condição (casa/fora) para não duplicar o jogo.
      if (!existente) {
        const dia = (j.data || '').slice(0, 10);
        const candidatos = [...porJogo.entries()].filter(([, e]) =>
          (e.data || '').slice(0, 10) === dia && Boolean(e.casa) === Boolean(j.casa));
        if (candidatos.length === 1) {
          porJogo.delete(candidatos[0][0]);
          existente = candidatos[0][1];
        }
      }

      // Se a FPB ainda não tem resultado, preserva um resultado
      // final introduzido manualmente.
      if (
        existente &&
        existente.status === 'terminado' &&
        j.status !== 'terminado'
      ) {
        return;
      }

      // A FPB passa a ter prioridade quando disponibiliza
      // o resultado final do jogo.
      const novo = { ...existente, ...j };

      // A FPB às vezes só traz o dia (T00:00): mantém a hora do dados.js
      if (
        existente &&
        existente.data &&
        (j.data || '').endsWith('T00:00') &&
        !existente.data.endsWith('T00:00')
      ) {
        novo.data = existente.data;
      }

      porJogo.set(chave, novo);
    });

    jogosAtuais = Array.from(porJogo.values());

    renderizarJogos();

    console.info(
      'Jogos atualizados com sucesso:',
      dados.jogos.length,
      'jogos recebidos da FPB.'
    );

  } catch (erro) {
    console.error('Erro ao atualizar jogos da FPB:', erro);
  }
}

atualizarJogosFPB();

// Atualizar automaticamente a cada 20 minutos
setInterval(atualizarJogosFPB, 20 * 60 * 1000);

// ---- Imagens: se uma foto não carregar, tenta variações do nome (maiúsculas/minúsculas
// na extensão e no nome) antes de mostrar o marcador. Resolve o caso típico de a foto
// aparecer no computador mas não online (o servidor distingue .JPG de .jpg). ----
function imgFalhou(img) {
  const original = img.getAttribute('src') || '';
  const m = original.match(/^(.*\/)?([^\/]*?)(\.[A-Za-z0-9]+)$/);
  img._tentadas = img._tentadas || new Set([original]);
  if (m) {
    const pasta = m[1] || '';
    const nome = m[2];
    const exts = ['.jpg', '.JPG', '.jpeg', '.JPEG', '.png', '.PNG', '.webp', '.WEBP'];
    const nomes = [...new Set([nome, nome.toLowerCase()])];
    for (const n of nomes) {
      for (const e of exts) {
        const candidato = pasta + n + e;
        if (!img._tentadas.has(candidato)) {
          img._tentadas.add(candidato);
          img.src = candidato;
          return;
        }
      }
    }
  }
  img.onerror = null;
  if (img.dataset.fb === 'avatar') {
    img.outerHTML = `<div class="avatar ${img.dataset.classe || ''}">${img.dataset.ini || ''}</div>`;
  } else {
    img.outerHTML = '<div class="marcador">Imagem indisponível</div>';
  }
}

// ---- Plantel ----
const DADO_VAZIO = '<span class="vazio">Por confirmar</span>';

function criarAvatarJogador(j, classeExtra = '') {
  if (j.foto) {
    return `<img class="avatar ${classeExtra} avatar-foto" src="${j.foto}" alt="${escaparHTML(j.nome)}" width="300" height="300" loading="lazy" decoding="async" data-fb="avatar" data-classe="${classeExtra}" data-ini="${iniciais(j.nome)}" onerror="imgFalhou(this)">`;
  }
  return `<div class="avatar ${classeExtra}">${iniciais(j.nome)}</div>`;
}

// Médias por jogo da época atual, geradas pela pipeline dbt + DuckDB
// (pipeline/data/marts/agg_jogador_epoca.json). Chave: ID da FPB (fpbId em dados.js).
let ESTATISTICAS = {};
const estatisticasDe = (j) => ESTATISTICAS[j.fpbId];
const fmtMedia = (v) => (typeof v === 'number' ? v.toFixed(1) : '-');

function criarMediasCartao(j) {
  const e = estatisticasDe(j);
  if (!e) return '';
  return `
      <div class="medias">
        <div><span>${fmtMedia(e.pontos_por_jogo)}</span><b>PTS</b></div>
        <div><span>${fmtMedia(e.ressaltos_por_jogo)}</span><b>RES</b></div>
        <div><span>${fmtMedia(e.assistencias_por_jogo)}</span><b>AST</b></div>
      </div>`;
}

function criarCartaoJogador(j, i) {
  return `
    <div class="jogador" tabindex="0" role="button" onclick="abrirJogador(${i})" onkeydown="if(event.key==='Enter')abrirJogador(${i})">
      <div class="numero">${j.numero || '-'}</div>
      ${criarAvatarJogador(j)}
      <h3>${escaparHTML(j.nome)}${j.capitao ? ' (C)' : ''}</h3>
      <div class="posicao">${escaparHTML(j.posicao || '')}</div>
      ${criarMediasCartao(j)}
      <div class="ver-ficha">Ver ficha →</div>
    </div>`;
}

async function carregarEstatisticas() {
  try {
    const resposta = await fetch('/pipeline/data/marts/agg_jogador_epoca.json', { cache: 'no-store' });
    if (!resposta.ok) throw new Error('Erro HTTP ' + resposta.status);
    const linhas = await resposta.json();
    // Uma linha por jogador, época e competição: fica a época mais recente e,
    // se o jogador tiver várias competições nessa época, a que tem mais jogos
    // (o campeonato, em vez de uma taça).
    const epocaAtual = linhas.reduce((max, l) => (l.epoca > max ? l.epoca : max), '');
    ESTATISTICAS = {};
    for (const l of linhas) {
      if (l.epoca !== epocaAtual) continue;
      const atual = ESTATISTICAS[l.jogador_id];
      if (!atual || l.jogos > atual.jogos) ESTATISTICAS[l.jogador_id] = l;
    }
    renderizarPlantel(posicaoAtiva);
  } catch (erro) {
    // sem estatísticas os cartões continuam como estavam
    console.warn('Estatísticas indisponíveis:', erro);
  }
}

const ORDEM_POSICOES = ['Base', 'Extremo-Base', 'Extremo', 'Extremo-Poste', 'Poste'];

// ignora maiúsculas, espaços a mais e a diferença entre "-" e "/"
const normPos = (p) => (p || '').toLowerCase().replace(/\s*[-–—\/]\s*/g, '-').trim();

let posicaoAtiva = 'Todos';

function renderizarPlantel(posicaoAtual = 'Todos') {
  posicaoAtiva = posicaoAtual;
  const jogadores = posicaoAtual === 'Todos'
    ? DADOS.plantel
    : DADOS.plantel.filter(j => normPos(j.posicao) === normPos(posicaoAtual));
  $('lista-plantel').innerHTML = jogadores.length
    ? jogadores.map((j) => criarCartaoJogador(j, DADOS.plantel.indexOf(j))).join('')
    : '<p style="color:var(--texto-suave);">Sem jogadores para mostrar.</p>';
}

function montarFiltroPosicoes() {
  // um botão por posição, sempre pela mesma ordem, só das que existem no plantel
  const existentes = ORDEM_POSICOES.filter(o =>
    DADOS.plantel.some(j => normPos(j.posicao) === normPos(o))
  );
  const posicoes = ['Todos', ...existentes];
  $('filtro-posicao').innerHTML = posicoes.map((p, i) =>
    `<button class="${i === 0 ? 'ativa' : ''}" onclick="filtrarPlantel('${p}', this)">${p}</button>`
  ).join('');
}

function filtrarPlantel(posicao, botao) {
  document.querySelectorAll('#filtro-posicao button').forEach(b => b.classList.remove('ativa'));
  botao.classList.add('ativa');
  renderizarPlantel(posicao);
}

// o plantel vem de /plantel.json (ver dados.js)
DADOS.plantelPronto.then((plantel) => {
  if (!plantel.length) return;
  montarFiltroPosicoes();
  renderizarPlantel();
  carregarEstatisticas();
});

function abrirJogador(i) {
  const j = DADOS.plantel[i];
  if (!j) return;

  $('modal-jogador-avatar').innerHTML = criarAvatarJogador(j, 'avatar-grande');
  $('modal-jogador-numero').textContent = j.numero || '-';
  $('modal-jogador-nome').textContent = j.nome + (j.capitao ? ' (Capitão)' : '');
  $('modal-jogador-posicao').textContent = j.posicao || '';

  const campos = [
    ['Nacionalidade', j.nacionalidade],
    ['Naturalidade', j.origem],
    ['Último clube', j.ultimoClube],
    ['Altura', j.altura]
  ];
  $('modal-jogador-dados').innerHTML = campos.map(([rotulo, valor]) => `
    <div><b>${rotulo}</b>${valor ? `<span>${escaparHTML(valor)}</span>` : DADO_VAZIO}</div>
  `).join('');

  const e = estatisticasDe(j);
  const medias = e ? [
    ['Jogos', e.jogos],
    ['Minutos', fmtMedia(e.minutos_por_jogo)],
    ['Pontos', fmtMedia(e.pontos_por_jogo)],
    ['Ressaltos', fmtMedia(e.ressaltos_por_jogo)],
    ['Assistências', fmtMedia(e.assistencias_por_jogo)],
    ['Roubos de bola', fmtMedia(e.roubos_por_jogo)],
    ['% 2 pontos', fmtMedia(e.l2_pct)],
    ['% 3 pontos', fmtMedia(e.l3_pct)],
    ['% Lances livres', fmtMedia(e.ll_pct)],
    ['Valorização', fmtMedia(e.valorizacao_por_jogo)]
  ] : [];
  $('modal-jogador-medias').innerHTML = medias.length ? `
    <h4>Médias por jogo</h4>
    <div class="jogador-dados">${medias.map(([rotulo, valor]) => `
      <div><b>${rotulo}</b><span>${valor}</span></div>`).join('')}
    </div>` : '';

  $('modal-jogador').classList.add('aberto');
}

function fecharJogador() {
  $('modal-jogador').classList.remove('aberto');
}

// ---- Galeria / Arquivo ----
function criarFoto(f, i, lista = 'galeria') {
  const imagem = f.foto
    ? `<img src="${f.foto}" alt="${lista === 'arquivo' ? 'Foto do arquivo' : f.legenda}" loading="lazy"
         data-fb="foto" onerror="imgFalhou(this)">`
    : `
      <div class="marcador">
        <svg viewBox="0 0 100 100" fill="none" stroke="#FFC222" stroke-width="3">
          <circle cx="50" cy="50" r="42"/>
          <path d="M8 50h84M50 8v84M20 20c15 15 15 45 0 60M80 20c-15 15-15 45 0 60"
                stroke-linecap="round"/>
        </svg>
      </div>
    `;

  return `
    <figure class="foto" onclick="abrirLightbox(${i}, '${lista}')">
      ${imagem}
      ${lista === 'arquivo' ? '' : `<figcaption>${f.legenda}</figcaption>`}
    </figure>`;
}
// ---- Galeria ----

const FOTOS_INICIAIS = 8;
const FOTOS_POR_CARREGAMENTO = 8;

let fotosVisiveis = FOTOS_INICIAIS;

function renderizarGaleria() {
  const fotos = DADOS.galeria.slice(0, fotosVisiveis);

  $('lista-galeria').innerHTML = fotos
    .map((f, i) => criarFoto(f, i, 'galeria'))
    .join('');

  const botao = $('btn-ver-mais');

  if (fotosVisiveis >= DADOS.galeria.length) {
    botao.style.display = 'none';
  } else {
    botao.style.display = 'inline-flex';
    botao.textContent = 'VER MAIS';
  }
}

$('btn-ver-mais').addEventListener('click', () => {
  fotosVisiveis += FOTOS_POR_CARREGAMENTO;
  renderizarGaleria();
});

renderizarGaleria();

// ---- Arquivo (fotos antigas) — carrossel ----

function renderizarArquivo() {
  const pista = $('lista-arquivo');
  const botao = $('btn-ver-mais-arquivo');
  if (!pista || !Array.isArray(DADOS.arquivo)) return;

  // O botão "Ver mais fotos" já não faz falta
  if (botao && botao.parentElement) botao.parentElement.style.display = 'none';

  if (!DADOS.arquivo.length) {
    pista.innerHTML = '<p style="color:var(--texto-suave);">Ainda não há fotos no arquivo.</p>';
    return;
  }

  pista.className = 'carrossel-pista';
  pista.innerHTML = DADOS.arquivo.map((f, i) => criarFoto(f, i, 'arquivo')).join('');

  // Montar setas à volta da pista (só uma vez)
  if (!pista.parentElement.classList.contains('carrossel')) {
    const caixa = document.createElement('div');
    caixa.className = 'carrossel';
    pista.parentElement.insertBefore(caixa, pista);

    const anterior = document.createElement('button');
    anterior.type = 'button';
    anterior.className = 'carrossel-seta anterior';
    anterior.setAttribute('aria-label', 'Fotos anteriores');
    anterior.innerHTML = '&#10094;';

    const seguinte = document.createElement('button');
    seguinte.type = 'button';
    seguinte.className = 'carrossel-seta seguinte';
    seguinte.setAttribute('aria-label', 'Fotos seguintes');
    seguinte.innerHTML = '&#10095;';

    caixa.append(anterior, pista, seguinte);

    const passo = () => pista.clientWidth * 0.9;
    anterior.addEventListener('click', () => pista.scrollBy({ left: -passo(), behavior: 'smooth' }));
    seguinte.addEventListener('click', () => pista.scrollBy({ left: passo(), behavior: 'smooth' }));

    const atualizarSetas = () => {
      const max = pista.scrollWidth - pista.clientWidth - 2;
      anterior.disabled = pista.scrollLeft <= 2;
      seguinte.disabled = pista.scrollLeft >= max;
    };
    pista.addEventListener('scroll', atualizarSetas, { passive: true });
    window.addEventListener('resize', atualizarSetas);
    setTimeout(atualizarSetas, 100);

    // Arrastar com o rato (no telemóvel o arrastar já funciona sozinho)
    let aArrastar = false, moveu = false, inicioX = 0, inicioScroll = 0;
    pista.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      aArrastar = true; moveu = false;
      inicioX = e.clientX; inicioScroll = pista.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!aArrastar) return;
      const dx = e.clientX - inicioX;
      if (Math.abs(dx) > 5) {
        moveu = true;
        pista.classList.add('a-arrastar');
      }
      pista.scrollLeft = inicioScroll - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!aArrastar) return;
      aArrastar = false;
      pista.classList.remove('a-arrastar');
    });
    // Se arrastou, não abrir a foto por engano
    pista.addEventListener('click', (e) => {
      if (moveu) { e.stopPropagation(); e.preventDefault(); moveu = false; }
    }, true);
    pista.addEventListener('dragstart', (e) => e.preventDefault());
  }
}

renderizarArquivo();

function abrirLightbox(i, lista = 'galeria') {
  const foto = (DADOS[lista] || [])[i];

  if (!foto) return;

  $('lightbox-legenda').textContent = lista === 'arquivo' ? '' : foto.legenda;

  const imagem = $('lightbox-imagem');

  if (foto.foto) {
    const figura = document.querySelectorAll('#lista-' + lista + ' .foto')[i];
    const miniatura = figura && figura.querySelector('img');
    imagem.src = (miniatura && (miniatura.currentSrc || miniatura.src)) || foto.foto;
    imagem.alt = foto.legenda;
    imagem.style.display = 'block';
    $('lightbox-icone').style.display = 'none';
  } else {
    imagem.style.display = 'none';
    $('lightbox-icone').style.display = 'block';
  }

  $('lightbox').classList.add('aberto');
}

function fecharLightbox() {
  $('lightbox').classList.remove('aberto');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    fecharLightbox();
    fecharNoticia();
    fecharJogador();
  }
});
// ============================================================
// NOTÍCIAS
// ============================================================

function escaparHTML(texto) {
  if (texto === null || texto === undefined) return '';

  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}


// ------------------------------------------------------------
// Criar cartão de notícia
// ------------------------------------------------------------

function criarNoticia(n, i) {

  const titulo = escaparHTML(n.titulo);
  const resumo = escaparHTML(n.resumo);
  const categoria = escaparHTML(n.categoria || 'Notícias');
  const fonte = escaparHTML(n.fonte || 'Sampaense Basket');

  const data = n.data
    ? fmtDataLonga(n.data)
    : '';

  // Notícias externas
  if (n.url) {

    const urlNoticia = escaparHTML(n.url);

    return `
      <article class="noticia noticia-externa">

        <div class="corpo">

          <span class="data-cat">
            ${data} · ${categoria}
          </span>

          <span class="fonte-noticia">
            ${fonte}
          </span>

          <h3>
            <a
              href="${urlNoticia}"
              target="_blank"
              rel="noopener noreferrer"
              style="color:inherit; text-decoration:none;"
            >${titulo}</a>
          </h3>

          <p>${resumo}</p>

          <a
            class="ler-mais"
            href="${urlNoticia}"
            target="_blank"
            rel="noopener noreferrer"
          >
            Ler notícia ↗
          </a>

        </div>

      </article>
    `;
  }


  // Notícias antigas / internas
  return `
    <article class="noticia">

      <div class="corpo">

        <span class="data-cat">
          ${data} · ${categoria}
        </span>

        <span class="fonte-noticia">
          ${fonte}
        </span>

        <h3>${titulo}</h3>

        <p>${resumo}</p>

        <button
          class="ler-mais"
          type="button"
          onclick="abrirNoticia(${i})"
        >
          Ler mais →
        </button>

      </div>

    </article>
  `;
}


// ------------------------------------------------------------
// Mostrar notícias
// ------------------------------------------------------------

function mostrarNoticias() {

  const lista = document.getElementById('lista-noticias');

  if (!lista) return;

  if (!DADOS.noticias || !DADOS.noticias.length) {

    lista.innerHTML = `
      <p class="sem-noticias">
        Não existem notícias disponíveis neste momento.
      </p>
    `;

    return;
  }

  const maisRecentes = [...DADOS.noticias]
    .sort((a, b) => new Date(b.data) - new Date(a.data))
    .slice(0, 3);

  lista.innerHTML = maisRecentes
    .map(n => criarNoticia(n, DADOS.noticias.indexOf(n)))
    .join('');

  // Só mostramos as 3 mais recentes — não há "ver mais".
  const botaoMais = document.getElementById('btn-ver-mais-noticias');
  if (botaoMais) botaoMais.closest('.mais-noticias').style.display = 'none';
}


// ------------------------------------------------------------
// Modal das notícias antigas
// ------------------------------------------------------------

function abrirNoticia(i) {

  const n = DADOS.noticias[i];

  if (!n) return;

  // Se for uma notícia externa,
  // abrimos o artigo original.
  if (n.url) {

    window.open(
      n.url,
      '_blank',
      'noopener,noreferrer'
    );

    return;
  }

  $('modal-data-cat').textContent =
    fmtDataLonga(n.data) +
    ' · ' +
    (n.categoria || 'Clube');

  $('modal-titulo').textContent =
    n.titulo || '';

  $('modal-texto').textContent =
    n.texto || n.resumo || '';

  $('modal-noticia').classList.add('aberto');
}


function fecharNoticia() {

  $('modal-noticia')
    .classList
    .remove('aberto');
}


// ------------------------------------------------------------
// Estado visual
// ------------------------------------------------------------

function atualizarEstadoNoticias(texto, online = true) {

  const estado =
    document.getElementById('estado-noticias');

  if (!estado) return;

  estado.innerHTML = `
    <span
      class="ponto-online ${online ? '' : 'offline'}">
    </span>

    ${texto}
  `;
}


// ------------------------------------------------------------
// Buscar notícias no servidor
// ------------------------------------------------------------

async function atualizarNoticias() {

  atualizarEstadoNoticias(
    'A procurar notícias...',
    true
  );

  try {
    const resposta = await fetch(
      '/api/noticias',
      {
        cache: 'no-store'
      }
    );


    if (!resposta.ok) {
      throw new Error(
        'Erro HTTP ' + resposta.status
      );
    }

    const dados = await resposta.json();

    if (!dados.sucesso) {
      throw new Error(
        dados.erro || 'Erro ao obter notícias'
      );
    }


    // As notícias antigas que já estão no site
    // ficam sempre preservadas.
    const antigas = Array.isArray(DADOS.noticias)
      ? DADOS.noticias
      : [];


    // Notícias encontradas online
    const novas = Array.isArray(dados.noticias)
      ? dados.noticias
      : [];


    // Juntar tudo
    const todas = [
      ...novas,
      ...antigas
    ];


    // Remover duplicados
    const mapa = new Map();


    todas.forEach(noticia => {

      const chave =
        noticia.id ||
        noticia.url ||
        (
          String(noticia.titulo || '')
            .toLowerCase()
            .trim()
        );

      if (!chave) return;

      if (!mapa.has(chave)) {
        mapa.set(chave, noticia);
      }

    });


    // Ordenar por data
    DADOS.noticias =
      Array.from(mapa.values())
        .sort((a, b) => {

          const dataA =
            new Date(a.data || 0).getTime();

          const dataB =
            new Date(b.data || 0).getTime();

          return dataB - dataA;

        });


    mostrarNoticias();


    atualizarEstadoNoticias(
      `${novas.length} notícias encontradas · atualizado agora`,
      true
    );


  } catch (erro) {

    console.error(
      'Erro ao atualizar notícias:',
      erro
    );


    // Mesmo que o servidor esteja indisponível,
    // as notícias antigas continuam a aparecer.
    mostrarNoticias();


    atualizarEstadoNoticias(
      'Últimas notícias disponíveis',
      false
    );

  }

}


// ------------------------------------------------------------
// Primeira carga
// ------------------------------------------------------------

mostrarNoticias();

atualizarNoticias();


// ------------------------------------------------------------
// Atualizar automaticamente a cada 30 minutos
// ------------------------------------------------------------

setInterval(
  atualizarNoticias,
  30 * 60 * 1000
);


// ------------------------------------------------------------
// Botão manual
// ------------------------------------------------------------

const btnAtualizarNoticias =
  document.getElementById(
    'btn-atualizar-noticias'
  );

if (btnAtualizarNoticias) {

  btnAtualizarNoticias.addEventListener(
    'click',
    atualizarNoticias
  );

}
// ---- Sócio ----
// Envio direto por email para o clube através do serviço Web3Forms
// (a chave fica em DADOS.clube.web3formsKey, no dados.js).
async function submeterSocio(ev) {
  ev.preventDefault();
  const form = $('form-socio');
  const feedback = $('socio-feedback');
  const botao = form.querySelector('button[type="submit"]');

  const nome = $('socio-nome').value.trim();
  const email = $('socio-email').value.trim();
  const telefone = $('socio-telefone').value.trim();
  const escalao = $('socio-escalao').value;

  const mensagemSucesso = 'Pré-inscrição registada! Para oficializar, paga a quota em mão, presencialmente no clube.';
  const contacto = [DADOS.clube.telefone, DADOS.clube.email].filter(Boolean).join(' · ');
  const mensagemErro = 'Não foi possível enviar a pré-inscrição. Tenta novamente mais tarde' + (contacto ? ' ou contacta o clube: ' + contacto : '') + '.';

  // Anti-spam: o campo "website" está escondido, só os robots o preenchem
  if ($('socio-website').value.trim() !== '') {
    form.reset();
    feedback.textContent = mensagemSucesso;
    feedback.style.color = 'var(--verde)';
    return;
  }

  const chave = DADOS.clube.web3formsKey;
  if (!chave) {
    feedback.textContent = mensagemErro;
    feedback.style.color = 'var(--vermelho, #c0392b)';
    return;
  }

  botao.disabled = true;
  feedback.textContent = 'A enviar...';
  feedback.style.color = 'var(--texto-suave)';

  try {
    const resposta = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        access_key: chave,
        subject: 'Pré-inscrição de sócio — ' + nome,
        from_name: DADOS.clube.nome + ' (site)',
        name: nome,
        email: email,
        telefone: telefone || '(não indicado)',
        escalao: escalao,
        message: 'A inscrição só fica oficial após o pagamento da quota, em mão, presencialmente no clube.'
      })
    });
    const dados = await resposta.json();

    if (dados.success) {
      form.reset();
      feedback.textContent = mensagemSucesso;
      feedback.style.color = 'var(--verde)';
    } else {
      feedback.textContent = mensagemErro;
      feedback.style.color = 'var(--vermelho, #c0392b)';
    }
  } catch (erro) {
    feedback.textContent = mensagemErro;
    feedback.style.color = 'var(--vermelho, #c0392b)';
  } finally {
    botao.disabled = false;
  }
}

if (DADOS.socio) {
  $('socio-intro').textContent = DADOS.socio.intro;
  $('socio-nota-precos').textContent = DADOS.socio.notaPrecos || '';
  const pg = DADOS.socio.pagamento;
  if (pg) {
    $('socio-pagamento-titulo').textContent = pg.titulo || 'Pagamento presencial';
    $('socio-pagamento-texto').textContent = pg.texto || '';
    $('socio-pagamento-local').textContent = pg.local ? 'Onde pagar: ' + pg.local : '';
  } else {
    $('socio-pagamento').style.display = 'none';
  }
  $('lista-escaloes').innerHTML = DADOS.socio.escaloes.map(e => `
    <div class="escalao">
      <h3>${e.nome}</h3>
      <div class="escalao-preco">${e.preco}</div>
      <p>${e.beneficios}</p>
    </div>`).join('');
  $('socio-escalao').innerHTML = DADOS.socio.escaloes.map(e => `<option value="${e.nome}">${e.nome} — ${e.preco}</option>`).join('');
}
const listaParceiros = $('lista-parceiros');

if (DADOS.parceiros && listaParceiros) {
  listaParceiros.innerHTML = DADOS.parceiros.map(parceiro => `
    <a
      class="cartao-parceiro"
      href="${parceiro.url || '#'}"
      ${parceiro.url ? 'target="_blank" rel="noopener noreferrer"' : ''}
      title="${parceiro.nome}"
    >
      <img
        src="${parceiro.logo}"
        alt="${parceiro.nome}"
        loading="lazy"
      >
    </a>
  `).join('');
}

// ---- Formação (aba escondida, aberta pelo botão do menu) ----
function abrirFormacao(ev) {
  if (ev) ev.preventDefault();
  $('formacao').classList.add('aberta');
  $('menu').classList.remove('aberto');
  $('formacao').scrollIntoView({ behavior: 'smooth', block: 'start' });
  history.replaceState(null, '', '#formacao');
}
function fecharFormacao() {
  $('formacao').classList.remove('aberta');
  history.replaceState(null, '', '#plantel');
  $('plantel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
if (DADOS.formacao) {
  const F = DADOS.formacao;
  $('formacao-intro').textContent = F.intro || '';
  $('formacao-local').textContent = F.local ? 'Local: ' + F.local : '';
  $('tabela-formacao').innerHTML =
    `<thead><tr><th>Escalão</th>${F.dias.map(dia => `<th>${dia}</th>`).join('')}</tr></thead>
     <tbody>${F.escaloes.map(e => `
       <tr>
         <th scope="row">${e.nome}${e.genero ? `<small>${e.genero}</small>` : ''}</th>
         ${F.dias.map(dia => `<td>${e.horarios[dia] ? e.horarios[dia].replace('–', '<br>') : ''}</td>`).join('')}
       </tr>`).join('')}
     </tbody>`;
}
if (location.hash === '#formacao') abrirFormacao();

/* ======================================================================
   ABA "HISTÓRIA" — cola este código no FIM do site.js.
   Cria sozinho o botão no menu e a secção (não precisas de mexer no HTML).
   ====================================================================== */
(function () {
  const H = DADOS.historia || {};
  const C = DADOS.clube;
  const F = DADOS.formacao;

  const lista = (x) => (Array.isArray(x) ? x : []);
  let html = '';

  // Cabeçalho
  html += `
    <div class="wrap">
      <div class="cabecalho-seccao">
        <div>
          <h2 class="display">HISTÓRIA</h2>
          <p>${H.intro || ''}</p>
        </div>
        <button type="button" class="btn-jogos-toggle" onclick="fecharHistoria()">Fechar </button>
      </div>`;

  // Texto
  if (lista(H.texto).length) {
    html += `<div class="historia-texto">${H.texto.map(p => `<p>${p}</p>`).join('')}</div>`;
  }
  // Títulos
  if (lista(H.titulos).length) {
    html += `<h3 class="historia-titulo">Títulos e conquistas</h3>
      <div class="historia-titulos">${H.titulos.map(t => `
        <div class="historia-titulo-cartao">
          <span class="historia-trofeu">${t.icone || '🏆'}</span>
          <b>${t.competicao}</b>
          <span>${[t.escalao, t.epoca].filter(Boolean).join(' · ')}</span>
        </div>`).join('')}</div>`;
  }

  // Outros resultados
  if (lista(H.destaques).length) {
    html += `<h3 class="historia-titulo">Outros resultados de destaque</h3>
      <div class="historia-titulos">${H.destaques.map(t => `
        <div class="historia-titulo-cartao historia-secundario">
          <span class="historia-trofeu">${t.icone || '🏀'}</span>
          <b>${t.competicao}</b>
          <span>${[t.escalao, t.epoca].filter(Boolean).join(' · ')}</span>
        </div>`).join('')}</div>`;
  }

  // Cronologia
  if (lista(H.cronologia).length) {
    html += `<h3 class="historia-titulo">Marcos</h3>
      <ol class="historia-linha">${H.cronologia.map(m => `
        <li><span class="historia-ano display">${m.ano}</span>
          <div><h4>${m.titulo}</h4>${m.texto ? `<p>${m.texto}</p>` : ''}</div></li>`).join('')}
      </ol>`;
  }

  // Figuras
  if (lista(H.figuras).length) {
    html += `<h3 class="historia-titulo">Figuras do clube</h3>
      <div class="jogador-dados historia-hoje">${H.figuras.map(f =>
        `<div><b>${f.papel}</b><span>${f.nome}</span></div>`).join('')}</div>`;
  }

  html += `</div>`;

  // Criar a secção (junto à da Formação, que também é uma aba escondida)
  const sec = document.createElement('section');
  sec.id = 'historia';
  sec.style.display = 'none'; // escondida até clicarem em "História" (não depende do CSS)
  sec.innerHTML = html;
  const ref = $('formacao') || $('plantel');
  if (ref) ref.before(sec); else document.body.appendChild(sec);

  // Abrir / fechar
  window.abrirHistoria = function (ev) {
    if (ev) ev.preventDefault();
    $('formacao') && $('formacao').classList.remove('aberta');
    sec.classList.add('aberta');
    sec.style.display = 'block';
    $('menu').classList.remove('aberto');
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    history.replaceState(null, '', '#historia');
  };
  window.fecharHistoria = function () {
    sec.classList.remove('aberta');
    sec.style.display = 'none';
    history.replaceState(null, '', '#plantel');
    $('plantel') && $('plantel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Criar o botão no menu (antes de "Formação" se existir)
  const menu = $('menu');
  if (menu) {
    const a = document.createElement('a');
    a.href = '#historia';
    a.textContent = 'História';
    a.addEventListener('click', window.abrirHistoria);
    const linkFormacao = menu.querySelector('a[href="#formacao"]');
    if (linkFormacao) linkFormacao.before(a); else menu.appendChild(a);
  }

  // Abrir Formação fecha História
  if (typeof abrirFormacao === 'function') {
    const original = abrirFormacao;
    window.abrirFormacao = function (ev) {
      sec.classList.remove('aberta');
      sec.style.display = 'none';
      original(ev);
    };
  }

  if (location.hash === '#historia') abrirHistoria();
})();