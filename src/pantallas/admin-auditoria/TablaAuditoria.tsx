import { Anchor, Badge, Button, Paper, Stack, Table, Text } from '@mantine/core'
import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { PERMISO_VER_USUARIOS } from '../../shared/navegacion'
import { useSesion } from '../../shared/sesion'
import type { RegistroAuditoria } from '../../shared/tipos'
import { ACCIONES, mostrarFechaLima, UUID } from './consultaAuditoria'

const actor = { USUARIO: 'Usuario', MODULO: 'Módulo', SISTEMA: 'Sistema' }
const columnas = ['Fecha (Lima)', 'Acción', 'Resultado', 'Actor', 'Cuenta afectada', 'IP']

export function TablaAuditoria({ registros, movil }: { registros: RegistroAuditoria[]; movil: boolean }) {
  const [abierto, abrir] = useState<string | null>(null)
  const { tienePermiso } = useSesion()

  function cuenta(id: string | null | undefined) {
    if (id && UUID.test(id) && tienePermiso(PERMISO_VER_USUARIOS)) {
      return <Anchor component={Link} to={`/admin/usuarios/${encodeURIComponent(id)}`}>{id}</Anchor>
    }
    return id || '—'
  }

  const filas = registros.map((registro) => {
    const expandido = abierto === registro.id
    const campos = [
      mostrarFechaLima(registro.fecha) || '—',
      ACCIONES[registro.accion] ?? registro.accion,
      <Badge variant="light" color={registro.resultado === 'EXITO' ? 'green' : 'red'}>
        {registro.resultado === 'EXITO' ? 'Correcto' : 'Fallido'}
      </Badge>,
      <>
        <Text size="sm" fw={600}>{actor[registro.actorTipo]}</Text>
        {registro.actorTipo === 'USUARIO' ? cuenta(registro.actorId) : registro.actorId || '—'}
      </>,
      cuenta(registro.objetivoUsuarioId),
      registro.ip || '—',
    ]
    const boton = (
      <Button variant="subtle" size="compact-sm" aria-expanded={expandido}
        onClick={() => abrir(expandido ? null : registro.id)}>
        {expandido ? 'Ocultar detalle' : 'Ver detalle'}
      </Button>
    )
    const detalle = expandido && (
      <Stack gap={4} py="xs" style={{ overflowWrap: 'anywhere' }}>
        <Text size="sm"><strong>Agente:</strong> {registro.agente || '—'}</Text>
        {Object.entries(registro.detalle ?? {}).map(([clave, valor]) => (
          <Text key={clave} size="sm"><strong>{clave}:</strong> {
            typeof valor === 'string' ? valor : JSON.stringify(valor)
          }</Text>
        ))}
      </Stack>
    )

    if (movil) {
      return (
        <Paper key={registro.id} component="article" withBorder p="sm" style={{ overflowWrap: 'anywhere' }}>
          <Stack gap="xs">
            {columnas.map((columna, indice) => (
              <div key={columna}>
                <Text size="xs" fw={600}>{columna}</Text>
                {campos[indice]}
              </div>
            ))}
            {boton}
            {detalle}
          </Stack>
        </Paper>
      )
    }

    return (
      <Fragment key={registro.id}>
        <Table.Tr>
          {columnas.map((columna, indice) => <Table.Td key={columna}>{campos[indice]}</Table.Td>)}
          <Table.Td>{boton}</Table.Td>
        </Table.Tr>
        {expandido && <Table.Tr><Table.Td colSpan={columnas.length + 1}>{detalle}</Table.Td></Table.Tr>}
      </Fragment>
    )
  })

  if (movil) return <Stack>{filas}</Stack>

  return (
    <Table.ScrollContainer minWidth={820}>
      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            {columnas.map((columna) => <Table.Th key={columna}>{columna}</Table.Th>)}
            <Table.Th>Detalle</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>{filas}</Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  )
}
