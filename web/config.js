/* ⚙️  CONFIGURACIÓN DE LA APP
 * ---------------------------------------------------------------
 * Este es el ÚNICO archivo de la web que necesitas editar.
 * Sigue el README (paso 3) para saber de dónde sale cada dato.
 *
 * Mientras "apiKey" esté vacío, la app funciona en MODO DEMO:
 * con datos de ejemplo guardados solo en el dispositivo.
 * (Estos datos de Firebase no son secretos: es normal que estén
 *  en un repositorio público. La seguridad la dan las reglas.)
 */
self.APP_CONFIG = {
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: "",
  },

  // Firebase → Configuración del proyecto → Cloud Messaging →
  // Certificados web push → "Generar par de claves"
  vapidKey: "",

  // Quien administra se define SOLO en las reglas de Firestore (no aquí: este archivo es público).

  // Nombre que se muestra por defecto (se puede cambiar dentro de la app)
  patientName: "Mamá",

  timeZone: "America/Santiago",
};
