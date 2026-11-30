/* jogadores.js — peças partilhadas pela página inicial (site.js, mvp.js) e
   pela página de cada jogador (jogador.html). Carrega DEPOIS do dados.js.
   Os dados vêm do plantel.json e da pipeline (pipeline/data/marts). */

const fmtData = (iso) => new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' }).replace('.', '');
const iniciais = (nome) => nome.split(' ').map(p => p[0]).slice(0, 2).join('');
const fmtMedia = (v) => (typeof v === 'number' ? v.toFixed(1) : '-');
// as datas da pipeline são "AAAA-MM-DD"; ao meio-dia para não mudar de dia com o fuso
const fmtDataJogo = (d) => fmtData(d + 'T12:00');
const DADO_VAZIO = '<span class="vazio">Por confirmar</span>';

// Página de cada jogador: /jogador?id=<número da camisola>
const urlJogador = (j) => '/jogador?id=' + encodeURIComponent(j.numero);

function escaparHTML(texto) {
  if (texto === null || texto === undefined) return '';

  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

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

function criarAvatarJogador(j, classeExtra = '') {
  if (j.foto) {
    return `<img class="avatar ${classeExtra} avatar-foto" src="${j.foto}" alt="${escaparHTML(j.nome)}" width="300" height="300" loading="lazy" decoding="async" data-fb="avatar" data-classe="${classeExtra}" data-ini="${iniciais(j.nome)}" onerror="imgFalhou(this)">`;
  }
  return `<div class="avatar ${classeExtra}">${iniciais(j.nome)}</div>`;
}

// ---- Médias da época (pipeline/data/marts/agg_jogador_epoca.json) ----
// Fica jogador_id (o fpbId do plantel.json) -> linha da época mais recente.
// Se o jogador tiver várias competições nessa época, fica a que tem mais jogos
// (o campeonato, em vez de uma taça). Pedido uma vez; nunca falha (fica {}).
let mediasPromessa = null;
function carregarMedias() {
  if (!mediasPromessa) {
    mediasPromessa = fetch('/pipeline/data/marts/agg_jogador_epoca.json', { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error('Erro HTTP ' + r.status); return r.json(); })
      .then((linhas) => {
        const epoca = linhas.reduce((max, l) => (l.epoca > max ? l.epoca : max), '');
        const mapa = {};
        for (const l of linhas) {
          if (l.epoca !== epoca) continue;
          const atual = mapa[l.jogador_id];
          if (!atual || l.jogos > atual.jogos) mapa[l.jogador_id] = l;
        }
        return mapa;
      })
      .catch((erro) => {
        console.warn('Médias indisponíveis:', erro);
        mediasPromessa = null; // tenta outra vez no próximo pedido
        return {};
      });
  }
  return mediasPromessa;
}

// ---- Jogo a jogo (pipeline/data/marts/fct_jogador_jogo.json) ----
// Fica jogador_id -> jogos da época mais recente em que entrou em campo,
// do mais antigo para o mais recente. Pedido só quando é preciso.
let jogosPorJogador = null;
function carregarJogosJogador() {
  if (!jogosPorJogador) {
    jogosPorJogador = fetch('/pipeline/data/marts/fct_jogador_jogo.json', { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error('Erro HTTP ' + r.status); return r.json(); })
      .then((linhas) => {
        const epoca = linhas.reduce((max, l) => (l.epoca > max ? l.epoca : max), '');
        const mapa = {};
        for (const l of linhas) {
          if (l.epoca === epoca && l.jogou) (mapa[l.jogador_id] = mapa[l.jogador_id] || []).push(l);
        }
        for (const lista of Object.values(mapa)) lista.sort((a, b) => a.data.localeCompare(b.data));
        return mapa;
      })
      .catch((erro) => {
        console.warn('Jogo a jogo indisponível:', erro);
        jogosPorJogador = null; // tenta outra vez no próximo pedido
        return {};
      });
  }
  return jogosPorJogador;
}

// Pontos em cada jogo da época: linha fina, um ponto por jogo (passar o rato
// mostra o jogo) e só o máximo com etiqueta. A tabela por baixo tem os números.
function criarGraficoPontos(jogos) {
  if (jogos.length < 2) return '';
  const L = 400, A = 72, mx = 10, topo = 16, base = A - 8;
  const maximo = Math.max(...jogos.map((g) => g.pontos), 1);
  const x = (i) => mx + (i * (L - 2 * mx)) / (jogos.length - 1);
  const y = (v) => base - (v / maximo) * (base - topo);
  const iMax = jogos.findIndex((g) => g.pontos === maximo);
  const pontos = jogos.map((g, i) => `${x(i).toFixed(1)},${y(g.pontos).toFixed(1)}`).join(' ');
  const marcas = jogos.map((g, i) => `
      <g>
        <title>${fmtDataJogo(g.data)} · ${escaparHTML(g.adversario)}: ${g.pontos} pts</title>
        <circle cx="${x(i).toFixed(1)}" cy="${y(g.pontos).toFixed(1)}" r="12" fill="transparent"></circle>
        <circle cx="${x(i).toFixed(1)}" cy="${y(g.pontos).toFixed(1)}" r="4" class="ponto"></circle>
      </g>`).join('');
  return `
    <svg class="grafico-pontos" viewBox="0 0 ${L} ${A}" role="img"
         aria-label="Pontos por jogo nesta época, máximo de ${maximo}">
      <line x1="${mx}" x2="${L - mx}" y1="${base}" y2="${base}" class="eixo"></line>
      <polyline points="${pontos}" class="linha"></polyline>
      ${marcas}
      <text x="${x(iMax).toFixed(1)}" y="${(y(maximo) - 8).toFixed(1)}" text-anchor="middle">${maximo}</text>
    </svg>`;
}

const melhorJogo = (jogos) => jogos.reduce((m, g) => (g.pontos > m.pontos ? g : m), jogos[0]);
const pilulaResultado = (g) =>
  `<span class="pilula mini ${g.resultado}">${g.resultado}</span> ${g.pontos_sampaense}-${g.pontos_adversario}`;
const lancamentos = (c, t) => (t ? `${c}/${t}` : '-');

// Tabela de jogos, do mais recente para o mais antigo. "extra" acrescenta
// minutos, lançamentos, roubos e +/- (página do jogador); sem ela é a versão
// curta da ficha.
function criarTabelaJogos(jogos, extra = false) {
  return `
    <div class="tabela-jogos-jogador-scroll">
      <table class="tabela-jogos-jogador">
        <thead><tr><th>Data</th><th>Adversário</th><th></th>
          ${extra ? '<th>MIN</th>' : ''}<th>PTS</th>
          ${extra ? '<th>2P</th><th>3P</th><th>LL</th>' : ''}
          <th>RES</th><th>AST</th>${extra ? '<th>RB</th><th>+/-</th>' : ''}<th>VAL</th></tr></thead>
        <tbody>${[...jogos].reverse().map((g) => `
          <tr>
            <td>${fmtDataJogo(g.data)}</td>
            <td class="adversario" title="${escaparHTML(g.adversario)}">${escaparHTML(g.adversario)}</td>
            <td class="resultado">${pilulaResultado(g)}</td>
            ${extra ? `<td>${Math.round(g.minutos)}</td>` : ''}
            <td><b>${g.pontos}</b></td>
            ${extra ? `<td>${lancamentos(g.l2_convertidos, g.l2_tentados)}</td>
            <td>${lancamentos(g.l3_convertidos, g.l3_tentados)}</td>
            <td>${lancamentos(g.ll_convertidos, g.ll_tentados)}</td>` : ''}
            <td>${g.ressaltos}</td>
            <td>${g.assistencias}</td>
            ${extra ? `<td>${g.roubos}</td><td>${g.mais_menos > 0 ? '+' : ''}${g.mais_menos}</td>` : ''}
            <td>${fmtMedia(g.valorizacao)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

// Bloco da ficha (popup): gráfico, melhor jogo e últimos 5 jogos
function criarJogosJogador(jogos) {
  if (!jogos.length) return '';
  const melhor = melhorJogo(jogos);
  return `
    <h4>Pontos por jogo</h4>
    ${criarGraficoPontos(jogos)}
    <p class="melhor-jogo"><b>Melhor jogo</b>
      <span>${melhor.pontos} pts · ${escaparHTML(melhor.adversario)} · ${fmtDataJogo(melhor.data)}</span></p>
    <h4>Últimos jogos</h4>
    ${criarTabelaJogos(jogos.slice(-5))}`;
}
