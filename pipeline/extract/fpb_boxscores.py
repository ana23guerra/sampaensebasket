"""Extrai o boxscore de cada jogo terminado da FPB para a camada raw.

Lê a lista de jogos produzida por listar_jogos.js e escreve:
  data/raw/jogos.csv              um jogo por linha (upsert por jogo_id)
  data/raw/boxscores/<id>.csv     um jogador por linha, tal como a FPB publica

A camada raw guarda os valores como texto ("7/11", "31:60"); a conversão
para números é feita pelo dbt (models/staging).

Só se recolhem jogos que ainda não têm ficheiro, mais os dos últimos
DIAS_REVER dias, porque a FPB corrige muitas vezes as fichas depois do jogo.
Um ficheiro só é reescrito se o conteúdo mudar, para o git só registar
alterações reais.

Uso:
  python pipeline/extract/fpb_boxscores.py --jogos jogos.json
  python pipeline/extract/fpb_boxscores.py --ficha test/fixtures/fpb-ficha-jogo.html
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import time
from datetime import date
from pathlib import Path

import requests
from bs4 import BeautifulSoup

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
DIAS_REVER = 7
PAUSA_ENTRE_PEDIDOS = 1.0  # segundos; para não sobrecarregar o site da FPB
HEADERS = {"User-Agent": "Mozilla/5.0 Sampaense Basket Pipeline"}

# Cabeçalho da tabela na FPB -> coluna na camada raw.
# As colunas de percentagem (L2%, L3%, LL%) são ignoradas: calculam-se no dbt.
COLUNAS_FPB = {
    "MIN": "minutos",
    "PTS": "pontos",
    "L2": "lancamentos_2",
    "L3": "lancamentos_3",
    "LL": "lances_livres",
    "RO": "ressaltos_ofensivos",
    "RD": "ressaltos_defensivos",
    "TR": "ressaltos",
    "AS": "assistencias",
    "RB": "roubos",
    "TO": "perdas_de_bola",
    "DL": "desarmes",
    "FC": "faltas_cometidas",
    "FS": "faltas_sofridas",
    "+/-": "mais_menos",
    "VAL": "valorizacao",
}

COLUNAS_BOXSCORE = [
    "jogo_id", "competicao", "fase", "ordem_equipa", "equipa", "numero", "atleta_id", "nome", "titular",
    *COLUNAS_FPB.values(),
]

COLUNAS_JOGOS = [
    "jogo_id", "data", "sampaense_em_casa", "adversario",
    "local", "pontos_casa", "pontos_fora", "url",
]


def parse_boxscore(html: str, jogo_id: str) -> list[dict]:
    """Devolve uma linha por jogador, das duas equipas, pela ordem da ficha."""
    soup = BeautifulSoup(html, "lxml")
    linhas = []

    # A página da equipa não diz a competição; a ficha tem-na no <title>
    # ("Sampaense vs. BSA | Campeonato da Proliga") e a jornada em p.phase.
    titulo = next((t.get_text(strip=True) for t in soup.find_all("title") if t.get_text(strip=True)), "")
    competicao = titulo.rsplit("|", 1)[-1].strip() if "|" in titulo else ""
    fase = soup.select_one("p.phase")
    fase = fase.get_text(strip=True) if fase else ""

    equipas = soup.select("div.game-stats-wrapper div.team-players-table-wrapper")
    for ordem, bloco in enumerate(equipas, start=1):
        nome_equipa = bloco.select_one("h2.label")
        tabela_nomes = bloco.select_one("table.col-5")
        tabela_stats = bloco.select_one("table.col")
        if not (nome_equipa and tabela_nomes and tabela_stats):
            raise ValueError(f"jogo {jogo_id}: bloco da equipa {ordem} sem as tabelas esperadas")

        cabecalho = [th.get_text(strip=True) for th in tabela_stats.select("tr th")]
        jogadores = tabela_nomes.select("tr.player-row")
        estatisticas = tabela_stats.select("tr.player-row")
        if len(jogadores) != len(estatisticas):
            raise ValueError(
                f"jogo {jogo_id}: {len(jogadores)} jogadores mas {len(estatisticas)} linhas de estatísticas"
            )

        for jogador, stats in zip(jogadores, estatisticas):
            celulas = jogador.find_all("td")
            link = jogador.select_one("a[href*='/atletas/']")
            valores = [td.get_text(strip=True) for td in stats.find_all("td")]
            if len(valores) != len(cabecalho):
                raise ValueError(f"jogo {jogo_id}: linha com {len(valores)} colunas, esperava {len(cabecalho)}")

            por_cabecalho = dict(zip(cabecalho, valores))
            linha = {
                "jogo_id": jogo_id,
                "competicao": competicao,
                "fase": fase,
                "ordem_equipa": ordem,
                "equipa": nome_equipa.get_text(strip=True),
                "numero": celulas[0].get_text(strip=True) if celulas else "",
                # O ID da FPB (/atletas/<id>) identifica o jogador entre jogos e épocas.
                "atleta_id": link["href"].rstrip("/").rsplit("/", 1)[-1] if link else "",
                "nome": (link or celulas[-1]).get_text(strip=True),
                "titular": "is-starter" in (jogador.get("class") or []),
            }
            for cabecalho_fpb, coluna in COLUNAS_FPB.items():
                if cabecalho_fpb not in por_cabecalho:
                    raise ValueError(f"jogo {jogo_id}: falta a coluna {cabecalho_fpb} no boxscore")
                linha[coluna] = por_cabecalho[cabecalho_fpb]
            linhas.append(linha)

    return linhas


def para_csv(linhas: list[dict], colunas: list[str]) -> str:
    buffer = io.StringIO()
    escritor = csv.DictWriter(buffer, fieldnames=colunas, lineterminator="\n")
    escritor.writeheader()
    escritor.writerows(linhas)
    return buffer.getvalue()


def escrever_se_mudou(caminho: Path, conteudo: str) -> bool:
    if caminho.exists() and caminho.read_text(encoding="utf-8") == conteudo:
        return False
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(conteudo, encoding="utf-8")
    return True


def atualizar_jogos(jogos: list[dict]) -> None:
    """Upsert em jogos.csv: jogos de épocas anteriores ficam, os desta época são atualizados."""
    caminho = RAW / "jogos.csv"
    existentes = {}
    if caminho.exists():
        with caminho.open(encoding="utf-8", newline="") as f:
            existentes = {linha["jogo_id"]: linha for linha in csv.DictReader(f)}

    for jogo in jogos:
        existentes[jogo["id"]] = {
            "jogo_id": jogo["id"],
            "data": jogo["data"][:10],
            "sampaense_em_casa": jogo["casa"],
            "adversario": jogo["adversario"],
            "local": jogo.get("local") or "",
            "pontos_casa": jogo["pontosCasa"],
            "pontos_fora": jogo["pontosFora"],
            "url": jogo["url"],
        }

    ordenados = sorted(existentes.values(), key=lambda j: (j["data"], j["jogo_id"]))
    if escrever_se_mudou(caminho, para_csv(ordenados, COLUNAS_JOGOS)):
        print(f"jogos.csv atualizado ({len(ordenados)} jogos)")


def precisa_de_recolha(jogo: dict, hoje: date) -> bool:
    if not (RAW / "boxscores" / f"{jogo['id']}.csv").exists():
        return True
    dias = (hoje - date.fromisoformat(jogo["data"][:10])).days
    return dias <= DIAS_REVER


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    grupo = parser.add_mutually_exclusive_group(required=True)
    grupo.add_argument("--jogos", type=Path, help="JSON produzido por listar_jogos.js")
    grupo.add_argument("--ficha", type=Path, help="testar o parser num ficheiro HTML local (não escreve nada)")
    args = parser.parse_args()

    if args.ficha:
        linhas = parse_boxscore(args.ficha.read_text(encoding="utf-8"), "teste")
        sys.stdout.write(para_csv(linhas, COLUNAS_BOXSCORE))
        return 0

    jogos = [j for j in json.loads(args.jogos.read_text(encoding="utf-8")) if j["status"] == "terminado"]
    atualizar_jogos(jogos)

    hoje = date.today()
    pendentes = [j for j in jogos if precisa_de_recolha(j, hoje)]
    print(f"{len(jogos)} jogos terminados, {len(pendentes)} para recolher")

    falhas = 0
    with requests.Session() as sessao:
        sessao.headers.update(HEADERS)
        for jogo in pendentes:
            try:
                resposta = sessao.get(jogo["url"], timeout=30)
                resposta.raise_for_status()
                linhas = parse_boxscore(resposta.text, jogo["id"])
            except (requests.RequestException, ValueError) as erro:
                print(f"::warning::jogo {jogo['id']} ({jogo['data'][:10]} vs {jogo['adversario']}): {erro}")
                falhas += 1
                continue
            finally:
                time.sleep(PAUSA_ENTRE_PEDIDOS)

            if not linhas:
                # A ficha existe mas a FPB ainda não publicou as estatísticas.
                print(f"jogo {jogo['id']}: boxscore ainda vazio, fica para a próxima execução")
                continue

            caminho = RAW / "boxscores" / f"{jogo['id']}.csv"
            if escrever_se_mudou(caminho, para_csv(linhas, COLUNAS_BOXSCORE)):
                print(f"jogo {jogo['id']} ({jogo['data'][:10]} vs {jogo['adversario']}): {len(linhas)} jogadores")

    # Falhar o workflow faz o GitHub enviar um email; o que foi recolhido fica guardado na mesma.
    if falhas:
        print(f"::error::{falhas} jogo(s) falharam")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
