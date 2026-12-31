package com.salessathi.market.qa

import android.app.Activity
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.text.InputFilter
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.inputmethod.InputMethodManager
import android.widget.*
import java.util.LinkedHashMap

/** Shared native shell, layout, accessible controls and role-aware navigation. */
abstract class MarketActivityShell : Activity() {
    companion object {
        const val ORANGE=0xffef651c.toInt()
        const val DEEP=0xffd94b0e.toInt()
        const val DARK=0xff172437.toInt()
        const val TEXT=0xff192638.toInt()
        const val MUTED=0xff657184.toInt()
        const val BG=0xfff5f6f8.toInt()
        const val WHITE=0xffffffff.toInt()
        const val RED=0xffa91d2f.toInt()
        const val LINE=0xffe5e7eb.toInt()
        const val SECONDARY=0xfffff0e5.toInt()
        const val CHAT_GREEN=0xff168352.toInt()
        const val M=LinearLayout.LayoutParams.MATCH_PARENT
        const val W=LinearLayout.LayoutParams.WRAP_CONTENT
    }
    @JvmField var root:LinearLayout?=null
    @JvmField var content:LinearLayout?=null
    @JvmField var scroll:ScrollView?=null
    @JvmField var status:TextView?=null
    @JvmField var progress:ProgressBar?=null
    @JvmField var screen="store"
    @JvmField var role=""
    @JvmField var epoch=0
    @JvmField var busy=false
    @JvmField val cart=LinkedHashMap<Long,Int>()
    abstract fun seller()
    abstract fun store()
    abstract fun cart()
    abstract fun inbox()
    abstract fun account()

