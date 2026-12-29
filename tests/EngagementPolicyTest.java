package com.salessathi.market.qa;
import org.json.*;
final class EngagementPolicyTest {
 static void check(boolean b,String label){if(!b)throw new AssertionError(label);}
 public static void main(String[] args)throws Exception{
  JSONObject eligible=new JSONObject("{\"eligible_orders\":[8,9,8,-1,3.5,\"x\",null]}");
  check(EngagementPolicy.eligible(eligible).size()==2,"eligible deduplicated");
  check(EngagementPolicy.reviewValid(4,8,5,"quality",eligible),"eligible review");
  check(!EngagementPolicy.reviewValid(4,1,5,"quality",eligible)&&!EngagementPolicy.reviewValid(4,8,0,"quality",eligible)&&!EngagementPolicy.reviewValid(4,8,6,"quality",eligible)&&!EngagementPolicy.reviewValid(4,8,4,"arbitrary",eligible),"unverified or invalid review");
  check(!EngagementPolicy.reviewValid(4,8,5,"quality",new JSONObject("{\"eligible_orders\":[]}")),"stale duplicate or return");
  check(EngagementPolicy.sameBuyer("a@example.test",new JSONObject("{\"role\":\"buyer\",\"email\":\"A@example.test\"}"))&&!EngagementPolicy.sameBuyer("a@example.test",new JSONObject("{\"role\":\"admin\",\"email\":\"a@example.test\"}"))&&!EngagementPolicy.sameBuyer("a@example.test",new JSONObject("{\"role\":\"buyer\",\"email\":\"b@example.test\"}")),"role and account");
  check(EngagementPolicy.validRating(new JSONObject("{\"count\":1,\"average\":4.5}"))&&!EngagementPolicy.validRating(new JSONObject("{\"count\":0,\"average\":5}"))&&!EngagementPolicy.validRating(new JSONObject("{\"count\":2,\"average\":6}")),"aggregate actual score only");
  check(EngagementPolicy.acknowledged(new JSONObject("{\"saved\":true,\"product_id\":4}"),4,true)&&!EngagementPolicy.acknowledged(new JSONObject("{\"saved\":true,\"product_id\":5}"),4,true)&&!EngagementPolicy.acknowledged(new JSONObject("{\"saved\":\"true\",\"product_id\":4}"),4,true),"acknowledge exact SKU and boolean");
  JSONArray catalog=new JSONArray("[{\"id\":4,\"active\":true,\"stock\":0},{\"id\":5,\"active\":false},{\"id\":6,\"active\":true}]");
  check(EngagementPolicy.shownWishlist(new JSONArray("[{\"id\":4},{\"id\":4},{\"id\":5},{\"id\":999}]"),catalog).size()==1,"visible saved SKU only; sold-out remains");
  System.out.println("EngagementPolicyTest: 8 groups passed");
 }
}
