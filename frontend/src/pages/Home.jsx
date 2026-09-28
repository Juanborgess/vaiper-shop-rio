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
        <title>Vaiper Shop Rio | Tabacaria & Entrega Rápida na Zona Sul e Barra RJ</title>
        <meta name="description" content="Tabacaria e conveniência com entrega expressa via motoboy no Leblon, Ipanema, Copacabana, Barra e Recreio. Peça pelo WhatsApp e receba em minutos!" />
        <link rel="canonical" href="https://vaipershoprio.com.br/" />
        <meta property="og:title" content="Vaiper Shop Rio | Tabacaria & Delivery Zona Sul e Barra" />
        <meta property="og:description" content="Entrega rápida via motoboy de tabacaria, sedas e conveniência em todo o Rio de Janeiro. Faça seu pedido!" />
        <meta property="og:url" content="https://vaipershoprio.com.br/" />
        <meta property="og:image" content="https://vaipershoprio.com.br/images/banner-compartilhamento.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Vaiper Shop Rio | Tabacaria & Entrega Rápida na Zona Sul e Barra RJ" />
        <meta name="twitter:description" content="Tabacaria e conveniência com entrega expressa via motoboy no Leblon, Ipanema, Copacabana, Barra e Recreio." />
        <meta name="twitter:image" content="https://vaipershoprio.com.br/images/banner-compartilhamento.jpg" />
      </Helmet>
      <h1 className="sr-only">Vaiper Shop Rio: Tabacaria e Entrega Rápida na Zona Sul e Barra</h1>
      <HeroSection />
      <IgniteHighlight />
      <ProductGrid />
      <LocalSEOSection />
    </>
  );
};

export default Home;
