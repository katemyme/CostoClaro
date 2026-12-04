# CostoClaro — maqueta de costos y ganancias

Abre `index.html` con doble clic (Chrome/Edge). No necesita instalar nada ni servidor.

## Qué hace
- Entradas: gastos operativos (agua, luz, renta + otros), productos con costo unitario, precio y unidades vendidas.
- Calcula: ventas, costo de productos vendidos, gastos operativos, costo total, ganancia bruta y neta, márgenes y punto de equilibrio.
- Prorratea los gastos operativos entre los productos (por % de ventas o por unidades) y da el costo real por unidad y la ganancia de cada producto.
- Guarda los datos en el navegador (localStorage) e imprime el reporte.

## Archivos
- `index.html` — estructura
- `styles.css` — estilos
- `app.js` — lógica (`calcular()` tiene todas las fórmulas)

## Fórmulas
- Ventas = precio × unidades
- Costo de productos = costo unitario × unidades
- Gastos operativos = agua + luz + renta + otros
- Gasto asignado = gastos operativos × (ventas del producto ÷ ventas totales)
- Costo real/unidad = (costo de productos + gasto asignado) ÷ unidades
- Ganancia neta = ventas − costo de productos − gastos operativos
- % para cubrir gastos = gastos operativos ÷ costo de productos vendidos
- Precio sugerido = (costo + gasto operativo por unidad) ÷ (1 − % de ganancia deseado)
- % a subir al costo = precio sugerido ÷ costo − 1
- Punto de equilibrio = gastos operativos ÷ ((ventas − costo de productos) ÷ ventas)
