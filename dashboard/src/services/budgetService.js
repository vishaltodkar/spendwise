// Budget data stored in chrome.storage.local (small config, not order data)
// Format: { budgets: { "2026-03": 5000, "2026-04": 6000 }, defaultBudget: 5000 }

const isExtension = typeof chrome !== 'undefined' && chrome.storage?.local;

async function getStorage() {
  if (!isExtension) {
    const raw = localStorage.getItem('budgetData');
    return raw ? JSON.parse(raw) : {};
  }
  return new Promise(resolve => chrome.storage.local.get(['budgetData'], r => resolve(r.budgetData || {})));
}

async function setStorage(data) {
  if (!isExtension) {
    localStorage.setItem('budgetData', JSON.stringify(data));
    return;
  }
  return new Promise(resolve => chrome.storage.local.set({ budgetData: data }, resolve));
}

export async function getDefaultBudget() {
  const data = await getStorage();
  return data.defaultBudget || 0;
}

export async function setDefaultBudget(amount) {
  const data = await getStorage();
  data.defaultBudget = amount;
  await setStorage(data);
}

export async function getMonthlyBudget(yearMonth) {
  const data = await getStorage();
  return data.budgets?.[yearMonth] ?? data.defaultBudget ?? 0;
}

export async function setMonthlyBudget(yearMonth, amount) {
  const data = await getStorage();
  if (!data.budgets) data.budgets = {};
  data.budgets[yearMonth] = amount;
  await setStorage(data);
}

export function getCurrentYearMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getBudgetProgress(spent, budget) {
  if (!budget || budget <= 0) return { percentage: 0, status: 'none' };
  const percentage = Math.round((spent / budget) * 100);
  let status = 'safe';       // green
  if (percentage >= 100) status = 'over';     // red
  else if (percentage >= 75) status = 'warning'; // yellow
  return { percentage, status };
}
