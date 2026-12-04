package com.hasani.payroll

import android.net.Uri
import com.google.androidbrowserhelper.trusted.LauncherActivity

/** Opens the hosted payroll portal with browser controls hidden for the verified origin. */
class MainActivity : LauncherActivity() {
    override fun getLaunchingUrl(): Uri = Uri.parse(getString(R.string.hosted_portal_url))
}
