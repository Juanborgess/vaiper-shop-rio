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
        <title>Vaiper Shop Rio | Pod Descartável, Vape e Tabacaria Delivery RJ</title>
        <meta name="description" content="Delivery expresso de Pod Descartável, Vape, Nic Salt, Essências e Tabacaria no Rio de Janeiro. Compre Ignite, Elfbar, Waka, Zyn com entrega rápida (Barra, Recreio e Zona Sul)!" />
        <link rel="canonical" href="https://vaipershoprio.com.br/" />
        <meta property="og:title" content="Vaiper Shop Rio | Pod Descartável e Tabacaria Delivery RJ" />
        <meta property="og:description" content="O melhor delivery de Pods, Vapes e Tabacaria do Rio. Marcas top: Ignite, Elfbar, Zyn. Entrega rápida via motoboy na Zona Sul e Barra da Tijuca!" />
        <meta property="og:url" content="https://vaipershoprio.com.br/" />
        <meta property="og:image" content="https://vaipershoprio.com.br/images/banner-compartilhamento.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Vaiper Shop Rio | Pod Descartável e Tabacaria Delivery RJ" />
        <meta name="twitter:description" content="O melhor delivery de Pods, Vapes e Tabacaria do Rio. Marcas top: Ignite, Elfbar, Zyn. Entrega a jato!" />
        <meta name="twitter:image" content="https://vaipershoprio.com.br/images/banner-compartilhamento.jpg" />
      </Helmet>
      <h1 className="sr-only">Vaiper Shop Rio: Delivery de Pod Descartável, Vape e Tabacaria no Rio de Janeiro</h1>
      <HeroSection />
      <IgniteHighlight />
      <ProductGrid />
      <LocalSEOSection />
    </>
  );
};

export default Home;
