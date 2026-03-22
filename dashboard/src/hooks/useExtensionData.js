import { useState, useEffect, useCallback } from 'react';
import { fetchOrders, onOrdersUpdated } from '../services/extensionBridge.js';

export const useExtensionData = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const allOrders = await fetchOrders();
      setOrders(allOrders);
    } catch (err) {
      console.error('Failed to load orders:', err);
      setError(err.message || 'Failed to load orders. Make sure you are viewing this page as a Chrome extension.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();

    // Listen for live updates from background script when new orders arrive
    const cleanup = onOrdersUpdated(() => {
      refresh();
    });

    return cleanup;
  }, [refresh]);

  return { orders, loading, error, refresh };
};
