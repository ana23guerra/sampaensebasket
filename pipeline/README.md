# Pipeline de dados: estatísticas individuais dos jogadores

Pipeline ELT que recolhe todos os dias as estatísticas de cada jogador do
Sampaense Basket, jogo a jogo, a partir das fichas de jogo oficiais da
Federação Portuguesa de Basquetebol (FPB).

- **Fonte:** fichas de jogo da FPB (`fpb.pt/ficha-de-jogo?internalID=...`), secção BOXSCORE
- **Ferramentas:** Node.js e Python (extração), dbt + DuckDB (transformação), GitHub Actions (orquestração)
- **Saída:** ficheiros JSON em `pipeline/data/marts/`, prontos para o site

## Visão geral

```mermaid
flowchart LR
    subgraph FPB["fpb.pt"]
        A["Página da equipa<br/>/equipa/equipa_63077"]
        B["Fichas de jogo<br/>/ficha-de-jogo?internalID=..."]
    end

    subgraph Extract["1 · Extract"]
        C["listar_jogos.js<br/>(reutiliza api/jogos.js)"]
        D["fpb_boxscores.py"]
    end

    subgraph Raw["Camada raw (git)"]
        E["data/raw/jogos.csv"]
        F["data/raw/boxscores/&lt;id&gt;.csv"]
    end

    subgraph dbt["2 · Transform (dbt + DuckDB)"]
        G["staging<br/>stg_fpb__jogos<br/>stg_fpb__boxscores"]
        H["marts<br/>fct_jogador_jogo<br/>agg_jogador_epoca<br/>dim_jogadores"]
    end

    subgraph Export["3 · Export"]
        I["exportar.py"]
        J["data/marts/*.json"]
    end

    A --> C -- "lista de jogos (JSON)" --> D
    B --> D
    D --> E & F
    E & F --> G --> H --> I --> J
    J --> K["Site"]
```

O GitHub Actions corre estes passos todos os dias e faz commit dos ficheiros
de `pipeline/data/` quando os dados mudam.

## Camadas

| Camada | Onde | Formato | Conteúdo | Versionada no git |
|---|---|---|---|---|
| Raw | `data/raw/` | CSV (texto, tal como a FPB publica) | Jogos do clube e boxscores das **duas** equipas | Sim |
| Staging | DuckDB (views) | Tipos convertidos | Mesma granularidade da raw, valores limpos | Não (reconstruída) |
| Marts | DuckDB (tabelas) | Modelos analíticos | Só jogadores do Sampaense | Não (reconstruída) |
| Export | `data/marts/` | JSON | Cópia dos marts para o site | Sim |

### 1. Extract

**`extract/listar_jogos.js`** lê a página da equipa na FPB e devolve a lista de
jogos da época. Usa o parser de `api/jogos.js`, que já tem testes e é usado
pelo site, para não haver dois parsers da mesma página.

**`extract/fpb_boxscores.py`** recebe essa lista e, para cada jogo terminado:

1. Faz upsert do jogo em `data/raw/jogos.csv` (os jogos de épocas anteriores mantêm-se).
2. Descarrega a ficha de jogo e lê o boxscore: uma linha por jogador, com o ID
   da FPB (`/atletas/<id>`), o número, se foi titular e as 16 estatísticas.
3. Escreve `data/raw/boxscores/<internalID>.csv`, **só se o conteúdo mudou**,
   para que o git registe apenas alterações reais.

Regras de recolha:

- Um jogo é recolhido se ainda não tiver ficheiro, ou se tiver sido há 7 dias
  ou menos (a FPB corrige muitas vezes as fichas nos dias a seguir ao jogo).
- Uma ficha sem boxscore (estatísticas ainda não publicadas) é ignorada e
  volta a ser tentada na execução seguinte.
- Há 1 segundo de pausa entre pedidos, para não sobrecarregar o site da FPB.
- Se um jogo falhar, os restantes são guardados na mesma e o workflow fica a
  vermelho no fim (o GitHub envia um email).

