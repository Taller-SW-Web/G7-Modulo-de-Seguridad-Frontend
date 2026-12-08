import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { crearAlmacenSesion } from '../../shared/almacenSesion'
import { ApiError } from '../../shared/errores'
import type { PoliticaPassword } from '../../shared/tipos'
import { renderizar, sesionDe } from '../../test/renderizar'
import { TEXTOS_ACTIVACION } from './ActivacionCuentaPage'

const politica: PoliticaPassword = {
  longitudMinima: 10, requiereMayuscula: true, requiereMinuscula: true, requiereDigito: true,
  requiereCaracterEspecial: true, rechazaComunes: true, rechazaDatosPersonales: true, historial: 5,
}
const CLAVE = 'Zorzal-Andino-2026!'

function api(activarCuenta = vi.fn().mockResolvedValue(undefined)) {
  return { activarCuenta, politicaPassword: vi.fn().mockResolvedValue(politica) }
}

async function completar(user: ReturnType<typeof userEvent.setup>, { terminos = true, repetir = CLAVE } = {}) {
  await user.type(await screen.findByLabelText(/^Contraseña/), CLAVE)
  await user.type(screen.getByLabelText(/^Repite la contraseña/), repetir)
  if (terminos) await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Activar mi cuenta' }))
}

describe('FEAT-13 activación de cuenta (SPEC-03 RF-03.5, issue #36)', () => {
  it('ESC-03.5: define la contraseña, acepta los términos y lleva al login', async () => {
    const user = userEvent.setup()
    const servicios = api()
    renderizar(servicios, '/activar-cuenta?token=tok-123')

    await completar(user)

    expect(await screen.findByText(TEXTOS_ACTIVACION.activada)).toBeTruthy()
    expect(servicios.activarCuenta).toHaveBeenCalledWith('tok-123', CLAVE)
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText(TEXTOS_ACTIVACION.activada)).toBeTruthy() // aviso en el login
  })

  it('sin aceptar los términos o con contraseñas distintas no llama al backend', async () => {
    const user = userEvent.setup()
    const servicios = api()
    renderizar(servicios, '/activar-cuenta?token=tok-123')

    await completar(user, { terminos: false, repetir: 'otra-cosa' })

    expect(await screen.findByText(TEXTOS_ACTIVACION.terminos)).toBeTruthy()
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy()
    expect(servicios.activarCuenta).not.toHaveBeenCalled()
  })

  it('H6-EVA-02: al enviar con errores lleva el foco al primer campo inválido y lo marca', async () => {
    const user = userEvent.setup()
    renderizar(api(), '/activar-cuenta?token=tok-123')
    const contrasena = await screen.findByLabelText(/^Contraseña/)
    const enviar = screen.getByRole('button', { name: 'Activar mi cuenta' })
    expect(contrasena.getAttribute('aria-invalid')).not.toBe('true')

    await user.click(enviar)
    expect(document.activeElement).toBe(contrasena)
    expect(contrasena.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('checkbox').getAttribute('aria-invalid')).toBe('true')

    await user.type(contrasena, CLAVE)
    await user.click(enviar)
    expect(document.activeElement).toBe(screen.getByLabelText(/^Repite la contraseña/))

    await user.type(screen.getByLabelText(/^Repite la contraseña/), CLAVE)
    await user.click(enviar)
    expect(document.activeElement).toBe(screen.getByRole('checkbox'))
  })

  it('H6-EVA-02: mientras cargan las reglas no avisa de un fallo; si fallan, sí', async () => {
    let fallar: (motivo: Error) => void = () => {}
    const politicaPassword = vi.fn().mockReturnValue(new Promise((_, rechazar) => { fallar = rechazar }))
    renderizar({ ...api(), politicaPassword }, '/activar-cuenta?token=tok-123')

    expect(await screen.findByText(TEXTOS_ACTIVACION.cargandoReglas)).toBeTruthy()
    expect(screen.queryByText(/No pudimos cargar las reglas/)).toBeNull()
    fallar(new Error('sin red'))
    expect(await screen.findByText(/No pudimos cargar las reglas/)).toBeTruthy()
  })

  it('los dos botones para ver la contraseña se anuncian en español', async () => {
    renderizar(api(), '/activar-cuenta?token=tok-123')
    expect(await screen.findByRole('button', { name: 'Mostrar contraseña', hidden: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mostrar confirmación', hidden: true })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /toggle/i, hidden: true })).toBeNull()
  })

  it('ESC-03.4: 422 marca las reglas incumplidas y deja el formulario para reintentar', async () => {
    const user = userEvent.setup()
    const servicios = api(vi.fn().mockRejectedValue(new ApiError(422, { status: 422, code: 'POLITICA_INCUMPLIDA',
      errores: [{ regla: 'CONTRASENA_COMUN' }] }, null)))
    renderizar(servicios, '/activar-cuenta?token=tok-123')

    await completar(user)

    expect(await screen.findByText('La contraseña no cumple las reglas marcadas.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Activar mi cuenta' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText(/^Contraseña/))
  })

  it.each([
    ['ENLACE_EXPIRADO', TEXTOS_ACTIVACION.vencido],
    ['ENLACE_YA_USADO', TEXTOS_ACTIVACION.yaUsado],
  ])('410 %s muestra su mensaje y no el formulario', async (code, texto) => {
    const user = userEvent.setup()
    renderizar(api(vi.fn().mockRejectedValue(new ApiError(410, { status: 410, code }, null))), '/activar-cuenta?token=tok-123')

    await completar(user)

    expect(await screen.findByText(texto)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ir a iniciar sesión' }).getAttribute('href')).toBe('/login')
    expect(screen.queryByRole('button', { name: 'Activar mi cuenta' })).toBeNull()
  })

  it('la casilla enlaza al texto de los términos 2026-11-v1 en otra pestaña', async () => {
    renderizar(api(), '/activar-cuenta?token=tok-123')
    const enlace = await screen.findByRole('link', { name: 'términos y condiciones' })
    expect(enlace.getAttribute('href')).toBe('/terminos')
    expect(enlace.getAttribute('target')).toBe('_blank')
  })

  it('con otra sesión abierta avisa y la cierra antes de ir al login', async () => {
    const user = userEvent.setup()
    const almacen = crearAlmacenSesion(); almacen.aceptar(sesionDe(['usuario.ver'], ['ADMIN_SISTEMA']))
    const logout = vi.fn().mockResolvedValue(undefined)
    renderizar({ ...api(), logout }, '/activar-cuenta?token=tok-123', almacen)

    await completar(user)

    expect(await screen.findByText(new RegExp(TEXTOS_ACTIVACION.otraSesion))).toBeTruthy()
    expect(screen.queryByText(/ana@g7\.test/)).toBeNull() // el correo de la otra sesión va enmascarado
    await user.click(screen.getByRole('button', { name: 'Cerrar esa sesión e iniciar sesión' }))

    expect(logout).toHaveBeenCalledWith('refresh-1')
    expect(almacen.estado().tipo).toBe('sin-sesion')
    expect(await screen.findByText(TEXTOS_ACTIVACION.activada)).toBeTruthy() // aviso en el login
    expect(screen.getByRole('button', { name: /iniciar sesión/i })).toBeTruthy()
  })

  it('sin token avisa que el enlace está incompleto', async () => {
    renderizar(api(), '/activar-cuenta')
    expect(await screen.findByText(TEXTOS_ACTIVACION.incompleto)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ir a iniciar sesión' }).getAttribute('href')).toBe('/login')
    expect(screen.queryByLabelText(/^Contraseña/)).toBeNull()
  })
})
