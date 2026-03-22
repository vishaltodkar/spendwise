import { getAllOrders } from './localDB.js';

export async function exportBackup() {
  const orders = await getAllOrders();
  const backup = {
    version: '3.0',
    exportedAt: new Date().toISOString(),
    orderCount: orders.length,
    orders
  };
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `food-tracker-backup-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return orders.length;
}

export async function importBackup(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target.result);

        // Validate backup structure
        if (!data.orders || !Array.isArray(data.orders)) {
          reject(new Error('Invalid backup file: missing orders array'));
          return;
        }

        // Import orders via IndexedDB (dedup handled by unique index)
        const dbName = 'FoodExpenseTrackerDB';
        const request = indexedDB.open(dbName, 1);

        request.onerror = () => reject(new Error('Failed to open database'));

        request.onsuccess = (event) => {
          const db = event.target.result;
          const tx = db.transaction('orders', 'readwrite');
          const store = tx.objectStore('orders');
          let added = 0;
          let skipped = 0;

          data.orders.forEach(order => {
            const req = store.add(order);
            req.onsuccess = () => added++;
            req.onerror = (e) => {
              if (e.target.error?.name === 'ConstraintError') {
                skipped++;
                e.preventDefault();
              }
            };
          });

          tx.oncomplete = () => {
            db.close();
            resolve({ added, skipped, total: data.orders.length });
          };
          tx.onerror = () => reject(new Error('Import transaction failed'));
        };
      } catch (err) {
        reject(new Error('Invalid JSON file: ' + err.message));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}
