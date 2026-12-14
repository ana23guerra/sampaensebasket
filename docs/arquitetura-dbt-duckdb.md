# Arquitetura dbt + DuckDB

Este documento explica como as estatísticas dos jogadores do Sampaense são
transformadas com **dbt** sobre **DuckDB**: que peças existem, como se ligam,
porque foram escolhidas e como se trabalha com elas.

A extração (como os dados saem da FPB) e a orquestração (o GitHub Action
diário) estão descritas em [`pipeline/README.md`](../pipeline/README.md). 
Aqui o foco é o que acontece entre os CSV da camada raw e os JSON que o site lê.

## Em resumo

- Os boxscores da FPB ficam guardados no git como **CSV de texto**, um ficheiro por jogo.
- O **DuckDB** lê esses CSV diretamente, sem passo de carregamento, e corre
  num ficheiro local que é **apagado e reconstruído** em cada execução.
- O **dbt** organiza o SQL em duas camadas (**staging** e **marts**), corre
  **19 testes** de qualidade de dados e só deixa passar dados válidos.
- No fim, um script Python exporta os marts para **JSON**, que o site lê
  como ficheiros estáticos.

```mermaid
flowchart LR
    subgraph Raw["data/raw (git)"]
        A["jogos.csv"]
        B["boxscores/&lt;id&gt;.csv"]
    end

    subgraph DuckDB["sampaense.duckdb (temporário)"]
        subgraph Staging["staging · views"]
            C["stg_fpb__jogos"]
            D["stg_fpb__boxscores"]
        end
        subgraph Marts["marts · tabelas"]
            E["fct_jogador_jogo"]
            F["agg_jogador_epoca"]
            G["dim_jogadores"]
        end
    end

    subgraph Saida["data/marts (git)"]
        H["*.json"]
    end

    A -- "read_csv" --> C
    B -- "read_csv" --> D
    C & D --> E --> F & G
    E & F & G -- "exportar.py" --> H --> I["Site"]
```

## Porquê DuckDB e dbt

**DuckDB** é uma base de dados analítica que corre dentro do processo (como o
SQLite, mas orientada a colunas e a consultas analíticas). Para este projeto:

- **Não há servidor.** A base de dados é um ficheiro; não há nada para
  alojar, pagar ou manter, e o GitHub Actions corre-o sem configuração.
- **Lê CSV e JSON diretamente** com `read_csv` e `read_json`. Os ficheiros
  raw são a fonte de verdade e não é preciso um passo de carregamento.
- **É rápido para o volume que temos.** Cada jogo tem cerca de 23 linhas de
  boxscore (as duas equipas), umas 600 numa época; a reconstrução completa
  demora poucos segundos.

**dbt** é uma ferramenta que organiza transformações SQL como um projeto de
software:

- **Cada modelo é um `select`** num ficheiro `.sql`. O dbt descobre as
  dependências pelas chamadas a `ref()` e `source()` e corre tudo pela ordem certa.
- **Testes declarados ao lado dos modelos** (chaves únicas, valores aceites,
  integridade referencial) e testes próprios em SQL.
- **Macros** (Jinja) evitam repetir as mesmas conversões em vários modelos.
- **Documentação gerada** a partir das descrições nos ficheiros `.yml`.

A combinação dá uma pipeline que se comporta como um data warehouse
(camadas, testes, linhagem), mas sem infraestrutura: tudo cabe num
repositório e corre num runner gratuito do GitHub.

## Como o DuckDB é usado

### Ligação (`pipeline/dbt/profiles.yml`)

```yaml
sampaense:
  target: dev
  outputs:
    dev:
      type: duckdb
      path: "{{ env_var('DBT_DUCKDB_PATH', 'sampaense.duckdb') }}"
      threads: 4
```

