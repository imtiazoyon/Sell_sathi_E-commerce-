import {state} from '../core/state.js';
import {rpc} from '../core/api.js';

// Raw label. Escape at the HTML rendering boundary.
import {variantLabel} from './catalog-model.js';
export {variantLabel};

// Separate save command to avoid silently saving unrelated price or stock edits.
import {variantRequest,variantReceipt} from '../seller/typed/seller-react.js';
import {sellerScope} from '../seller/scope.js';
import {createVariantSave} from './variant-runtime.js';
export const saveVariant=createVariantSave({state,rpc,sellerScope,variantRequest,variantReceipt});
