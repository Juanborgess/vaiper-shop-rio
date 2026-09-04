import React from 'react';
import { Helmet } from 'react-helmet-async';
import HeroSection from '../components/HeroSection';
import IgniteHighlight from '../components/IgniteHighlight';
import ProductGrid from '../components/ProductGrid';

const Home = () => {
  return (
    <>
      <Helmet>
        <title>Vaiper Shop Rio | Pod Descartável e Vape no RJ</title>
        <meta name="description" content="A maior loja de Vapes e Pods Descartáveis do Rio de Janeiro. Entrega rápida na Barra da Tijuca, Recreio, Zona Sul e Centro." />
        <link rel="canonical" href="https://vaiper-shop-rio.vercel.app" />
      </Helmet>
      <HeroSection />
      <IgniteHighlight />
      <ProductGrid />
    </>
  );
};

export default Home;
