/* jogador.js — página de cada jogador (jogador.html?id=<número da camisola>).
   Usa o plantel.json (via dados.js) e as peças de jogadores.js. */
(function () {
  const $ = (id) => document.getElementById(id);
  const caixa = $('jogador-conteudo');

  $('rodape-nome').textContent = DADOS.clube.nome + ' · ' + DADOS.clube.localidade;
  $('rodape-ano').textContent = '© ' + new Date().getFullYear();

  const numero = (new URLSearchParams(location.search).get('id') || '').trim();

  function naoEncontrado() {
    document.title = 'Jogador não encontrado · Sampaense Basket Club';
    caixa.innerHTML = `
      <p class="jogador-estado">Jogador não encontrado.</p>
      <a class="btn btn-amarelo" href="/#plantel">Ver o plantel</a>`;
  }

  // anterior / seguinte pela ordem do plantel.json, a dar a volta no fim
  function navegacao(plantel, i) {
    if (plantel.length < 2) return '';
    const ant = plantel[(i - 1 + plantel.length) % plantel.length];
    const seg = plantel[(i + 1) % plantel.length];
    return `
      <nav class="jogador-navegacao" aria-label="Outros jogadores">
        <a href="${urlJogador(ant)}">← #${escaparHTML(ant.numero)} ${escaparHTML(ant.nome)}</a>
        <a href="${urlJogador(seg)}">#${escaparHTML(seg.numero)} ${escaparHTML(seg.nome)} →</a>
      </nav>`;
  }

  // Estatística em destaque: número grande e rótulo pequeno por baixo
  const stat = (valor, rotulo) => `
    <div class="jp-stat"><b>${valor !== undefined && valor !== null && valor !== '' ? valor : '-'}</b><span>${rotulo}</span></div>`;
  const cartao = (titulo, conteudo, acao = '') => `
    <section class="jp-cartao">
      <div class="jp-cartao-topo"><h2>${titulo}</h2>${acao}</div>
      ${conteudo}
    </section>`;

  // Linha de um jogo no cartão "Últimos jogos" (estilo lista, não tabela)
  const linhaJogo = (g) => `
    <li class="jp-jogo">
      <div class="jp-jogo-info">
        <span class="jp-jogo-data">${fmtDataJogo(g.data)}</span>
        <span class="jp-jogo-adv" title="${escaparHTML(g.adversario)}">${g.sampaense_em_casa ? 'vs' : '@'} ${escaparHTML(g.adversario)}</span>
      </div>
      <div class="jp-jogo-res">${pilulaResultado(g)}</div>
      <div class="jp-jogo-nums">
        <div><span>PTS</span><b>${g.pontos}</b></div>
        <div><span>RES</span><b>${g.ressaltos}</b></div>
        <div><span>AST</span><b>${g.assistencias}</b></div>
        <div><span>3PM</span><b>${g.l3_convertidos}</b></div>
      </div>
    </li>`;

  // Abas "Visão geral" / "Jogos"; a aba fica no endereço (#jogos) para se poder partilhar
  function mudarAbaJogador(aba) {
    document.querySelectorAll('.jp-abas button').forEach((b) => {
      const ativa = b.dataset.aba === aba;
      b.classList.toggle('ativa', ativa);
      b.setAttribute('aria-selected', ativa);
    });
    document.querySelectorAll('.jp-painel').forEach((p) => { p.hidden = p.dataset.aba !== aba; });
    const hash = aba === 'jogos' ? '#jogos' : '';
    if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
  }

  async function mostrar() {
    const plantel = await DADOS.plantelPronto;
    const i = plantel.findIndex((j) => String(j.numero) === numero);
    if (i < 0) return naoEncontrado();
    const j = plantel[i];

    document.title = `${j.nome} · Sampaense Basket Club`;

    const cabeca = `
      <div class="jp-cabeca">
        ${criarAvatarJogador(j, 'avatar-grande')}
        <div class="jp-cabeca-texto">
          <div class="jp-nome">
            <h1>${escaparHTML(j.nome)}${j.capitao ? ' (Capitão)' : ''}</h1>
            <span class="jp-etiqueta">#${escaparHTML(j.numero)}</span>
          </div>
          ${j.fpbId ? `<a class="jogador-fpb" href="https://www.fpb.pt/atletas/${encodeURIComponent(j.fpbId)}"
              target="_blank" rel="noopener">Perfil na FPB ↗</a>` : ''}
          <div class="abas jp-abas" role="tablist">
            <button type="button" role="tab" data-aba="geral">Visão geral</button>
            <button type="button" role="tab" data-aba="jogos">Jogos</button>
          </div>
        </div>
      </div>`;

    const vazio = (v) => (v ? escaparHTML(v) : DADO_VAZIO);
    const ficha = `
      <section class="jp-cartao jp-ficha">
        ${stat(vazio(j.posicao), 'Posição')}
        ${stat('#' + escaparHTML(j.numero), 'Número')}
        ${stat(vazio(j.altura), 'Altura')}
        <div class="jp-quebra"></div>
        ${stat(vazio(j.nacionalidade), 'Nacionalidade')}
        ${stat(vazio(j.origem), 'Naturalidade')}
      </section>`;

    // primeiro o que já se sabe; as estatísticas chegam a seguir
    caixa.innerHTML = cabeca + `
      <div class="jp-painel" data-aba="geral">
        <div class="jp-grelha">
          <div class="jp-coluna">${ficha}<div id="jp-medias"></div></div>
          <div class="jp-coluna" id="jp-ultimos"></div>
        </div>
      </div>
      <div class="jp-painel" data-aba="jogos" id="jp-jogos" hidden></div>` + navegacao(plantel, i);

    document.querySelectorAll('.jp-abas button').forEach((b) =>
      b.addEventListener('click', () => mudarAbaJogador(b.dataset.aba)));
    mudarAbaJogador(location.hash === '#jogos' ? 'jogos' : 'geral');

    const [medias, jogosMapa] = await Promise.all([carregarMedias(), carregarJogosJogador()]);
    const e = j.fpbId ? medias[j.fpbId] : null;
    const jogos = (j.fpbId && jogosMapa[j.fpbId]) || [];
    const semDados = '<p class="jogador-estado">Ainda sem estatísticas nesta época.</p>';

    $('jp-medias').innerHTML = e ? cartao(`Época ${escaparHTML(e.epoca)}`, `
      <p class="jp-sub">${escaparHTML(e.competicao)} · ${e.jogos} ${e.jogos === 1 ? 'jogo' : 'jogos'}</p>
      <div class="jp-stats">
        ${stat(fmtMedia(e.pontos_por_jogo), 'PTS')}
        ${stat(fmtMedia(e.ressaltos_por_jogo), 'RES')}
        ${stat(fmtMedia(e.assistencias_por_jogo), 'AST')}
        ${stat(fmtMedia(e.roubos_por_jogo), 'RB')}
        ${stat(fmtMedia(e.valorizacao_por_jogo), 'VAL')}
        ${stat(fmtMedia(e.minutos_por_jogo), 'MIN')}
        ${stat(fmtMedia(e.l2_pct), '2P%')}
        ${stat(fmtMedia(e.l3_pct), '3P%')}
        ${stat(fmtMedia(e.ll_pct), 'LL%')}
        ${stat(e.maximo_pontos, 'Máx. PTS')}
      </div>`) : cartao('Época', semDados);

    const verTodos = jogos.length
      ? '<button type="button" class="jp-ver-todos" data-ir="jogos">Ver todos →</button>' : '';
    $('jp-ultimos').innerHTML = cartao('Últimos jogos', jogos.length
      ? `<ul class="jp-lista-jogos">${jogos.slice(-5).reverse().map(linhaJogo).join('')}</ul>`
      : semDados, verTodos);

    $('jp-jogos').innerHTML = jogos.length
      ? cartao(`Todos os jogos${e ? ' · Época ' + escaparHTML(e.epoca) : ''}`, `
          ${criarGraficoPontos(jogos)}
          <p class="melhor-jogo"><b>Melhor jogo</b>
            <span>${melhorJogo(jogos).pontos} pts · ${escaparHTML(melhorJogo(jogos).adversario)} · ${fmtDataJogo(melhorJogo(jogos).data)}</span></p>
          <div class="jp-tabela">${criarTabelaJogos(jogos, true)}</div>`)
      : cartao('Jogos', semDados);

    caixa.querySelectorAll('[data-ir]').forEach((b) =>
      b.addEventListener('click', () => { mudarAbaJogador(b.dataset.ir); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  }

  if (!numero) naoEncontrado();
  else mostrar();
})();
