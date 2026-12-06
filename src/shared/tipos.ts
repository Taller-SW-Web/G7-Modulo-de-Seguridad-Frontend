// Tipos del contrato OpenAPI de G7 (specs/contrato-api/openapi.yaml) que usa la SPA.

export type CodigoRol =
  | 'CLIENTE'
  | 'VENDEDOR'
  | 'ADMIN_VENTAS'
  | 'GESTOR_DESPACHO'
  | 'GESTOR_COMERCIAL'
  | 'ADMIN_SISTEMA'

export const CODIGOS_ROL: readonly CodigoRol[] = [
  'CLIENTE',
  'VENDEDOR',
  'ADMIN_VENTAS',
  'GESTOR_DESPACHO',
  'GESTOR_COMERCIAL',
  'ADMIN_SISTEMA',
]

export type EstadoCuenta = 'ACTIVO' | 'INACTIVO' | 'BLOQUEADO' | 'PENDIENTE_VERIFICACION'

export const ESTADOS_CUENTA: readonly EstadoCuenta[] = [
  'ACTIVO',
  'INACTIVO',
  'BLOQUEADO',
  'PENDIENTE_VERIFICACION',
]

/** Error RFC 7807. Se ramifica por `code`, nunca por `detail`. */
export interface Problem {
  type?: string
  title?: string
  status?: number
  code?: string
  detail?: string
  instance?: string
  errores?: { campo?: string; mensaje?: string; regla?: string; esperado?: unknown }[]
  intentosRestantes?: number
}

export interface UsuarioSesion {
  id: string
  nombreCompleto: string
  correo: string
  roles: CodigoRol[]
  /** Permisos efectivos del access (FEAT-16); el access cifrado no se puede leer. */
  permisos?: string[]
}

/** Cuerpo de `POST /auth/registro` (SPEC-01). La SPA siempre registra por `WEB`. */
export interface RegistroCliente {
  correo: string
  contrasena: string
  nombres: string
  apellidos: string
  celular: string
  aceptaTerminos: true
  canalOrigen: 'WEB'
}

/** `201` del registro: la cuenta queda pendiente y sin sesión (RF-01.7). */
export interface CuentaRegistrada {
  id: string
  estado: 'PENDIENTE_VERIFICACION'
}

export interface SesionIniciada {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresIn: number
  usuario: UsuarioSesion
}

export interface DesafioMfa {
  mfaRequerido: true
  challengeToken: string
  expiraEn: number
  canal?: 'EMAIL' | 'SMS'
}

export interface OtpEnviado {
  canal: 'EMAIL' | 'SMS'
  destinoEnmascarado: string
  /** Segundos de validez del código. */
  expiraEn: number
  /** Segundos restantes del desafío; el reenvío no lo prorroga. */
  desafioExpiraEn?: number
}

export interface CambioMfaEnviado {
  mfaChangeToken: string
  canal: 'EMAIL'
  destinoEnmascarado: string
  expiraEn: number
  cambioExpiraEn: number
}

export interface Bloqueo {
  tipo: 'AUTOMATICO' | 'MANUAL'
  hasta: string | null
  motivo?: string
}

export interface Usuario {
  id: string
  nombres?: string
  apellidos?: string
  nombreCompleto: string
  correo: string
  celular?: string
  estado: EstadoCuenta
  correoVerificado?: boolean
  celularVerificado?: boolean
  mfaHabilitado?: boolean
  roles: CodigoRol[]
  tipoDocumento?: 'DNI' | 'CE' | 'PASAPORTE'
  documentoEnmascarado?: string
  /** Atributos de rol: el backend los envía solo si el rol aplica (null = aún sin registrar). */
  fechaNacimiento?: string | null
  codigoVendedor?: string | null
  tienda?: string | null
  fechaIngreso?: string | null
  bloqueo?: Bloqueo | null
}

/** Dirección de entrega del titular (SPEC-16, RF-16.5). */
export interface Direccion {
  id: string
  etiqueta?: string | null
  departamento: string
  provincia: string
  distrito: string
  direccion: string
  referencia?: string | null
  esPredeterminada: boolean
}

export interface NuevaDireccion {
  etiqueta?: string
  departamento: string
  provincia: string
  distrito: string
  direccion: string
  referencia?: string
  esPredeterminada: boolean
}

export interface PaginaUsuarios {
  usuarios: Usuario[]
  pagina: number
  tamano: number
  total: number
}

export interface PoliticaPassword {
  longitudMinima: number
  requiereMayuscula: boolean
  requiereMinuscula: boolean
  requiereDigito: boolean
  requiereCaracterEspecial: boolean
  rechazaComunes?: boolean
  rechazaDatosPersonales?: boolean
  historial?: number
  caducidadDiasAdmin?: number
}

export function esDesafioMfa(respuesta: SesionIniciada | DesafioMfa): respuesta is DesafioMfa {
  return (respuesta as DesafioMfa).mfaRequerido === true
}

export interface RegistroActividad {
  id: string
  fecha: string
  accion: string
  resultado: 'EXITO' | 'FALLO'
  actorTipo: 'USUARIO' | 'MODULO' | 'SISTEMA'
  actorId?: string | null
  objetivoUsuarioId?: string | null
  ip?: string | null
  agente?: string | null
}

export interface PaginaActividad {
  registros: RegistroActividad[]
  pagina: number
  tamano: number
  total: number
}

export interface RegistroAuditoria extends RegistroActividad {
  detalle?: Record<string, unknown> | null
}

export interface PaginaAuditoria extends Omit<PaginaActividad, 'registros'> {
  registros: RegistroAuditoria[]
}

// FEAT-14 / SPEC-19: clientes técnicos (contrato v2). Nunca llega el hash; el
// secreto solo viene en la respuesta del alta y de la rotación.
export interface ScopeAsignado {
  codigo: string
  audiencia: string
}

export interface ClienteTecnico {
  clientId: string
  nombre: string | null
  activo: boolean
  scopes: ScopeAsignado[]
}

export interface ClienteTecnicoConSecreto extends ClienteTecnico {
  clientSecret: string
}

export interface ScopeCatalogo {
  codigo: string
  audiencia: string
  descripcion?: string | null
}
