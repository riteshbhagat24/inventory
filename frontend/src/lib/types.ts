export type Role = 'REQUEST_CREATOR' | 'APPROVER' | 'WAREHOUSE_MANAGER' | 'ADMIN';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PARTIALLY_FULFILLED' | 'COMPLETED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type ApprovalAction = 'APPROVED' | 'REJECTED' | 'EDITED';

export interface User { id: string; name: string; email: string; role: Role; isActive?: boolean; createdAt?: string; }
export interface Unit { id: string; name: string; code: string; isActive: boolean; }
export interface Category { id: string; name: string; }

export interface InventoryEntry {
  id: string;
  productId: string;
  quantity: number;
  minThreshold: number;
  updatedAt: string;
  product?: Product;
}

export type StorageType = 'AMBIENT' | 'CHILLED' | 'FROZEN' | 'HAZMAT' | 'FUEL_TANK' | 'BULK_DRY' | 'BULK_LIQUID';
export type ProductStatus = 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED';

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string | null;
  brand?: string | null;
  unitType: string;
  description?: string | null;
  categoryId?: string | null;
  category?: Category | null;
  inventory?: InventoryEntry | null;
  expiryDate?: string | null;
  storageType?: StorageType;
  status?: ProductStatus;
  reorderLevel?: number;
  maximumCapacity?: number | null;
  isFuel?: boolean;
}

// ───── Warehouse hierarchy ─────
export interface Bin { id: string; rackId: string; code: string; name?: string | null; capacity?: number | null; }
export interface Rack { id: string; zoneId: string; code: string; name?: string | null; bins: Bin[]; }
export interface Zone { id: string; warehouseId: string; code: string; name: string; racks: Rack[]; }
export interface Warehouse { id: string; code: string; name: string; address?: string | null; isActive: boolean; zones?: Zone[]; }

// ───── Stock Ledger ─────
export type LedgerType =
  | 'STOCK_IN' | 'STOCK_OUT' | 'TRANSFER_IN' | 'TRANSFER_OUT'
  | 'RESERVE' | 'RELEASE' | 'DISPATCH' | 'RETURN'
  | 'DAMAGE' | 'ADJUSTMENT' | 'EXPIRY_REMOVAL' | 'OPENING_BALANCE';

export interface StockLedgerEntry {
  id: string;
  productId: string;
  warehouseId: string;
  binId?: string | null;
  batchId?: string | null;
  unitId?: string | null;
  type: LedgerType;
  reasonCode?: string | null;
  quantityDelta: number;
  balanceBefore: number;
  balanceAfter: number;
  refType?: string | null;
  refId?: string | null;
  notes?: string | null;
  timestamp: string;
  product: Product;
  warehouse: Warehouse;
  bin?: (Bin & { rack?: { zone?: Zone } }) | null;
  unit?: Unit | null;
  performedBy?: { id: string; name: string } | null;
}

// ───── Transfers ─────
export type TransferStatus = 'DRAFT' | 'APPROVED' | 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED';
export interface WarehouseTransferItem { id: string; productId: string; quantity: number; quantityReceived: number; product: Product; }
export interface WarehouseTransfer {
  id: string;
  code: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  status: TransferStatus;
  notes?: string | null;
  shippedAt?: string | null;
  receivedAt?: string | null;
  createdAt: string;
  fromWarehouse: Warehouse;
  toWarehouse: Warehouse;
  items: WarehouseTransferItem[];
  initiatedBy?: { id: string; name: string };
}

// ───── Notifications ─────
export type NotificationType =
  | 'REQUEST_CREATED' | 'APPROVAL_PENDING' | 'REQUEST_APPROVED' | 'REQUEST_REJECTED'
  | 'DISPATCH_COMPLETED' | 'LOW_STOCK_ALERT' | 'TRANSFER_RECEIVED' | 'CYCLE_COUNT_VARIANCE' | 'GENERIC';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

export type MovementType = 'INWARD' | 'OUTWARD' | 'ADJUSTMENT' | 'EXPIRY_REMOVAL';
export type MovementSource = 'INITIAL_STOCK' | 'BULK_UPLOAD' | 'MANUAL_UPDATE' | 'DISPATCH' | 'EXPIRY' | 'PURCHASE_ORDER';

export interface InventoryMovement {
  id: string;
  productId: string;
  type: MovementType;
  source: MovementSource;
  quantity: number;
  unitId?: string | null;
  requestId?: string | null;
  performedById?: string | null;
  notes?: string | null;
  timestamp: string;
  product: Product;
  unit?: Unit | null;
  performedBy?: { id: string; name: string } | null;
}

export interface ReportSummary {
  range: { from: string; to: string };
  inward: { rows: InventoryMovement[]; totalQty: number; totalEntries: number; bySource: Array<{ key: string; count: number; total: number }> };
  outward: { rows: InventoryMovement[]; totalQty: number; totalEntries: number; byUnit: Array<{ key: string; count: number; total: number }> };
  expired: { expired: Product[]; expiringSoon: Product[]; expiredCount: number; expiringSoonCount: number };
  snapshot: { items: InventoryEntry[]; totalSkus: number; totalUnits: number; lowStockCount: number; lowStock: InventoryEntry[] };
}

export interface RequestItem {
  id: string;
  requestId: string;
  productId: string;
  quantityRequested: number;
  quantityApproved: number;
  quantityDispatched: number;
  product: Product;
}

export interface Approval {
  id: string;
  requestId: string;
  approvedById: string;
  action: ApprovalAction;
  remarks?: string | null;
  timestamp: string;
  approvedBy: { id: string; name: string };
}

export interface DispatchLog {
  id: string;
  requestId: string;
  productId: string;
  quantityDispatched: number;
  dispatchedById: string;
  timestamp: string;
  product: Product;
  dispatchedBy: { id: string; name: string };
}

export interface InventoryRequest {
  id: string;
  createdById: string;
  unitId: string;
  status: RequestStatus;
  priority: Priority;
  remarks?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: User;
  unit: Unit;
  items: RequestItem[];
  approvals: Approval[];
  dispatches: DispatchLog[];
}

export interface DashboardSummary {
  counts: {
    totalRequests: number;
    pendingRequests: number;
    approvedRequests: number;
    completedRequests: number;
    rejectedRequests: number;
    partiallyFulfilled: number;
    totalProducts: number;
    totalUnits: number;
    lowStockCount: number;
  };
  lowStockItems: InventoryEntry[];
  recentRequests: InventoryRequest[];
  requestsByStatus: { status: RequestStatus; _count: { _all: number } }[];
  dispatchByDay: { date: string; total: number }[];
}
