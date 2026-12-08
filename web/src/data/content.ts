// Datos sintéticos de módulos, agentes, acciones e informes de una marca inventada.
// Nada de esto es real; los números de la evidencia son de ejemplo.
import type {
  ActionItem,
  AgentInfo,
  DateRange,
  Evidence,
  ModuleInfo,
  ReportItem,
  WeeklyPriority,
} from "./contract.ts";
import { TODAY } from "./periods.ts";

const W49: DateRange = { from: "2026-12-02", to: "2026-12-08" };
const W48: DateRange = { from: "2026-11-25", to: "2026-12-01" };
const W47: DateRange = { from: "2026-11-18", to: "2026-11-24" };
const LAST4: DateRange = { from: "2026-12-05", to: "2026-12-08" };
const LAST3: DateRange = { from: "2026-12-06", to: "2026-12-08" };
const LAST30: DateRange = { from: "2026-11-09", to: "2026-12-08" };

const ars = (label: string, value: number, source: Evidence["source"], window: DateRange): Evidence => ({
  label,
  value,
  unit: "currency",
  currency: "ARS",
  source,
  window,
});
const num = (label: string, value: number, unit: Evidence["unit"], source: Evidence["source"], window: DateRange): Evidence => ({
  label,
  value,
  unit,
  source,
  window,
});

// ---------- módulos ----------

export const modules: ModuleInfo[] = [
  {
    id: "social-growth",
    name: "Social Growth",
    status: "proximamente",
    summary: "Qué publicaciones orgánicas traen visitas y ventas, y qué conviene publicar después.",
    willDo: [
      "Va a cruzar cada publicación con las visitas y compras que trajo.",
      "Va a proponer qué formato y qué producto publicar la semana siguiente.",
    ],
    needs: ["Cuenta de Instagram conectada", "Ventas de Tiendanube por origen"],
    agentIds: ["investigador", "creativo"],
  },
  {
    id: "paid-growth",
    name: "Paid Growth",
    status: "activo",
    summary: "Dónde rinde y dónde se pierde la plata de los anuncios.",
    willDo: [
      "Detecta campañas que gastan sin vender.",
      "Propone mover presupuesto de las que no venden a las que sí.",
    ],
    needs: ["Meta Ads", "Pedidos de Tiendanube"],
    agentIds: ["analista-ads", "evaluador"],
  },
  {
    id: "store-conversion",
    name: "Store Conversion",
    status: "activo",
    summary: "En qué paso de la tienda se cae la compra.",
    willDo: ["Mide el embudo de visita a compra.", "Propone cambios en la tienda para el paso que más pierde."],
    needs: ["Tiendanube: visitas, carritos y pedidos"],
    agentIds: ["analista-tienda", "evaluador"],
  },
  {
    id: "seo-discovery",
    name: "SEO & Discovery",
    status: "proximamente",
    summary: "Cómo te encuentran en Google y en el buscador de la tienda.",
    willDo: [
      "Va a mostrar qué búsquedas traen visitas y cuáles terminan sin resultados.",
      "Va a sugerir títulos y descripciones de producto.",
    ],
    needs: ["Google Search Console", "Búsquedas internas de Tiendanube"],
    agentIds: ["investigador"],
  },
  {
    id: "customer-lifecycle",
    name: "Customer Lifecycle",
    status: "proximamente",
    summary: "En qué etapa está cada cliente y qué mensaje le toca.",
    willDo: [
      "Va a separar clientes nuevos, recurrentes y dormidos.",
      "Va a proponer el mensaje para cada grupo, siempre con tu aprobación antes de enviar.",
    ],
    needs: ["Clientes y pedidos de Tiendanube", "Canal de email o WhatsApp"],
    agentIds: ["estratega"],
  },
  {
    id: "merchandising",
    name: "Merchandising",
    status: "proximamente",
    summary: "Qué productos mostrar primero y cuáles reponer.",
    willDo: [
      "Va a ordenar el catálogo por lo que vende y lo que tiene stock.",
      "Va a avisar antes de que se agote un producto que se mueve.",
    ],
    needs: ["Catálogo y stock de Tiendanube"],
    agentIds: ["analista-tienda"],
  },
  {
    id: "retention",
    name: "Retention",
    status: "proximamente",
    summary: "Cuántos clientes vuelven a comprar y qué los hace volver.",
    willDo: [
      "Va a medir la recompra a 30, 60 y 90 días.",
      "Va a proponer acciones para que el que compró una vez vuelva.",
    ],
    needs: ["Historial de pedidos de Tiendanube"],
    agentIds: ["estratega", "evaluador"],
  },
  {
    id: "profit-intelligence",
    name: "Profit Intelligence",
    status: "proximamente",
    summary: "Cuánto ganás de verdad después de costos, envíos y anuncios.",
    willDo: [
      "Va a calcular el margen por producto y por campaña.",
      "Va a marcar lo que vende mucho pero deja poco.",
    ],
    needs: ["Costos de producto cargados por vos", "Envíos y comisiones de Tiendanube", "Meta Ads"],
    agentIds: ["estratega"],
  },
];

