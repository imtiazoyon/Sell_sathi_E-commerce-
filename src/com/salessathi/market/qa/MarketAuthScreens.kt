package com.salessathi.market.qa

import android.app.AlertDialog
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.RippleDrawable
import android.text.InputFilter
import android.text.InputType
import android.text.method.PasswordTransformationMethod
import android.util.Patterns
import android.view.View
import android.widget.*
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.WHITE
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Native auth screen, verified role routing and explicit logout. */
class MarketAuthScreens(private val a:MainActivity){
 fun requireLogin(target:String){a.loginTarget=target;login("login")}
 fun routeSignedIn(){
  val requested=a.loginTarget;val detail=a.pendingDetail;a.pendingDetail=0
  if(requested=="product"&&ProductPolicy.active(a.product(detail))){a.loginTarget="store";a.authEmail="";a.detail(detail);return}
  if(requested=="chat"&&a.buyer()&&ProductPolicy.active(a.product(detail)))a.chatDraft="SKU #"+detail+" ("+MainActivity.str(a.product(detail),"title")+") সম্পর্কে জানতে চাই"
  val target=AuthPolicy.next(a.loginTarget,a.role);a.loginTarget="store";a.authEmail=""
  when(target){"account"->account();"chat"->a.inbox();"cart"->a.cart();"login"->login("login");else->if(a.admin())a.renderSeller()else a.store()}
 }
 fun passwordField(parent:LinearLayout,caption:String,hint:String):EditText{
  a.text(parent,caption,13,MUTED,true);val field=a.row();field.background=a.outlined(WHITE,10,0xffd9dfe7.toInt())
  val e=EditText(a).apply{
   setSingleLine(true);textSize=16f;inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
   transformationMethod=PasswordTransformationMethod.getInstance();filters=arrayOf(InputFilter.LengthFilter(128))
   setTextColor(TEXT);this.hint=hint;setHintTextColor(MUTED);setBackgroundColor(Color.TRANSPARENT)
   setPadding(a.dp(12f),a.dp(9f),a.dp(8f),a.dp(9f));minHeight=a.dp(48f);isSaveEnabled=false
  }
  field.addView(e,LinearLayout.LayoutParams(0,W,1f));val eye=ImageButton(a).apply{
   setImageResource(R.drawable.ic_eye);contentDescription="পাসওয়ার্ড দেখুন";background=RippleDrawable(ColorStateList.valueOf(0x22ef651c),a.bg(WHITE,8),null)
  };field.addView(eye,LinearLayout.LayoutParams(a.dp(48f),a.dp(48f)))
  eye.setOnClickListener{
   val concealed=e.transformationMethod is PasswordTransformationMethod;e.transformationMethod=if(concealed)null else PasswordTransformationMethod.getInstance()
   e.setSelection(e.length());eye.setImageResource(if(concealed)R.drawable.ic_eye_off else R.drawable.ic_eye);eye.contentDescription=if(concealed)"পাসওয়ার্ড লুকান"else "পাসওয়ার্ড দেখুন"
  };a.section(parent,field);return e
 }
 fun login(mode:String){
  a.authMode=mode
  a.base("login",when(mode){"register"->"নতুন অ্যাকাউন্ট";"forgot"->"পাসওয়ার্ড রিসেট";"resend"->"ইমেইল যাচাই";else->"স্বাগতম"})
  val content=requireNotNull(a.content);val portal=a.layoutInflater.inflate(R.layout.auth_portal,content,false) as LinearLayout;a.section(content,portal)
  portal.findViewById<TextView>(R.id.auth_heading).text=when(mode){"register"->"নতুন অ্যাকাউন্ট তৈরি করুন";"forgot"->"পাসওয়ার্ড রিসেট করুন";"resend"->"Verification link";else->"Customer login"}
  portal.findViewById<TextView>(R.id.auth_subtitle).text=when(mode){"register"->"ইমেইল যাচাই করে কেনাকাটা শুরু করুন।";"forgot"->"আপনার অ্যাকাউন্টের ইমেইলে রিসেট লিংক পাঠানো হবে।";"resend"->"আপনার ইমেইল যাচাইয়ের লিংক আবার পাঠান।";else->"SalesSathi Market-এ স্বাগতম।"}
  val c=portal.findViewById<LinearLayout>(R.id.auth_fields)
  if(a.requireApi().hasSession()){
   a.text(c,"একটি লগইন সেশন সংরক্ষিত আছে। সংযোগ পুনরুদ্ধার করুন, অথবা ইচ্ছাকৃতভাবে লগআউট করুন।",15,TEXT,true)
   a.button(c,"পুনরায় সংযোগ করুন",true){a.loadSnapshot(true)};a.button(c,"লগআউট",false,::askLogout);return
  }
  val register=mode=="register";val passwordMode=register||mode=="login"
  val nm=if(register)a.input(c,"পুরো নাম","নাম",InputType.TYPE_CLASS_TEXT,100)else null
  val em=a.input(c,"ইমেইল","email@example.com",InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,254)
  em.setText(a.authEmail);em.setAutofillHints(View.AUTOFILL_HINT_EMAIL_ADDRESS)
  val pw=if(passwordMode)passwordField(c,"পাসওয়ার্ড",if(register)"কমপক্ষে ৮ অক্ষর"else "আপনার পাসওয়ার্ড")else null
  pw?.setAutofillHints(if(register)"newPassword"else View.AUTOFILL_HINT_PASSWORD)
  val confirmation=if(register)passwordField(c,"পাসওয়ার্ড আবার দিন","Confirm password")else null;confirmation?.setAutofillHints("newPassword")
  a.button(c,when(mode){"register"->"অ্যাকাউন্ট তৈরি করুন";"forgot"->"রিসেট লিংক পাঠান";"resend"->"Verify link পাঠান";else->"লগইন"},true){
   a.hideKeyboard();val emailValue=a.`val`(em);val pass=pw?.text?.toString()?:""
   if(!Patterns.EMAIL_ADDRESS.matcher(emailValue).matches()||(passwordMode&&!AuthPolicy.validPassword(pass,register))){a.toast("বৈধ ইমেইল এবং পাসওয়ার্ড দিন।");return@button}
   val n=nm?.let{a.`val`(it)}?:""
   if(register&&(n.isEmpty()||pass!=confirmation?.text?.toString())){a.toast("নাম ও পাসওয়ার্ড মিলিয়ে নিন।");return@button}
   a.authEmail=emailValue;pw?.setText("");confirmation?.setText("")
   when(mode){
    "register"->a.task({a.requireApi().signUp(n,emailValue,pass);true},{login("login");AlertDialog.Builder(a).setTitle("ইমেইল Verify করুন").setMessage("নিবন্ধনের ইমেইলে Verify/Confirm লিংক বা বাটন পাবেন। ব্রাউজারে Verify করে তারপর এই app-এ লগইন করুন।").setPositiveButton("ঠিক আছে",null).show()})
    "forgot","resend"->a.task({if(mode=="forgot")a.requireApi().recover(emailValue)else a.requireApi().resend(emailValue);true},{login("login");a.toast("ইমেইলটি যোগ্য হলে লিংক পাঠানো হয়েছে। ইনবক্স চেক করুন।")})
    else->a.task({a.requireApi().signIn(emailValue,pass);Api.`object`(a.requireApi().rpc("account_snapshot",Api.obj(),true))},{v->a.applySnapshot(v);if(a.signed())routeSignedIn()else login("login")},{e->a.status(Api.friendly(e));a.toast(Api.friendly(e));if(a.requireApi().hasSession())login("login")})
   }
  }
  fun link(label:String,next:String){a.button(c,label,false){a.authEmail=a.`val`(em);login(next)}}
  if(mode=="login"){link("অ্যাকাউন্ট তৈরি করুন","register");link("পাসওয়ার্ড ভুলে গেছেন?","forgot");link("Verification link আবার পাঠান","resend")}else link("লগইনে ফিরে যান","login")
  a.button(content,"দোকানে ফিরে যান",false,a::store);a.button(content,"ওয়েবসাইটে খুলুন",false){a.openWeb("")}
 }
 fun askLogout(){
  AlertDialog.Builder(a).setTitle("লগআউট করবেন?").setMessage("এই ফোনের Market session বন্ধ হবে।").setNegativeButton("না",null)
   .setPositiveButton("লগআউট"){_,_->a.task({a.requireApi().logout();true},{a.resetAccount();a.store();a.loadCatalog()})}.show()
 }
 fun account(){
  if(!a.signed()){requireLogin("account");return}
  a.base("account","আমার অ্যাকাউন্ট");val content=requireNotNull(a.content);val c=a.card(content)
  a.text(c,a.name,20,TEXT,true);a.text(c,a.email+" · "+if(a.admin())"Verified admin"else "Verified customer",14,MUTED,false)
  if(a.admin())a.button(c,"Seller Center",true,a::seller)
  a.button(c,"আমার "+(if(a.admin())"Seller "else "")+"অর্ডার",true,a::orders)
  if(a.buyer()){a.button(c,"Wishlist",false,a::wishlist);a.button(c,"Saved addresses",false,a::addresses)}
  a.button(c,"ইনবক্স",false,a::inbox);a.button(c,"সেশন ও পণ্য Refresh",false){a.loadSnapshot(false)};a.button(c,"লগআউট",false,::askLogout)
  val info=a.card(content);a.text(info,"এই Native QA build-এর সীমা",17,TEXT,true)
  a.text(info,"Native catalog, নমুনা checkout, orders, wishlist, review, seller tools, Inbox ও Human Call pilot আছে। বাস্তব ফোনে পরীক্ষা বাকি। Native immediate text AI, Gemini voice fallback এবং guarded website settings save এখনো অনুমোদিত API ছাড়া চালু নয়। পেমেন্ট/ডেলিভারি কেবল demo।",14,MUTED,false)
  a.button(info,"পূর্ণ ওয়েবসাইট খুলুন",false){a.openWeb("")}
 }
}
