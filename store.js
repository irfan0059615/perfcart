import { configureStore } from '@reduxjs/toolkit';
import cartReducer, { saveCart } from './cartSlice.js';
import authReducer, { saveSession } from './authSlice.js';

export const store = configureStore({
  reducer: { cart: cartReducer, auth: authReducer },
});

// Save the cart and the synthetic session to localStorage whenever they change.
store.subscribe(() => {
  const state = store.getState();
  saveCart(state.cart.items);
  saveSession(state.auth.session);
});
