"""Exporta os marts do DuckDB para data/marts em JSON, para o site usar.

Corre depois de `dbt build`. As linhas são ordenadas para que o git só
mostre diferenças quando os dados mudam.

Uso: python pipeline/exportar.py [caminho/para/sampaense.duckdb]
"""

import sys
from pathlib import Path

import duckdb

PIPELINE = Path(__file__).resolve().parent
BASE_DE_DADOS = Path(sys.argv[1]) if len(sys.argv) > 1 else PIPELINE / "dbt" / "sampaense.duckdb"
DESTINO = PIPELINE / "data" / "marts"

MARTS = {
    "fct_jogador_jogo": "data, jogo_id, numero, jogador_id",
    "agg_jogador_epoca": "epoca, competicao, pontos_por_jogo desc, jogador_id",
    "dim_jogadores": "jogador_id",
}

DESTINO.mkdir(parents=True, exist_ok=True)
with duckdb.connect(str(BASE_DE_DADOS), read_only=True) as con:
    for tabela, ordem in MARTS.items():
        consulta = f"select * from {tabela} order by {ordem}"
        ficheiro = (DESTINO / f"{tabela}.json").as_posix()
        con.execute(f"copy ({consulta}) to '{ficheiro}' (format json, array true)")
        linhas = con.execute(f"select count(*) from {tabela}").fetchone()[0]
        print(f"{tabela}: {linhas} linhas")
