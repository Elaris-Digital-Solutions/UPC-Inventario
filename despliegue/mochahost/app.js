// Archivo de arranque para "Setup Node.js App" de cPanel. La aplicacion vive en
// ./actual, que es la salida standalone de Next; este archivo solo la carga.
//
// Va en una carpeta aparte y no en la raiz por dos motivos: volver a la version
// anterior es renombrar una carpeta, y el selector de Node de CloudLinux reclama
// para si el nombre `node_modules` en la raiz (sin medir aun en este servidor).
//
// EL PUERTO 1 ES UNA MEDIDA DE SEGURIDAD, NO UN ERROR. LiteSpeed ignora el puerto
// que pide la aplicacion y la conecta por un socket propio, pero Next lo recuerda
// y se hace peticiones a si mismo ahi -al redirigir desde una Server Action-
// REENVIANDO LA COOKIE DE SESION. Con el puerto por defecto, el 3000, esa cookie
// le llega a quien este escuchando en el servidor compartido, que puede ser otro
// cliente del hosting. El 1 esta en la lista de puertos que `fetch` se niega a usar
// ("bad port"): la peticion no sale y Next cae a una redireccion normal. Medido el
// 2026-12-29 con un vecino falso en el 3000: 1 cookie recibida sin esto, 0 con esto.
//
// ponytail: el precio es una linea "failed to get redirect response" en
// stderr.log por cada una. Si estorba, abrir un puerto propio que alimente al
// mismo servidor.
process.env.NODE_ENV = 'production';
process.env.HOSTNAME = '127.0.0.1';
process.env.PORT = '1';

require('./actual/server.js');
