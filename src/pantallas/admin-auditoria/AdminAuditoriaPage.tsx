import { Alert, Button, Container, Group, Pagination, Paper, Skeleton, Stack, Text, Title } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { Api } from '../../shared/api'
import { ApiError, mensajeDeError } from '../../shared/errores'
import type { PaginaAuditoria } from '../../shared/tipos'
import { FiltrosAuditoria } from './FiltrosAuditoria'
import { TablaAuditoria } from './TablaAuditoria'
import { construirConsulta } from './consultaAuditoria'

type Carga =
  | { tipo: 'lista'; solicitud: string; pagina: PaginaAuditoria }
  | { tipo: 'error'; solicitud: string; error: unknown }

export function AdminAuditoriaPage({ api }: { api: Api }) {
  const movil = useMediaQuery('(max-width: 36em)')
  const [parametros, cambiarParametros] = useSearchParams()
  const [intento, cambiarIntento] = useState(0)
  const [carga, establecerCarga] = useState<Carga>()
  const { consulta, error } = construirConsulta(parametros)
  const url = consulta.toString()
  const solicitud = `${url}:${intento}`
  const actual = carga?.solicitud === solicitud ? carga : undefined
  const formulario = new URLSearchParams(consulta)
  formulario.delete('pagina')

  useEffect(() => {
    if (error) return
    const control = new AbortController()
    // En StrictMode el primer efecto se desmonta antes de solicitar una consulta auditada.
    queueMicrotask(() => {
      if (control.signal.aborted) return
      void api.consultarAuditoria(new URLSearchParams(url), control.signal).then(
        (pagina) => {
          if (!control.signal.aborted) establecerCarga({ tipo: 'lista', solicitud, pagina })
        },
        (fallo: unknown) => {
          if (!control.signal.aborted) establecerCarga({ tipo: 'error', solicitud, error: fallo })
        },
      )
    })
    return () => control.abort()
  }, [api, error, solicitud, url])

  function buscar(filtros: URLSearchParams) {
    if (filtros.toString() === url) cambiarIntento((anterior) => anterior + 1)
    cambiarParametros(filtros)
  }

  function cambiarPagina(pagina: number) {
    consulta.set('pagina', String(pagina))
    cambiarParametros(consulta)
  }

  return (
    <Container size="xl" py="md">
      <Stack>
        <Title order={1} size="h2">Auditoría</Title>
        <FiltrosAuditoria key={formulario.toString()} inicial={formulario.toString()} buscar={buscar} movil={movil} />
        <Paper withBorder radius="md" p="md">
          {error ? <Text c="dimmed">{parametros.size ? error : 'Elige al menos un filtro y pulsa Buscar.'}</Text>
            : !actual ? <Stack aria-busy="true" aria-label="Cargando auditoría"><Skeleton h={36} /><Skeleton h={36} /></Stack>
              : actual.tipo === 'error' ? (
                <Alert color="red" role="alert">
                  <Group justify="space-between">
                    <Text size="sm">
                      {actual.error instanceof ApiError && actual.error.status === 403
                        ? 'No tienes permiso para ver esta página.'
                        : mensajeDeError(actual.error)}
                    </Text>
                    {(!(actual.error instanceof ApiError) || actual.error.status >= 500) &&
                      <Button size="xs" variant="light" onClick={() => cambiarIntento((anterior) => anterior + 1)}>Reintentar</Button>}
                  </Group>
                </Alert>
              ) : (
                <Stack>
                  {actual.pagina.registros.length
                    ? <TablaAuditoria key={solicitud} registros={actual.pagina.registros} movil={movil} />
                    : <Text c="dimmed">Ningún registro coincide con los filtros.</Text>}
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">{actual.pagina.total} registros</Text>
                    {actual.pagina.total > actual.pagina.tamano && <Pagination
                      total={Math.ceil(actual.pagina.total / actual.pagina.tamano)}
                      value={actual.pagina.pagina}
                      onChange={cambiarPagina}
                    />}
                  </Group>
                </Stack>
              )}
        </Paper>
      </Stack>
    </Container>
  )
}
