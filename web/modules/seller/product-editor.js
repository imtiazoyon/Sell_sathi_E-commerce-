import {state} from '../core/state.js';
import {product,detail} from '../storefront/products.js';
import {showModal,run,closeModal,toast,requestRender,modal} from '../core/ui.js';
import {mutate,refresh} from '../core/api.js';
import {saveVariant} from '../storefront/variants.js';
import {sellerScope} from './scope.js';
import {sellerProduct,sellerProducts,paintEditor,productFields,exactProductRevision,photoAllowed,productReceipt} from './typed/seller-react.js';

import {createSellerProductEditor} from './product-editor-runtime.js';
export const {productForm,photo,handleProductsClick,handleProductsSubmit}=createSellerProductEditor({state,product:(id)=>product(id),detail:(p)=>detail(p),showModal,run,closeModal,toast,requestRender,modal,mutate,refresh,saveVariant:(p,d,g)=>saveVariant(p,d,g),sellerScope,sellerProduct,sellerProducts,paintEditor,productFields,exactProductRevision,photoAllowed,productReceipt});
