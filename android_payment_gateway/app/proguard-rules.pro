# Keep Room entities, DAOs, WorkManager workers, and OkHttp/AndroidX classes
-keep class com.hagzy.paymentgateway.data.model.** { *; }
-keep class com.hagzy.paymentgateway.data.local.** { *; }
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-dontwarn okhttp3.**
-dontwarn okio.**
