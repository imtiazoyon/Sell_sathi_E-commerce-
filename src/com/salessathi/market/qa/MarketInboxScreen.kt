package com.salessathi.market.qa

import android.app.AlertDialog
import android.text.*
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.*
import org.json.*
import java.io.IOException
import java.time.Instant
import java.util.UUID
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.CHAT_GREEN
import com.salessathi.market.qa.MarketActivityShell.Companion.WHITE
import com.salessathi.market.qa.MarketActivityShell.Companion.ORANGE
import com.salessathi.market.qa.MarketActivityShell.Companion.SECONDARY
import com.salessathi.market.qa.MarketActivityShell.Companion.M
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Role-bound Inbox, metadata-only call history, and guarded idempotent messaging. */
class MarketInboxScreen(private val a:MainActivity){
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun obj(vararg p:Any?)=Api.obj(*p)
 private fun content()=requireNotNull(a.content)
 fun inbox(){if(!a.signed()){a.requireLogin("chat");return};if(a.admin())threads()else{a.thread=null;a.threadName="SalesSathi Support";chat()}}
 fun threads(){
  if(!a.admin()){inbox();return};saveDraft();a.thread=null;a.threadName="";a.chatDraft="";a.inboxMessages=JSONArray();a.inboxCalls=JSONArray();a.lastMessages=""
  if(!a.email.equals(a.sellerInboxOwner,true)){a.sellerInboxOwner=a.email;a.sellerThreads=JSONArray();a.sellerThreadsLoaded=false;a.sellerDrafts.clear();a.sellerRead.clear();a.sellerInboxFilter="all";a.sellerInboxQuery=""}
  a.base("threads","Customer Inbox");val content=content();val head=a.card(content);a.text(head,"Inbox · Customer conversations",20,TEXT,true);a.sellerUnread=a.text(head,"Loading unread conversations…",14,CHAT_GREEN,true)
  a.button(head,"Refresh Inbox",false){refreshThreads(false)};val query=a.input(head,"Search customer / message / conversation","Search",1,120);query.setText(a.sellerInboxQuery)
  a.button(head,"Search",false){a.sellerInboxQuery=a.`val`(query);a.hideKeyboard();a.threadDigest="";paintThreads()}
  val h=HorizontalScrollView(a);val f=a.row();val keys=arrayOf("all","unread","waiting","ai","human");val labels=arrayOf("All","Unread","Waiting reply","AI replied","Human replied")
  for(i in keys.indices){val key=keys[i];val b=a.btn(labels[i],a.sellerInboxFilter==key){a.sellerInboxFilter=key;for(j in 0 until f.childCount){val x=f.getChildAt(j) as Button;val k=x.tag.toString();x.background=a.bg(if(k==key)ORANGE else SECONDARY,6);x.setTextColor(if(k==key)WHITE else DEEP)};a.threadDigest="";paintThreads()};b.tag=key;f.addView(b,LinearLayout.LayoutParams(W,dp(48)))}
  h.addView(f);a.section(head,h);a.sellerThreadList=a.col();a.section(content,requireNotNull(a.sellerThreadList));a.threadDigest="";paintThreads();refreshThreads(false)
 }
 fun paintThreads(){
  val list=a.sellerThreadList?:return;if(!a.admin()||a.screen!="threads"||!a.email.equals(a.sellerInboxOwner,true))return
  val digest=a.sellerThreads.toString()+a.sellerInboxFilter+a.sellerInboxQuery+a.sellerThreadsLoaded;if(digest==a.threadDigest)return;a.threadDigest=digest
  list.removeAllViews();a.sellerUnread?.text=SellerInboxPolicy.conversations(a.sellerThreads).toString()+" unread conversation(s) · foreground updates only"
  if(!a.sellerThreadsLoaded){a.text(list,"Loading conversations…",14,MUTED,false);return};var n=0
  for(t in a.rows(a.sellerThreads)){
   if(!SellerInboxPolicy.matches(t,a.sellerInboxFilter,a.sellerInboxQuery))continue;n++;val id=t.optString("id");val c=a.card(list);a.text(c,str(t,"buyer_name"),18,TEXT,true)
   val last=str(t,"last_role");a.text(c,(when(last){"ai"->"SalesSathi AI: ";"admin"->"Human: ";"buyer"->"Customer: ";else->""})+str(t,"preview"),14,MUTED,false)
   a.text(c,"Chat "+id.take(6)+" · "+OrderPolicy.`when`(str(t,"last_message_at"))+" · "+SellerInboxPolicy.priority(t,Instant.now()),12,MUTED,false)
   if(SellerInboxPolicy.unread(t)>0)a.text(c,SellerInboxPolicy.unread(t).toString()+" unread messages",13,CHAT_GREEN,true)
   a.button(c,"Open conversation",true){a.thread=id;a.threadName=str(t,"buyer_name");a.chatDraft=a.sellerDrafts[id]?:"";chat()}
  };if(n==0)a.text(list,"No matching conversations.",15,MUTED,false)
 }
 fun refreshOverview(){
  if(!a.admin()||a.busy||a.screen!="seller"||!a.resumed)return;val owner=a.email
  a.task({SellerInboxPolicy.clean(Api.arr(a.requireApi().rpc("market_chat_list",obj(),true)))},{rows->
   if(!a.admin()||!owner.equals(a.email,true)||a.screen!="seller")return@task
   val notices=if(a.sellerThreadsLoaded)SellerInboxPolicy.countNewUnread(a.sellerThreads,rows)else 0
   a.sellerInboxOwner=owner;a.sellerThreads=rows;a.sellerThreadsLoaded=true;a.sellerUnread?.text=SellerInboxPolicy.conversations(rows).toString()+" unread conversations · foreground only"
   if(notices>0&&a.resumed)a.toast("$notices conversation(s) have new customer messages.")
  },{a.sellerUnread?.text="Inbox update unavailable · refresh Inbox"})
 }
 fun refreshThreads(quiet:Boolean){
  if(!a.admin()||a.busy||a.screen!="threads")return;val owner=a.email
  a.task({if(!quiet&&!SellerPolicy.admin(Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true)),owner))throw Api.HttpError(403,"seller_required");SellerInboxPolicy.clean(Api.arr(a.requireApi().rpc("market_chat_list",obj(),true)))},{rows->
   if(!a.admin()||!owner.equals(a.email,true))return@task
   val notices=if(a.sellerThreadsLoaded)SellerInboxPolicy.countNewUnread(a.sellerThreads,rows)else 0;a.sellerThreads=rows;a.sellerThreadsLoaded=true;paintThreads();a.status("");if(notices>0&&a.resumed)a.toast("$notices conversation(s) have new customer messages.")
  },{e->a.status("Inbox temporarily unavailable. Retry.");if(!quiet)a.toast(Api.friendly(e))})
 }
 fun saveDraft(){if(a.composer!=null&&a.screen=="chat"){a.chatDraft=requireNotNull(a.composer).text.toString();if(a.admin()&&InboxPolicy.uuid(a.thread))a.thread?.let{a.sellerDrafts[it]=a.chatDraft}}}
 fun chat(){
  if(!a.signed()||(a.admin()&&(!InboxPolicy.uuid(a.thread)||SellerInboxPolicy.find(a.sellerThreads,a.thread)==null))){if(a.admin())threads()else inbox();return}
  a.base("chat",a.threadName);val content=content();a.inboxMessages=JSONArray();a.inboxCalls=JSONArray();a.inboxMore=false;a.inboxOlder=false;a.lastMessages=""
  val controls=a.row();a.weighted(controls,a.btn("← ফিরুন",false){saveDraft();if(a.admin())threads()else a.store()});a.weighted(controls,a.btn("↻ Refresh",false){refreshChat(false)});a.weighted(controls,a.btn("☎ Call",true){saveDraft();a.nativeCalls?.dial(a.thread)});a.section(content,controls)
  a.button(content,"Review pending send · Reset only after checking history",false){
   val slot="message:"+a.email+":"+a.role+":"+(if(a.buyer())"own"else a.thread.toString())
   AlertDialog.Builder(a).setTitle("আগের মেসেজ যাচাই করুন").setMessage("Inbox দেখে নিশ্চিত হওয়ার পরে শুধু pending retry guard মুছুন। ভুলে মুছলে duplicate message হতে পারে।").setNegativeButton("Cancel",null).setPositiveButton("আমি যাচাই করেছি"){_,_->a.task({a.requireApi().clearCheckout(slot);true},{a.toast("Pending retry guard cleared.")})}.show()
  }
  if(a.buyer())a.button(content,"Forget remembered public AI context",false){AlertDialog.Builder(a).setTitle("Forget shared AI context?").setMessage("Only bounded remembered product/topic context is removed. Existing chat stays.").setNegativeButton("Cancel",null).setPositiveButton("Forget"){_,_->a.task({a.requireApi().rpc("market_shared_forget",obj(),true)},{a.toast("Context reset requested.")})}.show()}
  a.chatHint=a.text(content,if(a.buyer())"AI scheduled reply পেতে কিছু সময় লাগতে পারে। ব্যক্তিগত তথ্য, ঠিকানা বা পাসওয়ার্ড লিখবেন না।"else "Human reply · একই verified Market conversation",12,MUTED,false)
  a.messages=a.col();a.section(content,requireNotNull(a.messages));a.text(requireNotNull(a.messages),"Connecting…",14,MUTED,false)
  val compose=a.row();val field=EditText(a).apply{textSize=16f;setTextColor(TEXT);hint="মেসেজ লিখুন";inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE;maxLines=3;isSaveEnabled=false;importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO;imeOptions=EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING;filters=arrayOf(InputFilter.LengthFilter(if(a.buyer())1200 else 2000));setText(a.chatDraft);setPadding(dp(10),dp(8),dp(10),dp(8));background=a.bg(WHITE,12)}
  a.composer=field;field.addTextChangedListener(object:TextWatcher{override fun beforeTextChanged(t:CharSequence?,start:Int,count:Int,after:Int){};override fun onTextChanged(t:CharSequence?,start:Int,before:Int,count:Int){a.chatDraft=t.toString();if(a.admin()&&InboxPolicy.uuid(a.thread))a.thread?.let{a.sellerDrafts[it]=a.chatDraft}};override fun afterTextChanged(e:Editable?) {}})
  val emojis=arrayOf("😀","😊","👍","❤️","🙏","🎉","✅","👋");val emoji=a.btn("☺",false){AlertDialog.Builder(a).setItems(emojis){_,i->a.composer?.append(emojis[i])}.show()};emoji.contentDescription="Emoji"
  compose.addView(emoji,LinearLayout.LayoutParams(dp(45),W));compose.addView(field,LinearLayout.LayoutParams(0,W,1f));compose.addView(a.btn("পাঠান",true,::send),LinearLayout.LayoutParams(W,W));compose.setPadding(dp(9),dp(6),dp(9),dp(6));requireNotNull(a.root).addView(compose,LinearLayout.LayoutParams(M,W));refreshChat(false)
 }
 fun refreshChat(quiet:Boolean){
  if(a.screen!="chat"||a.busy||!a.signed())return;val t=if(a.buyer())null else a.thread;val owner=a.email;val scope=a.role
  a.task({Api.`object`(a.requireApi().rpc("market_chat_history",obj("p_thread",t,"p_before",null),true))},{result->
   if(!owner.equals(a.email,true)||scope!=a.role||!InboxPolicy.threadMatches(t,result,a.buyer())){a.status("Conversation unavailable.");return@task}
   val actual=InboxPolicy.thread(result);if(a.thread!=null&&a.thread!=actual){a.inboxMessages=JSONArray();a.inboxCalls=JSONArray();a.inboxOlder=false};a.thread=actual
   a.inboxMessages=InboxPolicy.merge(if(a.inboxOlder)a.inboxMessages else null,result.optJSONArray("messages"));if(!a.inboxOlder)a.inboxMore=result.optBoolean("has_more");paintTimeline(!quiet,false);a.status("");if(a.admin())markRead()else loadCallHistory()
  },{e->a.status("Inbox refresh পাওয়া যায়নি। পুনরায় চেষ্টা করুন।");if(!quiet)a.toast(Api.friendly(e))})
 }
 fun markRead(){
  if(!a.admin()||!a.resumed||a.busy||a.screen!="chat"||!InboxPolicy.uuid(a.thread))return
  val t=a.thread?:return;val owner=a.email;val through=SellerInboxPolicy.through(a.inboxMessages,SellerInboxPolicy.find(a.sellerThreads,t),a.sellerRead[t]?:0L)
  a.task({val read=if(through>0)Api.`object`(a.requireApi().rpc("market_chat_mark_read",obj("p_thread",t,"p_through",through),true))else null;val list=SellerInboxPolicy.clean(Api.arr(a.requireApi().rpc("market_chat_list",obj(),true)));obj("read",read,"threads",list)},{r->
   if(!a.admin()||!owner.equals(a.email,true)||t!=a.thread)return@task
   val v=r.optJSONObject("read");if(through>0&&SellerInboxPolicy.ack(v,through)&&v!=null)a.sellerRead[t]=v.optLong("last_read_message_id")
   r.optJSONArray("threads")?.let{fresh->val notifications=SellerInboxPolicy.countNewUnread(a.sellerThreads,fresh);a.sellerThreads=fresh;if(notifications>0&&a.resumed)a.status("$notifications conversation(s) have new messages.")}
   val summary=SellerInboxPolicy.find(a.sellerThreads,t);if(summary==null){a.toast("Conversation no longer available.");threads();return@task}
   a.chatHint?.text=SellerInboxPolicy.priority(summary,Instant.now())+" · Replies labelled Human";loadCallHistory()
  },{a.status("Inbox read/refresh unconfirmed. Retry.");loadCallHistory()})
 }
 fun loadOlder(){
  if(a.busy||!a.inboxMore||a.thread==null||!uuidThread())return
  val t=a.thread;val owner=a.email;val scope=a.role;val before=InboxPolicy.first(a.inboxMessages);if(before<=0)return
  a.task({Api.`object`(a.requireApi().rpc("market_chat_history",obj("p_thread",t,"p_before",before),true))},{r->
   if(!owner.equals(a.email,true)||scope!=a.role||!InboxPolicy.threadMatches(t,r,a.buyer()))return@task
   a.inboxMessages=InboxPolicy.merge(a.inboxMessages,r.optJSONArray("messages"));a.inboxOlder=true;a.inboxMore=r.optBoolean("has_more");paintTimeline(false,true)
  },{a.status("পুরোনো মেসেজ পাওয়া যায়নি। Retry করুন।")})
 }
 fun uuidThread()=InboxPolicy.uuid(a.thread)
 fun paintTimeline(forceBottom:Boolean,older:Boolean){
  val messages=a.messages?:return;val scroll=a.scroll?:return;val digest=a.inboxMessages.toString()+a.inboxCalls.toString()+a.inboxMore
  if(digest==a.lastMessages&&messages.childCount>0)return;a.lastMessages=digest
  val previous=scroll.scrollY;val height=messages.height;val bottom=scroll.getChildAt(0).height-scroll.height-previous<dp(100);messages.removeAllViews()
  if(a.inboxMore)a.button(messages,"Load older messages",false,::loadOlder)
  val all=InboxPolicy.timeline(a.inboxMessages,a.inboxCalls)
  if(all.isEmpty()){a.text(messages,"👋 Need help?",20,TEXT,true);a.text(messages,"SalesSathi Support-এ মেসেজ পাঠান। AI বা Human reply করতে পারে।",14,MUTED,false)}
  var prevDay=""
  for(x in all){
   val call=InboxPolicy.call(x);val mine=InboxPolicy.outgoing(x,a.role,call);val day=InboxPolicy.`when`(x,"dd MMM yyyy");if(day!=prevDay){a.text(messages,day,12,MUTED,false).gravity=Gravity.CENTER;prevDay=day}
   val bubble=a.col();bubble.setPadding(dp(13),dp(10),dp(13),dp(10));bubble.background=a.bg(if(mine)0xffd4eadb.toInt()else WHITE,14);val lp=LinearLayout.LayoutParams((a.resources.displayMetrics.widthPixels*.76).toInt(),W);lp.gravity=if(mine)Gravity.END else Gravity.START;lp.setMargins(0,dp(3),0,dp(5));messages.addView(bubble,lp)
   if(call){a.text(bubble,"☎ "+if(x.optString("kind")=="human")"Human voice call"else "SalesSathi AI Call",16,TEXT,true);a.text(bubble,InboxPolicy.duration(x)+" · "+x.optString("outcome").replace('_',' '),13,MUTED,false);a.text(bubble,InboxPolicy.`when`(x,"hh:mm a"),12,MUTED,false);continue}
   val sender=x.optString("sender_role");val label=when(sender){"ai"->"SalesSathi AI";"admin"->"Human support";else->if(mine)"আপনি"else "Customer"}
   a.text(bubble,label,12,CHAT_GREEN,true);a.text(bubble,str(x,"body"),16,TEXT,false);a.text(bubble,InboxPolicy.`when`(x,"hh:mm a")+if(a.role==sender)" · ✓"else "",12,MUTED,false)
   val draft=x.optJSONObject("order_draft")
   if(draft!=null&&sender=="ai"){a.text(bubble,"AI order draft · Sample COD · "+money(draft.optLong("subtotal")),14,DEEP,true);for(item in a.rows(draft.optJSONArray("items")))a.text(bubble,str(item,"title")+" · SKU #"+item.optLong("id")+" × "+item.optInt("quantity")+" · "+money(item.optLong("price")),13,TEXT,false);a.text(bubble,draft.optString("status"),12,MUTED,false);if(a.buyer()&&DraftPolicy.valid(draft,Instant.now())&&draft.optLong("id")==x.optLong("id"))a.button(bubble,"Review sample order",true){a.reviewDraft(draft)}}
   for(id in InboxPolicy.links(x,a.products))a.button(bubble,"পণ্য #$id দেখুন",false){saveDraft();a.detail(id)}
  }
  scroll.post{if(scroll!==a.scroll||a.screen!="chat")return@post;if(older)scroll.scrollTo(0,previous+maxOf(0,messages.height-height))else if(forceBottom||bottom)scroll.fullScroll(View.FOCUS_DOWN)else scroll.scrollTo(0,previous)}
 }
 fun loadCallHistory(){
  if(!uuidThread()||a.screen!="chat"||a.busy)return;val t=a.thread;val owner=a.email;val scope=a.role
  a.task({val v=Api.arr(a.requireApi().rpc("market_voice_call_records",obj("p_thread",t),true));val h=Api.arr(a.requireApi().rpc("market_human_call_history",obj("p_thread",t),true));InboxPolicy.calls(v,h)},{v->if(!owner.equals(a.email,true)||scope!=a.role||t!=a.thread)return@task;a.inboxCalls=v;paintTimeline(false,false)},{a.status("Call history সাময়িকভাবে পাওয়া যায়নি।")})
 }
 fun send(){
  val composer=a.composer?:return;if(a.screen!="chat"||!a.signed()||a.busy)return
  val words=composer.text.toString().trim();if(words.isEmpty()||words.length>(if(a.buyer())1200 else 2000)){a.toast("মেসেজ লিখুন।");return}
  val scope=a.role;val owner=a.email;val t=if(a.buyer())null else a.thread;val slot="message:$owner:$scope:"+(if(a.buyer())"own"else t.toString());val finger=CheckoutPolicy.hash(words);a.hideKeyboard()
  a.task({
   if(scope=="admin"&&(!SellerPolicy.admin(Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true)),owner)||SellerInboxPolicy.find(SellerInboxPolicy.clean(Api.arr(a.requireApi().rpc("market_chat_list",obj(),true))),t)==null))throw Api.HttpError(403,"seller_required")
   val old=a.requireApi().pendingCheckout(slot);if(old!=null&&!CheckoutPolicy.matchingPending(old,finger))throw MainActivity.PendingCheckoutException()
   val key=old?.optString("key")?:UUID.randomUUID().toString();a.requireApi().reserveCheckout(slot,finger,key);val v=Api.`object`(a.requireApi().rpc("market_chat_send",obj("p_thread",t,"p_text",words,"p_key",key),true))
   if(!InboxPolicy.confirmed(v,t,scope,words))throw IOException("Message uncertain");a.requireApi().clearCheckout(slot);v
  },{v->
   if(!owner.equals(a.email,true)||scope!=a.role||!InboxPolicy.confirmed(v,t,scope,words)){a.status("মেসেজ নিশ্চিত হয়নি। একই লেখা দিয়ে retry করুন।");return@task}
   a.thread=v.optString("thread_id");a.composer?.let{if(words==it.text.toString().trim())it.setText("")}
   a.inboxMessages=InboxPolicy.merge(a.inboxMessages,JSONArray().put(v));paintTimeline(true,false);a.status(if(a.admin())"Human reply saved."else "মেসেজ সেভ হয়েছে। AI scheduled reply / Human support।");refreshChat(false)
  },{e->if(e is MainActivity.PendingCheckoutException){a.status("আগের মেসেজ এখনও নিশ্চিত নয়। একই লেখা দিয়ে retry করুন, অথবা Inbox দেখে guard reset করুন।");return@task};a.toast(Api.friendly(e));a.status("মেসেজ নিশ্চিত হয়নি। একই লেখা দিয়ে আবার চেষ্টা করলে একই request key থাকবে।")})
 }
}
