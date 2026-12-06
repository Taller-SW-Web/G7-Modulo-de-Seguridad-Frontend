// H6-JLL-01 — activación de cuenta (SPEC-03 RF-03.5, FEAT-13-T2). El enlace
// vencido se distingue del incompleto y ninguno de los dos activa la cuenta:
// el backend responde 410 `ENLACE_EXPIRADO` y la SPA muestra el aviso de 72 h.
// El enlace vencido es un fixture: la SPA no puede fabricarlo sola (ver
// `enlaceActivacionVencido` en ayudas.ts y e2e/README.md).
import { expect, test } from '@playwright/test'
import { enlaceActivacionVencido } from './ayudas'

test('enlace incompleto: sin token solo se avisa y no se ofrece el formulario', async ({ page }) => {
  await page.goto('/activar-cuenta')
  await expect(page.getByRole('alert')).toContainText('El enlace está incompleto.')
  await expect(page.getByRole('button', { name: 'Activar mi cuenta' })).toHaveCount(0)
})

test('enlace vencido: responde 410 y muestra el aviso de 72 horas', async ({ page }) => {
  const fixture = await enlaceActivacionVencido()
  if (!fixture.creado) {
    test.skip(true, fixture.motivo)
    return
  }

  await page.goto(`/activar-cuenta?token=${encodeURIComponent(fixture.token)}`)
  // FRONT-00 §1.5: el token solo vive en memoria, se retira de la barra de direcciones.
  await expect(page).not.toHaveURL(/token=/)

  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill('Prueba-1234!')
  await page.getByRole('textbox', { name: 'Repite la contraseña', exact: true }).fill('Prueba-1234!')
  await page.getByRole('checkbox').check()

  // El token vencido se rechaza antes de la política de contraseña, así que el
  // 410 es lo único que puede llegar: un 204 activaría la cuenta por error.
  const activacion = page.waitForResponse((respuesta) => respuesta.url().endsWith('/auth/activar-cuenta'))
  await page.getByRole('button', { name: 'Activar mi cuenta' }).click()
  expect((await activacion).status()).toBe(410)

  await expect(page.getByRole('alert')).toContainText('Este enlace venció')
  // El mensaje completo vive en ActivacionCuentaPage (`aviso.vencido`).
  await expect(page.getByRole('alert')).toContainText('duran 72 horas')
})
