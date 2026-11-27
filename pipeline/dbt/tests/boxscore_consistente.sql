-- Verifica se cada linha do boxscore é coerente:
--   pontos = 2*L2 + 3*L3 + LL, ressaltos = ofensivos + defensivos,
--   convertidos <= tentados.
-- É um aviso (warn) e não um erro: se a FPB publicar uma ficha com um erro,
-- os dados entram na mesma e o aviso aparece no log do workflow.
{{ config(severity = 'warn') }}

select
    jogador_jogo_id,
    nome,
    pontos,
    2 * l2_convertidos + 3 * l3_convertidos + ll_convertidos as pontos_calculados,
    ressaltos,
    ressaltos_ofensivos + ressaltos_defensivos as ressaltos_calculados
from {{ ref('stg_fpb__boxscores') }}
where pontos <> 2 * l2_convertidos + 3 * l3_convertidos + ll_convertidos
   or ressaltos <> ressaltos_ofensivos + ressaltos_defensivos
   or l2_convertidos > l2_tentados
   or l3_convertidos > l3_tentados
   or ll_convertidos > ll_tentados
