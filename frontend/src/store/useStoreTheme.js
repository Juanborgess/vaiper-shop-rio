import { create } from 'zustand';

const STORAGE_KEY = 'vaiper_store_theme';

const getInitialTheme = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access errors (private browsing)
  }
  return 'light';
};

const useStoreTheme = create((set) => ({
  theme: getInitialTheme(),
  setTheme: (nextTheme) => {
    const normalized = nextTheme === 'dark' ? 'dark' : 'light';
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage write errors
    }
    set({ theme: normalized });
  },
  toggleTheme: () =>
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage write errors
      }
      return { theme: next };
    }),
}));

export default useStoreTheme;
