# Esquemas de funcionamiento de los plugins

Cada plugin publicado entero (archivo `.plugin`) lleva en su ficha de «Mis skills de IA» una imagen con su esquema de funcionamiento. La imagen sale de un JSON de esta carpeta:

```bash
node _sync/esquema_plugin.js NOMBRE   # lee _sync/esquemas/NOMBRE.json y escribe images/esquemas/NOMBRE.webp
```

Después, `python3 _sync/skills_sync.py publicar-plugin NOMBRE` enlaza la imagen en la ficha.

## Formato del JSON

```json
{
  "titulo": "Red de agentes …",
  "lema": "Una o dos frases: qué hace la red y para quién.",
  "datos": ["Versión X.Y.Z", "Coordinador y N agentes", "Otro dato corto"],
  "docente": {"titulo": "Tú, el docente", "texto": "Qué aporta el docente al empezar."},
  "coordinador": {"titulo": "Coordinador", "texto": "Qué hace el coordinador."},
  "fases": [
    {"titulo": "Fase", "sub": "Subtítulo corto", "opcional": false,
     "pasos": [{"agente": "Nombre", "texto": "Qué hace, en una frase.", "decide": "qué decide el docente al acabar (opcional)", "opcional": false}]}
  ],
  "expediente": {"titulo": "Expediente común", "texto": "Qué guarda y para qué."},
  "salida": {"titulo": "Lo que te llevas", "items": ["…", "…"]},
  "reglas": {"titulo": "Reglas de la red", "items": ["…", "…"]}
}
```

- Cuatro fases como máximo, y unos tres pasos por fase, para que la imagen se lea.
- Los pasos se numeran solos y en orden. `decide` marca las paradas en las que el coordinador espera al docente.
- `opcional: true` dibuja la fase o el paso con borde discontinuo («Si hace falta»).
- Textos en castellano, dirigidos al docente («tú»), sin nombres propios ni datos personales.
- Sale del README del plugin y de la skill del coordinador: cuando cambien los agentes, las paradas o la versión, actualiza el JSON y vuelve a dibujar la imagen.

Las fuentes (Bricolage Grotesque, IBM Plex Sans y Mono, licencia OFL) están en `_sync/fuentes/`, así que el dibujo no necesita conexión.
