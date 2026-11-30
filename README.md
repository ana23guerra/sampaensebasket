# Sampaense Basket — site do clube

Site oficial do Sampaense Basket (Proliga), publicado em
**https://www.sampaensebasketclub.pt**.

É um site estático (HTML, CSS e JavaScript) alojado na
Vercel, com algumas funções serverless em `api/` que vão buscar dados e estatísticas dos jogadores em
tempo real à FPB e a sites de notícias.

## O que o site faz

| Página | O que mostra | De onde vêm os dados |
|---|---|---|
| Início | Apresentação do clube e próximo jogo | `js/dados.js` + `/api/jogos` |
| Jogos | Calendário e resultados da época | `/api/jogos`, que lê a página da equipa na FPB |
| MVP do jogo | Votação no melhor jogador do último jogo | `/api/mvp` (Redis) |
| Plantel | Jogadores, ficha individual e médias por jogo | `plantel.json` + `pipeline/data/marts/agg_jogador_epoca.json` |
| História | Títulos, marcos e figuras do clube | `js/dados.js` |
| Formação | Escalões de formação | `js/dados.js` |
| Galeria / Arquivo | Fotos atuais e históricas do clube | `assets/galeria`, `assets/arquivo` |
| Notícias | Notícias recentes sobre o clube | `/api/noticias` (Google News RSS) |
| Sócio | Formulário de pré-inscrição de sócio | Web3Forms (envio por email) |
| Parceiros / Contactos | Patrocinadores e contactos do clube | `js/dados.js` |

O site está em português e tem um botão para mudar para inglês.

### Jogos
`api/jogos.js` lê a página da equipa na FPB
(`fpb.pt/equipa/equipa_63077`) e devolve o calendário completo, com os
resultados assim que os jogos terminam. A resposta fica em cache na Vercel
durante 15 minutos.

### Notícias
`api/noticias.js` pesquisa no `Google News RSS` notícias sobre o Sampaense em
várias fontes (Diário de Coimbra, Rádio Boa Nova, FPB, Diário As Beiras,
A Bola, Record e Correio da Beira Serra). O site mostra só o título, a data,
a fonte, um resumo e a ligação para o artigo original. A resposta fica em
cache durante 1 hora.

### MVP do jogo
Depois de cada jogo, a votação fica aberta durante 72 horas. Cada pessoa
tem direito a um voto por jogo: o servidor guarda um hash do IP e do browser,
e nunca o IP em si. Os votos ficam numa base de dados Redis ligada ao
projeto na Vercel.

### Estatísticas dos jogadores
As estatísticas vêm das fichas de jogo oficiais da FPB, recolhidas e
transformadas pela pipeline de dados em `pipeline/` (Python + dbt + DuckDB).
Um GitHub Action (`.github/workflows/pipeline-dados.yml`) corre-a todos os
dias às 05:30 UTC e faz commit dos resultados em `pipeline/data/marts/`
quando os números mudam. Cada push para `main` faz a Vercel publicar o site
de novo.

O site usa dois desses ficheiros, ligados a cada jogador pelo `fpbId` do
`plantel.json`:

- `agg_jogador_epoca.json`: médias da época, nos cartões e na ficha
- `fct_jogador_jogo.json`: jogo a jogo, na ficha (gráfico de pontos, melhor
  jogo e últimos 5 jogos). Só é pedido quando se abre a primeira ficha.

Para forçar uma atualização: separador **Actions** → *Pipeline de dados* →
**Run workflow**. Arquitetura, modelos e testes: [pipeline/README.md](pipeline/README.md).

## Estrutura do projeto

