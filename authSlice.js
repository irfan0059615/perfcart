import { createSlice } from '@reduxjs/toolkit';
import { getToken, clearToken } from '../services/api.js';

// Session shape: { userId, name, email, token, expiresAt }
const STORAGE_KEY = 'perfCartSession';
const SESSION_HOURS = 2;

export function createSession(user, token) {
  return {
    userId: user.userId,
    name: user.name,
    email: user.email,
    token: token || 'prototype-demo-token',
    expiresAt: new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000).toISOString(),
  };
}

// Restore the saved session after a refresh (ignored if it has expired).
export function loadSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.userId && Date.parse(saved.expiresAt) > Date.now()) return saved;
  } catch {
    // ignore unreadable data
  }
  return null;
}

export function saveSession(session) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable: the session lasts for this visit only
  }
}

const authSlice = createSlice({
  name: 'auth',
  initialState: { session: loadSession() },
  reducers: {
    setSession(state, action) {
      state.session = action.payload;
    },
    logout(state) {
      state.session = null;
      clearToken();
    },
  },
});

export const { setSession, logout } = authSlice.actions;

export const selectSession = (state) => state.auth.session;
export const selectIsLoggedIn = (state) => state.auth.session !== null;

export default authSlice.reducer;
