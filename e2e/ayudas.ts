// Ayudas de la suite E2E (FEAT-12-T3): cuentas fixture del backend con la
// contraseña solo por variable de entorno (nunca en el repositorio), pasos de
// inicio de sesión y lectura del OTP en el receptor de correo de pruebas.
//
// El receptor se habla por su API HTTP (compatible con Mailpit:
// GET /api/v1/messages y GET /api/v1/message/{id}); la URL es E2E_CORREO_API.
import { execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { promisify } from 'node:util'
import { expect, type APIRequestContext, type Page } from '@playwright/test'

/** Cuentas fixture del backend (`g7.fixtures.cuentas.*`), dominio @fixtures.g7.test. */
export const CORREO_CLIENTE = process.env.E2E_CORREO_CLIENTE ?? 'cliente.a@fixtures.g7.test'
export const CORREO_ADMIN = process.env.E2E_CORREO_ADMIN ?? 'admin@fixtures.g7.test'
/** VENDEDOR: tiene `cliente.registrar`/`cliente.buscar`, pero ni `usuario.ver` ni `auditoria.ver`. */
export const CORREO_VENDEDOR = process.env.E2E_CORREO_VENDEDOR ?? 'vendedor.v@fixtures.g7.test'

const API_CORREO = (process.env.E2E_CORREO_API || 'http://localhost:8025').replace(/\/+$/, '')

/**
 * Hay receptor de correo de pruebas si `E2E_CORREO_API` tiene valor o si la suite
 * corre en local (sin `E2E_BASE_URL`), donde se usa el receptor por defecto.
 * Contra el despliegue de Render el correo es real y no hay receptor que leer.
 * Un secreto de GitHub que no existe llega como cadena vacía: no cuenta como receptor.
 */
export const HAY_RECEPTOR_CORREO =
  Boolean(process.env.E2E_CORREO_API) || process.env.E2E_BASE_URL === undefined

/** Contraseña común de las fixtures: nunca en el repo; la define quien levanta el stack. */
export function contrasenaDeFixtures(): string {
  const clave = process.env.E2E_CUENTAS_CLAVE
  if (!clave) {
    throw new Error(
      'Falta E2E_CUENTAS_CLAVE: la contraseña de las cuentas fixture viaja solo por variable de entorno. Ver e2e/README.md.',
    )
  }
  return clave
}

export async function rellenarInicioSesion(page: Page, correo: string, contrasena: string): Promise<void> {
  // Rol textbox + nombre accesible: el <label> de Mantine lleva «*» de requerido
  // (getByLabel exacto no emparejaría) y «Mostrar contraseña» es un botón, no textbox.
  await page.getByRole('textbox', { name: 'Correo', exact: true }).fill(correo)
  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill(contrasena)
}

export async function enviarInicioSesion(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
}

/**
 * Navega dentro de la SPA sin recargar: los tokens viven solo en memoria
 * (sin localStorage ni cookies), así que una recarga perdería la sesión.
 */
export async function navegarEnSpa(page: Page, ruta: string): Promise<void> {
  await page.evaluate((destino) => {
    window.history.pushState({}, '', destino)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, ruta)
}

export async function iniciarSesion(page: Page, correo: string, contrasena: string): Promise<void> {
  await page.goto('/login')
  await rellenarInicioSesion(page, correo, contrasena)
  await enviarInicioSesion(page)
}

/** Tras verificar el código, la SPA abre el destino por defecto de los permisos (FRONT-00 §1.4). */
export async function esperarDestinoTrasSesion(page: Page, destino: '/mi-cuenta' | '/admin/usuarios'): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`${destino}$`))
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
}

interface ResumenCorreo {
  ID: string
  Recipients?: string[]
  To?: string | Array<string | { Address?: string; address?: string }>
}

function destinatarios(resumen: ResumenCorreo): string[] {
  const brutos = resumen.Recipients ?? resumen.To
  if (!brutos) return []
  const lista = Array.isArray(brutos) ? brutos : [brutos]
  return lista.map((d) => (typeof d === 'string' ? d : (d.Address ?? d.address ?? '')))
}

async function correosRecientes(solicitud: APIRequestContext): Promise<ResumenCorreo[]> {
  const respuesta = await solicitud.get(`${API_CORREO}/api/v1/messages`)
  if (!respuesta.ok()) {
    throw new Error(
      `El receptor de correo no responde en ${API_CORREO} (HTTP ${respuesta.status()}). Ver e2e/README.md.`,
    )
  }
  const datos = (await respuesta.json()) as { messages?: ResumenCorreo[] }
  return datos.messages ?? []
}

/** Marca de los correos ya presentes: el OTP nuevo debe llegar después de esta marca. */
export async function idsDeCorreos(solicitud: APIRequestContext): Promise<Set<string>> {
  const recientes = await correosRecientes(solicitud)
  return new Set(recientes.map((correo) => correo.ID))
}

/**
 * Espera el correo OTP del backend (asunto «Tu código de verificación»,
 * EntregaOtpSmtp) dirigido a `destinatario` y devuelve el código de 6 dígitos.
 */