```
├── index.html               estrutura da página
├── css/estilo.css           todo o visual
├── js/
│   ├── dados.js             conteúdo editável (clube, formação, parceiros…)
│   ├── site.js              constrói as secções a partir dos dados
│   ├── mvp.js               cartão e votação do MVP
│   ├── i18n.js              tradução PT/EN
│   └── paginas.js           navegação entre páginas
├── api/                     funções serverless da Vercel
│   ├── jogos.js             calendário e resultados (FPB)
│   ├── noticias.js          notícias (Google News RSS)
│   └── mvp.js               votação MVP (Redis)
├── plantel.json             jogadores (um por linha)
├── pipeline/                estatísticas dos jogadores (extração, dbt, JSON para o site)
├── assets/                  logo, fotos dos jogadores, galeria, arquivo, parceiros
├── .github/                 workflows (CI e pipeline de dados) e Dependabot
└── *.php                    versão antiga das APIs, para alojamento PHP/Apache
```

Os ficheiros `.php` (`jogos.php`, `noticias.php`, `mvp.php`, `socios.php`)
fazem o mesmo que as funções de `api/`, mas para um alojamento tradicional
com PHP. O site na Vercel não os usa.

## Como atualizar o conteúdo

Quase todo o conteúdo fixo está em **`js/dados.js`**:

- `clube`: nome, morada, contactos, redes sociais e chave do Web3Forms
- `historia`, `formacao`, `galeria`, `arquivo`, `parceiros`, `socio`:
  textos e imagens das respetivas secções
- `jogos`, `noticias`: dados de reserva, mostrados enquanto as APIs não
  respondem ou se falharem

O plantel está em **`plantel.json`**, um jogador por linha (`numero`,
`nome`, `fpbId`, `posicao`, `foto`, `nacionalidade`, `altura`…). A
explicação de cada campo está no `js/dados.js`, onde o plantel estava antes.
O `fpbId` é o número em `fpb.pt/atletas/<id>` e liga o jogador às
estatísticas; um jogador novo sem `fpbId` aparece sem médias. O `mvp.php`
só aceita votos em números que existam neste ficheiro.

Fotos de jogadores vão para `assets/jogadores/`. Enquanto um jogador não
tiver `foto`, o cartão mostra um avatar com as iniciais.

Os jogos, as notícias e as estatísticas são atualizados automaticamente e
não precisam de ser editados à mão.

## Configuração

**Vercel** (variáveis de ambiente do projeto):

- `REDIS_URL`: criada automaticamente quando a base de dados Redis é ligada
  ao projeto. É necessária para a votação MVP.

O GitHub não precisa de segredos: a pipeline lê páginas públicas da FPB.

## Desenvolvimento local

Para ver o site com as funções de `api/` a funcionar:

```bash
npm install
npx vercel dev
```

Abrir o `index.html` diretamente também funciona, mas sem jogos, notícias,
MVP nem estatísticas.

Para correr a pipeline das estatísticas localmente, ver
[pipeline/README.md](pipeline/README.md#correr-localmente).

## Testes e CI

- `npm test` testa o parser da FPB (`api/jogos.js`) com uma cópia guardada da
  página em `test/fixtures/fpb-equipa.html`. Se a FPB mudar o HTML, atualizar a
  cópia (comando no topo de `test/jogos.test.js`) e corrigir o parser.
- O parser das fichas de jogo é testado com `test/fixtures/fpb-ficha-jogo.html`
  e o `dbt build` corre os modelos e os testes de qualidade de dados sobre os
  dados guardados. A pipeline diária corre os mesmos testes antes de cada
  commit, por isso dados estragados nunca chegam ao `main` nem ao site.
- O workflow `CI` (`.github/workflows/ci.yml`) corre tudo isto em cada push e pull request.
- O Dependabot propõe atualizações das dependências uma vez por mês.

### Início de cada época

1. Atualizar o `plantel.json` (jogadores novos com o respetivo `fpbId`).
2. Confirmar no separador Actions que o workflow "Pipeline de dados" está
   ativo: o GitHub desativa workflows agendados após 60 dias sem atividade no
   repositório, o que pode acontecer no defeso. Para reativar:
   `gh workflow enable pipeline-dados.yml`

O que mudou na automação e porquê: [docs/ci-cd-changes.md](docs/ci-cd-changes.md).
