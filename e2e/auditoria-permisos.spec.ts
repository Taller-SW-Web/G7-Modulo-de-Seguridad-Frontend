// H6-JLL-01 — permisos diferenciados en Auditoría (SPEC-12, CHR-01 + DAV-02,
// fusionados el 6-dic-2026): `auditoria.ver` (solo `ADMIN_SISTEMA`, SPEC-11)
// abre el panel y consulta; CLIENTE y VENDEDOR se quedan en el guard `RutaAdmin`
// sin montar la pantalla, así que no llegan a pedir datos.
import { expect, test, type Page } from '@playwright/test'
import {
  CORREO_CLIENTE,
  CORREO_VENDEDOR,
  HAY_RECEPTOR_CORREO,
  contrasenaDeFixtures,
  esperarDestinoTrasSesion,
  iniciarSesion,
  iniciarSesionAdministrador,
  navegarEnSpa,
} from './ayudas'

test('auditoria.ver abre el panel y la consulta responde con registros', async ({ page, request }) => {
  test.skip(!HAY_RECEPTOR_CORREO, 'Sin receptor de correo de pruebas: se cubre en el E2E aislado.')
  await iniciarSesionAdministrador(page, request)
  await navegarEnSpa(page, '/admin/auditoria')
  await expect(page).toHaveURL(/\/admin\/auditoria/)
  // El guard deja pasar a quien tiene auditoria.ver: no es el aviso de permiso.
  await expect(page.getByRole('heading', { name: 'Auditoría' })).toBeVisible()
  await expect(page.getByText('Acceso restringido')).toHaveCount(0)

  // Sin filtros la pantalla no consulta (`construirConsulta` pide al menos uno).
  const consulta = page.waitForResponse((respuesta) => new URL(respuesta.url()).pathname === '/api/v1/auditoria')
  await page.getByLabel('Resultado').selectOption('EXITO')
  await page.getByRole('button', { name: 'Buscar' }).click()
  // CHR-01 (backend #112): la consulta del administrador responde 200.
  expect((await consulta).status()).toBe(200)
  await expect(page.getByText(/\d+ registros/)).toBeVisible()
})

test('Auditoría con sesión de CLIENTE queda bloqueada sin pedir datos', async ({ page }) => {
  await iniciarSesion(page, CORREO_CLIENTE, contrasenaDeFixtures())
  await esperarDestinoTrasSesion(page, '/mi-cuenta')
  await sinConsultaDeAuditoria(page)
})

test('Auditoría con sesión de VENDEDOR queda bloqueada sin pedir datos', async ({ page }) => {
  test.skip(Boolean(process.env.E2E_BASE_URL), 'La cuenta fixture de vendedor pertenece al E2E aislado.')
  // VENDEDOR solo tiene `cliente.registrar` y `cliente.buscar` (SPEC-11): es la
  // cuenta que diferencia permisos sobre el mismo endpoint.
  await iniciarSesion(page, CORREO_VENDEDOR, contrasenaDeFixtures())
  await esperarDestinoTrasSesion(page, '/mi-cuenta')
  await sinConsultaDeAuditoria(page)
})

/**
 * Navega a `/admin/auditoria` y comprueba que el guard la bloquea antes de montar
 * la pantalla: la alerta de permiso aparece y no se emite ninguna llamada a
 * `GET /api/v1/auditoria`.
 */
async function sinConsultaDeAuditoria(page: Page): Promise<void> {
  const consultas: string[] = []
  page.on('request', (solicitud) => {
    if (new URL(solicitud.url()).pathname === '/api/v1/auditoria') consultas.push(solicitud.url())
  })

  await navegarEnSpa(page, '/admin/auditoria')
  await expect(page).toHaveURL(/\/admin\/auditoria/)
  await expect(page.getByText('Acceso restringido')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('No tienes permiso para realizar esta acción.')

  await page.waitForTimeout(500)
  expect(consultas).toEqual([])
}
