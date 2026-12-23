/** Usuario autenticado anexado ao request pelo JwtAuthGuard (Fase 5). */
export interface AuthUser {
  id: string;
  username: string;
  role: "admin" | "operator" | "viewer";
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {}
