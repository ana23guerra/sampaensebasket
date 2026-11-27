with origem as (
    select
        *,
        -- Chave do jogador: o ID da FPB (/atletas/<id>). Alguns jogadores
        -- (normalmente estrangeiros recém-inscritos) aparecem sem link de perfil;
        -- nesse caso usa-se nome + equipa.
        coalesce(
            nullif(trim(atleta_id), ''),
            'sem-id:' || lower(trim(nome)) || '@' || lower(trim(equipa))
        ) as jogador_id
    from {{ source('fpb', 'boxscores') }}
)

select
    cast(jogo_id as integer)                    as jogo_id,
    jogador_id,
    try_cast(atleta_id as integer)              as atleta_id,
    jogo_id || '-' || jogador_id                as jogador_jogo_id,
    trim(nome)                                  as nome,
    trim(equipa)                                as equipa,
    trim(equipa) ilike '%{{ var("clube") }}%'   as e_do_clube,
    cast(ordem_equipa as integer) = 1           as equipa_da_casa,
    trim(competicao)                            as competicao,
    trim(fase)                                  as fase,
    try_cast(numero as integer)                 as numero,
    lower(titular) = 'true'                     as titular,

    {{ segundos_jogados('minutos') }}           as segundos,
    cast(pontos as integer)                     as pontos,
    {{ convertidos('lancamentos_2') }}          as l2_convertidos,
    {{ tentados('lancamentos_2') }}             as l2_tentados,
    {{ convertidos('lancamentos_3') }}          as l3_convertidos,
    {{ tentados('lancamentos_3') }}             as l3_tentados,
    {{ convertidos('lances_livres') }}          as ll_convertidos,
    {{ tentados('lances_livres') }}             as ll_tentados,
    cast(ressaltos_ofensivos as integer)        as ressaltos_ofensivos,
    cast(ressaltos_defensivos as integer)       as ressaltos_defensivos,
    cast(ressaltos as integer)                  as ressaltos,
    cast(assistencias as integer)               as assistencias,
    cast(roubos as integer)                     as roubos,
    cast(perdas_de_bola as integer)             as perdas_de_bola,
    cast(desarmes as integer)                   as desarmes,
    cast(faltas_cometidas as integer)           as faltas_cometidas,
    cast(faltas_sofridas as integer)            as faltas_sofridas,
    cast(mais_menos as integer)                 as mais_menos,
    cast(valorizacao as double)                 as valorizacao
from origem
