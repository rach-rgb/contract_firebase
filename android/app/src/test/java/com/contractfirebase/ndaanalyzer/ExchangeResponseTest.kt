package com.contractfirebase.ndaanalyzer

import org.junit.Assert.assertEquals
import org.junit.Test

class ExchangeResponseTest {
    @Test
    fun parsesTokenAndTtl() {
        val parsed = parseExchangeResponse("""{"token":"abc","ttl":"3600s"}""", 1_000L)
        assertEquals("abc", parsed.token)
        assertEquals(1_000L + 3_600_000L, parsed.expireTimeMillis)
    }

    @Test
    fun parsesFractionalTtl() {
        val parsed = parseExchangeResponse("""{"token":"abc","ttl":"1.5s"}""", 0L)
        assertEquals(1_500L, parsed.expireTimeMillis)
    }
}
