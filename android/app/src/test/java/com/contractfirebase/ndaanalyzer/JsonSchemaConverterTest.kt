package com.contractfirebase.ndaanalyzer

import java.io.File
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** Every schema in shared/schemas (the single source the web code sends) must convert. */
class JsonSchemaConverterTest {
    private val schemaDir = File("../../shared/schemas")

    @Test
    fun convertsEverySharedSchema() {
        val files = schemaDir.listFiles { f -> f.extension == "json" }.orEmpty()
        assertTrue("no schemas found in ${schemaDir.absolutePath}", files.isNotEmpty())
        files.forEach { assertNotNull(it.name, JsonSchemaConverter.convert(it.readText())) }
    }

    @Test
    fun convertsEnumsInjectedByTheWebCode() {
        val schema = """{"type":"object","properties":{"answer":{"type":"string","enum":["YES","NO"]}},"required":["answer"]}"""
        assertNotNull(JsonSchemaConverter.convert(schema))
    }

    @Test
    fun rejectsTypesTheSharedSchemasDoNotUse() {
        assertThrows(IllegalArgumentException::class.java) {
            JsonSchemaConverter.convert("""{"type":"integer"}""")
        }
    }
}