// ---------- acciones (la bandeja) ----------

const evRemarketing: Evidence[] = [
  ars("Gasto de Remarketing carrito · verano", 48100, "meta", LAST4),
  num("Compras atribuidas a esa campaña", 0, "count", "tiendanube", LAST4),
  num("Retorno de Catálogo · best sellers", 4.6, "ratio", "meta", W49),
];

export const actions: ActionItem[] = [
  {
    id: "ac-01",
    title: "Mover presupuesto de las campañas que no venden a las que sí",
    moduleId: "paid-growth",
    agentId: "analista-ads",
    status: "propuesto",
    proposedAt: "2026-12-08",
    effect: "Bajaría el presupuesto diario de Remarketing carrito · verano y lo sumaría a Catálogo · best sellers en Meta.",
    evidence: evRemarketing,
  },
  {
    id: "ac-02",
    title: "Pausar los anuncios sin ventas de Catálogo · remeras básicas",
    moduleId: "paid-growth",
    agentId: "analista-ads",
    status: "propuesto",
    proposedAt: "2026-12-08",
    effect: "Pausaría los 3 anuncios de la campaña en Meta. El resto de la campaña sigue igual.",
    evidence: [
      ars("Gasto de la campaña", 31400, "meta", LAST3),
      num("Compras atribuidas", 0, "count", "tiendanube", LAST3),
    ],
  },
  {
    id: "ac-03",
    title: "Mostrar el costo de envío antes del pago",
    moduleId: "store-conversion",
    agentId: "analista-tienda",
    status: "propuesto",
    proposedAt: "2026-12-07",
    effect: "Agregaría el calculador de envío en la página de producto de Tiendanube.",
    evidence: [
      num("Iniciaron el pago y no compraron", 46.5, "percent", "tiendanube", W49),
      num("Abandonos en el paso de envío", 31, "count", "tiendanube", W49),
    ],
  },
  {
    id: "ac-04",
    title: "Probar un precio de lanzamiento en la colección lino",
    moduleId: "store-conversion",
    agentId: "estratega",
    status: "propuesto",
    proposedAt: "2026-12-07",
    effect: "Bajaría 10 % el precio de 6 productos de la colección durante 7 días.",
    evidence: [
      num("Visitas a la colección lino", 640, "count", "tiendanube", W49),
      num("Conversión de la colección", 0.6, "percent", "tiendanube", W49),
      num("Conversión del resto de la tienda", 2.2, "percent", "tiendanube", W49),
    ],
  },
  {
    id: "ac-05",
    title: "Pausar Tráfico frío · Instagram",
    moduleId: "paid-growth",
    agentId: "analista-ads",
    status: "midiendo",
    proposedAt: "2026-12-02",
    effect: "La campaña quedó pausada en Meta el 3/12. El Evaluador mide si las ventas se sostienen sin ella.",
    evidence: [
      ars("Gasto sin compras antes de la pausa", 55800, "meta", { from: "2026-11-28", to: "2026-12-02" }),
      num("Días seguidos sin compras", 5, "days", "tiendanube", { from: "2026-11-28", to: "2026-12-02" }),
    ],
  },
  {
    id: "ac-06",
    title: "Cambiar la oferta de Descuento fin de mes",
    moduleId: "paid-growth",
    agentId: "analista-ads",
    status: "aprobado",
    proposedAt: "2026-11-28",
    effect: "Cambiaría el 15 % de descuento por envío gratis en la campaña de Meta.",
    evidence: [
      ars("Gasto sin compras", 22600, "meta", { from: "2026-11-25", to: "2026-11-27" }),
      num("Días seguidos sin compras", 3, "days", "tiendanube", { from: "2026-11-25", to: "2026-11-27" }),
    ],
  },
];

// ---------- prioridad de la semana ----------

export const priority: WeeklyPriority = {
  weekLabel: "Semana 49",
  actionId: "ac-01",
  headline: "Mover presupuesto de las campañas que no venden a las que sí.",
  why: "Hay anuncios con clics pero sin compras: Remarketing carrito · verano lleva 4 días gastando sin una venta, y Catálogo · best sellers devuelve 4,6 veces lo que cuesta.",
  evidence: [...evRemarketing, num("Clics en Remarketing carrito · verano", 1284, "count", "meta", LAST4)],
};

