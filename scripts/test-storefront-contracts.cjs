// Contract tests use synthetic payloads only; never create orders or make payments.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, mocks = {}, globals = {}) {
  const mod = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  vm.runInNewContext(source, { exports: mod.exports, require: name => {
    if (name in mocks) return mocks[name]?.default ? { __esModule: true, ...mocks[name] } : mocks[name];
    if (name === '@/lib/i18n/useStorefrontLocale') return { useStorefrontLocale: () => 'ka' };
    if (name === '@/lib/commerce/orderDelivery') return load('src/lib/commerce/orderDelivery.ts');
    if (name === '@/lib/commerce/paymentSelection') return load('src/lib/commerce/paymentSelection.ts');
    if (/\.(scss|css)$/.test(name)) return { __esModule: true, default: new Proxy({}, { get: (_, name) => name }) };
    throw Error('Unmocked import ' + name);
  }, URL, URLSearchParams, Response, Headers, AbortSignal, console, process: { env: {} }, ...globals });
  return mod.exports;
}
function walk(node) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  return [node, ...walk(node.props?.children)];
}
function content(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node !== 'object') return String(node);
  return Array.isArray(node) ? node.map(content).join(' ') : content(node.props?.children);
}
function component(file, mocks = {}, globals = {}) {
  let state = [], cursor = 0, effects = [];
  const React = { useState(initial) { const index = cursor++; if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
    return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }]; },
    useRef(value) { return React.useState(() => ({ current: value }))[0]; },
    useEffect(fn) { effects.push(fn); }, useMemo: fn => fn(), useCallback: fn => fn,
  };
  const jsx = (type, props) => ({ type, props });
  const mod = load(file, { react: React, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' }, ...mocks }, globals);
  return { render(props) { cursor = 0; effects = []; return mod.default(props); }, renderChild(props) { cursor = 0; effects = []; const wrapper = mod.default(props); return wrapper.props.children.type(wrapper.props.children.props); }, async effects() { effects.forEach(fn => fn()); await new Promise(resolve => setImmediate(resolve)); } };
}
const locale = { useStorefrontLocale: () => 'ka' };
const accounts = [ { bank: 'BOG', accountName: 'Synthetic A', iban: 'GE-TEST-A' }, { bank: 'TBC', accountName: 'Synthetic B', iban: 'GE-TEST-B' } ];
const details = { accounts, paymentReference: 'ORD-TEST-1', amount: 1289, currency: 'GEL', instructions: 'Synthetic instructions' };
(async () => {
  const paths = load('src/lib/storefront/mergedProduct.ts').mergedProductPath;
  assert.equal(paths(301, { code: 'PRODUCT_MERGED', redirectTo: 'new-product' }, 'monitor', 'old'), '/products/monitor/new-product');
  assert.equal(paths(301, { code: 'PRODUCT_MERGED', redirectTo: 'ახალი' }, 'monitor', 'old', 'en'), '/en/products/monitor/' + encodeURIComponent('ახალი'));
  for (const slug of ['old', '', '.', '..', '//evil.test', 'https://evil.test', '../a', 'a/b', 'a\\b', '%2f', 'a?b', 'a#b', ' a']) {
    assert.equal(paths(301, { code: 'PRODUCT_MERGED', redirectTo: slug }, 'monitor', 'old'), null, slug);
  }
  assert.equal(paths(404, { code: 'PRODUCT_MERGED', redirectTo: 'new' }, 'monitor', 'old'), null);
  const mergedResponse = { code: 'PRODUCT_MERGED', redirectTo: 'new' };
  const productMocks = { react: { cache: fn => fn }, './upstream': { UPSTREAM_API_URL: 'http://synthetic.test' } };
  for (const status of [200, 301, 404, 503]) {
    const api = load('src/lib/api/productPage.ts', productMocks, { fetch: async () => Response.json(status === 301 ? mergedResponse : { name: 'Synthetic' }, { status }) });
    const result = await api.getProductPageData('old', 'en');
    assert.equal(result.status, status);
    if (status === 301) assert.equal(result.data.redirectTo, 'new');
    if (status >= 400) assert.equal(result.data, null);
  }
  const route = load('src/app/api/storefront/products/[...segments]/route.ts', {
    'next/server': {}, '@/lib/api/upstream': { UPSTREAM_API_URL: 'http://synthetic.test', upstreamHeaders: () => ({}) },
  }, { fetch: async () => Response.json(mergedResponse, { status: 301 }) });
  const proxied = await route.GET({ nextUrl: new URL('http://local.test/api/storefront/products/old') }, { params: Promise.resolve({ segments: ['old'] }) });
  assert.equal(proxied.status, 301); assert.equal(proxied.headers.get('location'), null);
  assert.equal((await proxied.json()).redirectTo, 'new');

  let payload;
  const checkout = load('src/lib/api/checkout.ts', { './client': { apiRequest: async (_, options) => { payload = JSON.parse(options.body); return { orderId: 1, paymentMethod: 3 }; } }, '@/lib/auth/tokens': { getStoredAuthTokens: () => null } });
  const submitted = await checkout.submitCheckout({ paymentMethod: 'bankTransfer', selectedBank: 'tbc' });
  assert.equal(payload.paymentMethod, 3); assert.equal(payload.selectedBank, 'BOG'); assert.equal(submitted.paymentMethod, 'bankTransfer');
  const copied = [];
  const invoiceDownloads = [];
  const panel = component('src/components/checkout/BankTransferInstructions.tsx', {
    '@/lib/i18n/useStorefrontLocale': locale,
    '@/lib/api/orders': { downloadBankTransferInvoice: async (...args) => { invoiceDownloads.push(args); }, BankTransferInvoiceError: class extends Error {} },
    './BankTransferReceipt': { default: 'bank-transfer-receipt' },
  }, { navigator: { clipboard: { writeText: async value => copied.push(value) } }, sessionStorage: { getItem: () => null } });
  let tree = panel.render({ details, orderNumber: 'ORD-TEST-1', amount: 1, currency: 'GEL', email: 'guest@example.test' });
  assert(content(tree).includes('Synthetic A')); assert(content(tree).includes('Synthetic B'));
  for (const button of walk(tree).filter(node => node.type === 'button')) await button.props.onClick();
  assert.deepEqual(copied, ['1289.00 GEL', 'ORD-TEST-1', 'GE-TEST-A', 'GE-TEST-B']);
  assert.deepEqual(invoiceDownloads, [['ORD-TEST-1', 'guest@example.test']], 'invoice download uses the order number and guest email');
  tree = panel.render({ details: null, orderNumber: 'ORD-TEST-1', amount: 1289, currency: 'GEL' });
  assert(content(tree).includes('ORD-TEST-1')); assert(!content(tree).includes('IBAN')); assert(!content(tree).includes('Synthetic A'));
  const complete = component('src/components/checkout/Step5Complete.tsx', {
    'next/link': { default: 'link' }, './BankTransferInstructions': { default: 'transferDetails' },
    '@/contexts/CommerceContext': { useCommerce: () => ({ cart: { items: [] } }) },
    '@/lib/storefront/products': { normalizeMediaUrl: value => value }, '../shared/MessengerContactLink': { default: 'messenger' },
  });
  const confirmed = { orderNumber: 'ORD-TEST-1', totalAmount: 1289, paymentMethod: 'bankTransfer', bankTransferDetails: details };
  assert(walk(complete.render({ result: confirmed, items: [] })).some(node => node.type === 'transferDetails'));
  assert(!walk(complete.render({ result: confirmed, items: [], paymentState: 'success' })).some(node => node.type === 'transferDetails'), 'paid state removes stale transfer instructions');

  const paymentMocks = { '@/lib/i18n/useStorefrontLocale': locale, './components/TermsModal': { default: 'modal' }, '@/lib/api/checkout': { getPaymentOptions: async () => ({ bankTransfer: { enabled: false, accounts: [] } }) } };
  let payment = component('src/components/checkout/Step4Payment.tsx', paymentMocks);
  payment.render({}); await payment.effects(); tree = payment.render({});
  assert(!walk(tree).some(node => node.type === 'p' && content(node) === 'გადარიცხვა'));
  paymentMocks['@/lib/api/checkout'].getPaymentOptions = async () => ({ bankTransfer: { enabled: true, accounts: [accounts[0]] } });
  payment = component('src/components/checkout/Step4Payment.tsx', paymentMocks);
  payment.render({}); await payment.effects(); tree = payment.render({});
  assert(walk(tree).some(node => node.type === 'p' && content(node) === 'გადარიცხვა'));
  assert(!walk(payment.render({ transferUnavailable: true })).some(node => node.type === 'p' && content(node) === 'გადარიცხვა'));
  const transferSelection = component('src/components/checkout/Step4Payment.tsx', paymentMocks);
  transferSelection.render({ contactEmail: 'contact-qa@example.invalid' }); await transferSelection.effects();
  tree = transferSelection.render({ contactEmail: 'contact-qa@example.invalid' });
  const transferOption = walk(tree).find(node => node.props?.onClick && node.props?.className?.includes('methodCard') && content(node).trim() === 'გადარიცხვა');
  transferOption.props.onClick();
  tree = transferSelection.render({ contactEmail: 'contact-qa@example.invalid' });
  assert.equal(walk(tree).find(node => node.type === 'input' && node.props.type === 'email').props.value, 'contact-qa@example.invalid', 'transfer email starts with contact email');


  for (const bankTransfer of [details, null]) {
    let statusCalls = 0;
    const result = component('src/app/(pages)/payment/result/page.tsx', {
      'next/link': { default: 'link' },
      'next/navigation': { useSearchParams: () => new URLSearchParams('orderNumber=ORD-TEST-1') },
      '@/components/checkout/BankTransferInstructions': { default: 'transferDetails' },
      '@/components/checkout/Step5Complete': { default: 'complete' },
      '@/contexts/CommerceContext': { useCommerce: () => ({ clearCart: async () => { throw Error('awaiting transfer is not paid'); } }) },
      '@/lib/api/orders': { getOrderPaymentStatus: async () => { statusCalls++; return { state: 'awaitingBankTransfer', orderNumber: 'ORD-TEST-1', totalAmount: 1289, currency: 'GEL', bankTransfer }; } },
      '@/components/shared/MessengerContactLink': { default: 'messenger' },
    }, { sessionStorage: { getItem: () => null }, window: { setTimeout() { throw Error('must not poll awaiting transfer'); } } });
    result.renderChild({}); await result.effects(); tree = result.renderChild({});
    assert.equal(statusCalls, 1, 'one status lookup with no polling');
    const block = walk(tree).find(node => node.type === 'transferDetails');
    assert(block, 'reload without stored checkout summary still displays authoritative details');
    assert.equal(block.props.details, bankTransfer);
  }

  const apiCalls = [];
  const bannerApi = { getStorefrontHome: async () => ({ heroBanners: [{ id: 11 }], promotionBanners: [] }), getStorefrontBanners: async type => { apiCalls.push(type); return type === 'hero' ? [{ id: 12 }] : [{ id: 13 }]; } };
  const hero = component('src/components/hero/HeroSlider.tsx', { '@/lib/api/storefront': bannerApi, '../slider/Slider': { default: 'hero' }, '../discountSlider/DiscountSlider': { default: 'promo' } });
  hero.render({}); await hero.effects(); tree = hero.render({});
  assert.equal(walk(tree).find(node => node.type === 'hero').props.banners[0].id, 11);
  assert.equal(walk(tree).find(node => node.type === 'promo').props.banners[0].id, 13);
  assert.deepEqual(apiCalls, ['promotional']);
  const media = load('src/lib/media/img.ts');
  const banner = { id: 13, title: ' ', subtitle: '', ctaLabel: null, imageUrl: '/uploads/desktop.webp', mobileImageUrl: '/uploads/mobile.webp', linkUrl: '/discounts' };
  const slider = component('src/components/discountSlider/DiscountSlider.tsx', { '@/lib/api/storefront': bannerApi, '@/lib/media/img': media, '@/lib/storefront/products': { normalizeMediaUrl: value => value } }, { window: { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) } });
  tree = slider.render({ banners: [banner] });
  assert(tree.props.style.backgroundImage.includes('desktop.webp?w=800'));
  assert.equal(walk(tree).filter(node => node.type === 'h3' || node.type === 'strong' || node.type === 'span').length, 0);
  assert.equal(walk(tree).filter(node => node.type === 'a').length, 1);
  await slider.effects(); tree = slider.render({ banners: [banner] });
  assert(tree.props.style.backgroundImage.includes('mobile.webp?w=1200'), 'tablet and mobile use landscape image');
  tree = slider.render({ banners: [{ ...banner, linkUrl: '' }] });
  assert.equal(walk(tree).filter(node => node.type === 'a').length, 0);
  console.log('PASS: merged 301 transport, safe permanent targets and locale; 200/404/503; transfer payload and config; multi-account copy and null details; explicit promotional fallback; text-free linked slides and responsive images.');
})().catch(error => { console.error(error); process.exitCode = 1; });
