import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Megaphone, Image as ImageIcon, Layers, Zap, Wallet, Users, Star } from 'lucide-react';
import api from '../../services/api';
import BannersTab from '../../components/admin/marketing/BannersTab';
import CombosTab from '../../components/admin/marketing/CombosTab';
import RulesTab from '../../components/admin/marketing/RulesTab';
import CashbackTab from '../../components/admin/marketing/CashbackTab';
import CrmTab from '../../components/admin/marketing/CrmTab';
import GoogleReviewsTab from '../../components/admin/marketing/GoogleReviewsTab';

const TABS = [
  { id: 'banners', label: 'Banners & Destaques', icon: ImageIcon },
  { id: 'combos', label: 'Combos Rápidos', icon: Layers },
  { id: 'regras', label: 'Regras & Relâmpago', icon: Zap },
  { id: 'cashback', label: 'Cashback', icon: Wallet },
  { id: 'crm', label: 'CRM & Recuperação', icon: Users },
  { id: 'reviews', label: 'Avaliações Google', icon: Star },
];

const Promos = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab = TABS.some((t) => t.id === tabParam) ? tabParam : 'banners';

  const [promocoes, setPromocoes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchSharedData = useCallback(async () => {
    try {
      const [promosRes, prodsRes, catsRes] = await Promise.all([
        api.get('/admin/promos'),
        api.get('/admin/products'),
        api.get('/categories'),
      ]);
      if (Array.isArray(promosRes.data)) setPromocoes(promosRes.data);
      if (Array.isArray(prodsRes.data)) {
        setProdutos(
          prodsRes.data
            .filter((p) => p.ativo)
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }))
        );
      }
      if (Array.isArray(catsRes.data)) setCategories(catsRes.data);
    } catch (error) {
      console.error('Erro ao carregar central de marketing:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSharedData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchSharedData]);

  const handleTabChange = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold font-display uppercase tracking-wider flex items-center gap-3 text-white">
          <Megaphone className="text-cyan-neon shrink-0" /> Marketing & Promoções
        </h2>
        <p className="text-neutral-400 text-sm">
          Gerencie banners, kits combos, regras automáticas, frete grátis, cashback e recuperação de clientes pelo WhatsApp.
        </p>
      </div>

      {/* Abas Responsivas */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all border shrink-0 ${
                isActive
                  ? 'bg-cyan-neon text-eerie-black border-cyan-neon shadow-[0_0_20px_rgba(0,229,255,0.2)]'
                  : 'bg-eerie-black text-zinc-400 border-white/10 hover:text-white hover:border-white/25'
              }`}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'banners' && (
        <BannersTab
          promocoes={promocoes}
          produtos={produtos}
          loading={loading}
          onRefresh={fetchSharedData}
        />
      )}
      {activeTab === 'combos' && (
        <CombosTab produtos={produtos} categories={categories} />
      )}
      {activeTab === 'regras' && (
        <RulesTab produtos={produtos} categories={categories} />
      )}
      {activeTab === 'cashback' && <CashbackTab />}
      {activeTab === 'crm' && <CrmTab />}
      {activeTab === 'reviews' && <GoogleReviewsTab />}
    </div>
  );
};

export default Promos;
