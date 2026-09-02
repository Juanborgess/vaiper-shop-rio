import React from 'react';

const Topbar = () => {
  const message = "⚡ ENTREGAS EXPRESSAS EM ATÉ 1 HORA NO RJ • PRODUTOS 100% ORIGINAIS • PEDIDO MÍNIMO R$ 50 • ATENDIMENTO DAS 08H ÀS 23H ⚡";
  
  return (
    <div className="w-full bg-purple-electric text-white py-1.5 overflow-hidden flex relative z-[100]">
      <div className="animate-marquee whitespace-nowrap flex font-inter font-semibold text-xs tracking-wide">
        {/* Multiplica a string para o scroll infinito funcionar liso */}
        <span className="mx-4">{message}</span>
        <span className="mx-4">{message}</span>
        <span className="mx-4">{message}</span>
        <span className="mx-4">{message}</span>
      </div>
    </div>
  );
};

export default Topbar;
