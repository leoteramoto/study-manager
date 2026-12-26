import { FileTextIcon, ListChecksIcon, PlusIcon } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AvisoErro } from '@/components/AvisoErro'
import { CabecalhoPagina } from '@/components/CabecalhoPagina'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { obterConfiguracoes } from '@/db/configuracoesRepositorio'
import { listarMaterias } from '@/db/materiasRepositorio'
import { listarObjetivos } from '@/db/objetivosRepositorio'
import { listarPlanejamento } from '@/db/planejamentoRepositorio'
import { listarMarcacoes, listarTopicos } from '@/db/topicosRepositorio'
import type { Topico } from '@/db/tipos'
import { corPadrao, ordenarPorOrdem } from '@/domain/cadastro'
import { INTERVALOS_PADRAO } from '@/domain/migracao'
import { dataNoFuso } from '@/domain/tempo'
import { calcularSituacoes } from '@/domain/topicos'
import { DialogoObjetivo } from '@/features/cadastro/DialogoObjetivo'
import { DialogoPlanejamento } from '@/features/hoje/DialogoPlanejamento'
import { FUSO_PADRAO } from '@/lib/fuso'
import { useAgora } from '@/lib/useAgora'
import { useExecutar } from '@/lib/useExecutar'
import { ItemObjetivo } from './ItemObjetivo'

/** Objetivos, matérias, pesos e tópicos num lugar só (RF01, RF02, RF13 a RF15). */
export function PaginaMaterias() {
  const id = useId()
  const agora = useAgora()
  const configuracoes = useLiveQuery(obterConfiguracoes)
  const objetivos = useLiveQuery(listarObjetivos)
  const materias = useLiveQuery(listarMaterias)
  const topicos = useLiveQuery(listarTopicos)
  const marcacoes = useLiveQuery(listarMarcacoes)
  const planejamento = useLiveQuery(listarPlanejamento)
  const [mostrarArquivados, setMostrarArquivados] = useState(false)
  const [dialogo, setDialogo] = useState<'objetivo' | 'mes' | null>(null)
  const { erro, executar, limparErro } = useExecutar()

  const hoje = dataNoFuso(agora, configuracoes?.fusoHorario ?? FUSO_PADRAO)
  const intervalos = configuracoes?.intervalosRevisaoDias ?? INTERVALOS_PADRAO
  const situacoes = useMemo(
    () => calcularSituacoes(marcacoes ?? [], intervalos),
    [marcacoes, intervalos],
  )
  const topicosPorMateria = useMemo(() => {
    const mapa = new Map<string, Topico[]>()
    for (const topico of ordenarPorOrdem(topicos ?? [])) {
      const lista = mapa.get(topico.materiaId)
      if (lista) lista.push(topico)
      else mapa.set(topico.materiaId, [topico])
    }
    return mapa
  }, [topicos])

  const pesos = useMemo(
    () => new Map((planejamento ?? []).map((item) => [item.materiaId, item.peso])),
    [planejamento],
  )

  const carregando =
    !configuracoes ||
    !objetivos ||
    !materias ||
    topicos === undefined ||
    marcacoes === undefined ||
    planejamento === undefined
  const visiveis = ordenarPorOrdem(objetivos ?? []).filter((o) => mostrarArquivados || o.ativo)
  const fechar = () => {
    setDialogo(null)
  }

  return (
    <>
      <CabecalhoPagina titulo="Matérias">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setDialogo('mes')
            }}
          >
            <ListChecksIcon />
            Escolher matérias do mês
          </Button>
          <Button asChild variant="outline">
            <Link to="/materias/edital">
              <FileTextIcon />
              Cadastrar pelo edital
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setDialogo('objetivo')
            }}
          >
            <PlusIcon />
            Novo objetivo
          </Button>
        </div>
      </CabecalhoPagina>

      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}

      {carregando ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : (
        <>
          {pesos.size > 0 && (
            <p className="mb-4 text-sm text-muted-foreground">
              O peso divide a meta do mês: uma matéria de peso 2 recebe o dobro de horas de uma de
              peso 1.
            </p>
          )}
          {visiveis.length === 0 ? (
            <Card>
              <CardContent>
                <p className="text-muted-foreground">
                  {objetivos.length === 0
                    ? 'Nenhum objetivo cadastrado. Use "Cadastrar pelo edital" ou crie um em "Novo objetivo".'
                    : 'Todos os objetivos estão arquivados. Ative "Mostrar arquivados" para vê-los.'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <ul aria-label="Objetivos" className="grid gap-8">
              {visiveis.map((objetivo, indice) => (
                <ItemObjetivo
                  key={objetivo.id}
                  objetivo={objetivo}
                  materias={ordenarPorOrdem(
                    materias.filter(
                      (m) => m.objetivoId === objetivo.id && (mostrarArquivados || m.ativo),
                    ),
                  )}
                  topicosPorMateria={topicosPorMateria}
                  situacoes={situacoes}
                  pesos={pesos}
                  hoje={hoje}
                  primeiro={indice === 0}
                  ultimo={indice === visiveis.length - 1}
                  mostrarArquivados={mostrarArquivados}
                  corNovaMateria={corPadrao(materias.length)}
                  executar={executar}
                />
              ))}
            </ul>
          )}
          <div className="mt-8 flex items-center gap-2">
            <Switch id={id} checked={mostrarArquivados} onCheckedChange={setMostrarArquivados} />
            <Label htmlFor={id}>Mostrar arquivados</Label>
          </div>
        </>
      )}

      {dialogo === 'objetivo' && <DialogoObjetivo onFechar={fechar} />}
      {dialogo === 'mes' && (
        <DialogoPlanejamento selecionadasIniciais={[...pesos.keys()]} onFechar={fechar} />
      )}
    </>
  )
}
