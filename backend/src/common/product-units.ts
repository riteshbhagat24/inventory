export const PRODUCT_UNITS = ['KG', 'TON', 'LITER', 'QUANTITY', 'PIECES', 'BOXES', 'BAGS', 'METER', 'OTHER'] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];
