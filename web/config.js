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
    apiKey: "AIzaSyCKuQ_6xEK3O4ptoG2v5v4J7xo7unDQyGg",
    authDomain: "cuidando-mama.firebaseapp.com",
    projectId: "cuidando-mama",
    storageBucket: "cuidando-mama.firebasestorage.app",
    messagingSenderId: "259521021435",
    appId: "1:259521021435:web:48e11100341f173b84375e",
  },

  // Firebase → Configuración del proyecto → Cloud Messaging →
  // Certificados web push → "Generar par de claves"
  vapidKey: "BJ87ixFpstMOL9dzdy342kD83iLHrJaI1cliX8mf5TXPEvr33eo92hYWf3yAw4EXJxnTsRlgubgPM1AjdFzh9vs",

  // Quien administra se define SOLO en las reglas de Firestore (no aquí: este archivo es público).

  // Nombre que se muestra por defecto (se puede cambiar dentro de la app)
  patientName: "Mamá",

  timeZone: "America/Santiago",
};
