-- Totais e médias por jogador do Sampaense, época e competição.
-- As médias só contam os jogos em que o jogador entrou em campo.
with jogos as (
    select * from {{ ref('fct_jogador_jogo') }}
    where jogou
)

select
    epoca,
    competicao,
    jogador_id,
    any_value(atleta_id)                                        as atleta_id,
    arg_max(nome, data)                                         as nome,
    count(*)                                                    as jogos,
    count(*) filter (where titular)                             as jogos_titular,
    round(sum(minutos), 1)                                      as minutos,
    sum(pontos)                                                 as pontos,
    sum(ressaltos)                                              as ressaltos,
    sum(assistencias)                                           as assistencias,
    sum(roubos)                                                 as roubos,
    sum(desarmes)                                               as desarmes,
    sum(perdas_de_bola)                                         as perdas_de_bola,
    sum(valorizacao)                                            as valorizacao,

    {{ dividir('sum(minutos)', 'count(*)') }}                   as minutos_por_jogo,
    {{ dividir('sum(pontos)', 'count(*)') }}                    as pontos_por_jogo,
    {{ dividir('sum(ressaltos)', 'count(*)') }}                 as ressaltos_por_jogo,
    {{ dividir('sum(assistencias)', 'count(*)') }}              as assistencias_por_jogo,
    {{ dividir('sum(roubos)', 'count(*)') }}                    as roubos_por_jogo,
    {{ dividir('sum(valorizacao)', 'count(*)') }}               as valorizacao_por_jogo,

    {{ dividir('100 * sum(l2_convertidos)', 'sum(l2_tentados)') }}    as l2_pct,
    {{ dividir('100 * sum(l3_convertidos)', 'sum(l3_tentados)') }}    as l3_pct,
    {{ dividir('100 * sum(ll_convertidos)', 'sum(ll_tentados)') }}    as ll_pct,
    sum(l3_convertidos)                                         as triplos,
    max(pontos)                                                 as maximo_pontos,
    max(data)                                                   as ultimo_jogo
from jogos
group by epoca, competicao, jogador_id
