package com.salessathi.market.qa

import android.graphics.Canvas
import android.graphics.Paint
import android.view.Gravity
import android.view.View
import android.widget.*
import java.time.Instant
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.CHAT_GREEN
import com.salessathi.market.qa.MarketActivityShell.Companion.WHITE
import com.salessathi.market.qa.MarketActivityShell.Companion.LINE
import com.salessathi.market.qa.MarketActivityShell.Companion.ORANGE
import com.salessathi.market.qa.MarketActivityShell.Companion.M
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Seller-only dashboard, tabs and dated recorded-sale analytics. */
class MarketSellerDashboard(private val a:MainActivity){
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun money(n:Long)=MainActivity.money(n)
 fun show(){
  if(!a.admin()||!a.requireApi().hasSession()){if(!a.signed())a.requireLogin("account")else a.toast("Seller access required.");return}
  refresh()
 }
 fun refresh(){
  if(!a.admin())return;val owner=a.email;a.base("seller","SalesSathi Seller Center");a.text(requireNotNull(a.content),"Seller data যাচাই করা হচ্ছে…",14,MUTED,false)
  a.task({Api.`object`(a.requireApi().rpc("account_snapshot",Api.obj(),true))},{r->
   if(!SellerPolicy.admin(r,owner)){a.resetAccount();a.login("login");a.toast("Verified seller required.");return@task};a.applySnapshot(r);render()
  },{a.status("Seller snapshot সাময়িকভাবে পাওয়া যায়নি।");val content=a.content?:return@task;a.button(content,"Retry",true,::refresh);a.button(content,"Account",false,a::account)})
 }
 fun metricPair(parent:LinearLayout,left:String,lv:String,right:String,rv:String){
  val r=a.row();for((label,value)in listOf(left to lv,right to rv)){val tile=a.col();tile.setPadding(dp(12),dp(10),dp(12),dp(10));tile.background=a.outlined(WHITE,10,LINE);a.text(tile,label,12,MUTED,true);a.text(tile,value,20,TEXT,true);a.weighted(r,tile)};a.section(parent,r)
 }
 fun render(){
  if(!a.admin()||!SellerPolicy.admin(a.sellerSnapshot,a.email))return
  a.base("seller","SalesSathi Seller Center");val content=requireNotNull(a.content);val h=a.card(content)
  a.text(h,"Manage catalog, orders and customer support",16,TEXT,true);a.text(h,"Verified seller · Preview only",13,MUTED,false)
  a.sellerUnread=a.text(h,SellerInboxPolicy.conversations(a.sellerThreads).toString()+" unread conversations · updates while foreground",13,CHAT_GREEN,true)
  val shortcuts=a.row();a.weighted(shortcuts,a.btn("Open storefront",false,a::store));a.weighted(shortcuts,a.btn("Inbox",true,a::inbox));a.section(h,shortcuts)
  val more=a.row();a.weighted(more,a.btn("Refresh data",false,::refresh));a.weighted(more,a.btn("Logout",false,a::askLogout));a.section(h,more)
  val m=SellerPolicy.metrics(requireNotNull(a.sellerSnapshot));metricPair(content,"Active products",m[0].toString(),"Stock units",m[1].toString());metricPair(content,"Pending orders",m[2].toString(),"Recorded order value (preview)",money(m[3]))
  val horizontal=HorizontalScrollView(a).apply{isHorizontalScrollBarEnabled=false};val tabs=a.row()
  val names=arrayOf("Products","Orders","Analytics","Coupons","Quick actions","Maintenance");val values=arrayOf("products","orders","analytics","coupons","agent","maintenance")
  for(i in names.indices){val value=values[i];val b=a.btn(names[i],a.sellerTab==value){a.sellerTab=value;render()};tabs.addView(b,LinearLayout.LayoutParams(W,dp(48)))}
  horizontal.addView(tabs);a.section(content,horizontal)
  when(a.sellerTab){
   "analytics"->analytics()
   "orders"->{val p=a.card(content);a.text(p,"Orders",20,TEXT,true);a.text(p,"All seller orders are preview records.",14,MUTED,false);a.button(p,"Open seller orders",true,a::orders)}
   "products"->a.sellerCatalog();"coupons"->a.couponsView();"agent"->a.quickActions();"maintenance"->a.sitePreview(a.heroTitle,a.heroSubtitle,a.announcement,a.maintenance)
  }
 }
 fun analytics(){
  val p=a.card(requireNotNull(a.content));a.text(p,"Market analytics",20,TEXT,true)
  val report=SellerPolicy.analytics(requireNotNull(a.sellerSnapshot),a.sellerDays,Instant.now())
  a.text(p,"Preview statistics · Asia/Dhaka · "+report.days.first().date+" to "+report.days.last().date+" · today may be partial",12,MUTED,false)
  val periods=a.row();for(d in intArrayOf(7,30,90))a.weighted(periods,a.btn("$d days",d==a.sellerDays){a.sellerDays=d;render()});a.section(p,periods)
  metricPair(p,"Orders created",report.orders.toString(),"Delivered (of created)",report.delivered.toString())
  metricPair(p,"Cancelled / returned","${report.cancelled} / ${report.returned}","Dated paid orders",report.datedPaid.toString())
  metricPair(p,"Gross merchandise",money(report.gross),"Coupon discounts",money(report.discount));metricPair(p,"Net merchandise sales",money(report.net),"Delivery fees recorded",money(report.delivery))
  metricPair(p,"Demo COD/payment total",money(report.collected),"Avg net paid order",money(report.avg()));metricPair(p,"Refunds recorded",money(report.refunds),"All pending demo refunds",money(report.refundPending))
  if(report.undatedPaid>0)a.text(p,"${report.undatedPaid} legacy paid order(s), "+money(report.undatedNet)+" net value, no known payment date. Excluded from dated sales.",13,DEEP,true)
  a.text(p,"Daily net merchandise sales",18,TEXT,true);a.text(p,"Payment date, not order date; cancelled/returned excluded, fees/refunds separate. Not real revenue.",13,MUTED,false)
  val chart=object:View(a){
   private val brush=Paint(Paint.ANTI_ALIAS_FLAG)
   override fun onDraw(c:Canvas){super.onDraw(c);val max=maxOf(1L,report.days.maxOf{it.net});val w=width.toFloat()/report.days.size;val bottom=(height-dp(6)).toFloat()
    brush.color=LINE;c.drawLine(0f,bottom,width.toFloat(),bottom,brush);brush.color=ORANGE
    for(i in report.days.indices){val hh=(report.days[i].net.toDouble()/max*(bottom-dp(6))).toFloat();if(hh>0)c.drawRect(i*w+w*.15f,bottom-hh,(i+1)*w-w*.15f,bottom,brush)}
   }
  };chart.contentDescription="Daily net recorded preview sales chart. Open daily data for exact values.";p.addView(chart,LinearLayout.LayoutParams(M,dp(125)))
  val axis=a.row();val first=TextView(a).apply{text=report.days.first().date.toString();setTextColor(MUTED)};val last=TextView(a).apply{text=report.days.last().date.toString();setTextColor(MUTED);gravity=Gravity.END};a.weighted(axis,first);a.weighted(axis,last);a.section(p,axis)
  val data=a.col();data.visibility=View.GONE;a.button(p,"Daily data ▾",false){data.visibility=if(data.visibility==View.GONE)View.VISIBLE else View.GONE}
  for(d in report.days.asReversed())a.text(data,"${d.date} · Orders ${d.orders} · Net "+money(d.net)+" · Recorded "+money(d.collected)+" · Refund "+money(d.refunds),13,TEXT,false);a.section(p,data)
  a.text(p,"Top paid SKUs",18,TEXT,true);a.text(p,"Gross item value before order-wide coupon; based on dated paid orders.",13,MUTED,false)
  if(report.top.isEmpty())a.text(p,"No dated, paid product sales in this period.",14,MUTED,false)
  for(r in report.top)a.text(p,"#${r.id} · ${r.title} · ${r.units} paid units · "+money(r.gross),14,TEXT,false)
  a.text(p,"Low stock now",18,TEXT,true);a.text(p,"Active items with 5 or fewer units; not a demand forecast.",13,MUTED,false)
  if(report.low.isEmpty())a.text(p,"No active item with 5 or fewer units.",14,MUTED,false)
  for(r in report.low)a.text(p,"#${r.id} · ${r.title} · Stock ${r.stock} · ${r.units} dated paid units",14,TEXT,false)
 }
}
