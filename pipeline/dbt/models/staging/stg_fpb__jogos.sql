with origem as (
    select * from {{ source('fpb', 'jogos') }}
),

convertido as (
    select
        cast(jogo_id as integer)                as jogo_id,
        cast(data as date)                      as data,
        lower(sampaense_em_casa) = 'true'       as sampaense_em_casa,
        trim(adversario)                        as adversario,
        nullif(trim(local), '')                 as local,
        cast(pontos_casa as integer)            as pontos_casa,
        cast(pontos_fora as integer)            as pontos_fora,
        url
    from origem
)

select
    *,
    {{ epoca('data') }} as epoca,
    case when sampaense_em_casa then pontos_casa else pontos_fora end as pontos_sampaense,
    case when sampaense_em_casa then pontos_fora else pontos_casa end as pontos_adversario,
    case
        when (case when sampaense_em_casa then pontos_casa - pontos_fora else pontos_fora - pontos_casa end) > 0
            then 'V'
        else 'D'
    end as resultado
from convertido
