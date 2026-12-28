# Monitor de música chilena

Sitio web que muestra dónde suena la música chilena fuera de Chile. Se actualiza solo los miércoles y sábados. No depende de Claude ni de que haya un computador encendido.

## Ponerlo en marcha (una sola vez, unos 15 minutos)

1. Crea una cuenta en github.com, idealmente con un correo de SCD. Luego **New repository**, nombre `monitor`, **Public**, marca **Add a README file** y **Create repository**.
2. En el repositorio: **Settings > Pages > Source: GitHub Actions**.
3. Vuelve a **Code > Add file > Upload files** y arrastra las carpetas `.github`, `sitio` y `recolector`, más este `LEEME.md`. Abajo, **Commit changes**.
   Revisa que `.github` haya quedado en la lista. Si no aparece: **Add file > Create new file**, nombre `.github/workflows/actualizar.yml`, y pega el contenido de ese archivo.
4. En la pestaña **Actions** espera el visto verde. El enlace del sitio queda en **Settings > Pages**.
5. Prueba la actualización: **Actions > Actualizar el monitor > Run workflow**. Si termina en verde, desde ahí corre sola.
6. Opcional, para conciertos automáticos: crea una clave gratis en developer.ticketmaster.com y copia la **Consumer Key**. En **Settings > Secrets and variables > Actions > New repository secret**, nombre `TICKETMASTER_KEY`, pega la clave.

Lo que recibe quien lo usa es solo el enlace del paso 4. En Chrome o Edge se puede instalar como aplicación desde la barra de direcciones.

## Privacidad

El sitio es público para quien tenga el enlace (pide a los buscadores no indexarlo). Solo publica rankings que ya son públicos. Los PDF de BMAT, las decisiones y los avisos gestionados quedan en el navegador de quien lo usa y no se suben a ninguna parte. No subas PDF de BMAT a este repositorio.

## Si algo falla

- Antes de publicar se controla cada lectura. Si llegan menos datos o más viejos que los anteriores, no se publica nada nuevo y GitHub manda un correo al dueño de la cuenta.
- Si pasan más de 10 días sin actualizar, el sitio muestra una franja roja con la fecha hasta la que es correcto.

## Agregar o corregir un artista

En el sitio, la sección Datos permite decidir los casos por revisar en ese navegador. Para que valga para todos, edita `recolector/maestro_extra.json`: `sp` es el ID de Spotify, `estado` es `si`, `no` o `pendiente`, y `fuente` con `url` respaldan la nacionalidad.

## Alojarlo en un servidor de SCD

`sitio` es una carpeta de archivos estáticos: sirve cualquier servidor web. Para actualizarla, programa `python3 recolector/recolector.py --red RUTA/sitio/data` los miércoles y sábados. Necesita Python 3.9 o superior, sin instalar nada más, y salida a internet hacia kworb.net, charts.monitorlatino.com, query.wikidata.org, musicbrainz.org y app.ticketmaster.com.
