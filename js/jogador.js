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

  const bloco = (titulo, conteudo) => `<div class="jogador-bloco"><h2>${titulo}</h2>${conteudo}</div>`;
  const grelha = (pares) => `
    <div class="jogador-dados">${pares.map(([rotulo, valor]) => `
      <div><b>${rotulo}</b>${valor !== undefined && valor !== null && valor !== ''
        ? `<span>${valor}</span>` : DADO_VAZIO}</div>`).join('')}
    </div>`;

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

  async function mostrar() {
    const plantel = await DADOS.plantelPronto;
    const i = plantel.findIndex((j) => String(j.numero) === numero);
    if (i < 0) return naoEncontrado();
    const j = plantel[i];

    document.title = `${j.nome} · Sampaense Basket Club`;

    const cabeca = `
      <div class="jogador-cabeca">
        ${criarAvatarJogador(j, 'avatar-grande')}
        <div>
          <div class="jogador-numero">${escaparHTML(j.numero)}</div>
          <h1>${escaparHTML(j.nome)}${j.capitao ? ' (Capitão)' : ''}</h1>
          <p class="jogador-posicao">${escaparHTML(j.posicao || '')}</p>
          ${j.fpbId ? `<a class="jogador-fpb" href="https://www.fpb.pt/atletas/${encodeURIComponent(j.fpbId)}"
              target="_blank" rel="noopener">Perfil na FPB ↗</a>` : ''}
        </div>
      </div>`;

    const ficha = grelha([
      ['Nacionalidade', j.nacionalidade && escaparHTML(j.nacionalidade)],
      ['Naturalidade', j.origem && escaparHTML(j.origem)],
      ['Último clube', j.ultimoClube && escaparHTML(j.ultimoClube)],
      ['Altura', j.altura && escaparHTML(j.altura)]
    ]);

    // primeiro o que já se sabe; as estatísticas chegam a seguir
    caixa.innerHTML = cabeca + ficha + '<div id="jogador-epoca"></div>' + navegacao(plantel, i);

    const [medias, jogosMapa] = await Promise.all([carregarMedias(), carregarJogosJogador()]);
    const e = j.fpbId ? medias[j.fpbId] : null;
    const jogos = (j.fpbId && jogosMapa[j.fpbId]) || [];
    const epoca = $('jogador-epoca');

    if (!e) {
      epoca.innerHTML = '<p class="jogador-estado">Ainda sem estatísticas nesta época.</p>';
      return;
    }

    let html = `<p class="jogador-epoca-titulo">Época ${escaparHTML(e.epoca)} · ${escaparHTML(e.competicao)}</p>`;

    html += bloco('Médias por jogo', grelha([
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
    ]));

    html += bloco('Totais da época', grelha([
      ['Jogos como titular', e.jogos_titular],
      ['Pontos', e.pontos],
      ['Ressaltos', e.ressaltos],
      ['Assistências', e.assistencias],
      ['Triplos', e.triplos],
      ['Máximo de pontos', e.maximo_pontos]
    ]));

    if (jogos.length) {
      const melhor = melhorJogo(jogos);
      html += bloco('Pontos por jogo', `
        ${criarGraficoPontos(jogos)}
        <p class="melhor-jogo"><b>Melhor jogo</b>
          <span>${melhor.pontos} pts · ${escaparHTML(melhor.adversario)} · ${fmtDataJogo(melhor.data)}</span></p>`);
      html += bloco('Todos os jogos', criarTabelaJogos(jogos, true));
    }

    epoca.innerHTML = html;
  }

  if (!numero) naoEncontrado();
  else mostrar();
})();
