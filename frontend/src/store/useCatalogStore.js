import { create } from 'zustand';
import api from '../services/api';

const CACHE_TTL_MS = 60 * 1000;

let inFlightConfig = null;
let inFlightFretes = null;
let inFlightCatalog = null;
let inFlightHeroPromos = null;
let inFlightHighlight = null;

const mapProduct = (p) => ({
  ...p,
  valor: p.valor_promocional ? Number(p.valor_promocional) : Number(p.valor),
  valorOriginal: Number(p.valor),
  imagem: p.imagem_url,
  desconto: p.badge,
  badge: p.badge,
});

const useCatalogStore = create((set, get) => ({
  config: null,
  configFetchedAt: 0,

  fretes: [],
  fretesFetchedAt: 0,

  products: [],
  categories: [],
  rules: [],
  catalogFetchedAt: 0,
  catalogLoading: true,

  heroPromos: [],
  heroFetchedAt: 0,

  highlightData: null,
  highlightFetchedAt: 0,
  highlightLoading: true,

  fetchConfig: async (force = false) => {
    const { config, configFetchedAt } = get();
    if (!force && config && Date.now() - configFetchedAt < CACHE_TTL_MS) {
      return config;
    }
    if (inFlightConfig) return inFlightConfig;

    inFlightConfig = api
      .get('/config')
      .then(({ data }) => {
        if (data) {
          set({ config: data, configFetchedAt: Date.now() });
        }
        return data;
      })
      .catch(() => get().config)
      .finally(() => {
        inFlightConfig = null;
      });
    return inFlightConfig;
  },

  fetchFretes: async (force = false) => {
    const { fretes, fretesFetchedAt } = get();
    if (!force && fretes.length > 0 && Date.now() - fretesFetchedAt < CACHE_TTL_MS) {
      return fretes;
    }
    if (inFlightFretes) return inFlightFretes;

    inFlightFretes = api
      .get('/fretes')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : [];
        set({ fretes: list, fretesFetchedAt: Date.now() });
        return list;
      })
      .catch(() => get().fretes)
      .finally(() => {
        inFlightFretes = null;
      });
    return inFlightFretes;
  },

  fetchCatalog: async (force = false) => {
    const { products, catalogFetchedAt } = get();
    const isFresh = products.length > 0 && Date.now() - catalogFetchedAt < CACHE_TTL_MS;
    if (!force && isFresh) {
      return products;
    }
    if (inFlightCatalog) return inFlightCatalog;

    if (products.length === 0) {
      set({ catalogLoading: true });
    }

    inFlightCatalog = Promise.all([
      api.get('/products'),
      api.get('/categories').catch(() => ({ data: [] })),
      api.get('/promos/rules-active').catch(() => ({ data: [] })),
    ])
      .then(([prodRes, catRes, rulesRes]) => {
        const mapped = Array.isArray(prodRes.data) ? prodRes.data.map(mapProduct) : [];
        set({
          products: mapped,
          categories: Array.isArray(catRes.data) ? catRes.data : [],
          rules: Array.isArray(rulesRes.data) ? rulesRes.data : [],
          catalogFetchedAt: Date.now(),
          catalogLoading: false,
        });
        return mapped;
      })
      .catch((err) => {
        console.error('Erro ao carregar catálogo:', err);
        set({ catalogLoading: false });
        return get().products;
      })
      .finally(() => {
        inFlightCatalog = null;
      });
    return inFlightCatalog;
  },

  fetchHeroPromos: async () => {
    const { heroPromos, heroFetchedAt } = get();
    if (heroFetchedAt > 0 && Date.now() - heroFetchedAt < CACHE_TTL_MS) {
      return heroPromos;
    }
    if (inFlightHeroPromos) return inFlightHeroPromos;

    inFlightHeroPromos = api
      .get('/promos?secao=hero')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : [];
        set({ heroPromos: list, heroFetchedAt: Date.now() });
        return list;
      })
      .catch(() => get().heroPromos)
      .finally(() => {
        inFlightHeroPromos = null;
      });
    return inFlightHeroPromos;
  },

  fetchHighlight: async () => {
    const { highlightData, highlightFetchedAt } = get();
    if (highlightFetchedAt > 0 && Date.now() - highlightFetchedAt < CACHE_TTL_MS) {
      return highlightData;
    }
    if (inFlightHighlight) return inFlightHighlight;

    inFlightHighlight = api
      .get('/promos/highlight')
      .then(({ data }) => {
        set({
          highlightData: data || null,
          highlightFetchedAt: Date.now(),
          highlightLoading: false,
        });
        return data;
      })
      .catch(() => {
        set({ highlightLoading: false });
        return get().highlightData;
      })
      .finally(() => {
        inFlightHighlight = null;
      });
    return inFlightHighlight;
  },
}));

export default useCatalogStore;
