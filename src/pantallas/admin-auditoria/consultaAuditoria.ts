import { TEXTO_ACCION } from '../actividad/textosActividad'

export const ACCIONES: Record<string, string> = {
  ...TEXTO_ACCION,
  CUENTA_ACTIVADA: 'Cuenta activada',
  BUSQUEDA_POR_DOCUMENTO: 'Búsqueda por documento',
  CUENTA_SIN_ACTIVAR_ELIMINADA: 'Cuenta sin activar eliminada',
  MODULO_CONSULTO_USUARIO: 'Consulta de usuario por un módulo',
  MODULO_OBTUVO_DOCUMENTO: 'Consulta de documento por un módulo',
  ACCESO_DENEGADO: 'Acceso denegado',
  AUDITORIA_CONSULTADA: 'Auditoría consultada',
  AUDITORIA_EXPORTADA: 'Auditoría exportada',
  AUDITORIA_PURGADA: 'Auditoría purgada',
  CLIENTE_SERVICIO_CREADO: 'Cliente técnico creado',
  CLIENTE_SERVICIO_DESACTIVADO: 'Cliente técnico desactivado',
  CLIENTE_SERVICIO_REACTIVADO: 'Cliente técnico reactivado',
  SECRETO_SERVICIO_ROTADO: 'Secreto de cliente técnico rotado',
  SCOPE_CONCEDIDO: 'Scope concedido',
  SCOPE_REVOCADO: 'Scope revocado',
  SCOPE_CATALOGO_CREADO: 'Scope registrado',
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const nombres = ['objetivoUsuarioId', 'actorId', 'accion', 'resultado', 'ip', 'desde', 'hasta'] as const
const tamanos = ['50', '100', '200']
const horaLima = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
})

export function mostrarFechaLima(utc: string | null): string {
  const tiempo = Date.parse(utc ?? '')
  return Number.isFinite(tiempo) ? horaLima.format(tiempo) : ''
}

export function construirConsulta(entrada: URLSearchParams) {
  const consulta = new URLSearchParams()
  for (const nombre of nombres) {
    const valor = entrada.get(nombre)?.trim()
    if (valor) consulta.set(nombre, valor)
  }
  let error = ''
  const cuenta = consulta.get('objetivoUsuarioId')
  const desde = consulta.get('desde')
  const hasta = consulta.get('hasta')
  const accion = consulta.get('accion')
  const resultado = consulta.get('resultado')
  if (!consulta.size) error = 'Elige al menos un filtro.'
  else if (cuenta && !UUID.test(cuenta)) error = 'Escribe un identificador de cuenta válido.'
  else if (accion && !Object.hasOwn(ACCIONES, accion)) error = 'Elige una acción del catálogo.'
  else if (resultado && resultado !== 'EXITO' && resultado !== 'FALLO') error = 'Elige un resultado válido.'
  else if ([desde, hasta].some((valor) => valor !== null && !Number.isFinite(Date.parse(valor)))) error = 'Revisa las fechas.'
  else if (desde && hasta && Date.parse(desde) > Date.parse(hasta)) error = 'La fecha inicial no puede ser posterior a la final.'

  const tamano = entrada.get('tamano') ?? '50'
  const pagina = Number(entrada.get('pagina') ?? 1)
  consulta.set('tamano', tamanos.includes(tamano) ? tamano : '50')
  consulta.set('pagina', String(Number.isSafeInteger(pagina) && pagina >= 1 && pagina <= 2_147_483_647 ? pagina : 1))
  return { consulta, error }
}
