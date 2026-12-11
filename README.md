# 🌋 Simulador de Crisis

Aplicación web que simula **terremotos, inundaciones, apagones y fugas químicas** sobre ciudades reales, genera **estrategias de respuesta óptimas** y permite **visualizar las consecuencias** de cada decisión hora a hora.

**Demo:** https://gabs176.github.io/Claudio/

## ¿Qué hace?

1. **Eliges la crisis y el escenario:** tipo de desastre, ciudad, intensidad, tiempo de reacción del gobierno y origen (clic en el mapa).
2. **Tomas decisiones** con un presupuesto limitado: alertas, evacuación, rescate, hospitales de campaña, albergues, energía, contención y apoyo logístico.
3. **Ves las consecuencias en tiempo real:** mapa animado de 72 horas, fallecidos, heridos, saturación hospitalaria, desplazados, personas sin luz, coste económico, días de recuperación e índice de resiliencia, siempre comparado con “no hacer nada”.
4. **El motor de decisión propone estrategias:** simula todas las combinaciones de medidas que caben en el presupuesto (hasta 256 planes) y recomienda tres: *Máxima protección*, *Equilibrada* y *Eficiente*, explicando cuántas vidas salva cada medida.
5. **Compara** tu plan con las estrategias y **guarda** simulaciones en Supabase.

## Cómo funciona el modelo

El motor (`src/engine/simulate.ts`) es un algoritmo propio y determinista (misma semilla, mismo resultado):

- La ciudad se divide en una rejilla de 15×15 celdas con población, vulnerabilidad, suelo y elevación generadas a partir de ruido suave.
- Cada crisis tiene su propia física simplificada:
  - **Terremoto:** atenuación de la intensidad con la distancia, personas atrapadas cuya supervivencia cae con el tiempo, incendios por gas y una réplica.
  - **Inundación:** desbordamiento de un río que anega zonas bajas, con subida y bajada del nivel del agua.
  - **Apagón:** sectores eléctricos que caen y pueden propagarse en cascada; restauración por cuadrillas.
  - **Fuga química:** pluma gaussiana que viaja con el viento y se diluye con el tiempo.
- Cada decisión modifica tasas (rescate, evacuación, capacidad hospitalaria…) a partir del momento en que llega la respuesta.
- Las estrategias (`src/engine/strategies.ts`) se obtienen por búsqueda exhaustiva sobre todos los planes posibles y se explican midiendo el efecto marginal de cada medida.

> Es un modelo educativo y de planificación: las cifras son estimaciones orientativas, no predicciones oficiales.

## Tecnología

- React + TypeScript + Vite
- Leaflet (mapa) y Recharts (gráficos)
- Supabase (tabla `simulations` para guardar y compartir simulaciones)
- GitHub Pages (despliegue automático con GitHub Actions)

## Ejecutar en local

```bash
npm install
cp .env.example .env.local   # URL y clave publishable de Supabase
npm run dev
```

## Base de datos

La migración está en `supabase/migrations/`. Crea la tabla `public.simulations` con RLS activado: cualquiera puede leer e insertar simulaciones (demo pública, sin cuentas de usuario).
