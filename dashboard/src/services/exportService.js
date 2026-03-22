function escapeCSV(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const exportToCSV = (orders) => {
  const header = "Platform,Restaurant,Total,Item Total,Delivery Fee,Tax,Discount,Platform Fee,Currency,Date,Status,Payment Method,Items";
  const rows = orders.map((order) => {
    const items = (order.items || []).map(i => i.name).join('; ');
    return [
      escapeCSV(order.platform),
      escapeCSV(order.restaurant || order.restaurant_name),
      order.total || 0,
      order.itemTotal || '',
      order.deliveryFee || '',
      order.tax || '',
      order.discount || '',
      order.platformFee || '',
      order.currency || 'INR',
      order.date || order.order_time || '',
      escapeCSV(order.status || ''),
      escapeCSV(order.paymentMethod || ''),
      escapeCSV(items)
    ].join(",");
  });
  return [header, ...rows].join("\n");
};

export const exportToJSON = (orders) => {
  return JSON.stringify(orders, null, 2);
};

export const exportAndDownloadCSV = (orders) => {
  const csv = exportToCSV(orders);
  downloadFile(csv, `spendwise-export-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv;charset=utf-8;');
};

export const exportAndDownloadJSON = (orders) => {
  const json = exportToJSON(orders);
  downloadFile(json, `spendwise-export-${new Date().toISOString().split('T')[0]}.json`, 'application/json;charset=utf-8;');
};

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
