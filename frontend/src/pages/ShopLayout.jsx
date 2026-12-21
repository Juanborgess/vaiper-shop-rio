import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Topbar from '../components/Topbar';
import Navbar from '../components/Navbar';
import Cart from '../components/Cart';
import Footer from '../components/Footer';
import api from '../services/api';
import { initMarketingTrackers } from '../utils/tracking';

const ShopLayout = () => {
  useEffect(() => {
    api
      .get('/config')
      .then(({ data }) => initMarketingTrackers(data))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-eerie-black text-white font-inter flex flex-col">
      <Cart />
      <Topbar />
      <Navbar />
      <main className="grow">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export default ShopLayout;