- O adaptador é o [`dbt-duckdb`](https://github.com/duckdb/dbt-duckdb).
- A base de dados é o ficheiro `pipeline/dbt/sampaense.duckdb`. O caminho
  pode ser mudado com a variável de ambiente `DBT_DUCKDB_PATH`.
- O `profiles.yml` está no repositório (não tem segredos) e por isso o dbt
  corre-se sempre com `--profiles-dir .`.

### Base de dados descartável

O ficheiro `.duckdb` está no `.gitignore` e **não é guardado em lado
nenhum**. Cada `dbt build` reconstrói as views e tabelas a partir dos CSV.
Isto tem três consequências:

1. **A fonte de verdade são os CSV raw**, não a base de dados. Se uma regra
   de limpeza mudar, basta correr o dbt de novo e todo o histórico é
   reprocessado, sem voltar a descarregar nada da FPB.
2. **Não há migrações nem estado** para gerir entre execuções.
3. **Não há modelos incrementais.** Com este volume, reconstruir tudo é
   mais simples e igualmente rápido. Se um dia houver muitas épocas, os
   marts podem passar a `incremental` sem mudar o resto.

### Leitura direta dos CSV (`models/staging/_sources.yml`)

As fontes **não são tabelas carregadas**: são chamadas ao `read_csv` do DuckDB,
declaradas como `external_location`:

```yaml
sources:
  - name: fpb
    tables:
      - name: jogos
        meta:
          external_location: "read_csv('../data/raw/jogos.csv', header = true, all_varchar = true)"
      - name: boxscores
        meta:
          external_location: "read_csv('../data/raw/boxscores/*.csv', header = true, all_varchar = true, union_by_name = true)"
```

- `{{ source('fpb', 'boxscores') }}` num modelo é substituído por essa
  chamada. O glob `*.csv` junta todos os jogos numa só tabela.
- `all_varchar = true` lê **tudo como texto**. A camada raw guarda os
  valores exatamente como aparecem na ficha (`"7/11"`, `"31:60"`), e todas
  as conversões de tipo ficam no SQL, à vista e testadas.
- `union_by_name = true` alinha as colunas pelo nome, para o caso de um
  ficheiro antigo ter as colunas noutra ordem.
- Os caminhos são relativos a `pipeline/dbt`, de onde o dbt corre.

## O projeto dbt

```
pipeline/dbt/
├── dbt_project.yml          configuração: materializações por pasta, variáveis
├── profiles.yml             ligação ao DuckDB
├── macros/
│   └── fpb.sql              conversões reutilizáveis
├── models/
│   ├── staging/
│   │   ├── _sources.yml     fontes (read_csv dos CSV raw)
│   │   ├── _staging.yml     descrições e testes do staging
│   │   ├── stg_fpb__jogos.sql
│   │   └── stg_fpb__boxscores.sql
│   └── marts/
│       ├── _marts.yml       descrições e testes dos marts
│       ├── fct_jogador_jogo.sql
│       ├── agg_jogador_epoca.sql
│       └── dim_jogadores.sql
└── tests/
    ├── boxscore_consistente.sql
    ├── cinco_titulares_por_equipa.sql
    └── generic/entre.sql    teste genérico reutilizável
```

### Configuração (`dbt_project.yml`)

```yaml
vars:
  clube: "Sampaense"

models:
  sampaense:
    staging:
      +materialized: view
    marts:
      +materialized: table
```

- **Staging como views**: são passos intermédios, não são lidos por mais
  ninguém, e uma view não ocupa espaço.
- **Marts como tabelas**: são o produto final; são exportados e consultados.
- **Variável `clube`**: o nome da equipa na FPB muda com o patrocinador
  (`"Sampaense INSPECENTRO"`, …). O staging identifica o clube com
  `equipa ilike '%Sampaense%'`, por isso uma mudança de patrocinador não
  parte nada. Para outro clube, bastaria mudar esta variável.

### Convenções de nomes

| Prefixo | Camada | Significado |
|---|---|---|
| `stg_<fonte>__<entidade>` | staging | Uma fonte limpa, mesma granularidade da raw |
| `fct_` | marts | Factos: eventos (um jogador num jogo) |
| `agg_` | marts | Agregados: totais e médias |
| `dim_` | marts | Dimensões: entidades (jogadores) |

## Modelos

```mermaid
flowchart LR
    S1[("source<br/>fpb.jogos")] --> M1["stg_fpb__jogos"]
    S2[("source<br/>fpb.boxscores")] --> M2["stg_fpb__boxscores"]
    M1 --> F["fct_jogador_jogo"]
    M2 --> F
    F --> A["agg_jogador_epoca"]
    F --> D["dim_jogadores"]
```

### Staging

**`stg_fpb__jogos`**: 1 linha por jogo do clube.

- Converte tipos (`jogo_id` → inteiro, `data` → data).
- Calcula a **época** (`2026/27`) a partir da data, com a macro `epoca`.
- Passa o resultado para o ponto de vista do Sampaense:
  `pontos_sampaense`, `pontos_adversario` e `resultado` (`V`/`D`),
  independentemente de o jogo ter sido em casa ou fora.

**`stg_fpb__boxscores`**: 1 linha por jogador por jogo, **das duas equipas**.

- Converte `"7/11"` em `l2_convertidos = 7` e `l2_tentados = 11` (o mesmo
  para triplos e lances livres) e `"MM:SS"` em segundos.
- Cria a **chave do jogador** `jogador_id`: o ID da FPB (`/atletas/<id>`),
  estável entre jogos e épocas. Quando a ficha não tem link para o perfil
  (acontece com jogadores recém-inscritos), usa `sem-id:nome@equipa`.
- Marca `e_do_clube` com a variável `clube`.

### Marts

Os marts só têm jogadores do Sampaense. A camada raw e o staging guardam
também os adversários, para o caso de um dia serem precisos.

**`fct_jogador_jogo`**: 1 linha por jogador do Sampaense por jogo (92 linhas
a 21/11/2026). É a tabela central: junta o boxscore com o jogo (data, época,
adversário, resultado) e acrescenta `jogou` (entrou em campo) e `minutos`.

**`agg_jogador_epoca`**: 1 linha por jogador, época e competição.
Totais, médias por jogo, percentagens de lançamento, triplos e máximo de
pontos. As médias **só contam jogos em que o jogador entrou em campo**.
As percentagens usam a macro `dividir`, que devolve `null` (e não erro nem
0 %) quando o jogador não tentou nenhum lançamento desse tipo.

**`dim_jogadores`**: 1 linha por jogador. Nome e número do **jogo mais
recente** (com `arg_max`), link para o perfil na FPB, primeiro e último jogo.

## Macros (`macros/fpb.sql`)

| Macro | Entrada → saída | Porquê |
|---|---|---|
| `convertidos(col)` / `tentados(col)` | `"7/11"` → `7` / `11` | Repetido para 2 pontos, 3 pontos e lances livres |
| `segundos_jogados(col)` | `"31:60"` → `1920` | A FPB publica às vezes segundos = 60; `m × 60 + s` trata-os como 32:00 |
| `epoca(data)` | `2026-11-21` → `'2026/27'` | A época vai de agosto a julho |
| `dividir(n, d, casas=1)` | `n / d` arredondado, `null` se `d = 0` | Evita divisões por zero em todas as médias e percentagens |

## Testes de qualidade de dados

`dbt build` corre os modelos **e** os testes pela ordem das dependências: se
um teste de um modelo falhar, os modelos que dependem dele não são
construídos. São 19 testes.

| Tipo | Onde | O que garante |
|---|---|---|
| `unique` + `not_null` | chaves de todos os modelos | Não há linhas duplicadas nem chaves vazias |
| `not_null` | `data`, `epoca`, `jogador_id`, `segundos` | Campos obrigatórios preenchidos |
| `accepted_values` | `resultado` | Só `V` ou `D` |
| `relationships` | `stg_fpb__boxscores.jogo_id` | Cada boxscore pertence a um jogo que existe |
| `entre` (genérico, próprio) | `minutos` | Entre 0 e 60 |
| `boxscore_consistente` *(aviso)* | staging | pontos = 2·L2 + 3·L3 + LL; ressaltos = ofensivos + defensivos; convertidos ≤ tentados |
| `cinco_titulares_por_equipa` *(aviso)* | staging | Cada equipa tem 5 titulares por jogo (senão, o parser leu mal a ficha) |
| `not_null` em `atleta_id` *(aviso)* | `fct_jogador_jogo` | Jogadores do Sampaense sem ID da FPB |

Os testes com **severidade `warn`** não param a pipeline: se a própria FPB
publicar uma ficha com um erro de soma, os dados entram na mesma e o aviso
fica no log. Os restantes são **erros**: o workflow diário para antes do
commit e os dados inválidos nunca chegam ao site.

Um **teste genérico** (`tests/generic/entre.sql`) é uma macro de teste que se
aplica a qualquer coluna no `.yml`. Um **teste singular**
(`tests/*.sql`) é uma consulta que devolve as linhas com problemas: o teste
passa quando a consulta não devolve nada.

## Da base de dados para o site

`pipeline/exportar.py` abre o `.duckdb` em modo só de leitura e usa o `COPY`
do DuckDB para escrever cada mart em JSON:

```sql
copy (select * from agg_jogador_epoca order by epoca, competicao, pontos_por_jogo desc, jogador_id)
to 'pipeline/data/marts/agg_jogador_epoca.json' (format json, array true)
```

A **ordem é fixa** para que o git só mostre diferenças quando os números
mudam de facto, e não por as linhas virem noutra ordem.

O site não tem backend para isto: lê os JSON como ficheiros estáticos e liga
cada jogador do `plantel.json` às estatísticas pelo `fpbId`, que é o mesmo
`jogador_id` dos marts.

| Ficheiro | Quem o usa |
|---|---|
| `agg_jogador_epoca.json` | Médias nos cartões do plantel, na ficha e na página do jogador |
| `fct_jogador_jogo.json` | Gráfico de pontos, melhor jogo e tabela de jogos (ficha e página do jogador) |
| `dim_jogadores.json` | Referência (IDs e links da FPB); ainda não é lido pelo site |

## Trabalhar com o projeto

### Correr

Com o ambiente da pipeline instalado (ver
[`pipeline/README.md`](../pipeline/README.md#correr-localmente); usar
**Python 3.12**, porque o dbt 1.11 ainda não funciona em 3.15):

```powershell
cd pipeline/dbt
dbt build --profiles-dir .                         # modelos + testes
dbt build --profiles-dir . --select agg_jogador_epoca   # só um modelo (e os seus testes)
dbt build --profiles-dir . --select +fct_jogador_jogo   # um modelo e tudo o que está antes dele
cd ../..
python pipeline/exportar.py                         # marts -> JSON
```

### Ver a linhagem e a documentação

```powershell
cd pipeline/dbt
dbt docs generate --profiles-dir .
dbt docs serve --profiles-dir .
```

Abre um site local com cada modelo, as colunas, as descrições dos `.yml`, os
testes e o grafo de dependências.

### Consultar os dados

Depois de um `dbt build`, a base de dados pode ser consultada com Python:

```python
import duckdb
con = duckdb.connect("pipeline/dbt/sampaense.duckdb", read_only=True)
con.sql("""
    select nome, jogos, pontos_por_jogo, l3_pct
    from agg_jogador_epoca
    order by pontos_por_jogo desc
""").show()
```

Para consultas rápidas sem correr o dbt, `python pipeline/jogador.py <nome>`
lê diretamente os JSON exportados.

### Acrescentar um modelo

Exemplo: médias do Sampaense como equipa, por jogo.

1. Criar `models/marts/agg_equipa_jogo.sql` com um `select` que use
   `{{ ref('fct_jogador_jogo') }}` (nunca o nome da tabela diretamente:
   é o `ref` que diz ao dbt a ordem de execução).
2. Descrever o modelo e pôr pelo menos `unique` + `not_null` na chave em
   `models/marts/_marts.yml`.
3. Correr `dbt build --profiles-dir . --select agg_equipa_jogo`.
4. Para o site o usar, acrescentar a tabela e a ordem ao dicionário `MARTS`
   em `pipeline/exportar.py`.

## Limitações e próximos passos

- **Uma época de dados.** A página da equipa na FPB só mostra a época atual;
  as anteriores só existem se já estiverem nos CSV raw. O modelo já está
  preparado para várias épocas (`epoca` está em todas as chaves de agregação).
- **Sem incrementais.** Reconstruir tudo é o mais simples com este volume;
  passa a valer a pena mudar quando a reconstrução deixar de demorar segundos.
- **Adversários não modelados.** Estão na raw e no staging; um mart de
  adversários (ou estatísticas de equipa) seria só mais um modelo.
- **`dim_jogadores` ainda não é usado pelo site.** Poderia substituir o
  `fpbId` escrito à mão no `plantel.json`, mas os dados editoriais (foto,
  posição, nacionalidade) continuariam a ter de vir de outro lado.
