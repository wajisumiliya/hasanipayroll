package com.hasani.payroll

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.browser.customtabs.CustomTabsIntent

/** Opens the deployed portal in an Android browser tab with browser security and storage. */
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val portal = Uri.parse("https://hasanihub.onrender.com/?hb_android=1")
        try {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(this, portal)
        } catch (_: ActivityNotFoundException) {
            startActivity(Intent(this, NativePayrollActivity::class.java))
        }
        finish()
    }
}
