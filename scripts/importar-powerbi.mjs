/**
 * Importa para o banco do painel os arquivos do Power BI (Deals, Proposals, Sales, Tasks) da pasta 16. POWER BI do
 * OneDrive deste computador. Só importa o arquivo que mudou desde a última importação (data do arquivo).
 * Regras e formato: server/powerbiArquivos.js (dados pessoais ficam de fora).
 *
 * Uso (no computador com o OneDrive da ICF aberto):
 *   node --env-file=.env scripts/importar-powerbi.mjs              importa os que mudaram
 *   node --env-file=.env scripts/importar-powerbi.mjs --forcar     importa todos (e aceita arquivo bem menor)
 *   node --env-file=.env scripts/importar-powerbi.mjs --testar     só lê e confere, não grava
 * Variáveis: SUPABASE_DB_URL / DB_SCHEMA (banco do painel); POWERBI_PASTA (padrão: 16. POWER BI do OneDrive da ICF).
 * Agendado no Windows (tarefa "Painel ICF - importar Power BI"); histórico em %LOCALAPPDATA%\groner-powerbi\importar.log.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getPgSql } from '../server/pgSql.js'
import { ARQUIVOS_POWERBI, gravarArquivo, lerXlsx, semLinhasDeResumo, statusArquivo, validarArquivo } from '../server/powerbiArquivos.js'

const PASTA = process.env.POWERBI_PASTA || path.join(os.homedir(), 'OneDrive - ITYOU SOLUCOES TECNOLOGICAS LTDA',
  'ITYOU SOLUCOES TECNOLOGICAS LTDA - General', '02. COMERCIAL', '16. POWER BI')
const LOCAL = path.join(process.env.LOCALAPPDATA || os.homedir(), 'groner-powerbi')
const forcar = process.argv.includes('--forcar')
const testar = process.argv.includes('--testar')

function log(msg) {
  const linha = `${new Date().toISOString()} ${msg}`
  console.log(linha)
  try { fs.mkdirSync(LOCAL, { recursive: true }); fs.appendFileSync(path.join(LOCAL, 'importar.log'), linha + '\n') } catch { /* sem log em disco */ }
}

const pg = testar ? null : getPgSql()
if (!testar && !pg) { log('Banco do painel não configurado (SUPABASE_DB_URL).'); process.exit(1) }
if (!fs.existsSync(PASTA)) { log(`Pasta não encontrada: ${PASTA}`); process.exit(1) }

let erros = 0
for (const [tipo, def] of Object.entries(ARQUIVOS_POWERBI)) {
  const arq = path.join(PASTA, def.arquivo)
  try {
    if (!fs.existsSync(arq)) { log(`${def.arquivo}: não está na pasta`); erros++; continue }
    const modificadoEm = fs.statSync(arq).mtime.toISOString()
    const antes = pg ? await statusArquivo(pg, tipo) : null
    if (!forcar && antes?.modificadoEm === modificadoEm) { log(`${def.arquivo}: sem mudança (${modificadoEm})`); continue }
    let buffer
    try { buffer = fs.readFileSync(arq) } catch (err) {
      throw new Error(`não consegui ler (o OneDrive está aberto e sincronizado?): ${err.code || err.message}`)
    }
    const { lido, resumos } = semLinhasDeResumo(tipo, lerXlsx(buffer))
    if (resumos) log(`${def.arquivo}: ${resumos} linha(s) de resumo do fim ignorada(s)`)
    validarArquivo(tipo, lido, antes?.linhas ?? 0, { forcar })
    if (testar) { log(`${def.arquivo}: OK para importar — ${lido.linhas.length} linhas, ${lido.colunas.length} colunas (aba ${lido.aba}); arquivo de ${modificadoEm}`); continue }
    const estado = await gravarArquivo(pg, tipo, lido, { modificadoEm })
    log(`${def.arquivo}: importado — ${estado.linhas} linhas, ${estado.colunas.length} colunas, ${estado.removidos} removido(s); arquivo de ${modificadoEm}`)
  } catch (err) {
    erros++
    log(`${def.arquivo}: NÃO importado — ${err.message}`)
  }
}
process.exit(erros ? 1 : 0)
