package com.salessathi.market.qa;

import org.json.JSONArray;
import org.json.JSONObject;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;

/** These same Java callers also run against the pre-migration policy classes. */
public final class ShoppingPolicyInteropTest {
    private static void check(boolean ok, String description) {
        if (!ok) throw new AssertionError(description);
    }

    public static void main(String[] args) throws Exception {
        check(!AuthPolicy.validSnapshot(null, "a@example.invalid") && !AuthPolicy.validPassword(null, false)
                && !AuthPolicy.revoked(503, null), "null and transient auth values");
        check(AuthPolicy.refreshNeeded(60, 0, false) && !AuthPolicy.refreshNeeded(61, 0, false),
                "exact refresh boundary");

        String unicode = "\uD83D\uDE00";
        JSONObject addr = new JSONObject().put("name", unicode + "A").put("phone", "01300000000")
                .put("district", "Dhaka").put("area", "Test area").put("street", "Test road").put("postal", "").put("notes", "");
        check(AddressPolicy.length(unicode) == 1 && AddressPolicy.valid(addr), "Unicode code point length");
        check(AddressPolicy.str(new JSONObject().put("x", " \tA\u00A0 "), "x").equals("A\u00A0"),
                "legacy Java trim boundary");
        check(AddressPolicy.DISTRICTS.length == 64 && AddressPolicy.fee(null) == -1
                && AddressPolicy.fee("Dhaka") == 60 && AddressPolicy.fee("Sylhet") == 120, "district allowlist and preview fee");
        JSONObject chosen = new JSONObject().put("id", UUID.randomUUID().toString()).put("label", "Sample")
                .put("revision", 1).put("address", addr);
        check(AddressPolicy.current(chosen, new JSONArray().put(chosen)) &&
                !AddressPolicy.current(chosen, new JSONArray().put(new JSONObject(chosen.toString()).put("revision", 2))),
                "stale address blocked");
        List<JSONObject> records = AddressPolicy.list(new JSONArray());
        records.add(chosen);
        check(records.size() == 1, "Java list remains mutable and detached");

        JSONObject p = new JSONObject().put("id", 42).put("title", "Cafe\u0301").put("category", "fixture")
                .put("price", 120).put("stock", 3).put("active", true).put("rating", 4);
        JSONObject deleted = new JSONObject(p.toString()).put("id", 43).put("deleted_at", "2026-01-01");
        JSONArray items = new JSONArray().put(p).put(JSONObject.NULL).put(deleted);
        check(CatalogPolicy.search(items, "CAFÉ", "", null).size() == 1 &&
                CatalogPolicy.search(null, null, null, null).isEmpty(), "NFC search and nullable array");
        check(!ProductPolicy.active(new JSONObject(p.toString()).put("active", "true")) && !ProductPolicy.active(deleted),
                "exact active boolean and deleted exclusion");
        check(ProductPolicy.canBuy(p, 3, true, false) && !ProductPolicy.canBuy(p, 3, true, true)
                && !ProductPolicy.canAdd(p, 2, 2, true), "stock, role and maintenance decision");
        List<JSONObject> extra = ProductPolicy.related(items, p, 8);
        extra.add(p);
        check(extra.size() == 1 && items.length() == 3, "related list does not mutate catalog");

        LinkedHashMap<Long, Integer> cart = new LinkedHashMap<>();
        cart.put(42L, 2);
        JSONArray lines = CartPolicy.lines(items, cart);
        check(lines.getJSONObject(0).getLong("price") == 120 &&
                lines.getJSONObject(0).isNull("variant_family") &&
                CartPolicy.sameLines(lines, CartPolicy.lines(items, cart)), "null variant and exact quote");
        cart.put(42L, null);
        check(CartPolicy.units(cart) == 0, "null cart quantity omitted from badge");
        try { CartPolicy.lines(items, cart); throw new AssertionError("Null cart quantity accepted"); }
        catch (IllegalArgumentException expected) {}
        check(!CartPolicy.sameOwner("buyer", "a@example.invalid", "buyer", null), "cart owner not inferred");

        JSONObject q = new JSONObject().put("coupon_code", "TEST10").put("coupon_revision", 1)
                .put("subtotal", 240).put("discount_amount", 24).put("item_total", 216);
        check(CheckoutPolicy.quoteValid(q, "test10", 240)
                && !CheckoutPolicy.quoteValid(new JSONObject(q.toString()).put("discount_amount", "24"), "test10", 240),
                "typed coupon amount");
        check(CheckoutPolicy.total(CheckoutPolicy.COD, "Dhaka", 240, q) == 276
                && CheckoutPolicy.total(CheckoutPolicy.COD, null, 240, q) == -1
                && CheckoutPolicy.total(CheckoutPolicy.ONLINE, null, 240, null) == 240,
                "preview-only fee and total");
        check(CheckoutPolicy.hash("abc").equals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"),
                "Java UTF-8 SHA256 unchanged");
        check(!CheckoutPolicy.matchingPending(null, "x") && !CheckoutPolicy.approved(null, "approved"), "null checkout guard");

        JSONObject draft = new JSONObject().put("id", 5).put("status", "pending").put("expires_at", "2026-01-01T00:30:00Z")
                .put("items", lines).put("subtotal", 240);
        Instant now = Instant.parse("2026-01-01T00:00:00Z");
        check(DraftPolicy.valid(draft, now) && DraftPolicy.selection(draft).get(42L) == 2, "exact frozen draft");
        check(!DraftPolicy.valid(new JSONObject(draft.toString()).put("items", new JSONArray().put(lines.getJSONObject(0))
                .put(lines.getJSONObject(0))), now), "duplicate draft SKU");
        JSONObject huge = new JSONObject().put("id", 42).put("quantity", 2).put("price", Long.MAX_VALUE);
        check(!DraftPolicy.valid(new JSONObject(draft.toString()).put("items", new JSONArray().put(huge)), now),
                "overflowing draft rejected");
        check(DraftPolicy.form(new JSONObject().put("preview_ack", true).put("items", lines)
                .put("seller_token", "synthetic").put("payment_method", "online_preview")).length() == 1,
                "draft confirmation allowlist");

        check(EngagementPolicy.positive(null) == 0 && EngagementPolicy.positive("9223372036854775808") == 0 &&
                EngagementPolicy.eligible(new JSONObject().put("eligible_orders", new JSONArray(Arrays.asList(4, 4, 5, 0)))).equals(Arrays.asList(4L, 5L)),
                "verified rating eligibility and overflow");
        System.out.println("PASS Kotlin shopping/auth Java interop: nullable JSON, Unicode, mutable collection copies, exact cart/quote/draft, expiry/overflow and privacy guard");
    }
}
