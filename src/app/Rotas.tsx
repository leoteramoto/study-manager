import { Navigate, Route, Routes } from 'react-router'
import { PaginaCalendario } from '@/features/calendario/PaginaCalendario'
import { PaginaConfiguracoes } from '@/features/configuracoes/PaginaConfiguracoes'
import { PaginaEdital } from '@/features/edital/PaginaEdital'
import { PaginaEstatisticas } from '@/features/estatisticas/PaginaEstatisticas'
import { PaginaHoje } from '@/features/hoje/PaginaHoje'
import { PaginaMaterias } from '@/features/materias/PaginaMaterias'
import { Layout } from './layout/Layout'
import { PaginaNaoEncontrada } from './PaginaNaoEncontrada'

export function Rotas() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<PaginaHoje />} />
        <Route path="calendario" element={<PaginaCalendario />} />
        <Route path="materias" element={<PaginaMaterias />} />
        <Route path="materias/edital" element={<PaginaEdital />} />
        <Route path="estatisticas" element={<PaginaEstatisticas />} />
        <Route path="configuracoes" element={<PaginaConfiguracoes />} />
        {/* Endereços antigos, para favoritos e histórico do navegador. */}
        <Route path="plano" element={<Navigate to="/calendario" replace />} />
        <Route path="topicos" element={<Navigate to="/materias" replace />} />
        <Route path="cadastro" element={<Navigate to="/materias" replace />} />
        <Route path="*" element={<PaginaNaoEncontrada />} />
      </Route>
    </Routes>
  )
}
