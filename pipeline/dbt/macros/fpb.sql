{# "7/11" -> 7 (convertidos) ou 11 (tentados). #}
{% macro convertidos(coluna) -%}
    cast(split_part({{ coluna }}, '/', 1) as integer)
{%- endmacro %}

{% macro tentados(coluna) -%}
    cast(split_part({{ coluna }}, '/', 2) as integer)
{%- endmacro %}

{# "MM:SS" -> segundos. A FPB publica às vezes "31:60"; m*60+s trata isso como 32:00. #}
{% macro segundos_jogados(coluna) -%}
    cast(split_part({{ coluna }}, ':', 1) as integer) * 60
    + cast(split_part({{ coluna }}, ':', 2) as integer)
{%- endmacro %}

{# Época de basquetebol: de agosto a julho. 2026-11-21 -> '2026/27'. #}
{% macro epoca(coluna_data) -%}
    case
        when month({{ coluna_data }}) >= 8
            then cast(year({{ coluna_data }}) as varchar) || '/' || right(cast(year({{ coluna_data }}) + 1 as varchar), 2)
        else cast(year({{ coluna_data }}) - 1 as varchar) || '/' || right(cast(year({{ coluna_data }}) as varchar), 2)
    end
{%- endmacro %}

{# Divisão que devolve null em vez de erro quando o denominador é 0. #}
{% macro dividir(numerador, denominador, casas=1) -%}
    round(cast({{ numerador }} as double) / nullif({{ denominador }}, 0), {{ casas }})
{%- endmacro %}
