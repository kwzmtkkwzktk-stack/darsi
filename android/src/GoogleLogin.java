package sbs.dleneiq.campus;

import android.app.Activity;
import android.os.CancellationSignal;
import android.webkit.WebView;
import androidx.credentials.*;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.webkit.*;
import com.google.android.libraries.identity.googleid.*;
import java.util.Collections;

final class GoogleLogin {
    private CancellationSignal active;

    void attach(Activity activity, WebView web) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        WebViewCompat.addWebMessageListener(web, "CampusGoogle",
            Collections.singleton("https://" + LocalAssets.LIVE),
            (view, message, origin, main, reply) -> {
                if (!main || !LocalAssets.at(origin, LocalAssets.LIVE)) return;
                String client = message.getData();
                if (client == null || !client.matches("[A-Za-z0-9-]+[.]apps[.]googleusercontent[.]com") || active != null) {
                    reply.postMessage("");
                    return;
                }
                CancellationSignal request = new CancellationSignal();
                active = request;
                view.postDelayed(() -> {
                    if (active == request) {
                        finish(request, reply, "timeout");
                        request.cancel();
                    }
                }, 120000);
                try {
                    GetCredentialRequest options = new GetCredentialRequest.Builder()
                        .addCredentialOption(new GetSignInWithGoogleOption.Builder(client).build()).build();
                    CredentialManager.create(activity).getCredentialAsync(activity, options, request,
                        activity::runOnUiThread, new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                            public void onResult(GetCredentialResponse response) {
                                String token = "";
                                try {
                                    Credential credential = response.getCredential();
                                    if (GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType()))
                                        token = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                                } catch (Exception ignored) {}
                                finish(request, reply, token);
                            }
                            public void onError(GetCredentialException error) {
                                String message = "";
                                if (error instanceof androidx.credentials.exceptions.GetCredentialCancellationException) message = "cancelled";
                                if (error instanceof androidx.credentials.exceptions.NoCredentialException) message = "unavailable";
                                finish(request, reply, message);
                            }
                        });
                } catch (RuntimeException e) { finish(request, reply, ""); }
            });
    }

    private void finish(CancellationSignal request, JavaScriptReplyProxy reply, String result) {
        if (active != request) return;
        active = null;
        reply.postMessage(result);
    }

    void cancel() {
        CancellationSignal request = active;
        active = null;
        if (request != null) request.cancel();
    }

    void show(WebView web) {
        web.evaluateJavascript("(() => {\n  if (location.origin !== 'https://darsi-ziay.onrender.com' || !['/', '/index.html'].includes(location.pathname)) return;\n  const wrap = document.getElementById('googleWrap');\n  if (!wrap || document.getElementById('nativeLogin')) return;\n  const button = document.createElement('button');\n  button.type = 'button';\n  button.id = 'nativeLogin';\n  button.className = 'btn line';\n  button.textContent = 'تسجيل الدخول باستخدام Google';\n  const status = document.getElementById('googleStatus');\n  document.getElementById('googleButton').hidden = true;\n  wrap.hidden = false;\n  if (!window.CampusGoogle) {\n    status.textContent = 'حدّث Android System WebView لتفعيل اختيار حساب Google، أو استخدم البريد الإلكتروني.';\n    return;\n  }\n  wrap.prepend(button);\n  const fail = message => { status.textContent = message; button.disabled = false; };\n  CampusGoogle.onmessage = async ({data}) => {\n    if (!button.disabled) return;\n    if (data === 'cancelled') return fail('أُغلق اختيار الحساب. تقدر تحاول مرة ثانية.');\n    if (data === 'unavailable') return fail('تعذّر العثور على حساب. تأكد من وجود حساب Google وخدمات Google Play على الجهاز.');\n    if (data === 'timeout') return fail('انتهت مهلة اختيار الحساب. أعد المحاولة.');\n    if (!data) return fail('لم يكتمل الدخول. حاول ثانية أو استخدم البريد الإلكتروني.');\n    status.textContent = 'جارٍ التحقق من الحساب…';\n    try {\n      await api('/auth/google', 'POST', {credential:data});\n      await api('/auth/me');\n      enter();\n    } catch (err) { fail(err.message); }\n  };\n  button.onclick = async () => {\n    if (button.disabled) return;\n    button.disabled = true;\n    status.textContent = 'اختر حسابك من الهاتف';\n    try {\n      const config = await api('/auth/google/config');\n      if (!config.configured) return fail('تسجيل Google غير مفعّل على الخادم.');\n      CampusGoogle.postMessage(config.clientId);\n    } catch (err) { fail(err.message); }\n  };\n})();", null);
    }
}