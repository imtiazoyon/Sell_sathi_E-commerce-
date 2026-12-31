package com.salessathi.market.qa

import android.app.AlertDialog
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.View
import android.widget.*
import org.json.*
import java.util.UUID
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.RED

/** Private buyer sample addresses and autofill-disabled form. */
class MarketAddressScreen(private val a:MainActivity){
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun obj(vararg p:Any?)=Api.obj(*p)
 private fun content()=requireNotNull(a.content)
 @Throws(Exception::class)
 fun read():JSONArray{val rows=Api.arr(a.requireApi().rpc("account_saved_addresses",obj(),true));AddressPolicy.list(rows);return rows}
 fun show(){
  if(!a.buyer())return;a.base("addresses","Saved sample addresses");val content=content()
  a.button(content,"← Account",false,a::account);a.text(content,"সর্বোচ্চ ৫টি নমুনা ঠিকানা। এগুলো শুধু আপনার buyer account এর জন্য, কোনো সত্যিকারের ডেলিভারি নয়।",14,MUTED,false)
  a.task(::read,{all->
   val saved=AddressPolicy.list(all);a.text(content,"${saved.size} / 5 saved",14,DEEP,true)
   if(saved.isEmpty())a.text(content,"কোনো নমুনা ঠিকানা নেই।",15,MUTED,false)
   for(record in saved){val c=a.card(content);a.text(c,str(record,"label"),18,TEXT,true);val d=record.optJSONObject("address")
    a.text(c,str(d,"name")+" · "+str(d,"phone"),14,TEXT,false);a.text(c,str(d,"street")+", "+str(d,"area")+", "+str(d,"district")+" "+str(d,"postal"),14,MUTED,false)
    if(str(d,"notes").isNotEmpty())a.text(c,str(d,"notes"),13,MUTED,false)
    val actions=a.row();a.weighted(actions,a.btn("Edit",false){editor(record,false,saved)})
    a.weighted(actions,a.btn("Delete",false){AlertDialog.Builder(a).setTitle("Saved address মুছে ফেলবেন?").setMessage("পুরোনো order বদলাবে না।").setNegativeButton("না",null).setPositiveButton("হ্যাঁ"){_,_->a.task({a.requireApi().rpc("account_saved_address_change",obj("p_action","delete","p_id",str(record,"id"),"p_revision",record.optInt("revision"),"p_label",null,"p_address",null),true)},{a.toast("ঠিকানা মুছে গেছে।");show()},{a.toast("ঠিকানা বদলেছে বা সংযোগে সমস্যা। Refresh করে যাচাই করুন।");show()})}.show()});a.section(c,actions)
   }
   if(saved.size<5)a.button(content,"+ Add sample address",true){editor(null,true,saved)}else a.text(content,"৫টি ঠিকানা আছে। নতুনটি যোগ করার আগে একটি সরান।",14,MUTED,false);a.button(content,"Refresh",false,::show)
  },{a.text(content,"ঠিকানা লোড করা যায়নি।",14,RED,true);a.button(content,"Retry",true,::show)})
 }
 fun editor(record:JSONObject?,create:Boolean,existing:List<JSONObject>){
  if(!a.buyer()||(create&&existing.size>=5)||(!create&&!AddressPolicy.record(record)))return
  val id=if(create)UUID.randomUUID().toString()else str(record,"id");val revision=if(create)0 else record!!.optInt("revision")
  a.base("address_editor",if(create)"Add sample address"else "Edit sample address");val c=a.card(content());a.text(c,"শুধু নমুনা তথ্য দিন।",14,MUTED,false)
  val label=a.input(c,"Address label","Demo home",InputType.TYPE_CLASS_TEXT,40);label.isSaveEnabled=false;label.importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO;if(!create)label.setText(str(record,"label"))
  val fields=MarketAddressFields(a,c,if(create)null else record!!.optJSONObject("address"))
  a.button(c,"Save sample address",true){
   a.hideKeyboard();val l=a.`val`(label);val value=fields.values()
   if(!AddressPolicy.label(l)||!AddressPolicy.valid(value)){a.toast("নাম, 01XXXXXXXXX, জেলা, ঠিকানা ও label যাচাই করুন।");return@button}
   for(x in existing)if(id!=str(x,"id")&&l.equals(str(x,"label"),true)){a.toast("এই label আগে থেকেই আছে।");return@button}
   a.task({a.requireApi().rpc("account_saved_address_change",obj("p_action",if(create)"create"else "update","p_id",id,"p_revision",revision,"p_label",l,"p_address",value),true)},{a.toast("নমুনা ঠিকানা সংরক্ষিত হয়েছে।");show()},{e->a.status(Api.friendly(e));a.toast("ঠিকানা সংরক্ষণ নিশ্চিত হয়নি। একই draft retry করুন, অথবা ফিরে Refresh করে যাচাই করুন।")})
  };a.button(c,"Cancel",false,::show)
 }
}
open class MarketAddressFields(private val a:MainActivity,c:LinearLayout,initial:JSONObject?){
 @JvmField val name=a.input(c,"Recipient name","Test customer",InputType.TYPE_CLASS_TEXT,100)
 @JvmField val phone=a.input(c,"Mobile","01XXXXXXXXX",InputType.TYPE_CLASS_PHONE,11)
 @JvmField val district=Spinner(a)
 @JvmField val area:EditText
 @JvmField val street:EditText
 @JvmField val postal:EditText
 @JvmField val notes:EditText
 @JvmField var onDistrict=Runnable{}
 @JvmField var onChange=Runnable{}
 @JvmField var fillInProgress=false
 init{
  a.text(c,"District",14,MUTED,true);val options=mutableListOf("জেলা নির্বাচন করুন");options.addAll(MainActivity.DISTRICTS);district.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,options);a.section(c,district)
  area=a.input(c,"Upazila / Thana / Area","Test area",InputType.TYPE_CLASS_TEXT,100);street=a.input(c,"House / Road / Full address","Test address",InputType.TYPE_CLASS_TEXT,250);street.setSingleLine(false);street.minLines=2
  postal=a.input(c,"Postal code (optional)","0000",InputType.TYPE_CLASS_NUMBER,4);notes=a.input(c,"Delivery instructions (optional)","Sample only",InputType.TYPE_CLASS_TEXT,200)
  for(e in listOf(name,phone,area,street,postal,notes)){e.isSaveEnabled=false;e.importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO;e.addTextChangedListener(object:TextWatcher{override fun beforeTextChanged(s:CharSequence?,st:Int,c:Int,after:Int){};override fun afterTextChanged(s:Editable?){};override fun onTextChanged(s:CharSequence?,st:Int,before:Int,count:Int){if(!fillInProgress)onChange.run()}})}
  district.isSaveEnabled=false;district.onItemSelectedListener=object:AdapterView.OnItemSelectedListener{private var previous="";override fun onNothingSelected(parent:AdapterView<*>?){};override fun onItemSelected(parent:AdapterView<*>?,view:View?,i:Int,id:Long){val next=districtName();if(previous!=next){previous=next;if(!fillInProgress)onChange.run()};onDistrict.run()}}
  if(initial!=null)fill(initial)
 }
 fun districtName()=if(district.selectedItemPosition<=0)""else district.selectedItem.toString()
 fun values()=Api.obj("name",a.`val`(name),"phone",a.`val`(phone),"district",districtName(),"area",a.`val`(area),"street",a.`val`(street),"postal",a.`val`(postal),"notes",a.`val`(notes))
 fun fill(value:JSONObject?){fillInProgress=true;name.setText(MainActivity.str(value,"name"));phone.setText(MainActivity.str(value,"phone"));area.setText(MainActivity.str(value,"area"));street.setText(MainActivity.str(value,"street"));postal.setText(MainActivity.str(value,"postal"));notes.setText(MainActivity.str(value,"notes"));district.setSelection(MainActivity.DISTRICTS.indexOf(MainActivity.str(value,"district"))+1);fillInProgress=false;onDistrict.run()}
 fun watch(listener:Runnable){onChange=listener}
}
