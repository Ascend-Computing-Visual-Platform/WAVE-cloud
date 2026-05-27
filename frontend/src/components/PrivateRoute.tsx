import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

export function PrivateRoute({ children }: { children: ReactNode }) {
  const location = useLocation();
  const token = localStorage.getItem("access_token");
  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <div className="h-full min-h-0">{children}</div>;
}
