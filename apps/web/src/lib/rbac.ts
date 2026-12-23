import type { RoleName } from "@noc/contracts";

/**
 * RBAC de cliente (SPEC-09): filtra menus/acoes por papel.
 * O backend e sempre a fonte de verdade — isto e apenas UX.
 */
export type ClientAction =
  | "view"
  | "manage-incidents"
  | "manage-equipment"
  | "manage-maintenance"
  | "admin-users";

const MATRIX: Record<RoleName, ClientAction[]> = {
  admin: [
    "view",
    "manage-incidents",
    "manage-equipment",
    "manage-maintenance",
    "admin-users",
  ],
  operator: ["view", "manage-incidents", "manage-equipment", "manage-maintenance"],
  viewer: ["view"],
  tv: ["view"],
};

export function can(role: RoleName, action: ClientAction): boolean {
  return MATRIX[role].includes(action);
}
