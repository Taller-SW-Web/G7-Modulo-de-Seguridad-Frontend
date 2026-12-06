import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { crearAlmacenSesion } from '../../shared/almacenSesion'
import { ApiError } from '../../shared/errores'
import { renderizar, sesionDe } from '../../test/renderizar'

const cuenta = '00000000-0000-4000-8000-00000000f00a'

function administrador(permisos = ['usuario.ver', 'auditoria.ver']) {
  const almacen = crearAlmacenSesion()
  almacen.aceptar(sesionDe(permisos, ['ADMIN_SISTEMA']))
  return almacen
}

describe('Auditoría administrativa', () => {
  it('espera una búsqueda explícita y muestra el detalle del evento', async () => {
    const consultarAuditoria = vi.fn().mockResolvedValue({
      registros: [{
        id: 'evento-1', fecha: '2026-12-03T13:25:00Z', accion: 'ROL_ASIGNADO',
        resultado: 'EXITO', actorTipo: 'USUARIO', actorId: cuenta, objetivoUsuarioId: cuenta,
        detalle: { rol: 'VENDEDOR' },
      }],
      pagina: 1, tamano: 50, total: 1,
    })
    renderizar({ consultarAuditoria }, '/admin/auditoria', administrador())
    expect(consultarAuditoria).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Cuenta afectada'), { target: { value: cuenta } })
    expect(consultarAuditoria).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    await screen.findByText('Rol asignado')
    expect(consultarAuditoria.mock.calls[0][0].get('objetivoUsuarioId')).toBe(cuenta)
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle' }))
    expect(screen.getByText('VENDEDOR', { exact: false })).toBeTruthy()
  })

  it('consulta al abrir el enlace con la cuenta ya filtrada', async () => {
    const consultarAuditoria = vi.fn().mockResolvedValue({ registros: [], pagina: 1, tamano: 50, total: 0 })
    renderizar({ consultarAuditoria }, `/admin/auditoria?objetivoUsuarioId=${cuenta}`, administrador())
    await screen.findByText('Ningún registro coincide con los filtros.')
    expect(consultarAuditoria).toHaveBeenCalledTimes(1)
    expect(consultarAuditoria.mock.calls[0][0].get('objetivoUsuarioId')).toBe(cuenta)
  })

  it('mantiene cerrado el panel y no consulta sin el permiso', async () => {
    const consultarAuditoria = vi.fn()
    renderizar({ consultarAuditoria }, `/admin/auditoria?objetivoUsuarioId=${cuenta}`, administrador(['usuario.ver']))
    await waitFor(() => expect(screen.getByText('Acceso restringido')).toBeTruthy())
    expect(screen.queryByRole('link', { name: 'Auditoría' })).toBeNull()
    expect(consultarAuditoria).not.toHaveBeenCalled()
  })

  it('mantiene los filtros al paginar y envía las fechas de Lima en UTC', async () => {
    const consultarAuditoria = vi.fn().mockImplementation((filtros: URLSearchParams) => Promise.resolve({
      registros: [], pagina: Number(filtros.get('pagina')), tamano: 50, total: 51,
    }))
    renderizar({ consultarAuditoria }, '/admin/auditoria', administrador())
    fireEvent.change(screen.getByLabelText('Desde (Lima)'), { target: { value: '2026-12-03T08:25' } })
    fireEvent.change(screen.getByLabelText('Resultado'), { target: { value: 'FALLO' } })
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))

    fireEvent.click(await screen.findByRole('button', { name: '2' }))
    await waitFor(() => expect(consultarAuditoria).toHaveBeenCalledTimes(2))
    expect(Object.fromEntries(consultarAuditoria.mock.calls[1][0])).toEqual({
      resultado: 'FALLO', desde: '2026-12-03T13:25:00.000Z', pagina: '2', tamano: '50',
    })
  })

  it('muestra la denegación de la API aunque la sesión tenía el permiso', async () => {
    const consultarAuditoria = vi.fn().mockRejectedValue(new ApiError(403, { code: 'SCOPE_INSUFICIENTE' }, null))
    renderizar({ consultarAuditoria }, `/admin/auditoria?objetivoUsuarioId=${cuenta}`, administrador())
    expect(await screen.findByText('No tienes permiso para ver esta página.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('muestra filtros plegables y registros como tarjetas en móvil', async () => {
    const matchMedia = window.matchMedia
    window.matchMedia = (query) => ({
      ...matchMedia(query),
      matches: query === '(max-width: 36em)',
    })
    try {
      const consultarAuditoria = vi.fn().mockResolvedValue({
        registros: [{
          id: 'evento-2', fecha: '2026-12-03T13:25:00Z', accion: 'CUENTA_BLOQUEADA',
          resultado: 'EXITO', actorTipo: 'USUARIO', objetivoUsuarioId: cuenta,
        }],
        pagina: 1, tamano: 50, total: 1,
      })
      renderizar({ consultarAuditoria }, `/admin/auditoria?objetivoUsuarioId=${cuenta}`, administrador())
      const filtros = await screen.findByRole('button', { name: 'Filtros' })
      expect(filtros.getAttribute('aria-expanded')).toBe('false')
      fireEvent.click(filtros)
      expect(filtros.getAttribute('aria-expanded')).toBe('true')
      expect((await screen.findByRole('article')).textContent).toContain('Cuenta bloqueada')
      expect(screen.queryByRole('table')).toBeNull()
    } finally {
      window.matchMedia = matchMedia
    }
  })
})
