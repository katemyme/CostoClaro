/* CostoClaro — maqueta de cálculo de costos, prorrateo y ganancia.
   Todo corre en el navegador; los datos se guardan en localStorage. */
(() => {
  'use strict';

  const KEY = 'costoclaro-v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- Estado ----------
  const mesActual = () => new Date().toISOString().slice(0, 7);

  const vacio = () => ({
    negocio: '', periodo: mesActual(), moneda: 'C$', metodo: 'ventas',
    margenObjetivo: '20', metodoPrecio: 'costo',
    agua: '', luz: '', renta: '',
    otros: [],
    productos: [{ nombre: '', costo: '', precio: '', unidades: '' }],
  });

  const ejemplo = () => ({
    negocio: 'Cafetería La Esquina', periodo: mesActual(), moneda: 'C$', metodo: 'ventas',
    margenObjetivo: '20', metodoPrecio: 'costo',
    agua: '850', luz: '3200', renta: '12000',
    otros: [
      { nombre: 'Salarios', monto: '18000' },
      { nombre: 'Internet', monto: '1100' },
      { nombre: 'Gas', monto: '900' },
    ],
    productos: [
      { nombre: 'Café americano', costo: '12', precio: '40', unidades: '600' },
      { nombre: 'Capuchino', costo: '22', precio: '70', unidades: '350' },
      { nombre: 'Sándwich', costo: '45', precio: '110', unidades: '220' },
      { nombre: 'Repostería', costo: '18', precio: '50', unidades: '300' },
    ],
  });

  function cargar() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? Object.assign(vacio(), JSON.parse(raw)) : null;
    } catch { return null; }
  }
  function guardar() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* sin almacenamiento */ }
  }

  let state = cargar() || ejemplo();

  // ---------- Utilidades ----------
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const sum = arr => arr.reduce((a, b) => a + b, 0);
  const nf = new Intl.NumberFormat('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = n => (n < -0.004 ? '−' : '') + state.moneda + ' ' + nf.format(Math.abs(n));
  const pct = n => (n * 100).toFixed(1) + '%';
  const esc = s => String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cls = n => (n > 0.004 ? 'pos' : n < -0.004 ? 'neg' : '');

  function nombrePeriodo(p) {
    if (!/^\d{4}-\d{2}$/.test(p || '')) return '';
    const [y, m] = p.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('es-NI', { month: 'long', year: 'numeric' });
  }

  // ---------- Cálculo ----------
  function calcular(s) {
    const gastos = [
      { nombre: 'Agua', monto: num(s.agua) },
      { nombre: 'Luz', monto: num(s.luz) },
      { nombre: 'Renta', monto: num(s.renta) },
      ...s.otros.map((g, i) => ({ nombre: (g.nombre || '').trim() || `Gasto ${i + 1}`, monto: num(g.monto) })),
    ];
    const gastosOp = sum(gastos.map(g => g.monto));

    const productos = s.productos
      .map((p, i) => {
        const costo = num(p.costo), precio = num(p.precio), unidades = num(p.unidades);
        return {
          idx: i,
          nombre: (p.nombre || '').trim() || `Producto ${i + 1}`,
          costo, precio, unidades,
          ventas: precio * unidades,
          cpv: costo * unidades, // costo de los productos vendidos
        };
      })
      .filter(p => p.costo || p.precio || p.unidades);

    const base = p => (s.metodo === 'unidades' ? p.unidades : p.ventas);
    const baseTotal = sum(productos.map(base));

    productos.forEach(p => {
      p.participacion = baseTotal > 0 ? base(p) / baseTotal : 0;
      p.gastoAsignado = gastosOp * p.participacion;          // prorrateo
      p.costoTotal = p.cpv + p.gastoAsignado;
      p.costoUnitReal = p.unidades > 0 ? p.costoTotal / p.unidades : 0;
      p.ganancia = p.ventas - p.costoTotal;
      p.margen = p.ventas > 0 ? p.ganancia / p.ventas : 0;
    });

    const ventas = sum(productos.map(p => p.ventas));
    const cpv = sum(productos.map(p => p.cpv));
    const unidades = sum(productos.map(p => p.unidades));
    const costoTotal = cpv + gastosOp;
    const utilBruta = ventas - cpv;
    const utilNeta = ventas - costoTotal;
    const margenBruto = ventas > 0 ? utilBruta / ventas : 0;
    const margenNeto = ventas > 0 ? utilNeta / ventas : 0;
    const equilibrio = margenBruto > 0 ? gastosOp / margenBruto : null; // ventas necesarias para ganancia 0

    // ---- Precio sugerido: % a subirle al costo (markup) ----
    // m = ganancia deseada como % del precio de venta
    const m = Math.min(num(s.margenObjetivo), 90) / 100;
    const recargoGastos = cpv > 0 ? gastosOp / cpv : null;           // gastos por cada 1 de costo de producto
    const gastoPorUnidad = unidades > 0 ? gastosOp / unidades : null; // gastos por cada unidad vendida
    productos.forEach(p => {
      const gastoUnit = s.metodoPrecio === 'unidad'
        ? gastoPorUnidad
        : (recargoGastos !== null ? p.costo * recargoGastos : null);
      if (gastoUnit === null || p.costo <= 0) { p.sug = null; return; }
      const precioMin = p.costo + gastoUnit;   // cubre costo + gastos, ganancia 0
      const precio = precioMin / (1 - m);      // deja el % de ganancia deseado
      p.sug = {
        gastoUnit, precioMin, precio,
        redondeado: Math.ceil(precio),
        markupMin: precioMin / p.costo - 1,
        markup: precio / p.costo - 1,
        markupActual: p.precio > 0 ? p.precio / p.costo - 1 : null,
        dif: p.precio - precio,
      };
    });
    const conSug = productos.filter(p => p.sug);
    const proy = {
      ventas: sum(conSug.map(p => p.sug.redondeado * p.unidades)),
      cpv: sum(conSug.map(p => p.cpv)),
    };
    proy.ganancia = proy.ventas - proy.cpv - (conSug.length === productos.length ? gastosOp : 0);
    proy.margen = proy.ventas > 0 ? proy.ganancia / proy.ventas : 0;
    const sugerencia = {
      m, recargoGastos, gastoPorUnidad,
      markupGlobal: recargoGastos !== null ? (1 + recargoGastos) / (1 - m) - 1 : null,
      proy, completa: conSug.length > 0 && conSug.length === productos.length,
    };

    const alertas = [];
    const vendidos = productos.filter(p => p.unidades > 0);
    const todosPierden = vendidos.length > 1 && vendidos.every(p => p.ventas - p.cpv - gastosOp * (baseTotal > 0 ? base(p) / baseTotal : 0) < 0);
    if (todosPierden)
      alertas.push('Ningún producto alcanza a cubrir su parte de los gastos operativos: revisa precios o gastos.');
    productos.forEach(p => {
      if (p.precio > 0 && p.precio < p.costo)
        alertas.push(`“${p.nombre}” se vende por debajo de lo que cuesta (${money(p.precio)} vs ${money(p.costo)}).`);
      else if (!todosPierden && p.unidades > 0 && p.ganancia < 0)
        alertas.push(`“${p.nombre}” no cubre su parte de los gastos operativos: pierde ${money(-p.ganancia)}.`);
    });
    if (gastosOp > 0 && baseTotal === 0)
      alertas.push('Hay gastos operativos pero todavía no hay ventas para repartirlos.');

    return {
      gastos, gastosOp, productos, ventas, cpv, unidades, costoTotal,
      utilBruta, utilNeta, margenBruto, margenNeto, equilibrio, alertas, sugerencia,
    };
  }

  // ---------- Render de entradas ----------
  function renderInputs() {
    $$('[data-field]').forEach(el => { el.value = state[el.dataset.field] ?? ''; });

    $('#otros').innerHTML = state.otros.map((g, i) => `
      <div class="fila">
        <input data-list="otros" data-i="${i}" data-k="nombre" type="text" placeholder="Ej. Salarios" value="${esc(g.nombre)}" aria-label="Nombre del gasto">
        <span class="money"><span class="cur">${esc(state.moneda)}</span>
          <input data-list="otros" data-i="${i}" data-k="monto" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" value="${esc(g.monto)}" aria-label="Monto"></span>
        <button class="icon-btn" type="button" data-del="otros" data-i="${i}" title="Quitar gasto">×</button>
      </div>`).join('');

    $('#productos').innerHTML = state.productos.map((p, i) => `
      <div class="prod-row">
        <label class="cell c-nombre"><span class="mlabel">Producto</span>
          <input data-list="productos" data-i="${i}" data-k="nombre" type="text" placeholder="Nombre del producto" value="${esc(p.nombre)}"></label>
        <label class="cell c-costo"><span class="mlabel">Costo unitario</span>
          <span class="money"><span class="cur">${esc(state.moneda)}</span>
          <input data-list="productos" data-i="${i}" data-k="costo" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Costo" value="${esc(p.costo)}"></span></label>
        <label class="cell c-precio"><span class="mlabel">Precio de venta</span>
          <span class="money"><span class="cur">${esc(state.moneda)}</span>
          <input data-list="productos" data-i="${i}" data-k="precio" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Precio" value="${esc(p.precio)}"></span></label>
        <label class="cell c-unid"><span class="mlabel">Unidades vendidas</span>
          <input data-list="productos" data-i="${i}" data-k="unidades" type="number" inputmode="numeric" min="0" step="1" placeholder="Unidades" value="${esc(p.unidades)}"></label>
        <button class="icon-btn c-del" type="button" data-del="productos" data-i="${i}" title="Quitar producto">×</button>
      </div>`).join('');

    $$('.cur').forEach(c => { c.textContent = state.moneda; });
  }

  // ---------- Celular: etiquetas de tabla y barra inferior ----------
  // En pantallas pequeñas las tablas se muestran como tarjetas; cada celda
  // toma su etiqueta del encabezado de la columna (data-label).
  function etiquetarTablas(root) {
    $$('table', root).forEach(t => {
      const heads = $$('thead th', t).map(th => th.textContent.trim());
      $$('tbody tr, tfoot tr', t).forEach(tr => {
        [...tr.children].forEach((td, i) => { if (heads[i]) td.dataset.label = heads[i]; });
      });
    });
  }

  function actualizarBarra(r) {
    const val = $('#mbarVal');
    if (!val) return;
    if (!r) { val.textContent = '—'; val.className = ''; return; }
    val.textContent = money(r.utilNeta) + (r.ventas > 0 ? ` · ${pct(r.margenNeto)}` : '');
    val.className = cls(r.utilNeta);
  }

  // ---------- Bloque: precio sugerido ----------
  function bloqueSugerido(r) {
    const sg = r.sugerencia;
    const prods = r.productos.filter(p => p.sug);
    const titulo = `<div class="block-title">Precio sugerido · ¿cuánto % subirle al costo?</div>`;
    if (!prods.length) {
      return titulo + `<p class="hint">Ingresa el costo unitario y las unidades vendidas de tus productos para calcular el precio sugerido.</p>`;
    }
    const mPct = pct(sg.m);
    let cabecera;
    if (state.metodoPrecio === 'costo' && sg.markupGlobal !== null) {
      cabecera = `
        <div class="sugerido">
          <div class="lbl">Súbele al costo de cada producto</div>
          <div class="big">${pct(sg.markupGlobal)}</div>
          <div>Precio de venta = costo × <b>${(1 + sg.markupGlobal).toFixed(4)}</b>. Así cubres los gastos operativos y te queda <b>${mPct}</b> de ganancia sobre el precio.</div>
          <div class="desglose">
            <div>Gastos por cada ${state.moneda} 1 de costo<b>${state.moneda} ${sg.recargoGastos.toFixed(2)}</b>gastos operativos ÷ costo de productos</div>
            <div>Mínimo para no perder<b>+${pct(sg.recargoGastos)}</b>precio = costo × ${(1 + sg.recargoGastos).toFixed(4)}</div>
            <div>Con tu ganancia del ${mPct}<b>+${pct(sg.markupGlobal)}</b>(costo + gastos) ÷ (1 − ${mPct})</div>
          </div>
        </div>`;
    } else {
      cabecera = `
        <div class="sugerido">
          <div class="lbl">Gasto operativo por unidad vendida</div>
          <div class="big">${money(sg.gastoPorUnidad || 0)}</div>
          <div>A cada unidad se le suma ese gasto y luego tu ganancia del <b>${mPct}</b>. Por eso cada producto lleva un % distinto: los baratos necesitan subir más.</div>
        </div>`;
    }

    const filas = prods.map(p => {
      const s = p.sug;
      const ok = p.precio > 0 && s.dif >= -0.004;
      const estado = p.precio <= 0 ? '<span class="tag bad">Sin precio</span>'
        : ok ? `<span class="tag ok">OK +${money(s.dif)}</span>`
        : `<span class="tag bad">Subir ${money(-s.dif)}</span>`;
      return `<tr>
        <td>${esc(p.nombre)}</td>
        <td>${money(p.costo)}</td>
        <td>${money(s.gastoUnit)}</td>
        <td>${pct(s.markupMin)}</td>
        <td><b>${pct(s.markup)}</b></td>
        <td><b>${money(s.precio)}</b></td>
        <td>${money(s.redondeado)}</td>
        <td>${p.precio > 0 ? money(p.precio) : '—'}</td>
        <td>${s.markupActual !== null ? pct(s.markupActual) : '—'}</td>
        <td>${estado}</td>
      </tr>`;
    }).join('');

    const pr = sg.proy;
    return titulo + cabecera + `
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>Producto</th><th>Costo</th><th>Gasto op. / unidad</th><th>% mínimo</th><th>% a subir</th>
            <th>Precio sugerido</th><th>Redondeado</th><th>Precio actual</th><th>% actual</th><th>Estado</th>
          </tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
      <div class="row-actions">
        <span class="proyeccion">${sg.completa
          ? `Con los precios redondeados y las mismas unidades: ventas <b>${money(pr.ventas)}</b>, ganancia <b class="${cls(pr.ganancia)}">${money(pr.ganancia)}</b> (${pct(pr.margen)}).`
          : 'Completa el costo de todos los productos para ver la proyección.'}
          <br>El cálculo supone que vendes las mismas unidades del mes: si vendes más, los gastos se reparten mejor y el % baja.</span>
        <button id="btnAplicar" class="btn" type="button">Usar precios sugeridos</button>
      </div>`;
  }

  // ---------- Render de resultados ----------
  function renderResults() {
    const r = calcular(state);
    const out = $('#resultados');

    if (r.ventas === 0 && r.gastosOp === 0 && r.cpv === 0) {
      out.innerHTML = `<div class="card"><div class="empty"><b>Aún no hay datos</b>
        Ingresa tus gastos operativos y tus productos con sus ventas para ver el resultado.</div></div>`;
      actualizarBarra(null);
      return;
    }

    const estado = r.ventas === 0 && r.costoTotal === 0 ? 'neutral'
      : r.utilNeta > 0.004 ? 'ok' : r.utilNeta < -0.004 ? 'bad' : 'neutral';
    const badge = { ok: 'Ganancia', bad: 'Pérdida', neutral: 'En equilibrio' }[estado];

    // Cómo se reparte cada 100 vendido
    const por100 = v => (r.ventas > 0 ? (v / r.ventas) * 100 : 0);
    const segs = r.utilNeta >= 0
      ? [
          { lbl: 'Costo de productos', v: r.cpv, c: 'var(--c-cpv)' },
          { lbl: 'Gastos operativos', v: r.gastosOp, c: 'var(--c-op)' },
          { lbl: 'Ganancia', v: r.utilNeta, c: 'var(--c-gan)' },
        ]
      : [
          { lbl: 'Costo de productos', v: r.cpv, c: 'var(--c-cpv)' },
          { lbl: 'Gastos operativos', v: r.gastosOp, c: 'var(--c-op)' },
        ];
    const totalSeg = sum(segs.map(s => s.v)) || 1;

    const explicacion = r.ventas > 0
      ? (r.utilNeta >= 0
          ? `De cada <b>${state.moneda} 100</b> que vendes, <b>${state.moneda} ${por100(r.cpv).toFixed(2)}</b> se van en el costo del producto,
             <b>${state.moneda} ${por100(r.gastosOp).toFixed(2)}</b> en gastos operativos y te quedan
             <b class="pos">${state.moneda} ${por100(r.utilNeta).toFixed(2)}</b> de ganancia.`
          : `De cada <b>${state.moneda} 100</b> que vendes, gastas <b class="neg">${state.moneda} ${por100(r.costoTotal).toFixed(2)}</b>.
             Los costos superan a las ventas en <b class="neg">${money(-r.utilNeta)}</b>.`)
      : 'Todavía no hay ventas registradas: todo el costo es pérdida por ahora.';

    const maxGasto = Math.max(...r.gastos.map(g => g.monto), 1);
    const gastosVisibles = r.gastos.filter(g => g.monto > 0);

    const avance = r.equilibrio ? Math.min(r.ventas / r.equilibrio, 1) : 0;

    out.innerHTML = `
      <div class="card">
        <div class="res-head">
          <div>
            <h2>${esc(state.negocio.trim() || 'Resultado del período')}</h2>
            <p>${esc(nombrePeriodo(state.periodo))}</p>
          </div>
          <span class="badge ${estado}">${badge}</span>
        </div>

        ${r.alertas.length ? `<div class="alerts">${r.alertas.map(a => `<div class="alert">⚠ ${esc(a)}</div>`).join('')}</div>` : ''}

        <div class="hero ${estado}">
          <div class="lbl">Ganancia neta del período</div>
          <div class="big">${money(r.utilNeta)}</div>
          <div class="sub">Margen neto: <b>${pct(r.margenNeto)}</b> · Ventas − (costo de productos + gastos operativos)</div>
        </div>

        <div class="kpis">
          <div class="kpi"><div class="lbl">Ventas totales</div><div class="val">${money(r.ventas)}</div>
            <div class="note">${nf.format(r.unidades).replace(/[.,]00$/, '')} unidades</div></div>
          <div class="kpi"><div class="lbl"><span class="dot" style="background:var(--c-cpv)"></span>Costo de productos</div>
            <div class="val">${money(r.cpv)}</div><div class="note">${pct(r.ventas ? r.cpv / r.ventas : 0)} de ventas</div></div>
          <div class="kpi"><div class="lbl"><span class="dot" style="background:var(--c-op)"></span>Gastos operativos</div>
            <div class="val">${money(r.gastosOp)}</div><div class="note">${pct(r.ventas ? r.gastosOp / r.ventas : 0)} de ventas</div></div>
          <div class="kpi"><div class="lbl">Costo total</div><div class="val">${money(r.costoTotal)}</div>
            <div class="note">Ganancia bruta: <span class="${cls(r.utilBruta)}">${money(r.utilBruta)}</span></div></div>
        </div>

        <div class="block-title">¿A dónde se va lo que vendes?</div>
        <div class="stack">${segs.map(s => `<span style="width:${(s.v / totalSeg) * 100}%;background:${s.c}" title="${s.lbl}: ${money(s.v)}"></span>`).join('')}</div>
        <div class="legend">${segs.map(s => `<div><span class="dot" style="background:${s.c}"></span>${s.lbl}: <b>${money(s.v)}</b></div>`).join('')}</div>
        <div class="explica">${explicacion}</div>

        ${gastosVisibles.length ? `
        <div class="block-title">Desglose de gastos operativos</div>
        <div class="bars">${gastosVisibles.map(g => `
          <div class="bar-row">
            <span class="name" title="${esc(g.nombre)}">${esc(g.nombre)}</span>
            <div class="track"><div class="fill" style="width:${(g.monto / maxGasto) * 100}%"></div></div>
            <span class="amt">${money(g.monto)} <small style="color:var(--muted)">(${pct(g.monto / r.gastosOp)})</small></span>
          </div>`).join('')}
        </div>` : ''}

        ${r.productos.length ? `
        <div class="block-title">Costo y ganancia por producto
          <small style="font-weight:400;color:var(--muted)">· gastos repartidos por ${state.metodo === 'unidades' ? 'unidades vendidas' : 'ventas (C$)'}</small></div>
        <div class="table-wrap">
          <table>
            <thead><tr>
              <th>Producto</th><th>Ventas</th><th>Costo productos</th><th>% asignado</th>
              <th>Gasto op. asignado</th><th>Costo total</th><th>Costo real / unidad</th><th>Ganancia</th><th>Margen</th>
            </tr></thead>
            <tbody>${r.productos.map(p => `
              <tr>
                <td>${esc(p.nombre)}</td>
                <td>${money(p.ventas)}</td>
                <td>${money(p.cpv)}</td>
                <td>${pct(p.participacion)}</td>
                <td>${money(p.gastoAsignado)}</td>
                <td>${money(p.costoTotal)}</td>
                <td title="Precio de venta: ${money(p.precio)}">${money(p.costoUnitReal)}</td>
                <td class="${cls(p.ganancia)}">${money(p.ganancia)}</td>
                <td class="${cls(p.ganancia)}">${pct(p.margen)}</td>
              </tr>`).join('')}
            </tbody>
            <tfoot><tr>
              <td>Total</td><td>${money(r.ventas)}</td><td>${money(r.cpv)}</td><td>${pct(sum(r.productos.map(p => p.participacion)))}</td>
              <td>${money(sum(r.productos.map(p => p.gastoAsignado)))}</td><td>${money(sum(r.productos.map(p => p.costoTotal)))}</td><td></td>
              <td class="${cls(sum(r.productos.map(p => p.ganancia)))}">${money(sum(r.productos.map(p => p.ganancia)))}</td>
              <td class="${cls(r.utilNeta)}">${pct(r.margenNeto)}</td>
            </tr></tfoot>
          </table>
        </div>` : ''}

        ${bloqueSugerido(r)}

        <div class="block-title">Punto de equilibrio</div>
        ${r.equilibrio !== null ? `
          <div class="pe">
            <div class="kpi"><div class="lbl">Necesitas vender al mes</div><div class="val">${money(r.equilibrio)}</div>
              <div class="note">para no ganar ni perder</div></div>
            <div class="kpi"><div class="lbl">${r.ventas >= r.equilibrio ? 'Lo superas por' : 'Te faltan'}</div>
              <div class="val ${r.ventas >= r.equilibrio ? 'pos' : 'neg'}">${money(Math.abs(r.ventas - r.equilibrio))}</div>
              <div class="note">Llevas ${pct(r.equilibrio ? r.ventas / r.equilibrio : 0)} del equilibrio</div></div>
          </div>
          <div class="progress"><span style="width:${avance * 100}%"></span></div>`
        : `<p class="hint">No se puede calcular: tus precios no superan el costo de los productos, así que ninguna cantidad de ventas cubre los gastos operativos.</p>`}

        <details class="formulas">
          <summary>¿Cómo se calcula?</summary>
          <ul>
            <li><code>Ventas = precio × unidades</code> (por producto, luego se suman)</li>
            <li><code>Costo de productos = costo unitario × unidades</code></li>
            <li><code>Gastos operativos = agua + luz + renta + otros</code></li>
            <li><code>Gasto asignado = gastos operativos × (ventas del producto ÷ ventas totales)</code> — o por unidades si eliges ese método</li>
            <li><code>Costo real por unidad = (costo de productos + gasto asignado) ÷ unidades</code></li>
            <li><code>Ganancia neta = ventas − costo de productos − gastos operativos</code></li>
            <li><code>Margen = ganancia ÷ ventas</code></li>
            <li><code>% para cubrir gastos = gastos operativos ÷ costo de productos vendidos</code></li>
            <li><code>Precio sugerido = (costo + gasto op. por unidad) ÷ (1 − % de ganancia deseado)</code></li>
            <li><code>% a subir al costo = (precio sugerido ÷ costo) − 1</code></li>
            <li><code>Punto de equilibrio = gastos operativos ÷ margen bruto</code>, con <code>margen bruto = (ventas − costo de productos) ÷ ventas</code></li>
          </ul>
        </details>
      </div>`;
    etiquetarTablas(out);
    actualizarBarra(r);
  }

  // ---------- Eventos ----------
  function actualizar() { guardar(); renderResults(); }

  function onInput(e) {
    const el = e.target;
    if (el.dataset.field) {
      state[el.dataset.field] = el.value;
      if (el.dataset.field === 'moneda') $$('.cur').forEach(c => { c.textContent = state.moneda; });
      actualizar();
    } else if (el.dataset.list) {
      const item = state[el.dataset.list][+el.dataset.i];
      if (item) { item[el.dataset.k] = el.value; actualizar(); }
    }
  }
  document.addEventListener('input', onInput);
  document.addEventListener('change', e => { if (e.target.tagName === 'SELECT') onInput(e); });

  document.addEventListener('click', e => {
    if (e.target.id === 'btnAplicar') {
      const r = calcular(state);
      r.productos.forEach(p => { if (p.sug) state.productos[p.idx].precio = String(p.sug.redondeado); });
      renderInputs(); actualizar();
      return;
    }
    const del = e.target.closest('[data-del]');
    if (!del) return;
    const lista = state[del.dataset.del];
    lista.splice(+del.dataset.i, 1);
    if (del.dataset.del === 'productos' && lista.length === 0)
      lista.push({ nombre: '', costo: '', precio: '', unidades: '' });
    renderInputs(); actualizar();
  });

  $('#btnAddGasto').addEventListener('click', () => {
    state.otros.push({ nombre: '', monto: '' });
    renderInputs(); actualizar();
    $$('#otros input[data-k=nombre]').pop()?.focus();
  });

  $('#btnAddProducto').addEventListener('click', () => {
    state.productos.push({ nombre: '', costo: '', precio: '', unidades: '' });
    renderInputs(); actualizar();
    $$('#productos input[data-k=nombre]').pop()?.focus();
  });

  $('#btnEjemplo').addEventListener('click', () => {
    state = ejemplo(); renderInputs(); actualizar();
  });

  $('#btnLimpiar').addEventListener('click', () => {
    if (!confirm('¿Borrar todos los datos ingresados?')) return;
    state = vacio(); renderInputs(); actualizar();
  });

  $('#btnImprimir').addEventListener('click', () => window.print());

  $('#mbarBtn').addEventListener('click', () => {
    $('#resultados').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  // Oculta la barra inferior mientras los resultados están en pantalla
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      $('#mbar').classList.toggle('oculta', e.isIntersecting);
    }, { threshold: 0.05 }).observe($('#resultados'));
  }

  // ---------- Inicio ----------
  renderInputs();
  renderResults();

  // Expuesto para pruebas desde consola
  window.CostoClaro = { calcular, get state() { return state; } };
})();
