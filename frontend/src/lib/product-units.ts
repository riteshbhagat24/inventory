export const PRODUCT_UNITS = ['KG', 'TON', 'LITER', 'QUANTITY', 'PIECES', 'BOXES', 'BAGS', 'METER', 'OTHER'] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const UNIT_LABELS: Record<ProductUnit, string> = {
  KG: 'Kilogram (kg)',
  TON: 'Ton',
  LITER: 'Liter (L)',
  QUANTITY: 'Quantity',
  PIECES: 'Pieces (pcs)',
  BOXES: 'Boxes',
  BAGS: 'Bags',
  METER: 'Meter (m)',
  OTHER: 'Other',
};
