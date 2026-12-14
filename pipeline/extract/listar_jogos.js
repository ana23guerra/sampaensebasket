// Escreve em stdout (JSON) os jogos da época que aparecem na página da equipa
// na FPB. Reutiliza o parser de api/jogos.js, que já tem testes.
//
// Uso: node pipeline/extract/listar_jogos.js > jogos.json
const { PAGINA_FPB, processarJogos } = require('../../api/jogos.js');

async function main() {
  const resposta = await fetch(PAGINA_FPB, {
    headers: { 'User-Agent': 'Mozilla/5.0 Sampaense Basket Pipeline' },
    signal: AbortSignal.timeout(30000)
  });

  if (!resposta.ok) {
    throw new Error(`A FPB respondeu com HTTP ${resposta.status}`);
  }

  const jogos = processarJogos(await resposta.text());

  // A página da equipa tem sempre o calendário da época: zero jogos quer dizer
  // que a FPB mudou o HTML e o parser deixou de funcionar.
  if (jogos.length === 0) {
    throw new Error('O parser não encontrou nenhum jogo (o HTML da FPB pode ter mudado)');
  }

  const comId = jogos.map(jogo => ({
    id: new URL(jogo.url).searchParams.get('internalID'),
    ...jogo
  }));

  process.stdout.write(JSON.stringify(comId, null, 2) + '\n');
}

main().catch(erro => {
  console.error(`::error::${erro.message}`);
  process.exit(1);
});
