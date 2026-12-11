export type CodigoErrorAgente = 'respuesta_invalida' | 'servicio_no_disponible' | 'entrada_invalida';

export class ErrorDeAgente extends Error {
  constructor(
    public readonly codigo: CodigoErrorAgente,
    mensaje: string,
    public readonly detalle?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorDeAgente';
  }
}

export class ErrorDeTransicion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDeTransicion';
  }
}
