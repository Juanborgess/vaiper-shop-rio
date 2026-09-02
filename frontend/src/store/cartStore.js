import { create } from 'zustand';

const useCartStore = create((set, get) => ({
  items: [],
  isOpen: false,
  
  toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),
  openCart: () => set({ isOpen: true }),
  closeCart: () => set({ isOpen: false }),
  
  addItem: (product, variation, quantity = 1) => set((state) => {
    const existingItemIndex = state.items.findIndex(
      item => item.id === product.id && item.variation === variation
    );

    if (existingItemIndex >= 0) {
      // Atualiza a quantidade do item existente
      const updatedItems = [...state.items];
      updatedItems[existingItemIndex].quantity += quantity;
      return { items: updatedItems, isOpen: true }; // Sempre abre ao adicionar
    } else {
      // Adiciona um novo item
      return { items: [...state.items, { ...product, variation, quantity }], isOpen: true }; // Sempre abre ao adicionar
    }
  }),
  
  removeItem: (productId, variation) => set((state) => ({
    items: state.items.filter(item => !(item.id === productId && item.variation === variation))
  })),
  
  updateQuantity: (productId, variation, change) => set((state) => {
    return {
      items: state.items.map(item => {
        if (item.id === productId && item.variation === variation) {
          const newQuantity = Math.max(1, item.quantity + change);
          return { ...item, quantity: newQuantity };
        }
        return item;
      })
    };
  }),

  clearCart: () => set({ items: [] }),

  // Helpers derivados (computados)
  getTotalItems: () => get().items.reduce((total, item) => total + item.quantity, 0),
  getSubtotal: () => get().items.reduce((total, item) => total + (item.valor * item.quantity), 0),
}));

export default useCartStore;
