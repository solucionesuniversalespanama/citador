# Citador de trabajos de investigación

Aplicación web local para crear citas y referencias bibliográficas. Está hecha con HTML, CSS y JavaScript nativo; no requiere frameworks, paquetes, CDN ni servicios externos.

## Acceso en línea

Versión publicada: <a href="https://solucionesuniversalespanama.github.io/citador/" target="_blank" rel="noopener noreferrer">Citador de trabajos de investigación</a>

## Normas disponibles

- APA, 7.ª edición
- Harvard-UK (Cite Them Right)
- Chicago, 18.ª edición (autor-fecha)
- ASA, 7.ª edición
- Turabian, 9.ª edición: notas y bibliografía o autor-fecha
- CSE, 8.ª edición: nombre-año, nombre-cita o cita-secuencia
- AAA, convención autor-fecha basada en Chicago 18
- MLA, 9.ª edición

Los perfiles de cada norma están en `normas/` y sus generadores de citas y referencias en `js/normas/`. Cada referencia conserva la norma con la que se creó; al editarla, la aplicación vuelve a cargar esa norma.

## Uso

Se necesita Python 3 para iniciar un servidor local. No se requiere conexión a Internet.

- **Windows:** ejecuta `iniciar_windows.bat`.
- **Linux o macOS:** desde esta carpeta, ejecuta `./iniciar_linux_mac.sh`. Si es necesario, primero habilita el permiso de ejecución con `chmod +x iniciar_linux_mac.sh`.
- Abre `http://localhost:8000` en el navegador. Para detener el servidor, vuelve a la terminal y pulsa `Ctrl+C`.

No abras `index.html` directamente con `file://`: el navegador necesita servir los perfiles JSON mediante HTTP local.

### Crear citas y fuentes

1. Selecciona una norma y un tipo de documento.
2. Completa los datos disponibles. Los campos con `*` son recomendados, no obligatorios.
3. Organiza autores, nombres y apellidos con el botón **Editar** junto al campo correspondiente, si lo necesitas.
4. Revisa las vistas previas y agrega la fuente.
5. Repite el proceso para las demás fuentes.

La presentación de las citas se adapta a la norma y al sistema elegido. Por ejemplo, las normas autor-fecha ofrecen cita narrativa y parentética; Turabian en notas y bibliografía ofrece nota completa y abreviada; CSE numérico muestra una sola cita en el texto. El botón **Editar** solo presenta las opciones aplicables a la norma seleccionada.

### Administrar fuentes y generar listados

- En **Administrador de fuentes**, usa **Norma para la lista** para ver y seleccionar fuentes de una norma a la vez.
- Las fuentes de distintas normas se conservan por separado; un listado generado nunca mezcla normas.
- Marca las fuentes que quieres incluir. La selección y la opción de seleccionar todas se aplican solo a la norma visible.
- El nombre y la modalidad del listado se adaptan a la norma: por ejemplo, **Referencias**, **Referencias citadas**, **Obras citadas** o, para Turabian en notas y bibliografía, **Bibliografía**.
- Usa **Editar** para volver a cargar una fuente en el citador y modificarla; **Borrar** la elimina de la sesión guardada.

### Guardar, exportar e importar

El formulario y las fuentes se guardan automáticamente en el navegador (con una breve espera después de cada cambio) y se recuperan al volver a abrir la aplicación. **Exportar respaldo** descarga un archivo JSON con fecha; **Cargar archivo** reemplaza el documento actual. Si hay un borrador local distinto, la aplicación permite restaurarlo o descartarlo antes de continuar. Los archivos se validan antes de cargarse.

En navegadores compatibles, **Vincular archivo** permite guardar automáticamente en un archivo elegido. Si no se admite esta función, el botón descarga un respaldo en su lugar. **Limpiar borrador local** elimina la copia del navegador tras pedir confirmación. `Ctrl+S` (o `Cmd+S` en macOS) guarda el archivo vinculado o descarga un respaldo. Si hay cambios que aún no están en una copia exportada o vinculada, la aplicación avisa antes de cerrar. También muestra un aviso si detecta el documento abierto en otra pestaña.

Los respaldos JSON permiten trasladar la sesión a otro navegador o equipo. El guardado automático del navegador no sincroniza datos entre dispositivos.

## Funcionamiento y estructura

- `index.html`: estructura de las vistas, controles y selector de normas.
- `css/styles.css`: estilos de la aplicación.
- `js/state.js`: estado de la sesión y del formulario.
- `js/utils.js`: utilidades y funciones comunes.
- `js/author-editor.js`: editor estructurado de nombres y apellidos.
- `js/citation-engine.js`: interfaz común que delega el formato a la norma seleccionada.
- `js/sessions.js`: guardado local, normalización e importación/exportación de sesiones.
- `js/app.js`: carga de perfiles, formulario dinámico, citas, vistas previas y administración de fuentes.
- `normas/*.json`: perfiles con tipos de documento, campos y metadatos de cada norma.
- `js/normas/*.js`: generadores de citas y referencias para los perfiles.
- `iniciar_windows.bat` e `iniciar_linux_mac.sh`: lanzadores del servidor local.

Para agregar una norma, crea su perfil JSON y su generador JavaScript, registra el identificador en el selector de `index.html` y sigue el contrato de `CitationEngine`: el generador expone `buildCitations` y `buildReference` en `window.Citador.Normas`.

## Alcance

Los perfiles y generadores implementan los tipos de fuente y campos incluidos en la aplicación; no sustituyen la revisión de las instrucciones específicas de una institución, docente o publicación. En CSE con cita-secuencia, la numeración se basa en el orden de las fuentes guardadas, ya que la aplicación no conoce el orden de primera aparición en el manuscrito.

## Licencia

Este proyecto se ofrece como software libre bajo la **GNU Affero General Public License, versión 3 (AGPL-3.0-only)**. Se permite usarlo, estudiarlo, modificarlo y redistribuirlo conforme a los términos de la licencia. Si se modifica y se ofrece para uso a través de una red, deben cumplirse las obligaciones de proporcionar el código fuente correspondiente establecidas por la AGPL.

Texto oficial: [GNU Affero General Public License, versión 3](https://www.gnu.org/licenses/agpl-3.0.html).

## Créditos

Canal de YouTube: <a href="https://www.youtube.com/@solucionesuniversalespanama" target="_blank" rel="noopener noreferrer">solucionesuniversalespanama</a>.
