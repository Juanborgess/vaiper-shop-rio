import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import ScrollToTop from './components/ScrollToTop';
import { checkForNewAppVersion } from './utils/versionCheck';
import ShopLayout from './pages/ShopLayout';
import Home from './pages/Home';
import ProductDetails from './pages/ProductDetails';
import OrderTracking from './pages/OrderTracking';
import { Toaster } from 'react-hot-toast';

// Admin imports
import Login from './pages/admin/Login';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './pages/admin/AdminLayout';
import Dashboard from './pages/admin/Dashboard';

import Catalog from './pages/admin/Catalog';
import Categories from './pages/admin/Categories';
import Orders from './pages/admin/Orders';
import Motoboys from './pages/admin/Motoboys';
import Promos from './pages/admin/Promos';
import Coupons from './pages/admin/Coupons';
import Shipping from './pages/admin/Shipping';
import Customers from './pages/admin/Customers';
import Schedule from './pages/admin/Schedule';
import WhatsAppBot from './pages/admin/WhatsAppBot';
import Conversations from './pages/admin/Conversations';
import AISimulator from './pages/admin/AISimulator';
import Finance from './pages/admin/Finance';
import TeamAccess from './pages/admin/TeamAccess';
import SystemGuide from './pages/admin/SystemGuide';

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
      
      <Routes>
        {/* --- Public Shop Routes --- */}
        <Route path="/" element={<ShopLayout />}>
          <Route index element={<Home />} />
          <Route path="produto/:id" element={<ProductDetails />} />
          <Route path="rastreio" element={<OrderTracking />} />
        </Route>

        {/* --- Admin Routes --- */}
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
    </Router>
    </HelmetProvider>
  );
}

export default App;
