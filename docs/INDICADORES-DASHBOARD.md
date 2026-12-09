# Indicadores do painel de gestão ICF Energy (guia para redesenho)

Documento para quem vai propor um visual novo do painel (designer ou Lovable) e **não conhece o código**.
Descreve o que o painel mostra hoje, de onde vem cada número, como é calculado e como ler a situação (OK, Atenção, Crítico).
Estado do código lido em **29/10/2026**. Veja a nota de ressalva na seção 3.

## Sumário

1. [Visão geral do painel](#1-visão-geral-do-painel)
2. [Fontes de dados](#2-fontes-de-dados)
3. [Catálogo de indicadores por aba](#3-catálogo-de-indicadores-por-aba)
   - [3.0 Regras comuns (período, variação, situação)](#30-regras-comuns)
   - [3.1 Visão Geral](#31-visão-geral) · [3.2 Vendas](#32-vendas) · [3.3 Financeiro](#33-financeiro) · [3.4 Usinas](#34-usinas) · [3.5 Homologação](#35-homologação)
4. [Alertas por aba](#4-alertas-por-aba)
5. [Dicionário de campos](#5-dicionário-de-campos)
6. [API para o Lovable consumir](#6-api-para-o-lovable-consumir)
7. [Números de referência de hoje](#7-números-de-referência-de-hoje)
8. [Pontos de atenção de UX e briefing](#8-pontos-de-atenção-de-ux-e-briefing)

---

## 1. Visão geral do painel

**Propósito.** Painel único para a diretoria da ICF Energy (energia solar) acompanhar o negócio de ponta a ponta: vender (funil comercial), cobrar e financiar (financeiro), instalar e homologar (homologação junto à distribuidora) e monitorar as usinas já instaladas (geração real contra a esperada). Cada aba responde a uma pergunta de gestão e traz: cabeçalho com a fonte e a hora da última atualização, até 3 alertas, uma tabela de indicadores, gráficos e, no fim da página, um "Detalhe" com tabelas.

### As 5 abas

| Aba | Pergunta que responde | Fonte principal | Filtros que valem |
|---|---|---|---|
| **Visão Geral** (tela inicial) | Como está o negócio hoje? Quanto entrou de lead, proposta e venda, e onde há trava? | Groner CRM | Ano, Mês, Vendedor |
| **Vendas** | O time está convertendo? Quem vende, quanto e com que ticket? | Groner CRM | Ano, Mês, Vendedor |
| **SolarZ** | As usinas instaladas estão gerando o prometido? | SolarZ | Nenhum (posição de hoje) |
| **Homologação - Pieta** | Onde estão presos os projetos na distribuidora? | PIETA | Nenhum (posição de hoje) |

Há ainda duas abas secundárias de apoio operacional, fora do escopo deste guia: **Tarefas** (indicador de tarefas, com selo de atrasadas) e **Cadastro** (validação de cadastro). A aba **Engenharia** foi retirada da interface; o dado dela ainda existe no servidor (seção 2).

A navegação usa o endereço (`#vendas`, `#usinas`, `#homologacao`, `#tarefas`, `#cadastro`; vazio = Visão Geral). Endereços antigos (`#comercial`, `#monitoramento`, `#pieta`) ainda funcionam.

### Filtros globais

- **Ano** (padrão: ano corrente; lista montada com os anos que aparecem nas vendas e propostas), **Mês** (padrão: mês corrente; opção "Ano inteiro"; meses futuros desabilitados) e **Vendedor** (padrão: Todos; lista dos vendedores que aparecem em vendas e propostas).
- Valem **só** em Visão Geral, Vendas e Financeiro, e são os mesmos nas três (ficam salvos no navegador). O botão "Voltar ao mês atual" aparece quando algo mudou.
- **Usinas e Homologação não têm filtros**: mostram a posição de hoje. O cabeçalho de cada aba escreve o escopo, por exemplo: "Período: outubro/2026 até 29/10 · todos os vendedores."
- Mesmo nas três abas filtradas, **vários indicadores são "posição de hoje"** e ignoram o período (projetos ativos, funil, carteira, tarefas). Eles são marcados "posição atual" na tabela. Alguns ignoram também o vendedor (tarefas).

### Temas e paleta

- Tema **claro** e **escuro** (botão no topo; escolha salva no navegador).
- Marca: **verde #01C38E** (cor principal dos gráficos e destaques), **azul-marinho #132D46** (texto no tema claro, fundo no escuro), **cinza #F4F4F4** (fundo no tema claro, texto no escuro).
- Claro: fundo #F4F4F4, superfície branca, texto #132D46, texto de destaque verde #00805F. Escuro: fundo #132D46, superfície #1B3B5C, texto #F4F4F4, destaque #01C38E, barra principal #00A87C.
- Cores de situação: OK verde (#0CA30C claro, #2FB82F escuro), Atenção âmbar (#FAB219), Crítico vermelho (#D03B3B claro, #E0504F escuro). Hoje a situação usa **cor + ícone + texto** (círculo OK, triângulo Atenção, losango Crítico), não só cor.
- Sequência categórica da marca: #01C38E, #2E8FD6, #D99A1E, #E0605F, #8077D0, #D2569A.
- Formatos pt-BR: `R$ 1.234.567` (inteiro, sem centavos nas tabelas), `1,2 mi` / `104 mil` em eixos, `48%`, `1.409,6 kWp`, datas `dd/mm/aaaa`, horário de Brasília.

---

## 2. Fontes de dados

| Sistema | O que é | Como o dado chega | Atualização / latência | Limitações conhecidas |
|---|---|---|---|---|
| **Groner CRM** | CRM comercial: projetos (cards dos funis 01 a 17+), propostas (pré-propostas), vendas e tarefas | Cargas automáticas gravam tudo no banco **Neon (Postgres)**; o painel lê só do Neon, nunca do Groner. (1) **Atualização de projetos a cada 5 minutos** por um agendador externo (só traz o que mudou). (2) **Carga completa diária** de propostas, tarefas e vendas (agendamentos do servidor, madrugada de Brasília; no horário UTC do arquivo de configuração: propostas 06:10, tarefas 06:20, vendas 06:30). | O servidor guarda cada resposta em memória por 10 minutos; o navegador baixa cada lista uma vez por carregamento de página. **Hoje a atualização de 5 minutos está PAUSADA até 01/11/2026** (token do Groner bloqueado); a última atualização de projetos registrada foi em 29/10/2026 10:29 (Brasília). Propostas, tarefas e vendas seguem na carga diária. | Vendas têm poucos registros (181 no total). **Lucro e comissão quase não são preenchidos** nas vendas (dado limitado no Financeiro). A UF de 1.370 projetos ativos está "não informada". Parte dos projetos não tem potência (kWp): na carteira, 134 de 232 informam. O "vendedor" da venda e da proposta vem por nome (texto). Se o Neon estiver vazio, o código ainda tem um plano B que consulta o Groner ao vivo (não confirmado se está ativo em produção). |
| **SolarZ** | Plataforma de monitoramento das usinas instaladas (geração, prognóstico, farol de conectividade, tickets) | **Carga diária** (06:50 UTC, cerca de 03:50 de Brasília) grava as usinas premium no Neon. A rota do painel junta isso com o **relatório importado** de 11/09/2026 (arquivo estático no servidor) para as usinas sem monitoramento. | Premium: diária. Relatório: congelado em 11/09/2026. O servidor também tenta ler o status ao vivo e, se a SolarZ recusar a credencial, o painel segue só com o relatório e mostra um aviso. | **Só 59 das 140 usinas têm monitoramento premium**; as outras 81 vêm do relatório de 11/09/2026 (sem farol, sem tickets, sem série mensal viva). Por isso os gráficos de geração consideram **apenas as premium** e os meses fechados. O relatório estático "para" no mês da extração e distorceria o último mês. |
| **PIETA** | Plataforma de homologação (projetos na distribuidora: status, prazo, pendências, linha do tempo) | O **resumo** (lista de 135 projetos) é consultado na hora pelo servidor (cache de 10 min). O **detalhe** de cada projeto é carregado **aos poucos no Neon: 3 projetos por rodada** (no cron diário e de leve no ciclo de 5 minutos, que hoje está pausado), porque a API da PIETA cai após 6 a 10 chamadas seguidas. | Resumo: quase ao vivo. Detalhe e tempos por etapa: crescem a cada rodada. Em 29/10/2026 havia **6 de 135 projetos com detalhe** (4%). | Todo indicador de **tempo** (média desde o pagamento, etapa mais demorada, tempo por etapa) vale só para a base detalhada, hoje muito pequena; por isso a tabela mostra a "Cobertura". Prazo (`dueDate`) chega como `dd/mm/aaaa`; as outras datas em ISO. Se faltarem as credenciais da PIETA no servidor, a aba mostra "integração ainda não ativada". |
| *(Engenharia)* | Derivada do Groner: marcos de engenharia, semáforo de prazo, pauta diária | Calculada no servidor sobre os projetos do Groner; ações combinadas ficam em outro armazenamento (Upstash) | Segue o Groner | **Fora da interface atual.** Rota `/api/engenharia` e `docs/ENGENHARIA.md` continuam. Não faz parte do redesenho. |

---

## 3. Catálogo de indicadores por aba

> **Ressalva importante (29/10/2026).** Os arquivos `indicadores.ts` e `calculos.ts` estavam sendo editados por outro agente enquanto este guia era escrito. Foi documentado o que está lá agora, com a regra de situação mais recente lida (a regra padrão por variação, item 3.0). Há duas inconsistências em andamento que o redesenho não deve copiar: (a) a tabela da Visão Geral marca "Parados" como Atenção a partir de 20% e Crítico a partir de 50%, mas o alerta correspondente ainda usa gravidade Atenção a partir de 50% e Acompanhar abaixo disso; (b) o arquivo `indicadores.ts` estava com um trecho corrompido e a regra padrão de situação continha um erro de expressão regular no trecho de leitura do número da variação. Em caso de dúvida, vale a coluna "Fórmula" desta seção e a seção 4.

### 3.0 Regras comuns

**Período anterior (base de comparação).** Quase todo indicador "comparado" mostra Atual, Período anterior e Variação. O período anterior é sempre "o mesmo trecho" antes:

| Filtro escolhido | Período atual | Período anterior |
|---|---|---|
| Mês em curso (ex.: outubro/2026 em 29/10) | 01/10 a hoje | Mês anterior com o **mesmo número de dias** (01/09 a 29/09) |
| Mês já fechado (ex.: setembro/2026) | 01/09 a 30/09 | Mês anterior no mesmo trecho (01/08 a 30/08) |
| Ano em curso, "Ano inteiro" | 01/01 a hoje | Mesmo trecho do ano anterior (01/01 a 29/10/2025) |
| Ano já fechado | 01/01 a 31/12 | Ano anterior inteiro |
| Mês ou ano futuro | o próprio mês/ano | **Sem comparação** (campos viram "—") |

O texto do período anterior aparece no topo da tabela ("Período anterior: 01/09 a 29/09"). Linhas de "posição de hoje" **não têm** período anterior nem variação (aparecem com "—" e o selo "posição atual").

**Variação.** Valores (R$, quantidade, dias): `(atual − anterior) ÷ anterior × 100`, arredondado, com seta e sinal (↑ +112%). Taxas em % variam em **pontos percentuais** (p.p.): `atual − anterior`, arredondado (↓ −8 p.p.). Sem base (anterior zero ou vazio): "—" (se os dois forem zero, "0%"). Cada indicador tem um **sentido**: "maior é melhor" (subir é verde), "menor é melhor" (subir é vermelho, ex.: ciclo de venda, propostas por venda, peso do maior vendedor) ou "neutro" (só contexto, sem cor). A leitura vem escrita embaixo da variação: melhora, piora, estável ou contexto.

**Situação (OK / Atenção / Crítico).** Cada linha pode ter um selo. Há três tipos de regra:

1. **Regra própria da linha** (descrita na coluna Situação de cada tabela).
2. **Regra padrão por variação** (linhas comparadas, sentido não neutro): se a variação não é uma piora, **OK**; piora de **20% ou mais** (valores) ou **3 p.p. ou mais** (taxas) é **Atenção**; piora de **50% ou mais** (valores) ou **10 p.p. ou mais** (taxas) é **Crítico**; piora menor é OK. Sem base, ou sentido neutro, sem selo ("—").
3. **Sem selo** quando não há critério (posições informativas).

Nota: os números de referência da seção 7 foram calculados com a versão anterior do cálculo de situação; por isso as colunas de situação de lá só refletem as linhas com regra própria (valor vendido e parados).

**Funis do Groner usados nas regras.** O Groner organiza projetos em funis numerados: 01 a 03 aquisição de leads; 04 vendas; 05 a 07 financeiro/crédito (05 banco e simulação, 06 contrato, 07 financeiro); 08 e 09 engenharia/compras; 10 e 11 homologação/instalação; 13, 14, 15 e 17 pós-venda/suporte/garantias; 22 e 23 funis de perda. Parcerias, RH e grupos internos não entram como "projeto de cliente".

**Projeto ativo** = projeto de cliente, nos funis 01 a 17 (abaixo de 22), sem marca de perda e sem etapa de saída (perdido, desistência, recusado, descartado, desqualificado). **Projeto vendido** = tem valor de venda, ou está no funil 06 a 17. **Valor do projeto** = valor da venda; sem ele, o valor da proposta aceita; sem nenhum, zero.

Convenção das colunas abaixo: **Fonte** = sistema · rota da API · campos. Rotas: `projetos` = `/api/raw/projetos`, `propostas` = `/api/raw/propostas`, `vendas` = `/api/raw/vendas`, `tarefas` = `/api/raw/tarefas`, `usinas` = `/api/raw/usinas`, `pieta/resumo`, `pieta/metricas` (detalhes na seção 6). "Compara com" é o período anterior da 3.0, salvo indicação.

### 3.1 Visão Geral

Fonte do cabeçalho: Groner CRM. Escopo escrito na tela: o período vale para leads, propostas e vendas; ativos, funil, carteira e tarefas são a posição de hoje; Usinas e Homologação ficam nas abas delas.

**Tabela de indicadores — 14 indicadores fixos + 6 do funil por categoria = 20 linhas**

| Indicador | O que significa | Fórmula / regra de cálculo | Fonte | Unidade | Compara com | Situação |
|---|---|---|---|---|---|---|
| Projetos ativos | Quantos negócios de clientes estão em andamento hoje | Contagem de projetos ativos (definição 3.0), filtrada pelo vendedor responsável | Groner · `projetos` · `funil`, `etapa`, `perda`, `vendedorResponsavel` | qtd. | Posição de hoje (sem comparação) | Sem selo |
| Projetos novos (leads) | Entrada de negócios novos | Projetos de cliente com `dataInclusao` dentro do período, filtrados pelo vendedor responsável | Groner · `projetos` · `dataInclusao`, `funil` | qtd. | Período anterior (maior é melhor) | Regra padrão por variação |
| Parados há mais de 30 dias | Cards que ninguém mexe | Projetos ativos dos funis 04 a 11 com `diasSemAtualizacao` maior que 30; nota mostra o % sobre o total desses funis | Groner · `projetos` · `diasSemAtualizacao` (calculado na leitura a partir de `dataUltimaAtualizacao`) | qtd. | Posição de hoje | % parados: **até 19% OK; 20% a 49% Atenção; 50% ou mais Crítico** (sem projetos nesses funis, sem selo) |
| Potência em carteira | Tamanho do que está contratado até a instalação | Soma de `kwp` dos projetos ativos dos funis 06 a 11 (só os que têm kWp); nota: "134 de 232 projetos com kWp informado" | Groner · `projetos` · `kwp` | kWp | Posição de hoje | Sem selo |
| Valor em carteira | Dinheiro em contratos ainda não entregues | Soma do valor do projeto dos ativos nos funis 06 a 11 | Groner · `projetos` · `valorVenda`, `valorPrePropostaAceita` | R$ | Posição de hoje | Sem selo |
| Funil por categoria (6 linhas: Aquisição de leads, Vendas, Financeiro / crédito, Engenharia / compras, Homologação / instalação, Pós-venda / suporte / garantias) | Quantos projetos ativos há em cada grande etapa | Contagem dos ativos nos funis da categoria (funis 01-03, 04, 05-07, 08-09, 10-11, 13-14-15-17) | Groner · `projetos` · `funil` | qtd. | Posição de hoje | Sem selo |
| Propostas criadas | Volume de propostas emitidas | Pré-propostas com `dataInclusao` no período, filtradas por `vendedorNome` | Groner · `propostas` · `dataInclusao`, `vendedorNome` | qtd. | Período anterior (maior é melhor) | Regra padrão por variação |
| Propostas aceitas | Propostas que o cliente aceitou | Das propostas criadas no período, as com `aceita = verdadeiro` | Groner · `propostas` · `aceita` | qtd. | Período anterior (maior é melhor) | Regra padrão por variação |
| **Taxa de aceite** | Qualidade da proposta | `propostas aceitas ÷ propostas criadas × 100` no período (vazio se não há proposta) | Groner · `propostas` · `aceita` | % | Período anterior, em p.p. (maior é melhor) | Regra padrão por variação em p.p. (3 p.p. Atenção; 10 p.p. Crítico) |
| Valor em propostas aceitas | Dinheiro prometido em propostas aceitas | Soma de `preco` das propostas aceitas **uma por projeto** (a alterada por último, por `dataAlteracao`); nota: nº de projetos | Groner · `propostas` · `preco`, `projetoId`, `dataAlteracao` | R$ | Período anterior (maior é melhor) | Regra padrão por variação |
| Nº de vendas | Vendas fechadas | Contagem de vendas com `dataVenda` no período, filtradas por `vendedor` | Groner · `vendas` · `dataVenda`, `vendedor` | qtd. | Período anterior (maior é melhor) | Regra padrão por variação |
| Valor vendido | Faturamento vendido | Soma de `valorTotal` das vendas do período | Groner · `vendas` · `valorTotal` | R$ | Período anterior (maior é melhor) | Só com 3 vendas ou mais no período anterior: **queda de 20% a 49% Atenção; 50% ou mais Crítico; senão OK**. Sem essa base, sem selo |
| **Ticket médio** | Valor médio de uma venda | `valor vendido ÷ nº de vendas` do período (vazio se não há venda) | Groner · `vendas` · `valorTotal` | R$ | Período anterior (maior é melhor) | Regra padrão por variação |
| Tarefas abertas | Fila de trabalho | Tarefas cujo `status` não começa com "finaliza", "conclu" nem "cancel"; nota: total de tarefas. Não segue período nem vendedor | Groner · `tarefas` · `status` | qtd. | Posição de hoje | Sem selo |
| Tarefas atrasadas | Tarefas com prazo vencido | Contagem de `atrasada = verdadeiro` (tem `dataEntrega` no passado e não tem `dataConclusao`); nota: % das abertas. Não segue período nem vendedor | Groner · `tarefas` · `atrasada`, `dataEntrega`, `dataConclusao` | qtd. | Posição de hoje | **Zero OK; acima de zero Atenção; metade ou mais das abertas atrasadas Crítico** |

**Gráficos da Visão Geral (7)**

| Gráfico | Tipo, eixos e série | Regra | Fonte | Números visíveis? |
|---|---|---|---|---|
| Projetos ativos por funil (qtd.) · posição de hoje | Barras **horizontais**; eixo vertical = os 15 funis com projeto, na ordem do fluxo do Groner; eixo horizontal = quantidade; uma série (verde) | Contagem de ativos por funil | `projetos` · `funil` | Sim, na ponta de cada barra. Tooltip |
| Valor vendido por mês (R$) · 12 meses | Barras **verticais**; X = mês (nov/25 a out/26); Y = R$ (eixo compacto: mil, mi); série única; o período escolhido em verde, os demais em cinza; o mês em curso é marcado "incompleto" | Soma de `valorTotal` por mês de `dataVenda`; a janela de 12 meses termina no mês escolhido (ou no mês corrente / dezembro no ano inteiro) | `vendas` | Sim, em cima de cada barra (inclui "0"). Tooltip: valor e nº de vendas |
| Propostas criadas por mês (qtd.) · 12 meses | Barras verticais como acima | Contagem de propostas por mês de `dataInclusao`; o tooltip informa quantas foram aceitas | `propostas` | Sim, em cima de cada barra |
| Projetos novos por origem do lead (qtd.) | Barras horizontais; Y = origem; X = projetos | Projetos novos do período por `origemLead` (vazio vira "Não informada"); top 9 mais "Outros (n)" | `projetos` · `origemLead`, `dataInclusao` | Sim, na ponta |
| Projetos ativos por vendedor (qtd.) | Barras horizontais; top 9 mais "Outros" | Ativos por `vendedorResponsavel` (vazio: "Sem vendedor") | `projetos` | Sim |
| Projetos ativos por UF (qtd.) | Barras horizontais; top 9 mais "Outros" | Ativos por `estado` em maiúsculas (vazio: "Não informado") | `projetos` | Sim |
| Tarefas atrasadas por responsável (qtd.) | Barras horizontais; top 9 mais "Outros" | Atrasadas por pessoa; uma tarefa com dois responsáveis conta para os dois; sem responsável: "Sem responsável" | `tarefas` · `responsaveis`, `atrasada` | Sim |

**Detalhe (fim da página, sempre aberto):** tabela "Projetos ativos por funil e etapa" (colunas Funil, Etapa, Projetos qtd., Valor R$; rola por altura) e tabela "Cidades com mais projetos ativos" (Cidade/UF, Projetos qtd.; top 15).

### 3.2 Vendas

Fonte: Groner CRM. Escopo escrito: o resumo de vendas e propostas está na Visão Geral; aqui fica o aprofundamento.

**Tabela de indicadores — 8 indicadores**

| Indicador | O que significa | Fórmula / regra de cálculo | Fonte | Unidade | Compara com | Situação |
|---|---|---|---|---|---|---|
| Aceitas que viraram venda | Quanto do que o cliente aceitou virou venda | `(projetos com proposta aceita no período que já são "vendidos") ÷ (projetos com proposta aceita no período) × 100`. Vendido = tem `valorVenda` ou está no funil 06 a 17 | Groner · `propostas` + `projetos` · `aceita`, `projetoId`, `valorVenda`, `funil` | % | Período anterior, p.p. (maior é melhor) | Regra padrão por variação em p.p. |
| Propostas por venda | Esforço de proposta para fechar uma venda | `propostas criadas no período ÷ nº de vendas do período` (uma casa decimal; vazio sem vendas) | `propostas` + `vendas` | qtd. | Período anterior (**menor é melhor**) | Regra padrão por variação |
| Ciclo médio de venda | Tempo do projeto criado até a venda | Média de `cicloVenda` (dias, como o Groner registra) das vendas do período; ignora vazio e negativo | Groner · `vendas` · `cicloVenda` | dias | Período anterior (**menor é melhor**) | Regra padrão por variação |
| Venda mediana | Venda "típica", pouco sensível a uma venda grande | Mediana de `valorTotal` das vendas do período | `vendas` · `valorTotal` | R$ | Período anterior (maior é melhor) | Regra padrão por variação |
| Maior venda | Maior ticket individual | Máximo de `valorTotal` no período | `vendas` | R$ | Período anterior (neutro: só contexto) | Sem selo |
| Vendedores com venda | Quantos vendedores fecharam | Vendedores distintos com pelo menos 1 venda no período | `vendas` · `vendedor` | qtd. | Período anterior (maior é melhor) | Regra padrão por variação |
| Vendedores com proposta | Quantos vendedores propuseram | Vendedores distintos com pelo menos 1 proposta criada no período | `propostas` · `vendedorNome` | qtd. | Período anterior (maior é melhor) | Regra padrão por variação |
| Peso do maior vendedor | Dependência de uma pessoa | `valor vendido pelo vendedor que mais vendeu ÷ valor vendido total × 100` | `vendas` · `vendedor`, `valorTotal` | % | Período anterior, p.p. (**menor é melhor**) | Regra padrão por variação em p.p. |

**Tabela "Ranking de vendedores no período"** (uma linha por vendedor com venda ou proposta no período; ordem: maior valor vendido; colunas: Vendedor, Valor vendido R$, Vendas qtd., Ticket médio R$, Propostas qtd., Aceitas qtd., Taxa de aceite %). A taxa de aceite por vendedor = aceitas ÷ propostas do vendedor no período.

**Gráficos (2)**

| Gráfico | Tipo, eixos e série | Regra | Números visíveis? |
|---|---|---|---|
| Valor vendido por vendedor (R$) | Barras horizontais; Y = vendedor (só quem vendeu); X = R$ | Soma de `valorTotal` por vendedor no período | Sim, na ponta |
| Ticket médio por mês (R$) · 12 meses | Barras verticais, 12 meses, período escolhido em verde | `valor do mês ÷ nº de vendas do mês`; mês sem venda mostra 0 | Sim, em cima de cada barra |

**Detalhe (atualizado em 01/12/2026, aba Vendas em `public/indicadores/index.html`, visão `sales`):** filtros Ano, Mês, **Status** (último funil em que o card da venda se moveu: entrada mais recente entre os funis do card, como o Groner registra; cada venda conta em um só funil e as quantidades somam o total), Vendedor e **Cliente** (busca por parte do nome, sem diferenciar acento). Todos valem para a página inteira.
"Extrato geral": uma linha por venda (Data, Cliente com nº da venda e do card, Vendedor, **Status** = último funil › etapa do card no Groner, Tipo, Cidade/UF, Valor), agrupada por vendedor (opcional), ordenável pelo título das colunas, com total no rodapé. "+N funis" lista os outros funis em que o card também está; clicar no status filtra por aquele funil.
**Funil de Vendas dentro da aba Vendas (01/12/2026; `public/indicadores/funil-vendas.js`, rota `/api/indicadores/funil-vendas`):** substitui a página "Funil de Vendas" do Power BI feita com o Arquivo Deals, no mesmo padrão visual da aba.
- Filtros: Ano, Mês e Status filtram as vendas; Vendedor e Cliente filtram também o Funil de Vendas.
- Indicadores (ao lado dos de vendas): **Em negociação** = cards do funil 04 que não fecharam (com o valor em propostas); **Propostas aceitas** = valor dos cards em negociação com proposta marcada como aceita no Groner (valorPrePropostaAceita vem preenchido mesmo sem aceite e não serve para isso); **Ganhos sem venda** = cards em etapa de negócio ganho no funil 04 (Projeto Fechado, Emissão Contrato + Procuração, Oportunidade Ganha) sem venda cadastrada. Perdidos ficam fora.
- Roscas: **Funil de Vendas · Etapas** (legenda na ordem do funil 04; Dados Básicos e Proposta Apres. - Expert ficam junto da etapa equivalente) e **Previsão de Fechamento** (este mês, próximos meses, data já passou, sem previsão).
- **Extrato · Funil de Vendas:** em negociação ou ganhos sem venda, filtro de etapa, agrupado por vendedor. Valor do card = proposta aceita; sem ela, o valor gravado no card; sem ele, a última proposta.
**Aba "Funil de Vendas Solar" (02/12/2026; `public/funil04/index.html`, dados de `/api/indicadores/funil-vendas`):** página própria no layout da página "Funil de Vendas" do Power BI. Universo: cards do funil 04 em negociação e perdidos (os de negócio ganho viram venda e ficam de fora). Filtros Ano e Mês (abertura do card), Status (etapa no funil 04), Tipo de projeto (tipo do card, o mesmo da rosca "Tipo de projeto"), Vendedor, Cliente; todos em caixas de seleção (nada marcado = todos). Indicadores: Quantidade Cards; Valor Proposta kWh (soma do valor do kWh da proposta de cada card); Valor Proposta (R$); Propostas Aprovadas e Não Aprovadas (proposta aceita no Groner); Ticket Médio. Tipo de projeto (tipo do card) e Tipo de Negócio (tipo da proposta; barras = soma da proposta aceita, linha = quantidade de cards) saem exatamente como no Groner. Previsão de Fechamento: com/sem previsão e cascata por mês. Cidades: bolhas posicionadas pela latitude/longitude do card. Calendário: dia × mês/ano da previsão. Tarefas em andamento: contagem e soma da proposta por status. Extrato Geral: vendedor > card | status. Botão **Baixar Excel** no Extrato Geral (rota `POST /api/indicadores/funil-vendas/extrato`, `server/extratoFunil.js`): planilha no modelo da exportação do Power BI (aba "Export"; linha Total por vendedor e os cards; colunas Código-Nome, Primeiro Status, Data de cadastro, previsão mais recente, valor_proposta_kwh, Valor Proposta, Quantidade Cards, contatos, ticket_medio e os dias até o aceite, entre aceite e fechamento e até o fechamento), só com os cards dos filtros da tela.
**Aba "Engenharia · Propostas" (02/12/2026; `public/propostas/index.html`, rota `/api/indicadores/propostas-engenharia`, `server/propostasEngenharia.js`):** controle das propostas criadas por engenheiro e por dia, no lugar do relatório de propostas do Power BI. Uma linha por proposta (PreProposta).
- Universo: só as propostas de cards que estão no funil 08 (Engenharia Projeto) numa das 7 etapas do catálogo (Criar Projeto->Proposta, Pendências Técnicas->Projetos, Aprovar Proposta Criada, Proposta Criada Aprovada, Conferência Técnica - Venda, Pendência Técnica - Venda, Aprovação Técnica - Venda). Conferido em 02/12/2026 com o cabeçalho "Propostas" do funil 08 no Groner (880 x 878).
- Filtros: Período (data de cadastro da proposta; padrão = mês atual), Status (etapa do card no funil 08, na ordem do funil), Vendedor (responsável pelo card), Engenheiro (quem criou a proposta), Cliente (nome do negócio), Nº do card (menu com os cards do cliente escolhido; sem cliente, todos. Escolher um cliente com um só card já seleciona o card; escolher um card preenche o Cliente).
- Indicadores: contagem de propostas; somas de valor do kWh, valor do produto, valor do serviço e valor total (preço) da simulação.
- Proposta criada por dia (dia × engenheiro), Tipo do negócio (projetoTipo exatamente como no Groner), Prop criada por, Vendedor, Qtde de propostas por cliente, Cidade (mapa por estado do card), Modelo do inversor (quantidade de propostas), Modelo das placas (soma da quantidade de placas) e Visão detalhada.
- Os campos de valor e kit da simulação passaram a ser gravados em 02/12/2026 (mapProposta). Obs.: no período 01–26/11/2026 o painel conta 127 propostas e o Power BI de referência, 160 (diferença a esclarecer: propostas excluídas, revisões ou outra data).
O Status vem de `funilAtual`/`etapaAtual`/`funis` em `/api/indicadores/sales` (`saleDaVenda` em `server/indicadores.js`, a partir do projeto gravado). **Atenção de privacidade:** o extrato mostra o nome do cliente (seção 5).

### 3.3 Financeiro

Fonte: Groner CRM. Escopo escrito: o funil financeiro e a carteira são a posição de hoje.

**Tabela de indicadores — 16 indicadores** (3 de propostas aceitas, 4 de resultado, 3 do funil financeiro e 6 de carteira por funil)

| Indicador | O que significa | Fórmula / regra de cálculo | Fonte | Unidade | Compara com | Situação |
|---|---|---|---|---|---|---|
| Valor em propostas aceitas | Dinheiro prometido | Igual à Visão Geral (soma de `preco`, uma proposta aceita por projeto) | `propostas` | R$ | Período anterior (maior é melhor) | Regra padrão por variação |
| Aceitas já vendidas | Parte que já virou venda | Parte do valor acima cujo projeto é "vendido" (tem `valorVenda` ou funil 06 a 17) | `propostas` + `projetos` | R$ | Período anterior (maior é melhor) | Regra padrão por variação |
| Aceitas ainda sem venda | Dinheiro a converter | Parte do valor cujo projeto ainda não virou venda; nota: nº de projetos | `propostas` + `projetos` | R$ | Período anterior (neutro) | Sem selo |
| Lucro registrado | Lucro informado nas vendas | Soma de `lucro` das vendas do período, ignorando lucro zero/negativo e limitando ao `valorTotal` da venda; nota: "em N vendas" | Groner (planilha de enriquecimento) · `vendas` · `lucro` | R$ | Período anterior (maior é melhor) | Regra padrão por variação |
| Margem registrada | Margem das vendas que informam lucro | `lucro registrado ÷ valor total das vendas que têm lucro × 100` | `vendas` | % | Período anterior, p.p. (maior é melhor) | Regra padrão por variação em p.p. |
| Vendas com lucro informado | Quanto a margem representa | `vendas com lucro > 0 ÷ todas as vendas do período × 100` | `vendas` | % | Período anterior, p.p. (maior é melhor) | Regra padrão por variação em p.p. |
| Comissão registrada | Comissão informada | Soma de `valorComissao` (negativos viram zero) | `vendas` · `valorComissao` | R$ | Período anterior (neutro) | Sem selo |
| Banco e simulação (funil 05) | Dinheiro em análise de crédito | Soma do valor do projeto dos ativos no funil 05, sem etapas perdidas (perdido, desistência, recusado); nota: nº de projetos | `projetos` · `funil`, `etapa` | R$ | Posição de hoje | Sem selo |
| Aguardando pagamento (funil 07) | Dinheiro a receber | Projetos do funil 07 nas etapas Aguardando pagamento, Pendente pagamento ou Pagamento em processo | `projetos` | R$ | Posição de hoje | Sem selo |
| Pagamento realizado (funil 07) | Dinheiro já pago no funil financeiro | Projetos do funil 07 na etapa Pagamento realizado | `projetos` | R$ | Posição de hoje | Sem selo |
| Funil 06 · Contrato; 08 · Engenharia projeto; 09 · Compras; 10 · Homologação; 11 · Instalação (5 linhas) | Valor parado em cada funil da carteira | Soma do valor do projeto dos ativos naquele funil, sem etapas perdidas. O funil 10 é o do Groner, não a base da PIETA | `projetos` | R$ | Posição de hoje | Sem selo |
| Carteira total (funis 06 a 11) | Todo o dinheiro contratado em andamento | Soma dos funis 06 a 11 (inclui o 07) | `projetos` | R$ | Posição de hoje | Sem selo |

**Gráfico (1):** "Valor em propostas aceitas por mês (R$) · 12 meses" — barras verticais; X = mês de criação da proposta; Y = R$; uma série; período escolhido em verde; número em cima de cada barra; tooltip mostra o valor e o nº de projetos (uma proposta por projeto em cada mês).

**Detalhe:** "Propostas aceitas no período ainda sem venda" (Criada em, Projeto, Etapa do projeto, Vendedor, Valor R$; maior valor primeiro; rola por altura). **Atenção de privacidade:** a coluna Projeto traz o título do projeto, que pode conter o nome do cliente.

**Não há alertas no Financeiro.** Não há lucro nem comissão confiáveis (ver seção 8).

### 3.4 Usinas

Fonte: SolarZ. Sem filtros. Escopo escrito: posição de hoje; a geração é do último mês fechado.

**Faixas de desempenho** (iguais no servidor e na tela, conferidas com o relatório de 11/09/2026): a razão `geração ÷ prognóstico` é arredondada para percentual inteiro e então: **até 50% = Crítico; 51% a 70% = Atenção; 71% ou mais = Dentro do esperado; sem média = Sem dado**. O **status de desempenho** de uma usina usa a **média das razões dos 3 últimos meses fechados** (os que têm razão).

**Farol de conectividade** (separado do desempenho; vem do status de monitoramento da SolarZ, só usinas premium): `OK` = **Normal**, `ALERTA` = **Com alerta**, `CRITICO` = **Crítico**, qualquer outro valor ou ausente = **Desconhecido**. O painel principal conta Normal, Com alerta e Crítico entre as "monitoradas"; "Desconhecido" só aparece no histórico diário do farol (Detalhe).

**Tabela de indicadores — 19 indicadores**

| Indicador | O que significa | Fórmula / regra de cálculo | Fonte | Unidade | Compara com | Situação |
|---|---|---|---|---|---|---|
| Total de usinas | Tamanho do parque | Premium + importadas do relatório | SolarZ + relatório · `usinas` | qtd. | Posição de hoje | Sem selo |
| Premium (SolarZ ao vivo) | Usinas com monitoramento | Usinas com `fonte = solarz` | `usinas` · `fonte` | qtd. | Posição de hoje | Sem selo |
| Não premium (relatório importado) | Usinas sem monitoramento | Total menos premium; números do relatório de 11/09/2026 | `usinas` | qtd. | Posição de hoje | Sem selo |
| Potência instalada | Capacidade do parque | Soma de `potenciaKwp` de todas as usinas | `usinas` · `potenciaKwp` | kWp | Posição de hoje | Sem selo |
| Mês de referência | Mês que as linhas seguintes usam | Último mês fechado com geração e prognóstico (o mês em curso nunca entra); mostra o mês antes dele como "anterior" | `usinas` · `mensal[]` (só premium) | mês (ex.: set/26) | Mês anterior ao de referência | Sem selo |
| Geração do mês | Energia gerada | Soma da geração real (`geracaoKwh`) das premium com geração e prognóstico no mês de referência; nota: nº de usinas | `usinas` · `mensal[].geracaoKwh` | kWh | Mês anterior (maior é melhor) | Regra padrão por variação |
| Prognóstico do mês | Energia esperada | Soma de `prognosticoKwh` das mesmas usinas | `usinas` · `mensal[].prognosticoKwh` | kWh | Mês anterior (neutro) | Sem selo |
| Desempenho do mês | Geração contra o esperado, no parque premium | `geração do mês ÷ prognóstico do mês × 100` | `usinas` | % | Mês anterior, p.p. (maior é melhor) | **Faixas: até 50% Crítico; 51% a 70% Atenção; 71% ou mais OK** |
| Desempenho 30 dias | Tendência recente | Média simples, entre as usinas com dado, de `desempenho30dPct × 100` | `usinas` · `desempenho30dPct` | % | Posição de hoje | Mesmas faixas (até 50% Crítico; 51-70% Atenção; acima OK); nota: nº de usinas com dado |
| Desempenho 3 meses | Base do status de desempenho | Média simples de `desempenhoMedio3mPct × 100` | `usinas` · `desempenhoMedio3mPct` | % | Posição de hoje | Mesmas faixas |
| Desempenho 12 meses | Visão anual | Média simples de `desempenho12mPct × 100` | `usinas` · `desempenho12mPct` | % | Posição de hoje | Mesmas faixas |
| Dentro do esperado | Usinas boas | Contagem de `statusDesempenho = "Dentro do esperado"` | `usinas` · `statusDesempenho` | qtd. | Posição de hoje | Sem selo |
| Em atenção | Usinas no limite | Contagem de `statusDesempenho = "Atenção"` | idem | qtd. | Posição de hoje | Sem selo |
| Críticas | Usinas muito abaixo | Contagem de `statusDesempenho = "Crítico"` | idem | qtd. | Posição de hoje | Zero OK; acima de zero Atenção |
| Sem dado | Usinas sem média | Contagem de `statusDesempenho = "Sem dado"` | idem | qtd. | Posição de hoje | Sem selo |
| Farol Normal | Usinas conectadas e gerando | Contagem de `statusMonitoramento = "OK"`; nota "de N monitoradas" | `usinas` · `statusMonitoramento` | qtd. | Posição de hoje | Sem selo |
| Farol Com alerta | Usinas com alerta | Contagem de `ALERTA` | idem | qtd. | Posição de hoje | Sem selo |
| Farol Crítico | Usinas sem comunicação ou com falha | Contagem de `CRITICO` | idem | qtd. | Posição de hoje | Zero OK; acima de zero Atenção |
| Tickets abertos | Chamados abertos na SolarZ | Total de chamados com status aberto, em andamento ou em espera (carga diária); vazio se a SolarZ não entregou | `usinas` · `origemDados.ticketsAbertos` | qtd. | Posição de hoje | Sem selo |

**Gráfico (1):** "Geração real × prognóstico por mês (MWh) · ano" — gráfico **combinado**: barras verdes = geração real e linha com pontos = prognóstico, no mesmo eixo (MWh); X = mês fechado do ano (só premium); o valor está **dentro** de cada barra (ou em cima, se a barra for baixa) e em cima de cada ponto da linha; tooltip traz geração, prognóstico, % do prognóstico e nº de usinas no mês. Só aparece se houver meses fechados.

**Detalhe:** "Usinas com alerta ou críticas" (Usina, Cliente, Cidade/UF, kWp, Mês ref., Desemp. mês, Status), "Histórico diário do farol" (Data, Normal, Com alerta, Crítico, Desconhecido), "Top cidades por potência", "Detalhe por usina" (investimento, concessionária, classe, plano, kWp, prognóstico e geração do mês, desempenho do mês/30d/12m/3m, status, instalação, geração e desempenho mês a mês) e ficha da usina. Filtros: Status, Estado, Concessionária e Plano. **Atenção de privacidade:** hoje mostra o nome do cliente e as unidades consumidoras.

### 3.5 Homologação

Fonte: PIETA. Sem filtros. Escopo escrito: posição de hoje.

**Tabela de indicadores — 8 indicadores**

| Indicador | O que significa | Fórmula / regra de cálculo | Fonte | Unidade | Compara com | Situação |
|---|---|---|---|---|---|---|
| Projetos no total | Tudo que a ICF tem na PIETA | Contagem do resumo, qualquer status | PIETA · `pieta/resumo` · `projects[]` | qtd. | Posição de hoje | Sem selo |
| Em andamento | Projetos ainda em homologação | Status diferente de "Finalizado" e "Cancelado" | `pieta/resumo` · `status` | qtd. | Posição de hoje | Sem selo |
| Finalizados no mês | Entregas do mês | Projetos com `status = Finalizado` e `lastStatusChange` entre o dia 1 deste mês e hoje; compara com o mesmo trecho do mês anterior (dia 1 até o mesmo dia do mês) | `pieta/resumo` · `status`, `lastStatusChange` | qtd. | Mesmo trecho do mês anterior (maior é melhor); a base é escrita na linha | Regra padrão por variação |
| Prazo vencido | Atrasos na homologação | Projetos em andamento com `dueDate` (lido como `dd/mm/aaaa`) anterior a hoje; nota "de N com prazo informado" | `pieta/resumo` · `dueDate` | qtd. | Posição de hoje | Zero OK; acima de zero Atenção |
| Em pendência | Projetos esperando ação | Em andamento cujo status começa com "Pendência" (assinaturas, distribuidora ou vistoria) | `pieta/resumo` · `status` | qtd. | Posição de hoje | Zero OK; acima de zero sem selo |
| Tempo médio desde o pagamento | Duração total do projeto | Média de `tempoTotalDias` dos projetos finalizados **da base detalhada**; nota: nº de finalizados | PIETA · `pieta/metricas` · `tempoDesdePagamento.finalizados` | dias | Posição de hoje | Sem selo |
| Etapa mais demorada | Gargalo | Etapa com a maior `mediaDias` entre as que têm 2 projetos ou mais na base detalhada; nota: nome da etapa e nº de projetos | `pieta/metricas` · `tempoPorEtapa[]` | dias | Posição de hoje | Sem selo |
| Cobertura da base detalhada | Quanto dos projetos já tem detalhe carregado | `projetos com detalhe ÷ projetos no resumo × 100`; nota: "6 de 135" | `pieta/metricas` · `cobertura` | % | Posição de hoje | Sem selo |

**Gráficos (2)**

| Gráfico | Tipo, eixos e série | Regra | Números visíveis? |
|---|---|---|---|
| Projetos em andamento por etapa (qtd.) | Barras **horizontais**; Y = status/etapa da PIETA; X = projetos; maior fila em cima | Contagem dos projetos em andamento por `status`; tooltip traz também o tempo médio da etapa e a amostra | Sim, na ponta |
| Tempo médio por etapa (dias) | Barras horizontais; Y = etapa; X = dias médios | `tempoPorEtapa[].mediaDias` (a etapa atual conta até hoje); só aparece se houver base detalhada | Sim, "N,N d" na ponta |

**Detalhe:** "Projetos com prazo vencido" (ID, Cliente, Prazo, Status, Atraso em dias; mais atrasados primeiro), "Projetos na PIETA" com filtros por Status e Distribuidora, busca por cliente e ficha do projeto (potência, distribuidora, datas, tempo total, valor, pendências, linha do tempo). **Atenção de privacidade:** hoje mostra o nome do cliente.

---

## 4. Alertas por aba

Cada aba mostra de **0 a 3 alertas** (cartões acima da tabela). Sem alerta, não aparece nada. Ordem: gravidade (1 primeiro) e, no empate, o de maior "peso" (gravidade percentual). Cada cartão tem: gravidade (Crítico, Atenção ou Acompanhar, com ícone e cor), um **número em destaque**, uma frase e o link "Ver detalhe" que rola até o Detalhe da aba. Gravidade: **1 = Crítico, 2 = Atenção, 3 = Acompanhar**. Os alertas usam sempre o **mês corrente** (hoje) e nunca os filtros da tela.

| Aba | Alerta | Quando aparece | Gravidade | Texto-modelo (número em destaque + frase) |
|---|---|---|---|---|
| Visão Geral | Tarefas atrasadas | Há pelo menos 1 tarefa atrasada | Crítico se atrasadas ≥ 50% das abertas; senão Atenção | **212** tarefas do Groner com a data de entrega vencida (90% das abertas). |
| Visão Geral | Queda de propostas | Propostas criadas no mês até hoje caíram **30% ou mais** contra o mesmo trecho do mês anterior, com **10 propostas ou mais** na base | Crítico se queda ≥ 50%; senão Atenção | **−52%** nas propostas criadas em outubro até 29/10 (60), contra 125 de 01/09 a 29/09. |
| Visão Geral | Projetos parados | Há projetos ativos dos funis 04 a 11 sem atualização há mais de 30 dias | Atenção se ≥ 50% dos projetos desses funis; senão Acompanhar | **153** de 438 projetos entre os funis 04 e 11 sem atualização há mais de 30 dias (35%). |
| Vendas | Queda no valor vendido | Valor vendido no mês até hoje caiu **30% ou mais** contra o mesmo trecho do mês anterior, com **3 vendas ou mais** na base | Crítico se queda ≥ 50%; senão Atenção | **−100%** no valor vendido em outubro até 29/10 (R$ 0 em 0 vendas), contra R$ 104 mil de 01/09 a 29/09. |
| Financeiro | (nenhum) | A aba não define alertas | n/a | n/a |
| Usinas | Usinas críticas | Há usina com status de desempenho Crítico (média de 3 meses até 50%) | Atenção | **N** usinas geraram até 50% do prognóstico na média dos últimos 3 meses (Crítico). |
| Usinas | Farol | Há usina com farol Com alerta ou Crítico | Atenção se houver alguma no farol Crítico; senão Acompanhar | **N** usinas com alerta no farol da SolarZ hoje (X no farol Crítico). |
| Homologação | Prazo vencido | Há projeto em andamento com prazo da PIETA vencido | Atenção | **N** homologações estão com o prazo informado pela PIETA vencido. |
| Homologação | Pendência | Há projeto em andamento em status de pendência | Acompanhar | **N** homologações paradas em pendência (assinaturas, distribuidora...). |

Observações: o texto muda para o singular quando N = 1. O alerta "Projetos parados" ainda usa gravidade Atenção/Acompanhar, enquanto a tabela já usa Atenção/Crítico (ver ressalva na seção 3). O alerta de queda de vendas deixou de aparecer na Visão Geral e ficou só em Vendas (alteração em andamento).

---

## 5. Dicionário de campos

Legenda de privacidade: **NUNCA exibir** = dado pessoal ou de localização precisa (LGPD); **Evitar** = pode conter nome de cliente ou identifica a pessoa; **OK** = pode aparecer. **Importante:** a API devolve tudo isso (o servidor só remove campos de senha/token); **quem protege o dado é o visual**. Nomes de vendedores e responsáveis são funcionários (uso interno); exibir é decisão de produto.

### Projeto (Groner) — `/api/raw/projetos`

| Campo | Tipo | Significado | Exemplo | Privacidade |
|---|---|---|---|---|
| `id` | número | Código do projeto | `10234` | OK |
| `nome` | texto | Título do projeto/negócio; **costuma conter o nome do cliente** | `"Projeto residencial 5 kWp"` | **Evitar** |
| `tipo`, `tipoLead` | texto | Tipo do projeto e do lead | `"Residencial"` | OK |
| `funil` | texto | Funil numerado do Groner | `"04. FUNIL DE VENDAS SOLAR"` | OK |
| `etapa` | texto | Etapa atual dentro do funil | `"Proposta enviada"` | OK |
| `marco` | texto | Marco de Engenharia derivado da etapa | `"3"` | OK (não usado no painel) |
| `corEtapa` | texto | Cor da etapa no Groner | `"#2E8FD6"` | OK |
| `origemLead` | texto | De onde veio o lead | `"Indicação"` | OK |
| `vendedorResponsavel` | texto | Nome do vendedor | `"Vendedor A"` | OK (funcionário) |
| `dataInclusao` | data/hora | Criação do projeto | `"2026-10-05T14:20:00"` | OK |
| `dataUltimaAtualizacao` | data/hora | Última mudança do card | `"2026-10-20T09:10:00"` | OK |
| `diasSemAtualizacao` | número | Dias desde a última atualização (calculado na leitura) | `9` | OK |
| `dataUltimoStatus`, `dataEntradaStatus` | data/hora | Quando entrou na etapa atual | `"2026-10-01T00:00:00"` | OK |
| `previsaoFechamento` | data | Previsão de fechamento | `"2026-11-15"` | OK |
| `valorPrePropostaAceita` | R$ | Valor da proposta aceita | `32500.00` | OK |
| `valorVenda` | R$ | Valor da venda (se vendeu) | `31000.00` | OK |
| `perda` | verdadeiro/falso | Projeto marcado como perdido | `false` | OK |
| `kwp` | kWp | Potência do projeto | `5.4` | OK |
| `consumo` | kWh/mês | Consumo do cliente | `450` | OK |
| `qtdPrePropostas` | número | Quantidade de propostas do projeto | `2` | OK |
| `estado` | texto | UF | `"SP"` | OK |
| `cidade` | texto | Cidade | `"Campinas"` | OK (agregar; não listar por cliente) |
| `bairro` | texto | Bairro | — | **NUNCA exibir** |
| `latitude`, `longitude` | número | Coordenadas do projeto | — | **NUNCA exibir** |
| `concessionaria` | texto | Distribuidora de energia | `"CPFL"` | OK |
| `dataVenda`, `dataAceiteProposta`, `dataAssinaturaContrato`, `dataInicioInstalacao`, `dataTerminoInstalacao`, `dataTerminoGarantia` | data | Marcos do projeto | `"2026-09-12"` | OK |
| `uc` | texto | Unidade consumidora (código da conta de luz) | — | **NUNCA exibir** |
| `urlMonitoramento`, `modeloMonitoramento` | texto | Link e modelo do monitoramento | — | **Evitar** (link pode abrir conta do cliente) |
| `tecnico`, `projetista`, `homologador`, `donoNominal` | texto | Responsáveis internos | `"Pessoa B"` | OK (funcionário) |
| `tipoTelhado`, `faseEnergetica`, `tipoEdificacao`, `geracaoMensalPrevista`, `momento`, `noFluxoEngenharia`, `diasDesdeVenda` | variado | Detalhes técnicos e de engenharia (a maioria sem uso no painel atual) | — | OK |

### Proposta (Groner) — `/api/raw/propostas`

| Campo | Tipo | Significado | Exemplo | Privacidade |
|---|---|---|---|---|
| `id` | número | Código da proposta | `55012` | OK |
| `projetoId` | número | Projeto a que pertence | `10234` | OK |
| `projeto`, `titulo` | texto | Título (pode conter nome do cliente) | — | **Evitar** |
| `lead` | texto | Nome do cliente | — | **NUNCA exibir** |
| `leadEmail` | texto | E-mail do cliente | — | **NUNCA exibir** |
| `dataInclusao` / `dataAlteracao` | data/hora | Criação e última alteração | `"2026-10-05T10:00:00"` | OK |
| `aceita` | verdadeiro/falso | Cliente aceitou | `true` | OK |
| `vendedorNome` | texto | Vendedor | `"Vendedor A"` | OK (funcionário) |
| `preco`, `precoOriginal` | R$ | Preço da proposta (e o original) | `32500.00` | OK |
| `kwP` | kWp | Potência proposta | `5.4` | OK |
| `consumo`, `geracaoAnual`, `payBack`, `anoRetornoInvestimento` | número | Simulação: consumo, geração anual, retorno do investimento | `4.8` | OK |
| `statusProjeto`, `etapaProjeto`, `corEtapa`, `origem`, `projetoTipo` | texto | Situação do projeto no Groner | `"Contrato"` | OK |

### Venda (Groner) — `/api/raw/vendas`

| Campo | Tipo | Significado | Exemplo | Privacidade |
|---|---|---|---|---|
| `id` | número | Código da venda (igual ao do projeto na planilha de enriquecimento) | `10234` | OK |
| `nome` | texto | Nome da venda; **é o nome do cliente** | — | **NUNCA exibir** |
| `vendedor` | texto | Vendedor | `"Vendedor A"` | OK (funcionário) |
| `valorTotal` | R$ | Valor da venda | `31000.00` | OK |
| `valorComissao` | R$ | Comissão informada | `0` (quase sempre vazio) | OK |
| `dataVenda` | data | Dia da venda | `"2026-09-12"` | OK |
| `cicloVenda` | dias | Dias da criação até a venda | `120` | OK |
| `origemNome` | texto | Origem do lead | `"Indicação"` | OK |
| `statusNome`, `statusCor` | texto | Status da venda | `"Fechada"` | OK |
| `cidade`, `estado` | texto | Local (via planilha) | `"Campinas"`, `"SP"` | Cidade/UF OK agregados |
| `bairro` | texto | Bairro | — | **NUNCA exibir** |
| `fornecedor`, `placa`, `inversor` | texto | Kit (fornecedor, módulos, inversor) | `"Marca X"` | OK |
| `lucro`, `lucroServico` | R$ | Lucro informado (via planilha; muito incompleto) | `2952.00` | OK |

### Tarefa (Groner) — `/api/raw/tarefas`

| Campo | Tipo | Significado | Exemplo | Privacidade |
|---|---|---|---|---|
| `id` | número | Código | `9001` | OK |
| `titulo` | texto | Título da tarefa | `"Enviar contrato"` | Evitar (pode citar cliente) |
| `status` | texto | Situação | `"Em andamento"` | OK |
| `tipo`, `prioridade` | texto | Tipo e prioridade | `"Ligação"`, `"Alta"` | OK |
| `dataInclusao`, `dataInicial`, `dataEntrega`, `dataConclusao` | data/hora | Datas da tarefa; sem `dataConclusao` e com `dataEntrega` passada = atrasada | `"2026-10-30T18:00:00"` | OK |
| `atrasada` | verdadeiro/falso | Atrasada hoje | `true` | OK |
| `bloqueado` | verdadeiro/falso | Tarefa bloqueada | `false` | OK |
| `responsaveis` | lista de texto | Pessoas responsáveis | `["Pessoa B"]` | OK (funcionário) |
| `criadoPorNome` | texto | Quem criou | `"Pessoa C"` | OK (funcionário) |
| `projeto`, `projetoId`, `lead` | texto/número | Projeto e cliente vinculados | — | `lead` **NUNCA exibir**; `projeto` Evitar |

### Usina (SolarZ + relatório) — `/api/raw/usinas` → `usinas[]`

| Campo | Tipo | Significado | Exemplo | Privacidade |
|---|---|---|---|---|
| `id` | número ou vazio | Código na SolarZ (vazio nas não premium) | `3321` | OK |
| `nome` | texto | Nome da usina (**costuma ser o nome do cliente**) | — | **Evitar** |
| `cliente` | texto | Nome do cliente | — | **NUNCA exibir** |
| `fonte` | `"solarz"` ou `"relatorio"` | Premium (ao vivo) ou relatório de 11/09/2026 | `"solarz"` | OK |
| `potenciaKwp` | kWp | Potência instalada | `7.2` | OK |
| `totalInvestido` | R$ | Investimento do cliente | `38000` | Evitar |
| `concessionaria`, `classe`, `plano` | texto | Distribuidora, classe e plano | `"CPFL"`, `"Residencial"` | OK |
| `cidade`, `estado` | texto | Local | `"Campinas"`, `"SP"` | Cidade/UF OK agregados |
| `dataInstalacao` | data | Instalação | `"2025-03-10"` | OK |
| `mesAnoRecente` | texto | Mês de referência | `"setembro/2026"` | OK |
| `geracaoKwhMes`, `prognosticoKwhMes` | kWh | Geração e prognóstico do mês de referência | `820`, `900` | OK |
| `desempenhoMesPct`, `desempenho30dPct`, `desempenho12mPct`, `desempenhoMedio3mPct` | razão (0,91 = 91%) | Geração ÷ prognóstico; **são razões, multiplique por 100** | `0.91` | OK |
| `statusDesempenho` | texto | `Dentro do esperado`, `Atenção`, `Crítico` ou `Sem dado` | `"Atenção"` | OK |
| `statusMonitoramento` | texto | Farol bruto: `OK`, `ALERTA`, `CRITICO` ou outro | `"OK"` | OK |
| `mensal[]` | lista | 12 posições do ano: `mes`, `geracaoKwh`, `prognosticoKwh`, `desempenhoPct`, `parcial` | — | OK |
| `anoMensal` | número | Ano da série `mensal` | `2026` | OK |
| `energiaGeradaAcumuladaKwh` | kWh | Geração acumulada | `15400` | OK |
| `unidadesConsumidoras` | lista | Códigos de unidade consumidora | — | **NUNCA exibir** |
| `ticketsAbertos`, `ticketsAbertosPorTipo`, `ticketsAfetamDesempenho` | número/objeto | Chamados abertos | `1` | OK |
| `observacao` | texto | Nota sobre a origem do dado (ex.: "sem monitoramento premium — dados do último levantamento") | — | OK |
| `dadoEm` | data/hora | Quando a SolarZ foi lida | `"2026-10-29T06:50:00Z"` | OK |

### Projeto PIETA — `/api/raw/pieta/resumo` → `projects[]` (e `pieta/metricas`)

| Campo | Tipo | Significado | Exemplo | Privacidade |
|---|---|---|---|---|
| `projectId` | número | Código na PIETA | `88001` | OK |
| `status` | texto | Etapa/status (ex.: Projeto Aprovado, Enviado para a Distribuidora, Pendência nas Assinaturas, Finalizado, Cancelado) | `"Projeto Aprovado"` | OK |
| `clientName` | texto | Nome do cliente | — | **NUNCA exibir** |
| `power` | kWp | Potência | `7.2` | OK |
| `powerDistributor` | texto | Distribuidora | `"CPFL"` | OK |
| `createdAt` | data/hora | Criação | `"2026-08-10T12:00:00"` | OK |
| `lastStatusChange` | data/hora | Última mudança de status | `"2026-10-20T12:00:00"` | OK |
| `dueDate` | texto `dd/mm/aaaa` | Prazo informado pela PIETA | `"15/11/2026"` | OK |
| `message` | texto | Mensagem livre da PIETA | — | Evitar |
| Nível raiz do resumo: `document`, `companyName`, `socialName`, `phantasyName`, `userId` | texto | Documento e nome da própria empresa (ICF) | — | `document` **NUNCA exibir** |
| `pieta/metricas`: `cobertura`, `ativos`, `finalizados`, `prazoVencido`, `comPendencia`, `tempoPorEtapa[]`, `tempoDesdePagamento`, `alteracoes` | objetos | Métricas da base detalhada, já agregadas | — | `prazoVencido.projetos[].clientName` **NUNCA exibir** |
| Ficha do projeto (`/pieta/projeto/:id`): `mainContact`, `pendencies`, `statusTimeline[]`, `tempoTotalDias`, `projectValue`, `totalValue`, `inversors`, `solarPanels` | variado | Detalhe individual (consulta ao vivo à PIETA) | — | `mainContact.name` **NUNCA exibir** |

---

## 6. API para o Lovable consumir

### Situação atual e segurança

- **Não existe login no painel atual.** As rotas abaixo são **públicas** (aceitam qualquer origem) e sem chave: quem souber o endereço lê os dados.
- Produção: `https://groner-crm-dashboard-ten.vercel.app` (as rotas `/api/...`). Em desenvolvimento local o servidor roda na porta 3001.
- **Sugestão (sem implementar):** não deixar o navegador falar direto com essas rotas. Opções, da mais simples à mais robusta: (1) um **proxy do próprio app Lovable** (função de servidor/edge) que guarda uma chave e chama a API; (2) exigir uma **chave de API** de leitura nas rotas `/api/raw/*` (cabeçalho), só no proxy; (3) colocar o painel atrás de **login corporativo** (SSO). Em qualquer caso, a chave nunca vai para o código do navegador. Aproveitar para criar **rotas já agregadas** (hoje o painel baixa tudo e calcula no navegador) e para **remover do JSON** os campos pessoais da seção 5.

### Rotas de leitura usadas pelo painel

Todas são `GET` e devolvem JSON. Erro: `{ "error": "mensagem" }` com status 4xx/5xx. Nenhuma tem parâmetro: **filtros de ano, mês e vendedor são aplicados no navegador**, depois de baixar a lista inteira. O servidor guarda cada resposta por 10 minutos.

| Caminho | O que devolve | Tamanho aproximado hoje | Parâmetros |
|---|---|---|---|
| `/api/raw/projetos` | Lista de projetos (campos da seção 5) | ~5.900 registros, ~7,8 MB | nenhum |
| `/api/raw/propostas` | Lista de propostas | ~3.700 registros, ~2,6 MB | nenhum |
| `/api/raw/vendas` | Lista de vendas | 181 registros, ~90 KB | nenhum |
| `/api/raw/tarefas` | Lista de tarefas | ~1.250 registros, ~750 KB | nenhum |
| `/api/raw/usinas` | `{ usinas[], avisoIntegracaoSolarZ, origemDados }` (premium + relatório) | 140 usinas | nenhum |
| `/api/raw/pieta/resumo` | Resumo PIETA com `projects[]` | 135 projetos | nenhum |
| `/api/raw/pieta/metricas` | Métricas agregadas da base detalhada | ~2,5 KB | nenhum |
| `/api/raw/pieta/projeto/:projectId` | Ficha de um projeto (consulta ao vivo; só id numérico) | 1 projeto | `projectId` no caminho |
| `/api/sync/groner/status` | Horário e resultado da última carga de cada entidade (`projetos`, `propostas`, `vendas`, `tarefas`) | pequeno | nenhum |
| `/api/health` | `{ "ok": true }` | mínimo | nenhum |

Existem também `/api/summary` (resumo antigo; **o painel atual não usa**), `/api/raw/usinas/resumo-relatorio`, `/api/engenharia` (Engenharia, fora da interface) e `/api/deals/download` (exportação assinada). Fora do escopo do redesenho.

### Exemplos curtos (anonimizados)

`GET /api/raw/vendas` — lista de objetos:

```json
[
  { "id": 10234, "nome": "(cliente — não exibir)", "vendedor": "Vendedor A", "valorTotal": 13005.0,
    "valorComissao": 0, "dataVenda": "2026-09-12", "cicloVenda": 120, "origemNome": "Indicação",
    "statusNome": "Fechada", "cidade": "Campinas", "estado": "SP", "lucro": null }
]
```

`GET /api/raw/projetos` (campos usados nos indicadores):

```json
[
  { "id": 10234, "funil": "04. FUNIL DE VENDAS SOLAR", "etapa": "Proposta enviada",
    "vendedorResponsavel": "Vendedor A", "dataInclusao": "2026-10-05T14:20:00",
    "dataUltimaAtualizacao": "2026-10-20T09:10:00", "diasSemAtualizacao": 9,
    "valorVenda": null, "valorPrePropostaAceita": 32500.0, "perda": false,
    "kwp": 5.4, "origemLead": "Indicação", "estado": "SP" }
]
```

`GET /api/raw/propostas`:

```json
[
  { "id": 55012, "projetoId": 10234, "dataInclusao": "2026-10-05T10:00:00", "dataAlteracao": "2026-10-06T08:00:00",
    "aceita": true, "vendedorNome": "Vendedor A", "preco": 32500.0, "kwP": 5.4, "etapaProjeto": "Contrato" }
]
```

`GET /api/raw/tarefas`:

```json
[
  { "id": 9001, "status": "Em andamento", "dataEntrega": "2026-10-30T18:00:00", "dataConclusao": null,
    "atrasada": false, "responsaveis": ["Pessoa B"], "prioridade": "Alta", "bloqueado": false }
]
```

`GET /api/raw/usinas`:

```json
{
  "usinas": [
    { "id": 3321, "fonte": "solarz", "potenciaKwp": 7.2, "estado": "SP",
      "statusDesempenho": "Atenção", "desempenhoMedio3mPct": 0.64, "desempenho30dPct": 0.7, "desempenho12mPct": 0.82,
      "statusMonitoramento": "OK", "geracaoKwhMes": 820, "prognosticoKwhMes": 900, "anoMensal": 2026,
      "mensal": [ { "mes": "Set", "geracaoKwh": 820, "prognosticoKwh": 900, "desempenhoPct": 0.91 } ] }
  ],
  "avisoIntegracaoSolarZ": null,
  "origemDados": { "usinasSolarz": 59, "usinasRelatorio": 81, "solarzAtualizadoEm": "2026-10-29T06:50:00Z",
    "relatorioExtraidoEm": "2026-09-11", "ticketsDisponiveis": true, "ticketsAbertos": 3,
    "farolHistorico": [ { "data": "2026-10-28", "total": 59, "contagens": { "Normal": 52, "Com alerta": 6, "Crítico": 1, "Desconhecido": 0 } } ] }
}
```

`GET /api/raw/pieta/resumo`:

```json
{ "projectsQuantity": 135,
  "projectsForPhase": { "Projeto Aprovado": 12 },
  "projects": [ { "projectId": 88001, "status": "Projeto Aprovado", "power": 7.2, "powerDistributor": "CPFL",
    "createdAt": "2026-08-10T12:00:00", "lastStatusChange": "2026-10-20T12:00:00", "dueDate": "15/11/2026" } ] }
```

`GET /api/raw/pieta/metricas`:

```json
{ "vazio": false, "atualizadoEm": "2026-10-29T13:29:51Z",
  "cobertura": { "armazenados": 6, "totalNoResumo": 135, "restantes": 129 },
  "ativos": 5, "finalizados": 1, "prazoVencido": { "quantidade": 0 },
  "tempoPorEtapa": [ { "etapa": "Projeto Aprovado", "projetos": 5, "mediaDias": 26.8 } ],
  "tempoDesdePagamento": { "finalizados": { "projetos": 1, "mediaDias": 133 } } }
```

`GET /api/sync/groner/status`:

```json
{ "configured": true,
  "entities": { "vendas": { "ok": true, "finishedAt": "2026-10-29T07:13:13Z", "activeTotal": 181 },
                "projetos": { "ok": true, "sourceUpdatedAt": "2026-10-29T13:29:40Z", "activeTotal": 5920 } } }
```

(O painel usa `sourceUpdatedAt`, ou `finishedAt`, ou `lastSuccessfulRunAt`, nesta ordem, como "atualizado em".)

### O que NÃO é para o navegador

- **Rotas de sincronização** (`/api/sync/groner/:entidade/batches`, `/changes`, `/cursor`, `/finalize`, `/completa`, `/projetos/tick`, `/pieta`, `/solarz`): servem as cargas automáticas (agendador, n8n), exigem chave própria de sincronização e **gravam** no banco. O painel só usa a rota de leitura `/status`.
- **MCPs** (servidores de ferramentas para assistentes de IA, não para páginas web): `/mcp` (Groner) e `/mcp/solarz` (SolarZ). Exigem chave de acesso. O da **SolarZ é somente leitura** (11 ferramentas: resumo do parque, listar usinas, detalhe, geração mensal e diária, relatório por período, UCs, tickets, farol, potência, assinaturas). O do **Groner**, pelo que o código lista, **também expõe ferramentas de criar e editar** (leads, projetos, tarefas, vendas, propostas): "somente leitura" **não confirmado** no Groner; use-o só em contexto controlado de IA, nunca no navegador.

---

## 7. Números de referência de hoje

Para testar o visual com dados reais. Agregados, sem dado pessoal. Obtidos em **29/10/2026 (por volta das 16h, Brasília)** a partir das rotas locais que leem do Neon e do cálculo do próprio painel (filtro padrão: ano 2026, mês 10, todos os vendedores). A base de comparação segue as regras da seção 3.0. A atualização de 5 minutos do Groner está pausada, então os projetos refletem 29/10/2026 10:29.

**Tamanho das bases no banco (29/10/2026)**

| Base | Registros ativos | Última carga (UTC) |
|---|---|---|
| Projetos | 5.920 | 29/10/2026 13:29 (última atualização) |
| Propostas | 3.666 | 29/10/2026 06:30 |
| Tarefas | 1.246 | 29/10/2026 07:00 |
| Vendas | 181 | 29/10/2026 07:13 |

**Visão Geral, Vendas e Financeiro — mês de outubro/2026 (em curso, 01/10 a 29/10; comparado a 01/09 a 29/09)**

| Indicador | Outubro até 29/10 | Período anterior (01/09 a 29/09) |
|---|---|---|
| Projetos ativos (hoje) | 2.011 | n/a |
| Projetos novos (leads) | 256 | 121 (+112%) |
| Parados há mais de 30 dias | 153 de 438 (35%) | n/a |
| Potência em carteira | 1.409,6 kWp (134 de 232 projetos com kWp) | n/a |
| Valor em carteira (funis 06 a 11) | R$ 7.445.237 em 232 projetos | n/a |
| Propostas criadas / aceitas | 60 / 29 | 125 / 71 |
| Taxa de aceite | 48% | 57% (−8 p.p.) |
| Valor em propostas aceitas | R$ 4.203.783 (29 projetos) | R$ 7.717.742 |
| Nº de vendas / valor vendido | 0 / R$ 0 | 8 / R$ 104.044 |
| Tarefas abertas / atrasadas | 236 / 212 (90% das abertas) | n/a |
| Aceitas que viraram venda | 7% | 8% |

**Setembro/2026 fechado (comparado a 01/08 a 30/08)**

| Indicador | Setembro | Agosto |
|---|---|---|
| Nº de vendas / valor vendido | 8 / R$ 104.044 | 7 / R$ 116.969 |
| Ticket médio | R$ 13.005 | R$ 16.710 |
| Venda mediana / maior venda | R$ 12.052 / R$ 25.034 | R$ 15.643 / R$ 28.279 |
| Ciclo médio de venda | 242 dias | 153,3 dias |
| Propostas por venda | 15,9 | 26,7 |
| Vendedores com venda / com proposta | 2 / 3 | 4 / 4 |
| Peso do maior vendedor | 50% | 57% |
| Propostas criadas / aceitas / taxa | 127 / 72 / 57% | 187 / 118 / 63% |
| Valor em propostas aceitas | R$ 7.761.109 (72 projetos) | R$ 3.825.314 |
| Aceitas ainda sem venda | R$ 7.347.403 (66 projetos) | R$ 3.393.016 |

**Ano de 2026 até 29/10 (comparado a 01/01 a 29/10/2025)**

| Indicador | 2026 | 2025 (mesmo trecho) |
|---|---|---|
| Nº de vendas / valor vendido | 97 / R$ 1.597.343 | 26 / R$ 739.982 |
| Ticket médio | R$ 16.467 | R$ 28.461 |
| Propostas criadas / aceitas / taxa | 1.334 / 602 / 45% | 935 / 319 / 34% |
| Valor em propostas aceitas | R$ 37.897.489 | R$ 14.611.690 |
| Lucro registrado | R$ 2.952, em 1 venda (1% das vendas informam lucro) | R$ 40.418 (35% das vendas) |
| Vendedores com venda | 10 | 7 |

**Série mensal de valor vendido (R$ / nº de vendas):** nov/25 34.747/3 · dez/25 184.461/5 · jan/26 338.561/24 · fev/26 146.101/6 · mar/26 64.306/2 · abr/26 103.692/4 · mai/26 535.428/37 · jun/26 77.437/2 · jul/26 63.876/4 · ago/26 163.898/10 · set/26 104.044/8 · out/26 0/0 (incompleto).

**Série mensal de propostas criadas / aceitas:** nov/25 132/32 · dez/25 68/17 · jan/26 156/40 · fev/26 107/23 · mar/26 98/38 · abr/26 113/36 · mai/26 237/123 · jun/26 147/65 · jul/26 96/55 · ago/26 193/121 · set/26 127/72 · out/26 60/29.

**Funil de projetos ativos (hoje), por funil:** 01: 516 · 02: 104 · 03: 853 · 04: 183 · 05: 23 · 06: 78 · 07: 1 · 08: 28 · 09: 3 · 10: 41 · 11: 81 · 13: 63 · 14: 32 · 15: 2 · 17: 3. **Por categoria:** Aquisição de leads 1.473 · Vendas 183 · Financeiro/crédito 102 · Engenharia/compras 31 · Homologação/instalação 122 · Pós-venda/suporte/garantias 100.

**Carteira financeira (hoje):** funil 05 R$ 1.866.737 (23 projetos) · funil 06 R$ 2.891.364 (78) · funil 07 aguardando pagamento R$ 0, pagamento realizado R$ 1.050 (1) · funil 08 R$ 2.085.479 (28) · funil 09 R$ 83.488 (3) · funil 10 R$ 578.530 (41) · funil 11 R$ 1.805.326 (81) · total 06 a 11: R$ 7.445.237.

**Outros:** 10 vendedores com projeto ativo; UF dos projetos ativos: "não informado" 1.370, SP 332, RS 79, SC 35, MG 33; origem dos leads novos de outubro (7 origens): maior origem 213 projetos.

**Alertas ativos em 29/10/2026:** Visão Geral: 212 tarefas atrasadas (90% das abertas, Crítico); −52% em propostas criadas (60 contra 125, Crítico); 153 projetos parados (Acompanhar). Vendas: −100% no valor vendido (R$ 0 contra R$ 104 mil, Crítico).

**Usinas (informado pelo diretor; relatório de 11/09/2026 e carga da SolarZ):** 140 usinas, 59 premium e 81 não premium; farol **Normal 52 · Com alerta 6 · Crítico 1**. Os demais números de usinas (kWp, geração, desempenho, críticas) **não foram coletados nesta rodada**, porque a rota de usinas faz uma chamada ao vivo à SolarZ; peça-os ao painel local quando precisar.

**Homologação / PIETA (base detalhada, 29/10/2026 10:29 Brasília):** 135 projetos no resumo; detalhe carregado de **6 (4%)**; entre esses 6: 5 em andamento, 1 finalizado, 0 com prazo vencido, 3 com pendência; tempo médio desde o pagamento: 133 dias (1 finalizado) e 57,8 dias (5 em andamento); etapas com tempo médio: Projeto Pausado 35 dias (1 projeto), Projeto Aprovado 26,8 dias (5), Pendência nas Assinaturas 23,3 dias (4), Enviado para a Distribuidora 15 dias (1). **Esses tempos são de uma amostra muito pequena: o visual deve mostrar a cobertura ao lado.** Os números de projetos por status (resumo ao vivo da PIETA) não foram coletados nesta rodada.

---

## 8. Pontos de atenção de UX e briefing

### O que o diretor reclamou

- **"Horrível de entender."** Muitas tabelas densas, siglas e termos técnicos (funil 05, p.p., "posição atual"). A definição fica escondida num ícone "i".
- **"Sem achismo."** Todo número precisa de fonte, fórmula e data de atualização visíveis, e não pode haver selo sem regra. Hoje as regras de situação estão em evolução (seção 3 e ressalva).
- **"Sem dados inúteis."** Cortar o que não leva a decisão: "Maior venda", "Prognóstico do mês", linhas só informativas, colunas técnicas (marco, momento).
- **"Nomenclatura misturada."** Ex.: "Aceitas", "propostas aceitas", "aceitas que viraram venda"; "Homologação" é o nome da aba (PIETA) e também o funil 10 do Groner; "Financeiro" é a aba e também o funil 07; "Vendas" é a aba e o funil 04. O nome de cada área e de sua fonte deve ser fixo e único.
- **"Número em cada gráfico."** Todo gráfico precisa mostrar o valor em cada barra e ponto, sem exigir passar o mouse.

### Lacunas atuais

- **Financeiro com dado limitado:** lucro e comissão quase vazios (1 venda com lucro em 2026), sem contas a receber, fluxo de caixa ou inadimplência; é basicamente propostas aceitas + valor parado por funil. Não existe alerta nesta aba.
- **Abas sem comparação possível:** Usinas e Homologação são só posição de hoje (exceto geração contra o mês anterior e "finalizados no mês"). Não há histórico (a SolarZ guarda o histórico diário do farol, mas nenhum gráfico o usa), nem meta.
- **Sem metas:** nada diz o que seria "bom" para vendas, propostas ou carteira; a situação depende só de variação contra o período anterior.
- **Base de comparação frágil:** comparar o mês em curso com o mesmo trecho do mês anterior gera "−100%" no início do mês e variações grandes em bases pequenas (poucas vendas por mês).
- **Dados incompletos que o visual deve admitir:** UF "não informado" em 1.370 projetos; kWp ausente em 98 de 232 projetos da carteira; 81 de 140 usinas sem monitoramento; só 6 de 135 projetos PIETA com detalhe; tarefas atrasadas em 90% (possível acúmulo de tarefas antigas sem baixa).
- **Carga pesada:** o painel baixa ~7,8 MB de projetos e calcula tudo no navegador; um desenho novo deve pedir uma API agregada.
- **Atualização:** o Groner está sem atualização a cada 5 minutos até 01/11/2026; mostrar a hora real do dado em cada aba (hoje é a mais antiga entre as fontes da aba).
- **Privacidade:** as telas de detalhe hoje mostram nomes de clientes (extrato de vendas, usinas, PIETA); o redesenho deve usar identificadores anônimos ou omitir.
- **Inconsistências a limpar:** regra de "Projetos parados" diferente entre tabela e alerta; o cabeçalho da Visão Geral soma fontes mas só mostra a mais antiga.
- **Acessibilidade:** manter ícone + texto na situação (não só cor), contraste nos dois temas e tabelas navegáveis por teclado (já existem hoje).

### Sugestão de briefing para colar no Lovable

> **Produto:** painel de gestão da ICF Energy (empresa de energia solar) para a **diretoria**, que lê em poucos minutos, sem treinamento, e decide. Em português do Brasil, valores em R$ e datas dd/mm/aaaa (horário de Brasília).
> **Abas:** Visão Geral, Vendas, Financeiro, Usinas, Homologação (nessa ordem). Cada aba abre com: nome, fonte do dado e "atualizado em"; até 3 alertas; 4 a 6 indicadores-chave com variação contra o período anterior; gráficos; e, no fim, um detalhe em tabela.
> **Filtros:** Ano, Mês e Vendedor valem em Visão Geral, Vendas e Financeiro; Usinas e Homologação mostram só a posição de hoje.
> **Princípios:** (1) clareza antes de densidade: um assunto por bloco, poucos números, os que levam a decisão; (2) sem achismo: todo número mostra de onde vem, como é calculado e qual a data do dado, em linguagem de negócio; (3) todo gráfico mostra o número em cada barra ou ponto, sem precisar passar o mouse; (4) um nome único para cada coisa em todas as telas; (5) situação sempre com ícone + texto + cor (OK, Atenção, Crítico) e regra escrita; (6) dados faltantes aparecem como "sem dado" com explicação, nunca zero enganoso.
> **Visual:** verde #01C38E, azul-marinho #132D46 e cinza #F4F4F4; temas claro e escuro; responsivo.
> **Restrições:** nunca exibir CPF, e-mail, telefone, endereço, CEP, latitude/longitude nem nome de cliente. Não há login hoje. Os dados vêm **apenas** da API descrita em `docs/INDICADORES-DASHBOARD.md` (seção 6), via proxy com chave guardada no servidor; use os números da seção 7 para testar o visual.
