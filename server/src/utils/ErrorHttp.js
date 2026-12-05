// Error con código HTTP y mensaje en español, para que el middleware final
// de app.js sepa qué status devolver sin adivinar.
class ErrorHttp extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

module.exports = ErrorHttp;
