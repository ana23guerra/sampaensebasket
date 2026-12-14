-- Um jogador do Sampaense por linha. A chave é jogador_id (o ID da FPB quando existe).
-- Nome e número são os do jogo mais recente.
select
    jogador_id,
    any_value(atleta_id)            as atleta_id,
    arg_max(nome, data)             as nome,
    arg_max(numero, data)           as numero_atual,
    case
        when any_value(atleta_id) is not null
            then 'https://www.fpb.pt/atletas/' || any_value(atleta_id)
    end                             as url_fpb,
    min(data)                       as primeiro_jogo,
    max(data)                       as ultimo_jogo,
    count(*) filter (where jogou)   as jogos_disputados
from {{ ref('fct_jogador_jogo') }}
group by jogador_id
