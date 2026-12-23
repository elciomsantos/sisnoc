import type { RoleName } from "@noc/contracts";

export interface SessionUser {
  id: string;
  username: string;
  role: RoleName;
}

/** STUB do scaffold. TODO(Fase 6): sessao via cookie httpOnly do backend. */
export async function getSession(): Promise<SessionUser | null> {
  return null;
}
