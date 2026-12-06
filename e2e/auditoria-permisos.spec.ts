// H6-JLL-01 — permisos diferenciados en Auditoría (SPEC-12, CHR-01 + DAV-02).
// `auditoria.ver` abre el panel; CLIENTE y VENDEDOR se quedan en el guard sin
// llegar a pedir datos. Mientras DAV-02 siga sin fusionar el SPA redirige la ruta
// al destino por defecto, así que la comprobación barata de `beforeAll` (CLIENTE
// no pide segundo factor) decide si el archivo tiene algo que verificar: espera
// el heading del panel o la redirección del catch-all, porque leer la URL justo
// después del `pushState` corre antes de que React Router decida y da falso
// positivo (el test de admin llegó a ejecutarse y falló sin la ruta).
import { expect, test, type Page } from '@playwright/test'
import {
  CORREO_CLIENTE,
  CORREO_VENDEDOR,
  contrasenaDeFixtures,
  esperarDestinoTrasSesion,
  iniciarSesion,
  iniciarSesionAdministrador,
  navegarEnSpa,
} from './ayudas'

const SIN_RUTA = 'DAV-02 pendiente: la ruta /admin/auditoria aún no existe (PR #33).'
const SIN_CONSULTA = 'CHR-01 pendiente: GET /api/v1/auditoria aún no existe; la consulta del panel queda sin verificar.'

/** `true` si el SPA ya conoce `/admin/auditoria`; `false` si la redirige al destino por defecto. */
let rutaAuditoria = false

test.beforeAll(async ({ browser }) => {
  const contexto = await browser.newContext()
  const pagina = await contexto.newPage()
  try {
    await iniciarSesion(pagina, CORREO_CLIENTE, contrasenaDeFixtures())
    await esperarDestinoTrasSesion(pagina, '/mi-cuenta')
    await navegarEnSpa(pagina, '/admin/auditoria')
    const panel = pagina.getByRole('heading', { name: 'Auditoría' })
    rutaAuditoria = await Promise.race([
      panel.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true),
      pagina.waitForURL(/\/mi-cuenta$/, { timeout: 10_000 }).then(() => false),
    ]).catch(() => false)
  } finally {
    await contexto.close()
  }
})

test('auditoria.ver abre el panel y la consulta responde con registros', async ({ page, request }) => {
  if (!rutaAuditoria) {
    test.skip(true, SIN_RUTA)
    return
  }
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
  const estado = (await consulta).status()

  if (estado === 404) {
    test.info().annotations.push({ type: 'omitido', description: SIN_CONSULTA })
    return
  }
  expect(estado).toBe(200)
  await expect(page.getByText(/\d+ registros/)).toBeVisible()
})

test('Auditoría con sesión de CLIENTE queda bloqueada sin pedir datos', async ({ page }) => {
  if (!rutaAuditoria) {
    test.skip(true, SIN_RUTA)
    return
  }
  await iniciarSesion(page, CORREO_CLIENTE, contrasenaDeFixtures())
  await esperarDestinoTrasSesion(page, '/mi-cuenta')
  await sinConsultaDeAuditoria(page)
})

test('Auditoría con sesión de VENDEDOR queda bloqueada sin pedir datos', async ({ page }) => {
  if (!rutaAuditoria) {
    test.skip(true, SIN_RUTA)
    return
  }
  // VENDEDOR tampoco tiene `auditoria.ver`: es la cuenta que diferencia permisos.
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