export async function esperarCodigoOtp(
  solicitud: APIRequestContext,
  destinatario: string,
  anteriores: Set<string>,
): Promise<string> {
  const limite = Date.now() + 45_000
  let ultimo = 'sin intentos'
  while (Date.now() < limite) {
    const recientes = await correosRecientes(solicitud)
    const nuevo = recientes.find(
      (correo) =>
        !anteriores.has(correo.ID) &&
        destinatarios(correo).some((destino) => destino.toLowerCase() === destinatario.toLowerCase()),
    )
    if (nuevo) {
      const respuesta = await solicitud.get(`${API_CORREO}/api/v1/message/${nuevo.ID}`)
      const cuerpo = (await respuesta.json()) as { Text?: string; HTML?: string }
      const texto = cuerpo.Text ?? (cuerpo.HTML ?? '').replace(/<[^>]+>/g, ' ')
      const codigo = texto.match(/\b(\d{6})\b/)
      if (codigo) return codigo[1]
      ultimo = 'el correo nuevo no contiene un código de 6 dígitos'
    } else {
      ultimo = 'aún no hay un correo nuevo para esa dirección'
    }
    await new Promise((resolver) => setTimeout(resolver, 500))
  }
  throw new Error(`No llegó el OTP a ${destinatario} en ${API_CORREO}: ${ultimo}.`)
}

/**
 * Inicio de sesión de administración completa (FRONT-04): el rol de gestión exige
 * segundo factor y el código llega al receptor de correo de pruebas.
 */
export async function iniciarSesionAdministrador(page: Page, solicitud: APIRequestContext): Promise<void> {
  const anteriores = await idsDeCorreos(solicitud)
  await iniciarSesion(page, CORREO_ADMIN, contrasenaDeFixtures())
  await expect(page).toHaveURL(/\/otp/)
  const codigo = await esperarCodigoOtp(solicitud, CORREO_ADMIN, anteriores)
  await page.getByLabel('Dígito 1 de 6', { exact: true }).pressSequentially(codigo, { delay: 40 })
  // Sin esta espera navegar con la sesión aún sin abrir saltaría al login.
  await esperarDestinoTrasSesion(page, '/admin/usuarios')
}

const ejecutarPsql = promisify(execFile)

/** UUID de la cuenta fixture A. `token_un_uso` no tiene FK, pero se usa una cuenta real por si la añaden. */
const CUENTA_FIXTURE = '00000000-0000-4000-8000-00000000f00a'

/** Conexión de `psql`: las PG* del job aislado, con los defectos de `e2e/stack.yml`. */
function variablesPsql(): Record<string, string> {
  return {
    PGHOST: process.env.PGHOST ?? '127.0.0.1',
    PGPORT: process.env.PGPORT ?? process.env.E2E_DB_PUERTO ?? '5432',
    PGUSER: process.env.PGUSER ?? process.env.E2E_DB_USUARIO ?? 'auth_e2e',
    PGPASSWORD: process.env.PGPASSWORD ?? process.env.E2E_DB_CLAVE ?? 'auth_e2e',
    PGDATABASE: process.env.PGDATABASE ?? process.env.E2E_DB ?? 'auth_e2e',
  }
}

function primerRenglon(error: unknown): string {
  if (error && typeof error === 'object' && 'stderr' in error) {
    const salida = String(error.stderr ?? '').trim()
    if (salida) return salida.split('\n')[0]
  }
  return error instanceof Error ? error.message : String(error)
}

export type FixtureEnlace =
  | { creado: true; token: string }
  | { creado: false; motivo: string }

/**
 * Enlace de activación ya vencido (H6-JLL-01). La SPA no puede fabricarlo sola:
 * el backend emite con 72 h de vigencia y reemitir marca el anterior como
 * usado —`ENLACE_YA_USADO`—, nunca como vencido. Se inserta el hash SHA-256 de un
 * valor claro generado aquí; `TokenVerificacion.vigenteEn` lo rechaza y el
 * controlador responde 410 `ENLACE_EXPIRADO`.
 *
 * Requiere `psql` y las variables PG*: el job «E2E Playwright en entorno aislado»
 * las define; en local, las de `e2e/stack.yml`. Sin ellas devuelve `motivo` y el
 * caso se omite en lugar de fallar.
 */
export async function enlaceActivacionVencido(): Promise<FixtureEnlace> {
  const token = randomBytes(32).toString('base64url')
  const hash = createHash('sha256').update(token, 'utf8').digest('hex')
  if (!/^[0-9a-f]{64}$/.test(hash)) return { creado: false, motivo: `Hash de token inesperado: ${hash}` }

  // `ck_token_un_uso_expiracion` exige expiracion > creado_en: ambas en el pasado,
  // con la expiración más reciente, para que el enlace exista y esté vencido.
  const sql = [
    'INSERT INTO token_un_uso (proposito, usuario_id, hash_token, expiracion, usado, creado_en)',
    `VALUES ('ACTIVACION', '${CUENTA_FIXTURE}', '${hash}',`,
    "        now() - interval '1 day', false, now() - interval '3 days');",
  ].join(' ')

  try {
    await ejecutarPsql(
      'psql',
      ['-X', '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql],
      { env: { ...process.env, ...variablesPsql() }, timeout: 15_000 },
    )
  } catch (error) {
    return { creado: false, motivo: `No se pudo crear el enlace vencido en la BD de pruebas: ${primerRenglon(error)}` }
  }
  return { creado: true, token }
}