    fun dp(v:Float)=Math.round(v*resources.displayMetrics.density)
    fun buyer()=role=="buyer"
    fun admin()=role=="admin"
    fun signed()=buyer()||admin()
    fun bg(color:Int,r:Int)=GradientDrawable().apply{setColor(color);cornerRadius=dp(r.toFloat()).toFloat()}
    fun outlined(color:Int,r:Int,stroke:Int)=bg(color,r).apply{setStroke(dp(1f),stroke)}
    fun col()=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL}
    fun row()=LinearLayout(this).apply{orientation=LinearLayout.HORIZONTAL;gravity=Gravity.CENTER_VERTICAL}
    fun section(parent:LinearLayout,v:View){
        parent.addView(v,LinearLayout.LayoutParams(M,W).apply{setMargins(0,0,0,dp(10f))})
    }
    fun text(p:LinearLayout,s:String?,size:Int,color:Int,bold:Boolean):TextView {
        val t=TextView(this).apply{text=s;textSize=size.toFloat();setTextColor(color);setLineSpacing(dp(2f).toFloat(),1f);if(bold)setTypeface(null,Typeface.BOLD)}
        p.addView(t,LinearLayout.LayoutParams(M,W));return t
    }
    fun btn(title:String,primary:Boolean,action:Runnable):Button=Button(this).apply{
        isAllCaps=false;text=title;textSize=14f;setTextColor(if(primary)WHITE else DEEP)
        background=RippleDrawable(ColorStateList.valueOf(0x22000000),bg(if(primary)ORANGE else SECONDARY,6),null)
        minimumHeight=dp(48f);minHeight=dp(48f);setPadding(dp(9f),dp(7f),dp(9f),dp(7f))
        setOnClickListener{if(!busy)action.run()else toast("অপেক্ষা করুন…")}
    }
    fun button(parent:LinearLayout,title:String,primary:Boolean,action:Runnable)=section(parent,btn(title,primary,action))
    fun weighted(p:LinearLayout,v:View){
        p.addView(v,LinearLayout.LayoutParams(0,W,1f).apply{setMargins(dp(3f),dp(2f),dp(3f),dp(2f))})
    }
    fun card(p:LinearLayout):LinearLayout {
        val c=col().apply{setPadding(dp(16f),dp(14f),dp(16f),dp(14f));background=outlined(WHITE,12,LINE)}
        section(p,c);return c
    }
    fun input(parent:LinearLayout,label:String,hint:String,type:Int,max:Int):EditText {
        text(parent,label,13,MUTED,true)
        val e=EditText(this).apply{
            this.hint=hint;textSize=16f;setSingleLine(true);inputType=type;filters=arrayOf(InputFilter.LengthFilter(max))
            setPadding(dp(12f),dp(8f),dp(12f),dp(8f));minHeight=dp(48f);setTextColor(TEXT);setHintTextColor(MUTED);background=outlined(WHITE,8,0xffd9dfe7.toInt())
        }
        section(parent,e);return e
    }
    fun `val`(e:EditText)=e.text.toString().trim{it<=' '}
    fun toast(s:String?)=Toast.makeText(this,s,Toast.LENGTH_LONG).show()
    fun hideKeyboard(){
        currentFocus?.let{v->(getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(v.windowToken,0);v.clearFocus()}
    }
    fun base(page:String,title:String){
        screen=page;epoch++;setContentView(R.layout.market_shell)
        val shell=findViewById<LinearLayout>(R.id.market_root);root=shell
        content=findViewById(R.id.market_content);scroll=findViewById(R.id.market_scroll)
        progress=findViewById(R.id.market_progress);status=findViewById(R.id.market_status)
        shell.setOnApplyWindowInsetsListener{v,i->
            if(Build.VERSION.SDK_INT>=30){val x=i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout());v.setPadding(x.left,x.top,x.right,x.bottom)}
            else v.setPadding(i.systemWindowInsetLeft,i.systemWindowInsetTop,i.systemWindowInsetRight,i.systemWindowInsetBottom)
            i
        }
        shell.requestApplyInsets()
        val top=findViewById<LinearLayout>(R.id.top_header)
        val branding=row()
        val logo=TextView(this).apply{text="S";textSize=25f;setTextColor(ORANGE);setTypeface(null,Typeface.BOLD);gravity=Gravity.CENTER;background=bg(WHITE,10)}
        branding.addView(logo,LinearLayout.LayoutParams(dp(36f),dp(36f)))
        val word=col().apply{setPadding(dp(9f),0,0,0)}
        text(word,"salessathi",23,WHITE,true).letterSpacing=-.04f
        text(word,"M A R K E T",9,0xffffe3cd.toInt(),true)
        branding.addView(word,LinearLayout.LayoutParams(0,W,1f))
        val currency=TextView(this).apply{text="BDT · ৳";textSize=12f;setTextColor(WHITE)}
        branding.addView(currency,LinearLayout.LayoutParams(W,W));section(top,branding)
        if(page=="chat"||page=="threads"){
            top.background=GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,intArrayOf(0xff5dbb82.toInt(),0xff2b8669.toInt()))
            shell.setBackgroundColor(0xffedf3e8.toInt())
        }
        text(top,title,19,WHITE,true)
        progress?.visibility=if(busy)View.VISIBLE else View.GONE
        val bar=findViewById<LinearLayout>(R.id.bottom_nav)
        val navigation=page !in setOf("seller_coupon","seller_editor","seller_variant","login","checkout","chat","product")
        bar.visibility=if(navigation)View.VISIBLE else View.GONE
        if(navigation){
            if(admin())nav(bar,"▤","Seller Center",page=="seller",Runnable{seller()})
            nav(bar,"⌂","দোকান",page=="store",Runnable{store()})
            if(!admin()){val units=CartPolicy.units(cart);nav(bar,"▣","কার্ট"+if(units>0)" · $units"else "",page=="cart",Runnable{cart()})}
            if(!admin()||page!="seller")nav(bar,"✉","ইনবক্স",page=="threads",Runnable{inbox()})
            nav(bar,"◉",if(signed())"অ্যাকাউন্ট"else "লগইন",page in setOf("account","orders","wishlist"),Runnable{account()})
        }
    }
    fun nav(parent:LinearLayout,icon:String,label:String,selected:Boolean,action:Runnable){
        val b=TextView(this).apply{
            text="$icon\n$label";setTextColor(if(selected)DEEP else MUTED);textSize=12f;gravity=Gravity.CENTER
            minHeight=dp(52f);setPadding(dp(3f),dp(4f),dp(3f),dp(4f));setTypeface(null,if(selected)Typeface.BOLD else Typeface.NORMAL)
            background=RippleDrawable(ColorStateList.valueOf(0x22ef651c),bg(if(selected)SECONDARY else WHITE,8),null)
            contentDescription=label;isSelected=selected;isFocusable=true;setOnClickListener{if(!busy)action.run()else toast("অপেক্ষা করুন…")}
        }
        weighted(parent,b)
    }
    fun status(s:String){status?.let{it.text=s;it.visibility=if(s.isEmpty())View.GONE else View.VISIBLE}}
    fun busy(b:Boolean){busy=b;progress?.visibility=if(b)View.VISIBLE else View.GONE}
}
