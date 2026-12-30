import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {rpc} from '../core/api.js';
import {run,toast,app} from '../core/ui.js';
import {productId,decodeRatings,decodePersonal,decodeWishlist,wishlistRequest,reviewRequest,engagementReceipt,paintEngagement,paintWishlist,unmountEngagementPanel,unmountWishlistView} from './typed/engagement-react.js';

import {createEngagement} from './engagement-runtime.js';
export const {unmountWishlist,resetEngagement,mountEngagement,wishlistView,mountWishlist,handleEngagementClick,handleEngagementSubmit}=createEngagement({state,session:()=>session,generation:()=>accountGeneration,subject,rpc,run,toast,app,productId,decodeRatings,decodePersonal,decodeWishlist,wishlistRequest,reviewRequest,engagementReceipt,paintEngagement,paintWishlist,unmountEngagementPanel,unmountWishlistView});
