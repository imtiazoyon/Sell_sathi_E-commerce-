package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONObject

/** Account switch, scoped reset, validated snapshot and transient failure recovery. */
class MarketAccountRuntime(private val a:MainActivity){
    fun reset(){
        a.nativeCalls?.localFinish(false)
        a.activeProduct=null;a.photoCache.evictAll();a.query="";a.category="";a.sort="";a.limit=24
        a.threadName="";a.composer=null;a.editorPhoto=null;a.photoStatus=null;a.messages=null;a.chatHint=null;a.catalogGrid=null;a.homeExtras=null
        a.sellerInboxFilter="all";a.sellerInboxQuery="";a.sellerInboxOwner="";a.sellerThreads=JSONArray();a.sellerThreadsLoaded=false
        a.sellerDrafts.clear();a.sellerRead.clear();a.sellerThreadList=null;a.sellerUnread=null;a.threadDigest="";a.sellerSnapshot=null
        a.sellerQuery="";a.sellerLimit=20;a.selectedPhoto=null;a.photoOwner="";a.photoEpoch=-1;a.sellerTab="products";a.sellerDays=30
        a.clearPrivateCommerceState();a.sellerOrderFilter="all";a.role="";a.name="";a.email="";a.authEmail="";a.loginTarget="store"
        a.pendingDetail=0;a.detailOrigin="store";a.catalogScrollY=0;a.maintenance=false;a.cart.clear();a.orders=JSONArray();a.products=JSONArray()
        a.catalogLoaded=false;a.catalogLoading=false;a.catalogError="";a.heroTitle="Discover more. Shop smarter."
        a.heroSubtitle="Explore our curated catalog across 24 categories.";a.announcement="Catalog preview · Payments and delivery are not available"
        a.pendingKeys.clear();a.thread=null;a.chatDraft="";a.inboxMessages=JSONArray();a.inboxCalls=JSONArray();a.lastMessages=""
    }
    fun applySnapshot(data:JSONObject){
        val r=data.optString("role");val incoming=data.optString("email")
        if(!AuthPolicy.validSnapshot(r,incoming)){reset();return}
        if(a.email.isNotEmpty()&&(!a.email.equals(incoming,ignoreCase=true)||a.role!=r))reset()
        a.role=r;a.sellerSnapshot=if(r=="admin")data else null;a.name=data.optString("name");a.email=incoming
        a.products=data.optJSONArray("products")?:JSONArray()
        a.catalogLoaded=true;a.catalogLoading=false;a.catalogError="";a.orders=data.optJSONArray("orders")?:JSONArray()
        val s=data.optJSONObject("settings");a.maintenance=s?.optBoolean("maintenance")==true
        if(s!=null){
            a.heroTitle=s.optString("hero_title",a.heroTitle);a.heroSubtitle=s.optString("hero_subtitle",a.heroSubtitle)
            a.announcement=s.optString("announcement",a.announcement)
            if(a.heroSubtitle=="500 sample products, 24 categories. Explore Bangladesh’s test marketplace.")a.heroSubtitle="Explore our curated catalog across 24 categories."
            if(a.announcement=="TEST STORE — No real payments or delivery")a.announcement="Catalog preview · Payments and delivery are not available"
        }
    }
    fun loadSnapshot(goStore:Boolean){
        a.task({Api.`object`(a.requireApi().rpc("account_snapshot",Api.obj(),true))},{data->
            applySnapshot(data)
            when {
                !a.signed()->{a.login("login");a.toast("Verified account প্রয়োজন।")}
                a.screen=="login"->a.routeSignedIn()
                goStore->if(a.admin())a.renderSeller()else a.store()
                a.screen=="account"->a.account()
                a.admin()->a.renderSeller()
                else->a.store()
            }
        },{
            if(!a.requireApi().hasSession()){reset();a.login("login");a.toast("আবার লগইন করুন।")}
            else{
                a.base("store","সংযোগ পাওয়া যায়নি");val c=a.card(requireNotNull(a.content))
                a.text(c,"সেশন সংরক্ষিত আছে। আবার চেষ্টা করুন।",16,MarketActivityShell.TEXT,false)
                a.button(c,"Retry",true){loadSnapshot(true)};a.button(c,"লগআউট",false,a::askLogout)
            }
        })
    }
    fun loadCatalog(){
        if(a.requireApi().hasSession()){loadSnapshot(true);return}
        a.catalogLoading=true;a.catalogError="";a.paintCatalog()
        a.task({Api.arr(a.requireApi().rpc("lab_public_catalog",Api.obj(),false))},{p->
            a.products=p;a.catalogLoaded=true;a.catalogLoading=false;a.store()
        },{e->a.catalogLoading=false;a.catalogError=Api.friendly(e);a.paintCatalog();a.status(a.catalogError)})
    }
}
