import React from 'react';
import { Helmet } from 'react-helmet-async';
import HeroSection from '../components/HeroSection';
import IgniteHighlight from '../components/IgniteHighlight';
import ProductGrid from '../components/ProductGrid';
import LocalSEOSection from '../components/LocalSEOSection';

const Home = () => {
  return (
    <>
      <Helmet>
        <title>Vaiper Shop Rio | Delivery de Pod Descartável e Vape no RJ - Barra e Zona Sul</title>
        <meta name="description" content="Compre Pod Descartável e Vape no Rio de Janeiro com entrega expressa em até 1 hora! Ignite, Elfbar e Juices 100% originais na Barra da Tijuca, Recreio, Zona Sul e Centro do RJ. Peça agora pelo WhatsApp!" />
        <link rel="canonical" href="https://www.vaipershoprio.com.br/" />
        <meta property="og:title" content="Vaiper Shop Rio | Delivery de Pod e Vape no RJ em até 1h" />
        <meta property="og:description" content="O delivery de Pods Descartáveis e Vapes mais rápido do Rio de Janeiro. 100% originais Ignite, Elfbar, Nasty e mais. Barra da Tijuca, Recreio e Zona Sul." />
        <meta property="og:url" content="https://www.vaipershoprio.com.br/" />
        <meta property="og:image" content="https://www.vaipershoprio.com.br/images/LOGAMARCA_VAPIER_RIO.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Vaiper Shop Rio | Delivery de Pod e Vape no RJ" />
        <meta name="twitter:description" content="Entrega expressa de Pods e Vapes 100% originais no Rio de Janeiro. Barra, Recreio e Zona Sul." />
        <meta name="twitter:image" content="https://www.vaipershoprio.com.br/images/LOGAMARCA_VAPIER_RIO.jpg" />
      </Helmet>
      <HeroSection />
      <IgniteHighlight />
      <ProductGrid />
      <LocalSEOSection />
    </>
  );
};

export default Home;
