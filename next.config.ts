import type { NextConfig } from "next";

// `demo` es la cuenta de las dos fotos del seed.sql: solo con la base LOCAL.
const baseLocal =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1") ?? false;

const nextConfig: NextConfig = {
  // Solo al empaquetar para cPanel (despliegue/mochahost/empaquetar.sh). No va
  // fijo porque `next start`, que es lo que levanta el E2E, no funciona con el.
  output: process.env.EMPAQUETAR ? "standalone" : undefined,

  // Next 16 bloquea por defecto las peticiones cross-origin a los recursos de
  // desarrollo (/_next/*) y considera `localhost` el unico origen propio: el
  // hostname con el que se inicializo el servidor. Documentado en
  // node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/allowedDevOrigins.md
  //
  // Este proyecto se prueba SIEMPRE por 127.0.0.1, y no es un capricho: el
  // `site_url` del stack local es 127.0.0.1 y el navegador guarda las cookies
  // por host, asi que abrir la aplicacion en `localhost` deja la sesion en el
  // origen equivocado. Las dos restricciones chocan, y esta linea es la unica
  // forma de satisfacer las dos.
  //
  // Sin ella, los chunks de JavaScript responden 403 SOLO a un navegador -que
  // manda cabecera `Origin`- y no a curl, que no la manda. React no hidrata,
  // los formularios dejan de tener manejador y el envio se convierte en un
  // GET nativo que no va a ninguna parte. Sin un solo error en el servidor.
  //
  // Solo tiene efecto en `next dev`.
  allowedDevOrigins: ["127.0.0.1"],

  // SIN CACHE DE TURBOPACK EN `next build` (2026-09-14). Desde la 16.3.0 viene
  // activada y escribe en .next/cache/turbopack el valor de las variables que
  // lee el servidor, CLOUDINARY_API_SECRET incluido -medido: 6 archivos .sst
  // con el valor, 0 en .next/server y .next/static-. Netlify guarda esa cache
  // entre builds y su escaneo de secretos la encuentra: el Deploy Preview del
  // PR #68 fallo por eso y no por el codigo. Apagarla cuesta un build en frio,
  // ~13 s de compilacion; excluir la ruta del escaneo dejaria el secreto
  // guardado en la cache de Netlify y el control con un agujero.
  experimental: {
    turbopackFileSystemCacheForBuild: false,
  },

  // Las fotos del catalogo viven en Cloudinary: product_images.secure_url
  // guarda URLs de res.cloudinary.com, y es el UNICO host -medido el
  // 2026-08-08 contra el proyecto real, sobre las 34 imagenes-.
  //
  // next/image BLOQUEA cualquier host remoto que no este declarado aca. Y el
  // fallo es del mismo genero que los cinco de la tanda 1: no lo ve
  // `typecheck`, no lo ve `lint` y no lo ve `build`, porque no es un error de
  // lo que el codigo dice sino de a que se conecta. Aparece cuando el
  // navegador pide la imagen, o mas exacto: cuando el optimizador de imagenes
  // de Next -que corre en el servidor y va a buscarla el mismo- se niega a
  // pedirla.
  //
  // SOLO NUESTRA CUENTA, Y SOLO /image/upload/ (H-12, 2026-09-17). Con el
  // host solo, el optimizador redimensionaba fotos de CUALQUIER cuenta de
  // Cloudinary y sin sesion -el matcher de proxy.ts excluye _next/image-:
  // medido, res.cloudinary.com/demo respondia 200. Eso gasta creditos de
  // Netlify, que al agotarse PAUSA el sitio, y sirve contenido ajeno desde
  // nuestro dominio. Este comentario decia que "el host ya es la frontera que
  // importa", y no lo era: ese host lo comparten todas las cuentas.
  //
  // `/image/upload/` y no `/**`: `/image/fetch/` puede traer cualquier URL de
  // internet a traves de la cuenta. El `folder` sigue libre debajo.
  //
  // `demo` solo contra la base LOCAL: la usan el stack local y el E2E del CI, y
  // es una cuenta publica de ejemplos que no controlamos. Antes se decidia por
  // process.env.NETLIFY, y eso ABRIA la cuenta en cualquier otro hosting.
  images: {
    remotePatterns: [
      process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
      ...(baseLocal ? ["demo"] : []),
    ]
      .filter((cuenta): cuenta is string => Boolean(cuenta))
      .map((cuenta) => ({
        protocol: "https" as const,
        hostname: "res.cloudinary.com",
        pathname: `/${cuenta}/image/upload/**`,
      })),
  },

  // Tres cabeceras de seguridad que NO dependen de la peticion -a diferencia
  // de la CSP con nonce, que si depende de cada peticion y por eso vive en
  // proxy.ts y no aca-.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // H-5 de la auditoria del 2026-08-23. Las dos que faltaban.
          //
          // `strict-origin-when-cross-origin` manda la URL completa dentro del
          // propio sitio -que es donde hace falta para los enlaces internos- y
          // solo el origen hacia fuera. Importa porque las fotos salen hacia
          // res.cloudinary.com y las URLs del panel llevan identificadores de
          // reserva y de alumno: sin esta cabecera, Cloudinary recibe
          // `/admin/reservas?...` entero en el `Referer`.
          //
          // NO es la que protege el magic link, y conviene no atribuirselo:
          // /auth/confirm?token_hash=... responde un 307 SIN documento, asi que
          // esa URL nunca llega a ser la pagina que pide recursos externos. Lo
          // que protege el token es el `Location` relativo armado desde cero en
          // app/auth/confirm/route.ts, y sigue siendo lo que lo protege.
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          // Apaga tres capacidades que NINGUNA pantalla de este proyecto usa
          // -comprobado: cero llamadas a getUserMedia y cero a geolocation en
          // todo el arbol-, asi que no puede romper nada hoy. Lo que compra es
          // que un script inyectado manana tampoco pueda pedirlas.
          //
          // El dia que alguna pantalla necesite la camara -leer un codigo de
          // barras en el mostrador seria el candidato-, hay que volver aqui: el
          // sintoma sera un permiso denegado sin dialogo, que no se parece a un
          // fallo de codigo.
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // Sin `preload`: esa lista solo se sale con meses de espera, y este
          // proyecto todavia no tiene dominio ni despliegue. Comprometerse
          // antes de tenerlo es firmar por otro.
          //
          // Solo en produccion: el entorno local se prueba por
          // http://127.0.0.1:3000 y el navegador ignora HSTS sobre http, asi
          // que mandarla en desarrollo no haria dano directo -pero un HSTS
          // con includeSubDomains que un navegador llegue a recordar para
          // 127.0.0.1 deja la maquina sin poder abrir NADA local por http, y
          // eso se arregla a mano en la configuracion del navegador. Riesgo
          // asimetrico: no mandarla en desarrollo no cuesta nada, y mandarla
          // puede costar caro.
          //
          // Esta cabecera NO se pudo verificar por su efecto en este
          // proyecto, porque no hay despliegue ni https todavia. Se verifica
          // leyendo la respuesta con las herramientas del navegador el dia
          // que haya un entorno con TLS real, no antes.
          ...(process.env.NODE_ENV === "production"
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains",
                },
              ]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
