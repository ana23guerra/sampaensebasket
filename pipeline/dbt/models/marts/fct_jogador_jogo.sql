-- Uma linha por jogador do Sampaense por jogo. É a tabela que cresce
-- todos os dias: cada jogo novo acrescenta ~12 linhas.
-- A camada raw guarda as duas equipas; os adversários ficam de fora aqui.
with boxscores as (
    select * from {{ ref('stg_fpb__boxscores') }}
    where e_do_clube
),

jogos as (
    select * from {{ ref('stg_fpb__jogos') }}
)

select
    b.jogador_jogo_id,
    b.jogo_id,
    j.data,
    j.epoca,
    b.competicao,
    b.fase,
    b.jogador_id,
    b.atleta_id,
    b.nome,
    b.numero,
    b.equipa,
    j.sampaense_em_casa,
    j.adversario,
    j.resultado,
    j.pontos_sampaense,
    j.pontos_adversario,
    b.titular,
    b.segundos > 0                                  as jogou,
    round(b.segundos / 60.0, 1)                     as minutos,
    b.pontos,
    b.l2_convertidos,
    b.l2_tentados,
    b.l3_convertidos,
    b.l3_tentados,
    b.ll_convertidos,
    b.ll_tentados,
    b.l2_convertidos + b.l3_convertidos             as lancamentos_convertidos,
    b.l2_tentados + b.l3_tentados                   as lancamentos_tentados,
    b.ressaltos_ofensivos,
    b.ressaltos_defensivos,
    b.ressaltos,
    b.assistencias,
    b.roubos,
    b.perdas_de_bola,
    b.desarmes,
    b.faltas_cometidas,
    b.faltas_sofridas,
    b.mais_menos,
    b.valorizacao
from boxscores as b
inner join jogos as j
    on b.jogo_id = j.jogo_id
