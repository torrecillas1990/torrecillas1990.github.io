// Catálogo de materiales con propiedades mecánicas + hooks preparados para Fase 2 (electricidad) y Fase 3 (magnetismo)
export const MATERIALS = {
  steel: {
    id: 'steel',
    name: 'Acero estructural',
    density: 7.85,        // Escala t/m³ (relativa)
    friction: 0.25,
    restitution: 0.15,
    yieldStress: 450,     // Umbral de rotura en uniones
    conductivity: 0.15,   // S/m normalizado (Fase 2)
    magnetic: 'ferro',    // Ferromagnético (Fase 3)
    color: '#64748b',
    stroke: '#cbd5e1'
  },
  aluminum: {
    id: 'aluminum',
    name: 'Aluminio',
    density: 2.7,
    friction: 0.22,
    restitution: 0.2,
    yieldStress: 260,
    conductivity: 0.62,
    magnetic: 'none',
    color: '#94a3b8',
    stroke: '#f1f5f9'
  },
  copper: {
    id: 'copper',
    name: 'Cobre',
    density: 8.96,
    friction: 0.3,
    restitution: 0.1,
    yieldStress: 210,
    conductivity: 1.0,
    magnetic: 'none',
    color: '#b45309',
    stroke: '#fbbf24'
  },
  brass: {
    id: 'brass',
    name: 'Latón (Engranajes)',
    density: 8.5,
    friction: 0.16,
    restitution: 0.15,
    yieldStress: 320,
    conductivity: 0.28,
    magnetic: 'none',
    color: '#a16207',
    stroke: '#fde047'
  },
  wood: {
    id: 'wood',
    name: 'Madera (Roble)',
    density: 0.75,
    friction: 0.45,
    restitution: 0.2,
    yieldStress: 110,
    conductivity: 0.0,
    magnetic: 'none',
    color: '#7c4a2d',
    stroke: '#d6a47e'
  },
  rubber: {
    id: 'rubber',
    name: 'Caucho / Goma',
    density: 1.2,
    friction: 0.92,
    restitution: 0.72,
    yieldStress: 90,
    conductivity: 0.0,
    magnetic: 'none',
    color: '#1e293b',
    stroke: '#475569'
  },
  neodymium: {
    id: 'neodymium',
    name: 'Neodimio (Imán)',
    density: 7.5,
    friction: 0.3,
    restitution: 0.1,
    yieldStress: 180,
    conductivity: 0.1,
    magnetic: 'permanent',
    color: '#312e81',
    stroke: '#818cf8'
  }
};

export function getMaterial(id) {
  return MATERIALS[id] || MATERIALS.steel;
}