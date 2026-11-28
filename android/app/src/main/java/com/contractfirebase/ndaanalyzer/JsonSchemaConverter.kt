package com.contractfirebase.ndaanalyzer

import com.google.firebase.ai.type.JsonSchema
import org.json.JSONArray
import org.json.JSONObject

/**
 * Converts the JSON Schemas of shared/schemas (as the web code sends them) to the SDK's
 * [JsonSchema], so Android uses the same single-source schema as the browser. Only the keywords
 * those files use are supported; anything else fails loudly instead of being dropped.
 */
object JsonSchemaConverter {
    fun convert(json: String): JsonSchema<*> = node(JSONObject(json))

    private fun node(n: JSONObject): JsonSchema<*> {
        val description = n.optString("description").ifEmpty { null }
        n.optJSONArray("enum")?.let { return JsonSchema.enumeration(it.strings(), description) }
        return when (val type = n.optString("type")) {
            "object" -> obj(n, description)
            "array" -> JsonSchema.array(
                items = node(n.getJSONObject("items")),
                description = description,
                minItems = n.optIntOrNull("minItems"),
                maxItems = n.optIntOrNull("maxItems"),
            )
            "string" -> JsonSchema.string(description = description)
            else -> throw IllegalArgumentException("Unsupported schema type: '$type'")
        }
    }

    private fun obj(n: JSONObject, description: String?): JsonSchema<*> {
        val props = n.optJSONObject("properties") ?: JSONObject()
        val required = n.optJSONArray("required")?.strings()?.toSet() ?: emptySet()
        val properties = props.keys().asSequence().associateWith { node(props.getJSONObject(it)) }
        return JsonSchema.obj(
            properties = properties,
            optionalProperties = properties.keys.filterNot { it in required },
            description = description,
        )
    }

    private fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }

    private fun JSONObject.optIntOrNull(key: String): Int? = if (has(key)) getInt(key) else null
}
