import { Navigate } from 'react-router-dom';
import { getApiConfig, getAuthToken, getAuthUser, type AuthUser } from '../services/api';

interface ProtectedRouteProps {
  allowedRoles?: AuthUser['role'][];
  children: React.ReactNode;
}

function homeForRole(role: AuthUser['role']): string {
  if (role === 'admin') return '/admin';
  if (role === 'doctor') return '/doctor';
  return '/';
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { useMock } = getApiConfig();
  // In v1 mock mode, allow free switching for presentations
  if (useMock) {
    return <>{children}</>;
  }

  const token = getAuthToken();
  const user = getAuthUser();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={homeForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