// ---------- agentes ----------

export const agents: AgentInfo[] = [
  {
    id: "orquestador",
    name: "Orquestador",
    role: "Junta lo que encuentran los demás y elige qué hacer primero.",
    status: "activo",
    lastRunAt: "2026-12-08T07:30",
    did: [
      "Juntó los hallazgos de 5 agentes.",
      "Eligió la prioridad de la semana.",
      "Armó el informe de la semana 49.",
    ],
    sources: [
      { source: "tiendanube", detail: "Pedidos cobrados, visitas y carritos de los últimos 30 días" },
      { source: "meta", detail: "Gasto, clics y compras por campaña de los últimos 30 días" },
    ],
    recommendations: [
      {
        id: "rc-or-1",
        title: "Hacé primero: mover presupuesto a lo que vende",
        detail: "Es la acción con más plata en juego esta semana y se puede revertir en un día.",
        evidence: evRemarketing,
        actionId: "ac-01",
      },
    ],
  },
  {
    id: "analista-ads",
    name: "Analista de Ads",
    role: "Mira cada campaña de Meta contra las ventas reales de la tienda.",
    status: "activo",
    lastRunAt: "2026-12-08T07:05",
    did: [
      "Cruzó el gasto de 5 campañas con los pedidos cobrados.",
      "Encontró 2 campañas gastando sin compras.",
      "Propuso 2 acciones para la bandeja.",
    ],
    sources: [
      { source: "meta", detail: "Gasto, clics y compras por campaña, día por día" },
      { source: "tiendanube", detail: "Pedidos cobrados con su origen" },
    ],
    recommendations: [
      {
        id: "rc-ads-1",
        title: "Mové presupuesto de Remarketing carrito · verano a Catálogo · best sellers",
        detail: "La primera gasta sin vender; la segunda es la que mejor devuelve.",
        evidence: evRemarketing,
        actionId: "ac-01",
      },
      {
        id: "rc-ads-2",
        title: "Pausá los anuncios de Catálogo · remeras básicas",
        detail: "El anuncio llega, pero nadie compra desde hace 3 días.",
        evidence: [
          ars("Gasto de la campaña", 31400, "meta", LAST3),
          num("Compras atribuidas", 0, "count", "tiendanube", LAST3),
        ],
        actionId: "ac-02",
      },
    ],
  },
  {
    id: "analista-tienda",
    name: "Analista de tienda",
    role: "Sigue el recorrido de la visita hasta la compra y marca dónde se cae.",
    status: "activo",
    lastRunAt: "2026-12-08T07:10",
    did: ["Midió el embudo de la semana.", "Encontró que el paso de envío es el que más pierde."],
    sources: [{ source: "tiendanube", detail: "Visitas, carritos, pagos iniciados y pedidos" }],
    recommendations: [
      {
        id: "rc-ti-1",
        title: "Mostrá el costo de envío antes del pago",
        detail: "Casi la mitad de los que llegan al pago se van, y 2 de cada 3 abandonan en el paso de envío.",
        evidence: [
          num("Iniciaron el pago y no compraron", 46.5, "percent", "tiendanube", W49),
          num("Abandonos en el paso de envío", 31, "count", "tiendanube", W49),
        ],
        actionId: "ac-03",
      },
      {
        id: "rc-ti-2",
        title: "Revisá la tienda en celular",
        detail: "Desde el celular entra la mayoría, pero compra menos que desde la computadora.",
        evidence: [
          num("Visitas desde celular", 78, "percent", "tiendanube", W49),
          num("Conversión en celular", 1.4, "percent", "tiendanube", W49),
          num("Conversión en computadora", 3.2, "percent", "tiendanube", W49),
        ],
      },
    ],
  },
  {
    id: "estratega",
    name: "Estratega",
    role: "Convierte los hallazgos en pruebas con un objetivo y una fecha de corte.",
    status: "activo",
    lastRunAt: "2026-12-07T19:00",
    did: ["Revisó la colección lino: muchas visitas, pocas ventas.", "Propuso una prueba de precio de 7 días."],
    sources: [{ source: "tiendanube", detail: "Visitas y pedidos por colección" }],
    recommendations: [
      {
        id: "rc-es-1",
        title: "Probá un precio de lanzamiento en la colección lino",
        detail: "Atrae visitas pero convierte cerca de un cuarto que el resto. Una semana alcanza para saber si es el precio.",
        evidence: [
          num("Visitas a la colección lino", 640, "count", "tiendanube", W49),
          num("Conversión de la colección", 0.6, "percent", "tiendanube", W49),
          num("Conversión del resto de la tienda", 2.2, "percent", "tiendanube", W49),
        ],
        actionId: "ac-04",
      },
    ],
  },
  {
    id: "investigador",
    name: "Investigador",
    role: "Busca el contexto que explica los números: temporada, catálogo, tendencias.",
    status: "activo",
    lastRunAt: "2026-12-06T10:00",
    did: ["Comparó las ventas de productos de verano con las del año anterior.", "Detectó que la temporada arrancó antes."],
    sources: [{ source: "tiendanube", detail: "Pedidos por categoría de los últimos 30 días" }],
    recommendations: [
      {
        id: "rc-in-1",
        title: "Adelantá la reposición de productos de verano",
        detail: "La categoría ya vende más que el mes pasado y faltan 2 semanas para el pico habitual.",
        evidence: [
          num("Crecimiento de ventas de verano", 38, "percent", "tiendanube", LAST30),
          num("Productos de verano con menos de 10 unidades", 7, "count", "tiendanube", { from: TODAY, to: TODAY }),
        ],
      },
    ],
  },
  {
    id: "evaluador",
    name: "Evaluador",
    role: "Mide si lo que aprobaste funcionó, con el antes y el después.",
    status: "activo",
    lastRunAt: "2026-12-08T07:20",
    did: ["Midió 2 acciones aprobadas.", "Confirmó que la pausa de Tráfico frío · Instagram no bajó las ventas."],
    sources: [
      { source: "meta", detail: "Gasto por campaña antes y después de cada acción" },
      { source: "tiendanube", detail: "Pedidos cobrados antes y después de cada acción" },
    ],
    recommendations: [
      {
        id: "rc-ev-1",
        title: "Dejá pausada Tráfico frío · Instagram",
        detail: "Desde la pausa la tienda vende lo mismo y gasta menos.",
        evidence: [
          ars("Gasto evitado desde la pausa", 55800, "meta", { from: "2026-12-03", to: "2026-12-08" }),
          num("Variación de ventas cobradas", 1.8, "percent", "tiendanube", { from: "2026-12-03", to: "2026-12-08" }),
        ],
        actionId: "ac-05",
      },
    ],
  },
  {
    id: "creativo",
    name: "Creativo",
    role: "Va a proponer piezas nuevas para los anuncios que dejan de rendir.",
    status: "despues-del-curso",
    did: [],
    sources: [],
    recommendations: [],
  },
];

