# Manual do desenvolvedor — Painel ICF Energy (Groner CRM, Pieta e SolarZ)

> Para quem vai **manter ou alterar** este sistema. Leia as seções 1 a 4 antes de mexer em qualquer coisa:
> elas explicam como os dados chegam ao painel e quais limites externos (Groner, Vercel) mandam no desenho.
> As demais seções são de consulta.
>
> Estado do código descrito: **30/11/2026**. Ao mudar algo que este manual descreve, atualize o manual no mesmo commit.

---

## Sumário

1. [O que é o sistema](#1-o-que-é-o-sistema)
2. [Arquitetura em uma página](#2-arquitetura-em-uma-página)
3. [Onde mora cada coisa (pastas e arquivos)](#3-onde-mora-cada-coisa)
4. [Como os dados chegam ao painel (o ciclo de atualização)](#4-como-os-dados-chegam-ao-painel)
5. [O banco de dados](#5-o-banco-de-dados)
6. [O servidor (backend)](#6-o-servidor-backend)
7. [As telas (frontend)](#7-as-telas-frontend)
8. [Sistemas externos e seus limites](#8-sistemas-externos-e-seus-limites)
9. [Servidores MCP (acesso pelo Claude)](#9-servidores-mcp)
10. [Ambiente local: instalar, rodar e testar](#10-ambiente-local)
11. [Variáveis de ambiente](#11-variáveis-de-ambiente)
12. [Deploy, GitHub Actions e agendamentos](#12-deploy-github-actions-e-agendamentos)
13. [Receitas: como fazer as alterações mais comuns](#13-receitas)
14. [Operação e diagnóstico de problemas](#14-operação-e-diagnóstico)
15. [Regras de ouro e armadilhas conhecidas](#15-regras-de-ouro-e-armadilhas)
16. [Documentos relacionados](#16-documentos-relacionados)
17. [Glossário](#17-glossário)

---

## 1. O que é o sistema

Um **painel web de gestão da ICF Energy** (energia solar) que junta, numa tela só, dados de três sistemas:

| Sistema | O que é | O que o painel usa |
|---|---|---|
| **Groner CRM** | CRM comercial e operacional. Cada cliente/obra é um **card** (projeto) que anda por **funis** e **etapas**. | Projetos, propostas (pré-propostas), vendas, tarefas. É a fonte principal. |
| **Pieta (PIEP)** | Empresa parceira que faz a homologação/projeto elétrico. | Chamados e prazos (SLA de atendimento). |
| **SolarZ** | Plataforma de monitoramento das usinas solares instaladas. | Usinas, geração, desempenho, farol, tickets. |

**Endereços**

| O quê | Onde |
|---|---|
| Painel em produção | https://groner-crm-dashboard-ten.vercel.app |
| Repositório | https://github.com/ICFENERGY/Gronner-CRM---Dashboard (branch principal: `main`) |
| Hospedagem | Vercel, projeto `groner-crm-dashboard` (todo push em `main` publica sozinho) |
| Banco | Postgres do Supabase, schema `groner_painel`, tabela única `"DASHBOARD-GRONNER-CRM"` |

**Abas do painel**

| Aba | Endereço | Para quem / o que mostra |
|---|---|---|
| Visão Geral | `/` | Dashboard geral e Visão Executiva por etapa (funis, cards por mês, geografia). |
| Vendas | `/#vendas` | Vendas fechadas (filtros Ano, Mês, Status, Vendedor, Cliente; indicadores, roscas, mapa, extrato, metas) e, no mesmo padrão, o Funil de Vendas: indicadores Em negociação, Propostas aceitas e Ganhos sem venda, roscas Etapas e Previsão de Fechamento e o Extrato · Funil de Vendas. O Extrato geral tem o botão **Baixar Excel** (as vendas com os filtros e a ordem da tabela). |
| Operação Comercial | `/#comercial` | Cadência comercial no modelo do "Painel Gestão Comercial": Prospecção → Qualificação → Proposta → Fechamento → Expansão, com a cobertura de cada indicador (dado direto / aproximação / sem dado), funil de conversão, entrada de leads e propostas por mês, vendas por mês, cadência parada (D1 a D7), motivos de perda e funis por canal e por vendedor. Filtros em caixa (ano, mês, semana e dia de entrada, canal, segmento, vendedor) e atalhos de período (hoje, ontem, esta semana, semana passada, este mês, mês passado, este ano). Quadro "Arquitetura por semana e por dia": os 15 indicadores por semana ou dia de entrada do lead e a Produção (contatos, reuniões, qualificações, propostas, vendas e perdas na data de cada acontecimento; mudanças de status datadas pelo histórico da sincronização), com Excel. Base: projetos sincronizados + propostas + vendas (`server/operacaoComercial.js`, rota `/api/indicadores/operacao-comercial`), sem nome nem contato do cliente. Filtros de Canal e Tipo de negócio pelas regras de `shared/segmentacao.js`, filtro de Origem (origem do lead no Groner) e lista "Cards do filtro por vendedor" (código, nome do card, etapa, funil, situação, valores e datas; nome vem de `/api/indicadores/operacao-comercial/cards`, carregada à parte, e card salvo com telefone/e-mail no nome aparece como "(contato sem nome)"), com Excel. Botão "Metas" (editor em `public/ui/metas-comerciais.js`; gravação em `/api/indicadores/metas-comerciais/:ano` com o código das metas, `METAS_TOKEN`; regras em `server/metasComerciais.js`), meta de referência em cada indicador da arquitetura e quadro "Metas × realizado" (arquitetura, canal, tipo de negócio e vendedor — metas de vendedor lidas de `/api/indicadores/metas-vendedores/:ano`, as mesmas da aba Vendas). |
| Funil de Vendas Solar | `/#funil04` | Página própria no layout da página "Funil de Vendas" do Power BI: cards do funil 04 em negociação (e perdidos), com Tipo de projeto, Tipo de Negócio, Status, Negócios por analista, Previsão de Fechamento (rosca e cascata), Cidades (bolhas pela latitude/longitude do card), Cards Abertos por Mês, Calendário de previsão, Tarefas em andamento e Extrato Geral. Todo quadro tem o botão ⤢ **Expandir** (modo foco: o quadro ocupa a tela; fecha no ✕, Esc ou clique fora). O iframe pede ao painel `{ tipo: 'foco' }` para ocupar a tela visível (`IndicadoresFrame`). O mapa **Cidades** pinta os estados pela quantidade de cards, aproxima nas cidades ou num estado clicado e lista as cidades (cards, propostas aceitas e valor). Filtros de Canal, Tipo de negócio e Origem (regras em `shared/segmentacao.js`: canal pela origem do lead; B2B = CNPJ, B2C = CPF, Residência até R$ 35 mil e Alto Padrão acima). "Comparativo por Tipo de Projeto": cards em negociação por tipo de negócio (B2C Residência, B2C Alto Padrão, B2B Varejo; Grandes Contas acima de R$ 700 mil, fora do %), com objetivo do mix (15/25/60%) e desvio. "Resultado do funil": ganhos, ticket, em negociação, aceitas, previsão 30 dias e vencida, funil por etapa e tabelas por vendedor e por canal. Botão "Metas"; objetivo do mix e meta de funil do mês vêm das Metas comerciais (padrão 15/25/60% se não houver), com cobertura da meta; tabela por vendedor com a meta prevista do mês e a cobertura. |
| Mapa Regional | `/#mapa` | Experts e licenciados da planilha "mapa REGIONAL" (aba "Expert Licenciados Adesão Geral"): filtros em caixa (Turma Energy, Turma Expert, Comercial, Região, Estado, Cidade, Origem, Diamont, Prova), indicadores, **mapa interativo** (Leaflet + OpenStreetMap; bolhas por cidade ou por estado, resumo ao clicar e "Filtrar por esta cidade"), barras e tabelas que filtram com um clique, e ⤢ em cada quadro (`public/ui/expandir.js`). Só dados **sem identificação**: nome, e-mail e telefone não entram (site e repositório públicos). Base: `node --env-file=.env scripts/importar-mapa-regional.mjs "<planilha.xlsx>"` grava a entidade `mapa_regional` (regras em `server/mapaRegional.js`; coordenadas do IBGE em `shared/municipios-br.json`). A planilha nunca vai para o Git (`docs/*.xlsx` no `.gitignore`). |
| Gestão de Usinas | `/#usinas` | Mapa e indicadores das usinas (SolarZ), farol diário. A lista completa tem o botão **Baixar Excel** com todas as usinas (sem os filtros). |
| Engenharia | `/#engenharia` | Gestão diária (cards com problema + ação combinada), Acordos do dia, Colaboradores, Resumo por funil. |
| Engenharia · Propostas | `/#propostas` | Controle das propostas criadas por engenheiro e por dia (relatório de propostas do Groner): período, status, vendedor, engenheiro, cliente; valores, tipo do negócio, modelo de inversor e placas. A Visão detalhada tem o botão **Baixar Excel** (as propostas filtradas, com as colunas da tabela e a linha Total). |
| Custos de licenças | link (não é aba) | Botão no topo que abre o ICF Custo (https://icfcusto.vercel.app/#inicio, repositório ICFENERGY/Custos-valores) numa nova guia; o endereço antigo `/#custos` também leva para lá. Definido em `src/App.tsx` (`href` no item da aba; o `Layout` desenha um link em vez de botão). A página espelho `/custos` e a rota `/api/custos-licencas` (`server/custosLicencas.js`) continuam publicadas, mas fora do menu. |
| Engenharia - Pieta | `/#pieta` | SLA de atendimento dos chamados da Pieta. O quadro "Clientes com chamados em aberto" tem o botão **Baixar Excel** (aba com os chamados em aberto, por etapa, e aba com o resumo por etapa, com os filtros da tela). |

---

## 2. Arquitetura em uma página

```
                 ┌──────────────── SISTEMAS EXTERNOS ────────────────┐
                 │  Groner CRM API     Pieta API       SolarZ API    │
                 └───────▲─────────────────▲───────────────▲─────────┘
                         │ leitura (e algumas escritas: tarefa/comentário no card)
                         │
   ┌─────────────────────┴───────────── QUEM BUSCA OS DADOS ─────────────────────────────┐
   │  1. Vercel Cron (vercel.json) ─────────► /api/sync/groner/completa/*, /pieta, /solarz │
   │  2. GitHub Actions sync-base / sync-tick ► /api/sync/groner/projetos/tick, /vendas    │
   │  3. GitHub Actions carga-* ────────────► scripts/*.mjs (gravam direto no banco)       │
   └─────────────────────┬────────────────────────────────────────────────────────────────┘
                         │ grava (lotes + publicação atômica)
                         ▼
          ┌──────────────────────────────────────────┐
          │ Postgres (Supabase)                       │
          │ schema groner_painel                      │
          │ tabela "DASHBOARD-GRONNER-CRM"            │
          └──────────────────────┬───────────────────┘
                                 │ só leitura (o painel NUNCA lê o Groner ao vivo)
                                 ▼
          ┌──────────────────────────────────────────┐
          │ Backend Express (server/app.js)           │  na Vercel: 1 função, api/index.js
          │ /api/indicadores/*  /api/raw/*  /api/...  │  cache em memória de 2 min
          └──────────────────────┬───────────────────┘
                                 │ JSON
                                 ▼
          ┌──────────────────────────────────────────┐
          │ Navegador                                 │
          │ Casca React (src/)  ── iframes ──►        │
          │   /indicadores/index.html (HTML+JS puro)  │  Visão Geral, Vendas, Engenharia
          │   /pieta/index.html                       │  Pieta
          │   React MapaUsinas                        │  Gestão de Usinas
          └──────────────────────────────────────────┘
```

**As três ideias que explicam quase tudo:**

1. **O painel lê só do banco.** As telas nunca chamam o Groner. Quem fala com o Groner são as rotinas de carga. Isso
   protege o token (que tem permissão de administrador) e respeita o limite de leituras do Groner.
2. **A carga grava em lotes e só publica no fim.** Uma carga interrompida nunca deixa o painel pela metade: os
   lotes ficam guardados à parte e só viram dado oficial quando todos chegam (função SQL `dashboard_crm_finalizar`).
3. **Tudo cabe em 60 segundos ou roda fora da Vercel.** A função da Vercel morre aos 60 s. O que é maior que isso
   roda no GitHub Actions (scripts em `scripts/`) e grava direto no banco.

---

## 3. Onde mora cada coisa

```
groner-mcp/
├── api/                    Pontos de entrada das funções da Vercel
│   ├── index.js            → o backend inteiro (importa server/app.js)
│   ├── mcp.js              → MCP do Groner (/mcp)
│   └── mcp-solarz.js       → MCP da SolarZ (/mcp/solarz)
├── server/                 Backend Express (Node, JavaScript ESM)
│   ├── app.js              Monta o Express: rotas /api/*, caches, ligação dos routers
│   ├── index.js            Sobe o servidor local (porta 3001)
│   ├── syncRoutes.js       /api/sync/groner/* — cargas (completa, tick, lotes, status)
│   ├── syncTick.js         Atualização incremental de projetos (só o que mudou)
│   ├── syncStore.js        Escolhe o armazenamento e define a interface (upsertBatch, finalize, load, status)
│   ├── pgSyncStore.js      Implementação em Postgres (a usada em produção)
│   ├── supabaseSyncStore.js / supabaseRest.js   Implementação via API REST do Supabase (alternativa)
│   ├── pgSql.js            Conexão Postgres, DB_SCHEMA, certificado (dbCa.js)
│   ├── sqlSchema.js        Gera o SQL da tabela/funções para um schema
│   ├── gronerClient.js     Cliente HTTP do Groner (paginação, tentativas, 429)
│   ├── mappers.js          Allowlist de campos: bruto do Groner → registro do painel
│   ├── sanitize.js         Remove qualquer campo com cara de senha/token
│   ├── enrichment.js       Cidade/estado/kit vindos de planilhas antigas (server/data/*.json)
│   ├── indicadores.js      Monta cards / eng_resumo / sales para public/indicadores
│   ├── indicadoresRoutes.js /api/indicadores/* (inclui Engenharia: gestão, ações, acordos, colaboradores, metas)
│   ├── engenhariaGestao.js Regras da Gestão diária (problema, plano, natureza da etapa, SLA)
│   ├── gronerAcoes.js      Escreve no Groner: tarefa + comentário no card (ação combinada / atraso)
│   ├── engenharia*.js      Versão anterior da Engenharia (Pauta/Painel, /api/engenharia)
│   ├── pieta*.js           Cliente, carga gradual, SLA e métricas da Pieta
│   ├── solarz*.js          Cliente, carga diária, métricas, plano B ao vivo e MCP da SolarZ
│   ├── deals.js / dealsRoutes.js   Exportação "Deals" (.xlsx) sob demanda, link assinado
│   ├── vendasDetalhe.js    Completa vendas com o detalhe (liga a venda ao card)
│   ├── cache.js            Cache em memória com validade
│   └── data/               JSONs estáticos: SLA das etapas, enriquecimento, histórico do farol, CA do banco
├── shared/                 Código usado pelo servidor E pelas telas
│   ├── gronerFunis.js      Catálogo de funis do Groner (categoria, rótulo, cor, ordem)
│   └── engenharia.js       16 marcos da Engenharia, prazos propostos, "como resolver"
├── src/                    Casca React + TypeScript (Vite, Tailwind)
│   ├── App.tsx             Abas e roteamento por #hash
│   ├── components/         Layout, IndicadoresFrame (iframe), ProximaAtualizacao (faixa), tema
│   ├── pages/ features/    Gestão de Usinas (MapaUsinas, FarolDiario), cálculos
│   ├── api/                Cliente das rotas /api/raw/*
│   └── lib/                Utilitários (datas, formatos, horários de atualização)
├── public/                 Arquivos servidos como estão
│   ├── indicadores/        Painel em HTML + JS puro (Visão Geral, Vendas, Engenharia)
│   │   ├── index.html      Dashboard, Visão Executiva, Vendas, Resumo por funil (d3)
│   │   ├── shim.js         Ponte: carrega /api/indicadores/* e metas
│   │   ├── gestao.js       Aba Gestão diária
│   │   ├── acordos.js      Aba Acordos do dia
│   │   ├── colaboradores.js Aba Colaboradores
│   │   └── funil-vendas.js Aba Vendas: indicadores, roscas e extrato do Funil de Vendas
│   ├── funil04/index.html  Aba Funil de Vendas Solar (layout do Power BI "Funil de Vendas")
│   ├── propostas/index.html Aba Engenharia · Propostas (propostas por engenheiro e dia)
│   └── pieta/index.html    SLA de atendimento da Pieta
├── scripts/                Rotinas de linha de comando (rodam local ou no GitHub Actions)
├── neon/ supabase/         SQL da tabela única e das funções dashboard_crm_*
├── n8n/dashboard-sync/     Fluxos antigos do n8n (substituídos pelo tick próprio; mantidos como referência)
├── test/                   Testes (node --test), banco simulado com PGlite
├── docs/                   Documentação (este manual e os específicos)
├── .github/workflows/      Agendamentos e cargas no GitHub Actions
├── vercel.json             Funções, crons e redirecionamentos da Vercel
└── vite.config.ts          Build do front; em dev, /api → localhost:3001
```

> **Fora do Git (de propósito):** `mcp-server/` (MCP local antigo), `.env`, `.claude/`, `docs/data_*.json`,
> `conversa-claude-codex/anexos/` (têm dados de clientes). Veja `.gitignore`.

---

## 4. Como os dados chegam ao painel

### 4.1 As rotinas de atualização

| Rotina | Onde está | Quando (Brasília) | O que faz |
|---|---|---|---|
| **Agendamento no banco (pg_cron)** | Supabase, tarefas `painel-base-*`; configurado por `scripts/configurar-agendamento-supabase.mjs` | 06:00, 09:00, 12:00, 15:00, 19:00 (no minuto exato) | **É "a atualização da base"** que a faixa do painel mostra. hh:00 tick de projetos; hh:02 carga completa de vendas; hh:04 segundo tick (termina o que ficou pendente). |
| sync-base (reserva) | `.github/workflows/sync-base.yml` | mesmos horários, quando o GitHub dispara | Mesmas chamadas. Ficou só como reserva: o agendador do GitHub atrasa e às vezes não dispara. Rodar de novo não faz mal (só grava o que mudou). |
| sync-tick | `.github/workflows/sync-tick.yml` | agendado a cada 5 min (o GitHub executa bem menos) | Chama `/api/sync/groner/projetos/tick`: só os cards que mudaram + um pouco da Pieta. |
| **carga-propostas** | `.github/workflows/carga-propostas.yml` | 01:00 | Carga completa das propostas (~3,8 mil, leva ~6 min). |
| Vercel Cron — tarefas | `vercel.json` | 03:20 | `/api/sync/groner/completa/tarefas` |
| Vercel Cron — vendas | `vercel.json` | 03:30 | `/api/sync/groner/completa/vendas` |
| Vercel Cron — Pieta | `vercel.json` | 03:40 | `/api/sync/groner/pieta` (detalhes aos poucos) |
| Vercel Cron — SolarZ | `vercel.json` | 03:50 | `/api/sync/groner/solarz` |
| carga-projetos | workflow, **manual** | quando precisar | Recarrega a lista completa de projetos. |
| carga-pieta | workflow, **manual** | quando precisar | Completa os detalhes da Pieta (aguenta a API instável). |
| importar-farol | workflow, **manual** | quando precisar | Importa dias antigos do farol da SolarZ. |
| carga-supabase | workflow, **manual** | só em reinstalação | Cria schema/tabelas e recarrega tudo do zero. |

> Os horários dos crons da Vercel estão em UTC no `vercel.json` (ex.: `20 6 * * *` = 03:20 em Brasília).
> O agendador do GitHub atrasa (às vezes mais de 1 hora) e às vezes nem dispara: em 01/12/2026 as atualizações das
> 09:00 e 12:00 não rodaram e o tick de 5 em 5 minutos rodou 3 vezes em 24 h. Por isso a atualização da base passou
> para o **pg_cron do Supabase** (logo abaixo). A carga de propostas ainda depende do GitHub (é um script, não cabe
> numa chamada de 60 s); se ela não rodar, dispare à mão (seção 13.1).

#### Agendamento no banco (pg_cron + pg_net + Vault)

- **pg_cron** dispara nos horários; **pg_net** faz a chamada HTTP (assíncrona) para a rota do painel; a chave
  `GRONER_SYNC_TOKEN` fica criptografada no **Vault** do Supabase (segredo `groner_sync_token`).
- A função `groner_painel.painel_disparar(caminho)` (security definer, sem permissão para `anon`/`authenticated`) lê a
  chave e faz `POST <painel>/api/sync/groner/<caminho>`.
- Conferir (só leitura: extensões, tarefas, últimas execuções e respostas HTTP):
  `node --env-file=.env scripts/configurar-agendamento-supabase.mjs --conferir`
- Aplicar / atualizar (idempotente; rode de novo depois de trocar a chave na Vercel): sem argumento.
  Remover as tarefas: `--remover`.
- Mudar horários: edite `TAREFAS` no script e rode de novo; mude também `HORAS_ATUALIZACAO`
  (`src/lib/proximaAtualizacao.ts`) e o `sync-base.yml`.
- Painel do Supabase: Integrations → Cron mostra as tarefas `painel-base-*` e o histórico de execuções.

### 4.2 Os dois jeitos de gravar

**Carga completa** (`cargaCompleta` em `server/syncRoutes.js` e `scripts/carga-completa.mjs`)

1. Busca **todos** os registros da entidade no Groner (`gronerGetAll`).
2. Na rota da Vercel, confere a busca antes de gravar (`validarBuscaCompleta`): lista não vazia, total igual ao
   informado pelo Groner, sem ids repetidos e não menos que 90% do que já existe. Se falhar, **nada é gravado**.
   O script não repete essa conferência, mas para na hora em qualquer erro de leitura (inclusive 429), e a
   publicação recusa lotes faltando ou ids duplicados.
3. Normaliza cada item (`mappers.js` + `sanitize.js`) e grava em **lotes de 50** (`store.upsertBatch`), cada lote
   identificado por `runId` + número.
4. Publica (`store.finalize` → função SQL `dashboard_crm_finalizar`): confere que todos os lotes chegaram, grava os
   registros que mudaram, **desativa (soft delete)** o que não veio e atualiza o manifesto e o status.

**Atualização incremental** (`server/syncTick.js`, só projetos)

1. Lê o cursor (até onde a última rodada foi).
2. Pagina `/Projeto` ordenado por data de atualização, do mais novo para o mais antigo, até passar do cursor
   (com 10 min de margem).
3. Busca detalhe e campos personalizados só dos cards com marco da Engenharia.
4. Grava com `upsertChanges` (trava, hash, histórico de mudança de status). Não apaga nada.

### 4.3 Do banco para a tela

```
navegador ──GET /api/indicadores/cards──► indicadoresRoutes.js
                                           └─ cached(2 min) ─► loadSyncedEntity('projetos') ─► pgSyncStore.load()
                                                                  (versão barata: só baixa tudo se a carga mudou)
                                           └─ indicadores.js monta o formato da tela
```

- O painel mostra dados novos **até 2 minutos** depois de uma carga (validade do cache em memória de cada instância
  da Vercel), e a tela precisa ser recarregada. A faixa "Atualizado às" (`src/components/ProximaAtualizacao.tsx`)
  consulta `/api/sync/groner/status` a cada minuto: recarrega sozinha depois de uma atualização agendada e mostra o
  botão **"Dados novos · recarregar"** quando a base muda fora dos horários.

---

## 5. O banco de dados

### 5.1 Uma tabela só

Tudo fica em `"groner_painel"."DASHBOARD-GRONNER-CRM"` (o nome tem hífen: **sempre entre aspas** no SQL).
Definição: `neon/dashboard-gronner-crm.sql` (escrito com `public.`; `server/sqlSchema.js` troca pelo `DB_SCHEMA`).

| Coluna | Significado |
|---|---|
| `tipo` | Que tipo de linha é (ver abaixo) |
| `entidade` | `projetos`, `propostas`, `vendas`, `tarefas`, `pieta_projetos`, `solarz_usinas`, … |
| `chave` | Identificador dentro do tipo/entidade (ex.: id do card) |
| `dados` | JSON com o conteúdo |
| `hash` | Hash canônico do registro (para saber se mudou) |
| `ativo` | `false` = removido no Groner (soft delete) |
| `expira_em` | Linhas temporárias (lotes, resultados, travas) vencem sozinhas |
| `atualizado_em` | Carimbo de atualização |

Chave primária: (`tipo`, `entidade`, `chave`).

| `tipo` | Para que serve |
|---|---|
| `registro` | O dado oficial (um card, uma venda…). É o que o painel lê (`ativo = true`). |
| `historico` | Histórico de mudanças de etapa dos projetos (base do "tempo na etapa"). |
| `estado` | Manifesto da última carga publicada (`current`), `status`, `cursor` do tick, estados da Pieta/SolarZ. |
| `lote` / `resultado` | Lotes de uma carga em andamento e o resultado de cada um (expiram em 2 dias). |
| `final` | Resultado de uma publicação (garante que publicar duas vezes não faz nada). |
| `trava` | Travas para duas cargas não gravarem a mesma entidade ao mesmo tempo. |
| `config` | Configurações gravadas pela tela (metas de vendedor, ações da Engenharia, prazos). |

### 5.2 Funções SQL

`dashboard_crm_travar`, `dashboard_crm_liberar`, `dashboard_crm_finalizar`, `dashboard_crm_limpar_expirados`.
Aplicar/atualizar o SQL: `node --env-file=.env scripts/aplicar-sql-supabase.mjs` (idempotente).

### 5.3 Outros armazenamentos

`server/syncStore.js → armazenamentoSync()` escolhe, nesta ordem: **Postgres** (`SUPABASE_DB_URL`,
`NEON_DATABASE_URL` ou `DATABASE_URL`) → Supabase REST → Upstash Redis → nenhum. `DASHBOARD_STORAGE` força a escolha.
Em produção é Postgres. Os outros existem por histórico (o projeto passou por Redis → Neon → Supabase) e para testes.

### 5.4 Consultas úteis

```sql
-- quantos registros ativos por entidade
select entidade, count(*) from "groner_painel"."DASHBOARD-GRONNER-CRM"
 where tipo = 'registro' and ativo group by 1 order by 1;

-- status da última carga de cada entidade
select entidade, dados from "groner_painel"."DASHBOARD-GRONNER-CRM" where tipo = 'estado' and chave = 'status';
```

Atalho sem SQL: `node --env-file=.env scripts/conferir-db.mjs`.

---

## 6. O servidor (backend)

Express em `server/app.js`. Localmente roda em `localhost:3001` (`server/index.js`); na Vercel é **uma única função**
(`api/index.js`), e o `vercel.json` manda todo `/api/*` para ela (limite de 60 s por chamada).

### 6.1 Rotas

**Leitura para as telas**

| Rota | Arquivo | Usada por |
|---|---|---|
| `GET /api/indicadores/cards`, `/eng-resumo`, `/sales` | `indicadoresRoutes.js` + `indicadores.js` | `public/indicadores` (via `shim.js`) |
| `GET /api/indicadores/funil-vendas` | idem (`montarFunilVendas`) | Funil de Vendas dentro da aba Vendas (`funil-vendas.js`) e aba Funil de Vendas Solar (`public/funil04`) |
| `GET /api/indicadores/propostas-engenharia` | idem + `propostasEngenharia.js` | Aba Engenharia · Propostas |
| `POST /api/indicadores/propostas-engenharia/excel` | idem (`gerarDetalheXlsx`) | Excel da Visão detalhada; corpo `{ codigos: [...] }` com os números das propostas, na ordem da tabela |
| `POST /api/indicadores/planilha` | `planilha.js` | Excel genérico: a tela manda a tabela que já mostra (`{ nome, abas: [{ nome, colunas, linhas, rodape }] }`) e recebe o .xlsx; usado pela Pieta (clientes com chamados em aberto), pelo Extrato geral de Vendas e pela lista de usinas (via `src/lib/baixarPlanilha.ts`). Não lê o banco. Script da tela: `public/ui/planilha.js` (`baixarPlanilha`). |
| `GET /api/indicadores/status` | idem | Totais, última carga e lacunas de cada lista |
| `GET/PUT /api/indicadores/metas/:id` | idem | Metas por vendedor (aba Vendas) |
| `GET /api/indicadores/engenharia/gestao` | idem + `engenhariaGestao.js` | Gestão diária |
| `GET /api/indicadores/engenharia/buscar/:codigo` | idem | Busca de card por código em qualquer funil |
| `PUT /api/indicadores/engenharia/acoes/:codigo/:funil` | idem + `gronerAcoes.js` | Grava ação combinada (e cria tarefa no card do Groner) |
| `POST /api/indicadores/engenharia/acoes/:codigo/:funil/concluir` | idem | Marca a ação como feita |
| `GET /api/indicadores/engenharia/acordos`, `/colaboradores`, `/usuarios` | idem | Acordos do dia, Colaboradores, lista de pessoas |
| `GET /api/indicadores/pieta`, `/pieta/status` | idem + `pietaSla.js` | `public/pieta` |
| `GET /api/raw/projetos`, `/propostas`, `/vendas`, `/tarefas` | `app.js` | Listas completas já higienizadas |
| `GET /api/raw/usinas`, `/usinas/resumo-relatorio` | `app.js` | Gestão de Usinas (React) |
| `GET /api/raw/pieta/resumo`, `/pieta/projeto/:id`, `/pieta/metricas` | `app.js` | Pieta |
| `GET /api/summary` | `app.js` | Resumo agregado (legado; `?refresh=1` limpa o cache) |
| `GET /api/engenharia`, `PUT /acoes/:id`, `PUT /prazos` … | `engenhariaRoutes.js` | Engenharia antiga (Pauta/Painel) |
| `GET /api/deals/download` | `dealsRoutes.js` | Download do Deals.xlsx com link assinado (gerado pelo MCP) |
| `GET /api/health` | `app.js` | Teste de vida |

**Sincronização** (`/api/sync/groner/*`, `syncRoutes.js`)

| Rota | Autenticação | O que faz |
|---|---|---|
| `POST /projetos/tick` | `X-Groner-Sync-Token` ou `?key=` | Incremental de projetos + Pieta leve |
| `ALL /completa/:entity` (`propostas`, `tarefas`, `vendas`) | token ou `Authorization: Bearer <CRON_SECRET>` | Carga completa numa chamada (tem que caber em 60 s!) |
| `ALL /completa` | idem | As três em sequência |
| `ALL /pieta`, `ALL /solarz` | idem | Cargas diárias da Pieta e da SolarZ |
| `POST /:entity/batches`, `/:entity/finalize`, `/:entity/changes`, `GET /:entity/cursor` | `X-Groner-Sync-Token` | Protocolo de lotes (usado pelo n8n no passado) |
| `GET /status` | aberta | Última carga de cada entidade (sem dados de clientes) |

### 6.2 Cache

`server/cache.js` guarda resultados em memória **por instância**. Na Vercel podem existir várias instâncias ao mesmo
tempo e a sincronização só limpa a memória da instância que a executou. Por isso a validade dos dados vindos do banco
é curta: **2 minutos** (`TTL_SINCRONIZADO_MS` em `app.js` e `TTL_MS` em `indicadoresRoutes.js`). Não aumente sem
pensar nisso.

### 6.3 Segurança no servidor

- **Allowlist de campos** em `mappers.js`: só o que a tela usa sai do servidor. Nunca repasse o objeto bruto do Groner.
- **`sanitize.js`** remove de novo qualquer campo com cara de credencial (a PreProposta do Groner embute o usuário
  vendedor com hash de senha e token de outra integração).
- Endereço/CEP de venda nunca saem; a planilha Deals (com contatos) só por link assinado e temporário.
- Comparação de tokens sempre com `crypto.timingSafeEqual`.

---

## 7. As telas (frontend)

### 7.1 Duas tecnologias convivendo

1. **Casca React** (`src/`, Vite + TypeScript + Tailwind): a faixa do topo, as abas, o tema claro/escuro e a aba
   **Gestão de Usinas** (`src/features/solarz/MapaUsinas.tsx`).
2. **Páginas HTML + JavaScript puro** (`public/`), mostradas dentro de **iframes** pela casca
   (`src/components/IndicadoresFrame.tsx`):

| Aba | iframe | Visões dentro do iframe (`data-tab`) |
|---|---|---|
| Visão Geral | `/indicadores/index.html?embed=1&grupo=geral` | `dash` (Dashboard), `exec` (Visão Executiva) |
| Vendas | `…&grupo=vendas` | `sales` (as peças do Funil de Vendas são preenchidas por funil-vendas.js) |
| Funil de Vendas Solar | `/funil04/index.html?embed=1` | página única (`public/funil04/index.html`), dados de `/api/indicadores/funil-vendas` |
| Engenharia | `…&grupo=engenharia` | `gestao` (gestao.js), `acordos` (acordos.js), `colab` (colaboradores.js), `funeng` |
| Engenharia · Propostas | `/propostas/index.html?embed=1` | página única (`public/propostas/index.html`) |
| Engenharia - Pieta | `/pieta/index.html?embed=1` | página única |

Por que assim: os painéis de indicadores nasceram como HTMLs autônomos (feitos fora do projeto) e foram trazidos
quase sem mudança. `shim.js` é a ponte: ele imita o ambiente original (`dash.data('cards')`) buscando
`/api/indicadores/*`.

**Comunicação casca ↔ iframe** (sempre `postMessage` com a mesma origem):
- casca → iframe: `{ tipo: 'tema', tema: 'dark' | 'light' }`
- iframe → casca: `{ tipo: 'indicadores-altura', altura }` (a casca ajusta a altura; só a página de fora rola)

### 7.2 Gráficos e estilo

- Nos HTMLs de `public/`: **d3 v7** (carregado do CDN) e CSS próprio (`visual.css`, `public/ui/icf.css`).
- **Filtros em caixa de seleção (todas as abas):** os filtros de escolha usam `public/ui/caixa-filtro.js` (`CaixaFiltro.aplicar(select)`). O `<select>` continua na tela como botão; ao clicar abre a lista com caixas de marcar, busca e "Todos". Uma opção marcada deixa o select com ela; várias mostram "N selecionados". Na regra de filtro, leia sempre `CaixaFiltro.valores(select)` (lista; `[]` = todos), nunca `select.value`. Telas que redesenham a barra a cada mudança (Gestão diária, Acordos, Colaboradores) guardam a lista no estado e chamam `aplicar(select, { valores })` depois de desenhar. Na Gestão de Usinas (React) o equivalente é `src/components/CaixaSelecao.tsx`. O Funil de Vendas Solar tem a caixa própria (a de origem do modelo).
- No React: **Recharts** e Tailwind; cores em `src/lib/palette.ts`, formatos em `src/lib/formatoGrafico.ts`.
- Funis: nome, categoria e cor vêm de `shared/gronerFunis.js` — use sempre ele, não repita listas de funis.

### 7.3 Faixa "Atualizado às"

`src/components/ProximaAtualizacao.tsx` + `src/lib/proximaAtualizacao.ts`. Mostra a hora real da última atualização
(lida de `/api/sync/groner/status`) e a contagem para a próxima automática. Os horários ficam em
`HORAS_ATUALIZACAO` e **precisam bater** com o cron do `sync-base.yml`.

---

## 8. Sistemas externos e seus limites

### 8.1 Groner CRM

- Base: `https://<GRONER_TENANT>.api.groner.app/api` com `Authorization: Bearer <GRONER_TOKEN>`.
  Documentação: https://ajuda.groner.app/pt-br/article/documentacao-da-api-groner-crm-vz2bq2/
- O token é de **Administrador/Diretor Financeiro**, vale ~500 dias (`POST /api/Conta/GerarToken`). Renove pelo Groner
  e atualize na Vercel **e** nos segredos do GitHub.
- **Limite: 120 leituras (GET) por minuto** para integrações. Passou disso → HTTP 429 com "Aguarde N segundos".
- **Paginação: o Groner devolve ~20 itens por página**, mesmo pedindo 500. O total de páginas vem da resposta
  (`gronerGetAll` já trata). Conta rápida antes de criar qualquer carga: *itens ÷ 20 = leituras*.

| Entidade | Registros (11/2026) | Leituras para carga completa | Cabe nos 60 s da Vercel? |
|---|---|---|---|
| Vendas | ~185 | ~10 | Sim |
| Tarefas | ~1.450 | ~73 | No limite |
| Propostas | ~3.800 | ~190 | **Não** → GitHub Actions |
| Projetos | ~6.100 | ~305 + detalhes | **Não** → tick incremental + carga manual |

- Datas do Groner vêm no horário de Brasília **sem fuso** (`2026-11-30T08:31:00`). Trate como `-03:00`.
- Escritas que o painel faz: `POST /Tarefa` e `POST /Tarefa/{id}/Comentario` (ação combinada e atraso na Gestão
  diária). Desligar: `GRONER_ESCREVER_ACOES=0`. Tipo da tarefa: `GRONER_TIPO_TAREFA_ACAO` (padrão 44, "IMPORTANTE").

### 8.2 Pieta

Basic Auth (`PIETA_USER`/`PIETA_PASSWORD`). **A API cai (erro 500) depois de 6 a 10 chamadas seguidas.** Por isso a
carga é gradual: concorrência 1, ~3 s entre detalhes, no máximo `PIETA_MAX_DETALHES_POR_EXECUCAO` (padrão 3) por
execução, e para no primeiro erro. O resto vem nas próximas execuções (tick e cron diário).

### 8.3 SolarZ

Open API oficial (`SOLARZ_USER`/`SOLARZ_PASSWORD`, "Usuário de API" gerado na SolarZ). Listas começam na página 1.
Usinas sem plano premium não têm dados detalhados (aparece aviso "não premium", não é erro). Carga diária incremental
em `server/solarzSync.js`.

---

## 9. Servidores MCP

O mesmo deploy publica dois servidores MCP para usar o sistema pelo Claude (claude.ai → Conectores):

| MCP | Endereço | Chave | O que faz |
|---|---|---|---|
| Groner | `/mcp` (`api/mcp.js`) | `MCP_ACCESS_TOKEN` | Leads, projetos, tarefas, pré-propostas, vendas, orçamentos, campos personalizados e `deals_exportar` (lê **e escreve** no Groner com o token do servidor) |
| SolarZ | `/mcp/solarz` (`api/mcp-solarz.js` + `server/solarzMcp.js`) | `MCP_SOLARZ_TOKEN` (ou `MCP_ACCESS_TOKEN`) | Só leitura: parque, usinas, geração, farol, tickets. Detalhes em `docs/MCP-SOLARZ.md` |

Sem chave configurada o MCP fica fechado (401). Não usam OAuth: os redirecionamentos `/.well-known`, `/register`,
`/authorize`, `/token` do `vercel.json` existem para o claude.ai desistir do OAuth.

---

## 10. Ambiente local

### 10.1 Pré-requisitos

Node.js 22 ou mais novo, npm, Git. Opcional: `gh` (GitHub CLI) e `vercel` (Vercel CLI).

### 10.2 Instalar e rodar

```bash
git clone https://github.com/ICFENERGY/Gronner-CRM---Dashboard.git
cd Gronner-CRM---Dashboard
npm install
cp .env.example .env        # preencha (peça os valores ao responsável; nunca commite o .env)
npm run dev                 # backend em :3001 + front em :5173 (o Vite repassa /api para o backend)
```

Abra http://localhost:5173. Os painéis de `public/` também abrem direto: http://localhost:5173/indicadores/.

- Com `SUPABASE_DB_URL` + `DB_SCHEMA=groner_painel` no `.env`, o local lê **o banco de produção**. Cuidado com
  scripts que gravam (`carga-*`, `aplicar-sql-*`): eles alteram produção.
- Sem banco, as telas ficam vazias: o servidor não lê o Groner ao vivo, a não ser com `GRONER_BUSCA_AO_VIVO=1`
  (pesado; use só para depurar).

### 10.3 Testes e verificação

```bash
npm test                    # node --test: todos os arquivos test/*.test.js
node --test test/syncStore.test.js   # um arquivo só
npx tsc --noEmit            # checagem de tipos do front
npm run build               # build de produção (dist/)
```

- Os testes **não usam rede**: o Groner, a Pieta e a SolarZ entram como funções falsas; o Postgres é simulado com
  **PGlite** (`@electric-sql/pglite`), rodando o SQL real de `neon/`.
- Código TypeScript do front é testado com `tsImport` do `tsx` (ver `test/formatoGrafico.test.js`).
- Regra do projeto: lógica nova vai para **funções puras** (sem rede, relógio por parâmetro) com teste.

### 10.4 Scripts (`scripts/`)

Todos com `node --env-file=.env scripts/<nome>.mjs`.

| Script | Grava? | Para quê |
|---|---|---|
| `carga-completa.mjs [projetos propostas tarefas vendas]` | **Sim** | Carga completa direto no banco. Ritmo: `CARGA_CONCORRENCIA`, `CARGA_PAUSA_MS` (use 1 e 700); `CARGA_SEM_DETALHE=1` pula detalhes. |
| `carga-pieta.mjs` | Sim | Completa detalhes da Pieta, insistindo até 40 rodadas. |
| `carga-solarz.mjs` | Sim | Carga da SolarZ. |
| `importar-farol-historico.mjs`, `completar-farol-sem-premium.mjs` | Sim | Histórico do farol da SolarZ. |
| `aplicar-sql-supabase.mjs` / `aplicar-sql-neon.mjs` | Sim (estrutura) | Cria/atualiza tabela e funções (idempotente). |
| `conferir-db.mjs` | Não | Conta registros ativos por entidade. |
| `configurar-agendamento-supabase.mjs [--conferir \| --remover]` | Sim (agendamento) | Agendamento da atualização da base no pg_cron do Supabase (seção 4.1). `--conferir` só lê. |
| `gerar-sla-etapas-groner.mjs` | Arquivo local | Atualiza `server/data/sla-etapas.json` com as metas de permanência do Groner. |
| `build-deals-n8n.mjs`, `gerar-sla-etapas.mjs` | Arquivo local | Utilitários antigos (Deals do n8n, SLA a partir de planilha). |

---

## 11. Variáveis de ambiente

Onde configurar: **Vercel** (Settings → Environment Variables, ou `vercel env`), **GitHub** (Settings → Secrets and
variables → Actions, para os workflows) e **`.env`** local. Nunca use o prefixo `VITE_` em segredo: tudo que começa
com `VITE_` vai para o navegador.

| Variável | Onde | Para quê |
|---|---|---|
| `GRONER_TENANT` | Vercel, GitHub, local | Subdomínio do Groner (`ityou`) |
| `GRONER_TOKEN` | Vercel, GitHub, local | Token de integração do Groner (**administrador**) |
| `GRONER_EMAIL` / `GRONER_SENHA` | Vercel | Alternativa ao token (só o MCP usa) |
| `GRONER_SYNC_TOKEN` | Vercel, GitHub | Chave das rotas `/api/sync/groner/*` (workflows usam no cabeçalho) |
| `CRON_SECRET` | Vercel | A Vercel manda como `Bearer` nos crons |
| `SUPABASE_DB_URL` | Vercel, GitHub, local | Conexão Postgres (tem prioridade sobre `NEON_DATABASE_URL`/`DATABASE_URL`) |
| `DB_SCHEMA` | Vercel, GitHub, local | `groner_painel` |
| `DB_CA_CERT` | opcional | Certificado da CA do banco (padrão: CA do Supabase embutida em `server/dbCa.js`) |
| `NEON_DATABASE_URL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Vercel | Banco antigo (Neon). Não são usados enquanto `SUPABASE_DB_URL` existir |
| `NEON_PROJECT_ID`, `NEON_API_KEY` | GitHub | Legado do Neon |
| `DASHBOARD_STORAGE` | opcional | Força `postgres`/`supabase`/`redis`/`memoria` |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | opcional | Armazenamento antigo (Redis) |
| `PIETA_USER` / `PIETA_PASSWORD` | Vercel, GitHub | API da Pieta |
| `PIETA_MAX_DETALHES_POR_EXECUCAO` | opcional | Detalhes da Pieta por execução (padrão 3, teto 10) |
| `SOLARZ_USER` / `SOLARZ_PASSWORD` | Vercel, GitHub | API da SolarZ |
| `MCP_ACCESS_TOKEN` | Vercel | Chave do MCP do Groner |
| `MCP_SOLARZ_TOKEN` | Vercel (opcional) | Chave do MCP da SolarZ |
| `PUBLIC_BASE_URL` | opcional | URL pública usada nos links do MCP (Deals) |
| `METAS_TOKEN` | Vercel (**recomendado**) | Código exigido (cabeçalho `X-Metas-Token`) para gravar metas e ações da Engenharia. **Sem ela, qualquer visitante pode gravar.** |
| `ENGENHARIA_EQUIPE_TOKEN` / `ENGENHARIA_ADMIN_TOKEN` | Vercel | Códigos da Engenharia antiga (`/api/engenharia`) |
| `GRONER_ESCREVER_ACOES` | opcional | `0` desliga a criação de tarefa/comentário no Groner |
| `GRONER_TIPO_TAREFA_ACAO` | opcional | Tipo da tarefa criada no Groner (padrão 44) |
| `GRONER_BUSCA_AO_VIVO` | opcional | `1` permite ler o Groner ao vivo quando o banco está vazio |
| `PORT` | local | Porta do backend (3001) |

---

## 12. Deploy, GitHub Actions e agendamentos

### 12.1 Fluxo de trabalho

1. Crie uma branch a partir da `main` (`git switch -c minha-mudanca`).
2. Faça a mudança, com teste. Rode `npm test`, `npx tsc --noEmit` e `npm run build`.
3. Abra um pull request para a `main`. A Vercel gera um **Preview** (URL própria) para conferir.
4. Ao juntar na `main`, a Vercel publica em produção sozinha (1–2 min).

Padrão das mensagens de commit (veja `git log`): `tipo(área): descrição em português`, ex.:
`feat(engenharia): …`, `fix(carga-projetos): …`, `docs: …`.

### 12.2 Vercel

- `vercel.json`: `functions` (60 s de limite para `api/index.js` e `api/mcp-solarz.js`), `crons`, `rewrites`.
- O front (Vite) vira estático em `dist/`; `public/` é copiado como está.
- Logs: painel da Vercel → projeto → Logs (filtre por `[sync]`), ou `vercel logs <url>`.
- Deploy manual de emergência: `vercel --prod`.

### 12.3 GitHub Actions

| Workflow | Disparo | Como roda |
|---|---|---|
| `sync-base` | 5x/dia (reserva do pg_cron, seção 4.1) + manual | `curl` nas rotas da Vercel (rápido, ~30 s) |
| `sync-tick` | a cada 5 min (pedido) | `curl` no tick |
| `carga-propostas` | diário 01:00 + manual | `node scripts/carga-completa.mjs propostas` direto no banco |
| `carga-projetos`, `carga-pieta`, `importar-farol`, `carga-supabase` | manual | scripts direto no banco |

Disparar à mão: GitHub → Actions → escolha o workflow → **Run workflow**, ou `gh workflow run <arquivo>.yml --ref main`.
Acompanhar: `gh run list --workflow <arquivo>.yml` e `gh run view <id> --log`.

> Workflows agendados só rodam a partir da branch `main`. Um workflow novo só aparece depois de estar na `main`.

---

## 13. Receitas

### 13.1 Forçar a atualização da base agora

```bash
gh workflow run sync-base.yml --ref main          # projetos (o que mudou) + vendas, ~30 s
gh workflow run carga-propostas.yml --ref main    # propostas, ~6 min
```

Depois, confira em `https://groner-crm-dashboard-ten.vercel.app/api/sync/groner/status` e recarregue a tela
(até 2 min de cache).

### 13.2 Mudar os horários da atualização automática

1. `.github/workflows/sync-base.yml`: os `cron` (UTC, **1 hora antes** do horário) e a lista `for h in 9 12 15 18 22`
   (UTC, horário real) na etapa "Esperar o horário marcado".
2. `src/lib/proximaAtualizacao.ts`: `HORAS_ATUALIZACAO` (Brasília).
3. Texto do `title` em `src/components/ProximaAtualizacao.tsx` e a tabela da seção 4.1 deste manual.

### 13.3 Mostrar um campo novo do Groner no painel

1. Descubra o nome do campo na resposta do Groner (MCP do Groner ou `gronerGet` num script).
2. Adicione-o à allowlist do mapper certo em `server/mappers.js` (`mapProjeto…`, `mapProposta`, `mapVenda`,
   `mapTarefa`). **Confira se não é dado pessoal** (CPF, e-mail, telefone, endereço): esses não entram.
3. Se a tela é de `public/indicadores`, inclua o campo no item montado em `server/indicadores.js`
   (`montarCards`/`montarSales`/`montarEngResumo`); se faltar no banco, ele sai `null` e entra em `LACUNAS`.
4. Os registros antigos só ganham o campo na próxima carga **completa** da entidade (o hash muda e a linha é
   regravada). Para projetos, rode `carga-projetos` manualmente.
5. Teste em `test/` (mapper e montagem), depois use o campo na tela.

### 13.4 Criar um indicador ou gráfico na Visão Geral / Vendas / Engenharia

1. Os dados já estão em `dash.data('cards' | 'eng_resumo' | 'sales')` dentro de `public/indicadores/index.html`.
2. Ache a seção da visão (`<section class="eng-view" id="eng-view-dash">`, `-exec`, `-sales`, `-funeng`) e adicione o
   HTML do bloco; escreva a função de desenho no `<script>` principal seguindo as existentes
   (`drawVStackedBarChart`, `renderEngResumoGroup`…).
3. Respeite os filtros globais (etapa/ano/mês) — veja como as funções vizinhas leem o estado dos filtros.
4. Para Gestão diária, Acordos e Colaboradores, edite `gestao.js`, `acordos.js`, `colaboradores.js` (cada um lê sua
   rota em `/api/indicadores/engenharia/*`; a regra de negócio fica em `server/engenhariaGestao.js`, com teste).
5. Confira em claro e escuro (o tema vem por `data-theme` no `<html>`).

### 13.5 Criar uma rota nova no backend

1. Ponha a regra numa função pura (arquivo próprio em `server/`) e teste-a em `test/`.
2. Registre a rota no router da área (`indicadoresRoutes.js` para as telas de indicadores) ou em `app.js`.
3. Leia do banco (`loadSyncedEntity`) com `cached(…, 2 min)`. **Não chame o Groner** numa rota de leitura de tela.
4. Se grava algo, exija o código (`escritaLiberada`/`METAS_TOKEN`) e valide a entrada.
5. Lembre do limite de 60 s.

### 13.6 Criar uma aba nova no painel

1. `src/App.tsx`: inclua em `Aba`, `ABAS` e no `switch` do conteúdo.
2. Se for uma página HTML em `public/`, use `IndicadoresFrame` (inclua o grupo em `PAGINAS`) e faça a página avisar a
   altura com `postMessage` como `public/indicadores/index.html` faz.
3. Se a aba usa a base do Groner, inclua-a na condição da faixa em `src/components/Layout.tsx`.

### 13.7 Alterar prazos (SLA) das etapas da Engenharia

- Prazos do Groner por etapa: `server/data/sla-etapas.json` (regenere com `scripts/gerar-sla-etapas-groner.mjs`).
- Natureza, responsável e próximo passo de cada etapa: `server/engenhariaGestao.js`.
- Marcos e prazos propostos da Engenharia antiga: `shared/engenharia.js`.

### 13.8 Incluir/renomear um funil do Groner

Edite `shared/gronerFunis.js` (categoria, rótulo, cor, ordem). Ele é usado pelo servidor e pelas telas. Os grupos do
gráfico "Cards por grupo de funil" ficam em `FUNIL_GRUPOS` no `public/indicadores/index.html`.

### 13.9 Criar uma carga nova (entidade ou recurso do Groner)

1. Faça a conta: **registros ÷ 20 = leituras**. Até ~60 leituras cabe numa rota da Vercel; mais que isso, use
   script + GitHub Actions (modelo: `.github/workflows/carga-propostas.yml`), com `CARGA_CONCORRENCIA=1` e
   `CARGA_PAUSA_MS=700` (~80 leituras/min, deixando folga para o tick).
2. Normalizador (allowlist) em `mappers.js`, entidade em `ENTITIES` (`syncStore.js`) e na lista do SQL de
   `dashboard_crm_finalizar` (`neon/dashboard-gronner-crm.sql`; reaplique com `aplicar-sql-supabase.mjs`).
3. Agende longe dos outros horários que leem o Groner (seção 4.1).

### 13.10 Renovar o token do Groner

1. Gere um novo no Groner (`Conta/GerarToken`).
2. Atualize `GRONER_TOKEN` na Vercel (Production e Preview) **e** no segredo do GitHub (`gh secret set GRONER_TOKEN`).
3. Redeploy na Vercel (variáveis só valem em deploy novo) e dispare o `sync-base` para conferir.

---

## 14. Operação e diagnóstico

### 14.1 Primeiro lugar para olhar

```
GET https://groner-crm-dashboard-ten.vercel.app/api/sync/groner/status
```

Para cada entidade: `finishedAt` (última carga completa), `lastSuccessfulRunAt` (último tick, em projetos),
`activeTotal`, `inserted/updated/unchanged`, `softDeleted`. Uma data velha mostra qual rotina parou.

### 14.2 Problemas conhecidos

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "Rodei a atualização e o painel não mudou" | Tela aberta antes da atualização e/ou cache de 2 min | Recarregar (F5) após 2 min. Conferir o `/status`. |
| HTTP 429 "Muitas leituras seguidas…" | Passou de 120 GET/min no Groner (cargas sobrepostas ou rápidas demais) | Espaçar horários; diminuir ritmo; nunca rodar carga completa grande na Vercel. |
| HTTP 504 / função estourou | Passou de 60 s na Vercel | Mover para script + GitHub Actions (seção 13.9). |
| `Carga abortada: vieram X itens, mas o Groner informa Y` | Groner mudou durante a leitura ou página falhou | Rodar de novo; nada foi gravado. |
| `IDs duplicados entre lotes` | Itens novos deslocaram as páginas durante a leitura | Rodar de novo. |
| `Outra sincronização está em andamento` (409) | Duas cargas da mesma entidade juntas | Esperar (trava expira em 4 min). |
| `Existe uma sincronização mais nova já publicada` | Carga velha tentando publicar depois de uma nova | Normal; ignorar. |
| Pieta com detalhes faltando | API da Pieta cai após poucas chamadas | Esperar os ticks ou rodar `carga-pieta` manual. |
| Workflow agendado "não rodou na hora" | Atraso do agendador do GitHub | Normal; disparar à mão se urgente. |
| Ação da Engenharia salva mas sem tarefa no Groner | Falha ao escrever no Groner (o painel guarda o erro) | Reenviar pela tela; ver logs `[indicadores]` na Vercel. |

### 14.3 Logs

- **Vercel:** Logs do projeto, filtrar por `[sync]`, `[sync] carga completa falhou`, `[sync] tick`.
- **GitHub Actions:** `gh run view <id> --log` — o `sync-base` imprime a resposta JSON de cada etapa.

---

## 15. Regras de ouro e armadilhas

1. **Segredos nunca no código, no Git ou no navegador.** Nada de `VITE_` em segredo. `.env` está no `.gitignore`.
2. **Dados pessoais de clientes não saem do servidor** (CPF, e-mail, telefone, endereço). Allowlist em `mappers.js`,
   `sanitize.js` como segunda barreira. Não commite exportações do Groner (estão no `.gitignore`).
3. **Tela não lê o Groner.** Leitura de tela = banco. Groner = rotinas de carga.
4. **Conte as leituras antes de criar uma carga**: 20 itens por página, 120 GET/min, 60 s na Vercel.
5. **Nunca publique carga incompleta**: a publicação desativa o que não veio. Use sempre `upsertBatch` + `finalize`
   (ou `validarBuscaCompleta`) — nunca grave `registro` direto.
6. **Cache é por instância**: validade curta (2 min) para dados do banco.
7. **Datas do Groner são Brasília sem fuso.** O servidor da Vercel roda em UTC: use os utilitários existentes
   (`diaBrasilia`, `src/lib/datas.ts`).
8. **Horários duplicados precisam andar juntos**: `sync-base.yml` ↔ `HORAS_ATUALIZACAO`.
9. **Scripts locais gravam em produção** quando o `.env` aponta para o banco de produção.
10. **Configure `METAS_TOKEN` na Vercel**: hoje, sem ela, as gravações de metas e ações da Engenharia ficam abertas.
11. **O nome da tabela tem hífen**: `"DASHBOARD-GRONNER-CRM"` sempre entre aspas.
12. **Teste sem rede**: dependências externas entram por parâmetro; banco simulado com PGlite.

---

## 16. Documentos relacionados

| Documento | Conteúdo |
|---|---|
| `README.md` | Apresentação curta |
| `docs/INDICADORES-DASHBOARD.md` | Catálogo de cada indicador: de onde vem, como é calculado, como ler (para quem redesenha telas) |
| `docs/ARQUITETURA-DASHBOARD-UPSERT.md` | Contrato de sincronização em lotes, decisões e histórico (era n8n) |
| `docs/SUPABASE-DASHBOARD.md` | A tabela única, travas, funções SQL, Neon e Supabase |
| `docs/ENGENHARIA.md` | Engenharia antiga (Pauta Diária e Painel): marcos e semáforo |
| `docs/MCP-SOLARZ.md` | MCP da SolarZ: ferramentas, chave e instalação |
| `docs/FORMATO-DEALS-N8N.md` | Colunas da planilha Deals |
| Comentários no topo de cada arquivo de `server/` | Regras detalhadas de cada módulo (leia antes de alterar) |

---

## 17. Glossário

| Termo | Significado |
|---|---|
| **Card / Projeto** | Um negócio/obra no Groner. Tem código (id), funil, etapa, status. |
| **Funil** | Trilha de trabalho no Groner (ex.: `08 - Engenharia`). Catálogo em `shared/gronerFunis.js`. |
| **Etapa / Status** | Posição do card dentro do funil. Mudanças ficam no `historico`. |
| **Marco** | Etapa da Engenharia mapeada para um dos 16 marcos do fluxo (`marcoDoStatus`). |
| **Proposta / Pré-proposta** | Orçamento enviado ao cliente (recurso `PreProposta`). |
| **SLA** | Prazo de permanência numa etapa (`sla-etapas.json`). |
| **Ação combinada / Acordo** | Compromisso registrado na Gestão diária (responsável + prazo); vira tarefa no card do Groner. |
| **Carga completa** | Lê tudo de uma entidade e publica (com soft delete). |
| **Tick** | Atualização incremental de projetos (só o que mudou desde o cursor). |
| **Lote** | Pedaço de até 50 registros de uma carga; só vira oficial no `finalize`. |
| **Soft delete** | Marcar `ativo = false` em vez de apagar. |
| **runId** | Identificador de uma execução de carga (`entidade-AAAAMMDDTHHMMSS…`). |
| **Farol** | Classificação diária das usinas da SolarZ (verde/amarelo/vermelho…). |
| **Premium** | Usina com monitoramento detalhado na SolarZ. |
| **PIEP / Pieta** | Parceira de projeto/homologação; chamados e prazos. |
| **MCP** | Protocolo que deixa o Claude usar ferramentas deste sistema. |
