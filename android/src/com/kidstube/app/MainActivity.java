package com.kidstube.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * KIDSTube test app: shows the KIDSTube site in a full-screen WebView.
 * Test links (such as trycloudflare.com) change when the tunnel restarts, so when the site
 * cannot be reached the app shows a screen where a new address can be typed in.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "kidstube";
    private static final String KEY_URL = "siteUrl";

    private FrameLayout root;
    private WebView web;
    private LinearLayout addressScreen;
    private EditText addressInput;
    private TextView addressMessage;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private final FullscreenClient chrome = new FullscreenClient();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " KIDSTubeApp/1.1");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new AppBridge(), "KidsTubeApp");
        web.setWebViewClient(new SiteClient());
        web.setWebChromeClient(chrome);
        root.addView(web, match());

        buildAddressScreen();
        setContentView(root);

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else open(savedUrl());
    }

    private String savedUrl() {
        return getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, Config.SITE_URL);
    }

    private void open(String url) {
        addressScreen.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(url);
    }

    private void showAddressScreen(String message) {
        addressMessage.setText(message);
        addressInput.setText(savedUrl());
        addressScreen.setVisibility(View.VISIBLE);
        web.setVisibility(View.INVISIBLE);
    }

    private class SiteClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            String scheme = request.getUrl().getScheme();
            // Stay inside the app for web pages; ignore other kinds of links (app stores, mail, ...).
            return !"https".equals(scheme) && !"http".equals(scheme);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame())
                showAddressScreen("Can't reach KIDSTube (" + error.getDescription() + ").\nCheck your internet, or type the new test link.");
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            // A stopped Cloudflare tunnel answers with 530; other 5xx mean the server is down.
            if (request.isForMainFrame() && response.getStatusCode() >= 500)
                showAddressScreen("KIDSTube is not running at this link (error " + response.getStatusCode() + ").\nType the new test link.");
        }
    }

    /** Lets YouTube and Instagram players go full screen, in landscape. */
    private class FullscreenClient extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullscreenView != null) { callback.onCustomViewHidden(); return; }
            fullscreenView = view;
            fullscreenCallback = callback;
            view.setBackgroundColor(Color.BLACK);
            root.addView(view, match());
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            setSystemBarsHidden(true);
        }

        @Override
        public void onHideCustomView() {
            if (fullscreenView == null) return;
            root.removeView(fullscreenView);
            fullscreenView = null;
            if (fullscreenCallback != null) fullscreenCallback.onCustomViewHidden();
            fullscreenCallback = null;
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            setSystemBarsHidden(false);
        }
    }

    @SuppressWarnings("deprecation")
    private void setSystemBarsHidden(boolean hidden) {
        View decor = getWindow().getDecorView();
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = decor.getWindowInsetsController();
            if (c == null) return;
            if (hidden) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else {
                c.show(WindowInsets.Type.systemBars());
            }
        } else {
            decor.setSystemUiVisibility(hidden
                ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                : View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    private void buildAddressScreen() {
        float dp = getResources().getDisplayMetrics().density;
        int pad = (int) (24 * dp);

        addressScreen = new LinearLayout(this);
        addressScreen.setOrientation(LinearLayout.VERTICAL);
        addressScreen.setGravity(Gravity.CENTER);
        addressScreen.setPadding(pad, pad, pad, pad);
        addressScreen.setBackgroundColor(Color.WHITE);
        addressScreen.setVisibility(View.GONE);

        TextView title = new TextView(this);
        title.setText("KIDSTube");
        title.setTextSize(28);
        title.setTextColor(Color.rgb(37, 99, 235));
        title.setGravity(Gravity.CENTER);
        addressScreen.addView(title);

        addressMessage = new TextView(this);
        addressMessage.setTextSize(16);
        addressMessage.setTextColor(Color.DKGRAY);
        addressMessage.setGravity(Gravity.CENTER);
        addressMessage.setPadding(0, pad / 2, 0, pad / 2);
        addressScreen.addView(addressMessage);

        addressInput = new EditText(this);
        addressInput.setSingleLine(true);
        addressInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        addressInput.setHint("https://….trycloudflare.com");
        addressScreen.addView(addressInput, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button go = new Button(this);
        go.setText("Open");
        go.setOnClickListener(v -> {
            String url = addressInput.getText().toString().trim();
            if (url.isEmpty()) return;
            if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://" + url;
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, url).apply();
            open(url);
        });
        addressScreen.addView(go);

        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setOnClickListener(v -> open(savedUrl()));
        addressScreen.addView(retry);

        root.addView(addressScreen, match());
    }

    private static FrameLayout.LayoutParams match() {
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    /** Called by the page (window.KidsTubeApp) when a parent locks or unlocks the screen. */
    private class AppBridge {
        @JavascriptInterface
        public void setLocked(boolean locked) {
            runOnUiThread(() -> {
                // App pinning: Home and Recents cannot leave the app until a parent unlocks it.
                try { if (locked) startLockTask(); else stopLockTask(); } catch (RuntimeException ignored) { }
            });
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (addressScreen.getVisibility() == View.VISIBLE) { super.onBackPressed(); return; }
        // While a parent lock is on, the page shows the PIN pad and the back button does nothing else.
        web.evaluateJavascript(
            "(function(){var w=window;return Boolean((w.kidstubeBack&&w.kidstubeBack())||w.kidstubeLocked===true)})()",
            handled -> {
                if ("true".equals(handled)) return;
                if (fullscreenView != null) chrome.onHideCustomView();
                else if (web.canGoBack()) web.goBack();
                else finish();
            });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }
}
