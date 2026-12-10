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
    if (name === '@/lib/storefront/discount') return load('src/lib/storefront/discount.ts');
    if (name === '@/lib/contactHours') return load('src/lib/contactHours.ts');
    if (name === '@/lib/i18n/useStorefrontLocale') return { useStorefrontLocale: () => 'ka' };
    if (name === '@/lib/commerce/orderDelivery') return load('src/lib/commerce/orderDelivery.ts');
    if (name === '@/lib/commerce/paymentSelection') return load('src/lib/commerce/paymentSelection.ts');
    if (name === '@/lib/storefront/deliveryTexts') return load('src/lib/storefront/deliveryTexts.ts');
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
function titles(node) {
  if (node === null || node === undefined || typeof node !== 'object') return '';
  if (Array.isArray(node)) return node.map(titles).join(' ');
  const own = [node.props?.title, node.props?.['aria-label']].filter(value => typeof value === 'string').join(' ');
  return `${own} ${titles(node.props?.children)}`;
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
const selection = load('src/lib/commerce/paymentSelection.ts');
const discounts = load('src/lib/storefront/discount.ts');
const delivery = load('src/lib/commerce/orderDelivery.ts');
(async () => {
  for (const invalid of [null, undefined, 0, -1, NaN, Infinity]) assert.equal(discounts.discountLabel(invalid), '');
  assert.equal(discounts.discountLabel(22), '-22%');
  const cardMocks = {
    'next/image': { default: 'image' }, 'react-dom': { createPortal: node => node },
    '@/contexts/CompareContext': { useCompare: () => ({ compareIds: new Set(), toggleCompare() {}, maxItems: 4 }) },
    '@/contexts/ToastContext': { useToast: () => ({ showToast() {} }) },
    '@/lib/commerce/guestStore': { cacheProductInfo() {} }, '@/lib/ui/flyToCart': { flyToTarget() {} },
    '@/lib/media/img': { img: x => x }, '@/lib/i18n/useStorefrontLocale': locale,
  };
  for (const layout of ['grid', 'list']) for (const percent of [22, null, 0, -1, NaN]) {
    const card = component('src/components/discount/DiscountCard.tsx', cardMocks);
    const tree = card.render({ id: '1', title: 'Synthetic', image: '/x.svg', oldPrice: 100, newPrice: 50, discount: 50, promotionLabel: 'Promo', discountPercent: percent, layout });
    // The badge shows only "%"; the exact backend value is kept in its title / aria-label.
    if (percent === 22) { assert(content(tree).includes('%')); assert(titles(tree).includes('-22%')); assert(!titles(tree).includes('50%')); assert(!content(tree).includes('50%')); }
    else { assert(!content(tree).includes('%')); assert(!content(tree).includes('Promo')); }
  }
  for (const hint of selection.PRODUCT_PAYMENT_OPTIONS) {
    assert.deepEqual(JSON.parse(JSON.stringify(selection.parsePaymentHint(new URLSearchParams({method:hint.method, bank:hint.bank})))), {method:hint.method,bank:hint.bank});
  }
  assert.equal(selection.parsePaymentHint(new URLSearchParams('method=splitPayment&bank=credo')), null);
  assert.equal(selection.parsePaymentHint(new URLSearchParams('method=external&bank=evil')), null);
  const paymentMocks = { '@/lib/api/checkout': { getPaymentOptions: async () => ({bankTransfer:{enabled:false}}) }, './components/TermsModal': {default:'terms'}, '@/lib/i18n/useStorefrontLocale': locale };
  for(const hint of [null, ...selection.PRODUCT_PAYMENT_OPTIONS]) {
    let submitted;
    const payment=component('src/components/checkout/Step4Payment.tsx', paymentMocks);
    const props={orderTotal:200,initialSelection:hint,onNext:value=>submitted=value};
    payment.render(props);await payment.effects();let tree=payment.render(props);
    const body=content(tree);assert(!body.includes('და-ყა-ვი'));assert(!body.includes('Google Pay'));assert(!body.includes('Apple Pay'));
    if(!hint || hint.method==='card') assert.equal(walk(tree).filter(n=>n.props?.className?.includes('bankWrapper')).length,2);
    walk(tree).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}});
    tree=payment.render(props);const submit=walk(tree).find(n=>n.type==='button'&&content(n)==='შეკვეთის გაფორმება');assert.equal(submit.props.disabled,false);submit.props.onClick();
    assert.equal(submitted.method,hint?.method??'card');assert.equal(submitted.bank,hint?.method==='card'&&hint.bank==='bog'?'bog':hint?.method==='card'||!hint?'flitt':hint.bank);
  }
  // Low split-payment amount cannot retain an invalid preselection.
  const low=component('src/components/checkout/Step4Payment.tsx',paymentMocks);low.render({orderTotal:20,initialSelection:{method:'splitPayment',bank:'bog'}});await low.effects();assert(content(low.render({orderTotal:20})).includes('საბანკო ბარათები'));
  assert(delivery.isPickupOrder({isPickup:true}));assert(!delivery.isPickupOrder({isPickup:false,shippingLine1:'ithome.ge — მაღაზიიდან გაყვანა'}));
  assert(delivery.isPickupOrder({shippingLine1:'თბილისი, ithome.ge — მაღაზიიდან გაყვანა'}));assert.equal(delivery.pickupAddress({isPickup:true,shippingLine1:'ithome.ge'}),'');
  assert.equal(delivery.pickupAddress({pickupBranchName:'Saburtalo',pickupBranchAddress:'Example 73'}),'Saburtalo — Example 73');
  for(const order of [
    {isPickup:true,shippingLine1:'ithome.ge — მაღაზიიდან გაყვანა'},
    {isPickup:true,pickupBranchName:'Saburtalo',pickupBranchAddress:'Example 73'},
    {isPickup:false,shippingCity:'Tbilisi',shippingLine1:'Example 10'},
  ]) {
    const detail=component('src/components/profile/OrderDetail.tsx',{
      '@/lib/commerce/orderDelivery':delivery,
      '@/lib/api/orders':{getProfileOrderDetail:async()=>({id:1,orderNumber:'ORD-TEST',status:'completed',items:[],shipments:[],subtotalAmount:10,totalAmount:10,discountAmount:0,shippingAmount:0,placedAt:'2026-11-29',...order}),getOrderPaymentStatus:async()=>null},
      './orderStatus':{orderStatusLabel:()=>''},'@/lib/storefront/products':{normalizeMediaUrl:x=>x},
      '../checkout/BankTransferInstructions':{default:'transfer'},'../shared/AtHomeLoader':{default:'loader'},'../shared/MessengerContactLink':{default:'contact'},
    });
    detail.render({orderId:1});await detail.effects();const text=content(detail.render({orderId:1}));assert(!text.includes('ithome.ge'));if(order.isPickup)assert(text.includes('მაღაზიიდან გატანა'));else assert(text.includes('Example 10'));
  }
  // Every inline support location keeps order context and includes both destinations.
  const support=component('src/components/shared/MessengerContactLink.tsx',{
    './WhatsAppContactLink':{default:'whatsapp'},'@/lib/messenger':{buildMessengerUrl:c=>'https://m.me/test?ref='+c?.value},
  });let tree=support.render({context:{type:'order',value:'ORD-TEST'}});assert(content(tree).includes('კვირა 11:00–18:00'));assert.equal(walk(tree).find(n=>n.type==='whatsapp').props.message,'შეკვეთა ORD-TEST');
  tree=support.render({variant:'floating'});assert(!walk(tree).some(n=>n.type==='whatsapp'));
  // Async profile prefill fills all checkout fields and does not overwrite edits made while loading.
  const synthetic={id:1,firstName:'Test',lastName:'Buyer',email:'test@example.invalid',phone:'+995555000000',additionalPhone:'995000001',personalNumber:'00000000000',accountType:'physical',missingCheckoutFields:['phone']};
  const personalId=load('src/lib/personalId.ts',{'@/lib/api/client':{ApiError:class extends Error{}}});
  const contact=component('src/components/checkout/Step1Contact.tsx',{'next/navigation':{useRouter:()=>({push(){}})},'@/lib/api/checkoutProfile':{getCheckoutProfile:async()=>synthetic},'@/lib/i18n/useStorefrontLocale':locale,'@/components/shared/CitizenshipChoice':{default:'citizenship'},'@/lib/personalId':personalId});
  let props={};tree=contact.render(props);walk(tree).find(n=>n.type==='input'&&n.props.name==='phone').props.onChange({target:{name:'phone',value:'555111111'}});await contact.effects();tree=contact.render(props);
  const val=name=>walk(tree).find(n=>n.type==='input'&&n.props.name===name)?.props.value;
  assert.equal(val('phone'),'555111111');assert.equal(val('altPhone'),'995000001');assert.equal(val('personalId'),'00000000000');assert(content(tree).includes('შეავსეთ პროფილი'));
  // Unchanged profile properties are omitted; clearing an existing secondary phone sends an empty string.
  let patch;
  const info=component('src/components/profile/InfoTab.tsx',{'@/lib/api/auth':{changePassword(){}},'@/lib/api/checkoutProfile':{updateCheckoutProfile:async value=>{patch=value;return {...synthetic,...value};}},'@/lib/auth/profilePreferences':{storeProfileGender(){}},'@/components/shared/AtHomeLoader':{default:'loader'},'@/components/shared/CitizenshipChoice':{default:'citizenship'},'@/lib/personalId':personalId,'@/lib/i18n/useStorefrontLocale':locale});
  const infoProps={user:synthetic,gender:'male',onUserChange(){},onGenderChange(){}};
  tree=info.render(infoProps);walk(tree).find(n=>n.type==='input'&&n.props['aria-label']==='დამატებითი ნომერი').props.onChange({target:{value:''}});tree=info.render(infoProps);await tree.props.onSubmit({preventDefault(){}});assert.equal(patch.additionalPhone,'');assert.deepEqual(Object.keys(patch),['additionalPhone']);
  // Product financing buttons must add the selected quantity before navigating, for guests too.
  let added, destination;
  const pdp=component('src/components/products/ProductDetail.tsx',{
    'next/navigation':{useRouter:()=>({push:path=>destination=path})},'next/link':{default:'link'},
    'isomorphic-dompurify':{default:{sanitize:value=>value}},'./ProductGallery':{default:'gallery'},'./StockCheck':{default:'stock'},'../shared/ProductSection':{default:'section'},'./PrebuiltConfigurator':{default:'prebuilt'},
    '@/lib/api/storefront':{},'@/lib/storefront/products':{normalizeMediaUrl:x=>x,mapStorefrontProductToCard:x=>x},
    '@/contexts/CommerceContext':{useCommerce:()=>({addToCart:async(...args)=>{added=args;},wishlistProductIds:new Set(),toggleWishlist(){}})},
    '@/contexts/CompareContext':{useCompare:()=>({compareIds:new Set(),maxItems:4})},
    '@/contexts/ToastContext':{useToast:()=>({showToast(){}})},'@/lib/commerce/guestStore':{cacheProductInfo(){}},'@/lib/ui/flyToCart':{},'@/lib/i18n/useStorefrontLocale':locale,
  });
  const product={id:7,name:'Synthetic',sku:'TEST',slug:'test',isAvailable:true,stockStatus:'InStock',totalEffectiveQuantity:5,pricing:{effectivePrice:100},brand:{slug:'test',name:'Test'},category:{slug:'test',name:'Test'}};
  // Payment cards sit under method tabs (card / installment / split); pick installments first.
  tree=pdp.render({product});walk(tree).find(n=>n.type==='button'&&n.props['aria-pressed']!==undefined&&content(n)==='განვადებით').props.onClick();
  tree=pdp.render({product});const bogButton=walk(tree).find(n=>n.type==='button'&&n.props['aria-label']==='საქართველოს ბანკის განვადება');assert(bogButton);await bogButton.props.onClick();assert.equal(added[0],7);assert.equal(added[1],1);assert.equal(destination,'/delivery?method=installment&bank=bog');
  tree=pdp.render({product:{...product,isAvailable:false}});const bankButtons=walk(tree).filter(n=>n.type==='button'&&selection.PRODUCT_PAYMENT_OPTIONS.some(o=>o.labelKa===n.props['aria-label']));assert(bankButtons.length>0);assert(bankButtons.every(n=>n.props.disabled));
  // Mobile and desktop share the 24-item server page, never a four-item slice.
  for(const mobile of [true,false]) {
    let request;
    const search=component('src/components/search/SearchResultsPage.tsx',{
      'next/link':{default:'link'},'next/navigation':{useRouter:()=>({push(){}})},
      '@/components/ breadcrumb/Breadcrumb':{default:'breadcrumb'},'@/components/discount/DiscountCard':{default:'productcard'},'@/components/products/EmptyState':{default:'empty'},
      '@/components/products/DynamicProductFilter':{default:'filter'},'@/components/products/useMobileProductLayout':{useMobileProductLayout:()=>mobile?'grid':'list'},'@/components/products/MobileFilterToolbar':{default:'toolbar'},'@/components/products/dynamicFilterChips':{dynamicFilterChips:()=>({})},'@/components/products/ProductSortBar':{default:'sort'},'@/components/products/ProductPagination':{default:'pagination',PRODUCTS_PER_PAGE:24},'@/components/shared/AtHomeLoader':{default:'loader'},
      '@/lib/api/storefront':{searchStorefrontProducts:async params=>{request=params;return {products:Array.from({length:24},(_,i)=>({id:i+1,slug:'test-'+i})),totalCount:45,totalPages:2,facets:{minPrice:1,maxPrice:100},suggestions:[]};}},
      '@/lib/storefront/products':{mapStorefrontSearchProductToCard:x=>x,isDiscountedProductCard:()=>true},'@/lib/storefront/productSort':{sortProductCards:(items)=>[...items]},'@/contexts/CommerceContext':{useCommerce:()=>({wishlistProductIds:new Set(),toggleWishlist(){},addToCart(){}})},'@/lib/navigation/usePaginationPage':{usePaginationPage:()=>({currentPage:2,setCurrentPage(){}})},
    },{localStorage:{getItem:()=>null}});
    search.render({initialQuery:'Andaseat'});await search.effects();tree=search.render({initialQuery:'Andaseat'});assert.equal(request.pageSize,24);assert.equal(request.page,2);assert.equal(walk(tree).filter(n=>n.type==='productcard').length,24);assert.equal(walk(tree).find(n=>n.type==='pagination').props.totalItems,45);
  }
  // Discounts page: random order per load, own-warehouse deals (InStock/LowStock) always first.
  const dealOrder=load('src/lib/storefront/dealOrder.ts');
  const deals=[...Array(30)].map((_,i)=>({id:i,stockStatus:['SupplierStock','InStock','LowStock','SupplierStock','OutOfStock'][i%5]}));
  const seeded=seed=>()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
  const orderA=dealOrder.randomizeDealsOwnStockFirst(deals,seeded(7)),orderB=dealOrder.randomizeDealsOwnStockFirst(deals,seeded(99));
  for(const order of [orderA,orderB]){
    assert.equal(JSON.stringify([...order].map(d=>d.id).sort((a,b)=>a-b)),JSON.stringify(deals.map(d=>d.id)));
    const ranks=order.map(d=>['InStock','LowStock'].includes(d.stockStatus)?0:d.stockStatus==='SupplierStock'?1:2);
    assert(ranks.every((rank,i)=>i===0||ranks[i-1]<=rank));
  }
  assert.notEqual(JSON.stringify([...orderA].map(d=>d.id)),JSON.stringify([...orderB].map(d=>d.id)));
  // Listing sort (category/brand/gaming/deals/search): newest, best selling, price asc/desc, A-Z/Z-A.
  const productSort=load('src/lib/storefront/productSort.ts');
  const cards=[{id:1,title:'Beta',newPrice:300,isNew:false,isTopSeller:true},{id:2,title:'alpha',newPrice:100,isNew:true},{id:3,title:'Gamma',newPrice:200,isNew:false},{id:4,title:'Delta',newPrice:150,isNew:true,isTopSeller:true}];
  const ids=sort=>JSON.stringify(productSort.sortProductCards(cards,sort).map(c=>c.id));
  assert.equal(ids('default'),'[1,2,3,4]'); assert.equal(ids('newest'),'[4,2,3,1]'); assert.equal(ids('best-selling'),'[1,4,2,3]');
  assert.equal(ids('price-asc'),'[2,4,3,1]'); assert.equal(ids('price-desc'),'[1,3,4,2]'); assert.equal(ids('a-z'),'[2,1,4,3]'); assert.equal(ids('z-a'),'[3,4,1,2]');
  assert.equal(JSON.stringify(cards.map(c=>c.id)),'[1,2,3,4]');
  assert(productSort.isProductSortValue('price-desc')&&!productSort.isProductSortValue('bogus'));
  // Prebuilt swap filters: same attr/range/brandSlugs format as the configurator, repeated keys, all pages.
  const prebuiltCalls=[];
  const prebuilt=load('src/lib/api/prebuilt.ts',{'./client':{apiRequest:async(path,options)=>{prebuiltCalls.push({path,query:options.query});const page=options.query.page;return {options:[{product:{id:page}}],page,pageSize:24,totalPages:2,filters:[],brands:[]};}}});
  const swapResult=await prebuilt.getAllPrebuiltSlotOptions(7,'monitor',{brandSlugs:['asus','msi'],attributes:{screen_size_in:['27','32'],panel_type:[]},ranges:{refresh_rate_hz:[144,undefined],empty:[undefined,undefined]},minPrice:100});
  assert.equal(prebuiltCalls[0].path,'/api/storefront/prebuilt/7/slots/monitor/options');
  assert.equal(JSON.stringify(prebuiltCalls[0].query.brandSlugs),'["asus","msi"]');
  assert.equal(JSON.stringify(prebuiltCalls[0].query.attr),'["screen_size_in:27|32"]');
  assert.equal(JSON.stringify(prebuiltCalls[0].query.range),'["refresh_rate_hz:144:"]');
  assert.equal(prebuiltCalls[0].query.minPrice,100);
  assert.equal(JSON.stringify(prebuiltCalls.map(call=>call.query.page)),'[1,2]');
  assert.equal(prebuiltCalls[1].query.pageSize,24);
  assert.equal(JSON.stringify(swapResult.options.map(option=>option.product.id)),'[1,2]');
  // 2026-12-08 requests (synthetic values only).
  const pid=load('src/lib/personalId.ts',{'@/lib/api/client':{ApiError:class extends Error{constructor(status,details){super('x');this.status=status;this.details=details;this.code=details?.code;}}}});
  assert.equal(pid.validatePersonalId('01234567890','georgian',false),null);
  assert(pid.validatePersonalId('0123456789A','georgian',false).includes('11'));
  assert.equal(pid.validatePersonalId('AB12','foreign',false),null);
  assert(pid.validatePersonalId('AB1','foreign',false).includes('4–30'));
  assert(pid.validatePersonalId('ა12345','foreign',false));assert(pid.validatePersonalId('აბ123456','foreign',false));
  assert.equal(pid.validatePersonalId('AB-123 456','foreign',false),null);assert.equal(pid.validatePersonalId('X/12.3#A','foreign',false),null);
  assert(pid.validatePersonalId('-/.#','foreign',false));assert(pid.validatePersonalId('A-/.','foreign',false));assert.equal(pid.validatePersonalId('A1-/','foreign',false),null);
  assert(pid.validatePersonalId('A'.repeat(31),'foreign',false));
  assert.equal(pid.normalizePersonalId(' ab-123  456 ','foreign'),'AB-123 456');assert.equal(pid.normalizePersonalId(' 01234567890 ','georgian'),'01234567890');
  assert.equal(pid.personalIdInputProps('foreign').pattern,'[ -~]{4,30}');assert.equal(pid.personalIdInputProps('georgian').inputMode,'numeric');
  const cz=v=>JSON.stringify(pid.parseCitizenship(v));
  assert.equal(cz('GE'),'{"citizenship":"georgian","country":""}');assert.equal(cz(null),'{"citizenship":"georgian","country":""}');
  assert.equal(cz('de'),'{"citizenship":"foreign","country":"DE"}');
  assert.equal(pid.citizenshipCode('georgian','DE'),'GE');assert.equal(pid.citizenshipCode('foreign','tr'),'TR');assert(!pid.FOREIGN_COUNTRY_CODES.includes('GE'));
  assert.equal(pid.sanitizePersonalId('12a-34 ','georgian'),'1234');assert.equal(pid.sanitizePersonalId('ab-12 ჯ','foreign'),'ab-12 ჯ');assert.equal(pid.sanitizePersonalId('a	b'+'1'.repeat(40),'foreign').length,30);
  const ApiErr=load('src/lib/personalId.ts',{'@/lib/api/client':{ApiError:class{}}});
  assert.equal(ApiErr.personalIdApiErrorText(new Error('x'),false),null);
  const texts=load('src/lib/storefront/deliveryTexts.ts');
  assert.equal(texts.pickupAvailabilityText([{code:'warehouse',quantity:3},{code:'saburtalo',name:'საბურთალო',quantity:1}],false),'გატანა დღესვე — საბურთალო');
  assert.equal(texts.pickupAvailabilityText([{code:'warehouse',quantity:3},{code:'tsereteli',quantity:0}],false),'გატანა მომდევნო დღეს');
  assert.equal(texts.pickupAvailabilityText([{code:'online',quantity:5}],false),null);
  assert.equal(texts.estimatedDeliveryText({minDays:2,maxDays:2},false),'მიწოდება: 2 სამუშაო დღე');
  assert.equal(texts.estimatedDeliveryText({minDays:3,maxDays:5},true),'Delivery: 3–5 business days');
  assert.equal(texts.estimatedDeliveryText('2 სამუშაო დღე',false),'მიწოდება: 2 სამუშაო დღე');
  assert.equal(texts.estimatedDeliveryText(null,false),null);
  assert(texts.expressUnavailableText('supplier_stock_only',false).includes('ფილიალებში არ არის'));
  assert(texts.expressUnavailableText('not_available_same_day',false).includes('ფილიალებში არ არის'));
  assert.equal(texts.pickupAvailabilityText([{code:'tsereteli',label:'წერეთელი',quantity:2}],false),'გატანა დღესვე — წერეთელი');
  assert(texts.expressUnavailableText('after_cutoff',false).includes('15:00'));
  const commerceApi=load('src/lib/api/profileCommerce.ts',{'./authorized':{authorizedRequest:async()=>({items:[{productId:1,sellingPrice:90,oldPrice:200,compareAtPrice:100},{productId:2,sellingPrice:90,oldPrice:200,compareAtPrice:null},{productId:3,sellingPrice:90,compareAtPrice:80}],totalItems:3,totalPrice:270,currency:'GEL'})}});
  const normalizedCart=await commerceApi.getProfileCart();
  const wishApi=load('src/lib/api/profileCommerce.ts',{'./authorized':{authorizedRequest:async()=>({items:[{productId:1,sellingPrice:120,unitPrice:90,oldPrice:200,compareAtPrice:100}],totalItems:1})}});
  const normalizedWish=(await wishApi.getProfileWishlist()).items[0];assert.equal(normalizedWish.sellingPrice,90);assert.equal(normalizedWish.oldPrice,100);
  assert.deepEqual(normalizedCart.items.map(item=>item.oldPrice),[100,undefined,undefined]);
  const wa=load('src/lib/whatsapp.ts');
  assert(wa.buildWhatsAppUrl('hi','+995 555 00 00 00').startsWith('https://wa.me/995555000000?text=hi'));
  assert(wa.buildWhatsAppUrl(undefined,null).startsWith('https://wa.me/'));
  const quoteBodies=[];
  const prebuiltApi=load('src/lib/api/prebuilt.ts',{'./client':{apiRequest:async(_,options)=>{quoteBodies.push(JSON.parse(options.body));return {};}}});
  await prebuiltApi.quotePrebuiltConfiguration(1,[{componentProductId:2}]);
  await prebuiltApi.quotePrebuiltConfiguration(1,[{componentProductId:2},{componentProductId:3,add:true,quantity:2}]);
  assert.equal(JSON.stringify(quoteBodies),JSON.stringify([[{componentProductId:2}],[{componentProductId:2},{componentProductId:3,add:true,quantity:2}]]));
  console.log('PASS F1–F8: backend-authoritative/null badges; payment choices/default/hints and unsupported options; legacy/new pickup; order support context/hours; complete editable profile prefill and sparse clearing updates; random deals with own stock first; 12-08: citizenship IDs, pickup/express/ETA texts, compareAtPrice-only strike price, WhatsApp numbers, prebuilt add-swaps quote body.');
})().catch(error=>{console.error(error);process.exitCode=1;});
