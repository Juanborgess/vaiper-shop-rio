const Footer = () => {
  return (
    <footer className="bg-[var(--store-surface)] border-t border-[var(--store-border)] py-12 px-4 md:px-8 mt-12 transition-colors duration-200">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row gap-8">
        <div className="footer-info flex-1 space-y-3 text-[var(--store-text-secondary)] text-sm">
          <h3 className="text-[var(--store-text)] font-display font-bold text-xl uppercase tracking-wider mb-4">Vaiper Shop Rio</h3>
          <p><strong className="text-[var(--store-text)]">Unidade Zona Sul (Leblon):</strong> Av. General San Martin, 1062 - Leblon, Rio de Janeiro - RJ, CEP: 22441-014</p>
          <p><strong className="text-[var(--store-text)]">Unidade Barra da Tijuca:</strong> Av. Armando Lombardi - Barra da Tijuca, Rio de Janeiro - RJ</p>
          <p><strong className="text-[var(--store-text)]">WhatsApp / Pedidos:</strong> (21) 96708-5812</p>
          <p><strong className="text-[var(--store-text)]">Horário de Funcionamento:</strong> Segunda a Domingo, das 11:00 às 23:00</p>
          <p><strong className="text-[var(--store-text)]">Raio de Entrega Rápida:</strong> Leblon, Ipanema, Copacabana, Gávea, Jardim Botânico, Barra da Tijuca, Recreio dos Bandeirantes e Jacarepaguá.</p>
          <div className="pt-2 flex flex-wrap gap-3">
            <a
              href="https://share.google/gjmeRG8f1OIGYOBAX"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold uppercase tracking-wider text-[var(--store-accent)] hover:underline"
            >
              ⭐ Avaliar Unidade Zona Sul no Google
            </a>
            <a
              href="https://share.google/AtQgGxRt2ijIW0Wns"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold uppercase tracking-wider text-[var(--store-purple)] hover:underline"
            >
              ⭐ Avaliar Unidade Barra da Tijuca no Google
            </a>
          </div>
        </div>
        <div className="flex-1 w-full min-h-[260px] rounded-xl overflow-hidden border border-[var(--store-border)]">
          <iframe
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3673.1360064371946!2d-43.22606628830172!3d-22.982054979116823!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x9bd5064c1bd45f%3A0x6b88880d603a1fc!2sAv.%20Gen.%20San%20Martin%2C%201062%20-%20Leblon%2C%20Rio%20de%20Janeiro%20-%20RJ%2C%2022441-014!5e0!3m2!1spt-BR!2sbr!4v1714400000000!5m2!1spt-BR!2sbr"
            width="100%"
            height="100%"
            className="w-full h-full min-h-[260px]"
            style={{ border: 0 }}
            allowFullScreen=""
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            title="Google Maps Leblon"
          ></iframe>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
