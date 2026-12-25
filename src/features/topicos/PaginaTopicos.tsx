import { useLiveQuery } from 'dexie-react-hooks'
import { useId, useMemo, useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { CabecalhoPagina } from '@/components/CabecalhoPagina'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { obterConfiguracoes } from '@/db/configuracoesRepositorio'
import { listarMaterias } from '@/db/materiasRepositorio'
import { listarObjetivos } from '@/db/objetivosRepositorio'
import { listarMarcacoes, listarTopicos } from '@/db/topicosRepositorio'
import type { Topico } from '@/db/tipos'
import { ordenarPorOrdem } from '@/domain/cadastro'
import { INTERVALOS_PADRAO } from '@/domain/migracao'
import { dataNoFuso } from '@/domain/tempo'
import { calcularSituacoes } from '@/domain/topicos'
import { FUSO_PADRAO } from '@/lib/fuso'
import { useAgora } from '@/lib/useAgora'
import { useExecutar } from '@/lib/useExecutar'
import { ImportarEdital } from './ImportarEdital'
import { SecaoObjetivo } from './SecaoObjetivo'

/** Tópicos por objetivo e matéria, com teoria e revisões (RF13 a RF15). */
export function PaginaTopicos() {
  const id = useId()
  const agora = useAgora()
  const configuracoes = useLiveQuery(obterConfiguracoes)
  const objetivos = useLiveQuery(listarObjetivos)
  const materias = useLiveQuery(listarMaterias)
  const topicos = useLiveQuery(listarTopicos)
  const marcacoes = useLiveQuery(listarMarcacoes)
  const [mostrarArquivados, setMostrarArquivados] = useState(false)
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

  const carregando =
    !configuracoes || !objetivos || !materias || topicos === undefined || marcacoes === undefined
  const ativos = ordenarPorOrdem(objetivos ?? []).filter((o) => o.ativo)

  return (
    <>
      <CabecalhoPagina titulo="Tópicos">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch id={id} checked={mostrarArquivados} onCheckedChange={setMostrarArquivados} />
            <Label htmlFor={id}>Mostrar arquivados</Label>
          </div>
          <ImportarEdital />
        </div>
      </CabecalhoPagina>

      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}

      {carregando ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : ativos.length === 0 ? (
        <Card>
          <CardContent>
            <p className="text-muted-foreground">
              Nenhum objetivo ativo. Importe o arquivo de um edital aqui, ou crie o objetivo e as
              matérias na tela Cadastro.
            </p>
          </CardContent>
        </Card>
      ) : (
        ativos.map((objetivo) => (
          <SecaoObjetivo
            key={objetivo.id}
            objetivo={objetivo}
            materias={ordenarPorOrdem(
              materias.filter((m) => m.objetivoId === objetivo.id && m.ativo),
            )}
            topicosPorMateria={topicosPorMateria}
            situacoes={situacoes}
            hoje={hoje}
            mostrarArquivados={mostrarArquivados}
            executar={executar}
          />
        ))
      )}
    </>
  )
}
