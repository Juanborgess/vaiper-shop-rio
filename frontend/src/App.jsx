import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import ScrollToTop from './components/ScrollToTop';
import { checkForNewAppVersion } from './utils/versionCheck';
import ShopLayout from './pages/ShopLayout';
import Home from './pages/Home';
import { Toaster } from 'react-hot-toast';

// Lazy chunks: mantêm a vitrine inicial (/) ultraleve no celular sem carregar Admin, Recharts, DnD ou QRCode
const ProductDetails = lazy(() => import('./pages/ProductDetails'));
const OrderTracking = lazy(() => import('./pages/OrderTracking'));

const Login = lazy(() => import('./pages/admin/Login'));
const ProtectedRoute = lazy(() => import('./components/ProtectedRoute'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Catalog = lazy(() => import('./pages/admin/Catalog'));
const Orders = lazy(() => import('./pages/admin/Orders'));
const Motoboys = lazy(() => import('./pages/admin/Motoboys'));
const Promos = lazy(() => import('./pages/admin/Promos'));
const Coupons = lazy(() => import('./pages/admin/Coupons'));
const Shipping = lazy(() => import('./pages/admin/Shipping'));
const Customers = lazy(() => import('./pages/admin/Customers'));
const Schedule = lazy(() => import('./pages/admin/Schedule'));
const WhatsAppBot = lazy(() => import('./pages/admin/WhatsAppBot'));
const Conversations = lazy(() => import('./pages/admin/Conversations'));
const AISimulator = lazy(() => import('./pages/admin/AISimulator'));
const Finance = lazy(() => import('./pages/admin/Finance'));
const TeamAccess = lazy(() => import('./pages/admin/TeamAccess'));
const SystemGuide = lazy(() => import('./pages/admin/SystemGuide'));

const RouteFallback = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="w-10 h-10 border-4 border-cyan-neon/30 border-t-cyan-neon rounded-full animate-spin" />
  </div>
);

function RouteVersionWatcher() {
  const location = useLocation();
  useEffect(() => {
    checkForNewAppVersion();
  }, [location.pathname]);
  return null;
}

function App() {
  return (
    <HelmetProvider>
      <Router>
        <ScrollToTop />
        <RouteVersionWatcher />
        <Toaster
          position="bottom-center"
          toastOptions={{
            style: {
              background: '#1A1A1A',
              color: '#fff',
              border: '1px solid rgba(0, 229, 255, 0.3)',
              borderRadius: '12px',
            },
            success: {
              iconTheme: {
                primary: '#00E5FF',
                secondary: '#1A1A1A',
              },
            },
          }}
        />

        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* --- Public Shop Routes --- */}
            <Route path="/" element={<ShopLayout />}>
              <Route index element={<Home />} />
              <Route path="produto/:id" element={<ProductDetails />} />
              <Route path="rastreio" element={<OrderTracking />} />
            </Route>

            {/* --- Admin Routes (carregadas sob demanda) --- */}
            <Route path="/admin/login" element={<Login />} />

            <Route path="/admin" element={<ProtectedRoute />}>
              <Route element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="orders" element={<Orders />} />
                <Route path="catalog" element={<Catalog />} />
                <Route path="categories" element={<Navigate to="/admin/catalog" replace />} />
                <Route path="motoboys" element={<Motoboys />} />
                <Route path="promos" element={<Promos />} />
                <Route path="coupons" element={<Coupons />} />
                <Route path="shipping" element={<Shipping />} />
                <Route path="customers" element={<Customers />} />
                <Route path="schedule" element={<Schedule />} />
                <Route path="whatsapp" element={<WhatsAppBot />} />
                <Route path="conversas" element={<Conversations />} />
                <Route path="simulador-ia" element={<AISimulator />} />
                <Route path="financeiro" element={<Finance />} />
                <Route path="acessos" element={<TeamAccess />} />
                <Route path="guia" element={<SystemGuide />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </Router>
    </HelmetProvider>
  );
}

export default App;
