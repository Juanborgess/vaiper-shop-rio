import { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import api, { TOKEN_STORAGE_KEY } from '../services/api';

const ProtectedRoute = () => {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    const verifySession = async () => {
      try {
        await api.get('/auth/me');
        if (active) setAuthenticated(true);
      } catch {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        if (active) setAuthenticated(false);
      } finally {
        if (active) setLoading(false);
      }
    };
    verifySession();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#121212] flex items-center justify-center">
        <div className="w-16 h-16 border-4 border-cyan-neon border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!authenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
