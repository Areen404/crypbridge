import { AppError } from '../errors';
export function publicProduct(p: any) { const { content, ...product } = p; return product; }
export function findProducts(catalog: any[], text: string) {
  const terms = text.toLowerCase();
  const priceText = text.match(/(?<![\d.])(-?\d+(?:\.\d+)?)\s*USDC\b/i)?.[1];
  let budget: string | undefined;
  if (priceText !== undefined) {
    if (!/^(0|[1-9]\d*)(?:\.\d{1,6})?$/.test(priceText)) throw new AppError(400, 'INVALID_BUDGET', 'Use a nonnegative USDC amount with at most six decimals');
    const [whole,fraction=''] = priceText.split('.');
    budget = (BigInt(whole)*1000000n + BigInt(fraction.padEnd(6,'0'))).toString();
  }
  const category = /\bcourses?\b/.test(terms) ? 'courses' : /\bdesign\b|\bassets?\b/.test(terms) ? 'design' : /\btemplates?\b|\bspreadsheets?\b/.test(terms) ? 'templates' : /\bapi\b/.test(terms) ? 'api' : undefined;
  const stop = new Set('show me products product items item browse all find a an the i want buy purchase under below less than up to for about on with in some usdc cheapest cheap available please alternatives compare another course courses design assets asset templates template spreadsheet'.split(' '));
  const tokens = (terms.match(/[a-z]+/g) || []).filter(t => !stop.has(t));
  let matched = catalog.filter(p => p.available && p.catalogVisible && (!category || p.category === category));
  const exact = matched.filter(p => terms.includes(p.name.toLowerCase()));
  if (exact.length) matched = exact;
  else if (tokens.length) matched = matched.filter(p => tokens.every(t => `${p.name} ${p.category} ${(p.keywords || []).join(' ')}`.toLowerCase().includes(t)));
  if (budget !== undefined) matched = matched.filter(p => /\bunder\b|\bbelow\b|less than/.test(terms) ? BigInt(p.amount) < BigInt(budget!) : BigInt(p.amount) <= BigInt(budget!));
  matched.sort((a,b) => BigInt(a.amount) === BigInt(b.amount) ? a.name.localeCompare(b.name) : BigInt(a.amount) < BigInt(b.amount) ? -1 : 1);
  if (/\bcheapest\b/.test(terms)) matched = matched.slice(0,6);
  return { products: matched.map(publicProduct), budget, category: category || null };
}

export function productsForEnvironment(products: any[], wallets: { role: string; address: string }[]) {
  return products.map(p => ({ ...p, recipient: wallets.find(w => w.role === p.merchantRole)?.address || p.recipient }));
}
