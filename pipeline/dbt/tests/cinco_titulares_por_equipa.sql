-- Cada equipa tem 5 titulares em cada jogo. Se não tiver, o parser
-- (pipeline/extract/fpb_boxscores.py) leu mal a ficha.
{{ config(severity = 'warn') }}

select jogo_id, equipa, count(*) filter (where titular) as titulares
from {{ ref('stg_fpb__boxscores') }}
group by jogo_id, equipa
having count(*) filter (where titular) <> 5
