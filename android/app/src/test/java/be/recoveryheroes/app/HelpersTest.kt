package be.recoveryheroes.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HelpersTest {
    @Test fun normalizesServerUrls() {
        assertEquals("https://app.example.com", Helpers.normalizeBaseUrl("app.example.com"))
        assertEquals("https://app.example.com", Helpers.normalizeBaseUrl("  https://app.example.com/  "))
        assertEquals("http://10.0.2.2:3000", Helpers.normalizeBaseUrl("http://10.0.2.2:3000/app"))
        assertNull(Helpers.normalizeBaseUrl(""))
        assertNull(Helpers.normalizeBaseUrl("ftp://x.be"))
        assertNull(Helpers.normalizeBaseUrl("javascript:alert(1)"))
    }

    @Test fun sameOriginOnly() {
        val base = "https://app.example.com"
        assertTrue(Helpers.isSameOrigin("https://app.example.com/app/hero", base))
        assertTrue(Helpers.isSameOrigin("https://app.example.com:443/x", base))
        assertFalse(Helpers.isSameOrigin("https://evil.example.com/", base))
        assertFalse(Helpers.isSameOrigin("http://app.example.com/", base))
        assertFalse(Helpers.isSameOrigin("geo:50,4", base))
    }

    @Test fun idsAreValidatedBeforeUseInUrls() {
        assertTrue(Helpers.isSafeId("a0bc53cb-1234-4def-8abc-000000000001"))
        assertFalse(Helpers.isSafeId("../etc/passwd"))
        assertFalse(Helpers.isSafeId("a b"))
        assertNull(Helpers.trackUrl("https://x.be", "a/b"))
        assertEquals("https://x.be/api/incident/abc-1/track", Helpers.trackUrl("https://x.be", "abc-1"))
    }

    @Test fun parsesVoiceReplies() {
        assertEquals(Helpers.Reply.ACCEPT, Helpers.parseReply("Ja."))
        assertEquals(Helpers.Reply.ACCEPT, Helpers.parseReply(" oui "))
        assertEquals(Helpers.Reply.DECLINE, Helpers.parseReply("Nee!"))
        assertEquals(Helpers.Reply.UNKNOWN, Helpers.parseReply("misschien"))
        assertEquals(Helpers.Reply.UNKNOWN, Helpers.parseReply(null))
    }

    @Test fun buildsPostBodyWithOptionalFields() {
        assertEquals("{\"lat\":50.5,\"lng\":4.5}", Helpers.postBody(50.5, 4.5, null, null, null))
        assertTrue(Helpers.postBody(50.5, 4.5, 12f, 36f, 90f).contains("\"heading\":90.0"))
        assertFalse(Helpers.postBody(50.5, 4.5, null, null, 400f).contains("heading"))
    }
}

class RespondTest {
    @Test fun withdrawOnlyBeforeArrival() {
        assertTrue(Helpers.canWithdraw("ASSIGNED"))
        assertTrue(Helpers.canWithdraw("EN_ROUTE"))
        assertFalse(Helpers.canWithdraw("ARRIVED"))
        assertFalse(Helpers.canWithdraw("RESOLVED"))
    }

    @Test fun buildsRespondBody() {
        assertEquals("{\"incidentId\":\"abc-1\",\"action\":\"accept\",\"eta\":30}", Helpers.respondBody("abc-1", "accept"))
        assertTrue(Helpers.respondBody("abc-1", "withdraw", reason = "TOO_FAR").contains("\"reason\":\"TOO_FAR\""))
    }

    @Test(expected = IllegalArgumentException::class) fun rejectsUnsafeIds() { Helpers.respondBody("a\"b", "accept") }

    @Test(expected = IllegalArgumentException::class) fun rejectsUnknownActions() { Helpers.respondBody("abc-1", "delete") }
}

class CallModelTest {
    @Test fun parsesPendingResponse() {
        val p = CallModel.parse("""{"calls":[{"incidentId":"abc-1","distanceKm":12.34,"vehicle":"Toyota Hilux"},{"incidentId":"../x","distanceKm":1}],"active":[{"id":"def-2","status":"EN_ROUTE","lat":50.5,"lng":4.5}]}""")
        assertEquals(1, p.calls.size)
        assertEquals("Toyota Hilux", p.calls[0].vehicle)
        assertEquals(1, p.active.size)
        assertEquals(50.5, p.active[0].lat, 0.0)
    }

    @Test fun badInputGivesEmptyLists() {
        assertTrue(CallModel.parse("not json").calls.isEmpty())
        assertTrue(CallModel.parse("{}").active.isEmpty())
        assertTrue(CallModel.parse("""{"active":[{"id":"ok-1"}]}""").active.isEmpty())
    }

    @Test fun formatsLabelsAndUris() {
        assertEquals("3.0", CallModel.distanceLabel(3.0))
        assertEquals("geo:50.5,4.5?q=50.5,4.5", CallModel.navigateUri(50.5, 4.5))
        assertNull(CallModel.parse("""{"calls":[{"incidentId":"a-1","distanceKm":1}]}""").calls[0].vehicle)
    }
}
