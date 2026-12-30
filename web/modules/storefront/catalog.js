// Compatibility navigation bridge: React owns the storefront; existing
// delegated actions retain their state, permissions and history behavior.
import { state } from '../core/state.js';
import { requestRender, $, closeModal, app } from '../core/ui.js';
import { product, detail } from './products.js';
import { cfg } from '../seller/settings.js';
import { HERO_ART } from './hero-art.js';
import { publicProducts } from './catalog-model.js';
import { mountStorefront, unmountStorefront as unmountCatalogView } from './typed/catalog-react.js';
import {createCatalog} from './catalog-runtime.js';
export const {categories,storeView,handleCatalogClick,handleCatalogSubmit,handleCatalogChange,unmountStorefront}=createCatalog({state,requestRender,$,closeModal,app,product:(id)=>product(id),detail:(p)=>detail(p),cfg:()=>cfg(),HERO_ART,publicProducts,mountStorefront,unmountStorefront:unmountCatalogView});
