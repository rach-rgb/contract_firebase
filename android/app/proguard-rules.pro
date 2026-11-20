# kotlinx.serialization models in :core are reached through generated serializers.
-keepattributes *Annotation*, InnerClasses
-keep,includedescriptorclasses class com.contractcheck.core.**$$serializer { *; }
-keepclassmembers class com.contractcheck.core.** {
    *** Companion;
}

