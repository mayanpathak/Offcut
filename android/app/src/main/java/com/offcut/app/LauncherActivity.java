package com.offcut.app;

import androidx.browser.customtabs.CustomTabsCallback;

/** Opens the site. The library closes the whole app when a page fails to load; with a callback that does nothing it stays open. */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new CustomTabsCallback();
    }
}
