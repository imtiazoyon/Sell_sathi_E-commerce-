export type Locale='en'|'bn';
const dictionary={
 en:{home:'Home',categories:'Categories',discover:'Discover',wishlist:'Wishlist',account:'Account',search:'Search products, stores',cart:'Cart',prototype:'Design prototype · sample content only',shop:'Explore collection',deals:'Curated picks',trending:'Trending now',stores:'Featured stores',more:'View all',loading:'Loading preview…',empty:'Nothing here yet',error:'Preview temporarily unavailable',retry:'Retry preview',close:'Close',language:'বাংলা',delivery:'Deliver to',location:'Dhaka, Bangladesh',add:'Add to preview cart',sold:'Not a real purchase',back:'Back'},
 bn:{home:'হোম',categories:'ক্যাটাগরি',discover:'খুঁজুন',wishlist:'পছন্দ',account:'অ্যাকাউন্ট',search:'পণ্য বা স্টোর খুঁজুন',cart:'কার্ট',prototype:'ডিজাইন প্রোটোটাইপ · নমুনা তথ্য',shop:'কালেকশন দেখুন',deals:'বাছাই করা পণ্য',trending:'জনপ্রিয় পণ্য',stores:'সেরা স্টোর',more:'সব দেখুন',loading:'প্রিভিউ লোড হচ্ছে…',empty:'এখনও কিছু নেই',error:'প্রিভিউ সাময়িক অনুপলব্ধ',retry:'আবার দেখুন',close:'বন্ধ করুন',language:'English',delivery:'ডেলিভারি ঠিকানা',location:'ঢাকা, বাংলাদেশ',add:'প্রিভিউ কার্টে যোগ',sold:'বাস্তব কেনাকাটা নয়',back:'ফিরুন'}
} as const;
export type Key=keyof typeof dictionary.en;
export const tr=(locale:Locale,key:Key):string=>dictionary[locale][key];
// Whole BDT fixture amounts for UI demonstration only; real minor-unit money belongs in Phase 3/7 core.
export const money=(previewWholeBdt:number,locale:Locale='en')=>new Intl.NumberFormat(locale==='bn'?'bn-BD':'en-BD',{style:'currency',currency:'BDT',maximumFractionDigits:0}).format(previewWholeBdt);
