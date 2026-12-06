import { Alert, Button, Group, NativeSelect, Paper, SimpleGrid, Stack, Text, TextInput } from '@mantine/core'
import { useState, type FormEvent } from 'react'
import { ACCIONES, construirConsulta, mostrarFechaLima } from './consultaAuditoria'

export function FiltrosAuditoria({ inicial, buscar, movil }: {
  inicial: string
  buscar: (filtros: URLSearchParams) => void
  movil: boolean
}) {
  const valores = new URLSearchParams(inicial)
  const [error, mostrarError] = useState('')
  const [abiertos, abrir] = useState(false)

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const campos = new URLSearchParams()
    for (const [nombre, valor] of new FormData(evento.currentTarget)) {
      if (typeof valor === 'string' && valor) campos.set(nombre, valor)
    }
    for (const nombre of ['desde', 'hasta']) {
      const valor = campos.get(nombre)
      if (valor) {
        const fecha = Date.parse(`${valor}-05:00`)
        if (!Number.isFinite(fecha)) {
          mostrarError('Revisa las fechas.')
          return
        }
        campos.set(nombre, new Date(fecha).toISOString())
      }
    }
    const { consulta, error: validacion } = construirConsulta(campos)
    mostrarError(validacion)
    if (!validacion) buscar(consulta)
  }

  const formulario = (
    <Paper withBorder p="md" radius="md" component="form" onSubmit={enviar}>
      <Stack gap="sm">
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
          <TextInput label="Cuenta afectada" name="objetivoUsuarioId" defaultValue={valores.get('objetivoUsuarioId') ?? ''} />
          <TextInput label="Actor" name="actorId" defaultValue={valores.get('actorId') ?? ''} />
          <NativeSelect
            label="Acción"
            name="accion"
            data={[{ value: '', label: 'Todas' }, ...Object.entries(ACCIONES).map(([value, label]) => ({ value, label }))]}
            defaultValue={valores.get('accion') ?? ''}
          />
          <NativeSelect label="Resultado" name="resultado" defaultValue={valores.get('resultado') ?? ''}
            data={[{ value: '', label: 'Todos' }, { value: 'EXITO', label: 'Correcto' }, { value: 'FALLO', label: 'Fallido' }]} />
          <TextInput label="Dirección IP" name="ip" defaultValue={valores.get('ip') ?? ''} />
          <TextInput label="Desde (Lima)" name="desde" type="datetime-local"
            defaultValue={mostrarFechaLima(valores.get('desde')).replace(' ', 'T')} />
          <TextInput label="Hasta (Lima)" name="hasta" type="datetime-local"
            defaultValue={mostrarFechaLima(valores.get('hasta')).replace(' ', 'T')} />
          <NativeSelect label="Por página" name="tamano" defaultValue={valores.get('tamano') ?? '50'} data={['50', '100', '200']} />
        </SimpleGrid>
        {error && <Alert color="red" role="alert">{error}</Alert>}
        <Group justify="space-between">
          <Text size="sm" c="dimmed">Tus consultas también quedan registradas en la auditoría.</Text>
          <Button type="submit">Buscar</Button>
        </Group>
      </Stack>
    </Paper>
  )

  if (!movil) return formulario

  return (
    <Stack gap="xs">
      <Button type="button" variant="default" aria-expanded={abiertos} onClick={() => abrir(!abiertos)}>
        Filtros
      </Button>
      <div hidden={!abiertos}>{formulario}</div>
    </Stack>
  )
}