A camada raw guarda os valores **como texto**, exatamente como aparecem na
ficha (`"7/11"`, `"31:60"`). Toda a conversão é feita no dbt, o que permite
corrigir uma regra de limpeza e reprocessar o histórico sem voltar a
descarregar nada.

### 2. Transform (dbt + DuckDB)

Explicação mais detalhada (porquê estas ferramentas, macros, testes, como
acrescentar um modelo): [docs/arquitetura-dbt-duckdb.md](../docs/arquitetura-dbt-duckdb.md).

O dbt lê os CSV diretamente com `read_csv` do DuckDB (definido em
`models/staging/_sources.yml`), por isso não há passo de carregamento separado.
A base de dados `sampaense.duckdb` é criada do zero em cada execução, em
poucos segundos, e não é guardada.

**Staging** (views): conversão de tipos e regras de limpeza.

| Modelo | Granularidade | O que faz |
|---|---|---|
| `stg_fpb__jogos` | 1 linha por jogo | Datas, época (`2026/27`), pontos do Sampaense e do adversário, resultado `V`/`D` |
| `stg_fpb__boxscores` | 1 linha por jogador por jogo | `"7/11"` → convertidos e tentados, `"MM:SS"` → segundos, chave do jogador, flag `e_do_clube` |

As conversões repetidas estão em macros (`macros/fpb.sql`): `convertidos`,
`tentados`, `segundos_jogados`, `epoca` e `dividir` (divisão que devolve `null`
quando o denominador é 0).

**Marts** (tabelas): só jogadores do Sampaense.

| Modelo | Granularidade | Conteúdo |
|---|---|---|
| `fct_jogador_jogo` | 1 linha por jogador por jogo | Estatísticas do jogo, adversário, resultado, minutos, se foi titular |
| `agg_jogador_epoca` | 1 linha por jogador, época e competição | Totais, médias por jogo, percentagens de lançamento, máximo de pontos |
| `dim_jogadores` | 1 linha por jogador | Nome e número mais recentes, link para o perfil na FPB, primeiro e último jogo |

```mermaid
erDiagram
    dim_jogadores ||--o{ fct_jogador_jogo : "jogador_id"
    dim_jogadores ||--o{ agg_jogador_epoca : "jogador_id"
    fct_jogador_jogo }o--|| stg_fpb__jogos : "jogo_id"
```

### 3. Export

**`exportar.py`** copia os três marts para `data/marts/*.json`. As linhas são
ordenadas de forma fixa para que um commit só mostre diferenças quando os dados
mudam de facto.

## Orquestração (GitHub Actions)

**`.github/workflows/pipeline-dados.yml`** corre todos os dias às 05:30 UTC
(também pode ser lançado à mão: Actions → *Pipeline de dados* → *Run workflow*).

```mermaid
flowchart TD
    A["Install dependencies<br/>(Python 3.12, Node 24)"] --> B["Extract: lista de jogos"]
    B --> C["Extract: boxscores<br/>(continue-on-error)"]
    C --> D["dbt build<br/>modelos + testes"]
    D -- "teste falhou" --> X["Para: nada é publicado"]
    D --> E["Export JSON"]
    E --> F{"Dados mudaram?"}
    F -- sim --> G["Commit + push"]
    F -- não --> H["Termina"]
    G & H --> I{"Algum jogo falhou<br/>na extração?"}
    I -- sim --> J["Workflow a vermelho"]
```

Se um teste do dbt falhar, o workflow para antes do commit, e por isso dados
inválidos nunca chegam à `main`.

**`.github/workflows/ci.yml`**, a cada push e pull request, também testa o
parser contra uma ficha guardada (`test/fixtures/fpb-ficha-jogo.html`) e corre
o `dbt build` sobre os dados já versionados.

## Qualidade de dados

São 19 testes dbt, corridos em todas as execuções:

