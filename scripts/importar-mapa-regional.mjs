/**
 * Importa para o banco do painel a planilha "mapa REGIONAL" (aba "Expert Licenciados Adesão Geral") usada pela aba
 * Mapa Regional. Só vão os dados SEM identificação (cidade, UF, turmas, comercial, origem, prova, vendas): nome,
 * e-mail e telefone ficam de fora. Regras: server/mapaRegional.js.
 *
 * Uso:
 *   node --env-file=.env scripts/importar-mapa-regional.mjs "<caminho do .xlsx>"            importa
 *   node --env-file=.env scripts/importar-mapa-regional.mjs "<caminho do .xlsx>" --testar   só lê e confere
 * Sem caminho: MAPA_REGIONAL_ARQUIVO, ou o "mapa REGIONAL*.xlsx" mais recente da pasta docs/ do projeto.
 * A planilha nunca vai para o Git (docs/*.xlsx está no .gitignore; o repositório é público).
 */
import fs from 'node:fs'
import path from 'node:path'
import { getPgSql } from '../server/pgSql.js'
import { ABA_PADRAO, gravarMapaRegional, lerAbaXlsx, montarMapaRegional } from '../server/mapaRegional.js'

const args = process.argv.slice(2)
const testar = args.includes('--testar')
let arquivo = args.find((a) => !a.startsWith('--')) || process.env.MAPA_REGIONAL_ARQUIVO
if (!arquivo) {
  const docs = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'docs')
  const achados = fs.existsSync(docs) ? fs.readdirSync(docs).filter((f) => /^mapa regional.*\.xlsx$/i.test(f)).map((f) => path.join(docs, f)) : []
  arquivo = achados.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]
}
if (!arquivo || !fs.existsSync(arquivo)) { console.error('Planilha não encontrada. Passe o caminho do .xlsx.'); process.exit(1) }

const { registros, resumo } = montarMapaRegional(lerAbaXlsx(fs.readFileSync(arquivo), process.env.MAPA_REGIONAL_ABA || ABA_PADRAO))
console.log(`${path.basename(arquivo)}: ${resumo.total} pessoa(s), ${registros.length} grupo(s); ${resumo.aproximados} no centro do estado (cidade não achada), ${resumo.semLocal} sem cidade nem estado.`)
if (testar) process.exit(0)

const pg = getPgSql()
if (!pg) { console.error('Banco do painel não configurado (SUPABASE_DB_URL).'); process.exit(1) }
await gravarMapaRegional(pg, {
  arquivo: path.basename(arquivo), aba: process.env.MAPA_REGIONAL_ABA || ABA_PADRAO,
  modificadoEm: fs.statSync(arquivo).mtime.toISOString(), importadoEm: new Date().toISOString(),
  resumo, registros,
})
console.log('Gravado no banco do painel (entidade mapa_regional).')
process.exit(0)
