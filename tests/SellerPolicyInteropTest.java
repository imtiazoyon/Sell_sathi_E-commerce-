package com.salessathi.market.qa;

import org.json.JSONArray;
import org.json.JSONObject;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/** The same Java caller runs against Stage 8 bytecode and Stage 13 Kotlin. */
public final class SellerPolicyInteropTest {
    private static void check(boolean ok, String label) {
        if (!ok) throw new AssertionError(label);
    }

    public static void main(String[] args) throws Exception {
        String id = "12345678-1234-4123-8123-123456789abc", t = "2026-01-01T00:00:00Z";
        JSONObject message = new JSONObject().put("id", 7).put("sender_role", "buyer").put("body", "Fixture")
                .put("sent_at", t).put("thread_id", id);
        check(InboxPolicy.ROLES.contains("ai") && InboxPolicy.OUTCOMES.contains("connection_lost")
                && InboxPolicy.uuid(id.toUpperCase()) && !InboxPolicy.uuid(null), "JVM set fields and UUID boundary");
        check(InboxPolicy.threadMatches(id, message, false) && !InboxPolicy.threadMatches(null, message, false)
                && InboxPolicy.threadMatches(null, null, true), "thread scope");
        check(InboxPolicy.confirmed(message, id, "buyer", "Fixture")
                && !InboxPolicy.confirmed(message, id, "admin", "Fixture")
                && !InboxPolicy.confirmed(message, UUID.randomUUID().toString(), "buyer", "Fixture"), "message receipt");
        JSONObject ai = new JSONObject(message.toString()).put("id", 8).put("sender_role", "ai");
        check(InboxPolicy.outgoing(ai, "admin", false) && !InboxPolicy.outgoing(ai, "buyer", false), "AI seller alignment");
        JSONObject human = new JSONObject().put("id", id).put("sent_at", t).put("outcome", "ended")
                .put("direction", "admin").put("kind", "human").put("duration_seconds", 61).put("private", "omit");
        JSONArray calls = InboxPolicy.calls(null, new JSONArray().put(human));
        JSONObject projected = calls.getJSONObject(0);
        check(projected.length() == 6 && !projected.has("private") && InboxPolicy.outgoing(projected, "admin", true)
                && !InboxPolicy.outgoing(projected, "buyer", true) && InboxPolicy.duration(projected).equals("1:01"), "private call projection");
        check(InboxPolicy.duration(new JSONObject().put("duration_seconds", 301)).equals("সময় অজানা")
                && InboxPolicy.instant(null) == null, "duration and date boundaries");
        List<JSONObject> ordered = InboxPolicy.timeline(new JSONArray().put(ai).put(message), calls);
        check(ordered.get(0).optLong("id") == 7 && ordered.get(1).optLong("id") == 8 && ordered.get(2).optString("id").equals(id), "timeline ties");
        ordered.clear();
        check(calls.length() == 1, "mutable detached timeline");

        JSONObject product = new JSONObject().put("id", 42).put("revision", 9).put("active", true).put("stock", 3)
                .put("title", "Fixture").put("price", 50).put("category", "Sample").put("variant_family", "Group").put("variant_size", "M");
        JSONArray catalog = new JSONArray().put(product);
        String link = "https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/?product=42";
        ai.put("body", "See " + link + " and " + link);
        check(InboxPolicy.links(ai, catalog).equals(Arrays.asList(42L)), "trusted active product dedup");
        ai.put("body", "https://evil.invalid/" + link + " " + link + "&X=1");
        check(InboxPolicy.links(ai, catalog).isEmpty(), "malformed and embedded links remain plain");
        check(SellerCatalogPolicy.row(product) && !SellerCatalogPolicy.row(null)
                && !SellerCatalogPolicy.row(new JSONObject(product.toString()).put("deleted_at", t)), "catalog row guard");
        check(!SellerCatalogPolicy.same(product, new JSONObject(product.toString()).put("stock", 4)), "stock CAS");
        JSONObject fields = new JSONObject().put("title", "Changed");
        JSONObject bulk = SellerCatalogPolicy.bulk(product, fields);
        check(bulk.getLong("revision") == 9 && bulk.getInt("expected_stock") == 3 && bulk.getLong("id") == 42
                && fields.length() == 1, "bulk exact revision and detached form");
        check(SellerCatalogPolicy.variants("Group", "M", "") && !SellerCatalogPolicy.variants("", "M", "")
                && !SellerCatalogPolicy.variants("Group", "\t", "Red"), "variant constraints");
        check(SellerCatalogPolicy.valid("\u00A0", "Category", "", 1, 0)
                && !SellerCatalogPolicy.valid(" \t ", "Category", "", 1, 0), "Java trim boundary");
        check(SellerCatalogPolicy.duplicate(catalog, 43, "GROUP", "m", "") && !SellerCatalogPolicy.duplicate(catalog, 42, "Group", "M", ""), "exact duplicate variant");
        check(SellerCatalogPolicy.ack(new JSONObject().put("product_id", 42).put("deleted", true), 42, "product_delete")
                && !SellerCatalogPolicy.ack(new JSONObject().put("product_id", 42).put("deleted", "true"), 42, "product_delete"), "typed delete receipt");

        JSONObject order = new JSONObject().put("id", 5).put("status", "confirmed").put("fulfillment_version", 1)
                .put("fulfillment_status", "delivered").put("paid", true).put("created_at", t)
                .put("total", 100).put("discount_amount", 10).put("delivery_fee", 60).put("refund_status", "none");
        check(OrderPolicy.STEPS.length == 5 && OrderPolicy.total(order) == 150
                && OrderPolicy.invoice(order).contains("Demo total: BDT 150"), "historic COD invoice");
        check(OrderPolicy.buyerAction(order, "request_return") && !OrderPolicy.buyerAction(order, "buyer_cancel")
                && OrderPolicy.step(order) == 4, "buyer action");
        try { OrderPolicy.total(new JSONObject().put("total", Long.MAX_VALUE).put("delivery_fee", 1)); throw new AssertionError("Overflow accepted"); }
        catch (ArithmeticException expected) {}
        JSONObject returned = new JSONObject(order.toString()).put("fulfillment_status", "return_requested");
        check(SellerOrderPolicy.eligible(returned, "receive_return", Boolean.FALSE)
                && !SellerOrderPolicy.eligible(returned, "receive_return", null)
                && !SellerOrderPolicy.same(returned, order), "explicit return and stale order");
        JSONObject params = SellerOrderPolicy.params(5, "receive_return", false);
        check(params.getLong("order_id") == 5 && params.opt("restock") instanceof Boolean && !params.getBoolean("restock"), "typed return receipt");
        try { SellerOrderPolicy.params(5, "confirm", true); throw new AssertionError("Unrelated restock accepted"); }
        catch (IllegalArgumentException expected) {}
        check(SellerPolicy.amount(new JSONObject().put("total", "100"), "total") == 0 && SellerPolicy.amount(null, "total") == 0
                && SellerPolicy.itemNet(order) == 90 && SellerPolicy.due(order) == 150, "exact numeric accounting");
        SellerPolicy.Analytics a = new SellerPolicy.Analytics();
        a.net = 1; a.datedPaid = 2;
        a.days.add(new SellerPolicy.Day(SellerPolicy.date(t)));
        SellerPolicy.Sku sku = new SellerPolicy.Sku(42, "Fixture"); sku.units = 2; a.top.add(sku);
        check(a.avg() == 1 && a.days.get(0).date.toString().equals("2026-01-01")
                && a.top.get(0).units == 2 && a.top.get(0).id == 42, "nested Java fields, mutability and rounding");

        JSONObject summary = new JSONObject().put("id", id).put("buyer_name", "Fixture")
                .put("last_role", "buyer").put("unread_count", 2).put("last_read_message_id", 5)
                .put("last_buyer_message_id", 100).put("ai_wait_until", "2026-01-01T00:00:01Z");
        check(SellerInboxPolicy.through(new JSONArray().put(ai).put(message), summary, 0) == 7, "visible-only watermark");
        check(!SellerInboxPolicy.ack(new JSONObject().put("last_read_message_id", 6).put("unread_count", 2), 7)
                && SellerInboxPolicy.priority(summary, Instant.parse(t)).contains("1s"), "receipt and priority");
        check(SellerInboxPolicy.conversations(new JSONArray().put(summary).put(summary)) == 1, "deduped unread conversation");

        JSONObject coupon = new JSONObject().put("code", "TEST10").put("kind", "percent").put("value", 10)
                .put("min_subtotal", 0).put("max_discount", JSONObject.NULL).put("starts_on", "2026-01-01")
                .put("ends_on", "2027-01-02").put("max_uses", 10).put("per_buyer_limit", 1).put("active", true).put("revision", 0);
        check(SellerSettingsPolicy.COUPON.length == 11 && SellerSettingsPolicy.AUDIT.contains("coupon_save")
                && SellerSettingsPolicy.coupon(coupon) && SellerSettingsPolicy.fields(coupon).isNull("max_discount"), "coupon fields and 366-day bound");
        check(!SellerSettingsPolicy.coupon(new JSONObject(coupon.toString()).put("ends_on", "2027-01-03"))
                && !SellerSettingsPolicy.coupon(new JSONObject(coupon.toString()).put("value", "10")), "invalid date and numeric type");
        check(SellerSettingsPolicy.digits("১২৩-45") .equals("123-45") && SellerSettingsPolicy.integer(null, 0, 10) == -1,
                "Bangla digits and null numeric input");
        System.out.println("PASS Kotlin seller Java interop: exact receipt/thread, call metadata, catalog CAS, COD/history, mutable nested accounting fields, read watermark and bounded coupon");
    }
}