// ---------- informes ----------

export const reports: ReportItem[] = [
  {
    id: "rp-49",
    title: "Informe de la semana 49",
    period: W49,
    createdAt: "2026-12-08T07:30",
    agentId: "orquestador",
    headline: "Dos campañas gastan sin vender y el envío frena la compra.",
    highlights: [
      { text: "Remarketing carrito · verano no vendió en 4 días.", evidence: ars("Gasto sin compras", 48100, "meta", LAST4) },
      { text: "Catálogo · best sellers es la campaña que mejor devuelve.", evidence: num("Retorno", 4.6, "ratio", "meta", W49) },
      { text: "Casi la mitad de los que llegan al pago se van.", evidence: num("Abandono en el pago", 46.5, "percent", "tiendanube", W49) },
    ],
  },
  {
    id: "rp-48",
    title: "Informe de la semana 48",
    period: W48,
    createdAt: "2026-12-01T07:30",
    agentId: "orquestador",
    headline: "Pausar Tráfico frío · Instagram fue la decisión de la semana.",
    highlights: [
      { text: "Tráfico frío · Instagram gastó 5 días sin compras.", evidence: ars("Gasto sin compras", 55800, "meta", { from: "2026-11-28", to: "2026-12-02" }) },
      { text: "El cambio de oferta en Descuento fin de mes trajo compras de vuelta.", evidence: num("Compras en 3 días", 14, "count", "tiendanube", { from: "2026-11-29", to: "2026-12-01" }) },
    ],
  },
  {
    id: "rp-47",
    title: "Informe de la semana 47",
    period: W47,
    createdAt: "2026-11-24T07:30",
    agentId: "orquestador",
    headline: "Semana pareja: las ventas crecieron sin subir el gasto.",
    highlights: [
      { text: "Las ventas cobradas crecieron contra la semana anterior.", evidence: num("Variación de ventas", 6.2, "percent", "tiendanube", W47) },
      { text: "El gasto en anuncios quedó igual.", evidence: num("Variación del gasto", 0.4, "percent", "meta", W47) },
    ],
  },
];