| Tipo | Testes |
|---|---|
| Chaves | `unique` + `not_null` em `jogo_id`, `jogador_jogo_id` e `jogador_id` |
| Integridade | Cada boxscore pertence a um jogo existente (`relationships`) |
| Domínio | `resultado` ∈ {V, D}; minutos entre 0 e 60 (teste genérico `entre`) |
| Coerência do boxscore *(aviso)* | pontos = 2·L2 + 3·L3 + LL; ressaltos = ofensivos + defensivos; convertidos ≤ tentados |
| Parser *(aviso)* | Cada equipa tem exatamente 5 titulares por jogo |
| Identificação *(aviso)* | Jogadores do Sampaense sem ID da FPB |

Os testes marcados como *aviso* não bloqueiam a pipeline: se a FPB publicar
uma ficha com um erro, os dados entram na mesma e o aviso fica no log.

## Decisões de desenho

- **Raw guardada no git, DuckDB reconstruído.** A página da equipa só mostra a
  época atual, por isso os CSV são a única cópia do histórico. São cerca de
  3,5 KB por jogo (≈100 KB por época). O DuckDB reconstrói-se em segundos e
  não precisa de ser guardado.
- **Um ficheiro por jogo.** Uma correção da FPB reescreve só esse ficheiro e o
  diff no git mostra exatamente o que mudou.
- **Raw com as duas equipas, marts só com o Sampaense.** A raw é uma cópia fiel
  da ficha; se um dia forem precisas estatísticas dos adversários, já existem.
- **Chave do jogador.** É o ID da FPB (`/atletas/<id>`), estável entre jogos e
  épocas. Alguns jogadores aparecem sem link de perfil; nesse caso a chave é
  `sem-id:nome@equipa`.
- **Minutos inválidos.** A FPB publica às vezes valores como `31:60`; a
  conversão `m × 60 + s` trata-os como 32:00.
- **FPB em vez de SofaScore.** O SofaScore usa os mesmos dados da FPB, mas
  bloqueia pedidos que não venham de um browser (HTTP 403) e os termos de
  utilização não permitem scraping.

## Estrutura de pastas

```
pipeline/
├── extract/
│   ├── listar_jogos.js         lista os jogos da época (página da equipa)
│   └── fpb_boxscores.py        boxscores → data/raw
├── data/
│   ├── raw/
│   │   ├── jogos.csv
│   │   └── boxscores/<id>.csv
│   └── marts/                  JSON exportados (usados pelo site)
├── dbt/
│   ├── dbt_project.yml
│   ├── profiles.yml            DuckDB local (sampaense.duckdb)
│   ├── macros/fpb.sql
│   ├── models/
│   │   ├── staging/            fontes, stg_fpb__jogos, stg_fpb__boxscores
│   │   └── marts/              fct_jogador_jogo, agg_jogador_epoca, dim_jogadores
│   └── tests/                  testes de coerência e teste genérico "entre"
├── exportar.py                 marts → data/marts/*.json
└── requirements.txt
```

## Correr localmente

Na raiz do projeto, em PowerShell:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r pipeline/requirements.txt
pip install -U mashumaro          # só necessário em Python 3.15

# extração (opcional: os dados já estão no repositório)
node pipeline/extract/listar_jogos.js > jogos.json
python pipeline/extract/fpb_boxscores.py --jogos jogos.json

# transformação e testes
cd pipeline/dbt
dbt build --profiles-dir .
cd ../..

# exportação
python pipeline/exportar.py
```

Para testar só o parser numa ficha guardada:

```powershell
python pipeline/extract/fpb_boxscores.py --ficha test/fixtures/fpb-ficha-jogo.html
```

## Limitações conhecidas

- A lista de jogos vem da página da equipa na FPB, que só mostra a época atual.
  Jogos de épocas anteriores só existem se já tiverem sido recolhidos.
- Jogos sem boxscore publicado (por exemplo o 415311, de 26/09/2026, contra o
  Olivais) são pedidos de novo todos os dias, à espera de estatísticas.
- Se a FPB mudar o HTML da ficha de jogo, o parser falha com uma mensagem
  explícita e o teste do CI apanha o problema.
