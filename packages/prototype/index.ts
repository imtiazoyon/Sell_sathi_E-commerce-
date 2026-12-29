// Every record below is explicitly illustrative. No account, backend, commerce action or real metric.
export type Product={id:string;title:string;bn:string;price:number;old?:number;store:string;category:string;image:'bag'|'watch'|'bottle'|'headphones'|'shoes'|'lamp';tag?:string;variants:string[]};
export const products:Product[]=[
 {id:'p1',title:'Studio Carry Bag',bn:'স্টুডিও ক্যারি ব্যাগ',price:2490,old:2990,store:'Studio North',category:'Fashion',image:'bag',tag:'Curated',variants:['Olive','Sand']},
 {id:'p2',title:'Essential Timepiece',bn:'এসেনশিয়াল ঘড়ি',price:3290,store:'Foundry',category:'Accessories',image:'watch',variants:['Black','Ivory']},
 {id:'p3',title:'Everyday Steel Bottle',bn:'স্টিলের বোতল',price:890,old:1190,store:'Form & Field',category:'Home',image:'bottle',tag:'Preview offer',variants:['Forest','Cream']},
 {id:'p4',title:'Quiet Studio Headphones',bn:'স্টুডিও হেডফোন',price:4490,store:'Everyday Audio',category:'Electronics',image:'headphones',variants:['Graphite','Stone']},
 {id:'p5',title:'City Walk Sneakers',bn:'সিটি ওয়াক স্নিকার্স',price:2590,store:'Studio North',category:'Fashion',image:'shoes',variants:['40','41','42']},
 {id:'p6',title:'Soft Light Table Lamp',bn:'টেবিল ল্যাম্প',price:1990,store:'Form & Field',category:'Home',image:'lamp',variants:['Sand','Clay']}
];
export const categories=[{title:'Fashion',bn:'ফ্যাশন',icon:'shirt-outline'},{title:'Electronics',bn:'ইলেকট্রনিক্স',icon:'headset-outline'},{title:'Home',bn:'হোম',icon:'home-outline'},{title:'Accessories',bn:'অ্যাক্সেসরিজ',icon:'watch-outline'}] as const;
export const stores=[{name:'Studio North',note:'Fashion and lifestyle',initial:'SN'},{name:'Form & Field',note:'Considered everyday essentials',initial:'FF'},{name:'Everyday Audio',note:'Sound and accessories',initial:'EA'}];
export const customerSections=[
 ['orders','Orders','Order history, seller-level progress, tracking, returns'],
 ['addresses','Addresses','Save and choose delivery addresses'],
 ['notifications','Notifications','Order and marketplace updates'],
 ['preferences','Preferences','Language and currency'],
 ['privacy','Privacy & security','Account recovery, export and deletion'],
 ['support','Support','Help, tickets and disputes'],
 ['checkout','Checkout','Address, shipping, payment and review'],
 ['payment','Payment','Sandbox payment design'],
 ['returns','Returns & refunds','Eligible order returns and refund status']
] as const;
export const sellerSections=[
 ['dashboard','Overview','Monitor store performance and tasks'],
 ['onboarding','Seller application','Business details and private document review'],
 ['verification','Verification','Application status and eligibility'],
 ['profile','Store profile','Public profile and storefront settings'],
 ['products','Products','Catalog, variants, images and moderation'],
 ['inventory','Inventory','Stock and movement history'],
 ['orders','Orders','Assigned seller suborders and fulfillment'],
 ['analytics','Analytics','Revenue, returns and measured insights'],
 ['wallet','Wallet','Derived earnings and immutable ledger'],
 ['withdrawals','Withdrawals','Request and track eligible withdrawals'],
 ['payouts','Payout history','Payout status and reconciliation'],
 ['support','Support','Assigned seller tickets']
] as const;
export const adminSections=[
 ['overview','Overview','Marketplace health and approval queues'],
 ['sellers','Sellers','Onboarding, verification and suspension'],
 ['products','Moderation','Listing and image review'],
 ['categories','Categories & brands','Catalog taxonomy'],
 ['orders','Orders','Parent orders and seller suborders'],
 ['finance','Finance','Commission rules, ledger and refunds'],
 ['payouts','Payout approvals','Available balance and dual control'],
 ['reconciliation','Reconciliation','Compare settlement records'],
 ['marketing','Marketing','Banners, coupons and collections'],
 ['support','Support','Customer and seller tickets'],
 ['disputes','Disputes','Returns, complaints and resolutions'],
 ['reviews','Review moderation','Safe review decisions'],
 ['settings','Settings','Shipping, tax, currencies and provider gates'],
 ['security','Permissions','Operator roles and access'],
 ['audit','Audit log','Sensitive actions and login events']
] as const;
