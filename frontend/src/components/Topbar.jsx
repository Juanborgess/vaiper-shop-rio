import { useEffect } from 'react';
import useCatalogStore from '../store/useCatalogStore';

const Topbar = () => {
  const config = useCatalogStore((state) => state.config);
  const fetchConfig = useCatalogStore((state) => state.fetchConfig);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  const buildMessage = () => {
    if (!config) {
      return '- ENTREGAS EXPRESSAS EM ATÉ 1 HORA NO RJ - PRODUTOS 100% ORIGINAIS -';
    }
    const parts = ['- ENTREGAS EXPRESSAS EM ATÉ 1 HORA NO RJ', 'PRODUTOS 100% ORIGINAIS'];
    if (Number(config.pedido_minimo) > 0) {
      parts.push(`PEDIDO MÍNIMO R$ ${Number(config.pedido_minimo).toFixed(0)}`);
    } else {
      parts.push('SEM PEDIDO MÍNIMO');
    }
    if (config.horario_abertura && config.horario_fechamento) {
      const abre = String(config.horario_abertura).slice(0, 2);
      const fecha = String(config.horario_fechamento).slice(0, 2);
      parts.push(`ATENDIMENTO DAS ${abre}H ÀS ${fecha}H`);
    }
    if (config.banner_primeira_compra_ativo && config.texto_banner) {
      parts.push(config.texto_banner.toUpperCase());
    }
    return `${parts.join(' - ')} -`;
  };

  const message = buildMessage();

  return (
    <div className="w-full bg-purple-electric text-white py-1.5 overflow-hidden flex relative z-[100]">
      <div className="animate-marquee whitespace-nowrap flex font-inter font-semibold text-xs tracking-wide will-change-transform">
        <span className="mx-4">{message}</span>
        <span className="mx-4">{message}</span>
        <span className="mx-4">{message}</span>
        <span className="mx-4">{message}</span>
      </div>
    </div>
  );
};

export default Topbar;
