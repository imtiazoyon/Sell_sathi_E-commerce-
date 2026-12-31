package com.salessathi.market.qa

import android.app.AlertDialog
import java.util.concurrent.Callable

/** Foreground call lifecycle, safe route-back, and epoch-scoped async results. */
class MarketActivityLifecycle(private val a:MainActivity) {
    val poll=object:Runnable{
        override fun run(){
            if(!a.resumed||a.isFinishing||a.isDestroyed)return
            if(!a.busy&&(a.nativeCalls?.active()!=true)){
                when(a.screen){
                    "chat"->a.refreshChat(true)
                    "threads"->if(a.admin())a.refreshSellerThreads(true)else Unit
                    "seller"->if(a.admin())a.refreshSellerOverview()else Unit
                }
            }
            a.timer.postDelayed(this,6000)
        }
    }
    fun create(){
        a.api=Api(a);a.nativeCalls=NativeHumanCalls(a)
        val interrupted=requireNotNull(a.nativeCalls).diagnostics.interrupted()
        if(interrupted.isNotEmpty())AlertDialog.Builder(a).setTitle("Previous call interrupted")
            .setMessage("QA audio stage: $interrupted. Share only this code if the problem persists. No audio or personal details are recorded.")
            .setPositiveButton("OK",null).show()
        if(a.requireApi().hasSession()){
            a.base("store","সংযোগ করছি")
            a.text(a.content?:return,"আপনার account যাচাই করা হচ্ছে…",16,MarketActivityShell.MUTED,false)
            a.loadSnapshot(true)
        }else{a.store();a.loadCatalog()}
    }
    fun resume(){
        a.resumed=true;a.nativeCalls?.resume()
        a.timer.removeCallbacks(poll);a.timer.postDelayed(poll,6000)
    }
    fun pause(){a.resumed=false;a.nativeCalls?.pause();a.timer.removeCallbacks(poll)}
    fun destroy(){a.nativeCalls?.destroy();a.timer.removeCallbacksAndMessages(null);a.net.shutdown();a.images.shutdownNow()}
    fun back(){
        if(a.busy){a.toast("কাজটি শেষ হওয়া পর্যন্ত অপেক্ষা করুন।");return}
        when(a.screen){
            "login"->if(a.authMode!="login")a.login("login")else a.store()
            "product"->a.backFromDetail()
            "order_detail"->a.orders()
            "addresses","address_editor"->a.account()
            "seller_coupon"->{a.sellerTab="coupons";a.seller()}
            "seller_editor","seller_variant"->{a.selectedPhoto=null;a.sellerTab="products";a.seller()}
            "seller"->a.store()
            "cart","wishlist","orders","account","threads"->if(a.admin())a.seller()else a.store()
            "checkout"->a.leaveCheckout()
            "chat"->{a.saveChatDraft();if(a.admin())a.threads()else a.store()}
            else->AlertDialog.Builder(a).setTitle("Market থেকে বের হবেন?")
                .setMessage("আপনার লগইন সেশন মুছে যাবে না।")
                .setNegativeButton("থাকুন",null).setPositiveButton("বের হই"){_,_->a.finish()}.show()
        }
    }
    fun <T> task(work:Callable<T>,success:java.util.function.Consumer<T>,failure:java.util.function.Consumer<Exception>?){
        if(a.busy)return
        a.busy(true);val old=a.epoch
        a.net.execute{
            try{
                val value=work.call()
                a.runOnUiThread{
                    if(a.isFinishing||a.isDestroyed)return@runOnUiThread
                    a.busy(false);if(old==a.epoch)success.accept(value)
                }
            }catch(e:Exception){
                a.runOnUiThread{
                    if(a.isFinishing||a.isDestroyed)return@runOnUiThread
                    a.busy(false)
                    if(a.signed()&&(!a.requireApi().hasSession()||(e is Api.HttpError&&AuthPolicy.denied(e.status)))){
                        a.resetAccount();a.login("login")
                        a.toast(if(a.requireApi().hasSession())"অ্যাক্সেস যাচাই করুন।"else "সেশন শেষ। আবার লগইন করুন।")
                        return@runOnUiThread
                    }
                    if(old==a.epoch){
                        if(failure!=null)failure.accept(e)else{a.status(Api.friendly(e));a.toast(Api.friendly(e))}
                    }
                }
            }
        }
    }
    fun invalidateRevokedSession(){
        if(a.signed()&&!a.requireApi().hasSession()){a.resetAccount();a.login("login");a.toast("সেশন শেষ। আবার লগইন করুন।")}
    }
}
