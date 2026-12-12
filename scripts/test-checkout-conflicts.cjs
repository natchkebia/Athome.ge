// Exercise the actual checkout handler with synthetic API failures; no orders are created.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
async function scenario(code) {
  let state=[],cursor=0,cleared=0,refreshed=0,redirects=0,cartClearAttempts=0,couponError,pushed=[],toasts=[],stored=null;
  const unavailableText='ეს პროდუქტი ამჟამად ვერ შეიძენა: Synthetic GPU. გთხოვთ წაშალოთ კალათიდან.';
  class ApiError extends Error {constructor(){if(code==='PRODUCT_NOT_AVAILABLE'){super(unavailableText);this.details={code,message:unavailableText,details:{productIds:[6444,'6444',0,'x']}};return;}super(code==='COUPON_EXHAUSTED'?'ამ კუპონის გამოყენების ლიმიტი ამოიწურა.':'ფასდაკლების ლიმიტი ამოიწურა.');this.details={code};}}
  const React={useRef:initial=>({current:initial}),useEffect(){},useCallback:f=>f,useState:initial=>{const i=cursor++;if(!(i in state))state[i]=i===0?4:initial;return[state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];}};
  const jsx=(type,props)=>({type,props});
  const quote={quote:{coupon:{applied:true},total:90},couponCode:'LAST',loading:false,clearCoupon(){cleared++;},refreshQuote:async()=>{refreshed++;},setCouponError:v=>{couponError=v;},setCustomerEmail(){},setDeliverySelection(){}};
  const componentNames=new Map();
  const req=name=>{
    if(name==='react')return React;if(name==='react/jsx-runtime')return{jsx,jsxs:jsx,Fragment:'fragment'};
    if(name==='next/navigation')return{useRouter:()=>({push(url){pushed.push(url);if(code==='PRODUCT_NOT_AVAILABLE')return;if(code==='TRANSFER_SUCCESS')assert.equal(url,'/payment/result?orderNumber=ORD-TEST-1');redirects++;}})};
    if(name.includes('CommerceContext'))return{useCommerce:()=>({cart:{items:[{productId:1,quantity:1}],totalPrice:100},clearCart:async()=>{cartClearAttempts++;throw Error('synthetic cart refresh failure');}})};
    if(name.includes('ToastContext'))return{useToast:()=>({showToast(text,type){toasts.push([text,type]);}})};
    if(name.includes('CartQuoteContext'))return{useCartQuote:()=>quote};
    if(name.includes('useStorefrontLocale'))return{useStorefrontLocale:()=> 'ka'};
    if(name.endsWith('api/client'))return{ApiError};
    if(name.endsWith('api/checkout'))return{submitCheckout:async payload=>{if(code==='TRANSFER_SUCCESS')assert.equal(payload.email,'mobile-qa@example.invalid');if(code==='TRANSFER_SUCCESS')return{orderId:1,orderNumber:'ORD-TEST-1',paymentMethod:'bankTransfer',paymentRedirectUrl:'https://must-not-follow.invalid'};throw new ApiError();}};
    if(name.endsWith('api/orders'))return{retryOrderPayment:async()=>{throw Error('must not initiate payment');}};
    if(name.includes('stockShortfall'))return{parseUnavailableProductIds:shortfallModule.parseUnavailableProductIds,writeStockShortfalls(value){stored=value;}};
    if(name.endsWith('lib/personalId'))return{citizenshipCode:(citizenship,country)=>citizenship==='foreign'?country:'GE',personalIdApiErrorText:()=>null};
    if(name.endsWith('.scss'))return{};
    componentNames.set(name,name);return{__esModule:true,default:name};
  };
  const shortfallModule={};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/commerce/stockShortfall.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:shortfallModule,Number,Set,Array});
  const mod={exports:{}};
  const source=ts.transpileModule(fs.readFileSync('src/components/checkout/CheckoutWizard.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  vm.runInNewContext(source,{exports:mod.exports,require:req,Error,sessionStorage:{setItem(){},removeItem(){}},window:{location:{set href(v){if(code==='TRANSFER_SUCCESS')throw Error('transfer must not follow bank redirect');redirects++;}}}});
  function render(){cursor=0;return mod.exports.default({});}
  function walk(n){if(!n||typeof n!=='object')return[];if(Array.isArray(n))return n.flatMap(walk);return[n,...walk(n.props?.children)];}
  let payment=walk(render()).find(n=>n.type==='./Step4Payment');assert(payment);
  await payment.props.onNext({method:code==='TRANSFER_SUCCESS'?'bankTransfer':'card',bank:'tbc',email:'mobile-qa@example.invalid'});
  if(code==='TRANSFER_SUCCESS'){assert.equal(redirects,1,'only navigate to the confirmation route');assert.equal(cartClearAttempts,1);return;}
  if(code==='PRODUCT_NOT_AVAILABLE'){
    assert.deepEqual(pushed,['/basket'],'returns to the cart to remove unavailable lines');
    assert.deepEqual(JSON.parse(JSON.stringify(stored)),{detail:unavailableText,shortfalls:[],unavailableProductIds:[6444]});
    assert.deepEqual(toasts,[[unavailableText,'error']]);
    assert.equal(cartClearAttempts,0,'no order -> cart kept');assert.equal(cleared,0);assert.equal(refreshed,0);return;
  }
  payment=walk(render()).find(n=>n.type==='./Step4Payment');assert(payment,'must remain on payment selection');
  assert(payment.props.error.includes('ამოიწურა'));assert.equal(redirects,0);assert.equal(cartClearAttempts,0,'failed checkout retains cart');
  if(code==='COUPON_EXHAUSTED'){assert.equal(cleared,1);assert(couponError);assert.equal(refreshed,0,'context effect refreshes once after clearing coupon');}
  else if(code==='PROMOTION_EXHAUSTED'){assert.equal(cleared,0);assert.equal(refreshed,1);}
  else{assert.equal(cleared,0);assert.equal(refreshed,0);assert.equal(payment.props.transferUnavailable,true);assert(payment.props.error.includes('ბარათით'));}
  quote.loading=true;assert(walk(render()).find(n=>n.type==='./Step4Payment').props.submitting,'new checkout must wait for the fresh quote');
}
(async()=>{await scenario('COUPON_EXHAUSTED');await scenario('PROMOTION_EXHAUSTED');await scenario('BANK_TRANSFER_DISABLED');await scenario('BANK_TRANSFER_NOT_CONFIGURED');await scenario('TRANSFER_SUCCESS');await scenario('PRODUCT_NOT_AVAILABLE');console.log('PASS: exhausted coupon clears; unavailable product returns to cart with productIds; exhausted promotion refreshes; message retained; no payment redirect or cart clear; checkout waits for quote.');})().catch(error=>{console.error(error);process.exitCode=1;});
