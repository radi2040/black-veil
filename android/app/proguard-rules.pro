# Keep Capacitor Bridge and plugins safe under R8/ProGuard release minification
-keepattributes *Annotation*
-keep public class com.getcapacitor.** { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
-keep public class com.blackveil.noir.** { *; }
-dontwarn com.getcapacitor.**
-dontwarn org.apache.cordova.**
