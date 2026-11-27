"""Mostra as estatísticas de um jogador: médias da época e jogo a jogo.

Lê os JSON exportados (data/marts), por isso não precisa de correr o dbt antes.

Uso:
  python pipeline/jogador.py                  lista os jogadores
  python pipeline/jogador.py barbosa          procura pelo nome (basta parte dele)
"""

import sys
from pathlib import Path

import duckdb

MARTS = (Path(__file__).resolve().parent / "data" / "marts").as_posix()

con = duckdb.connect()
con.execute(f"create view jogos as select * from read_json_auto('{MARTS}/fct_jogador_jogo.json')")
con.execute(f"create view epocas as select * from read_json_auto('{MARTS}/agg_jogador_epoca.json')")

if len(sys.argv) < 2:
    con.sql("""
        select nome, epoca, jogos, pontos_por_jogo as pts, ressaltos_por_jogo as res,
               assistencias_por_jogo as ast, valorizacao_por_jogo as val
        from epocas order by epoca desc, pontos_por_jogo desc
    """).show(max_width=10000)
    print("Para ver um jogador: python pipeline/jogador.py <nome>")
    sys.exit(0)

procura = f"%{' '.join(sys.argv[1:])}%"
nomes = [n for (n,) in con.execute("select distinct nome from jogos where nome ilike ? order by nome", [procura]).fetchall()]

if not nomes:
    sys.exit(f"Nenhum jogador encontrado com '{' '.join(sys.argv[1:])}'.")
if len(nomes) > 1:
    sys.exit("Mais do que um jogador encontrado, escreve mais do nome:\n  " + "\n  ".join(nomes))

nome = nomes[0]
print(f"\n{nome}\n")

con.sql("""
    select epoca, competicao, jogos, jogos_titular as titular, minutos_por_jogo as min,
           pontos_por_jogo as pts, ressaltos_por_jogo as res, assistencias_por_jogo as ast,
           roubos_por_jogo as rb, l2_pct, l3_pct, ll_pct, valorizacao_por_jogo as val,
           maximo_pontos as max_pts
    from epocas where nome = ? order by epoca
""", params=[nome]).show(max_width=10000)

con.sql("""
    select data, adversario, resultado as r,
           pontos_sampaense || '-' || pontos_adversario as marcador,
           case when titular then 'sim' else '' end as titular,
           minutos as min, pontos as pts,
           l2_convertidos || '/' || l2_tentados as l2,
           l3_convertidos || '/' || l3_tentados as l3,
           ll_convertidos || '/' || ll_tentados as ll,
           ressaltos as res, assistencias as ast, roubos as rb, perdas_de_bola as tov,
           mais_menos as "+/-", valorizacao as val
    from jogos where nome = ? order by data
""", params=[nome]).show(max_width=10000)
