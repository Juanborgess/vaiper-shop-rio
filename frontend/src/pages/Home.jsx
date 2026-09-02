import React from 'react';
import HeroSection from '../components/HeroSection';
import IgniteHighlight from '../components/IgniteHighlight';
import FeaturedCarousel from '../components/FeaturedCarousel';
import ProductGrid from '../components/ProductGrid';

const Home = () => {
  return (
    <>
      <HeroSection />
      <IgniteHighlight />
      <FeaturedCarousel />
      <ProductGrid />
    </>
  );
};

export default Home;
